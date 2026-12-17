'use strict'
const fs=require('node:fs'),path=require('node:path'),{spawn}=require('node:child_process'),{randomUUID}=require('node:crypto')
const {DatabaseSync}=require('node:sqlite')
const {hostKey,workspace,validId,check}=require('./security')
const {validate}=require('./ui/todo-model')
const {hash}=require('./engine.cjs'),runner=require('./runner.cjs'),launch=require('./launch')
const windowsHost=require('./windows-host.cjs')
const files=['schedule.cjs','handoffs.cjs','workflows.cjs','git-ops.cjs','engine.cjs','provider.cjs','runner.cjs']
function storage(folder,state){
 const db=new DatabaseSync(path.join(folder,'orbit.sqlite'))
 db.exec('PRAGMA busy_timeout=5000')
 const version=db.prepare('PRAGMA user_version').get().user_version
 check(version<=1,'Unsupported Orbit data version')
 try{
 if(!version){
  let tasks=[]
  const dest=path.join(folder,'pre-agents')
  fs.mkdirSync(dest,{recursive:true,mode:0o700})
  for(const name of ['workspace.json','reminders.json']){
   const file=path.join(folder,name)
   if(!fs.existsSync(file))continue
   const raw=fs.readFileSync(file),data=JSON.parse(raw)
   if(name==='workspace.json')workspace(data)
   else tasks=validate(data).items.map(t=>t.id)
   const backup=path.join(dest,name+'.'+hash(raw).slice(0,16))
   if(!fs.existsSync(backup))fs.writeFileSync(backup,raw,{mode:0o600,flag:'wx'})
   check(fs.readFileSync(backup).equals(raw),'Backup verification failed')
  }
  db.exec('BEGIN IMMEDIATE')
  try{
   db.exec('CREATE TABLE config(id INTEGER PRIMARY KEY,json TEXT); CREATE TABLE links(id TEXT PRIMARY KEY, task TEXT, space TEXT, device TEXT, target TEXT, ticket TEXT, status TEXT, created INTEGER); PRAGMA user_version=1')
   const {tabs,slots,active,layout,geometry,projects}=workspace(state)
   const initial=validateSpaces({active:'default',spaces:[{id:'default',name:'Workspace',projects:projects.map(p=>p.id),tasks,memory:'',layout:{tabs,slots,active,layout,geometry}}]})
   db.prepare('INSERT INTO config VALUES(1,?)').run(JSON.stringify(initial))
   check(JSON.stringify(validateSpaces(JSON.parse(db.prepare('SELECT json FROM config WHERE id=1').get().json)))===JSON.stringify(initial),'Verify workspace migration')
   db.exec('COMMIT')
  }catch(e){db.exec('ROLLBACK');throw e}
 }
 return db
 }catch(e){db.close();throw e}
}
const pin=(s,p,local)=>p.device===local?'local':JSON.stringify([s.hosts[p.device],s.keys[p.device]])
function guidance(c,w,p,s,local,q){
 const project=w.guidance?.find(x=>x.id===p.id&&x.dir===p.dir&&x.device===p.device&&x.pin===pin(s,p,local))
 const selected=q.skillId?w.skills?.find(x=>x.id===q.skillId&&x.enabled):null
 check(!q.skillId||selected,'Choose an enabled skill.')
 const profile=q.preset?w.presets?.find(x=>x.id===q.preset):null
 check(!q.preset||profile,'Profile changed. Reopen the assignment.')
 return [!c.memoryOff&&c.memory,!w.memoryOff&&w.memory,!project?.off&&project?.text,
  q.skill&&w.custom?'User-approved skill: '+w.custom:'',
  selected?'Selected skill: '+selected.name+' v'+selected.version+'\nGuidance only. No additional permissions or tools.\n'+selected.instructions+'\nRequired tools (availability unverified): '+(selected.tools.join(', ')||'None')+'\nVerification: '+selected.verification:'',
  profile?'Agent profile: '+profile.name+'\n'+profile.guide+'\nVerification: '+profile.verify:''].filter(Boolean).join('\n')
}
function validateGuidance(w){
 const {redact}=require('./provider.cjs')
 const safe=(x,max)=>typeof x==='string'&&x.length<=max&&redact(x)===x
 for(const [key,limit] of [['presets',12],['guidance',128],['skills',12]]){
  if(w[key]===undefined)continue
  const ids=new Set()
  check(Array.isArray(w[key])&&w[key].length<=limit,'Too many saved preferences')
  for(const x of w[key]){
   check(x&&validId(x.id)&&!ids.has(x.id),'Invalid preference identifier');ids.add(x.id)
   if(key==='skills'){
    check(safe(x.name,48)&&x.name.trim()&&safe(x.version,32)&&/^[a-z0-9._-]+$/i.test(x.version)&&typeof x.enabled==='boolean'&&safe(x.instructions,1800)&&x.instructions.trim()&&safe(x.verification,600)&&x.verification.trim()&&Array.isArray(x.tools)&&x.tools.length<=8&&x.tools.every(v=>safe(v,50)&&v.trim()),'Review the skill content, version, tools and verification guide.')
   }else if(key==='guidance'){
    check(safe(x.text,1600)&&['pc','mac'].includes(x.device)&&typeof x.off==='boolean'&&typeof x.dir==='string'&&x.dir.length<=2048&&typeof x.pin==='string'&&x.pin.length<=4096,'Verify the project instructions and remove secrets.')
   }else{
    check(safe(x.name,48)&&x.name.trim()&&safe(x.guide,1400)&&safe(x.verify,600),'Check the agent name and instructions for length or secrets.')
    check(['Codex','Claude'].includes(x.provider)&&['Auto',...runner.roles].includes(x.role)&&['Adaptive','Balanced','Max','Fast'].includes(x.level)&&Object.hasOwn(require('./engine.cjs').skills,x.kind),'Invalid agent profile')
   }
  }
 }
}
function validateSpaces(c){
 check(c&&Array.isArray(c.spaces)&&c.spaces.length>0&&c.spaces.length<=64&&JSON.stringify(c).length<1500000,'Invalid workspaces')
 check(!c.memory||typeof c.memory==='string'&&c.memory.length<=1500,'Global instructions are too long')
 const ids=new Set(),tasks=new Set(),projects=new Set()
 for(const w of c.spaces){
  check(validId(w.id)&&!ids.has(w.id)&&typeof w.name==='string'&&w.name.trim()&&w.name.length<=60&&typeof w.memory==='string'&&w.memory.length<=4000,'Invalid workspace')
  validateGuidance(w)
  check(w.trimDays===undefined||[0,30,90,365].includes(w.trimDays),'Invalid history policy')
  check(w.contextLimit===undefined||[48000,100000,220000].includes(w.contextLimit),'Invalid context allowance')
  check(w.agentLimit===undefined||[1,2,3,4].includes(w.agentLimit),'Invalid workspace capacity')
  check(w.requestLimit===undefined||[6,12,24,48,96].includes(w.requestLimit),'Invalid request budget')
  check(w.claudeLimit===undefined||[0,1,2,5,10,20].includes(w.claudeLimit),'Invalid Claude budget')
  check(!w.custom||typeof w.custom==='string'&&w.custom.length<=1800,'Skill is too long')
  ids.add(w.id)
  for(const [arr,seen] of [[w.tasks,tasks],[w.projects,projects]]){
   check(Array.isArray(arr))
   for(const id of arr){check(validId(id)&&!seen.has(id));seen.add(id)}
  }
 }
 check(ids.has(c.active)&&ids.has('default'))
 return c
}
function exec(exe,args,cwd,input,env){
 return new Promise((resolve,reject)=>{
  const p=spawn(exe,args,{cwd,env,stdio:'pipe',windowsHide:true})
  let out='',error=''
  const timer=setTimeout(()=>{p.kill();reject(Error('Runner connection timed out'))},['createPR','mergePR','preflight','inventory','cleanup','terminalTree'].includes(input.action)?180000:45000)
  p.on('error',e=>{clearTimeout(timer);reject(e)})
  p.stdin.on('error',()=>{})
  p.stderr.setEncoding('utf8');p.stdout.setEncoding('utf8')
  p.stderr.on('data',v=>error=(error+v).slice(-900))
  p.stdout.on('data',v=>{out+=v;if(out.length>5000000)p.kill()})
  p.on('close',code=>{
   clearTimeout(timer)
   try{
    const msg=JSON.parse(out)
    if(msg.error)return reject(Error(msg.error))
    check(code===0&&msg.v===1&&Object.hasOwn(msg,'value'),'Invalid runner response')
    resolve(msg.value)
   }catch{reject(Error(error||'Runner unavailable. Enable or update the runner first.'))}
  })
  p.stdin.end(JSON.stringify(input))
 })
}
// This function is sent verbatim as a fixed bootstrap, never built from task fields.
async function bootstrap(){
 const fs=require('fs'),path=require('path'),os=require('os'),cp=require('child_process'),crypto=require('crypto')
 const home=os.homedir(),dir=path.join(home,'Library/Application Support/OrbitRunner')
 const label='app.orbit.agents',plist=path.join(home,'Library/LaunchAgents',label+'.plist')
 if(process.platform!=='darwin'||Number(process.versions.node.split('.')[0])<24)throw Error('Install Node.js 24 or newer on the Mac.')
 const domain='gui/'+process.getuid(),unit=domain+'/'+label,marker=path.join(dir,'enabled')
 let text=''
 process.stdin.setEncoding('utf8')
 for await(const data of process.stdin){text+=data;if(text.length>2000000)throw Error('Runner bundle too large')}
 const q=JSON.parse(text)
 if(!['install','disable','uninstall'].includes(q.action))throw Error('Invalid runner operation')
 process.umask(0o077)
 const names=['schedule.cjs','handoffs.cjs','workflows.cjs','git-ops.cjs','engine.cjs','provider.cjs','runner.cjs']
 const plain=file=>{
  const stat=fs.lstatSync(file,{throwIfNoEntry:false})
  if(stat&&(!stat.isFile()||stat.nlink!==1))throw Error('Unexpected Orbit file. Check the runner installation.')
  return !!stat
 }
 const remove=file=>{if(plain(file))fs.unlinkSync(file)}
 const replace=(file,data)=>{
  const tmp=file+'.'+crypto.randomUUID()
  fs.writeFileSync(tmp,data,{flag:'wx',mode:0o600})
  try{fs.renameSync(tmp,file)}finally{remove(tmp)}
 }
 const service=(...args)=>cp.execFileSync('/bin/launchctl',args,{stdio:'ignore',timeout:8000})
 const loaded=()=>cp.spawnSync('/bin/launchctl',['print',unit],{stdio:'ignore',timeout:5000}).status===0
 const clearRelease=folder=>{
  if(!fs.lstatSync(folder).isDirectory())return
  for(const name of names)remove(path.join(folder,name))
  if(!fs.readdirSync(folder).length)fs.rmdirSync(folder)
 }
 if(fs.lstatSync(dir,{throwIfNoEntry:false})?.isSymbolicLink())throw Error('Unexpected runner directory')
 // Serialize setup from different desktops. SQLite releases the lock on process exit.
 if(q.action==='install')fs.mkdirSync(dir,{recursive:true,mode:0o700})
 const lockFile=path.join(dir,'setup.sqlite')
 plain(lockFile)
 const lock=fs.existsSync(dir)?new (require('node:sqlite').DatabaseSync)(lockFile):null
 try{
 lock?.exec('PRAGMA busy_timeout=5000; BEGIN IMMEDIATE')
 const previous=plain(plist)?fs.readFileSync(plist):null
 if(previous&&(!previous.includes(label)||!previous.includes('OrbitRunner')))throw Error('Another service owns this launch agent')
 const active=loaded()
 if(active&&!previous)throw Error('Check the existing Orbit service before updating')
 plain(marker)
 if(q.action==='install'){
  fs.mkdirSync(path.dirname(plist),{recursive:true})
  const release='release-'+crypto.randomUUID(),folder=path.join(dir,release)
  fs.mkdirSync(folder,{mode:0o700})
  let swapped=false,unloaded=false,started=false
  try{
   for(const name of names){
    const file=path.join(folder,name)
    fs.writeFileSync(file,Buffer.from(q.bytes[name],'base64'),{flag:'wx',mode:0o600})
    if(crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex')!==q.hashes[name])throw Error('Runner integrity check failed')
   }
   const entry=path.join(folder,'runner.cjs')
   const version=cp.execFileSync(process.execPath,['-e','process.stdout.write(require(process.argv[1]).version)',entry],{encoding:'utf8',timeout:10000})
   if(!version||version!==q.version)throw Error('Runner version mismatch')
   const escape=x=>x.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
   const args=[process.execPath,entry,'tick',dir].map(x=>'<string>'+escape(x)+'</string>').join('')
   const body='<plist version="1.0"><dict><key>Label</key><string>'+label+'</string><key>ProgramArguments</key><array>'+args+'</array><key>StartInterval</key><integer>60</integer><key>EnvironmentVariables</key><dict><key>PATH</key><string>'+escape(process.env.PATH)+'</string></dict></dict></plist>'
   if(active){service('bootout',unit);unloaded=true}
   replace(plist,body);swapped=true
   service('bootstrap',domain,plist);started=true
   if(!loaded())throw Error('Runner service did not start')
   replace(marker,release)
  }catch(error){
   try{
    if(started||swapped&&loaded())service('bootout',unit)
    if(swapped){if(previous)replace(plist,previous);else remove(plist)}
    if(unloaded)service('bootstrap',domain,plist)
    clearRelease(folder)
   }catch{throw Error('Update interrupted. Check the Mac runner service before trying again.')}
   throw error
  }
 }else{
  if(active)service('bootout',unit)
  if(loaded())throw Error('Unable to stop the runner service')
  remove(plist);remove(marker)
  if(q.action==='uninstall'&&fs.existsSync(dir)){
   for(const name of names)remove(path.join(dir,name))
   for(const name of fs.readdirSync(dir))if(/^release-[a-f0-9-]{36}$/.test(name))clearRelease(path.join(dir,name))
  }
 }
 }finally{lock?.close()}
 process.stdout.write(JSON.stringify({v:1,value:true}))
}
function ssh(state,folder,device='mac',local='pc'){
 const host=state.hosts[device],key=state.keys[device]
 const [exe,args,cwd,pin]=launch({mode:'shell',id:'runner',device,host,key,automatic:true},local,undefined,folder)
 const f=path.join(folder,pin.file)
 if(!fs.existsSync(f))fs.writeFileSync(f,pin.entry,{flag:'wx',mode:0o600})
 check(fs.lstatSync(f).isFile()&&fs.readFileSync(f,'utf8')===pin.entry,'SSH pin changed')
 args.pop();args[args.indexOf('-tt')]='-T'
 return {exe,args,cwd}
}
function endpoint(state,device,local){
 if(device===local)return 'local'
 check(['mac','pc'].includes(device)&&state.hosts[device]&&state.keys[device],'Configure SSH in Device settings')
 return hash(state.hosts[device]+' '+state.keys[device])
}
function transport(folder,state,device,local,q){
 const env={...process.env}
 for(const k of ['NODE_OPTIONS','SSH_ASKPASS','SSH_ASKPASS_REQUIRE','CLAUDECODE','ELECTRON_RUN_AS_NODE'])delete env[k]
 if(local==='mac')env.PATH=[path.join(require('os').homedir(),'.local/bin'),'/opt/homebrew/bin','/usr/local/bin',env.PATH].join(':')
 if(device===local){
  const base=path.join(folder,'runner')
  fs.mkdirSync(base,{recursive:true,mode:0o700})
  for(const name of files){
   const data=fs.readFileSync(path.join(__dirname,name)),file=path.join(base,name)
   if(!fs.existsSync(file)||!fs.readFileSync(file).equals(data)){
    const tmp=file+'.'+randomUUID();fs.writeFileSync(tmp,data,{mode:0o600,flag:'wx'});fs.renameSync(tmp,file)
   }
  }
  return exec(process.execPath,[path.join(base,'runner.cjs'),'rpc',base],base,{...q,v:1},{...env,ELECTRON_RUN_AS_NODE:'1'})
 }
 const {exe,args,cwd}=ssh(state,folder,device,local)
 if(device==='pc'){
  check(local==='mac'&&!['install','disable','uninstall'].includes(q.action),'Manage Windows hosting on the PC')
  args.push(windowsHost.command(files).shell)
  return exec(exe,args,cwd,{...q,v:1},env)
 }
 const prefix='export PATH="$HOME/.local/bin:/opt/homebrew/bin:/usr/local/bin:$PATH"; cd "$HOME" || exit 1; '
 if(['install','disable','uninstall'].includes(q.action)){
  const bytes={},hashes={}
  if(q.action==='install')for(const n of files){
   const b=fs.readFileSync(path.join(__dirname,n));bytes[n]=b.toString('base64');hashes[n]=hash(b)
  }
  const code='('+bootstrap.toString()+')().catch(e=>{console.error(e.message);process.exitCode=1})'
  args.push(prefix+"exec node -e '"+code.replaceAll("'","'\\''")+"'")
  return exec(exe,args,cwd,{action:q.action,version:runner.version,bytes,hashes},env)
 }
 args.push(prefix+'d="$HOME/Library/Application Support/OrbitRunner"; test -f "$d/enabled" || { echo "Enable the Mac runner first" >&2; exit 1; }; rel=$(cat "$d/enabled") || exit 1; case "$rel" in 1) entry="$d/runner.cjs";; release-*) revision="${rel#release-}"; case "$revision" in ""|*[!a-f0-9-]*) exit 1;; esac; entry="$d/$rel/runner.cjs";; *) exit 1;; esac; exec node "$entry" rpc "$d"')
 return exec(exe,args,cwd,{...q,v:1},env)
}
// A runner commit and a desktop checklist write cannot share a transaction.
// Keep polling across a restart until both sides have acknowledged the same run.
function recordStatus(db,link,r){
 const approved=r.state==='Approved'
 const pending=approved&&['Syncing approval','Syncing checklist'].includes(link.status)
 db.exec('BEGIN IMMEDIATE')
 try{
  if(approved&&r.next&&link.status!=='Approved'){
   check(validId(r.next)&&r.next!==link.id,'Invalid recurring run')
   db.prepare('INSERT OR IGNORE INTO links VALUES(?,?,?,?,?,?,?,?)').run(r.next,link.task,link.space,link.device,link.target,r.next,'Scheduled',Date.now())
  }
  const status=pending&&!r.next?'Syncing checklist':r.waiting?'Waiting for capacity':r.state
  const changed=db.prepare('UPDATE links SET status=? WHERE id=? AND status=?').run(status,link.id,link.status)
  if(changed.changes&&pending)r.syncTask=link.task
  db.exec('COMMIT')
 }catch(e){db.exec('ROLLBACK');throw e}
}
function hub({folder,state,local,handle,confirmAction,available}){
 const db=storage(folder,state())
 const config=()=>validateSpaces(JSON.parse(db.prepare('SELECT json FROM config WHERE id=1').get().json))
 handle('spaceSave',c=>{
  validateSpaces(c)
  const {redact}=require('./provider.cjs')
  for(const text of [c.memory,...c.spaces.flatMap(w=>[w.memory,w.custom])])check(!text||redact(text)===text,'Remove credentials from workspace preferences.')
  db.prepare('UPDATE config SET json=? WHERE id=1').run(JSON.stringify(validateSpaces(c)))})
 const sending=new Set()
 let ticking=false
 const tick=async()=>{
  if(ticking||!available())return
  ticking=true
  try{
   if(fs.existsSync(path.join(folder,'runner','runs.sqlite')))await transport(folder,state(),local,local,{action:'tick'})
  }catch{}
  try{
   if(local==='pc'&&fs.existsSync(path.join(folder,'windows-host','runs.sqlite'))&&windowsHost.status(folder,process.env.LOCALAPPDATA)==='on'){
    const env={...process.env,ELECTRON_RUN_AS_NODE:'1'}
    delete env.NODE_OPTIONS
    await new Promise(resolve=>require('node:child_process').execFile(process.execPath,['-e',windowsHost.command(files,'tick').source],{cwd:folder,windowsHide:true,timeout:45000,env},resolve))
   }
  }catch{}finally{ticking=false}
 }
 setInterval(tick,30000).unref();tick()
 handle('agent',async q=>{
  check(q&&typeof q.action==='string'&&JSON.stringify(q).length<60000)
  const action=q.action,s=state()
  if(['windowsStatus','enableWindows','disableWindows'].includes(action)){
   check(local==='pc'&&process.platform==='win32','Manage hosting on Windows')
   const localData=process.env.LOCALAPPDATA
   if(action==='windowsStatus')return windowsHost.status(folder,localData)
   const enable=action==='enableWindows'
   const detail=enable?'Allow this Windows account to run agent tasks from another Orbit computer over existing SSH access. Install a verified runner in this profile, with a separate job database. Requires Node 24+ on the Windows SSH path. Keep Orbit open for scheduled starts. No network listener or service will be added.':'Stop new managed connections and scheduled starts. Existing workers can finish. Files, program versions and history stay on disk.'
   if(!await confirmAction('Windows agent hosting',detail,enable?'Enable hosting':'Disable hosting'))return null
   return windowsHost.configure(folder,localData,files,enable)
  }
  if(action==='list')return {catalog:config(),links:db.prepare('SELECT id,task,space,device,status,created FROM links ORDER BY created DESC').all()}
  if(action==='terminalTree'){
   const selected=config(),w=selected.spaces.find(x=>x.id===selected.active)
   const p=s.projects.find(x=>x.id===q.project)
   check(p&&w.projects.includes(p.id)&&w.tasks.includes(q.task)&&p.dir&&p.dir!=='~','Choose a saved project for this task')
   const target=endpoint(s,p.device,local)
   const location=p.device===local?'This computer':s.hosts[p.device]+'\n'+hostKey(s.keys[p.device]).fingerprint
   const id=randomUUID()
   if(!await confirmAction('Create a separate Git worktree?',location+'\n'+p.dir+'\n\nCreate orbit/task-'+id+' at HEAD under OrbitWorktrees in your application data. Uncommitted changes stay in the original folder. Only continue for a trusted repository. The new branch and files will remain after closing the terminal.','Create worktree'))return null
   const next=state(),source=next.projects.find(x=>x.id===p.id)
   check(source?.dir===p.dir&&source.device===p.device&&config().active===w.id&&endpoint(next,p.device,local)===target,'Project changed')
   const helper=require('./terminal-tree.cjs').command()
   const input={action,id,dir:p.dir},env={...process.env}
   delete env.NODE_OPTIONS
   delete env.SSH_ASKPASS
   let result
   if(p.device===local){
    if(local==='mac')env.PATH='/opt/homebrew/bin:/usr/local/bin:'+env.PATH
    result=await exec(process.execPath,['-e',helper.source],folder,input,{...env,ELECTRON_RUN_AS_NODE:'1'})
   }else{
    const {exe,args,cwd}=ssh(next,folder,p.device,local)
    result=await exec(exe,[...args,p.device==='mac'?helper.mac:helper.windows],cwd,input,env)
   }
   check(result?.branch==='orbit/task-'+id&&typeof result.dir==='string'&&result.dir.length<=2048&&!/[\p{Cc}\p{Cf}]/u.test(result.dir)&&result.dir.split(/[\\/]/).includes(id.slice(0,13)),'Invalid worktree response')
   return {dir:result.dir,branch:result.branch}
  }
  if(['install','disable','uninstall','probe','submit'].includes(action)){
   const p=s.projects.find(x=>x.id===q.project)
   check(p,'Choose a terminal profile')
   const device=p.device,target=endpoint(s,device,local)
   const host=device===local?'This computer':s.hosts[device]+'\n'+hostKey(s.keys[device]).fingerprint
   if(['install','disable','uninstall'].includes(action)){
    check(device!==local&&device==='mac','Select a remote Mac')
    const detail=action==='install'?'Install or update seven runner files under ~/Library/Application Support/OrbitRunner and a user LaunchAgent that checks for scheduled tasks every minute. Requires Node 24+ and a logged-in Mac.':'Stop scheduled checks and disable new connections. Existing jobs may finish. Output and history stay on disk.'+(action==='uninstall'?' Remove the runner files.':'')
    if(!await confirmAction('Mac background agents',host+'\n\n'+detail,action==='install'?'Enable':action))return null
    await transport(folder,s,device,local,{action})
    if(action!=='install')return {disabled:true}
   }
   if(action!=='submit'){
    if(device!==local&&action==='probe'&&!await confirmAction('Check the remote runner?',host,'Check'))return null
    const info=await transport(folder,s,device,local,{action:'probe'})
    check(info.version===runner.version,'Update the runner on the execution computer')
    return info
   }
   const c=config(),w=c.spaces.find(w=>w.id===c.active)
   check(w.projects.includes(p.id)&&validId(q.task)&&w.tasks.includes(q.task),'Task or project is outside this workspace')
   const t=validate(JSON.parse(fs.readFileSync(path.join(folder,'reminders.json'),'utf8'))).items.find(x=>x.id===q.task)
   check(t&&!t.done&&p.dir&&p.dir!=='~','Choose a specific project folder in the terminal profile')
   const {notes,kind,level,role,provider,model,auth,autonomy,attach,reference,when,repeat,zone,after,minutes,parallel,corrections}=q
   if(after)check(db.prepare('SELECT id FROM links WHERE id=? AND space=? AND target=?').get(after,w.id,target),'Choose a dependency on the same computer')
   const job={trimDays:w.trimDays??0,contextLimit:w.contextLimit??220000,missedPolicy:q.missedPolicy,agentLimit:w.agentLimit??2,requestLimit:w.requestLimit??24,claudeLimit:w.claudeLimit??0,mix:q.mix,workspace:w.id,zone,after,id:randomUUID(),ticket:q.ticket,dir:p.dir,title:t.title,notes,kind,level,role,provider,model,auth,autonomy,attach,reference,when,repeat,minutes,parallel,corrections,memory:guidance(c,w,p,s,local,q)}
   runner.validate(job)
   const billing=provider==='Claude'?'Claude API · billed per use':auth==='chatgpt'?'Codex · ChatGPT account':'Codex · '+auth+' · usage charges may apply'
   const extra=job.mix&&job.mix!=='Off'?'\nBoth Codex ('+auth+') and Claude API may receive project content and incur usage charges. Second provider: '+job.mix:''
   const budget=job.requestLimit+' provider requests per run · '+job.agentLimit+' concurrent per workspace on this computer'+(job.claudeLimit&&(extra||provider==='Claude')?'\nClaude SDK budget per run: $'+job.claudeLimit+' (actual charges can differ)':'')
   if(!await confirmAction('Authorize this task?',host+'\n'+p.dir+'\n\n'+t.title+'\n'+billing+extra+'\n'+autonomy+' · '+minutes+' min per phase\n'+budget+(job.trimDays?'\nClear instructions, messages and prior attempts '+job.trimDays+' days after approval. Files and final evidence stay.':'')+'\n\nSend the brief, instructions and selected project text to this provider. Changes stay in a separate output folder. Parallel Git tasks may create local specialist branches and checkpoint commits. Nothing is pushed automatically.'+(when?'\nSchedule: '+new Date(when).toLocaleString()+' · ' +repeat+' · Missed start: '+(job.missedPolicy||'Run once')+(repeat==='Once'?'':' until cancelled. Each occurrence may use provider credits.'):after?'After approval of prior task':''),'Authorize'))return null
   check(endpoint(state(),device,local)===target,'Target changed')
   const old=db.prepare('SELECT * FROM links WHERE ticket=?').get(job.ticket)
   if(old){
    check(old.task===t.id&&old.space===w.id&&old.target===target&&old.device===device,'Submission belongs to another task or computer')
    return {id:old.id}
   }
   db.prepare('INSERT INTO links VALUES(?,?,?,?,?,?,?,?)').run(job.id,t.id,w.id,device,target,job.ticket,'Submitting',Date.now())
   sending.add(job.id)
   try{
    // A lost response is ambiguous. Keep the original link for reconciliation.
    const result=await transport(folder,s,device,local,{action:'submit',job}).catch(()=>null)
    if(result){
     check(result.id===job.id&&result.ticket===job.ticket,'Runner identity mismatch')
     db.prepare('UPDATE links SET status=? WHERE id=?').run(result.state,job.id)
    }
   }finally{sending.delete(job.id)}
   return {id:job.id}
  }
  const link=db.prepare('SELECT * FROM links WHERE id=?').get(q.id)
  check(link&&endpoint(s,link.device,local)===link.target,'Reconnect the original device before managing this run')
  if(action==='acknowledge'){
   check(link.status==='Syncing checklist'||link.status==='Approved','No checklist update pending')
   db.prepare("UPDATE links SET status='Approved' WHERE id=? AND status='Syncing checklist'").run(link.id)
   return true
  }
  const rpc=msg=>transport(folder,s,link.device,local,{...msg,id:link.id})
  if(link.status==='Not received'){
   if(action==='read')return {id:link.id,state:link.status}
   check(action==='forget','This task was never delivered')
   if(!await confirmAction('Dismiss this submission?','No work was started. The reminder will stay in your checklist.','Dismiss'))return null
   db.prepare('DELETE FROM links WHERE id=? AND status=?').run(link.id,link.status)
   return {id:link.id,state:'Forgotten'}
  }
  if(link.status==='Submitting'){
   check(action==='read'&&!sending.has(link.id),'Waiting for submission')
   const r=await rpc({action:'reconcile',ticket:link.ticket})
   check(r.id===link.id&&(r.state==='Not received'||r.ticket===link.ticket)&&typeof r.state==='string','Invalid submission response')
   db.prepare('UPDATE links SET status=? WHERE id=? AND status=?').run(r.state,link.id,link.status)
   return r
  }
  if(action==='preview'){
   check(typeof q.name==='string'&&/\.html?$/i.test(q.name)&&['desktop','phone'].includes(q.mode),'Invalid preview')
   const html=await rpc({action:'artifact',name:q.name})
   check(available(),'Workspace locked')
   return require('./preview.cjs')(html,q.mode)
  }
  if(action==='editor'){
   check(link.device===local,'Open the output directory on the execution computer.')
   const r=await rpc({action:'read'})
   const root=path.join(fs.realpathSync(folder),'runner','outputs'),dir=r.output
   const name=path.basename(dir)
   check(path.dirname(dir)===root&&(name===link.id||name.startsWith(link.id+'-')&&/^[0-9a-f]{16}$/.test(name.slice(link.id.length+1)))&&fs.realpathSync(dir)===dir,'Invalid output folder')
   if(await confirmAction('Open isolated files in VS Code?',dir+'\nInspect generated files before trusting this folder.','Open')){
    const possible=local==='mac'?['/Applications/Visual Studio Code.app/Contents/Resources/app/bin/code']:[path.join(process.env.LOCALAPPDATA||'','Programs/Microsoft VS Code/Code.exe'),path.join(process.env.ProgramFiles||'','Microsoft VS Code/Code.exe')]
    const exe=possible.find(p=>path.isAbsolute(p)&&fs.existsSync(p))
    check(exe,'Install VS Code in the default location or copy the path from Review.')
    const p=spawn(exe,['--new-window',dir],{detached:true,stdio:'ignore',windowsHide:false})
    p.on('error',()=>{});p.unref()
   }
   return true
  }
  if(action==='history')return rpc({action,step:q.step})
  if(action==='inventory')return rpc({action,rev:q.rev})
  if(action==='cleanup'){
   const items=await rpc({action:'inventory',rev:q.rev})
   const item=items.find(x=>x.id===q.name)
   check(item&&!item.reason,'This item is no longer available for cleanup')
   if(!await confirmAction('Remove this local '+item.kind+'?',item.name+'\n'+item.commit+'\n\nThis removes a recovery copy on the execution computer. The current task output and remote branches stay in place.','Remove'))return null
  }
  let confirmed
  if(action==='createPR'||action==='mergePR'){
   const preview=await rpc({action:'preflight',rev:q.rev})
   const detail=[preview.title,'github.com/'+preview.repo,preview.branch+' → '+preview.base,preview.head,preview.pr,action==='mergePR'?'GitHub may queue the merge or enable auto-merge.':'Publish the reviewed changes and task title on GitHub.'].filter(Boolean).join('\n')
   if(!await confirmAction(action==='mergePR'?'Merge pull request?':'Create pull request?',detail,action==='mergePR'?'Merge PR':'Push & create PR'))return null
   confirmed=hash(JSON.stringify(preview))
  }
  check(['catchUp','skip','cleanup','checkPR','recover','read','forget','reassign','start','pause','resume','cancel','message','retry','accept','artifact','createPR','mergePR'].includes(action))
  if(action==='recover'){
   const r=await rpc({action:'read'})
   check(r.rev===q.rev&&r.conflict&&r.state==='Blocked','Refresh the run before continuing')
   if(!await confirmAction('Continue in a fresh worktree?', 'Keep the existing folder untouched at '+r.output+' and continue from the saved checkpoint. Remaining steps and review can use the authorized provider budget.', 'Use fresh folder'))return null
  }
  if(action==='skip'||action==='catchUp'){
   const current=await rpc({action:'read'})
   check(current.state==='Missed start'&&current.rev===q.rev,'Refresh this schedule')
   if(!await confirmAction(current.title,action==='skip'?'Skip elapsed occurrences and wait for the next scheduled time?':'Start one missed occurrence with the originally authorized provider and budget?',action==='skip'?'Skip':'Run once'))return null
  }
  if(action==='cancel'||action==='forget'){
   const r=await rpc({action:'read'})
   const deleting=action==='forget'
   const stop=deleting&&!['Approved','Cancelled','Failed','Blocked','Ready for review'].includes(r.state)
   if(deleting){
    check(!sending.has(link.id)&&!link.status.startsWith('Syncing'),'Wait for the last update to finish.')
    check(q.rev===undefined||q.rev===r.rev,'Run updated. Refresh before deleting.')
   }
   const info=deleting?(stop?'Cancel this run and delete its history? ':'Delete this run history? ')+
    'The task, files and branches will stay. Cleanup for this run will no longer be available.':'Stop this run and retain its files?'
   if(!await confirmAction(r.title,info,deleting?(stop?'Cancel and delete':'Delete history'):'Cancel run'))return null
   if(deleting){
    let revision=r.rev
    if(stop){
     const cancelled=await rpc({action:'cancel',rev:r.rev})
     check(cancelled.id===link.id&&cancelled.state==='Cancelled','Refresh before deleting.')
     revision=cancelled.rev
     recordStatus(db,link,cancelled)
    }
    try{
     const removed=await rpc({action:'forget',rev:revision})
     check(removed.id===link.id&&removed.state==='Forgotten','Deletion not confirmed.')
    }catch(e){
     if(r.state==='Ready for review'&&e.message.includes('Action unavailable'))throw Error('Update the runner in Settings to delete unapproved results.')
     throw e
    }
    db.prepare('DELETE FROM links WHERE id=?').run(link.id)
    return true
   }
  }
  if(action==='accept'){
   check(!sending.has(link.id)&&link.status==='Ready for review','Refresh before approving')
   check(db.prepare("UPDATE links SET status='Syncing approval' WHERE id=? AND status='Ready for review'").run(link.id).changes===1,'Approval already pending')
   link.status='Syncing approval';sending.add(link.id)
  }else check(!sending.has(link.id),'Approval in progress')
  let r
  try{r=await rpc({action,confirmed,rev:q.rev,text:q.text,name:q.name,step:q.step,role:q.role,effort:q.effort})}
  finally{if(action==='accept')sending.delete(link.id)}
  if(action==='artifact')return r
  check(r.id===link.id&&typeof r.state==='string','Invalid run response')
  const space=config().spaces.find(w=>w.id===link.space)
  if(link.status!==r.state&&space?.notifications&&['Ready for review','Awaiting approval','Needs clarification','Missed start','Failed','Blocked'].includes(r.state)){
   const {Notification}=require('electron')
   if(Notification.isSupported())new Notification({title:'Orbit · '+space.name,body:r.state,silent:!space.sound}).show()
  }
  recordStatus(db,link,r)
  return r
 })
 return db
}
module.exports=Object.assign(hub,{files,storage,guidance,recordStatus,validateSpaces,transport,ssh,endpoint,bootstrap})

