'use strict'
// Synthetic profiles only. Exercise the real bridge without starting SSH.
const {app}=require('electron')
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const wait=require('node:timers/promises').setTimeout
const root=process.env.ORBIT_TEST_ARCHIVE||path.resolve(__dirname,'..')
const {workspace,initialWorkspace,hostKey}=require(path.join(root,'security'))
const appData=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'orbit-devices-'))
const profile=path.join(appData,'Orbit Agents Alpha 8')
fs.mkdirSync(profile)
app.setPath('appData',appData)
app.setPath('userData',profile)
const other=process.platform==='win32'?'mac':'pc'
const previous=initialWorkspace(other)
const host='alex@studio.local'
const key='ssh-ed25519 '+Buffer.concat([Buffer.from('0000000b7373682d6564323535313900000020','hex'),Buffer.alloc(32,7)]).toString('base64')
previous.hosts[other]=host
previous.keys[other]=key
previous.projects[0].name='Do not copy this'
const saveSource=name=>{
 const folder=path.join(appData,name)
 fs.mkdirSync(folder)
 const file=path.join(folder,'workspace.json')
 fs.writeFileSync(file,JSON.stringify(previous))
 return file
}
const original=saveSource('Orbit')
const disk=()=>JSON.parse(fs.readFileSync(path.join(profile,'workspace.json'),'utf8'))
app.once('browser-window-created',(_,w)=>w.webContents.once('did-finish-load',async()=>{
 const js=q=>w.webContents.executeJavaScript(q)
 async function until(query){
  for(let i=0;i<120;i++){
   if(await js(query))return
   await wait(40)
  }
  throw Error('Timed out waiting for '+query)
 }
 const open=async()=>{
  await js("$('#devices').click()")
  await until("!!$('#savedDevices')&&!$('#savedDevices').hidden")
 }
 try{
  w.setSize(850,570)
  await until("!!document.querySelector('.pane')")
  await open()
  assert.equal(await js("$('#host').value+$('#pin').value"),'')
  if(process.env.ORBIT_FIXTURE_SHOTS){
   // Windows may recreate the compositor surface during a resize.
   for(let i=0;i<3;i++){
    w.webContents.invalidate()
    await wait(450)
    try{
     const shot=await w.webContents.capturePage()
     fs.writeFileSync(path.join(process.env.ORBIT_FIXTURE_SHOTS,'device-reuse.png'),shot.toPNG())
     break
    }catch(error){if(i===2||error.message!=='UnknownVizError')throw error}
   }
  }
  await js("$('#savedDevices button').click()")
  assert.deepEqual(await js("[$('#host').value,$('#pin').value]"),[host,key])
  assert((await js("$('#pinHelp').textContent")).includes(hostKey(key).fingerprint))
  assert(await js("$('#save').getBoundingClientRect().bottom<=innerHeight"))
  await js("$('#cancel').click()")
  assert.equal(disk().hosts[other],'')
  previous.hosts[other]='alex@other.local'
  saveSource('Orbit Agents Alpha 3')
  await open()
  assert.equal(await js("$('#savedDevices select').options.length"),3)
  await js("$('#savedDevices select').value='0';$('#savedDevices select').dispatchEvent(new Event('change'));$('#save').click()")
  await until("!document.querySelector('dialog').open")
  await wait(200)
  const saved=workspace(disk())
  assert.equal(saved.hosts[other],host)
  assert.equal(saved.keys[other],key)
  assert.equal(saved.projects[0].name,'Terminal')
  assert.equal(disk().reopen.length,0)
  assert.equal(JSON.parse(fs.readFileSync(original,'utf8')).hosts[other],host)
  assert.deepEqual(await js('api.savedDevices()'),[])
  await js("$('#devices').click()")
  assert.deepEqual(await js("[$('#host').value,$('#pin').value,$('#savedDevices').hidden]"),[host,key,true])
  console.log('PASS: saved SSH discovery, cancel, selection, save and reopen without importing sessions')
  app.quit()
 }catch(error){console.error(error);app.exit(1)}
}))
require(path.join(root,'main.js'))
setTimeout(()=>app.exit(1),35000)
