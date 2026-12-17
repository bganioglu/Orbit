import { spawn } from 'node:child_process'
import { mkdtempSync, readFileSync, existsSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { tmpdir } from 'node:os'
import { setTimeout as sleep } from 'node:timers/promises'
import assert from 'node:assert/strict'

const profile = mkdtempSync(join(tmpdir(), 'orbit-check-'))
const child = spawn(resolve(process.argv[2]), ['--user-data-dir=' + profile], {stdio:'inherit'})
const file = join(profile, 'workspace.json')
try {
  for (let n=0; n<60 && !existsSync(file) && child.exitCode===null; n++) await sleep(500)
  await sleep(1500)
  assert.equal(child.exitCode, null, 'Packaged application exited')
  assert.equal(child.signalCode, null, 'Packaged application crashed')
  const state = JSON.parse(readFileSync(file,'utf8'))
  assert.equal(state.active, 'terminal')
  assert.equal(state.projects.length, 1)
  assert.equal(state.projects[0].device, process.platform==='darwin'?'mac':'pc')
  console.log('Fresh Orbit window initialized successfully')
} finally {
  child.kill()
}
