'use strict'
const {test}=require('node:test'),assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),{randomUUID}=require('node:crypto')
const E=require('./engine.cjs'),R=require('./runner.cjs'),P=require('./provider.cjs'),H=require('./hub')
const {initialWorkspace}=require('./security'),{target}=require('./recovery'),launch=require('./launch')
test('only the Windows Store Codex desktop binary needs a daemon-free interactive launch',()=>{
 assert.deepEqual(launch.codexArgs(String.raw`C:\Program Files\WindowsApps\OpenAI.Codex_1.2.3_x64__abc\app\resources\codex.exe`),['--no-daemon'])
 for(const exe of ['C:/tools/codex.exe','/opt/homebrew/bin/codex','C:/WindowsApps/Other_1/app/resources/codex.exe']){
  assert.deepEqual(launch.codexArgs(exe),[])
 }
})
function setup(t){
 const base=fs.mkdtempSync(path.join(os.tmpdir(),'orbit-test-'))

 const dir=path.join(base,'project')
 fs.mkdirSync(dir)
 fs.writeFileSync(path.join(dir,'main.js'),'const foo=1\n')
 const q={title:'Change foo',dir,id:randomUUID(),ticket:randomUUID(),kind:'Software',level:'Adaptive',provider:'Codex',auth:'chatgpt',model:'',role:'Auto',autonomy:'Review plan',minutes:15,parallel:2,corrections:1,attach:[],notes:'',memory:'',reference:'',repeat:'Once'}
 const db=R.database(base)
 t.after(()=>{db.db.close();fs.rmSync(base,{recursive:true,force:true,maxRetries:3})})
 return {base,dir,q,...db}
}
const plan={summary:'Implement',question:'',criteria:['one edit'],assumptions:[],complexity:'Moderate',steps:[{title:'Edit foo',role:'Developer',files:['main.js'],depends:[]}]}
function fake({schema}){
 if(schema===E.schemas.plan)return structuredClone(plan)
 if(schema===E.schemas.review)return {pass:true,assessments:[{index:0,status:'supported',basis:'Checked the supplied fixture'}],evidence:['inspected'],findings:[]}
 return {summary:'Edited',concerns:[],edits:[{file:'main.js',before:'',after:'const foo=2\n'}]}
}
test('migration preserves original IDs, backups and records exactly once',t=>{
 const {base}=setup(t),s=initialWorkspace('pc')
 s.reopen=[{id:'terminal',token:randomUUID()}]
 fs.writeFileSync(path.join(base,'workspace.json'),JSON.stringify(s))
 fs.writeFileSync(path.join(base,'reminders.json'),JSON.stringify(require('./ui/todo-model').fresh()))
 for(let n=0;n<2;n++){
  const db=H.storage(base,s)
  const config=JSON.parse(db.prepare('select json from config').get().json)
  assert.deepEqual(H.validateSpaces(config).spaces[0].projects,['terminal'])
  db.close()
 }
 const backups=fs.readdirSync(path.join(base,'pre-agents'))
 assert.equal(backups.length,2)
 assert.equal(fs.readFileSync(path.join(base,'pre-agents',backups.find(n=>n.startsWith('workspace'))),'utf8'),JSON.stringify(s))
})
test('invalid reminder data cannot complete migration',t=>{
 const {base}=setup(t);fs.writeFileSync(path.join(base,'reminders.json'),'{}')
 assert.throws(()=>H.storage(base,initialWorkspace('pc')))
})
test('Codex remote launch keeps shell and Claude policies and pins',t=>{
 const {base}=setup(t),s=initialWorkspace('pc')
 s.projects[0].device='mac';s.hosts.mac='dev@mac.local'
 s.keys.mac='ssh-ed25519 '+Buffer.concat([Buffer.from('0000000b7373682d6564323535313900000020','hex'),Buffer.alloc(32,3)]).toString('base64')
 const p=target(s,'terminal','codex','pc')
 const args=launch(p,'pc')[1]
 assert.match(args.at(-1),/tmux -u new-session .*'codex'/)
 assert(!args.at(-1).includes('claude'))
 const probe=H.ssh(s,base).args
 assert(probe.includes('-T')&&probe.includes('StrictHostKeyChecking=yes')&&probe.includes('BatchMode=yes'))
 assert.equal(probe.at(-1),s.hosts.mac)
})
test('context, edit and secrets boundaries',t=>{
 const {dir}=setup(t)
 for(const n of ['../p','.env','/var/log','a/b/../../x','a\\b','key.pem','token.json','node_modules/x','src/.git/index','C:/p','con.txt'])assert(!E.safe(n),n)
 fs.writeFileSync(path.join(dir,'secrets.txt'),'password=hello')
 fs.writeFileSync(path.join(dir,'data.json'),'{"token":"abcdefgh"}')
 assert.deepEqual(Object.keys(E.context(dir,'foo').files),['main.js'])
 assert.throws(()=>E.read(dir,'data.json'))
 assert.throws(()=>E.apply({output:dir},[{step:{files:['main.js']},result:{summary:'',edits:[{file:'other',before:'',after:'unsafe'}]}}]))
})
test('graph prevents cycles and serializes overlapping writers',()=>{
 assert.throws(()=>E.graph({...plan,steps:[{...plan.steps[0],depends:[0]}]}))
 const st=plan.steps[0]
 assert.deepEqual(E.batches([st,st,{...st,files:['other.js']}],[],2),[0,2])
 assert.deepEqual(E.batches([st,{...st,depends:[0]}],[0],2),[1])
})
test('duplicate tickets, stale approvals and duration limits',t=>{
 const {q,add,persist,load}=setup(t)
 assert.throws(()=>add({...q,minutes:999}))
 const r=add(q),old=load(r.id)
 assert.equal(add({...q,id:randomUUID()}).id,r.id)
 persist(r);assert.throws(()=>persist(old))
})
test('isolated full lifecycle, mandatory check, stale review',async t=>{
 const {q,base,add,persist}=setup(t),r=add(q)
 await R.execute(r,base,persist,new AbortController().signal,fake)
 assert.equal(r.state,'Awaiting approval')
 r.state='Queued';await R.execute(r,base,persist,new AbortController().signal,fake)
 assert.equal(r.state,'Ready for review')
 assert.equal(E.read(r.project,'main.js'),'const foo=1\n')
 assert.equal(E.read(r.output,'main.js'),'const foo=2\n')
 assert.equal(r.checks[0].state,'passed')
 assert.equal(r.checks[1].state,'unverified')
 fs.writeFileSync(path.join(r.output,'main.js'),'bad (')
 assert.notEqual(E.evidence(r).digest,r.digest)
 assert.equal(E.evidence(r).checks[0].state,'failed')
})
test('independent review cannot fabricate passing checks',async t=>{
 const {q,add,base,persist}=setup(t)
 const r=add({...q,autonomy:'Auto until review',corrections:0})
 await R.execute(r,base,persist,new AbortController().signal,x=>x.schema===E.schemas.review?{pass:false,assessments:[{index:0,status:'failed',basis:'Issue'}],findings:['Issue'],evidence:[]}:fake(x))
 assert.equal(r.state,'Blocked')
})
test('clarification prevents execution even under automatic policy',async t=>{
 const {q,add,base,persist}=setup(t)
 const r=add({...q,autonomy:'Auto until review'})
 await R.execute(r,base,persist,new AbortController().signal,()=>({...plan,question:'Which platform?',steps:[]}))
 assert.equal(r.state,'Needs clarification')
 assert.equal(r.files.length,0)
})
test('git isolation, syntax evidence, clean base and reviewable diff',async t=>{
 const {dir,q,add,base,persist}=setup(t)
 const git=(...args)=>E.git(dir,...args)
 git('init','-q');git('add','main.js');git('-c','user.email=example@example.invalid','-c','user.name=Example','commit','-m','sample')
 const r=add({...q,autonomy:'Auto until review'})
 await R.execute(r,base,persist,new AbortController().signal,x=>x.schema===E.schemas.work?{summary:'updated',concerns:[],edits:[{file:'main.js',before:'foo=1',after:'foo=2'}]}:fake(x))
 assert.equal(r.state,'Ready for review')
 assert.match(r.diff,/foo=2/)
 assert.equal(git('status','--porcelain'),'')
 assert.equal(r.digest,E.evidence(r).digest)
 const accept=()=>R.request(base,{v:1,id:r.id,action:'accept',rev:r.rev})
 const initialIndex=E.git(r.output,'write-tree')
 fs.writeFileSync(path.join(r.output,'main.js'),'const foo=3\n')
 assert.throws(accept,/Unreviewed/)
 assert.equal(E.git(r.output,'write-tree'),initialIndex)
 fs.writeFileSync(path.join(r.output,'main.js'),'const foo=2\n')
 fs.writeFileSync(path.join(r.output,'extra.md'),'outside plan')
 assert.throws(accept,/Unreviewed/)
 E.git(r.output,'add','extra.md')
 assert.throws(accept,/Unexpected staged/)
 assert.equal(git('status','--porcelain'),'')
 assert.equal(git('rev-parse','HEAD'),r.base)
 fs.writeFileSync(path.join(dir,'main.js'),'uncommitted')
 assert.throws(()=>E.prepare({...q,id:randomUUID()},base),/local changes/)
 assert.equal(E.read(dir,'main.js'),'uncommitted')
})

