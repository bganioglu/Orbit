'use strict'
// Run the same isolated harnesses against a freshly built, native ASAR.
// Source fixtures, synthetic credentials and test hooks stay outside the package.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const {spawnSync}=require('node:child_process'),asar=require('@electron/asar')
const root=path.resolve(__dirname,'..')
const build=path.join(root,'build','Orbit-'+process.platform+'-'+process.arch)
const archive=process.argv[2]?path.resolve(process.argv[2]):path.join(build,process.platform==='darwin'?'Orbit.app/Contents/Resources':'resources','app.asar')
assert.equal(path.basename(archive),'app.asar')
const manifest=JSON.parse(asar.extractFile(archive,'package.json'))
assert.equal(manifest.version,require('../package.json').version,'Rebuild before testing')
const files=asar.listPackage(archive).map(x=>x.replaceAll('\\','/').slice(1)).filter(f=>!f.startsWith('node_modules/')&&f!=='node_modules'&&f!=='ui')
for(const name of ['main.js','usage.cjs','ui/usage.js','saved-devices.cjs','hub.js','runner.cjs','workflows.cjs','schedule.cjs','handoffs.cjs','windows-host.cjs','ui/agents.js','ui/agents.css'])assert(files.includes(name),name)
for(const name of files){
 assert(!/(\.test\.|^packaging\/|fixture|^benchmarks|^docs\/)/i.test(name),'Unexpected packaged file '+name)
 if(name!=='package.json')assert(asar.extractFile(archive,name).equals(fs.readFileSync(path.join(root,name))),'Source mismatch '+name)
}
console.log('PASS: packaged application source matches '+manifest.version)
const exe=require('electron')
for(const [name,...args] of [['agent-flow'],['agent-flow','--continuity'],['activity'],['preview'],['panes'],['quality'],['devices'],['runner-setup'],['task-terminal'],['recovery-flow']]){
 const file=path.join(__dirname,name+'.cjs')
 const controller=name==='recovery-flow'
 const result=spawnSync(controller?process.execPath:exe,[file,...(controller?[exe]:args)],{stdio:'inherit',timeout:controller?140000:60000,windowsHide:true,env:{...process.env,ORBIT_TEST_ARCHIVE:archive}})
 if(result.error)throw result.error
 assert.equal(result.status,0,'Packaged '+name+' '+args.join(' '))
}
