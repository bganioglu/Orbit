'use strict'
// Test-only harness. Start via node, with two separate Electron processes.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const cp=require('node:child_process'),{setTimeout:wait}=require('node:timers/promises')
const tmp=require('node:os').tmpdir()
async function until(test,description){
 for(let i=0;i<150;i++){if(await test())return;await wait(200)}
 throw Error('Timed out waiting for '+description)
}
async function control(){
 const dir=fs.mkdtempSync(path.join(tmp,'orbit-recovery-'))
 const project=path.join(dir,'project'),runner=path.join(dir,'runner')
 const git=(...a)=>require('../engine.cjs').git(project,...a)
 const state=require('../security').initialWorkspace(process.platform==='win32'?'pc':'mac')
 fs.mkdirSync(project)
 fs.writeFileSync(path.join(project,'notes.md'),'Original\n')
 git('init','-q');git('add','notes.md')
 git('-c','user.name=Fixture','-c','user.email=test@example.invalid','commit','-m','Synthetic input')
 const head=git('rev-parse','HEAD')
 state.projects[0].dir=project
 fs.writeFileSync(path.join(dir,'workspace.json'),JSON.stringify(state))
 fs.writeFileSync(path.join(dir,'reminders.json'),JSON.stringify({preset:'simple',groups:[],items:[{title:'Update sample notes',id:'sample',group:'',date:'',time:'',done:false}]}))
 const launch=phase=>{
  const child=cp.spawnSync(process.argv[2]||require('electron'),[__filename,phase,dir],{timeout:50000,windowsHide:true,stdio:'inherit'})
  if(child.error)throw child.error
  assert.equal(child.status,0,phase+' failed')
  assert.ok(fs.existsSync(path.join(dir,phase+'.ok')),phase+' did not complete')
 }
 launch('submit')
 const db=new (require('node:sqlite').DatabaseSync)(path.join(runner,'runs.sqlite'),{readOnly:true})
 const run=()=>{
  const rows=db.prepare('SELECT data FROM runs').all()
  assert.equal(rows.length,1)
  return JSON.parse(rows[0].data)
 }
 const initial=run()
 assert.equal(initial.state,'Working')
 assert.equal(initial.agentLimit,2)
 assert.equal(initial.requestLimit,12)
 assert.equal(initial.requests,3)
 fs.writeFileSync(path.join(initial.output,'notes.md'),'User edits stay here\n')
 fs.writeFileSync(path.join(runner,'release'),'continue')
 await until(()=>run().state==='Blocked','detached completion, last state at shutdown '+initial.state)
 assert.equal(run().id,initial.id)
 assert.ok(run().conflict)
 assert.equal(run().pending.writers.length,2)
 console.log('PASS: both parallel writers finished after quit, task changes safely blocked integration')
 launch('review')
 assert.equal(run().state,'Approved')
 assert.equal(run().removedBranches.length,1)
 assert.equal(git('branch','--list',run().removedBranches[0]),'')
 assert.equal(run().requests,4)
 assert.notEqual(run().output,initial.output)
 assert.equal(fs.readFileSync(path.join(initial.output,'notes.md'),'utf8'),'User edits stay here\n')
 assert.match(run().diff,/Updated/)
 assert.match(run().diff,/Second result/)
 assert.equal(run().results.filter(x=>x.branch).length,2)
 assert.equal(run().id,initial.id)
 assert.equal(git('status','--porcelain'),'')
 assert.equal(git('rev-parse','HEAD'),head)
 assert.equal(JSON.parse(fs.readFileSync(path.join(dir,'reminders.json'))).items[0].done,true)
 assert.deepEqual(fs.readFileSync(path.join(runner,'calls'),'utf8').trim().split('\n'),['plan','work','work','review'])
 db.close()
 console.log('PASS: lost submission and approval receipts, one restored run, one approval, one completed reminder, original checkout clean')
}
// Serialized exclusively into the disposable runner's provider file.
async function fixture({schema,base,prompt}){
 const fs=require('node:fs'),path=require('node:path')
 const phase=schema.properties.steps?'plan':schema.properties.pass?'review':'work'
 fs.appendFileSync(path.join(base,'calls'),phase+'\n')
 if(phase==='plan')return {summary:'Update notes',complexity:'Moderate',question:'',criteria:['Update notes'],assumptions:[],steps:[{title:'Edit',role:'Developer',depends:[],files:['notes.md']},{title:'Summary',role:'Designer',depends:[],files:['summary.md']}]}
 if(phase==='review')return {pass:true,assessments:[{index:0,status:'supported',basis:'Checked the supplied fixture'}],evidence:['Synthetic review'],findings:[]}
 const deadline=Date.now()+40000
 while(!fs.existsSync(path.join(base,'release'))){
  if(Date.now()>deadline)throw Error('No release from controller')
  await new Promise(r=>setTimeout(r,200))
 }
 if(JSON.parse(prompt.split('Current assignment: ')[1].split('\n')[0]).title==='Summary')return {summary:'Summary',concerns:[],edits:[{file:'summary.md',before:'',after:'Second result\n'}]}
 return {summary:'Edited notes',concerns:[],edits:[{file:'notes.md',before:'Original',after:'Updated'}]}
}
function desktop(){
 const {app,dialog,ipcMain}=require('electron')
 const [, ,phase,dir]=process.argv
 assert.equal(path.dirname(dir),path.resolve(tmp))
 assert.match(path.basename(dir),/^orbit-recovery-[A-Za-z0-9]+$/)
 app.setPath('userData',dir)
 const source=process.env.ORBIT_TEST_ARCHIVE||path.resolve(__dirname,'..')
 const read=fs.readFileSync
 const stub=Buffer.from("module.exports={redact:x=>x,probe:async()=>({auth:'chatgpt',models:[{id:'test'}]}),ask:"+fixture.toString()+"}")
 fs.readFileSync=function(f,...args){
  if(f===path.join(source,'provider.cjs')&&!args.length)return stub
  return read.call(this,f,...args)
 }
 let lost=false,offline=false
 const spawn=cp.spawn
 cp.spawn=function(exe,args,options){
  if(args[1]==='rpc')assert.ok(read(path.join(dir,'runner','provider.cjs')).equals(stub),'Only the synthetic provider may run in this test')
  const proc=spawn(exe,args,options)
  if(args[1]==='rpc'){
   const end=proc.stdin.end.bind(proc.stdin)
   proc.stdin.end=data=>{
    if(['submit','accept'].includes(JSON.parse(data).action)){
     // Let the runner persist it but discard the entire acknowledgment.
     proc.stdout.removeAllListeners('data');proc.stdout.resume();lost=true
    }
    return end(data)
   }
  }
  return proc
 }
 const handle=ipcMain.handle.bind(ipcMain)
 ipcMain.handle=(channel,fn)=>handle(channel,(event,...args)=>{
  if(channel==='agent'&&args[0].action==='read'&&!offline){
   offline=true
   throw Error('Fixture disconnected')
  }
  return fn(event,...args)
 })
 let confirmations=0
 dialog.showMessageBox=async(_,o)=>{
  if(o.message==='Remove this local branch?'){
   assert.match(o.detail,/orbit-work\//)
   return {response:confirmations++===0?0:1}
  }
  return {response:['Authorize this task?','Continue in a fresh worktree?'].includes(o.message)?1:0}
 }
 app.on('browser-window-created',(_,w)=>{
  w.isVisible=()=>true
  w.webContents.once('did-finish-load',async()=>{
   const js=q=>w.webContents.executeJavaScript(q)
   const see=q=>until(()=>js(q),q)
   const click=a=>js('document.querySelector(\'[data-go="'+a+'"]\').click()')
   try{
    await see("!!$('.todo-text')")
    if(phase==='submit'){
     await js("document.querySelector('#rail button').click()")
     await click('preferences')
     await js("$('#ag-agentLimit').value='2';$('#ag-requestLimit').value='12';true")
     await click('prefs')
     await see("!$('#agentModal').open")
     await js("$('.todo-text').click();$('.assignTask').click();$('#ag-modeManaged').click()")
     await click('submit')
     await see("$('#agents').innerText.includes('Reconnecting')")
     assert.ok(lost&&offline)
     await see("!!document.querySelector('[data-go=start]')")
     await click('start')
     await until(()=>fs.existsSync(path.join(dir,'runner','calls'))&&read(path.join(dir,'runner','calls'),'utf8').split('work').length===3,'implementation')
    }else{
     await js("document.querySelectorAll('#rail button')[2].click()")
     await see("document.querySelectorAll('[data-go^=\"run:\"]').length===1")
     await js("document.querySelector('[data-go^=\"run:\"]').click()")
     await see("$('#agents').innerText.includes('Reconnecting')")
     await see("!!document.querySelector('[data-go=recover]')")
     w.setSize(850,570)
     await wait(400)
     assert.ok(await js("document.querySelector('[data-go=recover]').getBoundingClientRect().bottom<=innerHeight"))
     await click('recover')
     await see("!!document.querySelector('[data-go=accept]')")
     assert.equal(await js("document.querySelectorAll('.patch').length"),2)
     await see("!!$('.patchAdd')&&!!$('.patchRemove')")
     assert.equal(await js("$('.patchAdd code').textContent"),'+Updated')
     w.setSize(850,570)
     await wait(400)
     assert.ok(await js("$('.agScroll').scrollWidth<=$('.agScroll').clientWidth&&document.querySelector('[data-go=accept]').getBoundingClientRect().bottom<=innerHeight"))
     await js("$('.patch button').click()")
     await see("$('#agentModal').open&&$('#agentModal pre')?.textContent.includes('Updated')")
     await click('close')
     await click('tab:Plan')
     await click('step:0')
     await see("$('#agentModal').innerText.includes('Edited notes')")
     await click('close')
     await click('tab:Review')
     await js("window.confirm=()=>true;true")
     await click('accept')
     await until(()=>lost,'discarded acceptance receipt')
     await see("$('.agStatus')?.textContent==='Approved'")
     await click('storage')
     await see("document.querySelectorAll('.agDisk button').length===2")
     await see("$('#agentModal').innerText.includes('Contains edits')")
     await js("$('.agDisk button').click()")
     await until(()=>confirmations===1,'cancelled cleanup')
     await wait(400)
     assert.equal(await js("document.querySelectorAll('.agDisk button').length"),2)
     await js("$('.agDisk button').click()")
     await see("document.querySelectorAll('.agDisk button').length===1")
     assert.equal(confirmations,2)
     await click('close')
    }
    fs.writeFileSync(path.join(dir,phase+'.ok'),'ok')
    app.quit()
   }catch(e){console.error(e);app.exit(1)}
  })
 })
 require(path.join(source,'main.js'))
 setTimeout(()=>app.exit(1),45000)
}
if(process.versions.electron)desktop()
else control().catch(e=>{console.error(e);process.exitCode=1})
