/* One short practice attempt. Changes in energy alone cannot finish an attempt.
   Two matching acoustic decisions and a quiet tail must agree. No background recording. */
;(function(root){
'use strict'
root.GenieSegment=class GenieSegment{
 constructor(rate){
   if(!Number.isInteger(rate)||rate<8000||rate>48000)throw RangeError('sample rate')
   this.rate=rate;this.hop=Math.round(rate*.02);this.samples=new Float32Array(Math.ceil(7.45*rate))
   this.n=0;this.offset=0;this.profile=[];this.last=null;this.next=Math.round(rate*1.12);this.stop=false
 }
 clear(){this.samples.fill(0);this.n=0;this.stop=true}
 feed(block){
   if(this.stop||!block?.length)return null
   const src=block.subarray(0,this.samples.length-this.n)
   this.samples.set(src,this.n);this.n+=src.length
   const h=this.hop
   for(;this.offset+h<=this.n;this.offset+=h){
     let energy=0
     for(let i=this.offset;i<this.offset+h;i++)energy+=this.samples[i]*this.samples[i]
     this.profile.push(energy/h)
   }
   if(this.n<this.next)return null
   this.next=this.n+Math.round(this.rate*.205)
   const m=root.genieMatch(this.samples.subarray(0,this.n),this.rate)
   const prior=this.last;this.last=m
   if(m.index<0||m.index!==prior?.index)return {index:-1,done:false}
   const sorted=this.profile.slice().sort((a,b)=>a-b)
   const floor=sorted[Math.floor(sorted.length*.08)],loud=sorted[Math.floor(sorted.length*.9)]
   const gate=Math.min(loud*.065,Math.max(loud*.003,floor*2.9))
   const quiet=this.profile.slice(-18).every(e=>e<=gate)
   const done=quiet&&m.score>.54&&m.gap>.16&&prior.score>.5
   if(done)this.stop=true
   return {index:m.index,done}
 }
}
})(typeof window!=='undefined'?window:globalThis)
