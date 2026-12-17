'use strict'
const day=86400000
// Work in calendar dates, independent of the runner's local timezone.
function nextDue(r,now=Date.now()){
 const fmt=new Intl.DateTimeFormat('sv-SE',{timeZone:r.zone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'})
 const wall=t=>Date.parse(fmt.format(t).replace(' ','T')+'Z')
 const clock=new Date(r.nominal??wall(r.when))
 const anchor=r.anchor||clock.getUTCDate()
 for(let skipped=0;skipped<36600;skipped++){
  if(r.repeat==='Monthly'){
   clock.setUTCDate(1);clock.setUTCMonth(clock.getUTCMonth()+1)
   const end=new Date(clock);end.setUTCMonth(end.getUTCMonth()+1,0)
   clock.setUTCDate(Math.min(anchor,end.getUTCDate()))
  }else clock.setUTCDate(clock.getUTCDate()+(r.repeat==='Weekly'?7:1))
  const nominal=+clock
  if(nominal+2*day<now)continue
  // For a repeated time take the first occurrence. For a missing time
  // move forward by the gap, retaining the original clock for the next run.
  const choices=[-day,0,day].map(d=>nominal+(nominal+d-wall(nominal+d)))
  const when=Math.min(...choices.filter(t=>wall(t)>=nominal))
  if(Number.isFinite(when)&&when>now&&when>r.when)return {when,nominal,anchor,skipped}
 }
 throw Error('Schedule expired')
}
function tick({db,load,persist},launch,event,now=Date.now()){
 const rows=db.prepare("SELECT id FROM runs WHERE json_extract(data,'$.state')='Scheduled'").all()
 for(const {id} of rows){
  let job
  db.exec('BEGIN IMMEDIATE')
  try{
   const r=load(id)
   if(r.state==='Scheduled'&&(!r.when||r.when<=now)){
    const parent=r.after?load(r.after):null
    if(!parent||parent.state==='Approved'){
     const due=Math.max(r.when||0,parent?.accepted||0)
     const late=due&&now-due>120000
     if(late)r.missed={due,noticed:now}
     if(late&&r.missedPolicy==='Ask first'){
      r.state='Missed start'
      event(r,'Missed start · waiting for your decision')
     }else{
      r.state='Analyzing';job=id
      event(r,late?'Missed start · running one catch-up occurrence':'Scheduled run due')
     }
     persist(r)
    }
   }
   db.exec('COMMIT')
  }catch(e){db.exec('ROLLBACK');throw e}
  if(job)launch(job)
 }
 return true
}
module.exports={nextDue,tick}
// Only trim finished, explicitly opted-in runs. Never remove output directories,
// branch ownership, Git receipts or the evidence for the approved revision.
function trimHistory({db,load,persist},now=Date.now()){
 const candidates=db.prepare("SELECT id FROM runs WHERE json_extract(data,'$.state')='Approved' AND json_extract(data,'$.trimDays') IN (30,90,365) AND json_extract(data,'$.trimmed') IS NULL AND json_extract(data,'$.accepted')+json_extract(data,'$.trimDays')*86400000<=? LIMIT 32").all(now)
 for(const {id} of candidates){
  db.exec('BEGIN IMMEDIATE')
  try{
   const r=load(id)
   if(r.state==='Approved'&&!r.gitPid&&!r.pid&&!r.trimmed&&[30,90,365].includes(r.trimDays)&&r.accepted+r.trimDays*day<=now){
    db.prepare('DELETE FROM attempts WHERE run=?').run(id)
    delete r.prior
    Object.assign(r,{notes:'',memory:'',messages:[],instructions:[],stream:'',routes:[],historyCount:0,trimmed:now,
     events:[{time:now,text:'Detailed activity cleared under the approved retention setting'}]})
    persist(r)
   }
   db.exec('COMMIT')
  }catch(e){db.exec('ROLLBACK');throw e}
 }
}
module.exports.trimHistory=trimHistory
