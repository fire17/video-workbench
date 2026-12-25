// Real 24 kHz ASR with an uninterrupted audio sequence for each condition.
// No reference text, expected answers, or known cuts enter the endpoint logic.
// Group IDs and expected transcripts are only used in the report.
// Node 24 + FFmpeg. Run at the site root.
// node tools/test_continuous.mjs ASR_DIR FIXTURE_DIR OUT_JSON [baseline|medium|low|high] [clean,phone] [public/conversation.js]
import {readFileSync as read,writeFileSync as write} from 'node:fs'
import {resolve,join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {execFileSync} from 'node:child_process'
import {strict as assert} from 'node:assert'
const [weights,dir,out,mode='medium',conditions='clean,phone',module='public/conversation.js']=process.argv.slice(2)
assert(weights&&dir&&out)
const load=p=>import(pathToFileURL(resolve(p)))
const {build}=await load('public/asr/core.js')
await load('public/duplex.js')
await load(module)
const n=await build(()=>{},async url=>{let name=url.split('/').pop();return new Response(read(name==='asr.wasm'?'public/asr/prebuilt/asr.wasm':join(weights,name)))})
const corpus=JSON.parse(read(join(dir,'corpus.json')))
function mono(buf){return new Float32Array(buf.buffer,buf.byteOffset,buf.length/4)}
function phone(x){
 const enc=execFileSync('ffmpeg',['-v','error','-f','f32le','-ac','1','-ar','24000','-i','pipe:0','-af','highpass=f=300,lowpass=f=3400','-ar','8000','-f','mulaw','pipe:1'],{input:x,maxBuffer:2*x.length})
 return mono(execFileSync('ffmpeg',['-v','error','-f','mulaw','-ac','1','-ar','8000','-i','pipe:0','-ar','24000','-f','f32le','pipe:1'],{input:enc,maxBuffer:5*x.length}))
}
const norm=s=>s.toLowerCase().replace(/[^א-תa-z0-9]+/g,' ').trim()
const lengths=corpus.map(([id])=>mono(read(join(dir,id+'.f32'))))
const pad=24000*.5,gap=24000*1.65
const combined=new Float32Array(lengths.reduce((k,x)=>k+x.length+gap,pad+gap))
const offsets=[]
let cursor=pad
for(const part of lengths){offsets.push(cursor);combined.set(part,cursor);cursor+=part.length+gap}
const rows=[]
for(const variant of conditions.split(',')){
 const signal=variant==='phone'?phone(Buffer.from(combined.buffer)):combined
 const events=[],boundary=mode==='baseline'?null:new GenieCall.TurnBoundary(mode)
 let at=0
 const ear=new GenieCall.Ear((pcm,end)=>{
   const raw=n.feed(pcm,end)
   if(end)boundary?.end()
   const p=boundary?.accept(raw,end)||{text:raw,final:end}
   if(raw||(p.final&&p.text))events.push({at,raw,segment:end,final:p.final,text:p.text})
 },boundary?.delay??700)
 boundary?.attach(ear,age=>{
   const p=boundary.accept('',true,age)
   if(p.final&&p.text)events.push({at,raw:'',segment:false,final:true,text:p.text,expired:true})
 })
 const start=performance.now()
 for(let i=0;i+480<=signal.length;i+=480){
   at=i+480
   ear.frame(signal.subarray(i,i+480))
 }
 n.reset()
 // The evaluator never merges final answers. More than one commit is a split,
 // and no commit before the next question is marked as a missed turn.
 for(const [index,[id,group,source,keyword,answer]] of corpus.entries()){
   const offset=offsets[index],limit=offsets[index+1]??signal.length
   const window=events.filter(x=>x.at>=offset&&x.at<limit)
   const partial=[],final=[],segments=[]
   for(const item of window){
     const t=Math.round((item.at-offset)/24)
     if(item.segment)segments.push({t,text:item.raw})
     if(item.final)final.push({t,text:item.text,expired:!!item.expired})
     else if(item.text!==partial.at(-1)?.text)partial.push({t,text:item.text})
   }
   const expected=norm(source.replace(/\|\d+\|/g,' ').replace(/en:/g,''))
   const text=final.length===1?final[0].text:''
   let endVoice=offset+lengths[index].length
   let peak=0;for(let i=offset;i<endVoice;i++)peak=Math.max(peak,Math.abs(signal[i]))
   const threshold=Math.min(.015,Math.max(.00001,peak*.025))
   while(endVoice>offset&&Math.abs(signal[endVoice-1])<threshold)endVoice--
   const lastSpeechMs=Math.round((endVoice-offset)/24)
   rows.push({id,group,source,keyword,answer,mode:variant,endpoint:mode,text,
    audioMs:Math.round(lengths[index].length/24),lastSpeechMs,endpointMs:final.length?final.at(-1).t-lastSpeechMs:null,
    partial,segments,final,exact:text!==''&&norm(text)===expected})
 }
 const subset=rows.filter(x=>x.mode===variant)
 const times=subset.filter(x=>x.final.length===1).map(x=>x.endpointMs).sort((a,b)=>a-b)
 console.log({mode,variant,n:subset.length,exact:subset.filter(x=>x.exact).length,split:subset.filter(x=>x.final.length>1).length,
   missed:subset.filter(x=>!x.final.length).length,median:times[Math.floor(times.length/2)],p95:times[Math.ceil(.95*times.length)-1],cpuMs:Math.round(performance.now()-start)})
 write(out,JSON.stringify(rows,null,1))
}
n.dispose()