test('recurrence preserves local hours across DST, month boundaries and missed starts',()=>{
 const r={when:Date.parse('2026-03-07T13:00Z'),zone:'America/New_York',repeat:'Daily'}
 assert.equal(R.nextDue(r,r.when).when,Date.parse('2026-03-08T12:00Z'))
 assert.equal(R.nextDue(r,Date.parse('2026-03-12T18:00Z')).when,Date.parse('2026-03-13T12:00Z'))
 const m={when:Date.parse('2026-01-31T09:00Z'),zone:'UTC',repeat:'Monthly'}
 const feb=R.nextDue(m,m.when)
 assert.equal(feb.when,Date.parse('2026-02-28T09:00Z'))
 assert.equal(R.nextDue({...m,...feb},feb.when).when,Date.parse('2026-03-31T09:00Z'))
})
test('structured Codex transport handles schema, events and messages without a live account',async t=>{
 const {base}=setup(t),script=path.join(base,'fixture.cjs')
 fs.writeFileSync(script,[
  "const rl=require('node:readline').createInterface({input:process.stdin})",
  "const send=o=>console.log(JSON.stringify(o))",
  "rl.on('line',line=>{const {id,method,params}=JSON.parse(line); if(id==null)return",
  "const result=method==='account/read'?{account:{type:'chatgpt'}}:method==='model/list'?{data:[{model:'demo',isDefault:true,supportedReasoningEfforts:[{reasoningEffort:'high'}]}]}:method==='thread/start'?{thread:{id:'thread'}}:{}",
  "send({id,result})",
  "if(method==='turn/start'&&params.threadId==='thread'&&params.outputSchema&&params.effort==='high'){",
  "send({method:'item/agentMessage/delta',params:{delta:'part'}})",
  "send({method:'item/completed',params:{item:{type:'agentMessage',text:'{}'}}})",
  "send({method:'turn/completed',params:{turn:{status:'completed'}}})}})"
 ].join('\n'))
 const events=[]
 const c=P.codex(base,AbortSignal.timeout(4000),(...a)=>events.push(a),[process.execPath,script])
 try{
  const info=await c.init()
  assert.equal(info.auth,'chatgpt')
  assert.deepEqual(info.models[0].efforts,['high'])
  assert.equal(await c.ask('test','demo','high',E.schemas.review),'{}')
  assert.deepEqual(events,[['delta','part']])
 }finally{c.close()}
})
test('independent writers get isolated proposals before a single application pass',async t=>{
 const {q,add,base,persist}=setup(t),r=add({...q,autonomy:'Auto until review'})
 let concurrency=0,peak=0
 await R.execute(r,base,persist,new AbortController().signal,async x=>{
  if(x.schema===E.schemas.plan)return {...plan,steps:['one.md','two.md'].map(file=>({...plan.steps[0],title:file,files:[file]}))}
  if(x.schema===E.schemas.work){
   concurrency++;peak=Math.max(peak,concurrency)
   await new Promise(resolve=>setTimeout(resolve,20))
   concurrency--
   const name=x.prompt.split('Current assignment: ')[1].split('\n')[0]
   return {summary:'Draft',concerns:[],edits:[{file:JSON.parse(name).title,before:'',after:'written'}]}
  }
  return fake(x)
 })
 assert.equal(peak,2);assert.equal(r.artifacts.length,2)
})
test('failed checks force bounded correction even if reviewer approves',async t=>{
 const {q,add,base,persist}=setup(t),r=add({...q,autonomy:'Auto until review'})
 await R.execute(r,base,persist,new AbortController().signal,x=>{
  if(x.schema!==E.schemas.work)return fake(x)
  return {summary:'bad syntax',concerns:[],edits:[{file:'main.js',before:r.attempt?'(':'' ,after:r.attempt?'((': '('}]}
 })
 assert.equal(r.state,'Blocked');assert.equal(r.attempt,1)
})

