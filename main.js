const {app,BrowserWindow,ipcMain,dialog,Menu,Tray,nativeImage,clipboard,powerMonitor}=require('electron')
const fs=require('fs'),path=require('path'),pty=require('node-pty'),launch=require('./launch')
const local=process.platform==='win32'?'pc':'mac'
const sessions=new Map()
const {check,validId,workspace,initialWorkspace,hostKey,size,pasteable}=require('./security')
const entry=path.join(__dirname,'ui/index.html')
const url=require('url').pathToFileURL(entry).href
let w,tray,quitting=false,locked=false,epoch=0,state,busy=false
function show(){if(!locked&&w){if(w.isMinimized())w.restore();w.show();w.focus()}}
// Alpha builds must never take over the stable installation's profile.
if(require('./package.json').version.includes('-alpha')&&!app.commandLine.hasSwitch('user-data-dir')&&path.resolve(app.getPath('userData')).toLowerCase()===path.resolve(app.getPath('appData'),app.name).toLowerCase()){
 const alpha=path.join(app.getPath('appData'),'Orbit Agents Alpha')
 fs.mkdirSync(alpha,{recursive:true})
 app.setPath('userData',alpha)
}
const file=path.join(app.getPath('userData'),'workspace.json')
const icon=path.join(__dirname,'orbit.png')
if(!app.requestSingleInstanceLock()) app.quit()
else {
 app.on('second-instance',show)
 app.on('activate',show)
 app.on('before-quit',()=>{quitting=true;for(const t of sessions.values())t.kill()})
 app.whenReady().then(()=>{
  Menu.setApplicationMenu(null)
  w=new BrowserWindow({width:1320,height:850,minWidth:850,minHeight:570,icon,backgroundColor:'#191919',titleBarStyle:'hidden',...(local==='pc'?{titleBarOverlay:{color:'#141414',symbolColor:'#cccccc',height:46}}:{trafficLightPosition:{x:15,y:17}}),webPreferences:{preload:path.join(__dirname,'bridge.js'),devTools:false,webviewTag:false,sandbox:true,contextIsolation:true}})
  powerMonitor.on('lock-screen',()=>{locked=true;epoch++;w.hide()})
  powerMonitor.on('unlock-screen',()=>{locked=false;wake()})
  powerMonitor.on('suspend',()=>{sleeping=true})
  powerMonitor.on('resume',()=>{sleeping=false;wake()})
  w.webContents.session.setPermissionCheckHandler(()=>false)
  w.webContents.session.on('will-download',e=>e.preventDefault())
  w.webContents.on('will-frame-navigate',e=>e.preventDefault())
  w.webContents.setWindowOpenHandler(()=>({action:'deny'}))
  w.webContents.on('will-navigate',e=>e.preventDefault())
  w.webContents.session.setPermissionRequestHandler((wc,permission,cb)=>cb(false))
  w.webContents.on('before-input-event',(e,k)=>{if(k.key==='F5'||((k.control||k.meta)&&k.key.toLowerCase()==='r'&&k.shift))e.preventDefault()})
  w.on('close',e=>{if(!quitting&&(sessions.size||pending.size)){e.preventDefault();w.hide()}})
  w.on('closed',()=>app.quit())
  tray=new Tray(nativeImage.createFromPath(icon).resize({width:18,height:18}))
  tray.setToolTip('Orbit')
  tray.on('click',show)
  tray.setContextMenu(Menu.buildFromTemplate([{label:'Show Orbit',click:show},{label:'Quit Orbit',click:async()=>{
    if(!sessions.size||(await dialog.showMessageBox({message:'Quit Orbit?',detail:'Local processes will end. Approved sessions will reopen next time. Remote tmux sessions can keep running.',buttons:['Cancel','Quit Orbit'],cancelId:0})).response===1)app.quit()
  }}]))
  w.loadFile(entry)
 })
}
function trusted(e){
 return !quitting&&!locked&&w&&!w.isDestroyed()&&e.sender===w.webContents&&
   e.senderFrame===w.webContents.mainFrame&&e.senderFrame.url===url
}
function handle(name,fn){
 ipcMain.handle(name,(e,...args)=>{
  check(trusted(e),'Orbit is locked or the window is untrusted.')
  return fn(...args)
 })
}
function listen(name,fn){
 ipcMain.on(name,(e,id,...args)=>{
  if(trusted(e)&&validId(id)&&sessions.has(id))fn(sessions.get(id),...args)
 })
}
async function confirmAction(message,detail,label,choice){
 const stamp=epoch
 if(busy||locked||!w.isVisible())return false
 busy=true
 try{
  const result=await dialog.showMessageBox(w,{type:'question',title:'Orbit',message,detail,buttons:['Cancel',label],defaultId:0,cancelId:0,noLink:true,...(choice?{checkboxLabel:'Restore this session on startup and reconnect automatically',checkboxChecked:true}:{})})
  if(choice)choice.checked=result.checkboxChecked===true
  return result.response===1&&!quitting&&!locked&&stamp===epoch&&w.isVisible()
 }finally{busy=false}
}
require('./reminders')({folder:app.getPath('userData'),handle,send,available:()=>!locked&&!sleeping&&!quitting,show,icon})
const marker='Orbit connected'
const {target,plan,matches,outcome}=require('./recovery')
const records=new Map(),pending=new Map(),timers=new Map(),dimensions=new Map()
let sleeping=false
function writeState(){
 const tmp=file+'.'+require('crypto').randomUUID()
 fs.writeFileSync(tmp,JSON.stringify({...state,reopen:[...records.values()]}),{mode:0o600,flag:'wx'})
 fs.renameSync(tmp,file)
}
function send(channel,...args){
 if(!quitting&&w&&!w.isDestroyed())w.webContents.send(channel,...args)
}
function clearRetry(id){
 clearTimeout(timers.get(id))
 timers.delete(id)
 pending.delete(id)
}
function forget(id){
 clearRetry(id)
 if(records.delete(id))writeState()
}
function phase(id,value){
 if(value.phase==='paused'||value.phase==='waiting')pending.set(id,value)
 send('phase',id,value)
}
function pause(id,message){
 clearRetry(id)
 const r=records.get(id)
 if(!r)return
 r.paused=message
 writeState()
 phase(id,{phase:'paused',message})
}
function schedule(id,result){
 clearRetry(id)
 const delay=result.delay
 phase(id,{...result,until:Date.now()+delay})
 timers.set(id,setTimeout(()=>attempt(id),delay))
}
function wake(){
 if(locked||sleeping||quitting)return
 let offset=0
 for(const [id,r] of records){
  if(!r.paused&&!sessions.has(id)){
   schedule(id,{phase:'waiting',attempt:0,delay:offset})
   offset+=250
  }
 }
}
function attempt(id){
 if(locked||sleeping||quitting||sessions.has(id))return
 const r=records.get(id)
 if(!matches(state,r,local)||r.paused)return
 const count=pending.get(id)?.attempt||0
 clearRetry(id)
 try{connect(r,r.started===true,true,count)}catch(e){pause(id,e.message)}
}
let hub
handle('init',()=>{
 if(!state){
  const disk=fs.existsSync(file)?JSON.parse(fs.readFileSync(file,'utf8')):null
  state=disk?workspace(disk):initialWorkspace(local)
  require('./usage.cjs').register({handle,local,folder:app.getPath('userData'),state:()=>state,confirmAction,
   available:()=>!quitting&&!locked&&!sleeping&&w.isVisible(),
   connected:(id,device,key)=>sessions.get(id)?.usageEndpoint===device+':'+key})
  hub=require('./hub')({folder:app.getPath('userData'),state:()=>state,local,confirmAction,handle,send,available:()=>!quitting&&!locked&&!sleeping})
  for(const r of Array.isArray(disk?.reopen)?disk.reopen:[]){
   if(matches(state,r,local))records.set(r.id,r)
  }
 }
 const reopen=[...records.values()].map(r=>({id:r.id,mode:r.mode,paused:r.paused,running:sessions.has(r.id)}))
 for(const [id,t] of sessions)if(!records.has(id))reopen.push({id,mode:t.mode,running:true})
 return {state,local,reopen}
})
handle('savedDevices',()=>require('./saved-devices.cjs')(app.getPath('appData'),app.getPath('userData'),local,state))
handle('ready',()=>wake())
handle('save',v=>{
 const next=workspace(v)
 state=next
 for(const [id,r] of records){
  if(matches(next,r,local))continue
  records.delete(id)
  clearRetry(id)
  if(!sessions.has(id))send('exit',id,0,'Restore cancelled')
 }
 writeState()
})
handle('folder',async()=> (await dialog.showOpenDialog(w,{properties:['openDirectory']})).filePaths[0])
function connect(r,resume,automatic,attempt=0){
 const {id,mode}=r
 const p=target(state,id,mode,local)
 check(p&&p.signature===r.signature&&!sessions.has(id)&&!locked&&!sleeping&&!quitting,'Settings changed. Try again.')
 const [cols,rows]=dimensions.get(id)||[100,30]
 const [exe,args,cwd,pin]=launch({...p,token:r.token,resume,automatic},local,app.getPath('home'),app.getPath('userData'))
 if(pin){
  const filePath=path.join(cwd,pin.file)
  if(!fs.existsSync(filePath))fs.writeFileSync(filePath,pin.entry,{flag:'wx',mode:0o600})
  check(fs.lstatSync(filePath).isFile()&&fs.readFileSync(filePath,'utf8')===pin.entry,'Host record changed. Connection refused.')
 }
 const env={...process.env,TERM:'xterm-256color',COLORTERM:'truecolor'}
 if(local==='mac')env.PATH=[path.join(app.getPath('home'),'.local/bin'),'/opt/homebrew/bin','/usr/local/bin',env.PATH].join(':')
 for(const k of ['CLAUDECODE','SSH_ASKPASS','SSH_ASKPASS_REQUIRE','NODE_OPTIONS','ELECTRON_RUN_AS_NODE'])delete env[k]
 const t=pty.spawn(exe,args,{cwd,cols,rows,env,name:'xterm-256color'})
 t.mode=mode
 t.muxName=launch.muxName(p)
 const meterKey=p.device+':'+require('./hub').endpoint(state,p.device,local)
 if(!pin)t.usageEndpoint=meterKey
 if(!pin)r.started=true
 sessions.set(id,t)
 const started=Date.now()
 let output='',connected=!pin
 phase(id,{phase:pin?'connecting':'live',resume})
 t.onData(data=>{
  if(quitting||sessions.get(id)!==t)return
  if(pin&&!connected){
   output=(output+data).slice(-4096)
   if(output.includes(marker)){
    connected=true;output='';t.usageEndpoint=meterKey
    r.started=true
    if(records.has(id))writeState()
    phase(id,{phase:'live',resume})
   }
  }
  send('data',id,data)
 })
 t.onExit(({exitCode})=>{
  if(sessions.get(id)!==t)return
  sessions.delete(id)
  if(quitting)return
  const result=outcome({remote:!!pin,code:exitCode,output:connected?'':output,attempt,elapsed:Date.now()-started})
  if(records.get(id)===r){
   if(result.phase==='waiting')return schedule(id,result)
   if(result.phase==='paused')return pause(id,result.message)
  }
  forget(id)
  send('exit',id,exitCode,result.message)
 })
}
async function authorize(id,mode,cols,rows,retry=false){
 try{
 check(validId(id)&&size(cols,rows)&&['shell','claude','codex'].includes(mode),'Invalid terminal request')
 const p=target(state,id,mode,local)
 check(p&&state.slots.includes(id)&&!sessions.has(id),'Choose an available terminal.')
 const old=records.get(id)
 if(retry)check(matches(state,old,local)&&old.mode===mode,'No session to restore.')
 const r=retry?old:plan(p)
 const action=mode==='shell'?'Shell':mode==='codex'?'Codex':'Claude Code'
 const detail=[p.remote?p.host:'This computer',action,p.dir||'Home folder',
 p.persist&&p.device==='mac'?'Reattach to the named tmux session if available.':p.autoMux?'Uses tmux if installed on the Mac.':'',
 p.remote?'Verify this fingerprint on the other computer.\n'+hostKey(p.key).fingerprint:'',
 state.restore?(mode!=='claude'?'Restores a live tmux session or opens a fresh shell in this folder.':'Restores a live tmux session or resumes this conversation by ID.'):''].filter(Boolean).join('\n')
 const choice={}
 if(!await confirmAction(p.remote?'Connect to remote terminal?':'Start local terminal?',detail,p.remote?'Connect':'Start',state.restore?choice:null))return 'Launch cancelled.'
 check(state.slots.includes(id)&&!sessions.has(id),'Terminal changed. Try again.')
 dimensions.set(id,[cols,rows])
 connect(r,retry&&r.started===true,false)
 clearRetry(id)
 delete r.paused
 if(choice.checked&&state.restore)records.set(id,r)
 else records.delete(id)
 writeState()
 }catch(err){return err.message}
}
handle('start',(id,mode,c,r)=>authorize(id,mode,c,r))
handle('retry',(id,c,r)=>{
 const record=records.get(id)
 if(!record||sessions.has(id))return 'Session is no longer pending.'
 if(record.paused)return authorize(id,record.mode,c,r,true)
 attempt(id)
})
handle('cancel',id=>{
 if(!validId(id)||sessions.has(id))return
 forget(id);send('exit',id,0,'Restore cancelled')
})
listen('input',(t,s)=>{if(typeof s==='string'&&s.length<=131072)t.write(s)})
ipcMain.on('stop',(e,id)=>{if(trusted(e)&&validId(id)){forget(id);sessions.get(id)?.kill()}})
ipcMain.on('resize',(e,id,c,r)=>{
 if(!trusted(e)||!validId(id)||!size(c,r)||!state?.projects.some(p=>p.id===id))return
 dimensions.set(id,[c,r])
 try{sessions.get(id)?.resize(c,r)}catch{}
})

