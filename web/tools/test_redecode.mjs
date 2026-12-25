// Replay the exact main screen inputs into the real recognizer and controller.
// No language model in this test. Never award credit for an unresolved question.
import {build} from '../public/asr/core.js'
import '../public/knowledge.js'
import '../public/duplex.js'
import '../public/conversation.js'
import fs from 'node:fs'
import path from 'node:path'
import {execFileSync} from 'node:child_process'
import assert from 'node:assert/strict'
const r=await build(()=>{},async u=>{const n=u.split('/').pop();return new Response(fs.readFileSync(n==='asr.wasm'?'public/asr/prebuilt/asr.wasm':path.join(process.argv[2],n)))})
const cases=process.argv.slice(3)
for(const file of cases.length?cases:['public/he/japan-qa.mp3','public/trial/1.wav']){
 const b=execFileSync('ffmpeg',['-v','error','-i',file,'-ac','1','-ar','24000','-f','f32le','pipe:1'])
 const raw=new Float32Array(b.buffer,b.byteOffset,b.length/4),pcm=new Float32Array(raw.length+48480);pcm.set(raw,12000)
 const lines=[],seen=[]
 const c=new GenieCall.Local({turn:(role,text)=>{lines.push(text);return{}},append:(_,t)=>lines.push(t),route(){},interim(){},note(){},activity(){},fail(t){throw Error(t)}},{address:'auto',deviceVoice:'silent'},{interrupt(){},async generate(){}},{
   feed:async (x,end)=>{const s=r.feed(x,end);if(end)seen.push(s);return s},
   transcribe:async x=>{const s=r.transcribe(x);seen.push(s);return s}
 })
 const ear=new GenieCall.Ear((x,end)=>c.consume(x,end),700)
 for(let i=0;i<raw.length+48000;i+=480)ear.frame(pcm.subarray(i,i+480))
 if(ear.active)c.consume(new Float32Array(),true)
 await c.tasks;await c.previous
 const verdict=lines.at(-1)||''
 console.log(file,seen,verdict)
 assert.ok(verdict.includes('טוקיו')||verdict.includes('התכוונת')||verdict.includes('השאלה היא'))
 if(!verdict.includes('טוקיו')){c.ask('כן');await c.previous;assert.match(lines.at(-1),/טוקיו/)}
 c.close()
}
r.dispose()
