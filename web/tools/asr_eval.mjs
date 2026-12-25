import {readFileSync as read,writeFileSync as write,existsSync as exists} from 'node:fs'
import {resolve,join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {execFileSync} from 'node:child_process'
import {strict as assert} from 'node:assert'
// Run from Site root. Synthetic caller, actual Ear front end and Zipformer recognition.
// node tools/asr_eval.mjs /path/to/he /path/to/fixture-dir /path/to/results.json [700] [clean,phone]
const [weights,dir,out,delay='700',modes='clean,phone']=process.argv.slice(2)
assert(weights&&dir&&out)
const {build}=await import(pathToFileURL(resolve('public/asr/core.js')))
await import(pathToFileURL(resolve('public/duplex.js')))
await import(pathToFileURL(resolve('public/conversation.js')))
const n=await build(()=>{},async url=>{let name=url.split('/').at(-1);return new Response(read(name==='asr.wasm'?'public/asr/prebuilt/asr.wasm':join(weights,name)))})
const corpus=JSON.parse(read(join(dir,'corpus.json')))
function mono(buf){return new Float32Array(buf.buffer,buf.byteOffset,buf.length/4)}
function phone(x){
 // Simulated 8 kHz narrowband telephone, G.711 mu-law, not a real handset or measured loudspeaker.
 const enc=execFileSync('ffmpeg',['-v','error','-f','f32le','-ac','1','-ar','24000','-i','pipe:0','-af','highpass=f=300,lowpass=f=3400','-ar','8000','-f','mulaw','pipe:1'],{input:x})
 return mono(execFileSync('ffmpeg',['-v','error','-f','mulaw','-ac','1','-ar','8000','-i','pipe:0','-ar','24000','-f','f32le','pipe:1'],{input:enc,maxBuffer:4e6}))
}
const norm=s=>s.toLowerCase().replace(/[^א-תa-z0-9]+/g,' ').trim()
function edit(a,b){
 const row=Array.from({length:a.length+1},(_,i)=>i)
 for(let i=0;i<b.length;i++){
   let prev=row[0];row[0]++
   for(let j=0;j<a.length;j++){
    const saved=row[j+1]
    row[j+1]=Math.min(saved+1,row[j]+1,prev+(a[j]===b[i]?0:1));prev=saved
   }
 }
 return row.at(-1)
}
function run(audio){
 const zero=12000,block=480,pcm=new Float32Array(zero+audio.length+48000+block)
 pcm.set(audio,zero)
 const final=[],partial=[];let at=0,wall=performance.now()
 const ear=new GenieCall.Ear((data,end)=>{
   const text=n.feed(data,end)
   if(end)final.push({t:at,text})
   else if(text&&text!==partial.at(-1)?.text)partial.push({t:at,text})
 },Number(delay))
 for(let i=0;i+block<=pcm.length;i+=block){at=(i+block-zero)/24;ear.frame(pcm.subarray(i,i+block))}
 if(ear.active)final.push({t:at,text:n.feed(new Float32Array(),true),forced:true})
 n.reset()
 let endVoice=audio.length
 while(endVoice>0&&Math.abs(audio[endVoice-1])<.015)endVoice--
 return {text:final.map(x=>x.text).join(' ').trim(),partial,final,firstMs:partial[0]?.t??null,audioMs:Math.round(audio.length/24),lastSpeechMs:Math.round(endVoice/24),endpointMs:final.length?Math.round(final.at(-1).t-endVoice/24):null,cpuMs:Math.round(performance.now()-wall)}
}
const rows=[]
for(const mode of modes.split(',')){
 for(const [id,group,source,keyword,answer] of corpus){
   const file=join(dir,id+'.f32')
   if(!exists(file))throw Error('Missing '+id)
   const data=read(file)
   const x=mode==='phone'?phone(data):mono(data)
   const r=run(x)
   const expected=norm(source.replace(/\|\d+\|/g,' ').replace(/en:/g,''))
   const heard=norm(r.text)
   const row={id,group,source,keyword,answer,mode,delay:Number(delay),...r,exact:heard===expected,retained:heard.includes(keyword),werEdits:edit(expected.split(' '),heard.split(' ')),werWords:expected.split(' ').length}
   rows.push(row)
   write(out,JSON.stringify(rows,null,1))
   console.log(mode,id,row.text,row.endpointMs)
 }
}
n.dispose()
