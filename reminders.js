'use strict'
const {Notification}=require('electron')
const fs=require('node:fs'),path=require('node:path')
const {randomUUID}=require('node:crypto')
const {fresh,validate,due}=require('./ui/todo-model')
module.exports=function reminders({folder,handle,send,available,show,icon}){
 const file=path.join(folder,'reminders.json')
 let list,notified=new Map(),timer
 function write(next,seen){
  const tmp=file+'.'+randomUUID()
  fs.writeFileSync(tmp,JSON.stringify({...next,notified:[...seen]}),{flag:'wx',mode:0o600})
  fs.renameSync(tmp,file)
  list=next;notified=seen
 }
 const stamp=t=>t.date+'T'+t.time
 function check(){
  if(!list||!available())return
  const now=Date.now()
  const ready=list.items.filter(t=>!t.done&&t.time&&due(t)<=now&&notified.get(t.id)!==stamp(t))
  if(!ready.length)return
  const seen=new Map(notified)
  for(const t of ready)seen.set(t.id,stamp(t))
  try{write(list,seen)}catch{return}
  const text=ready.length===1?ready[0].title:ready.length+' reminders due'
  send('reminderDue',text,ready[0].id)
  if(Notification.isSupported()){
   try{
    const note=new Notification({title:'Orbit · TODO',body:text,icon})
    note.on('click',()=>{if(available()){show();send('reminderDue',text,ready[0].id)}})
    note.show()
   }catch{/* In-app alerts also work without OS notifications. */}
  }
 }
 handle('readTodos',()=>{
  if(!list){
   const disk=fs.existsSync(file)?JSON.parse(fs.readFileSync(file,'utf8')):fresh()
   const checked=validate(disk)
   notified=new Map(disk.notified||[])
   list=checked
   timer=setInterval(check,5000)
   timer.unref()
  }
  return list
 })
 handle('saveTodos',raw=>{
  if(!list)throw Error('Reminders not loaded')
  const next=validate(raw)
  const seen=new Map()
  for(const item of next.items)if(item.time&&stamp(item)===notified.get(item.id))seen.set(item.id,stamp(item))
  write(next,seen)
 })
}
