'use strict'
const fs=require('node:fs'),path=require('node:path'),{randomUUID}=require('node:crypto')
const {hash,check}=require('./engine.cjs')
const manifest=names=>names.map(n=>[n,hash(fs.readFileSync(path.join(__dirname,n)))])
function marker(local){
 check(typeof local==='string'&&path.isAbsolute(local),'Windows LocalAppData unavailable')
 return path.join(local,'Orbit','agent-host-v1.json')
}
function base(folder){return path.join(fs.realpathSync(folder),'windows-host')}
function status(folder,local){
 const file=marker(local),stat=fs.lstatSync(file,{throwIfNoEntry:false})
 if(!stat)return 'off'
 check(stat.isFile()&&stat.nlink===1&&stat.size<16384,'Unexpected Windows host configuration')
 const config=JSON.parse(fs.readFileSync(file,'utf8'))
 return config.base===base(folder)?'on':'other'
}
function configure(folder,local,names,enable){
 const state=status(folder,local)
 check(state!=='other','Disable hosting in the original Orbit profile before switching.')
 const file=marker(local),dir=base(folder)
 if(!enable){
  if(state==='on')fs.unlinkSync(file)
  return 'off'
 }
 fs.mkdirSync(dir,{recursive:true,mode:0o700})
 check(fs.realpathSync(dir)===dir&&fs.lstatSync(dir).isDirectory(),'Unexpected host folder')
 const list=manifest(names)
 const build='release-'+hash(JSON.stringify(list))
 const dest=path.join(dir,build)
 if(!fs.existsSync(dest)){
  const tmp=path.join(dir,randomUUID())
  fs.mkdirSync(tmp,{mode:0o700})
  for(const [n,digest] of list){
   const item=path.join(tmp,n)
   fs.writeFileSync(item,fs.readFileSync(path.join(__dirname,n)),{flag:'wx',mode:0o600})
   check(hash(fs.readFileSync(item))===digest,'Host file integrity mismatch')
  }
  fs.renameSync(tmp,dest)
 }
 check(fs.realpathSync(dest)===dest&&fs.lstatSync(dest).isDirectory(),'Unexpected host release directory')
 for(const [n,digest] of list){
  const item=path.join(dest,n)
  check(fs.lstatSync(item).isFile()&&hash(fs.readFileSync(item))===digest,'Host installation changed')
 }
 fs.mkdirSync(path.dirname(file),{recursive:true})
 check(fs.lstatSync(path.dirname(file)).isDirectory(),'Unexpected settings folder')
 const tmp=file+'.'+randomUUID()
 fs.writeFileSync(tmp,JSON.stringify({base:dir,build}),{flag:'wx',mode:0o600})
 if(state==='off'){
  fs.linkSync(tmp,file);fs.unlinkSync(tmp)
 }else fs.renameSync(tmp,file)
 return 'on'
}
// This short fixed command only reads the user's local opt-in and checks a known
// release. Paths, project names, prompts and request data never enter the shell.
function command(names,mode='rpc'){
 check(mode==='rpc'||mode==='tick','Invalid host mode')
 const list=manifest(names)
 const build='release-'+hash(JSON.stringify(list))
 const checks=list.map(([name,digest])=>{
  check(/^[a-z-]+\.cjs$/.test(name),'Unexpected module')
  return "verify('"+name+"','"+digest+"')"
 }).join(';')
 const source=[
  "const fs=require('node:fs'),p=require('node:path'),fail=msg=>{console.error(msg);process.exit(1)}",
  "if(Number(process.versions.node.split('.')[0])<24)fail('Install Node 24 or newer on Windows')",
  "const m=p.join(process.env.LOCALAPPDATA,'Orbit','agent-host-v1.json')",
  "if(!fs.existsSync(m))fail('Enable Windows hosting in Orbit on the PC')",
  "const {base,build}=JSON.parse(fs.readFileSync(m,'utf8'))",
  "if(build!=='"+build+"')fail('Update Orbit and enable the matching Windows host version')",
  "const dir=p.join(base,build)",
  "if(fs.realpathSync(dir)!==dir)fail('Unexpected host directory')",
  "const verify=(n,h)=>{const f=p.join(dir,n);if(!fs.lstatSync(f).isFile()||require('node:crypto').createHash('sha256').update(fs.readFileSync(f)).digest('hex')!==h)fail('Host file integrity mismatch')}",
  checks,
  "const entry=p.join(dir,'runner.cjs')",
  "require('node:child_process').execFileSync(process.execPath,[entry,'"+mode+"',base],{stdio:'inherit',windowsHide:true})"
 ].join(';')
 check(!/["$\x60%\r\n]/.test(source)&&source.length<7000,'Invalid host entry')
 return {source,shell:'node.exe -e "'+source+'"'}
}
module.exports={status,configure,command,base}
