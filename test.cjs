const test=require('node:test'),assert=require('node:assert/strict'),launch=require('./launch')
const key='ssh-ed25519 '+Buffer.concat([Buffer.from('0000000b7373682d6564323535313900000020','hex'),Buffer.alloc(32,3)]).toString('base64')
const base={key,device:'mac',id:'sample',mode:'claude',host:'user@mac.local',dir:"~/My work/it's here"}
test('SSH destination and quoting',()=>{
 const [exe,args]=launch(base,'pc')
 assert.match(exe,/ssh(\.exe)?$/)
 assert.equal(args.at(-2),base.host)
 assert.ok(args.at(-1).includes("cd -- \"$HOME\"/'My work/it'\\''s here' && exec claude"))
 assert.throws(()=>launch({...base,host:'-x'},'pc'))
})
test('tmux stable session',()=>assert.match(launch({...base,persist:true},'pc')[1].at(-1),/tmux -u new-session -A -s orbit-sample 'claude'/))
test('UTF-8 on automatic tmux attach keeps the existing session name and shell fallback',()=>{
 const p={...base,mode:'shell',autoMux:true,signature:'a'.repeat(64)}
 const command=launch(p,'pc')[1].at(-1)
 assert.ok(command.includes('exec tmux -u new-session -A -s orbit-'+'a'.repeat(24)+'; else exec "$SHELL" -l; fi'))
 assert.equal(launch({...p,autoMux:false},'pc')[1].at(-1).includes('tmux'),false)
})
test('Windows remote folder',()=>{
 const args=launch({...base,device:'pc',dir:"C:\\Project's"},'mac')[1]
 assert.equal(Buffer.from(args.at(-1).split(' ').at(-1),'base64').toString('utf16le').split('; Set-Location').at(-1)," -ErrorAction Stop -LiteralPath 'C:\\Project''s'; & claude")
})
test('local launch uses selected directory',()=>assert.equal(launch({...base,mode:'shell',dir:__dirname},'mac')[2],__dirname))
const {workspace,size,pasteable,hostKey}=require('./security')
test('host pin is mandatory and independent of the login key',()=>{
 for(const value of [undefined,'','ssh-rsa AAAA','-----BEGIN OPENSSH PRIVATE KEY-----',key+'\nfoo'])assert.throws(()=>launch({...base,key:value},'pc'))
 const [,args,,pin]=launch(base,'pc')
 assert.equal(pin.entry,'mac.local '+key+'\n')
 assert.ok(args.includes('UserKnownHostsFile='+pin.file))
 assert.match(hostKey(key).fingerprint,/^SHA256:.{43}$/)
})
test('no passwords, host key fallback, agent forwarding or ssh config',()=>{
 const [,args]=launch(base,'pc')
 for(const option of ['-F','none','-a','-x','StrictHostKeyChecking=yes','GlobalKnownHostsFile=none','PreferredAuthentications=publickey','PasswordAuthentication=no','KbdInteractiveAuthentication=no','ClearAllForwardings=yes'])assert.ok(args.includes(option))
})
test('system OpenSSH accepts the policy offline',()=>{
 const [exe,args]=launch(base,'pc')
 const config=require('child_process').execFileSync(exe,['-G',...args.slice(0,-1)],{encoding:'utf8'}).toLowerCase()
 assert.match(config,/stricthostkeychecking (true|yes)/)
 assert.match(config,/preferredauthentications publickey/)
 assert.match(config,/userknownhostsfile orbit-.*\.hosts/)
})
test('workspace validation and migration',()=>{
 const s={projects:[{id:'sample',device:'mac',name:'Example',dir:'~',art:2}],tabs:['sample'],slots:['sample'],layout:0,active:'sample'}
 assert.equal(workspace(s).paste,'confirm')
 assert.equal(workspace(s).keys.mac,'')
 assert.throws(()=>workspace({...s,slots:['other']}))
 assert.throws(()=>workspace({...s,projects:[{...s.projects[0],dir:'bad\npath'}]}))
 assert.throws(()=>workspace({...s,layout:4}))
 assert.throws(()=>workspace({...s,keys:{mac:key},hosts:{mac:'-bad'}}))
})
test('clipboard and terminal limits',()=>{
 assert.ok(pasteable('one\ntwo'))
 assert.ok(!pasteable('\x1b')&&!pasteable('x'.repeat(65537)))
 assert.ok(size(80,24)&&!size(0,24)&&!size(80,NaN)&&!size(80,10000))
})
test('invalid session mode rejected',()=>assert.throws(()=>launch({...base,mode:'custom'},'pc')))

