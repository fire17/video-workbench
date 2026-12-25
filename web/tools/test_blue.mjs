import {Worker,isMainThread,parentPort} from 'node:worker_threads'
import {readFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
if(isMainThread){
 globalThis.document={currentScript:{src:new URL('../public/blue.js',import.meta.url).href}}
 globalThis.Worker=class {
  constructor(url){
    assert(url.href.endsWith('/vendor/blue/worker.mjs'))
    this.thread=new Worker(new URL(import.meta.url),{argv:process.argv.slice(2)})
    this.thread.on('message',data=>this.onmessage?.({data}))
    this.thread.on('error',error=>{console.error(error);this.onerror?.()})
  }
  postMessage(m){this.thread.postMessage(m)}
  terminate(){this.thread.terminate()}
 }
 await import('../public/blue.js')
 try{
  await Promise.all([GenieBlue.load(console.log),GenieBlue.load()])
  await assert.rejects(GenieBlue.synth('Hello','noa'))
  await assert.rejects(GenieBlue.synth('שלום','none'))
  let {pcm,rate}=await GenieBlue.synth('טוב לשמוע אותך היום.','adam')
  assert.equal(rate,44100);assert(pcm instanceof Float32Array&&pcm.length>22050)
  console.log('Worker round trip passed',rate,pcm.length)
  const job=GenieBlue.synth('שלום עולם.','noa')
  await GenieBlue.dispose()
  await assert.rejects(job,{name:'AbortError'})
  console.log('Interrupt passed')
 }finally{await GenieBlue.dispose()}
}else{
 globalThis.fetch=async u=>{
   let p=u.href||u
   if(p.endsWith('meta.json'))return new Response(await readFile(new URL(p)))
   if(p.startsWith('https://huggingface.co/notmax123/'))p=p.endsWith('model_int8.onnx')?'weights/reni.onnx':('weights/'+p.split('/').slice(-2).join('/'))
   if(!p.startsWith('weights/'))throw Error('unexpected fetch '+p)
   return new Response(await readFile((process.argv[2]||'.')+'/'+p))
 }
 globalThis.self={postMessage(...args){parentPort.postMessage(...args)}}
 await import('../public/vendor/blue/worker.mjs')
 parentPort.on('message',data=>self.onmessage({data}))
}
