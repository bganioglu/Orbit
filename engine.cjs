'use strict'
const fs=require('node:fs'),path=require('node:path'),os=require('node:os')
const {createHash}=require('node:crypto'),{spawnSync}=require('node:child_process')
const provider=require('./provider.cjs')
const hash=s=>createHash('sha256').update(s).digest('hex')
const check=(ok,msg)=>{if(!ok)throw Error(msg)}
const text={type:'string'},array=items=>({type:'array',items}),object=properties=>({type:'object',additionalProperties:false,required:Object.keys(properties),properties})
const schemas={
 plan:object({summary:text,complexity:{type:'string',enum:['Simple','Moderate','Complex','Extensive']},question:text,assumptions:array(text),criteria:array(text),steps:array(object({title:text,role:text,depends:array({type:'integer'}),files:array(text)}))}),
 work:object({summary:text,concerns:array(text),edits:array(object({file:text,before:text,after:text}))}),
 review:object({pass:{type:'boolean'},findings:array(text),evidence:array(text),assessments:array(object({index:{type:'integer'},status:{type:'string',enum:['supported','failed','unverified']},basis:text}))})
}
const workflows=require('./workflows.cjs')
const {skills}=workflows
// Enforce the same closed schema at the trust boundary even if a provider
// ignores the requested response format. Never copy unexpected fields into a run.
function structured(stage,data){
 function matches(schema,value){
  if(schema.type==='object')return value!==null&&typeof value==='object'&&!Array.isArray(value)&&
   Object.keys(value).length===schema.required.length&&schema.required.every(k=>Object.hasOwn(value,k)&&matches(schema.properties[k],value[k]))
  if(schema.type==='array')return Array.isArray(value)&&value.length<=64&&value.every(x=>matches(schema.items,x))
  if(schema.type==='integer')return Number.isSafeInteger(value)
  return typeof value===schema.type&&(!schema.enum||schema.enum.includes(value))
 }
 check(Object.hasOwn(schemas,stage)&&matches(schemas[stage],data),'Invalid structured '+stage+' response')
 if(stage==='plan'){
  check(data.summary.length<=6000&&data.question.length<=2000&&data.assumptions.length<=24&&data.assumptions.every(x=>x.length<=1000),'Plan exceeds the briefing limit')
  for(const step of data.steps)check(step.role.trim()&&step.role.length<=80&&step.title.length<=1000&&new Set(step.depends).size===step.depends.length,'Check the role, scope and dependencies')
 }
 if(stage==='work')check(data.summary.length<=24000&&data.concerns.every(x=>x.length<=2000),'Keep the result and concerns concise')
 if(stage==='review')check([...data.findings,...data.evidence].every(x=>x.length<=3000),'Review feedback is too long')
 return data
}
function root(dir){
 check(typeof dir==='string'&&dir.length>0&&dir.length<=2048&&!/[\x00-\x1f]/.test(dir),'Choose a specific project folder')
 const p=dir.startsWith('~/')?path.join(os.homedir(),dir.slice(2)):dir
 check(path.isAbsolute(p),'Use an absolute project folder or ~/project')
 const real=fs.realpathSync(p)
 check(real!==path.parse(real).root&&real!==fs.realpathSync(os.homedir())&&fs.statSync(real).isDirectory(),'Select a project below your home or drive root')
 return real
}
function safe(name){
 return typeof name==='string'&&name.length>0&&name.length<300&&!/[\\:\x00-\x1f*?"<>|]/.test(name)&&name.split('/').every(seg=>seg&&!seg.startsWith('.')&&!seg.endsWith('.')&&!seg.endsWith(' ')&&!/^(node_modules|build|dist|out|vendor|coverage|target|con|nul|aux|prn|com\d|lpt\d)(\.|$)/i.test(seg))&&!/(secret|credentials?|passwd|password|private[-_]?key|id_rsa|id_ed25519|token\.|\.pem$|\.p12$|\.key$|\.env|\.lock$|lock\.json$)/i.test(name)
}
function locate(dir,name,make=false){
 check(safe(name),'Restricted path in task')
 let file=dir
 for(const part of name.split('/')){
  file=path.join(file,part)
  const stat=fs.lstatSync(file,{throwIfNoEntry:false})
  check(!stat||!stat.isSymbolicLink()&&(stat.isDirectory()||stat.isFile()&&stat.nlink===1),'Links and special files are excluded')
 }
 if(make)fs.mkdirSync(path.dirname(file),{recursive:true})
 return file
}
function read(dir,name,limit=65536){
 const file=locate(dir,name)
 const st=fs.statSync(file)
 check(st.isFile()&&st.size<=limit,'File too large for safe text editing: '+name)
 const data=fs.readFileSync(file,'utf8')
 check(!/[\x00\ufffd]/.test(data)&&provider.redact(data)===data,'Binary or sensitive input excluded: '+name)
 return data
}
function context(dir,title,extra=[],limit=48000,turn=0){
 const names=[],files={},words=title.toLowerCase().split(/\W+/).filter(x=>x.length>3)
 const q=['']
 for(let i=0;i<q.length&&i<80&&names.length<1200;i++){
  let entries
  try{entries=fs.readdirSync(path.join(dir,q[i]),{withFileTypes:true})}catch{continue}
  for(const e of entries){
   const n=q[i]+e.name
   if(!safe(n))continue
   if(e.isDirectory()&&q.length<80)q.push(n+'/')
   else if(e.isFile()&&/\.(md|txt|m?js|cjs|jsx|tsx?|json|html|css|py|rs|go|kt|swift|java|gradle|rb|cpp|cs|xml|csv|tsv|jsonl|ndjson|srt|toml|yaml|yml)$/i.test(n))names.push(n)
   if(names.length>=1200)break
  }
 }
 const score=n=>/^(AGENTS.md|CLAUDE.md|package.json|README.md)$/i.test(n)?10:words.filter(w=>n.toLowerCase().includes(w)).length
 names.sort((a,b)=>score(b)-score(a))
 const pinned=names.filter(n=>score(n)>0),others=names.filter(n=>!score(n))
 const offset=(turn*12)%Math.max(1,others.length)
 for(const n of [...extra,...pinned,...others.slice(offset),...others.slice(0,offset)]){
  if(Object.keys(files).length>=18||limit<1)break
  if(Object.hasOwn(files,n))continue
  try{const data=read(dir,n);if(data.length<=limit){files[n]=data;limit-=data.length}}catch(e){if(extra.includes(n))throw e}
 }
 return {names:names.slice(0,160),files}
}
function graph(plan){
 const steps=plan?.steps
 check(typeof plan?.summary==='string'&&typeof plan.question==='string'&&Array.isArray(plan.criteria)&&Array.isArray(steps)&&steps.length<=12&&(steps.length||plan.question),'Invalid plan')
 check((plan.question||plan.criteria.length)&&plan.criteria.length<=16&&plan.criteria.every(c=>typeof c==='string'&&c.trim()&&c.length<=600),'Provide 1 to 16 concise acceptance criteria')
 steps.forEach((step,j)=>{
  check(typeof step.title==='string'&&step.title.trim()&&typeof step.role==='string'&&Array.isArray(step.depends)&&step.depends.every(n=>Number.isInteger(n)&&n>=0&&n<j),'Dependencies must refer to earlier steps')
  check(Array.isArray(step.files)&&step.files.length<=16&&step.files.every(safe),'Plan contains restricted files')
 })
 return steps
}
const pathKey=name=>name.normalize('NFC').toLowerCase()
const overlaps=(a,b)=>a===b||a.startsWith(b+'/')||b.startsWith(a+'/')
function batches(steps,finished,max){
 const taken=new Set(),batch=[]
 for(const [j,s] of steps.entries()){
  if(batch.length>=max)break
  if(finished.includes(j)||!s.depends.every(n=>finished.includes(n)))continue
  if(batch.length&&(!taken.size||!s.files.length||s.files.some(n=>Array.from(taken).some(other=>overlaps(pathKey(n),other)))))continue
  s.files.forEach(n=>taken.add(pathKey(n)));batch.push(j)
 }
 return batch
}
function command(exe,args,cwd,allow=[0],env={},input){
 const r=spawnSync(exe,args,{cwd,input:input||undefined,encoding:input===null?'buffer':'utf8',windowsHide:true,timeout:30000,maxBuffer:input===null?12000000:2000000,env:{...process.env,...env,GIT_TERMINAL_PROMPT:'0',GH_PROMPT_DISABLED:'1',GIT_OPTIONAL_LOCKS:'0'}})
 check(!r.error&&allow.includes(r.status),provider.redact(r.error?.message||r.stderr||r.stdout||'Command failed').slice(0,900))
 return input===null?r.stdout:r.stdout.trimEnd()
}
const gitFlags=[...(process.platform==='win32'?['-c','core.longpaths=true']:[]),'-c','core.hooksPath='+os.devNull,'-c','core.fsmonitor=false','-c','diff.external=']
const git=(dir,...args)=>command('git',[...gitFlags,...args],dir)
// Each parallel writer sees exactly the same staged state, including prior batches.
// Git plumbing uses a private index. No checkout, merge or reset in the user's tree.
const identity=['-c','user.name=Orbit','-c','user.email=orbit@localhost','-c','commit.gpgSign=false']
function taskTree(r){
 check(fs.realpathSync(r.output)===r.output&&path.relative(fs.realpathSync(git(r.output,'rev-parse','--show-toplevel')),r.output)==='','Task folder changed')
 check(git(r.output,'rev-parse','HEAD')===r.base&&git(r.output,'rev-parse','--abbrev-ref','HEAD')==='HEAD','Expected a detached task worktree at the original revision')
 check(!git(r.output,'diff','--no-ext-diff','--no-textconv','--name-only','-z','--')&&!git(r.output,'ls-files','--others','--exclude-standard','-z'),'Save separate edits outside the task worktree and restore it before continuing.')
 return git(r.output,'write-tree')
}
function stageTask(r){
 if(r.files.length)git(r.output,'--literal-pathspecs','add','--',...r.files)
 const staged=git(r.output,'diff','--cached','--name-only','--no-renames','-z',r.base,'--')
 check(staged.split('\0').every(n=>!n||r.files.includes(n)),'Unexpected staged file in the task worktree')
 r.integrationTree=taskTree(r)
}
function split(r,batch){
 const tree=taskTree(r)
 check(tree===(r.integrationTree||git(r.output,'rev-parse',r.base+'^{tree}')),'Task index changed before dispatch')
 const snapshot=r.integrationTree?git(r.output,...identity,'commit-tree',tree,'-p',r.base,'-m','Orbit task checkpoint'):r.base
 const root=path.join(path.dirname(path.dirname(r.output)),'specialists')
 fs.mkdirSync(root,{recursive:true,mode:0o700})
 check(fs.realpathSync(root)===root,'Specialist folder changed')
 const id=require('node:crypto').randomBytes(10).toString('hex')
 const writers=batch.map((step,i)=>({
  step,branch:'orbit-work/'+r.id.slice(0,8)+'/'+id+'-'+(step+1),output:path.join(root,id+'-'+i),files:[]
 }))
 const group={tree,snapshot,writers}
 try{
  for(const writer of writers){
   git(r.output,'worktree','add','-b',writer.branch,writer.output,snapshot)
   writer.created=true
  }
  return group
 }catch(e){releaseTrees(r,group);throw e}
}
function releaseTrees(r,group){
 for(const w of group.writers){
  if(!w.created)continue
  // Never force removal. Leave unexpected files, locks or edits for inspection.
  try{
   if(fs.realpathSync(w.output)!==w.output||git(w.output,'symbolic-ref','HEAD')!=='refs/heads/'+w.branch)continue
   if(git(w.output,'status','--porcelain','--ignored','--untracked-files=normal'))continue
   git(r.output,'worktree','remove','--',w.output)
   w.created=false
  }catch{}
 }
}
function finishWriter(group,w,proposal){
 const {step,result}=proposal
 check(fs.realpathSync(w.output)===w.output&&git(w.output,'symbolic-ref','HEAD')==='refs/heads/'+w.branch&&git(w.output,'rev-parse','HEAD')===group.snapshot,'Specialist checkout changed')
 check(!git(w.output,'status','--porcelain','--untracked-files=normal'),'Unexpected specialist edits')
 apply(w,[proposal])
 if(w.files.length){
  git(w.output,'--literal-pathspecs','add','--',...w.files)
  const names=git(w.output,'diff','--cached','--no-renames','--name-only','-z',group.snapshot,'--')
  check(names.split('\0').every(n=>!n||w.files.includes(n)),'Unexpected specialist file')
  if(names)git(w.output,...identity,'commit','--no-gpg-sign','-m','Orbit step '+(w.step+1))
 }
 w.commit=git(w.output,'rev-parse','HEAD')
 w.role=step.role;w.provider=step.provider;w.summary=result.summary;w.concerns=result.concerns
}
function applyTree(dir,before,after){
 const patch=command('git',[...gitFlags,'diff','--binary','--full-index','--no-ext-diff','--no-textconv','--no-renames','--no-color','--src-prefix=a/','--dst-prefix=b/',before,after,'--'],dir,[0],{},null)
 check(patch.length>0,'Empty integration patch')
 command('git',[...gitFlags,'apply','--index','--whitespace=nowarn','-'],dir,[0],{},patch)
}
function verifyBranches(dir,group){
 for(const w of group.writers){
  let head
  try{head=git(dir,'rev-parse','--verify','refs/heads/'+w.branch)}catch{}
  if(head!==w.commit){
   const error=Error('A specialist branch changed. Restore its recorded revision before checking again.')
   error.code='BRANCH_CHANGED'
   throw error
  }
 }
}
function freshOutput(r,base){
 check(r.base&&r.pending&&r.project===root(r.dir),'Cannot recover this task')
 verifyBranches(r.project,r.pending)
 const outputs=path.join(fs.realpathSync(base),'outputs')
 check(fs.realpathSync(outputs)===outputs&&path.dirname(r.output)===outputs,'Unexpected task folder')
 const next=path.join(outputs,r.id+'-'+require('node:crypto').randomBytes(8).toString('hex'))
 git(r.project,'worktree','add','--detach',next,r.base)
 const initial=taskTree({...r,output:next})
 if(initial!==r.pending.tree)applyTree(next,initial,r.pending.tree)
 check(taskTree({...r,output:next})===r.pending.tree,'Cannot restore the task checkpoint')
 r.preserved=[...(r.preserved||[]),r.output]
 r.output=next
}
function combine(r,group){
 const {snapshot,writers}=group
 check(writers.length===2,'Expected two parallel writers')
 verifyBranches(r.project,group)
 for(const w of writers){
  const changed=git(r.output,'diff','--no-renames','--name-only','-z',snapshot,w.commit,'--')
  check(changed.split('\0').every(n=>!n||safe(n)&&w.files.includes(n)&&r.plan.steps[w.step].files.includes(n)),'Unexpected file on specialist branch')
 }
 const index=path.join(path.dirname(r.output),require('node:crypto').randomUUID()+'.index')
 const isolated=(...args)=>command('git',[...gitFlags,...args],r.output,[0],{GIT_INDEX_FILE:index})
 let target
 try{
  isolated('read-tree','-i','-m',snapshot,...writers.map(w=>w.commit))
  target=isolated('write-tree')
 }finally{fs.rmSync(index,{force:true})}
 const current=taskTree(r)
 // If the desktop or runner stopped after git apply, recognize the exact result.
 if(current!==target){
  check(current===group.tree,'Task index changed. Restore the recorded checkpoint before continuing.')
  for(const w of writers)for(const name of w.files){
   const file=locate(r.output,name)
   if(fs.existsSync(file))git(r.output,'--literal-pathspecs','ls-files','--error-unmatch','--',name)
  }
  applyTree(r.output,group.tree,target)
  check(taskTree(r)===target,'Integration result changed. Inspect the isolated output.')
 }
 r.integrationTree=target
 for(const w of writers){
  for(const f of w.files)if(!r.files.includes(f))r.files.push(f)
  const {step,branch,commit,role,provider,files,summary,concerns}=w
  r.results.push({step,branch,commit,role,provider,files,summary,concerns})
  r.completed.push(step)
 }
 r.current=[]
}
function prepare(r,base){
 const project=root(r.dir)
 const dir=path.join(fs.realpathSync(base),'outputs',r.id)
 if(fs.existsSync(path.join(project,'.git'))&&['Software','Android','iOS','UI design','Game'].includes(r.kind)){
  const revision=git(project,'rev-parse','--verify','HEAD')
  check(/^[0-9a-f]{40,64}$/.test(revision),'Missing base revision')
  check(!git(project,'status','--porcelain','--untracked-files=normal'),'This repository has local changes. Choose a clean project or save its changes before assigning.')
  fs.mkdirSync(path.dirname(dir),{recursive:true})
  git(project,'worktree','add','--detach',dir,revision)
  r.base=revision;r.branch='orbit/'+r.id
 }else fs.mkdirSync(dir,{recursive:true,mode:0o700})
 r.project=project;r.output=dir
}
function apply(r,results){
 const changes=new Map()
 for(const {step,result} of results){
  check(typeof result.summary==='string'&&Array.isArray(result.edits)&&result.edits.length<=16,'Invalid provider changes')
  for(const {file,before,after} of result.edits){
   check(safe(file)&&step.files.includes(file),'Unplanned target: '+file)
   check(typeof before==='string'&&typeof after==='string'&&after.length<180000&&after===provider.redact(after)&&!after.includes('\0'),'Invalid or sensitive output')
   const f=locate(r.output,file)
   const exists=fs.existsSync(f)
   const current=changes.get(file)??(exists?read(r.output,file,200000):'')
   if(!before)check(!exists&&!changes.has(file),'New file already exists: '+file)
   else check(current.includes(before)&&current.indexOf(before)===current.lastIndexOf(before),'Patch needs a unique exact match: '+file)
   changes.set(file,before?current.replace(before,()=>after):after)
  }
 }
 check(new Set([...changes.keys()].map(n=>n.toLowerCase())).size===changes.size,'Overlapping file names')
 for(const [file,value] of changes){
  fs.writeFileSync(locate(r.output,file,true),value,{mode:0o600})
  if(!r.files.includes(file))r.files.push(file)
 }
}
function evidence(r,stage=true){
 const checks=[],artifacts=[]
 for(const n of r.files){
  const data=read(r.output,n,240000)
  checks.push(...workflows.inspect(r.kind,n,data))
  artifacts.push({name:n,hash:hash(data),size:Buffer.byteLength(data)})
  if(/\.(json|mjs|cjs|js)$/.test(n)){
   try{
    if(n.endsWith('.json'))JSON.parse(data)
    else command(process.execPath,['--check',locate(r.output,n)],r.output)
    checks.push({name:n+' syntax',state:'passed'})
   }catch(e){checks.push({name:n+' syntax',state:'failed',detail:e.message})}
  }
 }
 if(r.base){
  check(git(r.output,'rev-parse','HEAD')===(r.commit||r.base),'Unexpected worktree revision')
  if(stage&&r.files.length&&!r.commit)stageTask(r)
  // Check the index and working tree separately. Approval must never stage new edits.
  const staged=git(r.output,'diff','--cached','--name-only','--no-renames','-z',r.base,'--')
  check(staged.split('\0').every(n=>!n||r.files.includes(n)),'Unexpected staged file in the task worktree')
  check(!git(r.output,'diff','--name-only','--no-ext-diff','--no-textconv','-z','--')&&
   !git(r.output,'ls-files','--others','--exclude-standard','-z'),'Unreviewed changes in the task worktree')
  try{git(r.output,'diff','--cached','--check',r.base);checks.push({name:'Git whitespace',state:'passed'})}
  catch(e){checks.push({name:'Git whitespace',state:'failed',detail:e.message})}
  const diff=provider.redact(git(r.output,'-c','core.quotePath=false','diff','--no-ext-diff','--no-textconv','--no-color','--no-renames','--src-prefix=a/','--dst-prefix=b/','--cached',r.base,'--'))
  r.diffTruncated=diff.length>90000
  r.diff=diff.slice(0,90000)
 }
 checks.push(workflows.manual(r.kind))
 return {checks,artifacts,digest:hash(JSON.stringify([artifacts,r.base?git(r.output,'write-tree'):'']))}
}
module.exports={structured,freshOutput,stageTask,split,finishWriter,releaseTrees,combine,skills,schemas,root,safe,read,context,graph,batches,prepare,apply,evidence,git,command,check,hash}