for(const device of ['mac','pc'])test('clean first run on '+device,()=>{
 const initial=require('./security').initialWorkspace(device)
 assert.deepEqual(initial.projects,[{id:'terminal',name:'Terminal',dir:'',device,art:4,persist:false,claude:false}])
 assert.deepEqual(initial.tabs,['terminal'])
 assert.deepEqual(initial.hosts,{pc:'',mac:''})
 assert.deepEqual(initial.keys,{pc:'',mac:''})
 assert.deepEqual(workspace(initial),initial)
})
test('existing profiles keep their settings and optional launcher',()=>{
 const old=require('./security').initialWorkspace('mac')
 const p=old.projects[0]
 delete p.claude
 p.name='Custom';p.dir='~/work';p.persist=true
 assert.deepEqual(workspace(old).projects[0],{...p,claude:true})
})
const {target,plan,matches,outcome}=require('./recovery')
const remoteState=()=>workspace({projects:[{...base,name:'Sample',art:4,claude:true}],slots:['sample'],tabs:['sample'],active:'sample',layout:0,hosts:{mac:base.host},keys:{mac:key}})
test('restore grants are invalidated by changed folder, pin, host, device or preferences',()=>{
 const s=remoteState(),r=plan(target(s,'sample','claude','pc'))
 assert.ok(matches(s,r,'pc'))
 for(const mutate of [x=>x.projects[0].dir='~/other',x=>x.hosts.mac='other@example.local',x=>x.keys.mac='',x=>x.projects[0].device='pc',x=>x.restore=false,x=>x.projects[0].claude=false,x=>x.autoMux=false]){
  const copy=structuredClone(s);mutate(copy);assert.ok(!matches(copy,r,'pc'))
 }
 assert.ok(!matches(s,{...r,token:'bad'},'pc'))
})
test('Claude resumes by unique ID and never submits a prompt',()=>{
 const p=target(remoteState(),'sample','claude','pc'),r=plan(p)
 assert.notEqual(r.token,plan(p).token)
 const args=resume=>launch({...p,...r,resume,automatic:resume},'pc')[1]
 assert.ok(args(false).at(-1).includes('--session-id '+r.token))
 assert.ok(args(true).at(-1).includes('--resume '+r.token))
 assert.ok(args(true).at(-1).includes('command -v tmux'))
 assert.ok(args(true).at(-1).includes('exec tmux -u new-session -A -s orbit-'))
 assert.ok(args(true).includes('BatchMode=yes'))
 assert.ok(args(true).includes('ServerAliveInterval=15'))
 assert.ok(!args(false).includes('BatchMode=yes'))
 assert.throws(()=>launch({...p,token:'invalid id'},'pc'))
})
test('automatic SSH options accepted by the installed client offline',()=>{
 const p=target(remoteState(),'sample','shell','pc')
 const [exe,args]=launch({...p,...plan(p),automatic:true},'pc')
 const cfg=require('child_process').execFileSync(exe,['-G',...args.slice(0,-1)],{encoding:'utf8'})
 assert.match(cfg,/batchmode (yes|true)/)
 assert.match(cfg,/serveralivecountmax 3/)
})
test('transport failure backs off, manual exit and authentication errors do not loop',()=>{
 const disconnected={code:255,remote:true}
 assert.deepEqual([0,1,2,3,4,5,10].map(attempt=>outcome({...disconnected,attempt}).delay),[2000,5000,10000,20000,40000,60000,60000])
 assert.equal(outcome({...disconnected,attempt:5,elapsed:65000}).delay,2000)
 for(const output of ['Permission denied (publickey)','Host key verification failed','REMOTE HOST IDENTIFICATION HAS CHANGED!']){
 assert.equal(outcome({...disconnected,output}).phase,'paused')
 }
 assert.equal(outcome({code:0,remote:true}).phase,'ended')
 assert.equal(outcome({code:255,remote:false}).phase,'ended')
})

