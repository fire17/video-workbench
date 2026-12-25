// Alternate execution order to reduce warmup and CPU frequency bias.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict')
const src=fs.readFileSync('matcher.js','utf8'),dir=process.argv[2]||'cache'
const instantiate=enable=>{
 const target={}
 const init=vm.runInThisContext('(function(window,WebAssembly){'+src+'\n})')
 init(target,enable?WebAssembly:undefined)
 return target.genieMatch
}
const scalar=instantiate(false),accelerated=instantiate(true)
assert.equal(scalar.backend,'js');assert.equal(accelerated.backend,'wasm')
const split=JSON.parse(fs.readFileSync(dir+'/split.json'))
const keys=Object.keys(split).filter(k=>split[k]==='test'&&!k.startsWith('other_'))
assert.equal(keys.length,105)
const read=k=>{const b=fs.readFileSync(dir+'/'+k+'.pcm');return Float32Array.from(new Int16Array(b.buffer,b.byteOffset,b.length/2),x=>x/32768)}
const timing={js:[],wasm:[]}
for(let i=-8;i<keys.length*2;i++){
 const k=keys[(i+keys.length)%keys.length],x=read(k)
 const z=[]
 for(const f of i%2?[scalar,accelerated]:[accelerated,scalar]){
   const t=performance.now();const y=f(x,16000);const dt=performance.now()-t
   if(i>=0)timing[f.backend].push(dt)
   z.push(y)
 }
 assert.equal(JSON.stringify(z[0]),JSON.stringify(z[1]),k)
}
const result={}
for(const [k,y] of Object.entries(timing)){
 y.sort((a,b)=>a-b);result[k]={n:y.length,medianMs:y[Math.floor(y.length*.5)],p95Ms:y[Math.floor(y.length*.95)]}
}
console.log(JSON.stringify(result,null,2))
