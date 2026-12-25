import './unpack.mjs'
import {spawnSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
const run = (file, dir='web', args=[])=>{
  console.log('→',file)
  const cwd=fileURLToPath(new URL('../'+dir+'/',import.meta.url))
  const p=spawnSync(process.execPath,[file,...args],{cwd,stdio:'inherit'})
  if(p.error)throw p.error
  if(p.status!==0)process.exit(p.status||1)
}
run('scripts/test-server.mjs','.')
for(const test of ['test_session.cjs','test_gateway.mjs','test_call_controller.cjs',
  'test_boundary.mjs','test_reference.cjs','test-stream-cut.mjs',
  'test-dicta-cache.mjs','test-acceleration.mjs'])run('tools/'+test)
run('../tools/test_cache.cjs','web/public')
if(process.env.HE){
  run('tools/test_recording.mjs','web',[process.env.HE])
  run('tools/test_redecode.mjs','web',[process.env.HE])
}
if(process.env.NOA)run('tools/test_place_audio.mjs','web',[process.env.NOA])
console.log('All selected checks passed')