const geometry=require('./ui/layout')
test('pane dimensions always fit all seven presets, including narrow windows',()=>{
 for(const width of [850,1024,1320,1920])for(const height of [570,768,940]){
  for(const side of [0,158,215,900]){
   const w=width-(side?geometry.sidebar(width,side):0),h=height-78
   for(let layout=0;layout<=6;layout++)for(const ratio of [0,0.25,0.5,0.75,1]){
    const {panes,handles}=geometry.compute(layout,w,h,{x:ratio,y:1-ratio,bottom:1-ratio})
    assert.equal(panes.length,[1,2,2,3,3,3,4][layout])
    assert.equal(panes.reduce((a,b)=>a+b.width*b.height,0),w*h)
    assert.equal(handles.length,panes.length-1)
    for(const {vertical,track} of handles){
     const edge=vertical?track.left+track.width/2:track.top+track.height/2
     assert.equal(vertical?track.width:track.height,8)
     assert(panes.some(p=>(vertical?p.left+p.width:p.top+p.height)===edge))
     assert(panes.some(p=>(vertical?p.left:p.top)===edge))
    }
    for(const p of panes){
     assert.ok(p.width>=268&&p.height>=166)
     assert.ok(p.left>=0&&p.top>=0&&p.left+p.width<=w&&p.top+p.height<=h)
     for(const q of panes)if(p!==q)assert.ok(p.left>=q.left+q.width||p.top>=q.top+q.height||q.left>=p.left+p.width||q.top>=p.top+p.height)
    }
   }
  }
 }
})
test('keyboard focus follows pane boundaries and favors the largest overlap',()=>{
 const {panes}=geometry.compute(6,1100,750,{x:0.4,y:0.45,bottom:0.75})
 assert.equal(geometry.neighbor(panes,0,'ArrowRight'),1)
 assert.equal(geometry.neighbor(panes,0,'ArrowUp'),-1)
 assert.equal(geometry.neighbor(panes,1,'ArrowDown'),2)
 assert.equal(geometry.neighbor(panes,3,'ArrowUp'),1)
})
test('geometry migrates old workspaces, validates ratios and saves each layout',()=>{
 const v=require('./security').initialWorkspace('pc')
 delete v.geometry
 assert.equal(workspace(v).geometry.side,215)
 v.geometry={side:Infinity,splits:{3:{x:0.6},6:{x:NaN,bottom:2,y:'large'}}}
 const g=workspace(v).geometry
 assert.equal(g.side,215)
 assert.equal(g.splits[3].x,0.6)
 assert.deepEqual(g.splits[6],{x:0.5,y:0.5,bottom:0.99})
 assert.deepEqual(workspace({...v,geometry:g}).geometry,g)
})

