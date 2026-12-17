'use strict'
// Only these fixed functions are sent over SSH. Neither shell arguments nor source contain UI input.
function quota(value,now=Date.now()){
 const percent=value?.usedPercent,minutes=value?.windowDurationMins,reset=value?.resetsAt
 if(!Number.isFinite(percent)||percent<0||percent>100)return null
 if(reset!=null&&(!Number.isSafeInteger(reset)||reset*1000<=now||reset>253402300799))return null
 return {percent,minutes:Number.isSafeInteger(minutes)&&minutes>0&&minutes<=525600?minutes:null,reset:reset??null}
}
function codexLimits(data){
 const caps=data?.rateLimitsByLimitId?.codex??data?.rateLimits
 return [caps?.primary,caps?.secondary].map(x=>quota(x)).filter(Boolean)
}
function claudeLimits(data){
 return ['five_hour','seven_day'].map((key,i)=>{
  const x=data?.rate_limits?.[key]
  return quota({usedPercent:x?.used_percentage,resetsAt:x?.resets_at,windowDurationMins:i?10080:300})
 }).filter(Boolean)
}
function clean(data){
 const list=arr=>Array.isArray(arr)?arr.slice(0,2).map(x=>quota({usedPercent:x?.percent,windowDurationMins:x?.minutes,resetsAt:x?.reset})).filter(Boolean):[]
 const time=data?.time
 const recent=Number.isSafeInteger(time)&&time<=Date.now()+60000&&time>Date.now()-86400000
 const status=['off','on','custom','unavailable'].includes(data?.status)?data.status:'unavailable'
 return {codex:list(data?.codex),claude:recent&&status==='on'?list(data?.claude):[],time:recent?time:null,status}
}
function capture(){
 const fs=require('node:fs'),path=require('node:path')
 let text=''
 process.stdin.setEncoding('utf8')
 process.stdin.on('data',part=>{if(text.length<1048576)text+=part})
 process.stdin.on('end',()=>{
  try{
   const claude=claudeLimits(JSON.parse(text))
   if(!claude.length)return
   const dest=path.join(__dirname,'orbit-usage.json'),tmp=dest+'.'+process.pid
   fs.writeFileSync(tmp,JSON.stringify({time:Date.now(),claude}),{mode:0o600,flag:'wx'})
   fs.renameSync(tmp,dest)
  }catch{} // Never echo status-line input.
 })
}
function claudeStatus(action,dir,binary){
 const fs=require('node:fs'),path=require('node:path')
 const file=path.join(dir,'settings.json'),helper=path.join(dir,'orbit-usage.cjs'),cache=path.join(dir,'orbit-usage.json')
 const script=[quota,claudeLimits,capture].join('\n')+'\ncapture()\n'
 const exists=f=>{
  const st=fs.lstatSync(f,{throwIfNoEntry:false})
  if(st&&(!st.isFile()||st.size>1048576))throw Error('Unsupported file')
  return !!st
 }
 const read=f=>exists(f)?fs.readFileSync(f,'utf8'):null
 const original=read(file),settings=JSON.parse(original??'{}')
 if(!settings||typeof settings!=='object'||Array.isArray(settings))throw Error('Invalid settings')
 const windows=process.platform==='win32'
 const quote=p=>{
  const value=windows?p.replaceAll('\\','/'):p
  if(/["\x00-\x1f$%!^\x60]/.test(value))throw Error('Unsupported path')
  return '"'+value+'"'
 }
 const command=quote(binary)+' '+quote(helper)
 const own=settings.statusLine?.type==='command'&&Object.keys(settings.statusLine).length===2&&settings.statusLine.command===command&&read(helper)===script
 if(settings.statusLine!=null&&!own)return {status:'custom'}
 if(action==='enable'&&!own||action==='disable'&&own){
  fs.mkdirSync(dir,{recursive:true,mode:0o700})
  if(!fs.lstatSync(dir).isDirectory())throw Error('Unsupported directory')
  if(action==='enable'){
   const prev=read(helper)
   if(prev!==null&&prev!==script||exists(cache))throw Error('Existing files')
   if(prev===null)fs.writeFileSync(helper,script,{flag:'wx',mode:0o600})
   settings.statusLine={type:'command',command}
  }else{
   delete settings.statusLine
  }
  const tmp=file+'.orbit-'+process.pid
  fs.writeFileSync(tmp,JSON.stringify(settings,null,2)+'\n',{mode:0o600,flag:'wx'})
  try{
   if(read(file)!==original)throw Error('Settings changed')
   fs.renameSync(tmp,file)
  }finally{if(exists(tmp))fs.unlinkSync(tmp)}
  if(action==='disable'){
   for(const f of [helper,cache])if(exists(f))fs.unlinkSync(f)
   return {status:'off'}
  }
 }
 if(!own&&action!=='enable')return {status:'off'}
 const saved=JSON.parse(read(cache)??'{}')
 return {time:saved.time,claude:saved.claude,status:'on'}
}
async function codexUsage(bin){
 if(!bin)return []
 const {spawn}=require('node:child_process')
 const [exe,...prefix]=Array.isArray(bin)?bin:[bin]
 const p=spawn(exe,[...prefix,'app-server','--listen','stdio://'],{cwd:require('node:os').homedir(),windowsHide:true,stdio:['pipe','pipe','ignore']})
 return new Promise(resolve=>{
  let buffer='',stage=1,done=false
  const finish=(value=[])=>{
   if(done)return
   done=true;clearTimeout(timeout);p.stdin.destroy();p.kill();resolve(value)
  }
  const timeout=setTimeout(()=>finish(),12000)
  const send=m=>p.stdin.write(JSON.stringify(m)+'\n')
  for(const event of ['exit','error'])p.on(event,()=>finish())
  p.stdin.on('error',()=>finish())
  p.stdout.setEncoding('utf8')
  p.stdout.on('data',chunk=>{
   buffer+=chunk
   if(buffer.length>1048576)return finish()
   let i
   while(!done&&(i=buffer.indexOf('\n'))!==-1){
    const line=buffer.slice(0,i);buffer=buffer.slice(i+1)
    try{
     const m=JSON.parse(line)
     if(m.method&&m.id!=null)return finish()
     if(m.id!==stage)continue
     if(m.error)return finish()
     if(stage===1){
      send({method:'initialized'})
      send({id:++stage,method:'account/rateLimits/read',params:{}})
     }else finish(codexLimits(m.result))
    }catch{return finish()}
   }
  })
  send({id:1,method:'initialize',params:{clientInfo:{name:'orbit_desktop',title:'Orbit',version:'1.6.0'}}})
 })
}
async function probe(action){
 const home=require('node:os').homedir()
 let claude={status:'unavailable'},codex=[]
 try{
  const dir=process.env.CLAUDE_CONFIG_DIR||path.join(home,'.claude')
  const node=process.versions.electron?executable('node'):process.execPath
  if(node&&path.isAbsolute(dir))claude=claudeStatus(action,dir,node)
 }catch{}
 try{codex=await codexUsage(executable('codex'))}catch{}
 process.stdout.write(JSON.stringify(clean({...claude,codex})))
}
function source(action){
 if(!['read','enable','disable'].includes(action))throw Error('Unknown usage operation')
 const prelude="const path=require('node:path'),fs=require('node:fs')"
 return [prelude,require('./provider.cjs').executable,quota,codexLimits,claudeLimits,clean,capture,claudeStatus,codexUsage,probe,'probe('+JSON.stringify(action)+')'].join('\n')
}
function collect({device,local,folder,state,action}){
 const path=require('node:path'),home=require('node:os').homedir()
 const env={...process.env}
 for(const k of ['NODE_OPTIONS','SSH_ASKPASS','SSH_ASKPASS_REQUIRE','CLAUDECODE','ELECTRON_RUN_AS_NODE'])delete env[k]
 const script=source(action)
 let launch
 if(device===local){
  if(local==='mac')env.PATH=[path.join(home,'.local/bin'),'/opt/homebrew/bin','/usr/local/bin',env.PATH].join(':')
  env.ELECTRON_RUN_AS_NODE='1'
  launch={exe:process.execPath,args:['-'],cwd:home}
 }else{
  launch=require('./hub').ssh(state,folder,device,local)
  launch.args.push(device==='mac'?'export PATH="$HOME/.local/bin:/opt/homebrew/bin:/usr/local/bin:$PATH"; cd "$HOME" || exit 1; exec node -':'node.exe -')
 }
 return new Promise((resolve,reject)=>{
  const p=require('node:child_process').spawn(launch.exe,launch.args,{cwd:launch.cwd,env,windowsHide:true,stdio:['pipe','pipe','ignore']})
  let result=''
  const fail=()=>{clearTimeout(timer);reject(Error('Usage unavailable. Check the connection and Node.js installation.'))}
  const timer=setTimeout(()=>{p.kill();fail()},20000)
  p.once('error',fail);p.stdin.on('error',()=>{})
  p.stdout.setEncoding('utf8')
  p.stdout.on('data',chunk=>{result+=chunk;if(result.length>4096)p.kill()})
  p.on('close',code=>{
   clearTimeout(timer)
   if(code!==0)return fail()
   try{resolve(clean(JSON.parse(result)))}catch{fail()}
  })
  p.stdin.end(script)
 })
}
function register({handle,local,folder,state,connected,confirmAction,available}){
 const {check,validId,hostKey}=require('./security')
 const {endpoint}=require('./hub')
 const cache=new Map(),busy=new Set()
 handle('usage',async(id,action)=>{
  const s=state()
  if(action==='auto'&&(!available()||id!==s?.active))return null
  check(available()&&s&&validId(id)&&id===s.active&&['auto','refresh','enable','disable'].includes(action),'Select the active terminal.')
  const device=s.projects.find(p=>p.id===id).device
  const key=endpoint(s,device,local),auto=action==='auto',change=action==='enable'||action==='disable'
  const live=connected(id,device,key)
  if(auto&&!live)return null
  const prev=cache.get(key)
  if(busy.has(key)||!change&&prev&&Date.now()-prev.at<(auto?90000:5000))return prev?.data??null
  busy.add(key)
  try{
   if(change||device!==local&&!live){
    const host=device===local?'This computer':s.hosts[device]+'\n'+hostKey(s.keys[device]).fingerprint
    const text=action==='enable'?'Add an Orbit status line to Claude Code user settings on this computer. It stores only usage percentages and reset and observation times in the Claude configuration directory. Custom status lines are kept. Requires Node.js.':action==='disable'?'Remove Orbit’s Claude Code status line, helper and usage cache.':'Check usage over pinned SSH without starting an agent.'
    if(!await confirmAction('Provider usage',host+'\n\n'+text,change?(action==='enable'?'Enable':'Disable'):'Refresh'))return null
   }
   check(available()&&state().active===id&&endpoint(state(),device,local)===key,'Terminal changed.')
   const data=await collect({device,local,folder,state:s,action:change?action:'read'})
   if(cache.size>=8)cache.clear()
   cache.set(key,{data,at:Date.now()})
   return data
  }finally{busy.delete(key)}
 })
}
module.exports={source,clean,codexUsage,claudeStatus,collect,register}
