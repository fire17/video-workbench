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
globalThis.crossOriginIsolated=process.argv.includes('--threads')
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
const fs=require('node:fs')
globalThis.fetch=async (u)=>{
  const url=String(u).replace('https://test.invalid/wllama.wasm',${JSON.stringify(new URL('wllama.wasm',moduleURL).href)})
  if(url.startsWith('file:')&&url.endsWith('wllama.wasm'))return new Response(fs.readFileSync(new URL(url)),{headers:{'Content-Type':'application/wasm'}})
  throw Error('Unexpected fetch inside worker')
}
globalThis.importScripts=()=>{}
globalThis.WorkerGlobalScope=class{}
globalThis.Worker=class{
 constructor(url,opts){
  this.ready=require('node:buffer').resolveObjectURL(url).text().then(src=>{
   const init=[
    'const {parentPort:parentShimPort}=require("node:worker_threads")',
    'globalThis.self=globalThis',
    'globalThis.WorkerGlobalScope=class{}',
    'globalThis.name="em-pthread"',
    'globalThis.location={href:"https://test.invalid/pthread.js"}',
    'globalThis.postMessage=(m,t)=>parentShimPort.postMessage(m,t)',
    'globalThis.process=undefined',
    'globalThis.importScripts=()=>{}',
    'globalThis.addEventListener=(event,f)=>{if(event==="message")parentShimPort.on("message",data=>f({data}))}',
    'parentShimPort.on("message",data=>globalThis.onmessage?.({data}))'
   ].join(';')+';'
   const Worker=require('node:worker_threads').Worker
   this.w=new Worker(init+src,{eval:true})
   this.w.on('message',data=>this.onmessage?.({data}))
   this.w.on('error',err=>{console.error(err.message);throw err})
  })
 }
 postMessage(m,t){if(this.w)this.w.postMessage(m,t);else this.ready.then(()=>this.w.postMessage(m,t))}
 terminate(){this.ready.then(()=>this.w.terminate())}
}
globalThis.process=undefined
parentPort.on('message',data=>globalThis.onmessage?.({data}))
`
   this.w=new Worker(setup+code.replaceAll(new URL('wllama.wasm',moduleURL).href,'https://test.invalid/wllama.wasm'),{eval:true})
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
 assert(url.endsWith('.gguf')&&modelReads++===0)
 return new Response(await fs.openAsBlob(file))
}
const original=await fs.openAsBlob(file)
Object.defineProperty(navigator,'storage',{configurable:true,value:{getDirectory:async()=>({getFileHandle:async()=>({getFile:async()=>original})})}})
await import(moduleURL.href)
const start=performance.now()
const m=globalThis.PhoneModel||globalThis.DictaModel||globalThis.CpuModel
assert(await m.availability())
await m.load()
console.log(JSON.stringify({type:'load',engine:engineName||'wllama.wasm',ms:Math.round(performance.now()-start)}))
if(compatible)assert.equal(engineName,'compat.wasm')

export {m}
