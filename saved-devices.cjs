'use strict'
const fs=require('node:fs/promises')
const path=require('node:path')
const {destination,hostKey}=require('./security')

// Discover only known sibling profiles. Custom data folders and test profiles
// never consult the normal application data directory.
const profileName=/^orbit(?: agents alpha(?: [1-9]\d{0,3})?)?$/i
async function savedDevices(appData,current,local,state){
 const device=local==='pc'?'mac':'pc'
 if(!state||state.hosts[device]||state.keys[device])return []
 const name=path.relative(appData,current)
 if(!profileName.test(name))return []
 const entries=await fs.readdir(appData,{withFileTypes:true}).catch(()=>[])
 const profiles=entries.filter(e=>e.isDirectory()&&profileName.test(e.name)&&e.name.toLowerCase()!==name.toLowerCase())
  .map(e=>e.name).sort((a,b)=>a.localeCompare(b,'en',{numeric:true})).slice(-32)
 const found=new Map()
 for(const source of profiles){
  try{
   const file=path.join(appData,source,'workspace.json')
   const stat=await fs.lstat(file)
   if(!stat.isFile()||stat.size>2*1024*1024)continue
   const data=JSON.parse(await fs.readFile(file,'utf8'))
   const host=data.hosts?.[device]
   destination(host)
   const {key,fingerprint}=hostKey(data.keys?.[device])
   // Different keys for one destination must remain separate choices.
   found.set(host+' '+key,{source,host,key,fingerprint})
  }catch{ /* Ignore unavailable, incomplete or malformed profiles. */ }
 }
 return [...found.values()]
}
module.exports=savedDevices
