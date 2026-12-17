'use strict'
const {test}=require('node:test'),assert=require('node:assert/strict')
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),{randomUUID}=require('node:crypto')
const S=require('./schedule.cjs'),R=require('./runner.cjs'),H=require('./hub'),E=require('./engine.cjs')
function fixture(t){
 const base=fs.mkdtempSync(path.join(os.tmpdir(),'orbit-cont-'))
 const dir=path.join(base,'sample');fs.mkdirSync(dir)
 const state=R.database(base),calls=[]
 t.after(()=>{state.db.close();fs.rmSync(base,{recursive:true,force:true,maxRetries:4})})
 const q={title:'Draft notes',dir,id:randomUUID(),ticket:randomUUID(),kind:'Writing',level:'Adaptive',provider:'Codex',auth:'chatgpt',model:'',role:'Auto',autonomy:'Review plan',minutes:15,parallel:2,corrections:1,attach:[],notes:'',memory:'',reference:'',repeat:'Once',zone:'UTC'}
 const rpc=(action,extra={})=>R.request(base,{v:1,action,id:q.id,...extra},id=>calls.push(id))
 const tick=now=>S.tick(state,id=>calls.push(id),(r,text)=>r.events.push({text}),now)
 return {base,dir,q,rpc,calls,tick,...state}
}
test('DST gap moves just one run and fold dispatches only the earlier occurrence',()=>{
 const spring={when:Date.parse('2027-03-13T07:30Z'),zone:'America/New_York',repeat:'Daily'}
 const gap=R.nextDue(spring,spring.when)
 assert.equal(gap.when,Date.parse('2027-03-14T07:30Z'))
 assert.equal(R.nextDue({...spring,...gap},gap.when).when,Date.parse('2027-03-15T06:30Z'))
 const fall={...spring,when:Date.parse('2027-11-06T05:30Z')}
 const fold=R.nextDue(fall,fall.when)
 assert.equal(fold.when,Date.parse('2027-11-07T05:30Z'))
 assert.equal(R.nextDue({...fall,...fold},fold.when).when,Date.parse('2027-11-08T06:30Z'))
})
test('missed starts survive reconnect, skip elapsed intervals and reject stale decisions',t=>{
 const {q,rpc,calls,tick,add,persist,load}=fixture(t)
 const r=add({...q,when:Date.now()+60000,repeat:'Daily',missedPolicy:'Ask first'})
 r.when-=4*86400000;persist(r)
 tick(Date.now());tick(Date.now())
 const missed=rpc('read')
 assert.equal(missed.state,'Missed start');assert.deepEqual(calls,[])
 const next=rpc('skip',{rev:missed.rev})
 assert.equal(next.state,'Scheduled');assert(next.when>Date.now());assert.equal(next.skipped,3)
 assert.throws(()=>rpc('catchUp',{rev:missed.rev}),/updated/)
 tick(next.when+180000)
 const current=load(q.id)
 rpc('catchUp',{rev:current.rev})
 tick(next.when+250000)
 assert.throws(()=>rpc('catchUp',{rev:current.rev}))
 assert.deepEqual(calls,[q.id])
})
test('legacy schedules catch up once, including if a receipt is lost',t=>{
 const {q,rpc,calls,tick,add,persist}=fixture(t)
 const r=add({...q,when:Date.now()+60000})
 r.when-=3600000;persist(r)
 tick(Date.now());tick(Date.now())
 const receipt=rpc('submit',{job:{...q,when:r.when}})
 assert.equal(receipt.missed.due,r.when)
 assert.deepEqual(calls,[r.id])
})
test('a dependency cannot start through early retry or a cancelled parent',t=>{
 const {q,rpc,add,persist,calls}=fixture(t)
 const parent=add({...q,id:randomUUID(),ticket:randomUUID()})
 parent.state='Cancelled';persist(parent)
 const r=add({...q,after:parent.id})
 rpc('tick');assert.equal(rpc('read').state,'Scheduled')
 const cancelled=rpc('cancel',{rev:r.rev})
 assert.throws(()=>rpc('retry',{rev:cancelled.rev}),/conditions/)
 assert.deepEqual(calls,[])
})
test('invalid scheduling and immediate duplicate provider launches are refused',t=>{
 const {q,add,rpc,calls}=fixture(t)
 assert.throws(()=>add({...q,missedPolicy:'always'}))
 assert.throws(()=>add({...q,when:NaN}))
 rpc('submit',{job:q});rpc('submit',{job:q})
 assert.deepEqual(calls,[q.id])
})
const A=require('./handoffs.cjs')
test('replanning archives prior results atomically and omits reviewer bias',t=>{
 const {q,add,persist,rpc,db,load}=fixture(t)
 const r=add(q)
 r.state='Ready for review';r.plan={summary:'Starter notes',assumptions:['Local text'],criteria:['One file']}
 r.results=[{summary:'Wrote notes',provider:'Codex',files:['notes.md']}]
 r.review={pass:true,assessments:[],findings:['Old opinion']}
 r.routes=[{provider:'Codex'},{provider:'Claude'}]
 r.checks=[{name:'Proofread',state:'unverified'}]
 persist(r)
 const msg={text:'Reword heading',rev:r.rev}
 const next=rpc('message',msg)
 assert.throws(()=>rpc('message',msg))
 assert.equal(next.historyCount,1)
 const stored=rpc('history',{step:1})
 assert.deepEqual(stored.providers,['Codex','Claude'])
 assert.equal(stored.results.completed[0].summary,'Wrote notes')
 assert.match(R.brief(load(r.id),'plan',{}),/Old opinion/)
 assert.doesNotMatch(R.brief(load(r.id),'review',{}),/Old opinion/)
 assert.throws(()=>rpc('history',{step:2}))
 const stopped=rpc('cancel',{rev:next.rev})
 rpc('forget',{rev:stopped.rev})
 assert.equal(db.prepare('SELECT count(*) n FROM attempts').get().n,0)
})
test('required inputs are retained or refused, optional context rotates and review sees all results',t=>{
 const {q}=fixture(t)
 const f=n=>path.join(q.dir,n)
 for(let n=0;n<45;n++)fs.writeFileSync(f('piece'+n+'.txt'),'item '+n)
 fs.writeFileSync(f('required.txt'),'x'.repeat(43000))
 const job={...q,files:[],project:q.dir,contextLimit:48000,attach:['required.txt']}
 const start=A.selection(job,q.dir,'plan')
 assert.equal(start.files['required.txt'].length,43000)
 assert.notDeepEqual(Object.keys(start.files).sort(),Object.keys(A.selection({...job,requests:1},q.dir,'plan').files).sort())
 fs.writeFileSync(f('report.txt'),'y'.repeat(20000))
 assert.throws(()=>A.selection({...job,files:['report.txt']},q.dir,'review'),/exceeds/)
 assert.throws(()=>A.selection({...job,attach:['not-here.md']},q.dir,'plan'),/ENOENT/)
 assert.throws(()=>R.validate({...q,contextLimit:1000000}))
})
test('summary and dependency inputs cannot leak detected credentials',()=>{
 const summary=A.handoff({results:[{summary:'token=mocked',step:1,concerns:[],files:[]}]})
 assert.doesNotMatch(JSON.stringify(summary),/mocked/)
})
test('profile, memory and skill settings are scoped to the selected directory and pinned computer',()=>{
 const p={id:'macproject',dir:'/project',device:'mac'}
 const s={hosts:{mac:'sample'},keys:{mac:'original'}}
 const profile={id:'editor',role:'Designer',kind:'Writing',provider:'Codex',level:'Adaptive',name:'Editor',guide:'Be concise',verify:'Check spelling'}
 const w={id:'default',projects:[p.id],tasks:[],name:'First',custom:'Use active prose',memory:'Short sentences',presets:[profile],guidance:[{...p,text:'First project',off:false,pin:JSON.stringify(['sample','original'])}]}
 const c={spaces:[w],active:w.id,memory:'Do not send',memoryOff:true}
 H.validateSpaces(c)
 const use=(q={})=>H.guidance(c,w,p,s,'pc',q)
 assert.match(use(),/First project/)
 assert.doesNotMatch(use(),/Do not send|Use active prose|Be concise/)
 assert.match(use({preset:'editor',skill:true}),/Use active prose[\s\S]*Check spelling/)
 w.memoryOff=true;p.dir='/different'
 assert.equal(use(),'')
 p.dir='/project';s.keys.mac='new-server'
 assert.equal(use(),'')
 assert.throws(()=>use({preset:'not-found'}))
 w.presets[0].guide='api_key=example'
 assert.throws(()=>H.validateSpaces(c))
 w.presets[0].guide='Example';w.presets.push(profile)
 assert.throws(()=>H.validateSpaces(c))
})
test('revision history cannot be committed against a stale run revision',t=>{
 const {q,add,db,load,persist}=fixture(t)
 const r=add(q),old=load(q.id)
 persist(r)
 assert.throws(()=>A.archive(db,old,A.snapshot(old),persist),/changed/)
 assert.equal(db.prepare('SELECT count(*) n FROM attempts').get().n,0)
})

