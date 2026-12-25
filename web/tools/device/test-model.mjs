/** From web/ run node tools/device/test-model.mjs public
 * No browser, network or external dependency. Runtime smoke test through WASM setup,
 * then deterministic compatibility tests with a substitute completion provider.
 */
import fs from 'node:fs'
import vm from 'node:vm'
import crypto from 'node:crypto'
import assert from 'node:assert/strict'
import {pathToFileURL} from 'node:url'
import path from 'node:path'
const dist=process.argv[2]||'.'
const load=p=>fs.readFileSync(path.join(dist,p))
const sha256=b=>crypto.createHash('sha256').update(b).digest('hex')
const raw=load('vendor/webllm/qwen3.wasm')
assert.equal(sha256(raw),'b277797fff1240baaba6782b7ba671834f861022b9283c93fcb4bb7c06d0373d')
assert.equal(sha256(load('vendor/webllm/index.js')),'2655840c7eb90cd8b310a3e3394a91fae30d20012fd8274e9291d688e88325b5')
assert(WebAssembly.validate(raw))
const pkg=await import(pathToFileURL(path.resolve(dist,'vendor/webllm/index.js')).href)
const cfg=fs.readFileSync(new URL('model-config.json',import.meta.url))
const src=load('local-model.js').toString().replace("await import('./vendor/webllm/index.js')","await Promise.resolve({MLCEngine:globalThis.MLCEngine})")
const limits={maxBufferSize:268435456,maxStorageBufferBindingSize:134217728,maxComputeWorkgroupStorageSize:32768,maxStorageBuffersPerShaderStage:10}
let adapter={features:new Set(['shader-f16']),limits},inits=0,requests=[],stops=0,unloads=0,settings
let blocks=['<thi','nk>','internal','</thin','k>\n\n','  שלום','! מה',' נשמע?']
let tooLong=false
class Runtime{
 constructor(s){inits++;settings=s}
 async reload(id){assert.equal(id,'Qwen3-0.6B-q4f16_1-MLC');settings.initProgressCallback({progress:.5})}
 async interruptGenerate(){stops++}
 async unload(){unloads++}
 chat={completions:{async create(body){
  requests.push(body)
  if(tooLong){tooLong=false;throw Object.assign(new Error(),{name:'ContextWindowSizeExceededError'})}
  return (async function*(){for(let content of blocks){await new Promise(r=>setImmediate(r));yield {choices:[{delta:{content}}]}}})()
 }}}
}
const harness={MLCEngine:Runtime,crypto:globalThis.crypto,caches:{},navigator:{gpu:{requestAdapter:async()=>adapter}},document:{currentScript:{src:'https://example.org/genie/local-model.js'}},DOMException,URL,isSecureContext:true}
vm.runInNewContext(src,harness)
const m=harness.GenieModel
assert.equal(await m.availability(),true)
limits.maxStorageBuffersPerShaderStage=8
assert.equal(await m.availability(),false)
await assert.rejects(m.load())
limits.maxStorageBuffersPerShaderStage=10
const updates=[]
await Promise.all([m.load(s=>updates.push(s)),m.load()])
assert.equal(inits,1)
assert(updates.some(s=>s.includes('50%')))
const record=settings.appConfig.model_list[0]
assert.equal(record.model_lib,'https://example.org/genie/vendor/webllm/qwen3.wasm')
await pkg.verifyIntegrity(raw,record.integrity.model_lib,'memory:kernel')
await pkg.verifyIntegrity(cfg,record.integrity.config,'memory:config')
const real=new pkg.MLCEngine(settings)
globalThis.location={origin:'https://example.org'}
globalThis.__dirname=path.resolve(dist,"vendor/webllm")
const requestsRuntime=[]
globalThis.fetch=async u=>{
 const url=typeof u==='string'?u:u.url
 requestsRuntime.push(url)
 if(url===record.model_lib)return new Response(raw)
 if(url===record.model+'mlc-chat-config.json')return new Response(cfg)
 throw Error('Unexpected resource '+url)
}
const map=new Map();globalThis.caches={open:async()=>({match:async u=>map.get(u.url||u),put:async (u,r)=>map.set(u.url||u,r),add:async u=>map.set(u.url||u,await fetch(u))})}
await assert.rejects(real.reload(record.model_id),e=>{if(e.name!=='WebGPUNotAvailableError')throw e;return true})
assert.equal(requestsRuntime.length,2)
console.log('Real ESM and 6.56 MB WASM validated, real MLCEngine loaded the two pinned files and reached expected missing GPU boundary.')
const messages=[{role:'system',content:'ענה בעברית'},{role:'user',content:'הי'}]
let answer=''
await m.generate(messages,t=>answer+=t)
assert.equal(answer,'שלום! מה נשמע?')
assert.equal(requests[0].extra_body.enable_thinking,false)
assert.equal(requests[0].messages[0].content,messages[0].content)
const sequence=[...messages,{role:'assistant',content:'הי'},{role:'user',content:'ספר לי סיפור'}]
tooLong=true
await m.generate(sequence,()=>{})
assert.equal(requests.at(-1).messages.length,2)
assert.equal(requests.at(-1).messages.at(-1).content,'ספר לי סיפור')
let ctl=new AbortController(),count=0
await assert.rejects(m.generate(messages,()=>{count++;ctl.abort()},ctl.signal),{name:'AbortError'})
assert.equal(count,1)
assert.equal(stops,1)
const aborted=m.generate(sequence,()=>assert.fail())
const current=m.generate(messages,()=>{})
await assert.rejects(aborted,{name:'AbortError'})
await current
assert.equal(stops,2)
blocks=['<think>','secret']
await assert.rejects(m.generate(messages,()=>assert.fail()),/לא התקבלה/)
blocks=['hello']
const stop=m.generate(messages,()=>assert.fail())
await Promise.all([assert.rejects(stop,{name:'AbortError'}),m.dispose(),m.dispose()])
assert.equal(unloads,1)
await assert.rejects(m.generate(messages,()=>assert.fail()))
await m.load()
assert.equal(inits,2)
await m.dispose()
console.log('Simulated generation checks passed including GPU limits, progress, coalescing, Hebrew streaming, split control tags, context retry, abort, overlap, disposal and reload.')
