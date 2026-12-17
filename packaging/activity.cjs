'use strict'
// Synthetic run metadata only. No connection or provider is needed.
const {app,ipcMain}=require('electron')
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const {randomUUID}=require('node:crypto'),wait=require('node:timers/promises').setTimeout
const profile=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'orbit-activity-'))
app.setPath('userData',profile)
const source=process.env.ORBIT_TEST_ARCHIVE||path.resolve(__dirname,'..')
const state=require(path.join(source,'security')).initialWorkspace(process.platform==='win32'?'pc':'mac')
const titles=['Update release notes','Implement authentication','Render launch video','Review the onboarding flow']
const items=titles.map(title=>({title,id:randomUUID(),group:'',date:'',time:'',done:false}))
fs.writeFileSync(path.join(profile,'reminders.json'),JSON.stringify({preset:'simple',groups:[],items}))
const db=require(path.join(source,'hub')).storage(profile,state)
const ids=items.map(()=>randomUUID())
for(const [i,status] of ['Working','Awaiting approval','Approved','Ready for review'].entries()){
 db.prepare('INSERT INTO links VALUES(?,?,?,?,?,?,?,?)').run(ids[i],items[i].id,'default',i===2?'mac':'pc','local',randomUUID(),status,Date.now()-i*60000)
}
db.close()
let refresh=false
const handle=ipcMain.handle.bind(ipcMain)
ipcMain.handle=(channel,fn)=>handle(channel,(event,...args)=>{
 if(channel==='agent'&&args[0].action!=='list'){
  assert.equal(args[0].action,'read')
  assert.equal(args[0].id,ids[0])
  return {id:ids[0],title:titles[0],state:refresh?'Ready for review':'Working'}
 }
 return fn(event,...args)
})
app.on('browser-window-created',(_,w)=>{
 w.webContents.once('did-finish-load',async()=>{
  const js=s=>w.webContents.executeJavaScript(s)
  async function until(q){
   for(let i=0;i<60;i++){if(await js(q))return;await wait(150)}
   throw Error('Timeout: '+q)
  }
  try{
   await until("!!$('#rail .agAttention')")
   await js("document.querySelectorAll('#rail button')[2].click()")
   await until("!!$('#ag-find')")
   const count=()=>js("document.querySelectorAll('#agRuns .agRow:not([hidden])').length")
   const filter=value=>js("$('#ag-statusFilter').value="+JSON.stringify(value)+";$('#ag-statusFilter').dispatchEvent(new Event('change'))")
   assert.equal(await count(),4)
   await filter('Needs attention');assert.equal(await count(),2)
   await filter('Finished');assert.equal(await count(),1)
   await filter('Active');assert.equal(await count(),1)
   await js("$('#ag-find').focus();$('#ag-find').value='release';$('#ag-find').dispatchEvent(new Event('input'));$('#ag-find').setSelectionRange(2,2)")
   refresh=true
   await js("window.dispatchEvent(new Event('online'))")
   await until("!$('#agNoMatches').hidden")
   assert.ok(await js("document.activeElement===$('#ag-find')&&$('#ag-find').selectionStart===2&&$('#ag-find').value==='release'"))
   await filter('Needs attention');assert.equal(await count(),1)
   await js("$('#ag-find').value='';$('#ag-find').dispatchEvent(new Event('input'))")
   assert.equal(await count(),3)
   w.setSize(850,570);await wait(550)
   assert.ok(await js("$('.agScroll').scrollWidth<=$('.agScroll').clientWidth"))
   console.log('PASS: activity filters, focus and live status at minimum size')
   app.quit()
  }catch(e){console.error(e);app.exit(1)}
 })
})
require(path.join(source,'main.js'))
setTimeout(()=>app.exit(1),30000)
