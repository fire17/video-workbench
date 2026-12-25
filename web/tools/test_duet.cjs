/* Run from dist. The device, UI, stream and elapsed wait are controlled doubles.
   The shipped practice controller, matcher, endpoint, worklet and speech are real. */
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),cp=require('node:child_process')
const cfg=JSON.parse(fs.readFileSync('bank.json'))
const read=(name,i)=>{
 const b=cp.execFileSync('ffmpeg',['-v','error','-i','bank/'+name+'-'+i+'-1.mp3','-f','f32le','-ar','24000','-ac','1','pipe:1'])
 const pcm=new Float32Array(24000*7+2048)
 pcm.set(new Float32Array(b.buffer,b.byteOffset,b.byteLength/4),8192)
 return pcm
}
const ids={},$=name=>ids[name]??={textContent:'',children:[],add(){},replaceChildren(){this.children=[]}}
const el=(t,parent,cls,value)=>{const o={textContent:value,children:[]};parent.children.push(o);return o}
let tap,track,prompt=null,stopCount=0,worklet,events={},plays=0
const audio=new EventTarget()
audio.play=async()=>{assert(!track.enabled);assert(fs.existsSync(audio.src));plays++}
const stream=()=>{track={enabled:true,stop(){this.stopped=true;this.enabled=false;stopCount++}};return {getAudioTracks:()=>[track],getTracks:()=>[track]}}
const ctx={console,atob,Float32Array,WebAssembly,Option:class {},$,el,cfg,voice:'noa',level:86,dynamic:true,
 put:(n,s)=>$(n).textContent=s,press:(node,mode)=>node.pressed=mode,
 navigator:{mediaDevices:{getUserMedia:()=>prompt||Promise.resolve(stream())}},
 sound:{open:async()=>{},shape(){},el:audio,ctx:{sampleRate:24000,audioWorklet:{addModule:async()=>{}},destination:null,createMediaStreamSource:()=>({connect(){},disconnect(){}})}},
 document:{addEventListener(k,f){events[k]=f}},line:s=>$('line').textContent=s,status:s=>$('now').textContent=s,
 resetPreview(){},performance,AudioWorkletProcessor:class{constructor(){this.port={postMessage:x=>tap.port.onmessage?.({data:x})}}},
 registerProcessor(name,c){worklet=c},
 AudioWorkletNode:class{constructor(){tap=this;this.port={close(){}};this.capture=new worklet()}connect(){}disconnect(){}},
 setTimeout:(f,ms)=>setTimeout(f,ms===300?0:ms),clearTimeout}
ctx.window=ctx;ctx.stopLab=()=>ctx.cancelExercise()
vm.createContext(ctx)
for(let f of ['mic-worklet','matcher','endpoint','practice'])vm.runInContext(fs.readFileSync(f+'.js','utf8'),ctx)
const settle=()=>new Promise(r=>setTimeout(r,16))
async function partner(){
 assert(!track.enabled);audio.dispatchEvent(new Event('ended'));await settle();assert(track.enabled)
}
function feed(pcm){
 const a=tap
 for(let j=0;j<pcm.length&&a.port.onmessage;j+=128)a.capture.process([[pcm.subarray(j,j+128)]])
}
async function test(){
 for(const v of ['lily','sara','jonathan','michael','yael']){
   $('duet').onclick();await settle();assert($('duet').pressed)
   for(let i=2;i<=6;i+=2){
     assert(audio.src.startsWith('bank/noa-'+(i-1)+'-'));await partner()
     assert.equal($('line').textContent,cfg.lines[i])
     feed(read(v,i));await settle();assert(!track.enabled)
   }
   assert(track.stopped);assert.equal($('duetLog').children.length,6);assert(!$('duet').pressed)
 }
 assert.equal(plays,15)
 $('duet').onclick();await settle();await partner();feed(read('lily',3));assert(track.stopped);assert.equal(plays,16)
 $('duet').onclick();await settle();await partner();ctx.document.hidden=true;events.visibilitychange();assert(track.stopped);assert.equal($('duetLog').children.length,0)
 ctx.document.hidden=false
 $('duet').onclick();await settle();$('duet').onclick();assert(track.stopped)
 audio.dispatchEvent(new Event('ended'));await settle();assert(!track.enabled)
 let resolve;prompt=new Promise(r=>resolve=r)
 $('duet').onclick();await settle();$('duet').onclick();resolve(stream());await settle();assert(track.stopped)
 prompt=null
 $('practiceBtn').onclick();await settle();feed(read('yael',1));assert(track.stopped)
 assert.match($('practiceStatus').textContent,/WebAssembly/)
 assert.equal(stopCount,10)
 console.log('Passed 5 complete six-turn duets, wrong reply, hidden page, stop during playback, late permission grant, solo and ten track releases.')
}
test().catch(e=>{console.error(e);process.exitCode=1})