// Only query the same host and session as the connected terminal. The renderer
// supplies a profile id and a boolean, never a host, session name or command.
handle('tmuxMode',async(id,leave)=>{
 if(!validId(id)||typeof leave!=='boolean'||sleeping||!w.isFocused()||state.active!==id)return null
 const t=sessions.get(id)
 if(!t?.muxName||!t.usageEndpoint)return null
 const p=target(state,id,t.mode,local)
 if(!p||launch.muxName(p)!==t.muxName||t.usageEndpoint!=='mac:'+require('./hub').endpoint(state,'mac',local))return null
 if(!leave&&Date.now()<(t.nextModeCheck||0))return null
 t.nextModeCheck=Date.now()+1800
 const command=launch.muxCommand(t.muxName,leave,p.remote)
 const launchInfo=p.remote?require('./hub').ssh(state,app.getPath('userData'),'mac',local):{exe:'tmux',args:command,cwd:app.getPath('home')}
 if(p.remote)launchInfo.args.push(command)
 const env={...process.env}
 for(const key of ['SSH_ASKPASS','SSH_ASKPASS_REQUIRE','NODE_OPTIONS','ELECTRON_RUN_AS_NODE'])delete env[key]
 if(!p.remote)env.PATH=[path.join(app.getPath('home'),'.local/bin'),'/opt/homebrew/bin','/usr/local/bin',env.PATH].join(':')
 return new Promise(resolve=>{
  const {exe,args,cwd}=launchInfo
  const child=require('node:child_process').execFile(exe,args,{env,cwd,timeout:5000,windowsHide:true,maxBuffer:4096},(err,out)=>{
   if(err||sessions.get(id)!==t||state.active!==id||locked||sleeping||quitting)return resolve(null)
   resolve(out.trim()==='mode:copy-mode'?'copy':out.trim()==='mode:'?'live':null)
  })
  child.stdin?.on('error',()=>{})
  child.stdin?.end()
 })
})
handle('terminalMenu',(id,selected)=>{
 if(!validId(id)||state.active!==id||!w.isFocused()||typeof selected!=='boolean')return
 return new Promise(resolve=>{
  Menu.buildFromTemplate([
   {label:'Copy',enabled:selected,click:()=>resolve('copy')},
   {label:'Paste',enabled:sessions.has(id),click:()=>resolve('paste')},
   {type:'separator'},{label:'Select All',click:()=>resolve('all')},
   ...(sessions.get(id)?.muxName?[{label:'Back to live terminal',click:()=>resolve('live')}]:[])
  ]).popup({window:w,callback:()=>setImmediate(()=>resolve(null))})
 })
})
handle('paste',async id=>{
 const t=sessions.get(id)
 if(!t||state.active!==id||!w.isFocused())return {error:'Click inside the connected terminal and try again.'}
 if(state.paste==='off')return {error:'Paste is disabled. Open Device settings and set Terminal paste to Ask every time.'}
 if(busy)return {error:'Finish the open confirmation before pasting.'}
 const text=clipboard.readText()
 if(!text)return {error:'The clipboard has no plain text.'}
 if(!pasteable(text))return {error:text.length>65536?'Paste up to 65,536 characters at a time.':'Remove control characters before pasting.'}
 const lines=text.split(/\r\n|\r|\n/).length
 const label=state.projects.find(p=>p.id===id).name
 if(await confirmAction('Paste into '+label+'?',lines+' line(s), '+text.length+' characters. Pasted commands may run immediately.','Paste')&&sessions.get(id)===t&&state.active===id&&state.paste!=='off')return text
})
ipcMain.on('copy',(e,s)=>{
 if(trusted(e)&&w.isFocused()&&typeof s==='string'&&s.length<=1048576)clipboard.writeText(s)
})
