// Run from the site root with Node 24, ffmpeg and a local model directory.
// node tools/test_voice_roundtrip.mjs /path/to/ttsweights /path/to/models/he
// Pass a directory containing piper.onnx and renikud.onnx downloaded from
// public/tts/loader.js and a directory with the four files in public/asr/core.js.
// All neural inference is real. Node worker ports stand in for the browser API.
// The stochastic voice can give different word-error counts across runs.
import {Worker as NodeWorker,isMainThread,parentPort} from 'node:worker_threads'
import {readFileSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import assert from 'node:assert/strict'
import {build} from '../public/asr/core.js'
import {join} from 'node:path'
const [tts,asr]=process.argv.slice(2)
assert(tts&&asr,'Supply TTS and ASR weight directories')
if(!isMainThread){
 globalThis.self=globalThis
 globalThis.postMessage=(msg,transfer)=>parentPort.postMessage(msg,transfer)
 globalThis.fetch=async url=>{const name=String(url).split('/').pop();return new Response(readFileSync(name==='model.onnx'?join(tts,'renikud.onnx'):name.endsWith('.onnx')?join(tts,'piper.onnx'):'public/tts/'+name))}
 await import('../public/tts/worker.js')
 parentPort.on('message',data=>self.onmessage({data}))
}else{
 globalThis.Worker=class{
  constructor(p,o){this.w=new NodeWorker(new URL(import.meta.url),{argv:[tts,asr]});this.w.on('message',data=>this.onmessage?.({data}));this.w.on('error',e=>{console.error(e);this.onerror?.(e)})}
  postMessage(m,t){this.w.postMessage(m,t)}
  terminate(){this.w.terminate()}
 }
 globalThis.document={currentScript:{src:new URL('../public/tts/genie-speak.js',import.meta.url).href}}
 await import('../public/tts/genie-speak.js')
 const g=GenieSpeak
 assert(!g.ready)
 const p=g.load(console.log)
 await Promise.all([p,g.load()])
 assert(g.ready)
 const r=await build(()=>{},async url=>{const name=url.split('/').pop()
   return new Response(readFileSync(name==='asr.wasm'?'public/asr/prebuilt/asr.wasm':join(asr,name)))})
 const texts=['שלום, מה שלומך היום?', 'שמרתי לְךָ מקום ליד החלון.', 'שמרתי לָךְ מקום ליד החלון.', 'ואז שמעתי שלוש דפיקות בדלת.', 'אני כאן כדי לעזור. על מה נדבר?', 'השמיים כחולים בגלל פיזור אור השמש באוויר.', 'היום אפשר לשמוע את התשובה שלי דרך הרמקול.', 'מחר בבוקר נצא לטייל לאורך החוף.', 'הספר נמצא על השולחן, ליד החלון.', 'סליחה, רצית להגיד לי משהו?', 'אני מקשיבה. מה עוד מעניין אותך?', 'יצאתי מהבית ושכחתי את המפתחות.']
 const clean=s=>s.replace(/[^א-ת ]/g,'').replace(/ +/g,' ').trim()
 const dist=(a,b)=>{
  const y=b.split(' '),x=a.split(' '),row=Array.from({length:y.length+1},(_,i)=>i)
  for(let j=1;j<=x.length;j++){
   let last=row[0];row[0]=j
   for(let i=1;i<=y.length;i++){
    const old=row[i];row[i]=Math.min(row[i]+1,row[i-1]+1,last+(x[j-1]!==y[i-1]))
    last=old
   }
  }
  return row.at(-1)
 }
 const values=[]
 for(const text of texts){
   const st=performance.now()
   const {pcm,rate}=await g.synth(text)
   const ms=performance.now()-st
   assert(rate===22050&&pcm.length>5000&&pcm.every(n=>isFinite(n)&&Math.abs(n)<=.91))
   const b=execFileSync('ffmpeg',['-v','error','-f','f32le','-ar',String(rate),'-ac','1','-i','pipe:0','-f','f32le','-ar','16000','-ac','1','pipe:1'],{input:Buffer.from(pcm.buffer)})
   const out=r.transcribe(new Float32Array(b.buffer,b.byteOffset,b.byteLength/4))
   const v={text,out,err:dist(clean(text),clean(out)),n:clean(text).split(' ').length,ms,len:pcm.length/22.05};values.push(v);console.log(JSON.stringify(v))
 }
 const sum=k=>values.reduce((s,v)=>s+v[k],0)
 const ms=values.map(v=>v.ms).sort((a,b)=>a-b)
 console.log({n:values.length,words:sum('n'),err:sum('err'),exact:values.filter(x=>x.err===0).length,median:(ms[5]+ms[6])/2,synth:sum('ms'),duration:sum('len'),rtf:sum('ms')/sum('len')})
 assert.equal(values.length,12);assert.ok(sum('err')<20,'Inspect intelligibility and timing before shipping')
 r.dispose()
 const q=g.synth('בדיקה מסכמת')
 await g.dispose()
 await assert.rejects(q)
 assert(!g.ready)
 await assert.rejects(g.synth('ניסיון'))
 console.log('Worker disposal, concurrent loading, cancellation passed')
}
