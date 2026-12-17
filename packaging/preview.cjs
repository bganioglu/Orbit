'use strict'
const {app,session}=require('electron')
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const {randomUUID}=require('node:crypto'),wait=require('node:timers/promises').setTimeout
const profile=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'orbit-preview-'))
app.setPath('userData',profile)
const source=process.env.ORBIT_TEST_ARCHIVE||path.resolve(__dirname,'..')
const device=process.platform==='win32'?'pc':'mac'
const state=require(path.join(source,'security')).initialWorkspace(device)
const id=randomUUID(),ticket=randomUUID(),title='Review portfolio'
const name='index.html',output=path.join(profile,'runner','outputs',id)
const html=`<!doctype html><html><head><style>
body{margin:0;background:#132637;color:#edf3f5;font:20px system-ui;padding:10vw}
h1{font-size:7vw;font-weight:500;line-height:1;margin:30px 0}span{color:#a6decb;letter-spacing:.12em}
@media(max-width:500px){body{background:#203834}h1{font-size:13vw}}
</style></head><body><span>FIELD NOTES</span><h1>Design for the<br>everyday.</h1>
<p>Independent design and illustration studio</p>
<script>document.body.style.background='red';fetch('https://example.invalid/')</script>
<iframe hidden src="https://example.invalid/"></iframe><img hidden src="file:///no-such-image">
</body></html>`
fs.mkdirSync(output,{recursive:true});fs.writeFileSync(path.join(output,name),html)
const db=require(path.join(source,'hub')).storage(profile,state)
db.prepare('INSERT INTO links VALUES(?,?,?,?,?,?,?,?)').run(id,'test','default',device,'local',ticket,'Ready for review',Date.now())
db.close()
const runner=require(path.join(source,'runner.cjs')).database(path.join(profile,'runner'))
const data={id,title,state:'Ready for review',rev:1,events:[],checks:[],output,artifacts:[{name,hash:require(path.join(source,'engine.cjs')).hash(html),size:html.length}]}
runner.db.prepare('INSERT INTO runs VALUES(?,?,?,?,?)').run(id,ticket,1,Date.now(),JSON.stringify(data))
runner.db.close()
const previews=[]
app.on('browser-window-created',(_,w)=>{
 if(w.webContents.session===session.defaultSession)return
 const prefs=w.webContents.getLastWebPreferences()
 previews.push({scripts:prefs.javascript,preload:prefs.preload,node:prefs.nodeIntegration,sandbox:prefs.sandbox})
})
app.once('browser-window-created',(_,w)=>{
 w.webContents.once('did-finish-load',async()=>{
  const js=q=>w.webContents.executeJavaScript(q)
  const click=a=>js('document.querySelector(\'[data-go="'+a+'"]\').click()')
  async function see(q){
   for(let i=0;i<80;i++){if(await js(q))return;await wait(150)}
   throw Error('Timeout '+q+' '+await js("document.querySelector('#ag-error')?.textContent"))
  }
  try{
   await see("!!document.querySelectorAll('#rail button')[2]")
   await js("document.querySelectorAll('#rail button')[2].click()")
   await see("!!document.querySelector('[data-go^=\\\"run:\\\"]')")
   await click('run:'+id)
   await see("!!document.querySelector('[data-go^=\\\"artifact:\\\"]')")
   await click('artifact:0')
   await see("!!$('#agSource')")
   assert.ok(await js("$('#agSource').textContent.includes('<script>')&&!$('#agentModal script')"))
   for(const [mode,label,color] of [['desktop','1280',[19,38,55]],['phone','390',[32,56,52]]]){
    await click('preview:'+mode+':0')
    await see("$('#agPreviewStatus').textContent.startsWith('"+label+"')")
    assert.deepEqual(await js("Array.from($('#agPreview').getContext('2d').getImageData(5,5,1,1).data).slice(0,3)"),color)
    await click('source')
    assert.equal(await js("$('#agSource').hidden"),false)
   }
   assert.equal(previews.length,2)
   for(const p of previews)assert.ok(!p.scripts&&!p.preload&&!p.node&&p.sandbox)
   fs.writeFileSync(path.join(output,name),'changed')
   await click('preview:phone:0')
   await see("$('#ag-error').textContent.includes('changed')")
   assert.equal(previews.length,2)
   console.log('PASS: isolated script-free desktop and phone pixels, escaped source and stale preview refusal')
   app.quit()
  }catch(e){console.error(e);app.exit(1)}
 })
})
require(path.join(source,'main.js'))
setTimeout(()=>app.exit(1),40000)
