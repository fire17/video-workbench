// Inspect the delivered, lossy stereo mix, not the controller's captions.
// Recover playback using the specified stereo matrix before checking levels.
import {execFileSync} from 'node:child_process'
import fs from 'node:fs'
import assert from 'node:assert/strict'
import {build} from '../public/asr/core.js'
import path from 'node:path'
const dir=process.argv[2],file=process.argv[3]||'public/trial/stream.mp3',report=process.argv[4]||'public/trial/trace.json'
const r=await build(()=>{},async u=>{const n=u.split('/').pop();return new Response(fs.readFileSync(n==='asr.wasm'?'public/asr/prebuilt/asr.wasm':path.join(dir,n)))})
const {events,finished,gaps}=JSON.parse(fs.readFileSync(report))
const pcm=execFileSync('ffmpeg',['-nostdin','-v','error','-i',file,'-ar','16000','-ac','2','-f','f32le','pipe:1'],{maxBuffer:8e6})
const s=new Float32Array(pcm.buffer,pcm.byteOffset,pcm.length/4)
const far=Float32Array.from({length:s.length/2},(_,i)=>(.85*s[2*i+1]-.49*s[2*i])/(.85*.85-.49*.49))
assert(finished&&gaps.length===5)
const inputs=events.filter(e=>e.type==='input')
const stop=events.find(x=>x.type==='cut'||x.type==='cancelBetween')
assert(stop&&inputs[4].ms<stop.ms)
assert(!events.some(x=>x.type==='unhandled'))
for(const [i,input] of inputs.entries()){
 if(i===4)continue
 const part=events.filter(e=>e.ms>=input.ms&&e.ms<(inputs[i+1]?.ms||Infinity))
 const on=part.find(e=>e.type==='audible'),off=part.find(e=>e.type==='ended')||stop
 const block=far.slice(on.ms*16,off.ms*16)
 const peak=Math.max(...block.map(Math.abs))
 assert(peak>.04,'silent clip')
 const audio=new Float32Array(6400+block.length)
 audio.set(block,6400)
 console.log(i+1,'peak',peak.toFixed(3),'automatic re-transcription:',r.transcribe(audio))
}
const gap=far.slice((stop.ms+150)*16,(inputs[5].ms-50)*16)
const rms=Math.sqrt(gap.reduce((s,v)=>s+v*v,0)/gap.length)
assert(rms<.02)
console.log('PASS 5 audible replies. Post-cancellation playback RMS',rms.toFixed(5),'for',gap.length/16,'ms. Not a phonetic quality rating.')
r.dispose()
