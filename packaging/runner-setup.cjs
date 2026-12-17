'use strict'
// Offline Windows-to-Mac assignment. Intercept every runner operation before
// it reaches transport. No approval, SSH, provider use or install is possible.
const {app,ipcMain}=require('electron')
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const wait=require('node:timers/promises').setTimeout
const root=process.env.ORBIT_TEST_ARCHIVE||path.resolve(__dirname,'..')
const dir=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'orbit-setup-'))
app.setPath('userData',dir)
const state=require(path.join(root,'security')).initialWorkspace('mac')
state.projects[0].dir='/tmp/example'
state.hosts.mac='user@fixture.invalid'
state.keys.mac='ssh-ed25519 '+Buffer.concat([Buffer.from('0000000b7373682d6564323535313900000020','hex'),Buffer.alloc(32,1)]).toString('base64')
state.projects.push({...state.projects[0],id:'other',name:'Windows',device:'pc'})
fs.writeFileSync(path.join(dir,'workspace.json'),JSON.stringify(state))
fs.writeFileSync(path.join(dir,'reminders.json'),JSON.stringify({preset:'simple',groups:[],items:[{title:'Update release notes',id:'draft',group:'',date:'',time:'',done:false}]}))
const handle=ipcMain.handle.bind(ipcMain)
const starts=[],copies=[],input=[]
let probes=0
let reason='Enable the Mac runner first',cancel=true,submissions=0,installs=0,delay=0
ipcMain.handle=(name,fn)=>handle(name,async(e,...args)=>{
 if(name==='start'){starts.push(args.slice(0,2));return 'Launch cancelled.'}
 if(name!=='agent'||args[0].action==='list')return fn(e,...args)
 const {action,project}=args[0]
 assert.equal(project,'terminal')
 if(action==='probe'){
  probes++
  await wait(delay)
  if(!reason)return {auth:'chatgpt',models:[{id:'synthetic'}],claude:true,managedClaude:false}
  throw Error(reason)
 }
 if(action==='install'){installs++;return cancel?null:{auth:'chatgpt',models:[{id:'synthetic'}]}}
 if(action==='submit'){assert.equal(args[0].provider,'Codex');submissions++;return null}
 throw Error('Unexpected fixture action')
})
app.once('browser-window-created',(_,w)=>w.webContents.once('did-finish-load',async()=>{
 const js=q=>w.webContents.executeJavaScript(q)
 const click=a=>js('document.querySelector(\'[data-go="'+a+'"]\').click()')
 const until=async q=>{
  for(let i=0;i<100;i++){if(await js(q))return;await wait(40)}
  throw Error('Timeout waiting for '+q)
 }
 const select=id=>js("$('#ag-project').value='"+id+"';$('#ag-project').dispatchEvent(new Event('change'))")
 try{
  ipcMain.removeAllListeners('copy')
  ipcMain.on('copy',(_,value)=>copies.push(value))
  ipcMain.on('input',(_,id,value)=>input.push(value))
  w.setSize(850,570)
  await until("!!document.querySelector('.todo-text')")
  await js("local='pc';$('.todo-text').click();$('.assignTask').click();$('#ag-modeManaged').click()")
  await until("!!$('#ag-notes')")
  await js("$('#ag-notes').value='Keep this draft';$('#agentModal').scrollTop=9999")
  const visible="!$('[data-go=setupRunner]').hidden"
  await click('submit')
  await until(visible)
  assert(await js("!$('#ag-error').textContent.includes('Error invoking')&&$('[data-go=setupRunner]').getBoundingClientRect().bottom<=innerHeight"))
  assert.equal(installs,0)
  await click('setupRunner')
  await until("$('#ag-info').textContent==='Cancelled'")
  assert(await js(visible))
  await select('other')
  assert(!await js(visible))
  await select('terminal')
  reason='Host key verification failed.'
  await click('probe')
  await until("$('#ag-error').textContent==='Host key verification failed.'")
  assert(!await js(visible))
  reason='Update the runner on the execution computer'
  delay=300
  await click('probe')
  await select('other')
  await wait(500)
  assert(!await js(visible))
  await select('terminal')
  delay=0
  await click('probe')
  await until(visible)
  cancel=false
  await click('setupRunner')
  await until("$('#ag-model').options.length===2")
  assert(await js("$('#ag-notes').value==='Keep this draft'&&!$('[data-go=submit]').hidden"))
  assert.equal(installs,2)
  assert.equal(submissions,0)
  await click('submit')
  await wait(200)
  assert.equal(submissions,1)
  const provider=name=>js("$('#ag-provider').value="+JSON.stringify(name)+";$('#ag-provider').dispatchEvent(new Event('change'))")
  const before=probes
  await provider('Manual Claude handoff')
  assert(await js("$('#ag-managed').hidden&&$('[data-go=submit]').textContent==='Review brief'"))
  await js("$('#ag-attach').value='notes.md';$('#ag-url').value='https://example.invalid';$('#ag-notes').value='Keep <strong>this</strong> draft'")
  await click('submit')
  await until("!!$('[data-go=openBrief]')")
  assert(await js("!$('#ag-reviewBrief strong')&&$('#ag-reviewBrief pre').textContent.includes('notes.md')"))
  assert.equal(probes,before)
  assert.equal(starts.length+copies.length,0)
  await click('backBrief')
  assert(await js("!$('#ag-draft').hidden&&$('#ag-notes').value==='Keep <strong>this</strong> draft'"))
  reason=''
  await provider('Claude')
  await click('submit')
  await until("!$('[data-go=useHandoff]').hidden")
  assert.equal(submissions,1)
  await click('useHandoff')
  await until("!!$('[data-go=openBrief]')")
  await click('openBrief')
  await until("!$('#agentModal').open&&!live.has('terminal')")
  assert.deepEqual(starts,[['terminal','claude']])
  assert.match(copies[0],/Keep <strong>this<\/strong> draft/)
  assert.equal(probes,before+1)
  await js("start(s.projects[0],'shell',{running:true})")
  await js("$('.todo-text').click();$('.assignTask').click();$('#ag-modeManaged').click()")
  await until("!!$('#ag-notes')")
  assert.equal(await js("$('#ag-provider').value"),'Codex')
  await provider('Manual Claude handoff')
  await js("$('#ag-notes').value='Check both builds';$('#agentModal').scrollTop=0")
  const shot=async name=>{
   if(!process.env.ORBIT_FIXTURE_SHOTS)return
   for(let i=0;i<3;i++){
    w.webContents.invalidate()
    await wait(450)
    try{
     fs.writeFileSync(path.join(process.env.ORBIT_FIXTURE_SHOTS,name+'.png'),(await w.webContents.capturePage()).toPNG())
     break
    }catch(error){if(i===2||error.message!=='UnknownVizError')throw error}
   }
  }
  await shot('handoff-choice')
  await click('submit')
  await until("!!$('[data-go=copyBrief]')")
  assert(await js("!$('[data-go=openBrief]')&&$('[data-go=copyBrief]').getBoundingClientRect().bottom<=innerHeight"))
  await shot('handoff-review')
  await click('copyBrief')
  await wait(200)
  assert(await js("live.get('terminal').mode==='shell'&&live.get('terminal').running"))
  assert.match(copies[1],/Check both builds/)
  assert.equal(copies.length,2)
  await js("live.get('terminal').mode='codex';$('.todo-text').click();$('.assignTask').click();$('#ag-modeManaged').click()")
  await until("!!$('#ag-notes')")
  await provider('Manual Claude handoff')
  await click('submit')
  await until("!!$('[data-go=copyBrief]')")
  assert(await js("!$('[data-go=openBrief]')"))
  await click('copyBrief')
  await wait(180)
  assert(await js("live.get('terminal').mode==='codex'&&live.get('terminal').running"))
  assert.equal(copies.length,3)
  assert.equal(starts.length,1)
  assert.equal(input.length,0)
  assert.equal(submissions,1)
  assert.equal(probes,before+1)
  assert.equal(JSON.parse(fs.readFileSync(path.join(dir,'reminders.json'),'utf8')).items[0].done,false)
  console.log('PASS: subscription handoff, existing shell, explicit clipboard and launch, no terminal input or provider submission')
  console.log('PASS: inline Mac setup, cancel, stale project, unrelated SSH errors, draft retention and separate submission')
  app.quit()
 }catch(error){console.error(error);app.exit(1)}
}))
require(path.join(root,'main.js'))
setTimeout(()=>app.exit(1),35000)
