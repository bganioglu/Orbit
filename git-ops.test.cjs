'use strict'
const {test}=require('node:test'),assert=require('node:assert/strict')
const fs=require('node:fs'),os=require('node:os'),path=require('node:path')
const {randomUUID}=require('node:crypto')
const E=require('./engine.cjs'),G=require('./git-ops.cjs')
function setup(t){
 const base=fs.mkdtempSync(path.join(os.tmpdir(),'orbit-git-'))
 t.after(()=>fs.rmSync(base,{force:true,recursive:true,maxRetries:4}))
 const project=path.join(base,'project')
 fs.mkdirSync(project)
 const git=(...args)=>E.git(project,...args)
 git('init','-q')
 git('config','user.name','Fixture')
 git('config','user.email','test@example.invalid')
 git('config','commit.gpgSign','false')
 fs.writeFileSync(path.join(project,'notes.md'),'Start\n')
 fs.writeFileSync(path.join(project,'.gitignore'),'ignored.txt\n')
 git('add','--','notes.md','.gitignore');git('commit','-m','Base')
 const r={id:randomUUID(),title:'Review the example',dir:project,kind:'Software',files:[],remote:'https://github.com/example/fixture.git'}
 git('remote','add','origin',r.remote)
 E.prepare(r,base)
 const current=r.output
 r.output=path.join(path.dirname(current),r.id+'-0000000000000000')
 git('worktree','add','--detach',r.output,r.base)
 r.preserved=[current]
 fs.writeFileSync(path.join(r.output,'notes.md'),'Updated\n');r.files=['notes.md']
 Object.assign(r,E.evidence(r))
 r.state='Approved'
 const branch='orbit-work/'+r.id.slice(0,8)+'/aaaaaaaaaaaaaaaaaaaa-1'
 git('branch',branch,r.base)
 r.results=[{branch,commit:r.base}]
 return {base,r,git,branch,current}
}
test('cleanup is scoped to recorded recovery copies and cannot delete the result or original',t=>{
 const {base,r,git,branch,current}=setup(t)
 r.preserved.push(r.output,r.project)
 const items=G.inventory(r,base)
 assert.equal(items.length,2)
 assert.ok(items.every(x=>!x.reason))
 assert.throws(()=>G.cleanup(r,base,r.output),/Storage changed/)
 for(const item of items)G.cleanup(r,base,item.id)
 assert.ok(!fs.existsSync(current))
 assert.equal(git('branch','--list',branch),'')
 assert.equal(git('status','--porcelain'),'')
 assert.equal(E.evidence(r,false).digest,r.digest)
 assert.deepEqual(G.inventory(r,base),[])
})
test('cleanup rejects ignored, untracked, changed and locked recovery worktrees',t=>{
 const {base,r,current,git}=setup(t)
 const inspect=()=>G.inventory(r,base).find(x=>x.kind==='worktree')
 const id=inspect().id
 git('worktree','lock',current)
 assert.match(inspect().reason,/Locked/)
 git('worktree','unlock',current)
 for(const file of ['ignored.txt','new.md','notes.md']){
  fs.writeFileSync(path.join(current,file),'important')
  assert.match(inspect().reason,/edits/)
  assert.throws(()=>G.cleanup(r,base,id),/Storage changed/)
  assert.equal(fs.readFileSync(path.join(current,file),'utf8'),'important')
  if(file!=='notes.md')fs.unlinkSync(path.join(current,file))
 }
})
test('branch removal refuses checkout, pending recovery and changed revisions',t=>{
 const {base,r,current,git,branch}=setup(t)
 const inspect=()=>G.inventory(r,base).find(x=>x.kind==='branch')
 const first=inspect()
 r.state='Blocked';r.pending={writers:r.results}
 assert.match(inspect().reason,/recovery/)
 delete r.pending
 E.git(current,'switch',branch)
 assert.match(inspect().reason,/Checked out/)
 E.git(current,'switch','--detach')
 const next=git('commit-tree',r.integrationTree,'-p',r.base,'-m','Changed')
 git('update-ref','refs/heads/'+branch,next,r.base)
 assert.throws(()=>G.cleanup(r,base,first.id),/Storage changed/)
 assert.equal(git('rev-parse',branch),next)
 r.state='Working'
 assert.throws(()=>G.inventory(r,base),/Finish/)
})
function scenario(t){
 const {r,git}=setup(t)
 const calls=[],saves=[]
 let pushed=null
 const io={
  defaultBranch:()=>'main',ancestor:()=>r.base,list:()=>[],
  remoteHead:()=>pushed,
  push:()=>{calls.push('push');pushed=r.prHead},
  create:()=>{calls.push('create');return 'https://github.com/example/fixture/pull/1'},
  view:url=>({url,state:'OPEN',baseRefName:'main',headRefName:r.branch,headRefOid:r.prHead,isCrossRepository:false,isDraft:false}),
  merge:()=>calls.push('merge')
 }
 const confirm=()=>E.hash(JSON.stringify(G.preflight(r,io)))
 const act=(action,confirmed=action==='checkPR'?null:confirm())=>G.publish(r,action,confirmed,x=>saves.push(structuredClone(x)),io)
 return {r,git,io,calls,saves,act,confirm}
}
test('push failure leaves the reviewed tree intact and retries use the same commit',t=>{
 const {r,git,io,calls,saves,act}=scenario(t)
 const push=io.push
 io.push=()=>{throw Error('Connection interrupted')}
 assert.throws(()=>act('createPR'),/interrupted/)
 const saved=saves.at(-1)
 assert.equal(saved.prHead,r.prHead)
 assert.equal(E.git(r.output,'rev-parse','HEAD'),r.base)
 assert.equal(git('rev-parse',saved.prHead+'^'),r.base)
 io.push=push;act('createPR')
 assert.equal(r.prHead,saved.prHead)
 assert.deepEqual(calls,['push','create'])
 assert.equal(r.prState,'OPEN')
})
test('lost creation receipt reconciles the matching PR without pushing again',t=>{
 const {r,io,calls,act}=scenario(t)
 io.create=()=>{throw Error('lost reply')}
 assert.throws(()=>act('createPR'),/lost/)
 assert.ok(r.pushed)
 io.list=()=>[io.view('https://github.com/example/fixture/pull/2')]
 act('createPR')
 assert.deepEqual(calls,['push'])
 assert.ok(r.pr.endsWith('/2'))
})
test('stale tree, changed destination, multiple push URLs and unpublished commits prevent publication',t=>{
 const {r,git,io,calls,act,confirm}=scenario(t)
 const proof=confirm()
 io.ancestor=()=>'different'
 assert.throws(()=>act('createPR'),/unpublished/)
 io.defaultBranch=()=>'release'
 assert.throws(()=>act('createPR',proof),/branch changed|Destination changed/)
 fs.writeFileSync(path.join(r.output,'notes.md'),'unexpected')
 assert.throws(()=>act('createPR'),/Unreviewed/)
 git('remote','set-url','--push','origin',r.remote)
 git('remote','set-url','--push','--add','origin','https://github.com/example/another.git')
 assert.throws(confirm,/destination changed/)
 assert.deepEqual(calls,[])
})
test('merge verifies the exact reviewed PR and only reports a confirmed merge',t=>{
 const {r,io,calls,act}=scenario(t)
 act('createPR')
 const view=io.view
 for(const wrong of [{headRefOid:r.base},{isCrossRepository:true},{headRefName:'other'},{baseRefName:'release'},{url:'https://github.com/example/other/pull/1'},{isDraft:true}]){
  io.view=url=>({...view(url),...wrong})
  assert.throws(()=>act('mergePR'))
 }
 assert.deepEqual(calls,['push','create'])
 io.view=view;act('mergePR')
 assert.equal(r.merged,false);assert.equal(r.mergeRequested,true)
 assert.throws(()=>act('mergePR'),/existing/)
 io.view=url=>({...view(url),state:'MERGED'})
 act('checkPR')
 assert.equal(r.merged,true)
 assert.deepEqual(calls,['push','create','merge'])
})
test('a PR failure never turns into a merge or a push to a fork',t=>{
 const {io,calls,act}=scenario(t)
 io.list=()=>[{...io.view('https://github.com/example/fixture/pull/7'),isCrossRepository:true}]
 assert.throws(()=>act('createPR'),/revision changed/)
 assert.deepEqual(calls,[])
})
test('checking after a lost response performs no further publication',t=>{
 const {r,io,calls,act}=scenario(t)
 io.create=()=>{throw Error('no response')}
 assert.throws(()=>act('createPR'),/no response/)
 assert.throws(()=>act('checkPR'),/No matching/)
 io.list=()=>[io.view('https://github.com/example/fixture/pull/73')]
 act('checkPR')
 assert.equal(r.prState,'OPEN')
 assert.deepEqual(calls,['push'])
 io.merge=()=>{calls.push('merge');throw Error('merge receipt lost')}
 assert.throws(()=>act('mergePR'),/receipt lost/)
 assert.equal(r.mergeUncertain,true)
 assert.throws(()=>act('mergePR'),/existing/)
 const view=io.view
 io.view=url=>({...view(url),state:'MERGED'})
 act('checkPR')
 assert.equal(r.merged,true)
 assert.deepEqual(calls,['push','merge'])
})
test('retry after confirmed push only retries PR creation',t=>{
 const {io,calls,act}=scenario(t)
 const create=io.create
 io.create=()=>{throw Error('temporary refusal')}
 assert.throws(()=>act('createPR'),/refusal/)
 io.create=create;act('createPR')
 assert.deepEqual(calls,['push','create'])
})
test('a different remote branch tip prevents push and PR creation',t=>{
 const {r,io,act,calls}=scenario(t)
 io.remoteHead=()=>r.base
 assert.throws(()=>act('createPR'),/Remote branch changed/)
 assert.deepEqual(calls,[])
})
test('retry reconciles the remote head after a dropped push receipt',t=>{
 const {io,act,calls}=scenario(t)
 const send=io.push
 io.push=()=>{send();throw Error('push receipt lost')}
 assert.throws(()=>act('createPR'),/receipt lost/)
 act('createPR')
 assert.deepEqual(calls,['push','create'])
})
