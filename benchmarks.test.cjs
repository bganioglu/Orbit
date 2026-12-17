const {test}=require('node:test'),assert=require('node:assert/strict')
const {cases,score}=require('./benchmarks.cjs')
test('benchmark requires complete human-scored comparisons and preserves unknown spend',()=>{
 const records=cases.map(c=>({id:c.id,passed:c.criteria.map(()=>true),human:4,revisions:0,regressions:0,seconds:30}))
 assert.throws(()=>score(records.slice(1)))
 records[0].regressions=1
 const result=score(records)
 assert(!result[0].firstPass)
 assert.equal(result[1].cost,'unknown')
 assert(result[1].firstPass)
})
test('benchmark projects are reproducible and never overwrite an earlier evaluation',t=>{
 const {prepare}=require('./benchmarks.cjs')
 const fs=require('node:fs'),path=require('node:path')
 const root=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'orbit-bench-'))
 t.after(()=>fs.rmSync(root,{recursive:true,force:true}))
 const a=path.join(root,'a'),b=path.join(root,'b')
 prepare(a);prepare(b)
 assert.throws(()=>prepare(a),/EEXIST/)
 for(const c of cases){
  const inputs=fs.readdirSync(path.join(a,c.id))
  assert(inputs.length>0)
  for(const f of inputs)assert.deepEqual(fs.readFileSync(path.join(a,c.id,f)),fs.readFileSync(path.join(b,c.id,f)))
 }
 assert.throws(()=>score(JSON.parse(fs.readFileSync(path.join(a,'ratings.json'),'utf8'))))
})
test('quality comparisons report dropped criteria independently of gains, human feedback and unknown cost',()=>{
 const {compare}=require('./benchmarks.cjs')
 const a=cases.map(c=>({id:c.id,passed:c.criteria.map(()=>true),verificationFailures:0,human:4,revisions:0,regressions:0,seconds:5,tokens:500}))
 const b=structuredClone(a).reverse()
 a[0].passed[1]=false
 b[0].passed[0]=false;b[1].verificationFailures=1
 const result=compare(a,b)
 assert.equal(result.baseline.acceptance,result.candidate.acceptance)
 assert.equal(result.losses.length,1);assert.equal(result.gains.length,1)
 assert.equal(result.regressionRate,1/(a.flatMap(x=>x.passed).length-1))
 assert.equal(result.candidate.cost,'unknown')
 assert.equal(result.candidate.tokens,2500)
 assert.equal(result.candidate.firstPass,0.6)
 b[0].cost=-1
 assert.throws(()=>compare(a,b))
})
