// Node 24 + FFmpeg. Run from site root. No network. No microphone, speaker or RTC hardware.
// node tools/test_audio_answer.mjs /path/to/Dicta.gguf /path/to/zipformer /path/to/noa
// Provide original Zipformer decoder, encoder, joiner and tokens plus piper.onnx and renikud.onnx.
// The browser controller, endpointer and all three models are real. Capture the rendered samples
// at the output instead of using a speaker. Transcribe the captured audio as an independent check.
import {execFileSync} from 'node:child_process'
import {build} from '../public/asr/core.js'
import {initVoice} from '../public/tts/voice.js'
import '../public/duplex.js'
import '../public/knowledge.js'
import '../public/conversation.js'
import '../public/hints.js'
import fs from 'node:fs'
import {resolveObjectURL} from 'node:buffer'
import {Worker} from 'node:worker_threads'
import {pathToFileURL,fileURLToPath} from 'node:url'
import {strict as assert} from 'node:assert'
import path from 'node:path'
const file=process.argv[2]

const asr=process.argv[3],tts=process.argv[4]
assert(file&&asr&&tts)
const r=await build(()=>{},async url=>{const name=url.split('/').pop()
  return new Response(fs.readFileSync(name==='asr.wasm'?'public/asr/prebuilt/asr.wasm':path.join(asr,name)))})
globalThis.GenieSpeak=await initVoice(k=>fs.readFileSync(k==='wasm'?'public/tts/ort-wasm-simd-threaded.wasm':path.join(tts,k==='lang'?'renikud.onnx':'piper.onnx')),()=>{})
const moduleURL=pathToFileURL(path.resolve('public/dicta/cpu-model.mjs'))
const compatible=process.argv.includes('--compat')
if(compatible)Object.defineProperty(WebAssembly,'Suspending',{value:undefined})
globalThis.document={baseURI:'https://test.invalid/'}
globalThis.window=globalThis
globalThis.Worker=class{
 constructor(url){
  this.ready=resolveObjectURL(url).text().then(code=>{
   const setup=`
const {parentPort}=require('node:worker_threads')
globalThis.self=globalThis
globalThis.location={href:'https://test.invalid/worker.js'}
globalThis.postMessage=(msg,transfer)=>parentPort.postMessage(msg,transfer)
globalThis.onmessage=undefined
globalThis.addEventListener=(event,f)=>{if(event==='message')parentPort.on('message',data=>f({data}))}
globalThis.fetch=async()=>{throw Error('Unexpected fetch inside worker')}
globalThis.importScripts=()=>{}
globalThis.process=undefined
parentPort.on('message',data=>globalThis.onmessage?.({data}))
`
   this.w=new Worker(setup+code,{eval:true})
   this.w.on('message',data=>this.onmessage?.({data}))
   this.w.on('error',e=>{console.error(e.message);process.exit(1)})
  })
 }
 postMessage(m,t){this.ready.then(()=>this.w.postMessage(m,t))}
 terminate(){this.w?.terminate()}
}
let engineName='',modelReads=0
globalThis.fetch=async url=>{
 if (url.startsWith('file:') && url.endsWith('.wasm')){
  engineName=path.basename(fileURLToPath(url))
  return new Response(await fs.openAsBlob(fileURLToPath(url)),{headers:{'Content-Type':'application/wasm'}})
 }
 assert(url.endsWith('/dictalm-1.7b-q4km.gguf')&&modelReads++===0)
 return new Response(await fs.openAsBlob(file))
}
await import(moduleURL.href)
const start=performance.now()
const m=globalThis.DictaModel
assert(await m.availability())
await m.load()
console.log(engineName,'validated and loaded',Math.round(performance.now()-start),'ms')
if(compatible)assert.equal(engineName,'compat.wasm')

function decode(data,rate=24000){
 const f32=typeof data!=='string'
 const b=execFileSync('ffmpeg',['-nostdin','-v','error',...(f32?['-f','f32le','-ar','22050','-ac','1']:[]),'-i',f32?'pipe:0':data,'-ar',String(rate),'-ac','1','-f','f32le','pipe:1'],{input:f32?Buffer.from(data.buffer):undefined,maxBuffer:8*1024*1024})
 return new Float32Array(b.buffer,b.byteOffset,b.length/4)
}
try{
 const t=performance.now()
 await m.prepare?.(GenieCall.systemPrompt('auto'))
 console.log('Startup warm-up time',Math.round(performance.now()-t),'ms')
 for(const key of ['ctx2-m','keys-noa-f','here-adam-m']){
  const rows=[],render=[],metrics=[],notes=[]
  const ctx={state:'running',destination:{},createBuffer:(one,n,rate)=>{assert.equal(rate,22050);const pcm=new Float32Array(n);render.push(pcm);return {getChannelData:()=>pcm,duration:n/rate}},
   createBufferSource:()=>({connect(){},disconnect(){},playbackRate:{},stop(){},start(){queueMicrotask(()=>this.onended?.())}})}
  const ui={turn(role,text){const row={role,text};rows.push(row);return row},append(row,s){row.text+=s},note(t){notes.push(t)},measured(ms,duration){metrics.push([ms,duration])},ready(){},interim(){},activity(){},fail(msg){throw Error(msg)}}
  const c=new GenieCall.Local(ui,{level:62,dynamic:true,address:'auto',timing:'medium',deviceVoice:'neural'},m,r)
  await c.connect(null,ctx)
  const ear=new GenieCall.Ear((data,end)=>c.consume(data,end),700)
  const data=decode('public/he/'+key+'.mp3'),pcm=new Float32Array(data.length+48480)
  pcm.set(data,12000)
  for(let i=0;i<data.length+48000;i+=480)ear.frame(pcm.subarray(i,i+480))
  if(ear.active)c.consume(new Float32Array(),true)
  await c.tasks
  const until=performance.now()+110000
  while(c.busy&&performance.now()<until)await new Promise(res=>setTimeout(res,25))
  const heard=render.map(x=>r.transcribe(decode(x,16000))).join(' ')
  console.log({key,rows,notes,metrics,heard})
  assert(!c.busy&&rows.length>=2&&render.length>0&&metrics.length&&heard.trim())
  assert(render.every(x=>x.every(Number.isFinite)))
  c.close();r.reset()
 }
}finally{await m.dispose();r.dispose();await GenieSpeak.release()}