test('mixed providers require opt-in, capacity fallback never follows authentication failure',async t=>{
 const {q,base,add,persist}=setup(t)
 for(const [mode,expected] of [['Off',['Codex','Codex','Codex']],['Review only',['Codex','Codex','Claude']],['Implementation only',['Codex','Claude','Codex']]]){
  const r=add({...q,id:randomUUID(),ticket:randomUUID(),mix:mode,autonomy:'Auto until review'})
  const sequence=[]
  await R.execute(r,base,persist,new AbortController().signal,x=>{sequence.push(x.provider);return fake(x)})
  assert.deepEqual(sequence,expected)
 }
 const r=add({...q,mix:'Fallback on error'})
 const sequence=[]
 await assert.rejects(R.execute(r,base,persist,new AbortController().signal,x=>{sequence.push(x.provider);throw Error('Authentication changed')}),/Authentication/)
 assert.deepEqual(sequence,['Codex'])
})
test('review gates and recurrence are durable and prevent duplicate approval',async t=>{
 const {base,q,add,persist,load}=setup(t)
 const r=add({...q,when:Math.floor(Date.now()/60000)*60000+3600000,zone:'UTC',repeat:'Weekly',autonomy:'Auto until review'})
 assert.equal(r.state,'Scheduled')
 r.state='Analyzing'
 await R.execute(r,base,persist,new AbortController().signal,fake)
 const msg={v:1,action:'accept',id:r.id,rev:r.rev}
 const out=R.request(base,msg)
 assert.equal(load(out.next).state,'Scheduled')
 assert.equal(load(out.next).when,r.when+7*86400000)
 assert.throws(()=>R.request(base,msg),/updated/)
})
test('paused work cannot overwrite cancellation or continue silently',t=>{
 const {base,q,add,load,persist}=setup(t),r=add(q)
 R.request(base,{v:1,action:'pause',id:r.id,rev:r.rev})
 assert.throws(()=>persist(r))
 const paused=load(r.id)
 assert.equal(paused.state,'Paused')
 R.request(base,{v:1,action:'cancel',id:r.id,rev:paused.rev})
 assert.equal(load(r.id).state,'Cancelled')
})

