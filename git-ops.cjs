'use strict'
const fs=require('node:fs'),path=require('node:path')
const {git,check,hash,root,command,evidence}=require('./engine.cjs')
const oid=s=>typeof s==='string'&&/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(s)
const finalStates=['Approved','Cancelled','Failed','Blocked']
function inventory(r,base){
 check(r.base&&finalStates.includes(r.state)&&!r.pid,'Finish the task before inspecting storage')
 check(root(r.dir)===r.project,'Original project changed')
 const folder=fs.realpathSync(base)
 const rows=git(r.project,'worktree','list','--porcelain','-z').split('\0\0').map(block=>{
  const parts=block.split('\0')
  return {dir:parts[0].slice(9),head:parts.find(x=>x.startsWith('HEAD '))?.slice(5),branch:parts.find(x=>x.startsWith('branch '))?.slice(7),locked:parts.some(x=>x.startsWith('locked')),detached:parts.includes('detached')}
 })
 const items=[]
 const removed=new Set(r.removed||[])
 function item(kind,name,commit,reason){
  const id=hash(JSON.stringify([r.id,kind,name,commit]))
  if(!removed.has(id))items.push({id,kind,name,commit,reason})
 }
 function checkout(dir,commit,branch){
  if(!dir||dir===r.output||!fs.existsSync(dir))return
  const parent=branch?'specialists':'outputs'
  const filename=path.basename(dir)
  const owned=branch?/^[a-f0-9]{20}-[01]$/.test(filename):
   filename===r.id||filename.startsWith(r.id+'-')&&/^[a-f0-9]{16}$/.test(filename.slice(r.id.length+1))
  if(!owned||!oid(commit)||path.dirname(dir)!==path.join(folder,parent))return
  const row=rows.find(x=>!path.relative(x.dir,dir))
  let reason=''
  if(!row||row===rows[0]||!path.relative(r.project,dir)||!path.relative(r.output,dir)||fs.realpathSync(dir)!==dir)reason='Not a verified Orbit worktree'
  else if(row.locked)reason='Locked worktree'
  else if(row.head!==commit||(branch?row.branch!=='refs/heads/'+branch:!row.detached))reason='Revision or branch changed'
  else if(git(dir,'-c','core.untrackedCache=false','status','--porcelain','--ignored','--untracked-files=all','--ignore-submodules=none'))reason='Contains edits or extra files'
  item('worktree',dir,commit,reason)
 }
 for(const dir of new Set(r.preserved||[]))checkout(dir,r.base)
 const writers=new Map()
 for(const w of [...(r.results||[]),...(r.specialists||[]),...(r.pending?.writers||[])]){
  if(!w.branch||!oid(w.commit))continue
  if(!w.branch.startsWith('orbit-work/'+r.id.slice(0,8)+'/')||!/^orbit-work\/[0-9a-f]{8}\/[0-9a-f]{20}-(?:[1-9]|1[0-2])$/.test(w.branch))continue
  writers.set(w.branch,w)
 }
 if(!writers.size)return items
 const refs=new Map(git(r.project,'for-each-ref','--format=%(refname:short) %(objectname) %(symref)','refs/heads/orbit-work/'+r.id.slice(0,8)+'/').split('\n').map(line=>[line.split(' ')[0],line.trimEnd()]))
 for(const w of writers.values()){
  checkout(w.output,w.commit,w.branch)
  const ref=refs.get(w.branch)
  if(!ref)continue
  const reason=ref!==w.branch+' '+w.commit?'Branch changed':
   rows.some(x=>x.branch==='refs/heads/'+w.branch)?'Checked out in a worktree':
   r.pending?.writers.some(x=>x.branch===w.branch)&&r.state!=='Cancelled'?'Needed for recovery':''
  item('branch',w.branch,w.commit,reason)
 }
 return items
}
function cleanup(r,base,id){
 const target=inventory(r,base).find(x=>x.id===id)
 check(target&&!target.reason,'Storage changed. Inspect the list again.')
 if(target.kind==='branch'){
  git(r.project,'update-ref','--no-deref','-d','refs/heads/'+target.name,target.commit)
  r.removedBranches=[...(r.removedBranches||[]),target.name]
 }else{
  git(r.project,'worktree','remove','--',target.name)
  r.preserved=(r.preserved||[]).filter(x=>x!==target.name)
 }
 r.removed=[...(r.removed||[]),id]
}
// Local verification and GitHub I/O are separate so tests can replace only the network.
function destination(r){
 check(r.state==='Approved'&&r.base&&r.branch==='orbit/'+r.id&&r.files.length,'Approve a Git change first')
 check(fs.realpathSync(r.output)===r.output&&git(r.output,'rev-parse','--abbrev-ref','HEAD')==='HEAD','Task checkout changed')
 const url=git(r.output,'remote','get-url','--push','--all','origin')
 const match=/^(?:https:\/\/github\.com\/|git@github\.com:)([a-zA-Z0-9-]+\/[a-zA-Z0-9_.-]+)$/.exec(url)
 check(match&&url===r.remote,'GitHub destination changed or has multiple push URLs')
 const repo=match[1].replace(/\.git$/i,'')
 check(!/\/\.{0,2}$/.test(repo),'Invalid repository')
 return repo
}
function github(r,repo){
 const target='github.com/'+repo
 const gh=(...args)=>command('gh',args,r.output,[0],{GH_HOST:'github.com'})
 const fields='url,state,baseRefName,headRefName,headRefOid,isCrossRepository,isDraft'
 return {
  defaultBranch:()=>gh('repo','view',target,'--json','defaultBranchRef','--jq','.defaultBranchRef.name'),
  ancestor:base=>gh('api','repos/'+repo+'/compare/'+r.base+'...'+encodeURIComponent(base),'--jq','.merge_base_commit.sha'),
  list:()=>JSON.parse(gh('pr','list','--repo',target,'--head',r.branch,'--state','all','--limit','2','--json',fields)),
  view:url=>JSON.parse(gh('pr','view',url,'--repo',target,'--json',fields)),
  remoteHead:()=>{
   const ref='refs/heads/'+r.branch
   const raw=git(r.output,'ls-remote','--refs',r.remote,ref)
   if(!raw)return null
   const [head,name]=raw.split('\t')
   check(oid(head)&&name===ref,'Cannot verify the remote branch')
   return head
  },
  push:()=>git(r.output,'push','--no-follow-tags','--recurse-submodules=no',r.remote,r.prHead+':refs/heads/'+r.branch),
  create:base=>gh('pr','create','--repo',target,'--head',r.branch,'--base',base,'--title='+r.title,'--body','Reviewed in Orbit. Base revision '+r.base).split('\n').pop(),
  merge:()=>gh('pr','merge',r.pr,'--repo',target,'--merge','--match-head-commit',r.prHead)
 }
}
function targetBranch(r,io){
 const branch=io.defaultBranch()
 check(typeof branch==='string'&&branch.length<256&&git(r.output,'check-ref-format','--branch',branch)===branch,'Invalid default branch')
 check(!r.prBase||r.prBase===branch,'GitHub default branch changed. Review the destination.')
 return branch
}
function preflight(r,io){
 const repo=destination(r)
 check(r.digest===evidence(r,false).digest,'Changes require another review')
 return {repo,title:r.title,base:targetBranch(r,io||github(r,repo)),head:r.prHead||r.commit||r.base,branch:r.branch,pr:r.pr}
}
function checkURL(repo,url){
 const parts=typeof url==='string'&&/^https:\/\/github\.com\/([\w.-]+\/[\w.-]+)\/pull\/[1-9]\d*$/.exec(url)
 check(parts&&parts[1].toLowerCase()===repo.toLowerCase(),'Unexpected GitHub pull request URL')
}
function observe(r,repo,pr){
 checkURL(repo,pr?.url)
 check((!r.pr||pr.url===r.pr)&&pr.isCrossRepository===false&&pr.headRefName===r.branch&&pr.headRefOid===r.prHead&&pr.baseRefName===r.prBase,'Pull request destination or revision changed. Review it on GitHub.')
 check(['OPEN','MERGED','CLOSED'].includes(pr.state),'Unknown pull request state')
 r.pr=pr.url;r.prState=pr.state;r.merged=pr.state==='MERGED'
 if(r.merged||pr.state==='CLOSED'){delete r.mergeRequested;delete r.mergeUncertain}
}
function publish(r,action,confirmed,save,adapter){
 const repo=destination(r),io=adapter||github(r,repo)
 r.prHead=r.prHead||r.commit
 if(r.pr)checkURL(repo,r.pr)
 if(action==='checkPR'){
  check(r.prBase&&oid(r.prHead),'No publication to check')
  if(r.pr)observe(r,repo,io.view(r.pr))
  else{
   const matches=io.list()
   check(Array.isArray(matches)&&matches.length===1,matches?.length?'Multiple pull requests found. Inspect GitHub.':'No matching pull request yet. You may retry creation.')
   observe(r,repo,matches[0])
  }
  return
 }
 const preview=preflight(r,io)
 check(confirmed===hash(JSON.stringify(preview)),'Destination changed. Confirm it again.')
 r.prBase=preview.base
 if(action==='mergePR'){
  check(r.pr&&oid(r.prHead)&&!r.merged,'No pull request to merge')
  const current=io.view(r.pr)
  observe(r,repo,current)
  if(r.prState!=='OPEN')return
  check(!current.isDraft&&!r.mergeRequested,'Check the existing merge request on GitHub.')
  r.mergeRequested=true;r.mergeUncertain=true;save(r)
  io.merge()
  delete r.mergeUncertain;save(r)
  observe(r,repo,io.view(r.pr))
  return
 }
 check(action==='createPR'&&!r.pr,'PR already created')
 check(io.ancestor(r.prBase)===r.base,'The source revision is not on the destination branch. Check for unpublished local commits.')
 const tree=git(r.output,'write-tree')
 check(tree!==git(r.output,'rev-parse',r.base+'^{tree}'),'No changes to publish')
 if(!r.prHead){
  r.prHead=git(r.output,'commit-tree',tree,'-p',r.base,'-m',r.title)
  check(oid(r.prHead),'Could not create the reviewed commit')
  save(r)
 }
 check(git(r.output,'rev-parse',r.prHead+'^{tree}')===tree&&git(r.output,'rev-list','--parents','-n','1',r.prHead)===r.prHead+' '+r.base,'Publication revision changed')
 const existing=io.list()
 check(Array.isArray(existing)&&existing.length<=1,'Multiple pull requests found. Check GitHub.')
 if(existing.length){observe(r,repo,existing[0]);return}
 check(destination(r)===repo&&evidence(r,false).digest===r.digest,'Reviewed files or destination changed')
 const remoteHead=io.remoteHead()
 if(!remoteHead&&!r.pushed){
  io.push()
  check(io.remoteHead()===r.prHead,'Push unconfirmed. Check the remote branch before retrying.')
 }else check(remoteHead===r.prHead,'Remote branch changed or was removed. Inspect GitHub before continuing.')
 r.pushed=true;save(r)
 const url=io.create(r.prBase)
 checkURL(repo,url)
 const pr=io.view(url)
 check(pr.url===url,'Unexpected GitHub pull request')
 observe(r,repo,pr)
}
module.exports={inventory,cleanup,preflight,publish}
