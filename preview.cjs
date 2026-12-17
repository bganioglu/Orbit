'use strict'
const {BrowserWindow,session}=require('electron')
const {randomUUID}=require('node:crypto')
const {setTimeout:wait}=require('node:timers/promises')
const {check}=require('./security')
let rendering=false,isolated
const scheme='orbit-artifact'
const policy="sandbox; default-src 'none'; style-src 'unsafe-inline'; form-action 'none'; base-uri 'none'; frame-ancestors 'none'"
function previewSession(){
 if(isolated)return isolated
 const s=session.fromPartition('orbit-static-preview',{cache:false})
 s.setPermissionRequestHandler((_,__,cb)=>cb(false))
 s.setPermissionCheckHandler(()=>false)
 s.on('will-download',event=>event.preventDefault())
 s.webRequest.onBeforeRequest((details,done)=>done({cancel:!details.url.startsWith(scheme+'://')||details.resourceType!=='mainFrame'}))
 isolated=s
 return s
}
// Render a single verified document. Never load a project URL, attach a preload
// or return live DOM to the workspace. Only PNG bytes cross the IPC boundary.
module.exports=async function preview(html,mode){
 check(typeof html==='string'&&Buffer.byteLength(html)<=240000,'Unsupported preview')
 check(['desktop','phone'].includes(mode)&&!rendering,'Preview unavailable')
 const s=previewSession()
 const url=scheme+'://'+randomUUID()+'/page'
 const [width,height]=mode==='phone'?[390,844]:[1280,820]
 let window,timer
 rendering=true
 try{
  s.protocol.handle(scheme,request=>{
   if(request.url!==url)return new Response(null,{status:403})
   return new Response(html,{headers:{'Content-Type':'text/html; charset=utf-8','Content-Security-Policy':policy,'X-DNS-Prefetch-Control':'off','Cache-Control':'no-store'}})
  })
  window=new BrowserWindow({width,height,useContentSize:true,show:false,frame:false,skipTaskbar:true,focusable:false,enableLargerThanScreen:true,backgroundColor:'#ffffff',
   webPreferences:{session:s,sandbox:true,contextIsolation:true,javascript:false,nodeIntegration:false,webviewTag:false,devTools:false,backgroundThrottling:false,webgl:false,disableDialogs:true,images:false}})
  const contents=window.webContents
  contents.setWindowOpenHandler(()=>({action:'deny'}))
  for(const event of ['will-navigate','will-frame-navigate','will-redirect'])contents.on(event,e=>e.preventDefault())
  async function render(){
   await contents.loadURL(url)
   await wait(800)
   contents.invalidate()
   await wait(150)
   const image=await contents.capturePage().catch(async()=>{await wait(350);return contents.capturePage()})
   check(!image.isEmpty()&&contents.getURL()===url,'Preview unavailable')
   const bytes=image.toPNG({scaleFactor:1})
   check(bytes.length<=12000000,'Preview image too large')
   return bytes
  }
  return await Promise.race([render(),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('Preview timed out')),7000)})])
 }finally{
  clearTimeout(timer)
  if(window&&!window.isDestroyed())window.destroy()
  s.protocol.unhandle(scheme)
  rendering=false
 }
}