test('read-only steps cannot write even when a provider proposes an edit',t=>{
 const {dir}=setup(t)
 assert.throws(()=>E.apply({output:dir,files:[]},[{step:{files:[]},result:{summary:'',edits:[{file:'surprise.txt',before:'',after:'x'}]}}]),/Unplanned/)
 assert.equal(fs.existsSync(path.join(dir,'surprise.txt')),false)
})
test('late delivery cannot start work after a missing submission is reconciled',t=>{
 const {q,base,db}=setup(t)
 const lookup={action:'reconcile',id:q.id,ticket:q.ticket,v:1}
 for(let n=0;n<2;n++)assert.equal(R.request(base,lookup).state,'Not received')
 assert.throws(()=>R.request(base,{v:1,action:'submit',job:{...q,when:Date.now()+60000}}),/expired/)
 assert.equal(db.prepare('SELECT count(*) n FROM runs').get().n,0)
})
test('recovery after lost reply is idempotent and bound to the original ticket',t=>{
 const {q,base,db}=setup(t)
 const submit={action:'submit',job:{...q,when:Date.now()+60000},v:1}
 const lookup={action:'reconcile',id:q.id,ticket:q.ticket,v:1}
 const r=R.request(base,submit)
 assert.deepEqual(R.request(base,lookup),r)
 assert.throws(()=>R.request(base,{...lookup,ticket:randomUUID()}),/identity/)
 assert.throws(()=>R.request(base,{...lookup,id:randomUUID()}),/identity/)
 assert.deepEqual(R.request(base,submit),r)
 assert.equal(db.prepare('SELECT count(*) n FROM runs').get().n,1)
})
test('interrupted worker is blocked and stale approval cannot advance it',t=>{
 const {q,base,add,db}=setup(t)
 const r=add(q)
 r.updated=Date.now()-30000
 db.prepare('UPDATE runs SET data=? WHERE id=?').run(JSON.stringify(r),q.id)
 const read=()=>R.request(base,{v:1,action:'read',id:q.id})
 assert.equal(read().state,'Blocked')
 assert.throws(()=>R.request(base,{v:1,action:'start',id:q.id,rev:r.rev}),/updated/)
 assert.equal(read().state,'Blocked')
})
test('review patches isolate file counts, hunk numbering and markup',()=>{
 const render=require('./ui/diff.js')
 const diff=['diff --git a/a b/a','--- a/a','+++ b/a','@@ -13 +13,2 @@','-old','+<script>','+++plus','@@ -90 +91 @@',' keep','diff --git a/b file b/b file','@@ -0,0 +1 @@','+new'].join('\n')
 const html=render(diff,[{name:'b file'},{name:'a'}])
 assert.equal((html.match(/<details/g)||[]).length,2)
 assert.match(html,/artifact:1.*artifact:0/)
 assert.match(html,/patchPlus">\+2.*patchMinus">−1/)
 assert.match(html,/90<\/span>.*91<\/span>/)
 assert.ok(!html.includes('<script>')&&html.includes('&#60;script&#62;'))
 assert.match(render(diff,[],true),/Partial preview/)
 assert.match(render(diff+'\n'.repeat(5000),[]),/plain text/)
})
test('workspace queue shares slots across processes and clears dead reservations',async t=>{
 const {base,db}=setup(t)
 const {spawn}=require('node:child_process')
 const code=[
 "setTimeout(()=>process.exit(2),10000).unref()",
 "const R=require(process.argv[1]),base=process.argv[2]",
 "R.withCapacity(base,{workspace:'shared',events:[],agentLimit:2},2,()=>{},new AbortController().signal,async slots=>{",
 " process.send(slots); await new Promise(resolve=>process.once('message',resolve))",
 "}).then(()=>process.disconnect())"
 ].join('\n')
 const child=spawn(process.execPath,['-e',code,require.resolve('./runner.cjs'),base],{stdio:['ignore','ignore','ignore','ipc'],windowsHide:true})
 const exited=require('node:events').once(child,'exit')
 t.after(()=>{if(child.exitCode===null)child.kill()})
 assert.equal((await require('node:events').once(child,'message',{signal:AbortSignal.timeout(8000)}))[0],2)
 const slot=(space,fn,signal=AbortSignal.timeout(6000))=>R.withCapacity(base,{workspace:space,events:[]},2,()=>{},signal,fn)
 const controller=new AbortController()
 const cancelled=slot('shared',()=>assert.fail('Cancelled queue entry ran'),controller.signal)
 controller.abort()
 await assert.rejects(cancelled,/abort/i)
 assert.equal(await slot('independent',async n=>n),2)
 const order=[]
 const a=slot('shared',async n=>{order.push('first');return n})
 const b=slot('shared',async n=>{order.push('second');return n})
 assert.deepEqual(order,[])
 child.send('finish')
 await exited
 assert.deepEqual(await Promise.all([a,b]),[2,2])
 assert.deepEqual(order,['first','second'])
 db.prepare('INSERT INTO capacity VALUES(?,?,?,?,?)').run('orphan','shared',child.pid,1,1)
 assert.equal(await slot('shared',async n=>n),2)
 assert.equal(db.prepare('SELECT count(*) n FROM capacity').get().n,0)
})
test('two running jobs use the stricter workspace ceiling and release on failure',async t=>{
 const {base,db}=setup(t)
 const slot=(agentLimit,fn)=>R.withCapacity(base,{agentLimit,events:[]},1,()=>{},new AbortController().signal,fn)
 let release
 const first=slot(1,()=>new Promise(resolve=>{release=resolve}))
 let entered=false
 const second=slot(4,()=>{entered=true;throw Error('synthetic provider failure')})
 assert.equal(entered,false)
 release();await first
 await assert.rejects(second,/synthetic provider/)
 assert.equal(db.prepare('SELECT count(*) n FROM capacity').get().n,0)
})
test('provider dispatch limits survive a reload and include fallback attempts',async t=>{
 const {q,base,add,load,persist}=setup(t)
 for(const invalid of [{agentLimit:0},{requestLimit:101},{requestLimit:1.2},{claudeLimit:-1}])assert.throws(()=>add({...q,...invalid}))
 const r=add({...q,requestLimit:1,mix:'Fallback on error'})
 let calls=0
 const prompt=x=>{calls++;throw Error('temporarily unavailable')}
 const execute=job=>R.execute(job,base,persist,new AbortController().signal,prompt)
 await assert.rejects(execute(r),R.BudgetError)
 assert.equal(load(r.id).requests,1)
 await assert.rejects(execute(load(r.id)),R.BudgetError)
 assert.equal(calls,1)
})
test('Claude reserves before dispatch, credits reported cost and keeps unreported usage reserved',async t=>{
 const {q,base,add,load,persist}=setup(t)
 const r=add({...q,provider:'Claude',claudeLimit:1,autonomy:'Auto until review'})
 const amounts=[]
 await assert.rejects(R.execute(r,base,persist,new AbortController().signal,x=>{
  amounts.push(x.maxBudgetUsd)
  assert.equal(load(r.id).reservedUsd,x.maxBudgetUsd)
  if(x.schema===E.schemas.plan)x.emit('cost',0.28)
  return fake(x)
 }),R.BudgetError)
 assert.deepEqual(amounts,[1,0.72])
 assert.equal(load(r.id).reservedUsd,0.72)
 assert.equal(load(r.id).cost,0.28)
 assert.equal(load(r.id).requests,2)
})
test('a stale save cannot acquire the revision of a competing pause',t=>{
 const {q,base,add,persist,load}=setup(t)
 const r=add(q)
 R.request(base,{v:1,action:'pause',id:r.id,rev:r.rev})
 assert.throws(()=>persist(r))
 assert.throws(()=>persist(r))
 assert.equal(load(r.id).state,'Paused')
})
test('dependent steps receive bounded handoffs with files and role',async t=>{
 const {q,base,add,persist}=setup(t)
 const r=add({...q,autonomy:'Auto until review'})
 await R.execute(r,base,persist,new AbortController().signal,x=>{
  if(x.schema===E.schemas.plan)return {...plan,steps:[...structuredClone(plan.steps),{title:'Review',role:'Reviewer',files:[],depends:[0]}]}
  if(x.schema===E.schemas.work&&x.prompt.includes('Orbit / work · Reviewer')){
   assert.equal(x.effort,'high')
   const data=JSON.parse(x.prompt.split('Prior results: ')[1].split('\n')[0])
   assert.equal(data.completed[0].role,'Developer')
   assert.deepEqual(data.completed[0].files,['main.js'])
   return {summary:'Checked result',concerns:[],edits:[]}
  }
  return fake(x)
 })
 assert.equal(r.results[1].summary,'Checked result')
 assert.equal(Object.hasOwn(plan.steps[0],'provider'),false)
 assert.equal(r.requests,4)
})
test('implementation waits for a budget that covers independent review',async t=>{
 const {q,base,add,persist}=setup(t)
 const r=add({...q,autonomy:'Auto until review',requestLimit:2})
 await assert.rejects(R.execute(r,base,persist,new AbortController().signal,fake),/finish and review/)
 assert.equal(r.requests,1)
 assert.deepEqual(fs.readdirSync(r.output),[])
})
test('adaptive effort scales for complex development without overriding Fast',()=>{
 assert.equal(R.effort('Adaptive','plan'),'high')
 assert.equal(R.effort('Adaptive','work','Developer','Simple'),'medium')
 assert.equal(R.effort('Adaptive','work','Developer','Complex'),'high')
 assert.equal(R.effort('Fast','work','Architect','Complex'),'medium')
 assert.equal(R.effort('Max','review'),'xhigh')
})
test('failed sibling stops its group before releasing slots',async t=>{
 const {q,base,add,persist,db}=setup(t)
 const r=add({...q,autonomy:'Auto until review'})
 let aborted=false
 await assert.rejects(R.execute(r,base,persist,new AbortController().signal,async x=>{
  if(x.schema===E.schemas.plan)return {...plan,steps:['a.md','b.md'].map(file=>({...plan.steps[0],files:[file]}))}
  if(JSON.parse(x.prompt.split('Current assignment: ')[1].split('\n')[0]).files[0]==='a.md')throw Error('First writer failed')
  await require('node:timers/promises').setTimeout(1500,undefined,{signal:x.signal}).catch(()=>{aborted=x.signal.aborted})
  return fake(x)
 }),/First writer failed/)
 assert.ok(aborted)
 assert.equal(db.prepare('SELECT count(*) n FROM capacity').get().n,0)
 assert.equal(r.files.length,0)
})
test('queue migration preserves old run records and refuses future schemas',t=>{
 const {base,db,add,q}=setup(t)
 const old=add(q)
 db.exec('DROP TABLE capacity; PRAGMA user_version=1')
 const upgraded=R.database(base)
 assert.deepEqual(upgraded.load(q.id),old)
 assert.equal(upgraded.db.prepare('SELECT count(*) n FROM capacity').get().n,0)
 upgraded.db.close()
 db.exec('PRAGMA user_version=99')
 assert.throws(()=>R.database(base),/Update the runner/)
 assert.equal(db.prepare('PRAGMA user_version').get().user_version,99)
})
function specialistFixture(t){
 const data=setup(t)
 const {dir,base,add,q,persist}=data
 const git=(...args)=>E.git(dir,...args)
 git('init','-q');git('add','main.js')
 git('-c','user.name=Fixture','-c','user.email=test@example.invalid','commit','-m','Base')
 const r=add({...q,autonomy:'Auto until review'})
 const calls=[]
 const execute=(job,interfere=()=>{})=>R.execute(job,base,persist,new AbortController().signal,async x=>{
  if(x.schema===E.schemas.plan)return {...plan,steps:[
   {...plan.steps[0]},
   ...['one.md','two.md'].map(name=>({title:name,role:'Developer',depends:[0],files:[name]})),
   {title:'Inspect',role:'Reviewer',depends:[1,2],files:[]}
  ]}
  if(x.schema===E.schemas.review)return fake(x)
  const step=JSON.parse(x.prompt.split('Current assignment: ')[1].split('\n')[0])
  calls.push(step.title)
  if(step.title==='Edit foo')return {summary:'updated',concerns:[],edits:[{file:'main.js',before:'foo=1',after:'foo=2'}]}
  if(step.title==='Inspect'){
   assert.match(x.prompt,/new one.md/)
   assert.match(x.prompt,/new two.md/)
   return {summary:'checked',concerns:[],edits:[]}
  }
  const folders=fs.readdirSync(path.join(base,'specialists'))
  assert.equal(folders.length,2)
  for(const name of folders)assert.match(E.read(path.join(base,'specialists',name),'main.js'),/foo=2/)
  assert.match(x.prompt,/foo=2/)
  if(step.title==='one.md')interfere(job)
  return {summary:step.title,concerns:[],edits:[{file:step.title,before:'',after:'new '+step.title+'\n'}]}
 })
 return {...data,git,r,execute,calls}
}
test('parallel Git specialists combine independent branches and prior edits into one review',async t=>{
 const {r,execute,git,base,dir}=specialistFixture(t)
 await execute(r)
 assert.equal(r.state,'Ready for review',r.events.at(-1).text)
 assert.equal(r.artifacts.length,3)
 assert.match(r.diff,/new one.md/)
 assert.match(r.diff,/new two.md/)
 assert.match(r.diff,/foo=2/)
 const writers=r.results.filter(x=>x.branch)
 assert.equal(new Set(writers.map(w=>w.commit)).size,2)
 for(const w of writers){
  assert.equal(git('rev-parse',w.branch),w.commit)
  assert.equal(git('diff','--name-only',w.commit+'^',w.commit),w.files[0])
 }
 assert.deepEqual(fs.readdirSync(path.join(base,'specialists')),[])
 assert.equal(git('status','--porcelain'),'')
 assert.equal(git('rev-parse','HEAD'),r.base)
 assert.match(E.read(dir,'main.js'),/foo=1/)
 assert.equal(R.request(base,{v:1,action:'accept',id:r.id,rev:r.rev}).state,'Approved')
})
test('integration conflict keeps both proposals across reload and never replays their requests',async t=>{
 const {r,execute,load,calls,base}=specialistFixture(t)
 await execute(r,job=>fs.writeFileSync(path.join(job.output,'main.js'),'manual change\n'))
 const blocked=load(r.id)
 assert.equal(blocked.state,'Blocked')
 assert.ok(blocked.conflict)
 assert.equal(blocked.pending.writers.length,2)
 assert.equal(E.read(r.output,'main.js'),'manual change\n')
 assert.ok(!fs.existsSync(path.join(r.output,'one.md')))
 assert.throws(()=>R.request(base,{v:1,id:r.id,rev:blocked.rev,action:'retry'}),/integration/)
 fs.writeFileSync(path.join(r.output,'main.js'),'const foo=2\n')
 blocked.state='Queued'
 await execute(blocked)
 assert.equal(blocked.state,'Ready for review',blocked.events.at(-1).text)
 assert.deepEqual(calls,['Edit foo','one.md','two.md','Inspect'])
 assert.equal(blocked.requests,6)
})
test('file and directory aliases cannot be dispatched together',()=>{
 const steps=['Src','src/item.md','other.md'].map(name=>({files:[name],depends:[]}))
 assert.deepEqual(E.batches(steps,[],2),[0,2])
})
test('changed branch blocks both integration and recovery without consuming a request',async t=>{
 const {r,execute,load,git,base}=specialistFixture(t)
 await execute(r,job=>fs.writeFileSync(path.join(job.output,'main.js'),'manual change\n'))
 const stopped=load(r.id)
 const writer=stopped.pending.writers[0]
 git('update-ref','refs/heads/'+writer.branch,r.base,writer.commit)
 assert.throws(()=>E.freshOutput(stopped,base),/specialist branch changed/)
 assert.equal(fs.readdirSync(path.join(base,'outputs')).length,1)
 stopped.state='Queued'
 await execute(stopped)
 assert.equal(stopped.state,'Blocked')
 assert.ok(stopped.branchChanged)
 assert.equal(stopped.requests,r.requests)
 assert.equal(E.read(r.output,'main.js'),'manual change\n')
})
test('fresh recovery includes prior completed edits and recognizes an already applied snapshot',async t=>{
 const {r,execute,load,base}=specialistFixture(t)
 await execute(r,job=>fs.writeFileSync(path.join(job.output,'main.js'),'manual change\n'))
 const stopped=load(r.id)
 E.freshOutput(stopped,base)
 assert.match(E.read(stopped.output,'main.js'),/foo=2/)
 const afterCrash=structuredClone(stopped)
 E.combine(stopped,stopped.pending)
 E.combine(afterCrash,afterCrash.pending)
 assert.deepEqual(afterCrash.completed,[0,1,2])
 assert.equal(afterCrash.integrationTree,stopped.integrationTree)
 assert.equal(E.read(r.output,'main.js'),'manual change\n')
 assert.deepEqual(afterCrash.preserved,[r.output])
})
// Evaluate the exact SSH bootstrap with a temporary home and a fake launchctl.
// Only the version check starts a real local Node process.
function macBootstrap(t){
 const home=fs.mkdtempSync(path.join(os.tmpdir(),'orbit-mac-'))
 t.after(()=>fs.rmSync(home,{recursive:true,force:true,maxRetries:4}))
 const dir=path.join(home,'Library/Application Support/OrbitRunner')
 const marker=path.join(dir,'enabled'),plist=path.join(home,'Library/LaunchAgents/app.orbit.agents.plist')
 const data={version:R.version,bytes:{},hashes:{}}
 for(const name of ['schedule.cjs','handoffs.cjs','workflows.cjs','git-ops.cjs','engine.cjs','provider.cjs','runner.cjs']){
  const bytes=fs.readFileSync(path.join(__dirname,name))
  data.bytes[name]=bytes.toString('base64');data.hashes[name]=E.hash(bytes)
 }
 const state={loaded:false,starts:0}
 const cp={
  spawnSync(exe,args){assert.equal(exe,'/bin/launchctl');assert.equal(args[0],'print');return {status:state.loaded?0:1}},
  execFileSync(exe,args,options){
   if(exe===process.execPath)return require('node:child_process').execFileSync(exe,args,options)
   assert.equal(exe,'/bin/launchctl')
   if(args[0]==='bootout'){state.loaded=false;return}
   assert.equal(args[0],'bootstrap')
   state.starts++
   if(state.fail){state.fail=false;throw Error('synthetic launch failure')}
   state.loaded=true
  }
 }
 async function run(action,patch={}){
  const stdin=require('node:stream').Readable.from([JSON.stringify({...data,action,...patch})])
  let reply=''
  await require('node:vm').runInNewContext('('+H.bootstrap.toString()+')()',{
   require:n=>({os:{homedir:()=>home},child_process:cp,fs,path,crypto:require('node:crypto'),'node:sqlite':require('node:sqlite')})[n],
   Buffer,process:{stdin,stdout:{write:x=>reply+=x},versions:process.versions,execPath:process.execPath,platform:'darwin',getuid:()=>501,umask:()=>{},env:{PATH:'/bin:/usr/bin'}}
  })
  assert.equal(JSON.parse(reply).value,true)
 }
 return {dir,marker,plist,state,run,data}
}
test('Mac update rejects missing or corrupt files and restores a working launch service on failure',async t=>{
 const {run,marker,state,plist,data,dir}=macBootstrap(t)
 await run('install')
 const before=fs.readFileSync(marker,'utf8'),previous=fs.readFileSync(plist,'utf8')
 assert.ok(previous.includes(before))
 await assert.rejects(run('install',{hashes:{...data.hashes,'runner.cjs':'invalid'}}),/integrity/)
 await assert.rejects(run('install',{version:'old'}),/version mismatch/)
 assert.equal(state.starts,1)
 state.fail=true
 await assert.rejects(run('install'),/synthetic launch/)
 assert.ok(state.loaded)
 assert.equal(fs.readFileSync(marker,'utf8'),before)
 assert.equal(fs.readFileSync(plist,'utf8'),previous)
 assert.deepEqual(fs.readdirSync(dir).filter(x=>x.startsWith('release-')),[before])
})
test('Mac service upgrade, disable and removal keep history and unrelated files intact',async t=>{
 const {run,marker,state,plist,dir}=macBootstrap(t)
 await run('install')
 const first=fs.readFileSync(marker,'utf8')
 fs.writeFileSync(path.join(dir,'runs.sqlite'),'preserve')
 await run('install')
 const second=fs.readFileSync(marker,'utf8')
 assert.notEqual(first,second)
 assert.ok(fs.existsSync(path.join(dir,first,'runner.cjs')))
 fs.writeFileSync(path.join(dir,second,'custom.txt'),'custom')
 await run('disable')
 assert.equal(state.loaded,false)
 assert.ok(!fs.existsSync(marker)&&!fs.existsSync(plist))
 assert.ok(fs.existsSync(path.join(dir,second,'runner.cjs')))
 await run('uninstall')
 assert.deepEqual(fs.readdirSync(dir).sort(),[second,'runs.sqlite','setup.sqlite'])
 assert.deepEqual(fs.readdirSync(path.join(dir,second)),['custom.txt'])
})
test('Mac bootstrap refuses to replace an unrelated launch agent',async t=>{
 const {run,plist,state}=macBootstrap(t)
 fs.mkdirSync(path.dirname(plist),{recursive:true})
 fs.writeFileSync(plist,'unmanaged')
 for(const action of ['install','disable','uninstall'])await assert.rejects(run(action),/Another service/)
 assert.equal(fs.readFileSync(plist,'utf8'),'unmanaged')
 assert.equal(state.starts,0)
})

