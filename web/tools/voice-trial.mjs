// Node 24, FFmpeg. Real time, no network. Arguments: ASR_DIR TTS_DIR OUTPUT_PREFIX [GGUF [public/dicta/phone-model.mjs]]
// CPU/WebAssembly models and live browser controller. Replace WebAudio hardware only.
// Output is a stereo mix of near-end input and actual playback. Preserve quiet intervals.
import fs from 'node:fs'
import path from 'node:path'
import {pathToFileURL} from 'node:url'
import {Worker,workerData,parentPort} from 'node:worker_threads'
import {execFileSync} from 'node:child_process'
import {setTimeout as wait} from 'node:timers/promises'
import '../public/duplex.js'
import '../public/knowledge.js'
import '../public/conversation.js'
import '../public/hints.js'
if(workerData){
 const {url,asr,tts}=workerData
 globalThis.self=globalThis
 globalThis.postMessage=(msg,p)=>parentPort.postMessage(msg,p)
 globalThis.fetch=async input=>{
   const u=new URL(input),f=path.basename(u.pathname)
   const name=f==='model.onnx'?'renikud.onnx':f.startsWith('he_IL')?'piper.onnx':f
   const file=f.endsWith('.wasm')?u:path.join(url.includes('/tts/')?tts:asr,name)
   return new Response(await fs.openAsBlob(file),{headers:{'Content-Type':f.endsWith('.wasm')?'application/wasm':'application/octet-stream'}})
 }
 await import(url)
 parentPort.on('message',data=>self.onmessage({data}))
}else{
 const [asr,tts,out,gguf,adapter]=process.argv.slice(2)
 if(!out)throw Error('Provide ASR_DIR TTS_DIR OUTPUT_PREFIX')
 globalThis.document={currentScript:{}}
 globalThis.Worker=class{
   constructor(url){
    this.w=new Worker(new URL(import.meta.url),{workerData:{asr,tts,url:url.href}})
    this.w.on('message',data=>this.onmessage?.({data}))
    this.w.on('error',err=>{console.error(err);process.exit(1)})
   }
   postMessage(msg,t){this.w.postMessage(msg,t)}
   terminate(){this.w.terminate()}
 }
 for(const f of ['asr/genie-asr.js','tts/genie-speak.js']){
   document.currentScript.src=pathToFileURL(path.resolve('public',f)).href
   await import(document.currentScript.src)
 }
 await Promise.all([GenieASR.load(),GenieSpeak.load()])
 const turns=process.env.TRIAL?JSON.parse(fs.readFileSync(process.env.TRIAL)):gguf?
  ['למה העלים של העצים ירוקים?','מה עיר הבירה של יפן?']:
  ['מה העיר בירה של יפן?','ושל צרפת?','לא, התכוונתי לספרד.','מה עיר הבירה של קנדה, של יפן ושל צרפת?','תעצרי בבקשה.','כמה זה שבע כפול שמונה?']
 const interruptAt=Number(process.env.OVERLAP??(gguf?-1:4))
 const clips=[]
 for(const text of turns){
   if(process.env.STANDARD){const b=execFileSync("ffmpeg",["-v","error","-i","public/trial/"+(clips.length+1)+".wav","-f","f32le","pipe:1"]);clips.push(new Float32Array(b.buffer,b.byteOffset,b.length/4));continue}
   const {pcm,rate}=await GenieSpeak.synth(text)
   const b=execFileSync('ffmpeg',['-nostdin','-loglevel','error','-f','f32le','-ar',String(Math.round(rate*Number(process.env.SPEED||1))),'-ac','1','-i','pipe:0','-ar','24000','-ac','1','-f','f32le','pipe:1'],{input:Buffer.from(pcm.buffer,pcm.byteOffset,pcm.byteLength)})
   const z=new Float32Array(b.buffer,b.byteOffset,b.length/4)
   let i=0,j=z.length
   while(i<j&&Math.abs(z[i])<.004)i++
   while(j>i&&Math.abs(z[j-1])<.004)j--
   clips.push(z.slice(i,j))
 }
 let model={interrupt(){},async generate(){log('unhandled');throw Error('No GGUF enabled in this test')}}
 if(gguf){
   process.argv.splice(2,5,gguf,adapter||'public/dicta/phone-model.mjs')
   if(process.env.THREADS)process.argv.push('--threads')
   model=(await import('./thread-shim.mjs')).m
   await model.prepare(GenieCall.systemPrompt('auto'))
 }
 const events=[],mix=[],echo=[],rows=[]
 let play=null,tick=0,begin=performance.now(),worst=0
 function log(type,value){const entry={ms:20*tick,wall:Math.round(performance.now()-begin),type,value};events.push(entry);console.log(entry.ms,type,value??'')}
 const ui={ready(){},interim(){},note:s=>log('note',s),activity:s=>log('activity',s),route:s=>log('route',s),
   fail(s){throw Error(s)},turn(role,text){let r={role,text};rows.push(r);if(text)log(role,text);return r},append(r,s){r.text+=s;log(r.role,s)}}
 globalThis.AudioWorkletNode=class{port={close(){}};connect(){}disconnect(){}}
 let target=1,gain=1,tc=.02
 const ctx={state:'running',destination:{},get currentTime(){return tick*.02},audioWorklet:{async addModule(){}},
  createMediaStreamSource(){return{connect(){},disconnect(){}}},
  createGain(){return {connect(){},disconnect(){},gain:{get value(){return gain},set value(v){target=gain=v},cancelScheduledValues(){},setTargetAtTime(v,_,s){target=v;tc=s;log('gain',v)}}}},
  createBuffer(_,n,rate){let pcm=new Float32Array(n);return {pcm,rate,duration:n/rate,getChannelData(){return pcm}}},
  createBufferSource(){return {pos:0,playbackRate:{value:1},connect(){},disconnect(){},start(){play=this;log('start')},stop(){if(play===this){play=null;log('cut')}}}}
 }
 const local=new GenieCall.Local(ui,{deviceVoice:'neural',level:62,dynamic:true,address:'auto',timing:'medium'},model,GenieASR)
 await local.connect({},ctx)
 const interrupt=local.interrupt.bind(local)
 local.interrupt=()=>{if(local.busy&&!play)log('cancelBetween');interrupt()}
 let next=0,when=20,input,position=0,hold=false,finished=false,waiting=0,first=false
 begin=performance.now()
 for(;tick<8000;tick++){
   const lag=performance.now()-begin-20*tick
   if(lag<0)await wait(-lag)
   worst=Math.max(worst,lag)
   if(next===interruptAt&&first&&!input&&when===Infinity)when=tick+20
   if(tick===when){
     if(next===clips.length){finished=true;break}
     log('input',turns[next]);input=clips[next++];position=0;when=Infinity;hold=false;first=false
   }
   const frame=new Float32Array(960),stereo=new Float32Array(960),ref=frame.subarray(480)
   let loud=0
   for(let i=0;i<480;i++){
     const near=input?.[position++]||0
     let far=0
     if(play){
       const {pcm,rate}=play.buffer,j=Math.floor(play.pos),fraction=play.pos-j
       far=(pcm[j]||0)*(1-fraction)+(pcm[j+1]||0)*fraction
       play.pos+=rate*play.playbackRate.value/24000
       if(play.pos>=pcm.length){const prev=play;play=null;prev.onended?.();log('ended')}
     }
     gain+=(target-gain)*(1-Math.exp(-1/(24000*tc)))
     ref[i]=far*=gain
     loud=Math.max(loud,Math.abs(far))
     frame[i]=near+.29*(echo[0]?.[i]||0)
     stereo[2*i]=.85*near+.49*far
     stereo[2*i+1]=.49*near+.85*far
   }
   echo.push(ref.slice());if(echo.length>4)echo.shift()
   mix.push(Buffer.from(stereo.buffer))
   if(!first&&loud>.004&&(interruptAt<0||next!==interruptAt+1)){first=true;log('audible')}
   if(input&&position>=input.length){log('inputEnd',Math.round(1000*(position-input.length)/24000));input=null;hold=true;waiting=tick}
   local.tap.port.onmessage({data:frame})
   if(hold&&when===Infinity&&!local.boundary?.pending&&tick-waiting>60&&!local.ear.active&&!local.busy&&!play&&(!local.tasks||tick-waiting>68))when=tick+21
 }
 local.close();await GenieASR.dispose();await GenieSpeak.dispose();await model.dispose?.()
 const gaps=events.flatMap((e,i)=>{if(e.type!=='audible')return []
   const last=events.slice(0,i).reverse().find(x=>['input','inputEnd'].includes(x.type))
   return last?.type==='inputEnd'?[e.ms-last.ms-20+last.value]:[]})
 fs.writeFileSync(out+'.json',JSON.stringify({turns,rows,finished,worst,events,gaps},null,2))
 execFileSync('ffmpeg',['-y','-nostdin','-v','error','-f','f32le','-ar','24000','-ac','2','-i','pipe:0','-b:a','112k',out+'.mp3'],{input:Buffer.concat(mix)})
 console.log({gaps,worst,finished})
 process.exit(finished?0:1)
}
