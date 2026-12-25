/* Dual mono inputs (mic + actual playback). No samples are gated at the client. */
const WORKLET=`class Tap extends AudioWorkletProcessor {
 constructor(){super();this.buf=new Float32Array(960);this.n=0}
 process(inputs){
   const mic=inputs[0][0],ref=inputs[1][0]
   for(let i=0;i<128;i++){
     this.buf[this.n]=mic?mic[i]:0
     this.buf[480+this.n]=ref?ref[i]:0
     if(++this.n===480){
       this.port.postMessage(this.buf,[this.buf.buffer])
       this.buf=new Float32Array(960);this.n=0
     }
   }
   return true
 }
}
registerProcessor("tap",Tap)`
class Sound {
 constructor(send,onstate){this.send=send;this.onstate=onstate;this.sources=new Set;this.when=0;this.vol=0;this.level=70;this.muted=false;this.id=0}
 async open(){
   if(!this.ctx){
     const c=this.ctx=new AudioContext({sampleRate:24000,latencyHint:'interactive'})
     if(c.sampleRate!==24000)throw Error('24 kHz אינו נתמך בדפדפן הזה')
     this.gain=c.createGain()
     this.eq=c.createBiquadFilter();this.eq.type='highshelf';this.eq.frequency.value=2800
     this.analyser=c.createAnalyser();this.analyser.fftSize=512;this.meter=new Float32Array(512)
     this.eq.connect(this.gain).connect(this.analyser).connect(c.destination)
     this.el=new Audio;this.el.preload='auto';this.el.setAttribute('playsinline','')
     this.input=c.createMediaElementSource(this.el);this.input.connect(this.eq)
   }
   await this.ctx.resume()
 }
 shape(level,original=level){
   this.level=level
   if(!this.ctx)return
   this.eq.gain.setTargetAtTime((level-50)*.044,this.ctx.currentTime,.035)
   this.el.playbackRate=Math.max(.89,Math.min(1.11,1+(level-original)*.00105))
   // A small immediate change on the active clause. Future phoneme contours are regenerated.
   for(const s of this.sources)if(s.at<this.ctx.currentTime&&s.end>this.ctx.currentTime)
     s.playbackRate.setTargetAtTime(1+Math.max(0,level-s.power)*.00025,this.ctx.currentTime,.03)
 }
 rms(){
   if(!this.analyser)return 0
   this.analyser.getFloatTimeDomainData(this.meter)
   let energy=0;for(let v of this.meter)energy+=v*v
   this.vol=this.vol*.7+Math.min(1,(pcm.meter(this.meter)??Math.sqrt(energy/512))*5)*.3;return this.vol
 }
 duck(){
   if(!this.gain)return
   const now=this.ctx.currentTime;this.gain.gain.cancelScheduledValues(now)
   this.gain.gain.setTargetAtTime(.22,now,.027);this.gain.gain.setTargetAtTime(1,now+1.25,.105)
 }
 restore(){if(this.ctx){let t=this.ctx.currentTime;this.gain.gain.cancelScheduledValues(t);this.gain.gain.setTargetAtTime(1,t,.032)}}
 start(id){this.flush();this.id=id}
 header(e){if(e.id===this.id)this.current={...e,got:0}}
 packet(ab){
   const d=new DataView(ab),id=d.getUint32(0,true),n=d.getUint32(4,true),info=this.current
   if(!info||id!==this.id||n!==info.n)return
   const c=this.ctx,samples=new Int16Array(ab,8)
   const b=c.createBuffer(1,samples.length,24000),arr=b.getChannelData(0)
   for(let j=0;j<arr.length;j++)arr[j]=samples[j]/32768
   const s=c.createBufferSource();s.buffer=b;s.connect(this.eq)
   const first=!info.got;info.got+=samples.length
   const end=info.got===info.frames
   this.when=Math.max(c.currentTime+.04,this.when)+(first&&n>0?.115:0)
   s.at=this.when;s.end=this.when+b.duration;s.power=info.level;this.when=s.end
   if(first){
     const fire=()=>{if(this.id===id&&this.sources.has(s))this.onstate('say',info)}
     s.timer=setTimeout(fire,Math.max(0,1000*(s.at-c.currentTime)-12))
   }
   if(!this.sources.size)this.send({type:'playing',value:true})
   this.sources.add(s)
   s.onended=()=>{
     if(!this.sources.delete(s)||id!==this.id)return
     s.disconnect()
     if(end)this.send({type:'heard',id,n})
     if(!this.sources.size){this.send({type:'playing',value:false});this.onstate('empty',{})}
   }
   s.start(s.at)
 }
 flush(){
   for(const s of this.sources){s.onended=null;clearTimeout(s.timer);try{s.stop();s.disconnect()}catch{}}
   this.sources.clear();this.id=-1;this.when=0;this.current=null;this.restore()
 }
 async listen(track){
   const c=this.ctx,dsp=new Duplex(24000)
   if(!this.worklet){
      const blob=URL.createObjectURL(new Blob([WORKLET],{type:'text/javascript'}))
      try{await c.audioWorklet.addModule(blob);this.worklet=true}finally{URL.revokeObjectURL(blob)}
   }
   this.micro=c.createMediaStreamSource(track)
   this.tap=new AudioWorkletNode(c,'tap',{numberOfInputs:2,numberOfOutputs:1,outputChannelCount:[1],channelCount:1,channelCountMode:'explicit'})
   this.micro.connect(this.tap,0,0);this.gain.connect(this.tap,0,1);this.tap.connect(c.destination)
   this.tap.port.onmessage=({data})=>{
      const playing=!!this.sources.size
      dsp.reference(data.subarray(480))
      const m=dsp.process(data.subarray(0,480),playing)
      const payload=new ArrayBuffer(972),voice=new Int16Array(payload,12)
      new Float32Array(payload,0,3).set([Number(playing),m.probability,m.echo])
      if(!this.muted)for(let i=0;i<480;i++)voice[i]=Math.round(Math.min(1,Math.max(-1,m.clean[i]))*32767)
      this.send(payload)
   }
 }
 unplug(){
    this.micro?.disconnect()
    if(this.tap){this.tap.port.onmessage=null;this.gain.disconnect(this.tap);this.tap.disconnect();this.tap.port.close()}
    this.tap=null;this.micro=null;this.muted=false;this.flush()
 }
}
