// node tools/test-acceleration.mjs public/dicta/phone-model.mjs
// Check actual JSPI binary imports, then exercise optional startup and CPU fallback
// with fake adapter limits and a mock worker. No result here measures GPU speed.
import {readFileSync} from 'node:fs'
import {strict as assert} from 'node:assert'
import {pathToFileURL} from 'node:url'
import {createHash} from 'node:crypto'
const file=pathToFileURL(process.argv[2]||'public/dicta/cpu-model.mjs')
const binary=readFileSync(new URL('wllama.wasm',file))
const imports=WebAssembly.Module.imports(new WebAssembly.Module(binary)).map(x=>x.name)
for(const symbol of ['emwgpuInstanceRequestAdapter','emwgpuAdapterRequestDevice','wgpuDeviceCreateComputePipeline','wgpuComputePassEncoderDispatchWorkgroups','wgpuQueueSubmit'])assert(imports.includes(symbol))
const fixture='דוגמה'.repeat(28)
const source=readFileSync(file,'utf8')
 .replace("import {Wllama} from './wllama.mjs'",'const Wllama=globalThis.Mock')
 .replace('./sha256.mjs',new URL('./sha256.mjs',file).href)
 .replaceAll('import.meta.url',JSON.stringify(file.href))
 .replace(/const bytes=\d+/, 'const bytes='+Buffer.byteLength(fixture))
 .replace(/const digest='\w+'/, "const digest='"+createHash('sha256').update(fixture).digest('hex')+"'")
let downloads=0,probes=0,mode,loads=[],probed=0,stopped=0
globalThis.Worker=class{}
const threads=[]
globalThis.fetch=async()=>{downloads++;return new Response(fixture)}
globalThis.Mock=class{
 constructor(){this.proxy={worker:{terminate:()=>{stopped++}}}}
 setCompat(){}
 async loadModel([blob],options){
  assert.equal(await blob.text(),fixture)
  loads.push(options.n_gpu_layers)
  threads.push(this.threads=options.n_threads)
  if(mode==='pthread-failure'&&options.n_threads===3)throw Error('Cannot instantiate pthread')
  if(!options.n_gpu_layers)return
  if(mode==='load')throw Error('No device')
  if(mode==='interrupt')queueMicrotask(()=>m.interrupt())
 }
 async createChatCompletion(params){
  assert.equal(params.max_tokens,1)
  probed++
  if(mode==='decode')throw Error('Out of memory')
 }
 getNumThreads(){return this.threads}
 async exit(){}
}
Object.defineProperty(navigator,'gpu',{value:{async requestAdapter(){
 probes++
 if(mode==='null')return null
 if(mode==='adapter')throw Error('denied')
 return {features:new Set(mode==='nof16'?[]:['shader-f16']),info:{isFallbackAdapter:mode==='software'},limits:{maxBufferSize:2**30,maxStorageBufferBindingSize:2**(mode==='small'?27:30)}}
}}})
await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'))
const m=globalThis.PhoneModel||globalThis.DictaModel
await m.load()
assert.equal(probes,0);assert.deepEqual(loads,[0]);await m.dispose()
for(mode of ['null','adapter','software','nof16','small','load','decode','ok','interrupt']){
 loads=[]
 let n=downloads
 if(mode==='interrupt'){
  await assert.rejects(m.load(undefined,{webgpu:true}),{name:'AbortError'})
  assert.deepEqual(loads,[99999])
 }else{
  await m.load(undefined,{webgpu:true})
  assert.deepEqual(loads,mode==='ok'?[99999]:['load','decode'].includes(mode)?[99999,0]:[0])
  assert.equal(m.acceleration,mode==='ok'?'webgpu-requested':'cpu-fallback')
 }
 assert.equal(downloads,n+1)
 await m.dispose()
}
assert.equal(probed,2)
assert.equal(stopped,3)

globalThis.crossOriginIsolated=true
Object.defineProperty(navigator,'hardwareConcurrency',{value:8,configurable:true})
assert.equal(typeof WebAssembly.Suspending,'function','Requires Node 24 with JSPI')
threads.length=0
mode='threads'
await m.load()
assert.equal(m.threads,3)
assert.deepEqual(threads,[3])
await m.dispose()
mode='pthread-failure'
threads.length=0
await m.load()
assert.equal(m.threads,1)
assert.deepEqual(threads,[3,1])
await m.dispose()
Object.defineProperty(navigator,'hardwareConcurrency',{value:4})
mode='threads'
threads.length=0
await m.load()
assert.equal(m.threads,1)
assert.deepEqual(threads,[1])
await m.dispose()
console.log('PASS JSPI GPU imports, opt-in, limits, software, load/decode fallback, cancellation, pthread selection and CPU fallback. Adapter and worker mocked.')

