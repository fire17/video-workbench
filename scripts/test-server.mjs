import {createServer} from './serve.mjs'
import {once} from 'node:events'
import {get} from 'node:http'
import {strict as assert} from 'node:assert'
import {readFile} from 'node:fs/promises'
const s=createServer().listen(0,'127.0.0.1')
await once(s,'listening')
const root='http://127.0.0.1:'+s.address().port
try{
  const res=await fetch(root)
  assert.equal(res.status,200)
  assert.equal(res.headers.get('cross-origin-embedder-policy'),'credentialless')
  assert.equal(res.headers.get('cross-origin-opener-policy'),'same-origin')
  assert.match(await res.text(),/id="begin"/)
  assert.deepEqual(await (await fetch(root+'/api/voice')).json(),{ready:false,voices:[]})
  assert.equal((await fetch(root+'/api/live',{method:'POST'})).status,405)
  for(const p of ['/.git/config','/worker/voice.mjs','/tools/RELEASE-3.2.md','/%2e%2e%2Fstudio.html','/x%5Ctest','/%00.js','/%DD','/%2eenv']) {
    assert.equal((await fetch(root+p)).status,404,p)
  }
  const [denied]=await once(get(root,{headers:{host:'untrusted.invalid'}}),'response')
  denied.resume()
  assert.equal(denied.statusCode,403)
  const sample=await readFile(new URL('../web/public/trial/stream.mp3',import.meta.url))
  for(const [range,start,end] of [['0-99',0,100],['18000-',18000,sample.length],['-8',sample.length-8,sample.length]]){
    const r=await fetch(root+'/trial/stream.mp3',{headers:{range:'bytes='+range}})
    assert.equal(r.status,206)
    assert.deepEqual(Buffer.from(await r.arrayBuffer()),sample.subarray(start,end))
  }
  assert.equal((await fetch(root+'/trial/stream.mp3',{headers:{range:'bytes=9999999-'}})).status,416)
  for (const [n,t] of [['audio.wasm','application/wasm'],['dicta/wllama.mjs','text/javascript'],['trial.html','text/html'],['sw.js','text/javascript'],['trial/1.wav','audio/wav'],['manifest.webmanifest','application/manifest+json']]){
    const r=await fetch(root+'/'+n,{method:'HEAD'})
    assert.equal(r.status,200,n)
    assert.equal(r.headers.get('content-type'),t)
  }
  console.log('Static app, isolation, MIME, seeking, restricted paths, disabled cloud and host checks passed')
} finally {
  s.close()
  s.closeAllConnections()
}
