// Acoustic integration test. Requires Node 24, FFmpeg, existing public/ and the pinned
// ivrit-ai Zipformer Hebrew files. The kit's synthetic extra WAV folder is optional.
// Run from a site root: node tools/duplex/test_streamed_overlap.mjs ASR_DIR [EXTRA_DIR] [--held] [--paced] [--duet]
// --audit selects a distinct set of rooms, voices and four new caller clips.
// HUMAN=/path/to/local/fixture-dir replaces the near clips with a corpus.json
// (array of [file stem, group, text]) plus mono 24-kHz little-endian float32
// samples named <stem>.f32, distributing cases across the selected room set.
// That mode redacts speech text; do not publish private transcripts.
// --paced schedules a Worker against 20 ms wall clock deadlines. --duet inserts
// an earlier acknowledgement into the same session (EXTRA_DIR required).
// Filter scenarios with e.g. ROOMS=small,fan CLIPS=none,yes,stop,ctx2-m,question.
// JSONL cases go to stdout and the rollup to stderr. All timings are in ms.
// Uses real 24-kHz synthetic speech samples and recognition. Simulates rooms, speakers,
// UI, gesture controls and audio clock. No microphone, hardware, browser or paid session.
import {execFileSync} from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import vm from 'node:vm'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
import {Worker,parentPort,isMainThread} from 'node:worker_threads'
import {setTimeout as delay} from 'node:timers/promises'
const root=path.resolve(process.env.ASSETS||'public')
const src=path.resolve(process.env.CONTROLLER||root)
const [he,extra]=process.argv.slice(2)
const humanDir=process.env.HUMAN
const humans=humanDir?JSON.parse(readData(path.join(humanDir,'corpus.json'))):null
function readData(f){return fs.readFileSync(f,'utf8')}
const audit=process.argv.includes('--audit'),held=process.argv.includes('--held')||audit,paced=process.argv.includes('--paced'),duet=process.argv.includes('--duet')
let now=0
const read=s=>fs.readFileSync(s,'utf8')
const files=async url=>{
 const file=String(url).split('/').pop()
 return new Response(fs.readFileSync(file==='asr.wasm'?root+'/asr/prebuilt/asr.wasm':path.join(he,file)))
}
if(!isMainThread){
 globalThis.fetch=files
 globalThis.self=globalThis
 globalThis.postMessage=(data,transfer)=>parentPort.postMessage(data,transfer)
 await import(pathToFileURL(src+'/asr/worker.js').href)
 parentPort.on('message',data=>self.onmessage({data}))
}else{
async function open(){
 if(!paced){
  const {build}=await import(pathToFileURL(src+'/asr/core.js').href)
  return build(()=>{},files)
 }
 // Use the shipped worker and RPC client. Only the worker transport and pinned
 // artifact downloads are replaced. The microphone clock never waits for ASR.
 const host={document:{currentScript:{src:pathToFileURL(src+'/asr/genie-asr.js').href}},URL,Float32Array,DOMException,setTimeout,clearTimeout,
  Worker:class{
    constructor(){this.w=new Worker(new URL(import.meta.url),{argv:process.argv.slice(2)});this.w.on('message',data=>this.onmessage?.({data}));this.w.on('error',e=>{console.error(e);this.onerror?.(e)})}
    postMessage(m,t){this.w.postMessage(m,t)}
    terminate(){this.w.terminate()}
  }}
 vm.createContext(host)
 vm.runInContext(read(src+'/asr/genie-asr.js'),host)
 await host.GenieASR.load()
 return host.GenieASR
}
const engine=await open()
await import(pathToFileURL(src+'/duplex.js').href)
const audioNode=()=>({connect(){},disconnect(){}})
const env={console,Duplex:globalThis.Duplex,performance:{now:()=>now},AbortController,Float32Array,AudioWorkletNode:class {
 constructor(){Object.assign(this,audioNode(),{port:{close(){}}})}
}}
vm.createContext(env)
vm.runInContext(read(src+'/conversation.js'),env,{filename:'conversation.js'})
const {Local}=env.GenieCall
const bank=JSON.parse(read(root+'/bank.json'))
const corpus=JSON.parse(read(root+'/he.json'))
const clips=new Map()
function load(file){
 if(clips.has(file))return clips.get(file)
 const b=file.endsWith('.f32')?fs.readFileSync(file):execFileSync('ffmpeg',['-v','error','-nostdin','-i',file,'-f','f32le','-ac','1','-ar','24000','pipe:1'])
 const pcm=new Float32Array(b.buffer,b.byteOffset,b.length/4)
 const threshold=file.endsWith('.f32')?Math.min(.015,pcm.reduce((p,v)=>Math.max(p,Math.abs(v)),0)*.025):.013
 const first=pcm.findIndex(x=>Math.abs(x)>threshold)
 const last=pcm.findLastIndex(x=>Math.abs(x)>threshold)
 assert(first>=0&&last>first+1200)
 const trim=pcm.slice(first,last+1)
 const rms=Math.sqrt(trim.reduce((s,x)=>s+x*x,0)/trim.length)
 const out=trim.map(x=>x/rms)
 clips.set(file,out)
 return out
}
const plain=s=>s.toLowerCase().replace(/[^א-תa-z0-9 ]/g,'').replace(/ +/g,' ').trim()
const err=(ref,hyp)=>{
 const refTokens=plain(ref).split(' ').filter(Boolean),hypTokens=plain(hyp).split(' ').filter(Boolean)
 const row=Array.from({length:hypTokens.length+1},(_,i)=>i)
 for(let i=0;i<refTokens.length;i++){
  let prev=row[0];row[0]=i+1
  for(let j=1;j<row.length;j++){const old=row[j];row[j]=Math.min(old+1,row[j-1]+1,prev+Number(refTokens[i]!==hypTokens[j-1]));prev=old}
 }
 return [refTokens.length,row.at(-1)]
}
const ext={
 'stop':['stop','תעצרי בבקשה'],'pause':['stop','רגע חכי שנייה'],'neg':['stop','אל תמשיכי בבקשה'],
 'yes':['backchannel','כן אני איתך'],'ok':['backchannel','אה הבנתי'],'enc':['backchannel','כן תמשיכי לדבר'],'still':['backchannel','מעניין תמשיכי'],
 'question':['reply','אבל מה קרה לחתול אחר כך'],'wait':['reply','רגע אפשר לעבור לנושא אחר'],'no':['reply','לא אני ממש לא מסכים עם זה'],
 'later':['reply','אפשר להמשיך מחר'],'clarify':['reply','מה בדיוק אמרת עכשיו']
}
const devClips=['none','ctx2-m','keys-noa-f','ctx3-f']
const heldClips=['none','know-tamar-m','keys-daniel-f','message-daniel-m','mine-tamar-f']
const haveExtra=extra&&!extra.startsWith('--')
if(humans&&(process.env.TRACE||duet))throw Error('Use standalone anonymized fixtures without tracing or duets')
if(audit&&duet)throw Error('Duet mode uses the regular and --held rooms')
if(duet&&!haveExtra)throw Error('Duet requires the optional synthetic WAV kit')
const examples=humans?humans.map(h=>h[0]):audit?['none','here-adam-m','hear-maya-m','look-noa-m','said-noa-m']:(held?heldClips:devClips).concat(!haveExtra?[]:held?['neg','enc','still','no','later','clarify']:['stop','pause','yes','ok','question','wait'])
function user(name){
 if(humans&&name!=='none')return ['reply',humans.find(h=>h[0]===name)[2],load(path.join(humanDir,name+'.f32'))]
 if(name==='none')return ['ignore','',new Float32Array()]
 if(ext[name])return [...ext[name],load(path.join(extra,name+'.wav'))]
 const f=corpus.find(f=>f.file===name+'.mp3')
 return ['reply',f.text,load(path.join(root,'he',f.file))]
}
const rooms=audit?[
 ['headset',0,0,0,.0007,'tamar',.059],
 ['small',28.9,.59,.06,.0005,'david',.066],
 ['speaker',92.7,.9,.1,.0006,'jonathan',.055],
 ['reverb',267.8,.6,.21,.0008,'ethan',.063],
 ['distant',480.3,.71,.17,.0007,'adam',.069],
 ['moving',158.9,.86,.15,.0005,'maya',.062],
 ['fan',56.3,.66,.09,.0028,'noa',.07],
 ['saturated',177,.84,.15,.001,'ariel',.061]
]:held?[
 ['headset',0,0,0,.0005,'sara',.054],
 ['small',48.3,.76,.13,.001,'emma',.07],
 ['speaker',115.8,.97,.15,.0007,'lily',.062],
 ['reverb',251.4,.66,.31,.0008,'michael',.055],
 ['distant',394.6,.64,.18,.0008,'daniel',.071],
 ['moving',135.2,.93,.13,.001,'tamar',.068],
 ['fan',82.4,.61,.13,.004,'shira',.065],
 ['saturated',155.8,.9,.23,.001,'yael',.068]
]:[
 ['headset',0,0,0,.0001,'noa',.06],
 ['small',45,.35,0,.0006,'adam',.058],
 ['speaker',84,.9,0,.0002,'maya',.06],
 ['reverb',130,.65,.18,.0005,'ariel',.055],
 ['distant',410,.8,.18,.0002,'adam',.057],
 ['moving',195,.75,.15,.0007,'maya',.056],
 ['fan',105,.7,.17,.002,'ariel',.07],
 ['saturated',225,.93,.15,.001,'noa',.071]
]
function speaker(voice){
 let ids=audit?[3,5,1,6]:held?[2,4,6,1]:[1,2,3,5]
 if(humans)ids=[...ids,...ids,...ids]
 const out=new Float32Array(humans?1920000:360000)
 const timeline=[]
 let cursor=3600
 for(const [index,id] of ids.entries()){
  const clip=load(path.join(root,'bank',voice+'-'+id+'-'+(audit?0:held?2:1)+'.mp3'))
  timeline.push({start:cursor-2400,text:bank.lines[id]})
  out.set(clip.map(x=>x*.105),cursor)
  cursor+=clip.length+1440
 }
 return [timeline,out]
}
const round=x=>Math.round(x*10)/10
const percent=(list,f)=>{const a=list.filter(x=>x!=null).sort((a,b)=>a-b);return a.length?round(a[Math.floor((a.length-1)*f)]):null}
let seed=0
const rand=()=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296}
async function run(room,name){
 const [label,lag,level,reverb,hiss,voice,nearLevel]=room
 seed=3571+Math.round(lag*23)+voice.length+(audit?2449:held?543:0)
 const [expect,source,near]=user(name)
 const [timeline,far]=speaker(voice)
 const at=held?Math.round(840+rand()*650):1100
 const intro=duet?(held?'enc':'yes'):'none'
 const ack=user(intro)[2]
 const t=duet?at+3200:at
 const end=t+Math.ceil(near.length/24)
 const length=Math.ceil((end+2350)/20)*480
 let started=0,duckHalf,introDuck,introRestore,
     gain=1,target=1,tau=1,duckAt,stopAt,finalAt,partialAt,backAt,work=0,busyMs=0,rumble=0,lastRaw='',firstIntent
 const frames=[],interims=[],texts=[],decisions=[],errors=[],returnSamples=new Float32Array(length)
 const eventTime=()=>paced?round(performance.now()-started):now
 const gainParam={cancelScheduledValues(){},cancelAndHoldAtTime(){},setTargetAtTime(v,at,seconds){target=v;tau=1-Math.exp(-1/(24000*seconds));if(duet&&eventTime()<t){
    if(v<.95)introDuck??=eventTime()
    else if(introDuck!=null)introRestore??=eventTime()
   }else if(v<.95)duckAt??=eventTime()
   else if(duckAt!=null)backAt??=eventTime()}}
 const context={get currentTime(){return now/1000},state:'running',audioWorklet:{addModule:async()=>{}},destination:{},createMediaStreamSource:audioNode,createGain:()=>({...audioNode(),gain:gainParam})}
 const ui={ready(){},note(){},interim(s){if(s&&interims.at(-1)?.[1]!==s){interims.push([now,s]);partialAt??=eventTime()}},turn(role,s){if(role==='me'){texts.push(s);decisions.push('stop');finalAt??=eventTime()}},activity(){},fail(s){errors.push(s)}}
 const asr={probe:engine.probe?(x)=>{const before=performance.now();const result=engine.probe(x);busyMs+=performance.now()-before;if(process.env.TRACE)console.error('probe',now-t,result,round(performance.now()-before));return result}:undefined,feed(x,last){
   const before=performance.now()
   const result=engine.feed(x,last)
 const elapsed=performance.now()-before
   busyMs+=elapsed
   if(!humans&&!paced&&process.env.TRACE&&(last||result!==lastRaw))console.error('asr',now-t,last,result,round(elapsed))
   lastRaw=result
   return result
 },reset(){engine.reset()}}
 const c=new Local(ui,{deviceVoice:'neural',timing:'medium',dynamic:true,address:'auto',level:55}, {interrupt(){}},asr)
 c.ask=s=>{c.interrupt();texts.push(s);decisions.push('reply');finalAt??=eventTime()}
 now=0;await c.connect({},context)
 c.recent=timeline[0].text;c.busy=true;c.voicing=true;c.spoken=()=>{stopAt??=eventTime()}
 if(process.env.TRACE){
   const processFrame=c.ear.filter.process.bind(c.ear.filter)
   c.ear.filter.process=(x,p)=>{
     const m=processFrame(x,p)
     if(m.interrupt||now%100===0)console.error('frame',now-t,'lag',c.ear.filter.lag,'p',round(m.probability),'echo',round(m.echo),'near',+m.speech,'candidate',+m.interrupt,'gain',round(gain))
     return m
   }
 }
 started=performance.now()
 for(let i=0;i<length;i+=480){
   const ms=i/24+20,mic=new Float32Array(480),ref=new Float32Array(480)
   for(let j=0;j<480;j++){
     gain+=(target-gain)*tau
     if(gain<.5&&duckAt!=null)duckHalf??=Math.max(round(duckAt+19.5),round((i+j)/24))
     const k=i+j
     ref[j]=returnSamples[k]=stopAt!=null?0:far[k]*gain
     const p=k-Math.round(lag*24)-(label==='moving'&&k>20160?717:0)
     let echo=level*(returnSamples[p]||0)+reverb*(returnSamples[p-640]||0)
     if(held&&reverb>0)echo=.74*echo+.19*level*(returnSamples[p-1]||0)+.07*level*(returnSamples[p-2]||0)-.07*(returnSamples[p-112]||0)
     if(label==='saturated')echo=.22*Math.tanh(echo/.22)
     const n=hiss*(rand()*2-1)*1.732
     rumble=rumble*.88+n
     const noise=label==='fan'?rumble+.005*Math.sin(k*.087):n
     mic[j]=Math.max(-1,Math.min(1,echo+nearLevel*((near[k-t*24]||0)+(ack[k-at*24]||0))+noise))
   }
   if(paced){const remain=ms+started-performance.now();if(remain>0)await delay(remain)}
   now=paced?round(performance.now()-started):ms
   if(stopAt==null)c.recent=timeline.filter(a=>a.start<=i).map(a=>a.text).join(" ").slice(-390)
   const tick=performance.now()
   c.tap.port.onmessage({data:Float32Array.from([...mic,...ref])})
   if(!paced)await c.tasks
   const cost=performance.now()-tick
   if(stopAt===now&&firstIntent==null)firstIntent=round(now-t+cost)
   work+=cost
   frames.push(cost)
 }
 await c.tasks
 if(paced)firstIntent=stopAt==null?null:round(stopAt-t)
 const elapsed=round(performance.now()-started)
 c.close()
 const text=texts.join(' ').trim()
 const [words,edits]=err(source,text)
 const rel=x=>x==null?null:round(x-t)
 assert(!errors.length)
 return {room:label,clip:name,expect,source,prior:duet?intro:undefined,priorDuck:introDuck==null?undefined:round(introDuck-at),priorRestore:introRestore==null?undefined:round(introRestore-at),nearMs:end-t,text,words,edits,decisions,duck:rel(duckAt),halfGain:rel(duckHalf),restore:rel(backAt),cancel:firstIntent,partial:rel(partialAt),final:rel(finalAt),tail:finalAt==null?null:round(finalAt-end),busyMs:paced?null:round(busyMs),work:round(work),elapsed,duration:length/24,frame95:percent(frames,.95)}
}
const results=[]
for(const room of rooms){
 if(process.env.ROOMS&&!process.env.ROOMS.split(',').includes(room[0]))continue
 for(const name of examples){
  if(process.env.CLIPS&&!process.env.CLIPS.split(',').includes(name))continue
  if(duet&&(name==='none'||ext[name]?.[0]==='backchannel'))continue
  if(humans&&examples.indexOf(name)%rooms.length!==rooms.indexOf(room))continue
  const result=await run(room,name)
  results.push(result)
  if(humans){delete result.source;delete result.text}
  console.log(JSON.stringify(result))
 }
}
await engine.dispose()
if(!results.length)throw Error('No matching examples')
const turns=results.filter(x=>x.expect==='reply'||x.expect==='stop')
const ack=results.filter(x=>x.expect==='backchannel')
const silent=results.filter(x=>x.expect==='ignore')
const cut=x=>x.cancel!=null||x.decisions.length>0
const sum=k=>turns.reduce((x,row)=>x+row[k],0)
const times=k=>{
 const xs=turns.map(x=>x[k]).filter(t=>t!=null&&t>=0).sort((a,b)=>a-b)
 const i=xs.length>>1
 return {count:xs.length,median:xs.length?round((xs[i]+xs[xs.length-1-i])/2):null,p95:xs[Math.ceil(xs.length*.95)-1]??null}
}
console.error(JSON.stringify({
  paced,held,audit,duet,examples:results.length,turns:turns.length,ack:ack.length,playbackOnly:silent.length,
  falseCutsAck:ack.filter(cut).length,falseCutsPlayback:silent.filter(cut).length,
  falseCutsBeforeUser:turns.filter(x=>x.cancel!=null&&x.cancel<0).length,
  playbackDucks:silent.filter(x=>x.duck!=null).length,
  correctActions:turns.filter(x=>x.decisions.length===1&&x.decisions[0]===x.expect).length,
  wordEdits:sum('edits'),words:sum('words'),
  cancelledDuringSpeech:turns.filter(x=>x.cancel!=null&&x.cancel>=0&&x.cancel<x.nearMs).length,
  gainCommandMs:times('duck'),modelledHalfGainMs:times('halfGain'),cancelMs:times('cancel'),utteranceEndToFinalMs:times('tail')
}))
}
