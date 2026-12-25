'use strict'
const pcm=(()=>{
 let engine
 const ready=fetch('./audio.wasm').then(r=>r.arrayBuffer()).then(b=>WebAssembly.instantiate(b)).then(({instance})=>{engine=instance.exports;return true}).catch(()=>false)
 function view(n){
  const m=engine.memory
  if(n*4>m.buffer.byteLength)m.grow(Math.ceil((n*4-m.buffer.byteLength)/65536))
  return new Float32Array(m.buffer,0,n)
 }
 function meter(x){
  if(!engine||!x.length)return null
  view(x.length).set(x);return Math.sqrt(engine.sum2(0,x.byteLength)/x.length)
 }
 function master(data,power){
  if(!engine||!data.length)throw Error('missing wasm')
  const floats=view(data.length);floats.set(data)
  let hi=engine.peak(0,data.byteLength),avg=Math.sqrt(engine.sum2(0,data.byteLength)/data.length)
  if(!(avg>.000001&&hi<=2))throw Error('empty audio')
  const tilt=(power-50)*.0024
  engine.render(0,data.byteLength,Math.min(.122/avg,.944/(hi*(1+Math.abs(tilt)*2))),tilt)
  return floats.slice()
 }
 function wav(parts,rate){
  const size=parts.reduce((n,a)=>n+a.length,0)*2
  const b=new ArrayBuffer(size+44),v=new DataView(b),w=(i,t)=>{for(let j=0;j<t.length;j++)v.setUint8(i+j,t.charCodeAt(j))}
  w(0,'RIFF');v.setUint32(4,size+36,true);w(8,'WAVEfmt ');v.setUint32(16,16,true)
  v.setUint16(20,1,true);v.setUint16(22,1,true);v.setUint32(24,rate,true);v.setUint32(28,rate*2,true)
  v.setUint16(32,2,true);v.setUint16(34,16,true);w(36,'data');v.setUint32(40,size,true)
  let k=44;for(const a of parts)for(const f of a){v.setInt16(k,Math.round(Math.max(-1,Math.min(1,f))*32767),true);k+=2}
  return b
 }
 return {ready,meter,master,wav}
})()
