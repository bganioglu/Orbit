'use strict'
// Test the real PTY bridge, xterm selection, permission prompt and SQLite history.
// Keep the operating system clipboard, CLI accounts and provider network isolated.
const {app,ipcMain,clipboard,dialog,Menu}=require('electron')
const {randomUUID}=require('node:crypto'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const wait=require('node:timers/promises').setTimeout
const root=process.env.ORBIT_TEST_ARCHIVE||path.resolve(__dirname,'..')
const dir=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'orbit-quality-'))
app.setPath('userData',dir)
const local=process.platform==='win32'?'pc':'mac'
const state=require(path.join(root,'security')).initialWorkspace(local)
fs.writeFileSync(path.join(dir,'workspace.json'),JSON.stringify(state))
const item={id:randomUUID(),title:'Edit release notes',done:false,group:'',date:'',time:''}
fs.writeFileSync(path.join(dir,'reminders.json'),JSON.stringify({preset:'simple',groups:[],items:[item]}))
const db=require(path.join(root,'hub')).storage(dir,state)
const base=path.join(dir,'runner'),store=require(path.join(root,'runner.cjs')).database(base)
for(const [i,status] of ['Ready for review','Scheduled'].entries()){
 const id=randomUUID(),ticket=randomUUID(),now=Date.now()-i*60000
 db.prepare('INSERT INTO links VALUES(?,?,?,?,?,?,?,?)').run(id,item.id,'default',local,'local',ticket,status,now)
 const run={id,ticket,state:status,title:item.title,rev:1,events:[],updated:now,when:Date.now()+3600000}
 store.db.prepare('INSERT INTO runs VALUES(?,?,?,?,?)').run(id,ticket,1,now,JSON.stringify(run))
}
db.close();store.db.close()
let text='fixture',approved=true,menu='Paste'
const prompts=[],input=[],modes=[]
clipboard.readText=()=>text
clipboard.writeText=value=>text=value
assert.equal(clipboard.readText(),'fixture')
dialog.showMessageBox=async(_w,options)=>{prompts.push(options?.message);return {response:approved?1:0}}
require(path.join(root,'node_modules/node-pty')).spawn=()=>({
 onData(cb){cb('Orbit clipboard\r\n')},onExit(){},resize(){},kill(){},write(s){input.push(s)}
})
const handle=ipcMain.handle.bind(ipcMain)
ipcMain.handle=(name,fn)=>handle(name,(e,...args)=>{
 if(name==='tmuxMode'){
  assert.equal(args[0],state.active);modes.push(args[1])
  return args[1]?'live':'copy'
 }
 if(name==='usage')return {status:'on',time:Date.now(),claude:[{percent:27,minutes:300},{percent:61,minutes:10080}],codex:[{percent:43,minutes:300}]}
 return fn(e,...args)
})
app.once('browser-window-created',(_,w)=>{
 w.isVisible=w.isFocused=()=>true
 w.webContents.once('did-finish-load',async()=>{
  const js=q=>w.webContents.executeJavaScript(q)
  const until=async q=>{
   for(let i=0;i<80;i++){if(await js(q))return;await wait(75)}
   throw Error('Timed out: '+q+' '+await js("$('#agentNotice')?.textContent"))
  }
  const key=async(key,shift=false)=>{
   const modifiers=['control',...(shift?['shift']:[])]
   for(const type of ['keyDown','keyUp'])w.webContents.sendInputEvent({type,keyCode:key,modifiers})
   await wait(180)
  }
  try{
   w.webContents.setBackgroundThrottling(false)
   const env={...process.env}
   try{
    process.env.CLAUDE_CONFIG_DIR=dir
    // On Windows test Electron's packaged stdin runtime without a real Codex executable.
    if(local==='pc'){
     process.env.PATH=path.dirname(process.execPath)
     const check=await require(path.join(root,'usage.cjs')).collect({device:local,local,action:'read'})
     assert.deepEqual(check.codex,[])
    }
   }finally{
    process.env.PATH=env.PATH
    if(!env.CLAUDE_CONFIG_DIR)delete process.env.CLAUDE_CONFIG_DIR
    else process.env.CLAUDE_CONFIG_DIR=env.CLAUDE_CONFIG_DIR
   }
   await until("!!$('.launch')")
   await js("start(s.projects[0],'shell')")
   await until("live.get(s.active)?.term.buffer.active.getLine(0)?.translateToString(true).includes('Orbit clipboard')")
   await js("live.get(s.active).term.focus();live.get(s.active).term.select(0,0,5)")
   await key('C')
   assert.equal(text,'Orbit')
   assert.equal(input.length,0)
   await js("live.get(s.active).term.clearSelection()")
   await key('C')
   assert.equal(input.pop(),'\x03')
   text='first\nsecond';approved=false
   await key('V')
   assert.equal(input.length,0)
   assert.match(prompts.at(-1),/Paste into/)
   approved=true
   await key('V',true)
   assert.deepEqual(input.splice(0),['first\rsecond'])
   await js("live.get(s.active).term.write('\\x1b[?2004h')")
   await wait(100)
   text='safe'
   await key('V')
   assert.deepEqual(input.splice(0),['\x1b[200~safe\x1b[201~'])
   Menu.buildFromTemplate=items=>({popup:({callback})=>{items.find(x=>x.label===menu).click();callback()}})
   await js("$('.screen').dispatchEvent(new MouseEvent('contextmenu',{bubbles:true}))")
   await wait(200)
   assert.deepEqual(input.splice(0),['\x1b[200~safe\x1b[201~'])
   await js("watchScrollback(s.active,live.get(s.active));$('.screen').dispatchEvent(new WheelEvent('wheel',{deltaY:-50}))")
   await until("!!$('.backLive:not([hidden])')")
   assert.deepEqual(modes,[false])
   await js("$('.backLive').click()")
   await until("$('.backLive').hidden&&document.activeElement===live.get(s.active).term.textarea")
   assert.deepEqual(modes,[false,true])
   assert.deepEqual(input,[],'leaving copy mode must not type into the terminal')
   await js("document.dispatchEvent(new KeyboardEvent('keydown',{key:'End',ctrlKey:true,metaKey:true,shiftKey:true,bubbles:true}))")
   await wait(120)
   assert.deepEqual(modes,[false,true,true])
   assert.deepEqual(input,[])
   await js("$('#meter-claude').click()")
   await until("$('#meter-codex').textContent.includes('43%')&&$('#meter-claude').textContent.includes('27%')")
   assert(await js("$('#meterDialog').open&&$('#meterValues').textContent.includes('61%')"))
   await js("$('#meterClose').click();$('#rail').children[2].click()")
   await until("document.querySelectorAll('#agRuns .agTrash').length===2")
   approved=false
   await js("$('#agRuns .agTrash').click()")
   await wait(800)
   assert.equal(await js("document.querySelectorAll('#agRuns .agTrash').length"),2)
   approved=true
   await js("$('#agRuns .agTrash').click()")
   await until("document.querySelectorAll('#agRuns .agTrash').length===1")
   await js("$('#agRuns .agTrash').click()")
   await until("!$('#agRuns')")
   const history=require(path.join(root,'runner.cjs')).database(base)
   assert.equal(history.db.prepare('SELECT count(*) AS n FROM runs').get().n,0)
   history.db.close()
   await js("$('#rail').children[3].click()")
   await until("!!$('.agRemovable .agTrash')")
   await js("window.confirm=()=>true;$('.agRemovable .agTrash').click()")
   await until("!!$('.agEmpty')&&!$('.todo-row')")
   assert(await js('live.get(s.active).running'))
   console.log('PASS: xterm copy, interrupt, confirmed and denied paste, bracketed paste, context menu, tmux recovery, usage, delete and cancel')
   app.quit()
  }catch(e){console.error(e);app.exit(1)}
 })
})
require(path.join(root,'main.js'))
setTimeout(()=>app.exit(1),45000)
