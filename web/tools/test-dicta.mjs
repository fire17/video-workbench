/* Run from repository root.
   node tools/test-dicta.mjs /path/to/dictalm-1.7b-q4km.gguf [public/dicta/cpu-model.mjs] [--compat]
   Use only a trusted local copy of the JS module. No network.
   This reproduces CPU text inference. Node doubles replace the worker transport
   and HTTP loader, not the GGUF weights, token generation or WASM kernels. */
import fs from 'node:fs'
import {resolveObjectURL} from 'node:buffer'
import {Worker} from 'node:worker_threads'
import {pathToFileURL,fileURLToPath} from 'node:url'
import {strict as assert} from 'node:assert'
import path from 'node:path'
const file=process.argv[2]
const moduleURL=pathToFileURL(path.resolve(process.argv[3]||'public/dicta/cpu-model.mjs'))
if (!file) throw Error('Supply a local dictalm-1.7b-q4km.gguf file')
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
const system={role:'system',content:'ענה למשפט הבא בעברית בלבד במשפט קצר וברור.'}
try{
 for(const q of ['מה השפה הרשמית של איטליה?','כמה זה שתיים ועוד שתיים?','באיזה צבע תפוז בשל?','מי כתב את הארי פוטר?']){
  let text='',first=0
  const start=performance.now()
  await m.generate([system,{role:'user',content:q}],delta=>{first||=performance.now()-start;text+=delta})
  assert(text.trim())
  console.log(JSON.stringify({q,text,first_ms:Math.round(first),total_ms:Math.round(performance.now()-start)}))
 }
 const controller=new AbortController()
 let deltas=0
 await assert.rejects(m.generate([system,{role:'user',content:'שלום'}],()=>{deltas++;controller.abort()},controller.signal),{name:'AbortError'})
 assert.equal(deltas,1)
 console.log('Stopped after one text delta')
}finally{await m.dispose()}
