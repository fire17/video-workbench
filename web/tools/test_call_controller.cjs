// Run with node tools/test_call_controller.cjs from site/. No network or browser.
// Real controller, DSP and worklet. Model, peer, microphone and playback ports are controlled doubles.
const vm=require('node:vm'),fs=require('node:fs'),assert=require('node:assert/strict')
const tick=()=>new Promise(ok=>setImmediate(ok))
const later=()=>{let resolve;const promise=new Promise(ok=>resolve=ok);return {promise,resolve}}
const timers=new Map(),packets=[],nodes=[],captions=[],errors=[],partials=[],rows=[],stages=[]
let timer=0,clock=1000,ready=0,processor,rtc,sdp,serial=0
const node=()=>({outputs:[],connect(...args){this.outputs.push(args)},disconnect(){this.disconnected=true}})
const stream={getAudioTracks:()=>[{kind:'audio'}]}
const ctx={currentTime:0,state:'running',audioWorklet:{addModule:async()=>{}},destination:{},
 createMediaStreamSource:node,createGain:node,
 createBuffer:(channels,n,rate)=>{assert.equal(rate,22050);return {duration:n/rate,getChannelData:()=>new Float32Array(n)}},
 createBufferSource(){
   const s={...node(),playbackRate:{setTargetAtTime(v){this.value=v}},start(){this.started=true},stop(){this.stopped=true}}
   nodes.push(s);return s
 }}
const ui={ready(){ready++},activity:t=>stages.push(t),note(){},interim:t=>partials.push(t),
 turn(role,text){const row={role,text};rows.push(row);return row},
 append:(row,t)=>row.text+=t,cloudText:(role,m)=>captions.push([role,m.delta]),fail:e=>errors.push(e)}
