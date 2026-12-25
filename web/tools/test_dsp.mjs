import fs from 'node:fs'
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import vm from 'node:vm'
const wasm=fs.readFileSync('audio.wasm')
const module=new WebAssembly.Module(wasm)
const {exports:e}=new WebAssembly.Instance(module)
const x=Float32Array.from({length:15990},(_,i)=>Math.sin(.1673*i)*.413)
const floats=new Float32Array(e.memory.buffer)
floats.set(x);floats.set(x,x.length)
assert.equal(e.distance(0,x.byteLength,x.byteLength),0)
assert.ok(Math.abs(e.peak(0,x.byteLength)-.413)<.0001)
assert.ok(Math.abs(e.sum2(0,x.byteLength)-x.reduce((s,v)=>s+v*v,0))<.01)
const ctx={fetch:async()=>({arrayBuffer:async()=>wasm}),console}
vm.runInNewContext(fs.readFileSync('pcm.js','utf8')+';this.k=pcm',ctx)
assert.ok(await ctx.k.ready)
let peak=0,tmin=100,tmax=0
for(let name of fs.readdirSync('bank')){
 const data=execFileSync('ffmpeg',['-v','error','-xerror','-nostdin','-i','bank/'+name,'-ac','1','-ar','24000','-f','f32le','-'],{maxBuffer:4000000})
 const input=new Float32Array(data.buffer,data.byteOffset,data.byteLength/4)
 const suffix=+name.slice(-5,-4)
 const start=performance.now(),pcm=ctx.k.master(input,[6,50,97][suffix])
 const t=performance.now()-start
 const rms=ctx.k.meter(pcm)
 assert.ok(.008<rms && rms<.155,name+' '+rms)
 peak=Math.max(peak,pcm.reduce((p,v)=>Math.max(p,Math.abs(v)),0))
 tmin=Math.min(tmin,t);tmax=Math.max(tmax,t)
 if(name==='noa-0-1.mp3')fs.writeFileSync(process.argv[2],Buffer.from(ctx.k.wav([pcm],24000)))
}
assert.ok(peak<=.971)
console.log({clips:fs.readdirSync('bank').length,peak,tmin,tmax})
