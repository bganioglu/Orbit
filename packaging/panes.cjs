'use strict'
// Exercise real xterm views with synthetic output and no shell or network sessions.
const {app}=require('electron')
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict')
const root=process.env.ORBIT_TEST_ARCHIVE||path.resolve(__dirname,'..')
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'orbit-panes-'))
app.setPath('userData',dir)
const state=require(path.join(root,'security')).initialWorkspace(process.platform==='win32'?'pc':'mac')
state.projects=['Web app','API','Tests','Shell','Docs','Assets','Notes','Review','Build'].map((name,i)=>({...state.projects[0],id:'pane'+i,dir:'',name,art:[3,1,4,4][i]??4}))
state.tabs=state.projects.map(p=>p.id)
state.slots=state.tabs.slice(0,3)
state.active=state.tabs[0]
state.layout=3
state.geometry.splits[3]={x:0.55,y:0.5,bottom:0.5}
fs.writeFileSync(path.join(dir,'workspace.json'),JSON.stringify(state))
const output=[
 '\x1b[36m~/studio/web\x1b[0m  npm run dev\r\n\r\n> web@1.0.0 dev\r\n> vite\r\n\r\n  \x1b[1;32mVITE\x1b[0m  ready in 241 ms\r\n\r\n  \x1b[32m➜\x1b[0m  Local   \x1b[36mhttp://localhost:5173/\x1b[0m\r\n\r\n\x1b[90m10:41:08\x1b[0m  \x1b[36m[vite]\x1b[0m  page reload  index.html\r\n\x1b[90m10:42:13\x1b[0m  \x1b[36m[vite]\x1b[0m  hmr update  /src/app.css\r\n',
 '\x1b[36m~/studio/api\x1b[0m  node server.js\r\n\r\nListening on port 3000\r\n\r\n\x1b[32m200\x1b[0m  GET   /api/projects       12 ms\r\n\x1b[32m200\x1b[0m  GET   /api/projects/42     6 ms\r\n\x1b[32m201\x1b[0m  POST  /api/notes          18 ms\r\n',
 '\x1b[36m~/studio\x1b[0m  npm test\r\n\r\n\x1b[32m✓\x1b[0m  projects.test.js  (8 tests)\r\n\x1b[32m✓\x1b[0m  notes.test.js     (6 tests)\r\n\x1b[32m✓\x1b[0m  search.test.js    (4 tests)\r\n\r\nTests   \x1b[32m18 passed\x1b[0m\r\n\r\n\x1b[36m~/studio\x1b[0m  ',
 '\x1b[36m~/studio\x1b[0m  '
]
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms))
app.once('browser-window-created',(_,w)=>w.webContents.once('did-finish-load',async()=>{
 const js=q=>w.webContents.executeJavaScript(q).catch(e=>{console.error(q.slice(0,200));throw e})
 const shot=async name=>{
  if(!process.env.ORBIT_FIXTURE_SHOTS)return
  await wait(350)
  w.webContents.invalidate()
  await w.webContents.capturePage()
  await wait(400)
  fs.writeFileSync(path.join(process.env.ORBIT_FIXTURE_SHOTS,'terminal-'+name+'.png'),(await w.webContents.capturePage()).toPNG())
 }
 const verify=async n=>{
  const result=await js("("+function(){
   const grid=$('#grid').getBoundingClientRect()
   const nodes=[...document.querySelectorAll('.pane:not([hidden])')]
   const area=nodes.map(node=>node.getBoundingClientRect()).reduce((sum,r)=>sum+r.width*r.height,0)
   return [nodes.length,Math.round(Math.abs(area-grid.width*grid.height)),grid.left-$('aside').getBoundingClientRect().right,
    nodes.every(node=>getComputedStyle(node).borderTopWidth==='0px'&&getComputedStyle(node).borderRadius==='0px'),
    s.slots.every(id=>!live.has(id)||live.get(id).term.options.theme.background===panes.get(id).dataset.surface),
    nodes.filter(node=>node.classList.contains('focus')).length]
  }+")()")
  assert.deepEqual(result,[n,0,0,true,true,n>1?1:0])
 }
 try{
  w.webContents.setBackgroundThrottling(false)
  w.setSize(1240,730)
  for(let i=0;i<100&&!await js("!!document.querySelector('.pane')");i++)await wait(50)
  for(let i=0;i<4;i++){
   await js("start(s.projects["+i+"],'shell',{running:true})")
   await js("live.get('pane"+i+"').term.write("+JSON.stringify(output[i])+")")
  }
  await wait(400)
  await verify(3)
  await shot('workspace')
  const pointer=(target,type,y)=>js(target+".dispatchEvent(new PointerEvent('pointer"+type+"',{bubbles:true,buttons:1,clientX:450,clientY:"+y+"}))")
  await pointer("$('.tab')",'down',20)
  await pointer("$('#grid')",'move',245)
  await pointer("$('#presets').children[6]",'enter',90)
  assert(await js("!$('#picker').hidden&&!$('#picker').textContent.trim()&&!$('#picker').querySelector('[title]')&&$('#targets').children.length===4&&[...$('#picker').querySelectorAll('button')].every(b=>b.getAttribute('aria-label'))"))
  const center=selector=>js("(()=>{const r=$('"+selector+"').getBoundingClientRect();return {x:Math.round(r.x+r.width/2),y:Math.round(r.y+r.height/2)}})()")
  const mouse=async(type,point)=>{
   w.webContents.sendInputEvent({type,...point,button:'left',clickCount:1,modifiers:[]})
   await wait(80)
  }
  await mouse('mouseMove',await center('#targets button:last-child'))
  await shot('picker')
  await pointer("$('#targets').children[3]",'up',400)
  assert(await js("$('#picker').hidden&&s.slots[3]==='pane0'"))
  await verify(4)
  const key=async key=>js("$('#grid > .divider.vertical:not([hidden])').dispatchEvent(new KeyboardEvent('keydown',{key:'"+key+"',bubbles:true}))")
  const width="panes.get(s.slots[0]).offsetWidth"
  const before=await js(width)
  await key('ArrowRight')
  assert.equal(await js(width),before+12)
  await key('Enter')
  assert.equal(await js(width),before)
  await js('focusPane(s.active)')
  await verify(1)
  await js('focusPane(s.active)')
  await verify(4)
  const from=await center('.pane.focus .bar')
  const to=await center('.pane:not(.focus) .screen')
  await wait(200)
  await mouse('mouseDown',from)
  // Electron's synthetic mouseMove reports buttons=0 and releases capture.
  const coords='clientX:'+to.x+',clientY:'+to.y
  const headerEvent=type=>js("$('.pane.focus .bar').dispatchEvent(new PointerEvent('pointer"+type+"',{bubbles:true,buttons:1,"+coords+"}))")
  const wheel=()=>js("live.get(s.active).screen.dispatchEvent(new WheelEvent('wheel',{deltaY:-10,bubbles:true,cancelable:true}))")
  await headerEvent('move')
  assert.equal(await wheel(),false,'drag must not scroll the underlying terminal')
  assert(await js("$('#picker').hidden&&!!$('.pane.drop-target')&&!!$('header #presets')&&s.layout===6"))
  await shot('swap')
  await headerEvent('up')
  assert.equal(await wheel(),false,'drop momentum must not enter scrollback')
  await mouse('mouseUp',to)
  assert(await js("s.slots[3]!=='pane0'&&!$('.drop-target')&&!document.body.classList.contains('moving')"))
  await verify(4)
  await wait(300)
  assert.equal(await wheel(),true,'ordinary scrolling must remain available')
  const assertArrows=async()=>{
   await wait(80)
   assert(await js("document.activeElement===live.get(s.active).term.textarea"))
   await js("window.keys=[];window.recordKeys=live.get(s.active).term.onData(d=>window.keys.push(d));void 0")
   for(const type of ['keyDown','keyUp'])w.webContents.sendInputEvent({type,keyCode:'Up'})
   await wait(85)
   assert.deepEqual(await js("window.recordKeys.dispose();window.keys"),['\x1b[A'])
  }
  await assertArrows()
  await mouse('mouseDown',await center('#grid > .divider.vertical:not([hidden])'))
  assert.equal(await wheel(),false)
  await mouse('mouseUp',await center('#grid > .divider.vertical:not([hidden])'))
  await assertArrows()
  const startHeader=async()=>{
   await pointer("$('.pane.focus .bar')",'down',75)
   await pointer("$('#grid')",'move',245)
  }
  const beforeOrder=await js('s.slots.join()')
  await startHeader()
  await js("document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}))")
  assert(await js("!drag&&!$('.drop-target')&&!!$('#picker #presets')&&$('#picker').hidden"))
  assert.equal(await js('s.slots.join()'),beforeOrder)
  await assertArrows()
  await startHeader()
  await pointer("$('#grid')",'move',22)
  assert(await js("!$('#picker').hidden&&!!$('header #presets')"))
  await pointer("$('#presets').children[7]",'enter',25)
  assert(await js("!$('#picker').hidden&&$('#targets').children.length===5&&!$('#picker').textContent.trim()"))
  await pointer("$('#targets').children[4]",'up',410)
  assert(await js("$('#picker').hidden&&!!$('#picker #presets')&&s.slots[4]==='pane0'"))
  await verify(5)
  await assertArrows()
  const minimize="panes.get(s.active).querySelector('[title=\"Minimize terminal\"]').click()"
  await js("window.originalTerm=live.get(s.active).term;"+minimize)
  await verify(4)
  assert(await js("s.tabs.includes('pane0')&&panes.get('pane0').hidden&&live.get('pane0').running"))
  await js("$('.tab.minimized').click()")
  await verify(5)
  assert(await js("s.slots[4]==='pane0'&&s.layout===7&&live.get('pane0').term===window.originalTerm"))
  await js("focusPane(s.active);"+minimize)
  await verify(4)
  await js("$('.tab.minimized').click()")
  await verify(5)
  w.setSize(850,570)
  await wait(300)
  for(const [i,count] of [1,2,2,3,3,3,4,5,6,7,8,9].entries()){
   await js('show(s.active,'+i+');place(0)')
   await verify(count)
  }
  assert(await js("!$('#allTabs').hidden&&[...document.querySelectorAll('.bar,.choices')].every(b=>b.scrollWidth<=b.clientWidth+1)"))
  await shot('minimum')
  await js("$('#allTabs').click()")
  assert(await js("$('#finder').open&&$('#matches').children.length===9"))
  await js("$('#dismiss').click();closeTab(s.active)")
  await verify(8)
  await js("show('pane0',0);place(0);s.tabs=['pane0'];render();"+minimize)
  assert(await js("!!$('#restorePane')&&panes.get('pane0').hidden&&live.get('pane0').running&&!terminalTarget({target:document.body})"))
  await js("$('#restorePane').click()")
  await verify(1)
  assert(await js("live.get('pane0').term===window.originalTerm&&!minimized.size"))
  await js("document.dispatchEvent(new KeyboardEvent('keydown',{key:'M',shiftKey:true,ctrlKey:true,metaKey:true,bubbles:true}));Studio.save()")
  assert(await js("!!$('#restorePane')"))
  await new Promise(resolve=>{
   w.webContents.once('did-finish-load',resolve)
   w.webContents.reload()
  })
  for(let i=0;i<100&&!await js("!!document.querySelector('#restorePane')");i++)await wait(50)
  assert(await js("!!$('#restorePane')&&!!$('.tab.minimized')"))
  await js("$('.tab.minimized').click()")
  assert(await js("!$('#restorePane')&&!panes.get(s.active).hidden"))
  console.log('PASS: direct swaps, drag-up layouts, Escape, minimize, restore, zoom, arrow input, wheel isolation, minimum size and PTY identity')
  app.quit()
 }catch(error){console.error(error);app.exit(1)}
}))
require(path.join(root,'main.js'))
setTimeout(()=>app.exit(1),50000)
