'use strict'
const E=require('./engine.cjs'),P=require('./provider.cjs')
const {check}=E
const clip=(s,n=700)=>P.redact(s||'').slice(0,n)
function handoff(r,step){
 const dependencies=new Set(step?.depends||[])
 const ordered=[...(r.results||[])].reverse().sort((a,b)=>Number(dependencies.has(b.step))-Number(dependencies.has(a.step)))
 const entries=[]
 for(const result of ordered){
  const x={step:result.step,role:clip(result.role,80),provider:result.provider,files:result.files,summary:clip(result.summary,1200),concerns:result.concerns?.slice(0,3).map(c=>clip(c,400))}
  if(JSON.stringify([...entries,x]).length<=9000)entries.push(x)
 }
 return {completed:entries,omitted:ordered.length-entries.length}
}
function snapshot(r){
 return {
  number:(r.historyCount||0)+1,time:Date.now(),state:r.state,objective:clip(r.plan?.summary||r.title,1200),
  question:clip(r.plan?.question),decisions:(r.plan?.assumptions||[]).slice(0,12).map(x=>clip(x,250)),
  criteria:(r.plan?.criteria||[]).map(x=>clip(x,600)),results:handoff(r),files:r.files.slice(0,192),
  providers:[...new Set((r.routes||[]).map(x=>x.provider))],requests:r.requests||0,
  checks:r.checks.slice(0,200).map(x=>({name:x.name,state:x.state,detail:clip(x.detail,240)})),
  findings:(r.review?.findings||[]).slice(0,12).map(x=>clip(x,300)),
  open:(r.review?.assessments||[]).filter(x=>x.status!=='supported').map(x=>({index:x.index,status:x.status,basis:clip(x.basis,350)})),
  reason:clip(r.events.at(-1)?.text),digest:r.digest
 }
}
// Archive the previous attempt and the new state in one transaction. A retry
// must never erase the record that explains why the retry was necessary.
function archive(db,r,record,persist){
 db.exec('BEGIN IMMEDIATE')
 try{
  db.prepare('INSERT INTO attempts(run,n,summary) VALUES(?,?,?)').run(r.id,record.number,JSON.stringify(record))
  r.historyCount=record.number
  r.prior={objective:record.objective,question:record.question,decisions:record.decisions.slice(0,5),files:record.files.slice(0,16),
   completed:record.results.completed.slice(0,3).map(x=>clip(x.summary,450)),findings:record.findings.slice(0,3),open:record.open.slice(0,4),
   checks:record.checks.filter(x=>x.state!=='passed').slice(0,5),reason:record.reason}
  r.routes=[]
  persist(r)
  db.exec('COMMIT')
 }catch(e){db.exec('ROLLBACK');throw e}
}
function history(db,r,n){
 check(Number.isSafeInteger(n)&&n>0&&n<=r.historyCount,'Unknown revision')
 const row=db.prepare('SELECT summary FROM attempts WHERE run=? AND n=?').get(r.id,n)
 check(row,'Missing revision')
 return JSON.parse(row.summary)
}
// Required inputs take priority. Rotate only lower-ranked optional context.
// Force a smaller assignment instead of silently dropping an attachment or a review file.
function selection(r,source,stage,step){
 const dir=r.base?source:r.project
 const max=r.contextLimit??220000
 const data=E.context(dir,r.title+' '+(step?.title||''),[],Math.min(48000,max),r.requests||0)
 const files=Object.create(null),mandatory=new Set(r.attach)
 const put=(root,f,limit,required)=>{
  if(!E.safe(f))throw Error('Restricted context path')
  let text
  try{text=E.read(root,f,limit)}catch(e){
   if(required||e.code!=='ENOENT')throw e
   return
  }
  files[f]=text;mandatory.add(f)
 }
 for(const f of r.attach)put(dir,f,65536,true)
 for(const f of step?.files||[])put(source,f,200000,false)
 const inputs=(r.results||[]).filter(x=>step?.depends?.includes(x.step)).flatMap(x=>x.files||[])
 for(const f of new Set(stage==='review'?r.files:inputs))put(source,f,240000,true)
 check(JSON.stringify({files}).length<=max,'Required context exceeds the limit. Narrow the task or raise the context allowance.')
 const names=[]
 const fits=()=>JSON.stringify({files,names}).length<=max
 check(fits(),'Required context exceeds the limit. Narrow the task or raise the context allowance.')
 const optional=Object.keys(data.files)
 const turn=(r.requests||0)%Math.max(1,optional.length)
 let omitted=0
 for(const f of new Set(['AGENTS.md','CLAUDE.md',...r.files.slice().reverse(),...optional.slice(turn),...optional.slice(0,turn)])){
  if(mandatory.has(f))continue
  if(r.files.includes(f))files[f]=E.read(source,f,240000)
  else if(Object.hasOwn(data.files,f))files[f]=data.files[f]
  else continue
  if(!fits()){delete files[f];omitted++}
 }
 let left=max-JSON.stringify({files,names}).length
 for(const n of data.names){
  const cost=JSON.stringify(n).length+1
  if(cost>left){omitted++;continue}
  names.push(n);left-=cost
 }
 return {files,names,omitted}
}
module.exports={handoff,snapshot,archive,history,selection}