test('migration maps existing tasks and layout without mutating canonical reminders on repeat',t=>{
 const {base}=fixture(t)
 const state=require('./security').initialWorkspace('pc')
 const reminder={id:'original',title:'Notes',date:'',time:'',group:'',done:false}
 const raw=JSON.stringify({...require('./ui/todo-model').fresh(),items:[reminder]})
 const file=path.join(base,'reminders.json')
 fs.writeFileSync(file,raw)
 for(let i=0;i<2;i++){
  const db=H.storage(base,state)
  const w=JSON.parse(db.prepare('SELECT json FROM config').get().json).spaces[0]
  assert.deepEqual(w.tasks,[reminder.id]);assert.equal(w.layout.active,state.active)
  assert.deepEqual(w.layout.slots,state.slots)
  db.close()
 }
 assert.equal(fs.readFileSync(file,'utf8'),raw)
})
test('a lost approval receipt is reconciled without replaying or overwriting a later decision',t=>{
 const {base}=fixture(t)
 const db=H.storage(base,require('./security').initialWorkspace('pc'))
 const id=randomUUID(),task='example'
 db.prepare('INSERT INTO links VALUES(?,?,?,?,?,?,?,?)').run(id,task,'default','pc','local',randomUUID(),'Syncing approval',Date.now())
 const link=()=>db.prepare('SELECT * FROM links WHERE id=?').get(id)
 const first=link()
 const r={id,state:'Approved'}
 H.recordStatus(db,first,r)
 assert.equal(r.syncTask,task)
 assert.equal(link().status,'Syncing checklist')
 H.recordStatus(db,first,{id,state:'Working'})
 assert.equal(link().status,'Syncing checklist')
 db.prepare("UPDATE links SET status='Approved'").run()
 const reopen={id,state:'Approved'}
 H.recordStatus(db,link(),reopen)
 assert.equal(reopen.syncTask,undefined)
 db.close()
})
test('a forgotten recurring child is not recreated by viewing approved history',t=>{
 const {base}=fixture(t)
 const db=H.storage(base,require('./security').initialWorkspace('pc'))
 const id=randomUUID(),next=randomUUID()
 db.prepare('INSERT INTO links VALUES(?,?,?,?,?,?,?,?)').run(id,'task','default','pc','local',id,'Syncing approval',Date.now())
 const link=()=>db.prepare('SELECT * FROM links WHERE id=?').get(id)
 H.recordStatus(db,link(),{id,state:'Approved',next})
 assert.equal(db.prepare('DELETE FROM links WHERE id=?').run(next).changes,1)
 H.recordStatus(db,link(),{id,state:'Approved',next})
 assert.equal(db.prepare('SELECT COUNT(*) n FROM links').get().n,1)
 db.close()
})
test('opt-in trimming honors the approval date and keeps live jobs, output and Git evidence intact',t=>{
 const f=fixture(t),now=Date.now()
 const make=(state,days,age)=>{
  const r=f.add({...f.q,id:randomUUID(),ticket:randomUUID(),trimDays:days})
  Object.assign(r,{accepted:now-age*86400000,state,memory:'Note',instructions:[{text:'Brief'}],digest:'same',output:'Keep',pr:'Keep PR',historyCount:1})
  f.persist(r)
  f.db.prepare('INSERT INTO attempts VALUES(?,?,?)').run(r.id,1,'{}')
  return r.id
 }
 const due=make('Approved',30,30)
 const keep=[make('Approved',0,600),make('Approved',90,89),make('Working',30,35)]
 S.trimHistory(f,now);S.trimHistory(f,now)
 const r=f.load(due)
 assert.deepEqual(r.instructions,[]);assert.equal(r.trimmed,now)
 assert.equal(r.output,'Keep');assert.equal(r.pr,'Keep PR');assert.equal(r.digest,'same')
 assert.equal(f.db.prepare('SELECT count(*) n FROM attempts').get().n,3)
 for(const id of keep)assert.equal(f.load(id).memory,'Note')
 assert.throws(()=>R.validate({...f.q,trimDays:1}))
})
const Host=require('./windows-host.cjs'),{spawnSync}=require('node:child_process')
test('Windows host disabled by default, opt-in bound to profile, rejects changed or mismatched bundles',t=>{
 const {base,dir,q}=fixture(t)
 const home=path.join(base,'app data')
 const invoke=()=>spawnSync(process.execPath,['-e',Host.command(H.files).source],{env:{...process.env,LOCALAPPDATA:home},encoding:'utf8',input:JSON.stringify({v:1,action:'tick'}),windowsHide:true})
 assert.equal(Host.status(dir,home),'off')
 assert.match(invoke().stderr,/Enable Windows hosting/)
 assert.equal(Host.configure(dir,home,H.files,true),'on')
 assert.equal(Host.status(base,home),'other')
 assert.throws(()=>Host.configure(base,home,H.files,false))
 assert.equal(JSON.parse(invoke().stdout).value,true)
 const runner=Host.base(dir),release=fs.readdirSync(runner).find(n=>n.startsWith('release-'))
 const entry=path.join(runner,release,'runner.cjs')
 fs.appendFileSync(entry,'\n// changed')
 assert.match(invoke().stderr,/integrity mismatch/)
 assert.throws(()=>Host.configure(dir,home,H.files,true),/installation changed/)
 assert.equal(Host.configure(dir,home,H.files,false),'off')
 assert.ok(fs.existsSync(path.join(runner,'runs.sqlite')))
 assert.match(invoke().stderr,/Enable Windows hosting/)
})
test('Windows remote transport retains noninteractive pinned SSH and excludes task text from the command',t=>{
 const {base}=fixture(t)
 const state=require('./security').initialWorkspace('mac')
 state.hosts.pc='test@pc.local'
 state.keys.pc='ssh-ed25519 '+Buffer.concat([Buffer.from('0000000b7373682d6564323535313900000020','hex'),Buffer.alloc(32,3)]).toString('base64')
 const {args}=H.ssh(state,base,'pc','mac')
 for(const flag of ['-T','BatchMode=yes','StrictHostKeyChecking=yes','ClearAllForwardings=yes'])assert(args.includes(flag))
 assert.equal(args.at(-1),state.hosts.pc)
 assert(!args.includes('-tt'))
 assert.throws(()=>Host.command(H.files,'submit'))
 assert.notEqual(H.endpoint(state,'pc','mac'),'local')
})
test('Windows host dispatch under PowerShell uses structured stdin, shared records and cancellation',{skip:process.platform!=='win32'},t=>{
 const {base,dir,q}=fixture(t)
 const home=path.join(base,'host data'),env={...process.env,LOCALAPPDATA:home}
 Host.configure(dir,home,H.files,true)
 const shell=path.join(process.env.SystemRoot,'System32','WindowsPowerShell','v1.0','powershell.exe')
 const call=request=>{
  const result=spawnSync(shell,['-NoLogo','-NoProfile','-NonInteractive','-Command',Host.command(H.files).shell],{env,input:JSON.stringify({v:1,...request}),encoding:'utf8',windowsHide:true,timeout:15000})
  assert.equal(result.status,0,result.stderr.slice(0,220))
  return JSON.parse(result.stdout).value
 }
 const job={...q,when:Date.now()+3600000,title:'Example · $input & "quoted"'}
 const created=call({action:'submit',job})
 assert.equal(created.state,'Scheduled')
 const restored=call({action:'read',id:job.id})
 assert.equal(restored.title,job.title)
 assert.equal(call({action:'cancel',rev:restored.rev,id:job.id}).state,'Cancelled')
 Host.configure(dir,home,H.files,false)
})
test('disabled skills stay out of briefs and explicit selection cannot add privileges',()=>{
 const skill={id:'editor',name:'Editorial',version:'1.1',instructions:'Prefer short headings.',verification:'Check heading length.',tools:['word count'],enabled:false}
 const w={id:'default',name:'Test',tasks:[],projects:[],memory:'',skills:[skill]}
 const c={active:w.id,spaces:[w]}
 H.validateSpaces(c)
 const select=skillId=>H.guidance(c,w,{},{},'pc',{skillId})
 assert.equal(select(), '')
 assert.throws(()=>select(skill.id),/enabled/)
 skill.enabled=true
 assert.equal(select(),'')
 assert.match(select(skill.id),/No additional permissions or tools/)
 skill.instructions='api_key=example'
 assert.throws(()=>H.validateSpaces(c))
})
test('structured responses reject unknown properties, invalid nested types and unbounded reviewer output',()=>{
 const work={summary:'Updated',concerns:[],edits:[{before:'',after:'Hello',file:'notes.md'}]}
 assert.equal(E.structured('work',work),work)
 for(const bad of [{...work,command:'unexpected'},{...work,edits:[{...work.edits[0],before:3}]},{...work,concerns:[{}]}]){
  assert.throws(()=>E.structured('work',bad),/Invalid structured/)
 }
 assert.throws(()=>E.structured('review',{pass:true,assessments:[],evidence:['a'.repeat(3001)],findings:[]}))
 assert.throws(()=>E.structured('plan',{summary:'x',complexity:'Simple',assumptions:[],criteria:['x'],steps:[{title:'x',role:'Auto',files:[],depends:[1,1]}],question:''}))
})
test('invalid provider results never become an approved task plan',async t=>{
 const {q,add,base,persist,load}=fixture(t)
 const r=add(q)
 await assert.rejects(R.execute(r,base,persist,new AbortController().signal,async()=>({summary:'No criteria',steps:[],criteria:[],question:'Which?',extra:true})),/Invalid structured/)
 assert(!load(q.id).plan)
 assert.equal(load(q.id).requests,1)
})
