const $=s=>document.querySelector(s), el=(tag,cls='',txt='')=>Object.assign(document.createElement(tag),{className:cls,textContent:txt})
const icons=['clapperboard','smartphone','tablet-smartphone','box','terminal']
const colors=['#e5ad88','#93cb9d','#8cbaff','#bbabf5','#ccc']
function icon(name,color='inherit',i=el('i')){
 i.style.setProperty('--icon','url("../node_modules/lucide-static/icons/'+name+'.svg")')
 i.style.color=color
 return i
}
document.querySelectorAll('[data-i]').forEach(i=>icon(i.dataset.i,'inherit',i))
function button(name,title,fn,text=''){
 const b=el('button','',text);b.type='button';b.title=title;b.setAttribute('aria-label',title)
 if(name)b.prepend(icon(name))
 b.onclick=e=>{e.stopPropagation();fn(e)}
 return b
}
const layouts=[
 ['Single','1/1/3/3'],['Columns','1/1/3/2','1/2/3/3'],['Rows','1/1/2/3','2/1/3/3'],
 ['Large left','1/1/3/2','1/2','2/2'],['Large right','1/1','2/1','1/2/3/3'],
 ['Large top','1/1/2/3','2/1','2/2'],['Grid','1/1','1/2','2/1','2/2']]
