// Run from site root. Node 24 + ffmpeg + a directory of official ASR files.
// Controlled synthetic echo and a simultaneous second voice. No physical hardware.
import fs from 'node:fs'
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {build} from '../public/asr/core.js'
import '../public/duplex.js'
import '../public/conversation.js'
const read=file=>{
 const b=execFileSync('ffmpeg',['-nostdin','-v','error','-i','public/'+file+'.mp3','-ar','24000','-ac','1','-f','f32le','pipe:1'])
 return new Float32Array(b.buffer,b.byteOffset,b.length/4)
}
const asr=await build(()=>{},async url=>{
 const name=url.split('/').pop()
 return new Response(fs.readFileSync(name==='asr.wasm'?'public/asr/prebuilt/asr.wasm':process.argv[2]+'/'+name))
})
const far=read('bank/noa-0-1'),close=read('he/ctx2-m'),source=JSON.parse(fs.readFileSync('public/bank.json')).lines[0]
const strip=GenieCall.stripReturn
assert.equal(strip('עצרי בבקשה','עצרי בבקשה'),'עצרי בבקשה')
assert.equal(strip('מה השעה? תפסיקי','תפסיקי'),'מה השעה? תפסיקי')
assert.equal(strip('הבנתי. תמשיכי בבקשה','אני מנסה לעזור'),'הבנתי. תמשיכי בבקשה')
assert.equal(strip('איזה יום היום? הלילה ירד גשם','אולי הלילה ירד גשם'),'איזה יום היום?')
let falseTurns=0,answered=0,n=0,exactRaw=0,exactFiltered=0
for(const [delay,gain,bounce] of [[35,.35,0],[84,.9,0],[130,.65,.18],[224,.8,.25],[300,.5,.15],[410,.8,.18]]){
 for(const second of [false,true]){
  const result=[],lag=delay*24
  const ear=new GenieCall.Ear((audio,last)=>{
    const words=asr.feed(audio,last)
    if(last&&words)result.push(words)
  })
  for(let i=0;i<Math.max(far.length+lag,close.length+31000)+48000;i+=480){
   const x=new Float32Array(480),y=new Float32Array(480)
   for(let j=0;j<480;j++){
     const k=i+j-7200
     x[j]=far[k]||0
     y[j]=gain*(far[k-lag]||0)+bounce*(far[k-lag-640]||0)+(second?(close[k-20500]||0):0)
   }
   ear.frame(y,x)
  }
  asr.reset()
  const raw=result.filter(words=>GenieCall.intent(words,source,true)==='reply')
  const events=raw.map(words=>strip(words,source)).filter(words=>GenieCall.intent(words,source,true)==='reply')
  if(second){
   const exact=items=>Number(items.join(' ').replace(/[^א-ת ]/gu,'').trim()==='אתה רוצה קפה')
   exactRaw+=exact(raw);exactFiltered+=exact(events)
  }
  if(!second)falseTurns+=Number(!!events.length)
  if(second){n++;answered+=Number(events.some(x=>x.includes('קפה')))}
  console.log({delay,gain,bounce,second,result,events})
 }
}
asr.dispose()
console.log({n,falseTurns,answered,exactRaw,exactFiltered})
assert(n===6&&falseTurns===0&&answered===6&&exactFiltered>=exactRaw)
