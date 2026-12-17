// Isolated packaged and source integration tests. No provider, shell, network or user data.
const {app,dialog}=require('electron'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const dir=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'orbit-flow-'))
app.setPath('userData',dir)
if(process.argv.includes('--continuity')&&process.platform==='win32')process.env.LOCALAPPDATA=path.join(dir,'synthetic-local')
const source=process.env.ORBIT_TEST_ARCHIVE||path.resolve(__dirname,'..')
const state=require(path.join(source,'security')).initialWorkspace(process.platform==='win32'?'pc':'mac')
const project=path.join(dir,'sample')
fs.mkdirSync(project);fs.writeFileSync(path.join(project,'notes.md'),'Synthetic project.')
state.projects[0].dir=project;state.projects[0].name='Northstar'
fs.writeFileSync(path.join(dir,'workspace.json'),JSON.stringify(state))
fs.writeFileSync(path.join(dir,'reminders.json'),JSON.stringify({preset:'simple',groups:[],items:['Add Google sign-in','Update release notes'].map((title,j)=>({title,id:'sample-'+j,group:'',date:'',time:'',done:false}))}))
// A fixture replaces only the bytes transferred to the test runner.
const read=fs.readFileSync
const stub=Buffer.from("module.exports={redact:x=>x,probe:async()=>({auth:'chatgpt',models:[{id:'fixture'}]}),ask:"+ (async function({schema}){
 if(schema.properties.steps)return {summary:'Map the sign-in flow and add a Google provider. Keep email sign-in and check cancellation and error states.',complexity:'Complex',question:'',criteria:['Check cancellation'],assumptions:[],steps:['Map the existing sign-in flow','Connect the Google provider','Build the sign-in screen','Test sign-in and cancellation','Review the changes'].map((title,i)=>({title,role:['Architect','Developer','Designer','QA engineer','Reviewer'][i],depends:i?[i-1]:[],files:['result'+i+'.md']}))}
 if(schema.properties.pass)return {pass:true,assessments:[{index:0,status:'unverified',basis:'Device test required'}],evidence:['Fixture result'],findings:[]}
 return {summary:'Reviewed sample',concerns:[],edits:[]}
}).toString()+"}")
fs.readFileSync=function(f,...args){
 if(String(f)===path.join(source,'provider.cjs')&&!args.length)return stub
 return read.call(this,f,...args)
}
process.env.PATH=path.join(dir,'empty-path')
const log=console.log
dialog.showMessageBox=async()=>({response:1})
app.on('browser-window-created',(_,w)=>{
 w.isVisible=()=>true;w.webContents.on('console-message',(_,level,m)=>log(m))
 w.webContents.once('did-finish-load',async()=>{
 const js=q=>w.webContents.executeJavaScript(q),wait=n=>new Promise(r=>setTimeout(r,n))
 const click=a=>js('document.querySelector(\'[data-go="'+a+'"]\').click()')
 const shot=async name=>{await wait(550);w.webContents.invalidate();await wait(180);fs.writeFileSync(path.join(dir,name+'.png'),(await w.webContents.capturePage().catch(async()=>{await wait(500);return w.webContents.capturePage()})).toPNG())
  if(process.env.ORBIT_FIXTURE_SHOTS){
   await wait(650)
   fs.writeFileSync(path.join(process.env.ORBIT_FIXTURE_SHOTS,name+'.png'),(await w.webContents.capturePage()).toPNG())
  }
 }
 async function until(q){
  for(let j=0;j<55;j++){if(await js(q))return;await wait(250)}
  throw Error('Timed out '+q+' '+await js("document.body.innerText.slice(-600)"))
 }
 try{
 if(process.argv.includes('--continuity')){
  await require('./continuity.cjs')({w,js,click,until,wait,shot,source,dir})
  app.quit();return
 }
 await until("!!$('.todo-text')")
 await js("$('.todo-text').click();$('.assignTask').click();$('#ag-modeManaged').click()")
 await until("$('#agentModal').open");await shot('alpha-real-assign')
 await click('submit')
 await until("!!document.querySelector('[data-go=start]')")
 await shot('alpha-plan')
 await click('start')
 await until("!!document.querySelector('[data-go=accept]')")
 await click('tab:Review')
 await until("document.body.innerText.includes('unverified · Device test required')")
 w.setSize(850,570)
 await wait(450)
 assert.ok(await js("$('.agScroll').scrollWidth<=$('.agScroll').clientWidth&&document.querySelector('[data-go=accept]').getBoundingClientRect().bottom<=innerHeight"))
 assert.ok(await js("!$('#agents').innerText.includes('Output files · 0')&&$('#agents').innerText.split('Reviewed sample').length===2"))
 await shot('alpha-review')
 await js("window.confirm=text=>{window.approvalText=text;return false};true");await click('accept')
 await until("window.approvalText?.includes('Still unverified')&&window.approvalText.includes('Check cancellation')")
 assert.equal(JSON.parse(read(path.join(dir,'reminders.json'),'utf8')).items.filter(x=>x.done).length,0)
 await js("window.confirm=()=>true;true");await click('accept')
 await until("document.querySelector('.agStatus')?.textContent==='Approved'")
 assert.equal(JSON.parse(read(path.join(dir,'reminders.json'),'utf8')).items.filter(x=>x.done).length,1)
 log('FLOW PASS')
 }catch(e){log(e.stack);await shot('flow-error');app.exit(1)}
 app.quit()
 })
})
require(path.join(source,'main.js'))
setTimeout(()=>app.exit(1),45000)
