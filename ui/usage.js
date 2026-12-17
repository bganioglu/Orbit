'use strict'
const Usage=(()=>{
 const names={claude:'Claude',codex:'Codex'}
 const period=n=>!n?'Current':n%1440===0?n/1440+'d':n%60===0?n/60+'h':n+'m'
 const fmt=n=>Math.round(n)+'%'
 let key='',data,checked=0,error='',pending,selected,dialog
 const controls={}
 function windows(kind){
  if(!data||Date.now()-checked>300000)return []
  return data[kind].filter(x=>(!x.reset||x.reset*1000>Date.now())&&(kind!=='claude'||x.reset||Date.now()-data.time<300000))
 }
 function draw(){
  for(const [kind,name] of Object.entries(names)){
   const {button,level,number}=controls[kind],x=windows(kind)[0]
   level.style.width=(x?.percent||0)+'%'
   level.classList.toggle('near',x?.percent>=85)
   number.textContent=x?fmt(x.percent):'—'
   button.title=name+' · '+machines[profile(s.active).device]+' · '+(x?period(x.minutes)+' · '+number.textContent+' used':'View usage setup')
   button.setAttribute('aria-label',button.title)
  }
  if(!dialog.open)return
  const values=windows(selected)
  $('#meterTitle').textContent=names[selected]+' usage'
  $('#meterDevice').textContent=machines[profile(s.active).device]+' · '+(profile(s.active).device===local?'Local':'SSH')
  const rows=$('#meterValues')
  rows.replaceChildren()
  for(const x of values){
   const row=el('div','row')
   row.append(el('span','grow',period(x.minutes)+' limit'),el('strong','',fmt(x.percent)+' used'))
   rows.append(row)
   if(x.reset)rows.append(el('p','','Resets '+new Date(x.reset*1000).toLocaleString()))
  }
  const claude=selected==='claude'
  const tips={off:'Enable the Claude Code status line to read subscription limits. Restart Claude Code when convenient, then send a message in your session.',
   on:'Waiting for Claude Code to report limits. Start a new Claude Code session and use your subscription. Some accounts do not report limits.',
   custom:'Your custom Claude Code status line is unchanged. Orbit needs its own status line to read usage.',
   unavailable:'Check Node.js and the Claude Code settings file on this computer.'}
  const stamp=claude?data?.time:checked
  $('#meterHint').textContent=error||(values.length?'Last reported '+new Date(stamp).toLocaleString():pending?'Checking usage…':!data?'Connect this terminal or refresh to check usage.':claude?tips[data.status]:'No limits reported. Check that the Codex CLI is installed and signed in to ChatGPT on this computer.')
  const setup=$('#meterSetup')
  setup.hidden=!claude||!['on','off'].includes(data?.status)
  setup.textContent=data?.status==='on'?'Disable Claude meter':'Enable Claude meter'
  setup.disabled=$('#meterRefresh').disabled=!!pending
 }
 async function load(action){
  if(pending||!key)return
  const token=pending={key}
  error='';draw()
  try{
   const result=await api.usage(s.active,action)
   if(pending!==token||key!==token.key)return
   if(result){
    data=result;checked=Date.now()
    if(action==='enable'&&data.status==='on')error='Enabled. Start a new Claude Code session when ready. Limits appear after Claude reports usage.'
    if(action==='disable'&&data.status==='on')error='The status line could not be removed. Check Claude Code settings.'
   }
  }catch{
   if(pending===token)error='Usage unavailable. Check the active connection and Node.js on that computer.'
  }finally{if(pending===token){pending=null;draw()}}
 }
 function init(){
  dialog=$('#meterDialog')
  for(const [kind,name] of Object.entries(names)){
   const b=button('',name,()=>{
    selected=kind;dialog.showModal();draw()
    if(!data&&!pending&&live.get(s.active)?.running)load('auto')
   })
   const track=el('span','meterTrack'),level=el('span'),number=el('span','meterNumber')
   track.append(level);b.append(name,track,number)
   b.id='meter-'+kind
   $('#meters').append(b)
   controls[kind]={button:b,level,number}
  }
  $('#meterClose').onclick=()=>dialog.close()
  $('#meterRefresh').onclick=()=>load('refresh')
  $('#meterSetup').onclick=()=>load(data?.status==='on'?'disable':'enable')
  setInterval(sync,15000)
 }
 let scheduled,nextCheck=0
 function sync(){
  if(!dialog)init()
  const device=profile(s.active).device
  const next=JSON.stringify([device,s.hosts[device],s.keys[device]])
  if(next!==key){
   key=next;data=null;checked=0;pending=null;error='';nextCheck=0;clearTimeout(scheduled);scheduled=null
   if(dialog.open)dialog.close()
  }
  draw()
  if(!scheduled&&Date.now()>nextCheck&&Date.now()-checked>90000&&live.get(s.active)?.running&&!live.get(s.active)?.connecting&&!document.hidden){
   scheduled=setTimeout(()=>{
    scheduled=null
    if(live.get(s.active)?.running&&!document.hidden&&!pending){
     nextCheck=Date.now()+14000;load('auto')
    }
   },900)
  }
 }
 return {sync}
})()
