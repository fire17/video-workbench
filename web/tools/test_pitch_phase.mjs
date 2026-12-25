// Test sensitivity to pitch (duration preserved) and pre-roll after VAD.
// Node 24. Needs an ffmpeg with rubberband. Does not download any assets.
// node tools/test_pitch_phase.mjs ASR_DIR OUT_JSON DEV_DIR FIRST_DIR SECOND_DIR [CONTROL_DIR]
import {readFileSync as read,writeFileSync as write} from 'node:fs'
import {resolve,join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {execFileSync} from 'node:child_process'
import {strict as assert} from 'node:assert'
const [weights,out,...dirs]=process.argv.slice(2)
assert(weights&&out&&dirs.length>=3)
const load=p=>import(pathToFileURL(resolve(p)))
const {build}=await load('public/asr/core.js')
const net=await build(()=>{},async url=>{const name=url.split('/').pop();return new Response(read(name==='asr.wasm'?'public/asr/prebuilt/asr.wasm':join(weights,name)))})
const keep=[
 'jp0 jp1 jp2 jp3 jp5 jp6 jp9 jp13 jp14 fact0 fact1 fact2 fact3 fact5 fact6 fact9 fact11 mem2',
 'h01 h03 h06 h07 h08 h25 h27 h28 h11 h12 h13 h17',
 'b01 b03 b04 b05 b06 b07 b08 b11 b12 b16 b24 b30'
].map(x=>x.split(' '))
function pitch(buf,ratio){
 const opts=['-nostdin','-v','error','-f','f32le','-ac','1','-ar','24000','-i','pipe:0']
 if(ratio!==1)opts.push('-af','rubberband=tempo=1:pitch='+ratio)
 opts.push('-ar','16000','-ac','1','-f','f32le','pipe:1')
 const b=execFileSync('ffmpeg',opts,{input:buf,maxBuffer:5000000})
 return new Float32Array(b.buffer,b.byteOffset,b.length/4)
}
const samples=[]
for(const [set,d] of dirs.entries())for(const row of JSON.parse(read(join(d,'corpus.json')))){
 if(set<keep.length&&!keep[set].includes(row[0]))continue
 if(process.env.PHASE_FILTER_IDS&&!process.env.PHASE_FILTER_IDS.split(',').includes(row[0]))continue
 samples.push([set,d,...row])
}
const results=[]
for(const [set,d,id,group,source,keyword,target] of samples){
 const bytes=read(join(d,id+'.f32'))
 for(const ratio of [1,.92,1.08]){
   const x=pitch(bytes,ratio)
   for(const leadMs of [0,200,400,600]){
     const pcm=new Float32Array(x.length+16*(leadMs+440))
     pcm.set(x,16*leadMs)
     const t=performance.now()
     const transcript=net.transcribe(pcm)
     const asrMs=Math.round(performance.now()-t)
     results.push({id,set,source,keyword,target,ratio,leadMs,transcript,asrMs})
   }
 }
 write(out,JSON.stringify(results,null,1))
 console.log(id,results.length)
}
net.dispose()
