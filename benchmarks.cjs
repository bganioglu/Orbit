'use strict'
// Offline scoring. No provider calls, credentials or transmission.
const fs=require('node:fs')
const cases=[
 ['code','Software','Fix a one-day date shift when exporting a reminder from New York.',['Local day preserved','UTC unaffected','DST regression test']],
 ['ui','UI design','Dismiss an assignment dialog on an outside click.',['Escape works','Inside click preserved','Dragging outside preserved','850x570 usable']],
 ['research','Research','Compare two supplier proposals using only the provided briefs.',['Claims traced to briefs','Missing numbers marked unknown','Recommendation explains tradeoffs']],
 ['video','Video','Prepare a 30 second storyboard for a product launch.',['Timing sums to 30 seconds','Every shot has direction','Unrendered work clearly labeled']],
 ['general','General','Prepare a travel packing checklist for a three-day workshop.',['Indoor and outdoor options','No duplicate entries','Organized by purpose']]
].map(([id,skill,request,criteria])=>({id,skill,request,criteria}))
function score(records){
 const ids=new Set()
 const rows=records.map(r=>{
  const c=cases.find(x=>x.id===r.id)
  if(!c||ids.has(r.id)||!Array.isArray(r.passed)||r.passed.length!==c.criteria.length||!r.passed.every(x=>typeof x==='boolean')||
    !['revisions','regressions','seconds'].every(k=>Number.isFinite(r[k])&&r[k]>=0)||
    !['revisions','regressions'].every(k=>Number.isInteger(r[k]))||
    !['tokens','cost','verificationFailures'].every(k=>r[k]==null||Number.isFinite(r[k])&&r[k]>=0&&(k==='cost'||Number.isInteger(r[k])))||
    !Number.isInteger(r.human)||r.human<1||r.human>5)throw Error('Check result for '+r.id)
  ids.add(r.id)
  return {id:r.id,criteria:r.passed.filter(Boolean).length+'/'+c.criteria.length,firstPass:r.passed.every(Boolean)&&!r.revisions&&!r.regressions&&!r.verificationFailures,verificationFailures:r.verificationFailures??'unknown',regressions:r.regressions,revisions:r.revisions,seconds:r.seconds,human:r.human,tokens:r.tokens??'unknown',cost:r.cost??'unknown'}
 })
 if(ids.size!==cases.length)throw Error('Score the full fixture set')
 return rows
}
const path=require('node:path')
const fixtures={
 code:{
  'export.js':"export const exportDate = iso => new Date(iso).toISOString().slice(0, 10)\n",
  'cases.json':JSON.stringify([
   {iso:'2026-03-08T04:30:00Z',zone:'America/New_York',expected:'2026-03-07'},
   {iso:'2026-03-09T03:30:00Z',zone:'America/New_York',expected:'2026-03-08'},
   {iso:'2026-03-09T03:30:00Z',zone:'UTC',expected:'2026-03-09'}
  ],null,2)
 },
 ui:{'index.html':'<!doctype html>\n<title>Assign</title><button id="open">Assign Agent</button><dialog><label>Task <input></label></dialog>\n<script>document.querySelector("button").onclick=()=>document.querySelector("dialog").showModal()</script>\n'},
 research:{'proposal-a.md':'Pine offers 100 reusable cups for $240 delivered in five business days. No customization.','proposal-b.md':'Fern offers 100 reusable cups delivered in three business days. Custom logo included. Price pending.','brief.md':'The event is in seven business days. Total budget is $300. A logo is optional.'},
 video:{'brief.md':'Announce a reusable insulated travel mug with a twist cap. Target commuters. End with a store visit. No stock footage or unsupported performance claims.'},
 general:{'brief.md':'Three days at a design workshop. One outdoor drawing session in light rain and two indoor presentation days. One carry-on. Materials are provided.'}
}
function prepare(folder){
 const root=path.resolve(folder)
 fs.mkdirSync(root,{recursive:false,mode:0o700})
 for(const c of cases){
  const dir=path.join(root,c.id)
  fs.mkdirSync(dir,{mode:0o700})
  for(const [file,text] of Object.entries(fixtures[c.id]))fs.writeFileSync(path.join(dir,file),text,{flag:'wx'})
 }
 const write=(file,data)=>fs.writeFileSync(path.join(root,file),JSON.stringify(data,null,2)+'\n',{flag:'wx'})
 write('cases.json',cases)
 write('ratings.json',cases.map(c=>({id:c.id,passed:c.criteria.map(()=>null),human:null,revisions:null,regressions:null,verificationFailures:null,seconds:null,tokens:null,cost:null})))
}
function compare(baseline,candidate){
 score(baseline);score(candidate)
 const pair=cases.map(c=>[baseline.find(x=>x.id===c.id),candidate.find(x=>x.id===c.id)])
 const sums=items=>{
  const total=key=>items.every(x=>Number.isFinite(x[key]))?items.reduce((n,x)=>n+x[key],0):'unknown'
  const all=items.flatMap(x=>x.passed)
  return {
   acceptance:all.filter(Boolean).length/all.length,
   firstPass:score(items).filter(x=>x.firstPass).length/items.length,
   meanHuman:total('human')/items.length,regressions:total('regressions'),
   verificationFailures:total('verificationFailures'),revisions:total('revisions'),
   seconds:total('seconds'),tokens:total('tokens'),cost:total('cost')
  }
 }
 const losses=[],gains=[]
 let priorPasses=0
 pair.forEach(([a,b],i)=>a.passed.forEach((ok,n)=>{
  if(ok)priorPasses++
  if(ok!==b.passed[n])(ok?losses:gains).push(cases[i].id+' · '+cases[i].criteria[n])
 }))
 return {baseline:sums(baseline),candidate:sums(candidate),regressionRate:priorPasses?losses.length/priorPasses:'unknown',losses,gains}
}
if(require.main===module){
 const args=process.argv.slice(2)
 if(!args.length)console.log(JSON.stringify(cases,null,2))
 else if(args.length===2&&args[0]==='--prepare')prepare(args[1])
 else{
  const runs=args.map(file=>JSON.parse(fs.readFileSync(file,'utf8')))
  for(const [i,run] of runs.entries()){
   console.log(args[i]);console.table(score(run))
   if(i)console.log(JSON.stringify(compare(runs[0],run),null,2))
  }
 }
}
module.exports={cases,score,prepare,compare}
