'use strict'
// Use real workspace, reminder, authorization and launch code with a fake PTY.
// No shell, network connection, real clipboard or provider is used.
const {app,ipcMain,dialog}=require('electron')
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const wait=require('node:timers/promises').setTimeout
const root=process.env.ORBIT_TEST_ARCHIVE||path.resolve(__dirname,'..')
const dir=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'orbit-task-tabs-'))
app.setPath('userData',dir)
const state=require(path.join(root,'security')).initialWorkspace('mac')
state.hosts.mac='user@fixture.invalid'
state.keys.mac='ssh-ed25519 '+Buffer.concat([Buffer.from('0000000b7373682d6564323535313900000020','hex'),Buffer.alloc(32,4)]).toString('base64')
state.projects[0].name='Mobile'
state.projects[0].dir=process.platform==='win32'?'/tmp/project':dir
state.projects[0].persist=process.platform==='darwin'
state.projects.push({...state.projects[0],id:'second',name:'Web'})
state.tabs=state.slots=['terminal','second']
state.layout=1
const file=path.join(dir,'workspace.json')
fs.writeFileSync(file,JSON.stringify(state))
const items=['Review sign-in','Update onboarding'].map((title,i)=>({id:'todo-'+i,title,done:false,group:'',date:'',time:''}))
fs.writeFileSync(path.join(dir,'reminders.json'),JSON.stringify({preset:'simple',groups:[],items}))
const launches=[],input=[],copies=[],requests=[]
const handle=ipcMain.handle.bind(ipcMain)
ipcMain.handle=(name,fn)=>handle(name,async(e,...args)=>{
 if(name==='tmuxMode'||name==='usage')return null
 if(name==='agent'&&args[0].action!=='list'){requests.push(args[0].action);throw Error('Unexpected runner request')}
 return fn(e,...args)
})
require(path.join(root,'node_modules/node-pty')).spawn=(exe,args)=>{
 launches.push([exe,...args].join(' '))
 return {onData(cb){cb('Orbit connected\r\n')},onExit(){},resize(){},kill(){},write(data){input.push(data)}}
}
let approve=false
dialog.showMessageBox=async()=>({response:approve?1:0,checkboxChecked:true})
app.once('browser-window-created',(_,w)=>{
 w.isVisible=()=>true
 w.webContents.once('did-finish-load',async()=>{
  ipcMain.removeAllListeners('copy')
  ipcMain.on('copy',(_,text)=>copies.push(text))
  const js=q=>w.webContents.executeJavaScript(q)
  const click=a=>js('document.querySelector(\'[data-go="'+a+'"]\').click()')
  const until=async q=>{
   for(let i=0;i<120;i++){if(await js(q))return;await wait(50)}
   throw Error('Timeout waiting for '+q+' '+await js("$('#ag-error')?.textContent"))
  }
  const shot=async name=>{
   if(!process.env.ORBIT_FIXTURE_SHOTS)return
   for(let i=0;i<3;i++){
    w.webContents.invalidate();await wait(450)
    try{
     await w.webContents.capturePage()
     await wait(500)
     fs.writeFileSync(path.join(process.env.ORBIT_FIXTURE_SHOTS,name+'.png'),(await w.webContents.capturePage()).toPNG())
     return
    }catch(e){if(i===2||e.message!=='UnknownVizError')throw e}
   }
  }
  try{
   w.setSize(1120,760)
   await until("!!document.querySelector('.todo-text')")
   await js("start(s.projects[0],'shell',{running:true})")
   await js("start(s.projects[1],'shell',{running:true})")
   await js("$('.todo-text').click();$('.assignTask').click()")
   await until("!!$('#ag-terminal')")
   assert(await js("$('#ag-advanced').hidden&&$('#ag-cli').value==='claude'"))
   await js("$('#ag-notes').value='Check the error and loading states.'")
   await shot('task-assign')
   w.setSize(850,570)
   await wait(250)
   await shot('task-minimum')
   assert(await js("$('[data-go=submit]').getBoundingClientRect().bottom<=innerHeight&&$('#ag-terminalHint').getBoundingClientRect().bottom<=$('#agentModal .agActions').getBoundingClientRect().top"))
   await click('submit')
   await wait(400)
   assert.equal(launches.length,0)
   assert(await js("s.projects.length===2&&s.active==='terminal'&&$('#ag-notes').value.startsWith('Check')&&$('#agentModal').open"))
   approve=true
   await click('submit')
   await until("!!$('#ag-terminalBrief')")
   assert.equal(launches.length,1)
   assert.match(launches[0],/claude --session-id/)
   assert(!launches[0].includes('Review sign-in'))
   assert(await js("s.slots[1]==='second'&&s.layout===1&&live.get('terminal').running&&live.get('second').running"))
   const first=await js('s.active')
   assert.notEqual(first,'terminal')
   await shot('task-brief')
   await click('copyTerminalBrief')
   await wait(180)
   assert.match(copies[0],/Check the error/)
   await js("closeTab(s.active);$('.todo-row.linked .todo-text').click()")
   assert.equal(await js('s.active'),first)
   assert.equal(launches.length,1)
   await js("$('.assignTask').click()")
   await until("!!$('#ag-cli')")
   assert.equal(await js("$('#ag-project').value"),'terminal')
   await js("$('#ag-cli').value='codex'")
   await click('submit')
   await until("!!$('#ag-terminalBrief')")
   await click('copyTerminalBrief')
   await wait(250)
   assert.equal(launches.length,2)
   assert.match(launches[1],/codex/)
   const disk=JSON.parse(fs.readFileSync(file,'utf8'))
   assert.equal(disk.projects.length,4)
   assert.equal(disk.reopen.length,2)
   assert.notEqual(disk.reopen[0].signature,disk.reopen[1].signature)
   assert.equal(disk.projects[3].assignment.mode,'codex')
   assert(!JSON.stringify(disk).includes('Check the error'))
   await js("$('.todo-row.linked .todo-text').click()")
   assert.equal(await js('s.active'),first)
   w.setSize(1120,760)
   await shot('task-tabs')
   const reload=new Promise(resolve=>w.webContents.once('did-finish-load',resolve))
   w.webContents.reload()
   await reload
   await until("document.querySelectorAll('.todo-row.linked').length===2&&live.size===2")
   await js("document.querySelectorAll('.todo-text')[1].click()")
   assert.equal(await js('s.active'),disk.projects[3].id)
   await js("$('.todo-circle').click()")
   await until("document.querySelectorAll('.todo-row.linked').length===1")
   assert.equal(await js('live.size'),2)
   assert.deepEqual(requests,[])
   assert.deepEqual(input,[])
   assert.equal(launches.length,2)
   console.log('PASS: new task terminals, cancellation rollback, split isolation, Codex and Claude, copy only, TODO jump, reload and completion')
   app.quit()
  }catch(error){console.error(error);app.exit(1)}
 })
})
require(path.join(root,'main.js'))
setTimeout(()=>app.exit(1),35000)