const todos=require('./ui/todo-model')
const reminder={id:'task-1',title:'Review changes',date:'2026-12-16',time:'09:30',done:false,group:''}
test('new checklist is empty and independent of terminal settings',()=>{
 assert.deepEqual(todos.validate(todos.fresh()),{items:[],groups:[],preset:'simple'})
})
test('local reminders validate dates and times',()=>{
 for(const bad of [{time:'29:00'},{time:'09:99'},{date:'2026-02-29'},{date:''},{title:'  '}])assert.throws(()=>todos.validate({...todos.fresh(),items:[{...reminder,...bad}]}))
 assert.equal(todos.due(reminder),new Date(2026,11,16,9,30).getTime())
 assert.ok(todos.overdue(reminder,new Date(2026,11,16,10)))
 assert.ok(!todos.overdue({...reminder,done:true},new Date(2026,11,16,10)))
 assert.equal(todos.due({...reminder,time:''}),null)
})
test('horizons roll over at local midnight and honor week boundaries',()=>{
 const list={groups:todos.defaults('plan')}
 const dates=['2026-12-16','2026-12-17','2026-12-20','2026-12-21','2027-01-01']
 const classify=(date,now)=>todos.groupFor({...reminder,date},list,now)
 assert.deepEqual(dates.map(d=>classify(d,new Date(2026,11,16))),['plan-0','plan-1','plan-2','plan-3','plan-5'])
 assert.equal(classify('2026-12-16',new Date(2026,9,1)),'plan-4')
 assert.equal(classify('2027-01-01',new Date(2026,11,31)),'plan-1')
 assert.equal(classify('2026-12-16',new Date(2026,11,17)),'plan-0')
})
test('weekday names can be customized, manual grouping wins, removal keeps tasks',()=>{
 const groups=todos.defaults('days').reverse()
 assert.equal(todos.groupFor(reminder,{groups}),'days-2')
 const item={...reminder,group:'days-0'}
 assert.equal(todos.groupFor(item,{groups}),'days-0')
 const clean=todos.validate({...todos.fresh(),items:[item]})
 assert.deepEqual(clean.items,[reminder])
})
test('saved SSH settings are opt-in, scoped to Orbit profiles and project no private state',async t=>{
 const fs=require('node:fs'),path=require('node:path'),saved=require('./saved-devices.cjs')
 const dir=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'orbit-devices-'))
 t.after(()=>fs.rmSync(dir,{recursive:true,force:true}))
 const current=path.join(dir,'Orbit Agents Alpha 8')
 const write=(name,data)=>{
  const folder=path.join(dir,name)
  fs.mkdirSync(folder,{recursive:true})
  fs.writeFileSync(path.join(folder,'workspace.json'),typeof data==='string'?data:JSON.stringify(data))
 }
 const blank=require('./security').initialWorkspace('pc')
 const pair={hosts:{mac:base.host,pc:'user@pc.local'},keys:{mac:key+' comment',pc:key},reopen:[{token:'not-for-import'}]}
 write('Orbit',pair)
 write('Other app', {...pair,hosts:{mac:'user@another.local'}})
 write('Orbit Agents Alpha 2','{')
 write('Orbit Agents Alpha 3',{hosts:{mac:'malformed'},keys:{mac:key}})
 write('Orbit Agents Alpha 4',{hosts:{mac:base.host},keys:{mac:'invalid'}})
 write('Orbit Agents Alpha 8',{...pair,hosts:{mac:'user@self.local'}})
 const expected={source:'Orbit',host:base.host,key,fingerprint:hostKey(key).fingerprint}
 assert.deepEqual(await saved(dir,current,'pc',blank),[expected])
 assert.deepEqual(await saved(dir,current,'mac',blank),[{...expected,host:'user@pc.local'}])
 assert.deepEqual(await saved(dir,path.join(dir,'fixture'),'pc',blank),[])
 assert.deepEqual(await saved(dir,path.join(dir,'other','Orbit'),'pc',blank),[])
 assert.deepEqual(await saved(dir,current,'pc',{...blank,hosts:{mac:base.host}}),[])
 assert.deepEqual(await saved(dir,current,'pc',{...blank,keys:{mac:key}}),[])
 write('Orbit Agents Alpha 5',pair)
 const alternate=key.slice(0,-1)+'E'
 write('Orbit Agents Alpha 6',{...pair,keys:{mac:alternate}})
 const candidates=await saved(dir,current,'pc',blank)
 assert.equal(candidates.length,2)
 assert.deepEqual(new Set(candidates.map(x=>x.key)),new Set([key,alternate]))
 assert.equal(blank.hosts.mac,'')
})
test('task tabs retain only the validated association and use separate tmux identities',()=>{
 const {initialWorkspace}=require('./security'),{target}=require('./recovery')
 const state=initialWorkspace('mac')
 state.hosts.mac=base.host;state.keys.mac=key
 const child={...state.projects[0],id:'task-profile',claude:true,assignment:{task:'todo-one',source:'terminal',mode:'claude',extra:'discard'}}
 state.projects.push(child)
 const saved=workspace(JSON.parse(JSON.stringify(state)))
 assert.deepEqual(saved.projects[1].assignment,{task:'todo-one',source:'terminal',mode:'claude'})
 const ssh=id=>launch(target(saved,id,'codex','pc'),'pc')[1].at(-1)
 assert.notEqual(ssh('terminal'),ssh(child.id))
 assert.match(ssh(child.id),/tmux -u new-session/)
 for(const assignment of [null,{...child.assignment,mode:'shell'},{...child.assignment,task:'a b'},{...child.assignment,source:child.id}]){
  assert.throws(()=>workspace({...state,projects:[state.projects[0],{...child,assignment}]}))
 }
 assert.throws(()=>workspace({...state,projects:[...state.projects,{...child,id:'duplicate'}]}))
})

