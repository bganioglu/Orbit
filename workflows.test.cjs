'use strict'
const {test}=require('node:test'),assert=require('node:assert/strict')
const {inspect,manual,skills,assess}=require('./workflows.cjs')
const E=require('./engine.cjs')
test('every workflow identifies actual verification still required',()=>{
 assert.equal(Object.keys(skills).length,11)
 for(const [key,value] of Object.entries(skills)){
  const check=manual(key)
  assert.equal(check.state,'unverified')
  assert(value.includes(check.name))
 }
})
test('quoted and multiline records, Unicode BOM, escaped quotes, TSV and ragged records',()=>{
 const csv=x=>inspect('Data','sample.csv',x)[0]
 const input='\ufeffa,b,c\r\n"a\nb","""a,b""",=SUM(A2)\r\n,,\r\n'
 assert.equal(csv(input).state,'passed')
 assert.match(csv(input).detail,/3 records · 3 fields/)
 for(const bad of ['','\n','name,count\none','x,y\n"unclosed,","missing','a,b\n"yes"no,2','1,2\n3,4,5'])assert.equal(csv(bad).state,'failed')
 assert.equal(inspect('Data','t.tsv','a\tb\n1\t2')[0].state,'passed')
 assert.deepEqual(inspect('Writing','t.tsv','x'),[])
})
test('line-delimited JSON is checked separately and errors do not quote content',()=>{
 const state=x=>inspect('Data','rows.ndjson',x)[0]
 assert.equal(state('1\n{"a":"b"}\r\n').state,'passed')
 for(const value of ['','1\n\n3\n','1\nprivate content']){
  const result=state(value)
  assert.equal(result.state,'failed')
  assert.doesNotMatch(result.detail,/private/)
 }
})
test('SRT detects reversed, malformed, missing and out-of-order cues without claiming a render',()=>{
 const cue='1\r\n00:00:01,200 --> 00:00:02,100\r\nExample'
 const run=x=>inspect('Video','titles.srt',x)[0]
 assert.equal(run(cue+'\r\n\r\n'+cue.replace('01,200','01,500')).state,'passed')
 for(const bad of [cue.replace('01,200','02,400'),cue.replace('02,100','66,100'),cue.replace('Example',''),cue+'\n\n'+cue.replace('01,200','00,200'),''])assert.equal(run(bad).state,'failed')
 assert.equal(manual('Video').state,'unverified')
})
test('text checks measure only content and leave claim verification to humans',()=>{
 assert.equal(inspect('Writing','a.md',' \n ')[0].state,'failed')
 assert.equal(inspect('Research','a.txt','Two words')[0].detail,'2 whitespace-separated words')
 assert.equal(manual('Research').state,'unverified')
})
test('review must cover each criterion once and cannot override a failure',()=>{
 const a={index:0,status:'unverified',basis:'No device access'},b={index:1,status:'failed',basis:'Broken test'}
 const result=assessments=>assess(['a','b'],{pass:true,assessments,findings:[],evidence:[]})
 for(const items of [[],[a],[a,a],[a,{...b,index:2}],[a,{...b,basis:' '}],[a,{...b,status:'passed'}]])assert.throws(()=>result(items))
 assert.deepEqual(result([b,a]).assessments,[a,b])
 assert.equal(result([b,a]).pass,false)
 assert.equal(result([a,{...b,status:'supported'}]).pass,true)
})
test('executable plans need bounded criteria but clarification can precede them',()=>{
 const plan={summary:'sample',criteria:[],steps:[{title:'sample',role:'Developer',depends:[],files:[]}],question:''}
 for(const criteria of [[],[''],['x'.repeat(601)],Array(17).fill('x')])assert.throws(()=>E.graph({...plan,criteria}))
 assert.deepEqual(E.graph({...plan,steps:[],question:'Which region?'}),[])
})
