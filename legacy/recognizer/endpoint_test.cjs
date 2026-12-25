// Play resampled test clips in the actual 2,048 sample chunks from the audio worklet.
const fs=require('node:fs'),assert=require('node:assert/strict')
require('./matcher.js');require('./endpoint.js')
const dir=process.argv[2]||'cache',phase=process.argv[3]||'dev'
const split=JSON.parse(fs.readFileSync(dir+'/split.json'))
const read=k=>{const b=fs.readFileSync(dir+'/'+k+'.pcm');return Float32Array.from(new Int16Array(b.buffer,b.byteOffset,b.length/2),x=>x/32768)}
let seed=73
const rate=24000
const noise=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/2147483648-1}
const run=(a,kind,label)=>{
 let b=new Float32Array(7*rate+2048),rms=Math.sqrt(a.reduce((q,x)=>q+x*x,0)/a.length),amp=kind==='room'?rms*Math.sqrt(3)/10**(.75):0
 const onset=.38*rate
 let last=0
 for(let i=0;i<b.length;i++){
    let j=(i-onset)*2/3,k=Math.floor(j),f=j-k
    b[i]=(a[k]||0)*(1-f)+(a[k+1]||0)*f
    if(Math.abs(b[i])>.13*rms)last=i
 }
 if(amp)for(let i=b.length-1;i>=0;i--)b[i]+=amp*noise()+.285*(b[i-1728]||0)
 const seg=new GenieSegment(rate)
 let pos=0,preview=false,badPreview=false
 while(pos<7*rate){
    const update=seg.feed(b.subarray(pos,pos+2048));pos+=2048
    if(!update||update.index<0)continue
    if(update.index===label)preview=true;else badPreview=true
    if(update.done)break
 }
 const got=genieMatch(seg.samples.subarray(0,seg.n),rate).index
 const auto=seg.stop,early=auto&&pos<last
 seg.clear();assert.equal(seg.n,0);assert.equal(seg.samples.some(Boolean),false)
 return {auto,early,preview,badPreview,correct:got===label,falseAccept:got!==-1&&got!==label,delta:(pos-last)*1000/rate}
}
let summary={}
for(const group of ['clean','room','unrelated','prefix']){
 const cases=[]
 for(const [k,p] of Object.entries(split)){
  if(p!==(group==='unrelated'?'negative-'+phase:phase))continue
  let a=read(k)
  if(group==='prefix')a=a.slice(0,Math.floor(a.length/2))
  const label=group==='unrelated'||group==='prefix'?-1:+k.split('-')[1]
  cases.push(run(a,group,label))
 }
 const times=cases.filter(x=>x.auto).map(x=>x.delta).sort((a,b)=>a-b)
 const out={n:cases.length}
 for(let k of ['auto','early','preview','badPreview','correct','falseAccept'])out[k]=cases.filter(x=>x[k]).length
 out.afterSpeechMedian=times[Math.floor(times.length/2)]??null
 out.afterSpeechP95=times[Math.floor(times.length*.95)]??null
 summary[group]=out
 console.error(group,JSON.stringify(out))
}
console.log(JSON.stringify(summary,null,2))