const machines={mac:'Mac',pc:'Windows PC'},live=new Map(),panes=new Map()
let controls,s,local,drag,preview,moving,restore
const profile=id=>s.projects.find(p=>p.id===id),pic=p=>icon(icons[p.art],colors[p.art])
const save=()=>Studio.save().catch(e=>alert(e.message))
const dot=id=>el('span','dot '+(controls.ringing(id)||live.get(id)?.pending||live.get(id)?.unread?'attention':live.get(id)?.running?'':'off'))
function select(id){
 Studio.terminal()
 if(!s.tabs.includes(id))s.tabs.push(id)
 if(!s.slots.includes(id))s.slots[s.slots.indexOf(s.active)]=id
 s.active=id;render()
}
function fill(n){
 const result=s.slots.slice(0,n)
 for(const id of [s.active,...s.tabs,...s.projects.map(p=>p.id)])if(result.length<n&&!result.includes(id))result.push(id)
 return result
}
function place(index){
 const slots=fill(layouts[preview].length-1),from=slots.indexOf(moving)
 if(from>=0)[slots[index],slots[from]]=[moving,slots[index]]
 else slots[index]=moving
 s.slots=slots;s.layout=preview;s.active=moving
 for(const id of slots)if(!s.tabs.includes(id))s.tabs.push(id)
 hide();render()
}
function clearTarget(){
 drag?.target?.classList.remove('insert-left','insert-right')
 if(drag)drag.target=null
}
function hide(){clearTarget();$('#picker').hidden=true;drag=null}
function show(id,idx){
 if(s.projects.length===1)return edit()
 moving=id;preview=idx;$('#picker').hidden=false
 const row=$('#presets');row.replaceChildren()
 layouts.forEach(([title,...areas],i)=>{
  const b=button('',title,()=>show(id,i));b.removeAttribute('title');b.disabled=areas.length>s.projects.length
  b.onpointerenter=()=>{if(drag?.started&&!b.disabled){drag.chosen=true;targets(i)}}
  for(const a of areas){const box=el('b');box.style.gridArea=a;b.append(box)}
  row.append(b)
 })
 targets(idx)
}
function targets(i){
 preview=i
 Array.from($('#presets').children).forEach((b,j)=>{
  b.classList.toggle('on',j===i)
  b.setAttribute('aria-pressed',String(j===i))
 })
 const area=$('#targets');area.replaceChildren()
 const ids=fill(layouts[i].length-1)
 layouts[i].slice(1).forEach((a,k)=>{
  const label=profile(moving).name+' · '+layouts[i][0]+', position '+(k+1)+' · '+profile(ids[k]).name
  const b=button('',label,()=>place(k))
  b.removeAttribute('title')
  b.style.gridArea=a;b.dataset.index=k;area.append(b)
 })
}
function draggable(node,id){
 node.onpointerdown=e=>{if(!e.button&&!e.target.closest('button'))drag={id,x:e.clientX,y:e.clientY,tab:node.classList.contains('tab')}}
}
document.onpointermove=e=>{
 if(!drag||!(e.buttons&1))return
 if(!drag.started&&drag.tab){
  clearTarget()
  const target=e.target.closest('.tab')
  if(target&&Math.abs(e.clientX-drag.x)>6){
   const before=s.tabs.indexOf(drag.id)
   const index=[...$('#tabs').children].indexOf(target)
   if(index!==before){
    drag.target=target;drag.index=index
    target.classList.add(before<index?'insert-right':'insert-left')
   }
  }
 }
 if(!drag.started&&s.projects.length>1&&e.clientY>53&&Math.hypot(e.clientX-drag.x,e.clientY-drag.y)>7){
 drag.started=true;show(drag.id,s.layout||1)
 }
}
document.onpointerup=e=>{
 if(drag?.target&&!drag.started){
 const {id,index}=drag
 clearTarget();drag=null
 s.tabs.splice(s.tabs.indexOf(id),1)
 s.tabs.splice(index,0,id)
 nav();save();return
 }
 if(drag?.started){
 const b=e.target.closest('[data-index]')
 if(b&&drag.chosen)place(+b.dataset.index)
 else drag=null
 }else drag=null
}
document.onpointercancel=hide
window.addEventListener('blur',()=>{if(drag)hide()})
$('#tabs').addEventListener('wheel',e=>{
 if(!e.deltaY||Math.abs(e.deltaX)>Math.abs(e.deltaY))return
 e.preventDefault();$('#tabs').scrollLeft+=e.deltaY
},{passive:false})
function closeTab(id){
 if(!s.tabs.includes(id))return render()
 if(s.tabs.length===1){const next=s.projects.find(p=>p.id!==id);if(!next)return edit();s.tabs.push(next.id)}
 s.tabs=s.tabs.filter(x=>x!==id)
 s.slots=s.slots.filter(x=>x!==id)
 if(!s.slots.length)s.slots=[s.tabs[0]]
 if(!s.slots.includes(s.active))s.active=s.slots[0]
 if(layouts[s.layout].length!==s.slots.length+1)s.layout=[0,0,1,3,6][s.slots.length]
 render()
}
function nav(){
 controls.indicators()
 const list=$('#list'),tabs=$('#tabs')
 list.replaceChildren();tabs.replaceChildren()
 tabs.style.flexBasis=(s.tabs.length*177-3)+'px'
 for(const id of s.tabs){
 const p=profile(id),tab=el('div','tab'+(s.active===id?' on':''))
 tab.append(pic(p),el('span','name',p.name));tab.title=p.name
 if(controls.ringing(id)||live.get(id)?.running||live.get(id)?.pending)tab.append(dot(id))
 if(s.projects.length>1)tab.append(button('x','Hide tab • keep session',()=>closeTab(id)))
 tab.onclick=()=>select(id);draggable(tab,id);tabs.append(tab)
 }
 for(const key of [local,local==='pc'?'mac':'pc']){
 if(!s.projects.some(p=>p.device===key))continue
 const group=el('div','group',machines[key]+(key===local?'  ·  Local':'  ·  SSH'))
 group.prepend(icon(key==='pc'?'monitor':'laptop'));list.append(group)
 for(const p of s.projects.filter(x=>x.device===key)){
 const item=el('div','item'+(p.id===s.active?' on':''))
 item.append(pic(p),el('span','name',p.name),button('ellipsis','Edit profile',()=>edit(p)),dot(p.id))
 item.onclick=()=>select(p.id);draggable(item,p.id);list.append(item)
 }
 }
 const n=[...live.values()].filter(x=>x.running).length
 const waiting=[...live.values()].filter(x=>x.pending).length
 $('#status').replaceChildren(icon('terminal'),document.createTextNode(n+' running'+(waiting?'  ·  '+waiting+' pending':'')))
 $('#hint').textContent=s.projects.length===1?'Add a terminal to use split view':s.layout?'Drag headers to swap · Drag edges to resize':'Drag a tab into the workspace to split'
 $('aside').hidden=s.collapsed
}
function render(){
 hide();live.get(s.active)&&(live.get(s.active).unread=false);nav()
 for(const [id,node] of panes)node.hidden=!s.slots.includes(id)
 s.slots.forEach((id,k)=>{
 const p=profile(id),t=live.get(id)
 let node=panes.get(id)
 if(!node){
 node=el('div','pane');panes.set(id,node);$('#grid').append(node)
 node.onpointerdown=e=>{
 if(e.target.closest('.bar')&&!e.target.closest('button'))live.get(id)?.term.focus()
 if(id!==s.active){
 s.active=id
 if(live.has(id))live.get(id).unread=false
 for(const [key,other] of panes)other.classList.toggle('focus',key===id&&s.slots.length>1)
 nav();save()
 }
 }
 node.sizeWatcher=new ResizeObserver(()=>node.classList.toggle('compact',node.clientHeight<340||node.clientWidth<420));node.sizeWatcher.observe(node)
 }
 node.hidden=false
 node.classList.toggle('focus',s.slots.length>1&&id===s.active)
 const bar=el('div','bar')
 controls.bindBar(bar,id)
 if(s.layout)bar.append(icon('grip-vertical','var(--grip, #818181)'))
 const title=el('span','pane-title',p.name)
 title.title=p.name+' · '+(p.dir||'~')
 bar.append(pic(p),title,el('span','path folder',' /  '+(p.dir||'~')),el('div','grow'))
 if(t?.pending)bar.append(el('span','path',t.until?'Reconnecting…':'Needs attention'))
 if(t?.connecting)bar.append(el('span','path','Connecting…'))
 if(p.assignment)bar.append(button('clipboard-list','Review task brief',()=>Studio.brief(p)))
 if(t?.running)bar.append(button('square','Stop session',()=>{if(confirm(p.device==='mac'&&(p.persist||(p.device!==local&&s.autoMux))?'Disconnect and turn off retries? A tmux session can continue on the Mac.':'End this terminal connection?'))api.stop(id)}))
 bar.append(button('settings-2','Edit terminal',()=>edit(p)),button(s.layout?'maximize-2':'columns-2',s.layout?'Focus terminal':'Split view',()=>focusPane(id)))
 bar.ondblclick=e=>{if(!e.target.closest('button'))focusPane(id)}
 if(node.firstChild)node.firstChild.replaceWith(bar);else node.append(bar)
 while(node.children.length>1&&node.lastChild!==t?.screen)node.lastChild.remove()
 if(t){
 if(t.screen.parentNode!==node)node.append(t.screen)
 if(t.pending){
 const strip=el('div','row end retry')
 const label=el('span','name',t.message)
 label.title=t.message;t.label=label
 strip.append(label,button('rotate-cw','Reconnect',async()=>{
 const error=await api.retry(id,t.term.cols,t.term.rows).catch(e=>e.message)
 if(error&&error!=='Launch cancelled.')alert(error)
 },t.until?'Retry now':'Reconnect'),button('x','Cancel restoration',()=>api.cancel(id)))
 node.append(strip)
 }else if(!t.running){
 const end=el('div','row end');end.append(el('span','name',t.message),button('arrow-left','Return',()=>{dispose(id);render()},'Back'),button('rotate-cw','Restart',()=>start(p,t.mode),'Restart'));node.append(end)
 }
 }else{
 const box=el('div','launch'),badge=el('div','badge'),choices=el('div','choices')
 badge.style.color=colors[p.art];badge.append(pic(p))
 const remote=p.device!==local
 const modes=p.assignment?[p.assignment.mode]:['shell','codex',...(p.claude?['claude']:[])]
 for(const mode of modes){
  const [glyph,label]={shell:['terminal','Open terminal'],codex:['box','Codex'],claude:['square-terminal','Claude Code']}[mode]
  const launch=button(glyph,mode==='shell'?label:'Launch '+label,()=>start(p,mode),label)
  if(!choices.children.length)launch.className='primary'
  choices.append(launch)
 }
 const editBtn=button('sliders-horizontal','Configure terminal',()=>edit(p),'Configure terminal');editBtn.className='edit'
 box.append(badge,el('h1','',p.name),el('div','subtitle',machines[p.device]+'  ·  '+(remote?s.hosts[p.device]||'Set up SSH to connect':'Local terminal')),choices,editBtn)
 node.append(box)
 }
 })
 controls.layout()
 save();requestAnimationFrame(()=>{s.slots.forEach(fit);if($('#agents').hidden&&!document.querySelector('dialog[open]')&&!document.activeElement.closest('#todo'))live.get(s.active)?.term.focus()
 const tab=$('.tab.on'),strip=$('#tabs')
 if(tab){
 const box=tab.getBoundingClientRect(),rail=strip.getBoundingClientRect()
 if(box.left<rail.left)strip.scrollLeft+=box.left-rail.left
 else if(box.right>rail.right)strip.scrollLeft+=box.right-rail.right
 }})
}
function focusPane(id){
 if(s.layout){restore=[s.layout,s.slots];s.layout=0;s.slots=[id];s.active=id;render()}
 else if(restore&&restore[1].includes(id)&&restore[1].every(x=>s.tabs.includes(x))){[s.layout,s.slots]=restore;restore=null;render()}
 else show(id,1)
}
function fit(id){const t=live.get(id);if(t?.screen.clientWidth>50&&t.screen.clientHeight>40)t.fit.fit()}
function dispose(id){live.get(id)?.observer?.disconnect();live.get(id)?.term.dispose();live.get(id)?.park?.remove();live.delete(id)}
async function start(p,mode,restoreInfo){
 const id=p.id
 if(live.get(id)?.running||live.get(id)?.pending)return
 if(p.device!==local&&(!s.hosts[p.device]||!s.keys[p.device]))return settings()
 dispose(id)
 const term=new Terminal({fontFamily:'Source Code Pro, monospace',fontSize:14,fontWeight:400,lineHeight:1.35,scrollback:10000,cursorBlink:true,theme:{background:'#191919',foreground:'#dedede',cursor:'#efefef',selectionBackground:'#484848'}})
 const addon=new FitAddon.FitAddon();term.loadAddon(addon)
 const t={term,mode,fit:addon,screen:el('div','screen'),running:true}
 live.set(id,t)
 if(!s.slots.includes(id)){
 const park=document.createElement('div');park.className='park';document.body.append(park);park.append(t.screen);t.park=park
 }
 render();term.open(t.screen)
 t.observer=new ResizeObserver(()=>fit(id));t.observer.observe(t.screen)
 term.onBell(()=>controls.bell(id))
 fit(id);if($('#agents').hidden&&id===s.active&&!document.activeElement.closest('#todo')&&!document.querySelector('dialog[open]'))term.focus()
 term.parser.registerOscHandler(52,()=>true)
 term.onData(str=>api.input(id,str));term.onResize(({cols,rows})=>api.resize(id,cols,rows))
 term.attachCustomKeyEventHandler(e=>{
 if((e.ctrlKey||e.metaKey)&&['c','v'].includes(e.key.toLowerCase())){
 const copy=e.key.toLowerCase()==='c'
 if(copy&&!term.hasSelection())return true
 if(e.type==='keydown'){if(copy)api.copy(term.getSelection());else api.paste(id).then(str=>{if(str&&live.get(id)===t)term.paste(str)})}
 e.preventDefault();return false
 }return true})
 if(restoreInfo){
 if(!restoreInfo.running){
 t.pending=true;t.running=false;t.message=restoreInfo.paused||'Restoring…'
 term.options.disableStdin=true
 }
 api.resize(id,term.cols,term.rows)
 return
 }
 const error=await api.start(id,mode,term.cols,term.rows).catch(e=>e.message)
 if(error==='Launch cancelled.'){dispose(id);render();return false}
 if(error){t.running=false;t.message='Launch failed';term.writeln(error);render();return null}
 return true
}
api.data((id,str)=>{const t=live.get(id);if(!t)return;t.term.write(str);if(!s.slots.includes(id)&&!t.unread){t.unread=true;nav()}})
api.phase((id,value)=>{
 const t=live.get(id)
 if(!t)return
 t.pending=['waiting','paused'].includes(value.phase)
 t.connecting=value.phase==='connecting'
 t.running=!t.pending
 t.term.options.disableStdin=t.pending
 t.until=value.until
 t.message=value.message||'Reconnecting…'
 if(t.connecting||value.phase==='live')t.unread=false
 render()
})
api.exit((id,code,message)=>{
 const t=live.get(id)
 if(!t)return
 t.running=t.connecting=t.pending=false;t.until=null
 t.message=message||'Exited with code '+code
 t.term.options.disableStdin=true
 render()
})
setInterval(()=>{
 for(const t of live.values())if(t.until&&t.label){
 const seconds=Math.max(0,Math.ceil((t.until-Date.now())/1000))
 t.label.textContent=seconds?'Reconnecting in '+seconds+'s':'Reconnecting…'
 }
},500)
const modal=$('dialog')
function form(title,html,submit){
 modal.querySelector('h3').textContent=title;$('#fields').innerHTML=html;$('#remove').hidden=true
 $('form').onsubmit=e=>{e.preventDefault();if(submit()!==false){modal.close();render()}}
 modal.showModal()
}
function settings(){
 const other=local==='pc'?'mac':'pc'
 form('Device settings','<div id="savedDevices" hidden></div><label for="host">'+machines[other]+' SSH destination</label><input id="host" autocomplete="off" placeholder="username@hostname"><label for="pin">ED25519 public host key</label><input id="pin" autocomplete="off" spellcheck="false" placeholder="ssh-ed25519 AAAA…"><p id="pinHelp">Copy the public host key from the other computer. Never paste a private key.</p><label><input type="checkbox" id="restore"> Restore approved sessions and reconnect</label><label><input type="checkbox" id="mux"> Use tmux on remote Macs when available</label><p>Disabling restore forgets saved launches. Running terminals stay open.</p><label>Terminal paste</label><select id="paste"><option value="confirm">Ask every time</option><option value="off">Disabled</option></select>',()=>{
 const h=$('#host').value.trim(),key=$('#pin').value.trim().split(/ +/).slice(0,2).join(' ')
 if(h||key){
 if(h.length>256||!/^[a-zA-Z0-9_][a-zA-Z0-9_.-]{0,63}@[a-zA-Z0-9][a-zA-Z0-9._-]*$/.test(h)){alert('Enter username@hostname or username@IPv4.');return false}
 if(!/^ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAI[A-Za-z0-9+/]{43}$/.test(key)){alert('Use the ED25519 public host key from the other computer.');return false}
 }
 s.restore=$('#restore').checked;s.autoMux=$('#mux').checked;s.hosts[other]=h;s.keys[other]=key;s.paste=$('#paste').value
 })
 $('#restore').checked=s.restore;$('#mux').checked=s.autoMux;$('#host').value=s.hosts[other];$('#pin').value=s.keys[other];$('#paste').value=s.paste
 if(!s.hosts[other]&&!s.keys[other])offerSavedDevices().catch(()=>{}) // Manual setup remains available.
}
async function offerSavedDevices(){
 const box=$('#savedDevices'),host=$('#host'),pin=$('#pin'),help=$('#pinHelp')
 const original=help.textContent
 const dismiss=()=>{box.hidden=true;help.textContent=original}
 host.oninput=pin.oninput=dismiss
 const choices=await api.savedDevices()
 if(!choices.length||!modal.open||!box.isConnected||host.value||pin.value)return
 function fill(choice){
  host.value=choice.host
  pin.value=choice.key
  box.hidden=true
  help.textContent='From '+choice.source+' · Check the fingerprint before saving. '+choice.fingerprint
 }
 if(choices.length===1){
  const choice=choices[0]
  const reuse=button('monitor','Use saved connection from '+choice.source,()=>fill(choice),'Use saved connection · '+choice.host)
  box.append(reuse)
 }else{
  const menu=el('select')
  menu.setAttribute('aria-label','Use saved connection')
  menu.add(new Option('Use saved connection…',''))
  choices.forEach(({host,source},i)=>menu.add(new Option(host+' · '+source,String(i))))
  menu.onchange=()=>{if(menu.value)fill(choices[Number(menu.value)])}
  box.append(menu)
 }
 box.hidden=false
}
function edit(p){
 const id=p?.id||crypto.randomUUID(),running=live.get(id)?.running
 form(p?'Edit terminal':'New terminal','<label>Name</label><input required maxlength="64" id="name"><label>Device</label><select id="device"><option value="mac">Mac</option><option value="pc">Windows PC</option></select><label>Project folder</label><div class="row"><input id="dir" placeholder="Home folder"><button type="button" id="browse">Browse</button></div><label><input type="checkbox" id="claude"> Show Claude Code shortcut</label><label id="tm"><input id="persist" type="checkbox"> Require tmux with a shared profile name</label><p>'+(running?'Changes apply on the next launch.':'For remote projects, enter the path on that computer.')+'</p>',()=>{
 const data={id,name:$('#name').value.trim(),device:$('#device').value,dir:$('#dir').value.trim(),claude:$('#claude').checked,persist:$('#persist').checked,art:p?.art??4}
 if(!data.name)return false
 if(p?.assignment?.mode==='claude')data.claude=true
 if(p)Object.assign(p,data);else{s.projects.push(data);select(id)}
 })
 let n=2
 while(s.projects.some(x=>x.name==='Terminal '+n))n++
 $('#claude').checked=!!p?.claude
 if(p?.assignment?.mode==='claude')$('#claude').disabled=true
 $('#name').value=p?.name||'Terminal '+n;if(!p)$('#name').select();$('#device').value=p?.device||local;$('#dir').value=p?.dir||'';$('#persist').checked=!!p?.persist
 const sync=()=>{$('#browse').hidden=$('#device').value!==local;$('#tm').hidden=$('#device').value!=='mac'}
 $('#device').onchange=()=>{$('#dir').value='';sync()};sync()
 $('#browse').onclick=async()=>{$('#dir').value=await api.folder()||$('#dir').value}
 $('#remove').hidden=!p||running||s.projects.length===1
 $('#remove').onclick=()=>{
 if(!confirm('Delete this terminal profile? Files will stay on disk.'))return
 modal.close();s.projects=s.projects.filter(x=>x!==p);dispose(id)
 if(s.tabs.length===1&&s.tabs[0]===id)s.tabs.push(s.projects[0].id)
 closeTab(id);Studio.refreshTasks();panes.get(id)?.sizeWatcher.disconnect();panes.get(id)?.remove();panes.delete(id)
 }
}
$('#cancel').onclick=()=>modal.close()
$('#add').onclick=$('#new').onclick=()=>edit()
$('#devices').onclick=settings
$('#side').onclick=()=>{s.collapsed=!s.collapsed;render()}
$('#layout').onclick=()=>$('#picker').hidden?show(s.active,s.layout):hide()
document.addEventListener('keydown',e=>{
 if(!s||!$('#agents').hidden||document.querySelector('dialog[open]')||e.target.closest?.('#todo'))return
 if(controls.shortcuts(e)){e.preventDefault();e.stopPropagation();return}
 if(e.key==='Escape'&&(drag||!$('#picker').hidden)){hide();e.stopPropagation();return}
 if(!(local==='mac'?e.metaKey:e.ctrlKey))return
 const k=e.key.toLowerCase()
 if(k==='k')switcher()
 else if(k==='t')edit()
 else if(k==='w')closeTab(s.active)
 else if(k==='tab')select(s.tabs[(s.tabs.indexOf(s.active)+(e.shiftKey?-1:1)+s.tabs.length)%s.tabs.length])
 else if(s.tabs[+k-1])select(s.tabs[+k-1])
 else return
 e.preventDefault();e.stopPropagation()
},true)
for(const type of ['paste','drop','dragover'])document.addEventListener(type,e=>{
 if(e.target.closest('.screen')){e.preventDefault();e.stopImmediatePropagation()}
},true)
const finder=$('#finder')
function switcher(){
 const input=$('#query'),results=$('#matches')
 let index=0
 const draw=()=>{
 results.replaceChildren()
 const term=input.value.trim().toLowerCase()
 const items=s.projects.filter(p=>[p.name,p.dir,machines[p.device]].join(' ').toLowerCase().includes(term))
 for(const p of items){
 const b=button('',p.name,()=>{finder.close();select(p.id)})
 b.append(pic(p),el('span','name',p.name),el('span','path',machines[p.device]),dot(p.id))
 results.append(b)
 }
 if(!items.length)results.append(el('p','','No matching terminals'))
 else {results.children[index].className='selected';results.children[index].scrollIntoView({block:'nearest'})}
 }
 input.value='';finder.showModal();input.focus();draw()
 input.oninput=()=>{index=0;draw()}
 input.onkeydown=e=>{
 const count=results.querySelectorAll('button').length
 if(!count)return
 if(e.key==='Enter')results.children[index].click()
 if(['ArrowDown','ArrowUp'].includes(e.key)){
 e.preventDefault();index=(index+count+(e.key==='ArrowDown'?1:-1))%count;draw()
 }
 }
}
$('#switcher').onclick=switcher
$('#dismiss').onclick=()=>finder.close()
api.init().then(async({state,local:device,reopen})=>{
 local=device;document.body.className=device;s=state;await Studio.init();controls=workspaceControls()
 await setupTodos()
 await Promise.all([400,700].map(weight=>document.fonts.load(weight+' 14px "Source Code Pro"')));render()
 for(const item of reopen)await start(Studio.profile(item.id),item.mode,item)
 render()
 await api.ready()
}).catch(e=>alert('Cannot load workspace. '+e.message))
