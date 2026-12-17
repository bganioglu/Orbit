'use strict'
// Guidance never grants new tools or permissions. Only deterministic local checks can report passed.
const library={
 Software:['Preserve public interfaces. Include regression coverage where appropriate and identify the smallest relevant test command.','Build, project tests and regression coverage'],
 'UI design':['Preserve visual conventions. Specify keyboard actions, focus behavior and both narrow and wide layouts.','Rendered layouts, keyboard navigation and accessibility'],
 Android:['Follow the existing Android architecture. Account for navigation and configuration changes.','Android build, device navigation and rotation'],
 iOS:['Preserve navigation, Dynamic Type and state restoration.','iOS build, device accessibility and restoration'],
 Video:['Provide the requested production materials with explicit timing. Distinguish editable instructions from a rendered video.','Rendered duration, dimensions, sample frames and audio'],
 Writing:['Match the requested audience, tone and structure. Distinguish supported facts from editorial choices.','Tone, factual accuracy and requested structure'],
 Research:['Trace claims to supplied sources. Separate conflicting evidence and flag missing support. Never invent citations or claim external lookup.','Source quality, coverage and claim accuracy'],
 Data:['Make calculations reproducible. Explain missing values, units and assumptions. Preserve the input.','Input integrity, units and independent recalculation'],
 Game:['Document interaction states, representative playtest steps and performance risks.','Playtesting, interaction and frame performance'],
 Automation:['Specify inputs, outputs, a dry run and safe repeat behavior. Avoid running or scheduling the proposed automation.','Dry run, repeatability and side effects'],
 General:['Create usable deliverables. Identify concrete ways to verify the outcome and disclose open questions.','Expected outcome and repeatability']
}
const skills=Object.fromEntries(Object.entries(library).map(([key,[guide,verify]])=>[key,guide+' Review focus: '+verify+'.']))
function manual(kind){
 return {name:library[kind]?.[1]||library.General[1],state:'unverified',detail:'Requires a separate check.'}
}
// One pass, including quoted newlines and escaped double quotes. Never evaluate cells.
function table(data,separator){
 let rows=0,width=0,columns=1,quoted=false,afterQuote=false,start=true,any=false
 function end(){
  if(!any)return
  rows++
  if(!width)width=columns
  if(width!==columns)throw Error('Record '+rows+' has '+columns+' fields. Expected '+width+'.')
  columns=1;any=false;start=true;afterQuote=false
 }
 for(let i=0;i<data.length;i++){
  const c=data[i]
  if(quoted){
   if(c==='"'){
    if(data[i+1]==='"')i++
    else{quoted=false;afterQuote=true}
   }
  }else if(c==='\n'||c==='\r')end()
  else if(c===separator){columns++;start=true;afterQuote=false;any=true}
  else{
   if(afterQuote||c==='"'&&!start)throw Error('Unexpected quotation in record '+(rows+1)+'.')
   quoted=c==='"';start=false;any=true
  }
 }
 if(quoted)throw Error('Unclosed quotation in record '+(rows+1)+'.')
 end()
 if(!rows)throw Error('No records.')
 return rows+' records · '+width+' fields per record'
}
function subtitles(data){
 let count=0,last=-1
 const time=(h,m,s,ms)=>((+h*60+ +m)*60+ +s)*1000+ +ms
 for(const block of data.trim().split(/\n[ \t]*\n+/)){
  const lines=block.split('\n')
  if(/^\d+$/.test(lines[0]))lines.shift()
  const match=/^(\d{2,}):([0-5]\d):([0-5]\d)[,.](\d{3})\s*-->\s*(\d{2,}):([0-5]\d):([0-5]\d)[,.](\d{3})(?:\s+.*)?$/.exec(lines.shift())
  count++
  if(!match||!lines.join('').trim()||lines.some(line=>line.includes('-->')))throw Error('Check the timing and text of cue '+count+'.')
  const start=time(...match.slice(1,5)),end=time(...match.slice(5))
  if(!Number.isSafeInteger(end)||start>=end||start<last)throw Error('Invalid time range or cue order at cue '+count+'.')
  last=start
 }
 return count+' timed cues · ascending starts and positive durations'
}
function inspect(kind,name,content){
 const data=content.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n')
 const checks=[]
 function verify(label,run){
  try{checks.push({name:name+' · '+label,state:'passed',detail:run()})}
  catch(e){checks.push({name:name+' · '+label,state:'failed',detail:e.message})}
 }
 if(kind==='Data'&&/\.(csv|tsv)$/i.test(name))verify('Table structure',()=>table(data,/\.csv$/i.test(name)?',':'\t'))
 if(kind==='Data'&&/\.(jsonl|ndjson)$/i.test(name))verify('JSON records',()=>{
  const lines=data.split('\n')
  if(lines.at(-1)==='')lines.pop()
  if(!lines.length)throw Error('No records.')
  for(const [i,line] of lines.entries()){
   try{JSON.parse(line)}catch{throw Error('Invalid JSON on line '+(i+1)+'.')}
  }
  return lines.length+' records'
 })
 if(kind==='Video'&&/\.srt$/i.test(name))verify('Subtitle timing',()=>subtitles(data))
 if(['Writing','Research'].includes(kind)&&/\.(md|txt)$/i.test(name))verify('Nonempty text',()=>{
  if(!data.trim())throw Error('Empty document.')
  return (data.match(/\S+/g)||[]).length+' whitespace-separated words'
 })
 return checks
}
function assess(criteria,review){
 const items=review?.assessments
 if(typeof review?.pass!=='boolean'||![review.findings,review.evidence].every(a=>Array.isArray(a)&&a.every(x=>typeof x==='string'))||
    !Array.isArray(items)||items.length!==criteria.length)throw Error('Independent review did not cover the complete plan.')
 const ordered=Array(criteria.length)
 for(const x of items){
  if(!Number.isInteger(x?.index)||x.index<0||x.index>=criteria.length||ordered[x.index]||
     !['supported','failed','unverified'].includes(x.status)||typeof x.basis!=='string'||!x.basis.trim()||x.basis.length>1500)
   throw Error('Missing or invalid criterion evidence.')
  ordered[x.index]=x
 }
 return {...review,assessments:ordered,pass:review.pass&&!ordered.some(x=>x.status==='failed')}
}
module.exports={skills,manual,inspect,assess}
