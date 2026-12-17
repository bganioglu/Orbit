'use strict'
const {createHash}=require('node:crypto')
const check=(ok,message='Invalid workspace data')=>{if(!ok)throw Error(message)}
const clean=(v,max)=>typeof v==='string'&&v.length<=max&&!/[\p{Cc}\p{Cf}]/u.test(v)
const validId=id=>typeof id==='string'&&/^[a-z0-9-]{1,64}$/.test(id)
function project(p){
 check(p&&validId(p.id)&&['mac','pc'].includes(p.device)&&clean(p.name,64)&&p.name.trim()&&clean(p.dir,2048)&&Number.isInteger(p.art)&&p.art>=0&&p.art<=4)
 const out={id:p.id,name:p.name,dir:p.dir,device:p.device,art:p.art,persist:p.persist===true,claude:p.claude!==false}
 if(p.assignment!==undefined){
  const a=p.assignment
  check(a&&validId(a.task)&&validId(a.source)&&a.source!==p.id&&['claude','codex'].includes(a.mode),'Invalid task terminal')
  out.assignment={task:a.task,source:a.source,mode:a.mode}
 }
 return out
}
function hostKey(value){
 check(clean(value,512),'Invalid public host key')
 const [type,data]=value.trim().split(/ +/)
 const bytes=Buffer.from(data||'','base64')
 check(type==='ssh-ed25519'&&bytes.length===51&&bytes.toString('base64')===data&&bytes.subarray(0,19).equals(Buffer.from('0000000b7373682d6564323535313900000020','hex')),'Enter the computer’s ED25519 public host key (.pub), never a private key.')
 return {key:type+' '+data,fingerprint:'SHA256:'+createHash('sha256').update(bytes).digest('base64url').replaceAll('-','+').replaceAll('_','/')}
}
function destination(v){
 check(clean(v,256)&&/^[a-zA-Z0-9_][a-zA-Z0-9_.-]{0,63}@[a-zA-Z0-9][a-zA-Z0-9._-]*$/.test(v),'Use username@hostname or username@IPv4. SSH aliases are disabled.')
 return v.split('@')[1].toLowerCase()
}
function workspace(v){
 check(Array.isArray(v?.projects)&&v.projects.length>0&&v.projects.length<=128)
 const projects=v.projects.map(project),ids=new Set(projects.map(p=>p.id))
 check(ids.size===projects.length)
 const tasks=projects.filter(p=>p.assignment).map(p=>p.assignment.task)
 check(new Set(tasks).size===tasks.length,'A task already has a terminal')
 const subset=(a,set)=>Array.isArray(a)&&a.length>0&&a.length<=set.size&&new Set(a).size===a.length&&a.every(x=>set.has(x))
 check(subset(v.tabs,ids)&&subset(v.slots,new Set(v.tabs))&&v.slots.includes(v.active)&&Number.isInteger(v.layout)&&require('./ui/layout').counts[v.layout]===v.slots.length)
 const hosts={},keys={}
 for(const k of ['pc','mac']){
  const h=v.hosts?.[k]??''
  check(clean(h,256))
  hosts[k]=h
  keys[k]=v.keys?.[k]?hostKey(v.keys[k]).key:''
  if(keys[k])destination(h)
 }
 return {geometry:require('./ui/layout').preferences(v.geometry),projects,hosts,keys,restore:v.restore!==false,autoMux:v.autoMux!==false,tabs:v.tabs,slots:v.slots,active:v.active,layout:v.layout,collapsed:v.collapsed===true,paste:v.paste==='off'?'off':'confirm'}
}
function size(c,r){return Number.isInteger(c)&&c>=1&&c<=1000&&Number.isInteger(r)&&r>=1&&r<=500}
function pasteable(s){return typeof s==='string'&&s.length>0&&s.length<=65536&&!/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f-\x9f]/.test(s)}
module.exports={check,validId,project,workspace,hostKey,destination,size,pasteable}

function initialWorkspace(device){
 const id='terminal'
 return workspace({
  projects:[{id,name:'Terminal',device,dir:'',art:4,claude:false}],
  tabs:[id],slots:[id],active:id,layout:0
 })
}
module.exports.initialWorkspace=initialWorkspace
