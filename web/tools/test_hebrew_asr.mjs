import {build,files,matches} from '../public/asr/core.js'
import {execFileSync} from 'node:child_process'
import fs from 'node:fs'
import {strict as assert} from 'node:assert'
// Run from the Site project root with Node 24 and FFmpeg installed.
// node tools/test_hebrew_asr.mjs /path/to/selected /path/to/models/he
// Prepare the two directories from the Genie kit's selected/ and live/get_stream.py.
const [base,model]=process.argv.slice(2)
assert(base&&model,'Supply two directories with selected WAVs plus JSON and the Hebrew model files')
const mem=new Map()
let count=0
globalThis.caches={open:async k=>({match:async k=>mem.get(k)?.clone(),put:async(k,r)=>mem.set(k,r)})}
const download=async url=>{
  const name=url.split('/').pop()
  count++
  return new Response(fs.readFileSync(name==='asr.wasm'?'public/asr/prebuilt/asr.wasm':model+'/'+name))
}
const t=performance.now()
const r=await build(()=>{},download)
console.log('load',performance.now()-t,count)
assert.equal(count,5)
assert.equal(r.feed(new Float32Array(0),true),'')
assert.throws(()=>r.feed(new Float32Array(16000*46),false))
const clean=s=>s.replace(/[^א-ת ]/g,'').replace(/ +/g,' ').trim()
const distance=(a,b)=>{
 const y=b.split(' '),x=a.split(' '),row=Array.from({length:y.length+1},(_,i)=>i)
 for(let j=1;j<=x.length;j++){
  let last=row[0];row[0]=j
  for(let i=1;i<=y.length;i++){
    const old=row[i];row[i]=Math.min(row[i]+1,row[i-1]+1,last+(x[j-1]!==y[i-1]))
    last=old
  }
 }
 return row.at(-1)
}
const vals=[]
for(const f of fs.readdirSync(base).filter(s=>s.endsWith('.wav'))){
 const source=JSON.parse(fs.readFileSync(base+'/'+f.replace('.wav','.json'))).source
 const b=execFileSync('ffmpeg',['-nostdin','-v','error','-i',base+'/'+f,'-ar','16000','-ac','1','-f','f32le','pipe:1'])
 const x=new Float32Array(b.buffer,b.byteOffset,b.length/4)
 let partial=0
 const start=performance.now()
 for(let i=0;i<x.length;i+=3200){
   const p=r.feed(x.subarray(i,i+3200))
   if(p&&!partial)partial=Math.min(i+3200,x.length)/16
 }
 const out=r.feed(new Float32Array(),true),ms=performance.now()-start
 const v={f,ms,partial,len:x.length/16,err:distance(clean(source),clean(out)),n:clean(source).split(' ').length}
 vals.push(v)
}
assert.equal(vals.length,84)
const sum=k=>vals.reduce((v,x)=>v+x[k],0)
const median=k=>{const a=vals.map(x=>x[k]).sort((a,b)=>a-b);return (a[a.length/2-1]+a[a.length/2])/2}
console.log({n:vals.length,words:sum('n'),errors:sum('err'),medianMs:median('ms'),medianFirstPartial:median('partial'),partials:vals.filter(x=>x.partial).length,rtf:sum('ms')/sum('len'),exact:vals.filter(x=>!x.err).length})
assert.equal(sum('n'),520);assert.ok(sum('err')<=12);assert.ok(vals.filter(x=>x.partial).length>=83)
r.dispose()
const u=await build(()=>{},download)
assert.equal(count,5)
u.dispose()
console.log('cache reload passed')
