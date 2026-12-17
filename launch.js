const win = process.platform === 'win32'
const path = require('node:path')
const os = require('node:os')
const fs = require('node:fs')
const quote = s => "'" + s.replaceAll("'", "'\\''") + "'"
const {check,destination,hostKey}=require('./security')
const system=path.join(process.env.SystemRoot||'C:\\Windows','System32')
// The Windows Store desktop bundle lacks the standalone CLI daemon package.
function codexArgs(binary){
  return /[\\/]WindowsApps[\\/]OpenAI\.Codex_[^\\/]+[\\/]app[\\/]resources[\\/]codex\.exe$/i.test(binary)?['--no-daemon']:[]
}
function launch(p, local, home=os.homedir(), dataDir){
  check(['shell','claude','codex'].includes(p.mode)&&['pc','mac'].includes(p.device),'Invalid launch request')
  const {uuid}=require('./recovery')
  check(!p.token||uuid(p.token),'Invalid session token')
  const flags=p.mode==='claude'&&p.token?[p.resume?'--resume':'--session-id',p.token]:[]
  const tool=p.mode==='codex'?'codex':'claude'
  const claude=tool==='codex'?tool:['claude',...flags].join(' ')
  const cwd=p.dir?.trim() || '~'
  if(/[\x00-\x1f]/.test(cwd)) throw Error('Invalid folder')
  if(p.device===local){
    const dir=cwd==='~'?home:cwd.startsWith('~/')?path.join(home,cwd.slice(2)):cwd
    if(!path.isAbsolute(dir)||!fs.statSync(dir,{throwIfNoEntry:false})?.isDirectory()) throw Error('Choose an existing project folder.')
    if(!win&&p.persist){
      if(!/^[a-z0-9-]+$/i.test(p.id)) throw Error('Invalid session ID')
      return ['tmux',['-u','new-session','-A','-s','orbit-'+p.id,...(p.mode==='shell'?[]:[claude])],dir]
    }
    if(p.mode==='shell')return [win?path.join(system,'WindowsPowerShell','v1.0','powershell.exe'):'/bin/zsh',win?['-NoLogo','-NoProfile']:['-l'],dir]
    const exe=path.join(home,'.local','bin',win?tool+'.exe':tool)
    const binary=[exe,require('./provider.cjs').executable(tool),...(win?[]:['/opt/homebrew/bin/'+tool,'/usr/local/bin/'+tool]),...(process.env.PATH||'').split(path.delimiter).filter(d=>path.isAbsolute(d)).map(d=>path.join(d,tool+(win?'.exe':'')))].find(f=>f&&fs.existsSync(f))
    check(binary,'Install '+tool+' on your PATH or use Shell.')
    return [binary,tool==='codex'?codexArgs(binary):flags,dir]
  }
  const target=p.host
  const hostname=destination(target)
  const {key}=hostKey(p.key)
  const file='orbit-'+require('crypto').createHash('sha256').update(hostname+' '+key).digest('hex')+'.hosts'
  const args=['-F','none','-tt','-a','-x']
  if(p.automatic)args.push('-o','BatchMode=yes')
  for(const option of ['ServerAliveInterval=15','ServerAliveCountMax=3','StrictHostKeyChecking=yes','HostKeyAlgorithms=ssh-ed25519',
    'UserKnownHostsFile='+file,'GlobalKnownHostsFile=none','UpdateHostKeys=no',
    'PreferredAuthentications=publickey','PasswordAuthentication=no','KbdInteractiveAuthentication=no',
    'ClearAllForwardings=yes','PermitLocalCommand=no','ConnectTimeout=10','EscapeChar=none']){
    args.push('-o',option)
  }
  args.push(target)
  if(p.device==='mac'){
    const folder=cwd==='~'?'"$HOME"':cwd.startsWith('~/')?'"$HOME"/'+quote(cwd.slice(2)):quote(cwd)
    let run=p.mode==='shell'?'exec "$SHELL" -l':'exec '+claude
    if(p.persist||p.autoMux){
      if(!/^[a-z0-9-]+$/i.test(p.id)) throw Error('Invalid session ID')
      check(!p.autoMux||/^[a-f0-9]{64}$/.test(p.signature),'Missing profile signature')
      const name='orbit-'+(p.autoMux?p.signature.slice(0,24):p.id)
      // SSH may omit locale variables. Without -u tmux replaces Unicode with underscores.
      const mux='exec tmux -u new-session -A -s '+name+(p.mode==='shell'?'':' '+quote(claude))
      run=p.autoMux?'if command -v tmux >/dev/null 2>&1; then '+mux+'; else '+run+'; fi':mux
    }
    args.push("echo 'Orbit connected'; "+'export PATH="$HOME/.local/bin:/opt/homebrew/bin:/usr/local/bin:$PATH"; cd -- '+folder+' && '+run)
  }else{
    const folder=cwd==='~'?'$HOME':"'"+cwd.replaceAll("'","''")+"'"
    const cmd="[Console]::WriteLine('Orbit connected'); Set-Location -ErrorAction Stop -LiteralPath "+folder+"; "+(p.mode==='shell'?'':'& '+claude)
    args.push('powershell.exe -NoLogo '+(p.mode==='shell'?'-NoExit ':'')+'-EncodedCommand '+Buffer.from(cmd,'utf16le').toString('base64'))
  }
  return [win?path.join(system,'OpenSSH','ssh.exe'):'/usr/bin/ssh',args,dataDir,{file,entry:hostname+' '+key+'\n'}]
}
module.exports=launch
module.exports.codexArgs=codexArgs