test('terminal worktrees branch at the committed revision, preserve dirty files and handle nested folders',t=>{
 const fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process')
 const {randomUUID}=require('node:crypto'),helper=require('./terminal-tree.cjs')
 const dir=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'orbit-task-checkout-'))
 t.after(()=>fs.rmSync(dir,{recursive:true,force:true}))
 const repo=path.join(dir,"test's repo"),nested=path.join(repo,'mobile'),storage=path.join(dir,'private trees')
 fs.mkdirSync(nested,{recursive:true})
 const file=path.join(nested,'app.txt')
 const git=(cwd,...args)=>cp.execFileSync('git',args,{cwd,encoding:'utf8',windowsHide:true}).trim()
 git(repo,'init','-q')
 assert.throws(()=>helper.createTree(nested,randomUUID(),storage),/commit/)
 fs.writeFileSync(file,'base')
 git(repo,'add','.')
 git(repo,'-c','user.name=Test','-c','user.email=test@example.invalid','-c','commit.gpgsign=false','commit','-qm','base')
 fs.writeFileSync(file,'preserve me')
 const id=randomUUID()
 const result=helper.createTree(nested,id,storage)
 assert.equal(git(result.dir,'branch','--show-current'),'orbit/task-'+id)
 assert.equal(git(result.dir,'rev-parse','HEAD'),git(repo,'rev-parse','HEAD'))
 assert.equal(fs.readFileSync(path.join(result.dir,'app.txt'),'utf8'),'base')
 assert.equal(fs.readFileSync(file,'utf8'),'preserve me')
 assert.throws(()=>helper.createTree(nested,id,storage),/already exists/)
 assert.throws(()=>helper.createTree(nested,'../invalid',storage),/Invalid/)
 assert.throws(()=>helper.createTree(nested,randomUUID(),path.join(repo,'trees')),/outside/)
 const cmd=helper.command()
 assert(!cmd.mac.includes(repo)&&!cmd.windows.includes(repo))
 new Function(cmd.windows.slice('node.exe -e "'.length,-1))
})
test('task worktree IPC binds to the saved folder, requires approval and ignores renderer paths',async t=>{
 const fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process')
 const folder=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'orbit-terminal-tree-'))
 const state=require('./security').initialWorkspace('pc')
 const dir=state.projects[0].dir=path.join(folder,'example')
 const home=path.join(folder,'account')
 fs.mkdirSync(dir);fs.mkdirSync(home)
 const env={...process.env,HOME:home,USERPROFILE:home}
 assert.equal(cp.execFileSync(process.execPath,['-p','require("os").homedir()'],{env,encoding:'utf8'}).trim(),home)
 const git=(...args)=>cp.execFileSync('git',args,{cwd:dir,windowsHide:true,encoding:'utf8'}).trim()
 git('init','-q')
 git('-c','user.name=Orbit','-c','user.email=test@example.invalid','-c','commit.gpgsign=false','commit','--allow-empty','-qm','fixture')
 const data=require('./ui/todo-model').fresh()
 data.items=[{id:'work',title:'Example',done:false,date:'',time:'',group:''}]
 fs.writeFileSync(path.join(folder,'reminders.json'),JSON.stringify(data))
 let approve=false
 const handlers={},db=require('./hub')({folder,state:()=>state,local:'pc',available:()=>false,handle:(key,fn)=>handlers[key]=fn,confirmAction:async()=>approve})
 t.after(()=>{db.close();fs.rmSync(folder,{recursive:true,force:true,maxRetries:3})})
 const q={action:'terminalTree',project:'terminal',task:'work',dir:'ignored',branch:'ignored'}
 await assert.rejects(handlers.agent({...q,project:'invalid'}))
 await assert.rejects(handlers.agent({...q,task:'other'}))
 assert.equal(await handlers.agent(q),null)
 assert.equal(git('worktree','list','--porcelain').split('worktree ').length,2)
 approve=true
 const prior={HOME:process.env.HOME,USERPROFILE:process.env.USERPROFILE}
 try{
  process.env.HOME=process.env.USERPROFILE=home
  const result=await handlers.agent(q)
  assert(result.dir.startsWith(fs.realpathSync(home)+path.sep))
  assert.match(result.branch,/^orbit\/task-[a-f0-9-]+$/)
  assert.equal(git('worktree','list','--porcelain').split('worktree ').length,3)
 }finally{
  for(const [key,value] of Object.entries(prior))if(value===undefined)delete process.env[key];else process.env[key]=value
 }
})