test('unchanged failed files stop corrections early and preserve evidence',async t=>{
 const {q,add,base,persist}=setup(t)
 const r=add({...q,autonomy:'Auto until review',corrections:3,kind:'Data'})
 const calls=[]
 await R.execute(r,base,persist,new AbortController().signal,x=>{
  if(x.schema===E.schemas.plan)return {...plan,steps:[{...plan.steps[0],files:['report.csv']}]}
  if(x.schema===E.schemas.review){calls.push('review');return fake(x)}
  calls.push('work')
  return {summary:'Table',concerns:[],edits:r.attempt?[]:[{file:'report.csv',before:'',after:'a,b\n1'}]}
 })
 assert.deepEqual(calls,['work','review','work'])
 assert.equal(r.state,'Blocked')
 assert.equal(r.checks[0].state,'failed')
 assert.match(r.events.at(-1).text,/earlier failed attempt/)
 assert.equal(E.read(r.output,'report.csv'),'a,b\n1')
})
test('specific failed criteria are corrected once and independently reassessed',async t=>{
 const {q,add,base,persist}=setup(t)
 const r=add({...q,autonomy:'Auto until review'})
 await R.execute(r,base,persist,new AbortController().signal,x=>{
  if(x.schema===E.schemas.review){
   assert(!x.prompt.includes('Wrong literal supplied'))
   if(!r.attempt)return {pass:true,evidence:[],findings:[],assessments:[{index:0,status:'failed',basis:'Wrong literal supplied'}]}
  }
  if(r.attempt&&x.schema===E.schemas.work){
   assert.match(x.prompt,/Wrong literal supplied/)
   return {summary:'Fixed',concerns:[],edits:[{file:'main.js',before:'foo=2',after:'foo=3'}]}
  }
  return fake(x)
 })
 assert.equal(r.state,'Ready for review')
 assert.equal(r.attempt,1)
 assert.equal(E.read(r.output,'main.js'),'const foo=3\n')
})

test('release version agrees with the runner and leaves dependency versions intact',()=>{
 const lock=require('./package-lock.json')
 assert.equal(lock.version,require('./package.json').version)
 assert.equal(lock.packages[''].version,R.version)
 for(const [key,item] of Object.entries(lock.packages)){
  if(item.resolved?.startsWith('https://registry.npmjs.org/'))assert.ok(item.resolved.endsWith('-'+item.version+'.tgz'),key)
 }
})
