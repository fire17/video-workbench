// Run from the site root with Node 24 and FFmpeg.
// Ensures the same resident recognizer handles a short provisional decode
// without disturbing the in-progress main stream, including after a partial.
import {readFileSync as read} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {resolve,join} from 'node:path'
import {execFileSync} from 'node:child_process'
import {strict as assert} from 'node:assert'
const pub=resolve(process.env.ASSETS||'public')
const {build}=await import(pathToFileURL(resolve(process.env.CONTROLLER||pub,'asr/core.js')).href)
const net=await build(()=>{},async url=>{
 const f=url.split('/').at(-1)
 return new Response(read(f==='asr.wasm'?join(pub,'asr/prebuilt/asr.wasm'):join(process.argv[2],f)))
})
function audio(name){
 const b=execFileSync('ffmpeg',['-nostdin','-v','error','-i',join(pub,'he',name+'.mp3'),'-ac','1','-ar','16000','-f','f32le','pipe:1'])
 const f=new Float32Array(b.buffer,b.byteOffset,b.length/4)
 return f.slice(f.findIndex(x=>Math.abs(x)>.013))
}
try{
 const main=audio('hear-maya-m'),other=audio('ctx2-m').slice(0,19200)
 const reference=net.transcribe(main)
 assert.ok(main.length>23140&&reference.length>3)
 assert.equal(net.probe(new Float32Array()),'')
 assert.equal(net.probe(new Float32Array(19201)),'')
 for(const offset of [160,9500,23140]){
   net.feed(main.slice(0,offset))
   const probe=net.probe(other)
   assert.match(probe,/[א-ת]/)
   assert.notEqual(probe,reference)
   assert.equal(net.feed(main.slice(offset),true),reference)
 }
 console.log('PASS isolated provisional ASR, three positions and bounds')
}finally{net.dispose()}