const env={AbortController,Float32Array,performance:{now:()=>clock++},crypto:{randomUUID:()=>String(++serial)},
 setTimeout:(fn,ms)=>{timers.set(++timer,{fn,ms});return timer},clearTimeout:n=>timers.delete(n),
 registerProcessor:(id,c)=>{assert.equal(id,'live-input');processor=c},
 AudioWorkletProcessor:class{constructor(){this.port={postMessage:f=>packets.push(f.slice())}}},
 AudioWorkletNode:class{constructor(c,id,p){assert.equal(p.numberOfInputs,2);Object.assign(this,node(),{port:{close(){this.closed=true}}})}},
 Audio:class{setAttribute(){}pause(){this.paused=true}async play(){}},
 RTCPeerConnection:class{
  constructor(){rtc=this;this.iceGatheringState='complete'}
  addTrack(t){assert.equal(t.kind,'audio')}
  createDataChannel(label){assert.equal(label,'oai-events');return this.channel={readyState:'open',sent:[],send(msg){this.sent.push(JSON.parse(msg).type)},close(){this.closed=true}}}
  async createOffer(){return {type:'offer',sdp:'offer'}}
  async setLocalDescription(o){this.localDescription=o}
  async setRemoteDescription(o){this.answer=o.sdp}
  close(){this.closed=true}
 },
 fetch:async(url,o)=>{assert.equal(url,'/api/voice');assert.equal(o.method,'POST');sdp=JSON.parse(o.body);return {ok:true,json:async()=>({sdp:'answer'})}}
}
vm.createContext(env)
for(const file of ['duplex','call-mic','conversation'])vm.runInContext(fs.readFileSync('public/'+file+'.js','utf8'),env,{filename:file+'.js'})
const {Local,Cloud,intent}=env.GenieCall
const config={deviceVoice:'neural',timing:'medium',dynamic:true,level:70,address:'m',voice:'marin'}
const sound={pcm:new Float32Array(480),rate:22050}
async function test(){
 const mic=new processor()
 for(let i=0;i<1024;i+=128){
  const x=Float32Array.from({length:128},(_,j)=>i+j+1)
  mic.process([[x],[x.map(a=>-a)]],[])
 }
 assert.equal(packets.length,2)
 for(let j=0;j<960;j++){
  const p=packets[Math.floor(j/480)]
  assert.equal(p[j%480],j+1);assert.equal(p[480+j%480],-j-1)
 }
 for(let i=0;i<4;i++)mic.process([[],[]],[[new Float32Array(128)]])
 assert(packets[2].slice(64,480).every(x=>!x));assert(packets[2].slice(544).every(x=>!x))
 for(const [s,ref,b,expected] of [['כן אני איתך','',true,'backchannel'],['אוקיי','',false,'reply'],
   ['רגע, חכי שנייה!','',true,'stop'],['דבר חדש','',true,'reply'],['איפה השלט','אמרתי איפה השלט',true,'echo'],['...','',false,'empty']])assert.equal(intent(s,ref,b),expected)
 let recognition='',resets=0,lateDelta
 const asr={feed:async()=>recognition,reset:async()=>{resets++}}
 const model={interrupt(){},async generate(msgs,emit,signal){lateDelta=emit;emit('שלום לך.');assert(!signal.aborted)}}
 const local=new Local(ui,config,model,asr)
 await local.connect(stream,ctx)
 assert.equal(ready,1);assert.equal(local.speaker.outputs[1][0],local.tap);assert.equal(local.speaker.outputs[1][2],1)
 const callback=local.tap.port.onmessage
 let frames=0
 local.ear.frame=(a,b)=>{frames++;assert.equal(a[16],17);assert.equal(b[16],-17)}
 callback({data:packets[0]})
 const pending=later();recognition=pending.promise
 local.consume(sound.pcm,true);await tick();local.setMute(true);callback({data:packets[0]})
 pending.resolve('ישן');await local.tasks;assert.equal(rows.length,0);assert.equal(frames,1);assert.equal(resets,1)
 local.setMute(false);await local.tasks;callback({data:packets[0]});assert.equal(frames,2)
 const hold=later();let calls=0
 env.GenieSpeak={synth:()=>{calls++;return hold.promise}}
 local.ask('לפני ביטול');await tick();assert.equal(calls,1)
 local.interrupt();hold.resolve(sound);lateDelta('ישן');await tick()
 assert.equal(nodes.length,0);assert.equal(local.history.length,0);assert.equal(rows.at(-1).text,'שלום לך.')
 local.ask('בזמן השמעה');await tick()
 const first=nodes[0],end=first.onended
 assert(first.started&&local.voicing);assert.equal(first.outputs[0][0],local.speaker)
 const initial=first.playbackRate.value;local.express(99,false);assert.notEqual(first.playbackRate.value,initial)
 for(const [s,final] of [['כן',true],['שלום לך',true],['רגע',false]]){recognition=s;local.consume(sound.pcm,final);await local.tasks;assert(local.voicing)}
 recognition='עצרי בבקשה';local.consume(sound.pcm,false);await local.tasks;await tick()
 assert(first.stopped&&first.disconnected&&!local.voicing);assert.equal(local.history.length,0)
 local.ask('עוד פעם');await tick();end();assert(local.voicing)
 nodes[1].onended();await tick();assert.equal(local.history.length,2);assert(!local.busy)
 local.close();callback({data:packets[0]});assert.equal(frames,2);assert(local.tap.port.closed&&local.source.disconnected&&local.speaker.disconnected)
 const count=rows.length
 const listen=new Local(ui,{...config,listenOnly:true},null,asr)
 recognition='עצור';listen.consume(sound.pcm,true);await listen.tasks
 assert.equal(rows.length,count+1);assert.equal(rows.at(-1).text,'עצור');listen.close()
 const cloud=new Cloud(ui,config)
 await cloud.connect(stream);const pipe=rtc.channel,inject=pipe.onmessage
 assert.equal(sdp.sdp,'offer');assert.equal(rtc.answer,'answer');assert.equal(ready,1)
 const send=(type,delta)=>inject({data:JSON.stringify({type,delta})})
 send('session.started');send('session.started');assert.equal(ready,2)
 send('session.input_transcript.delta','שלום ');send('session.output_transcript.delta',' לך')
 assert.deepEqual(captions,[['me','שלום '],['ai',' לך']])
 cloud.setMute(true);cloud.setMute(false);cloud.express(50,true)
 cloud.close();assert(cloud.audio.paused&&cloud.abort.signal.aborted)
 assert.deepEqual(pipe.sent,['session.input_audio.mute','session.input_audio.unmute','session.close'])
 send('session.input_transcript.delta','late');assert.equal(captions.length,2)
 send('session.closed');assert(pipe.closed&&rtc.closed)
 assert.equal(timers.size,0);assert.deepEqual(errors,[])
 console.log('PASS audio frame alignment, mic mute, stale ASR, cancelled generation and playback, intent, history, listen-only, WebRTC signaling, transcripts, closure')
}
test().catch(e=>{console.error(e);process.exitCode=1})
