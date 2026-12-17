'use strict'
const {createHash,randomUUID}=require('node:crypto')
const {validId}=require('./security')
function target(state,id,mode,local){
 const p=state.projects.find(x=>x.id===id)
 if(!p||!['shell','claude','codex'].includes(mode)||(mode==='claude'&&!p.claude))return
 const remote=p.device!==local
 const host=remote?state.hosts[p.device]:'',key=remote?state.keys[p.device]:''
 if(remote&&(!host||!key))return
 const autoMux=remote&&p.device==='mac'&&state.autoMux&&!p.persist
 const signature=createHash('sha256').update(JSON.stringify([id,local,p.device,mode,p.dir,p.persist,autoMux,host,key])).digest('hex')
 return {...p,mode,host,key,remote,signature,autoMux}
}
const uuid=v=>typeof v==='string'&&/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(v)
function plan(p){
 return {id:p.id,mode:p.mode,signature:p.signature,token:randomUUID()}
}
function matches(state,r,local){
 return !!(state.restore&&r&&validId(r.id)&&uuid(r.token)&&r.signature&&target(state,r.id,r.mode,local)?.signature===r.signature)
}
function outcome({code,remote,output='',attempt=0,elapsed=0}){
 if(!remote||code!==255)return {phase:'ended',message:code===0?'Session ended':'Exited with code '+code}
 const pause=message=>({phase:'paused',message})
 if(/host key verification failed|identification has changed|no matching host key|offending .* key/i.test(output))return pause('Host identity check failed. Verify the device key.')
 if(/permission denied|authentication failed|too many authentication|signing failed|load key .*invalid/i.test(output))return pause('SSH needs authentication. Reconnect to unlock your key.')
 if(/bad configuration|unknown option|bad owner|invalid format/i.test(output))return pause('Check your SSH configuration.')
 const index=elapsed>=60000?0:attempt
 return {phase:'waiting',attempt:index+1,delay:[2000,5000,10000,20000,40000,60000][Math.min(5,index)]}
}
module.exports={target,plan,matches,outcome,uuid}
