'use strict'
// The helper is also sent to a remote Node process. Only JSON on stdin
// contains the approved project path. No task text enters the command.
function createTree(dir,id,storage){
 const path=require('node:path'),fs=require('node:fs'),os=require('node:os'),cp=require('node:child_process');
 const home=os.homedir(),win=process.platform==='win32';
 const check=(ok,msg)=>{if(!ok)throw Error(msg)};
 check(typeof id==='string'&&id.length===36&&!/[^a-f0-9-]/.test(id),'Invalid worktree ID');
 if(dir.startsWith('~/'))dir=path.join(home,dir.slice(2));
 check(path.isAbsolute(dir),'Select a Git project folder');
 const project=fs.realpathSync(dir);
 check(project!==home&&project!==path.parse(project).root,'Select a specific project folder');
 const env={...process.env,GIT_TERMINAL_PROMPT:'0'};
 for(const name of Object.keys(env))if(/^GIT_(DIR|WORK_TREE|INDEX|OBJECT|COMMON|CONFIG)/.test(name))delete env[name];
 const git=(...args)=>cp.execFileSync('git',['-c','core.longpaths=true','-c','core.hooksPath='+os.devNull,'-c','core.fsmonitor=false','-c','submodule.recurse=false',...args],
  {cwd:project,env,stdio:['ignore','pipe','pipe'],encoding:'utf8',timeout:120000,windowsHide:true}).trimEnd();
 let root,base;
 try{
  root=fs.realpathSync(git('rev-parse','--show-toplevel'));
  base=git('rev-parse','--verify','HEAD');
 }catch{throw Error('Choose a trusted Git repository with a commit or turn off Separate Git worktree.')};
 const sub=path.relative(root,project);
 check(!path.isAbsolute(sub)&&!sub.startsWith('..'),'Project is outside the checkout');
 if(sub){
  let kind;
  try{kind=git('cat-file','-t',base+':'+sub.split(path.sep).join('/'))}catch{}
  check(kind==='tree','Choose a folder already committed to Git');
 }
 const parent=storage||path.join(home,...(win?['AppData','Local']:['Library','Application Support']),'OrbitWorktrees');
 const relative=path.relative(root,parent);
 check(path.isAbsolute(relative)||relative==='..'||relative.startsWith('..'+path.sep),'Worktree storage must be outside the source repository');
 fs.mkdirSync(parent,{recursive:true,mode:448});
 check(fs.lstatSync(parent).isDirectory(),'Unexpected worktree storage location');
 const branch='orbit/task-'+id,dest=path.join(parent,id.slice(0,13));
 check(!fs.existsSync(dest),'Worktree already exists');
 try{git('worktree','add','-b',branch,'--',dest,base)}catch(e){if(String(e.stderr).includes('too big'))throw Error('Git needs a shorter repository path.');throw Error('Git could not create '+branch+'. Check worktree permissions and disk space.')};
 const actual=fs.realpathSync(path.join(dest,sub));
 check(actual===path.join(fs.realpathSync(dest),sub),'Unexpected checkout folder');
 return {dir:actual,branch,base};
}
function run(create){
 try{
  const input=JSON.parse(require('node:fs').readFileSync(0,'utf8'));
  process.stdout.write(JSON.stringify({v:1,value:create(input.dir,input.id)}));
 }catch(e){process.stdout.write(JSON.stringify({v:1,error:e.message}));process.exitCode=1}
}
function command(){
 const source='('+run.toString()+')('+createTree.toString()+')'
 const windows=source.replace(/\r?\n\s*/g,' ')
 if(/["$\x60%]/.test(windows)||windows.length>7000)throw Error('Invalid worktree helper')
 return {source,windows:'node.exe -e "'+windows+'"',mac:'export PATH="$HOME/.local/bin:/opt/homebrew/bin:/usr/local/bin:$PATH"; cd "$HOME" || exit 1; exec node -e \''+source.replaceAll("'","'\\''")+"'"}
}
module.exports={createTree,command}
