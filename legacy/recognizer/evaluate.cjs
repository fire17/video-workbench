const fs=require('node:fs'),path=require('node:path')
require('./matcher.js')
const dir=process.argv[2]||'cache',phase=process.argv[3]||'dev'
const split=JSON.parse(fs.readFileSync(path.join(dir,'split.json')))
const readPCM=k=>{const buf=fs.readFileSync(path.join(dir,k+'.pcm'));return Float32Array.from(new Int16Array(buf.buffer,buf.byteOffset,buf.length/2),n=>n/32768)}
const interp=(a,i)=>a[Math.floor(i)]*(1-i%1)+(a[1+Math.floor(i)]||0)*(i%1)
function perturb(a,kind,k){
    let seed=Array.from(k).reduce((v,c)=>(v*31+c.charCodeAt(0))>>>0,193)
    function noise(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/2147483648-1}
    const rms=Math.sqrt(a.reduce((s,n)=>s+n*n,0)/a.length)
    if(kind==='clean')return [a,16000]
    if(kind==='firstHalf')return [a.slice(0,Math.floor(a.length/2)),16000]
    if(kind==='secondHalf')return [a.slice(Math.floor(a.length/2)),16000]
    if(kind==='reverse')return [a.slice().reverse(),16000]
    const rate=kind==='room'?48000:44100
    const ratio=16000/rate*(kind==='fast'?1.077:kind==='slow'?.925:1)
    const len=Math.floor((a.length-1)/ratio),t=Math.round(rate*.38)
    const snr=kind==='room'?15:kind==='loud'?8:25, floor=rms*Math.sqrt(3)/10**(snr/20)
    const y=new Float32Array(t*2+len)
    for(let i=0;i<y.length;i++){
        const at=(i-t)*ratio
        let value=floor*noise()
        if(at>=0&&i<t+len)value+=interp(a,at)
        if(kind==='room'&&at>1152&&at-1152<a.length-1)value+=.285*interp(a,at-1152)
        y[i]=Math.tanh(value*.65)
    }
    return [y,rate]
}
const rows=[]
function run(key,mode,expected,x,hz){
    const st=performance.now(),out=genieMatch(x,hz)
    rows.push({key,mode,expected,...out,ms:+(performance.now()-st).toFixed(3)})
}
for(let key of Object.keys(split)){
   const purpose=split[key]
   if(![phase,'negative-'+phase].includes(purpose))continue
   const a=readPCM(key)
   const label=purpose===phase?Number(key.split('-')[1]):-1
   for(let kind of (label<0?['clean','room','loud']:['clean','room','fast','slow','loud','reverse','firstHalf','secondHalf'])){
       run(key,kind,['reverse','firstHalf','secondHalf'].includes(kind)?-1:label,...perturb(a,kind,key))
   }
}
for(let k=0;k<4;k++){
    const x=Float32Array.from({length:48000},(_,j)=>[0,.15*Math.sin(.07*j),j===5000?1:0,.1*Math.sin(.01*j*j)][k])
    run('control-'+k,'artificial',-1,x,16000)
}
const quant=(a,q)=>a.slice().sort((x,y)=>x-y)[Math.round(q*(a.length-1))]
for(let sign of [1,-1]){
 for(let mode of ['clean','room','fast','slow','loud','reverse','firstHalf','secondHalf','artificial']){
    const subset=rows.filter(r=>(r.expected>=0?1:-1)===sign&&r.mode===mode)
    if(!subset.length)continue
    const q=key=>[0,.05,.5,.95,1].map(t=>quant(subset.map(r=>r[key]),t).toFixed(3)).join(' ')
    console.log(sign,mode,subset.filter(r=>r.index===r.expected).length,'/',subset.length,'top',subset.filter(r=>r.candidate===r.expected).length,'score',q('score'),'gap',q('gap'),'time',q('ms'))
 }
}
fs.writeFileSync(phase+'.json',JSON.stringify(rows,null,1))
