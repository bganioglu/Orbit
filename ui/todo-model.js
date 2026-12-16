'use strict'
const TodoModel=(()=>{
 const presets={
  simple:['Single list',[]],
  days:['Monday – Sunday',['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday']],
  plan:['Time horizons',['Today','Tomorrow','This Week','This Month','This Year','Near Future']],
  priority:['Priority',['High','Medium','Low']],
  flow:['Progress',['Next up','In progress','Waiting','Later']],
  personal:['Life & work',['Personal','Work','Errands','Ideas']],
  custom:['Custom',[]]
 }
 function defaults(key){
  return presets[key][1].map((name,i)=>({id:key+'-'+i,name}))
 }
 function fresh(){return {preset:'simple',groups:defaults('simple'),items:[]}}
 function day(date=new Date()){
  return [String(date.getFullYear()).padStart(4,'0'),String(date.getMonth()+1).padStart(2,'0'),String(date.getDate()).padStart(2,'0')].join('-')
 }
 function plus(date,n){return new Date(date.getFullYear(),date.getMonth(),date.getDate()+n,12)}
 function due(item){
  return item.date&&item.time?new Date(item.date+'T'+item.time+':00').getTime():null
 }
 function overdue(item,now=new Date()){
  if(item.done||!item.date)return false
  return item.time?due(item)<=now.getTime():item.date<day(now)
 }
 function groupFor(item,list,now=new Date()){
  const has=id=>list.groups.some(g=>g.id===id)
  if(item.group&&has(item.group))return item.group
  if(!item.date)return ''
  const date=new Date(item.date+'T12:00:00')
  const weekday='days-'+((date.getDay()+6)%7)
  if(has(weekday))return weekday
  let index=5
  if(item.date<=day(now))index=0
  else if(item.date===day(plus(now,1)))index=1
  else if(item.date<=day(plus(now,6-(now.getDay()+6)%7)))index=2
  else if(item.date.slice(0,7)===day(now).slice(0,7))index=3
  else if(item.date.slice(0,4)===day(now).slice(0,4))index=4
  return has('plan-'+index)?'plan-'+index:''
 }
 function validate(raw){
  function ensure(ok){if(!ok)throw Error('Invalid reminder data')}
  function text(value,max){
   ensure(typeof value==='string'&&value.trim()&&value.length<=max&&!/[\x00-\x1f\x7f]/.test(value))
   return value.trim()
  }
  function id(value){ensure(typeof value==='string'&&/^[a-z0-9-]{1,64}$/.test(value));return value}
  ensure(raw&&Object.hasOwn(presets,raw.preset)&&Array.isArray(raw.groups)&&raw.groups.length<=32&&Array.isArray(raw.items)&&raw.items.length<=5000)
  const groups=raw.groups.map(g=>({id:id(g.id),name:text(g.name,40)}))
  const ids=new Set(groups.map(g=>g.id))
  ensure(ids.size===groups.length)
  const items=raw.items.map(it=>{
   const {date,time}=it
   ensure(typeof date==='string'&&(!date||(/^\d{4}-\d\d-\d\d$/.test(date)&&day(new Date(date+'T12:00:00'))===date)))
   ensure(typeof time==='string'&&(!time||(date&&/^([01]\d|2[0-3]):[0-5]\d$/.test(time))))
   const task={id:id(it.id),title:text(it.title,300),done:it.done===true,date,time,group:ids.has(it.group)?it.group:''}
   if(time){
    const d=new Date(due(task))
    ensure(day(d)===date&&d.getHours()===Number(time.slice(0,2))&&d.getMinutes()===Number(time.slice(3)))
   }
   return task
  })
  ensure(new Set(items.map(it=>it.id)).size===items.length)
  return {preset:raw.preset,groups,items}
 }
 return {presets,defaults,fresh,day,plus,due,overdue,groupFor,validate}
})()
if(typeof module!=='undefined')module.exports=TodoModel
