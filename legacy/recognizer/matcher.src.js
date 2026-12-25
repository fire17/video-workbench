/* Genie Live — seven-prompt Hebrew recognition. Processes one mono utterance locally.
   Generated templates from synthetic BlueV3 / LibriTTS-R, see MATCHER.md.
   Returned score and gap are diagnostic distances, not calibrated probabilities. */
(function(root){
'use strict'
const RATE=8000,N=256,HOP=168,CHANNELS=24,DIM=13
const WIN=Float64Array.from({length:N},(_,j)=>.54-.46*Math.cos(2*Math.PI*j/(N-1)))
const COS=Float64Array.from({length:N},(_,j)=>Math.cos(j*2*Math.PI/N))
const SIN=Float64Array.from(COS,(_,j)=>Math.sin(j*2*Math.PI/N))
const REV=Uint16Array.from(COS,(_,j)=>{let z=0;for(let i=0;i<8;i++){z=(z<<1)|(j&1);j>>=1}return z})
const DCT=Float64Array.from({length:DIM*CHANNELS},(_,j)=>Math.cos((j%CHANNELS+.5)*Math.floor(j/CHANNELS)*Math.PI/CHANNELS))
const bins=Float64Array.from({length:CHANNELS+2},(_,j)=>700*(Math.exp(Math.log(1+3970/700)*j/(CHANNELS+1))-1)*N/RATE)
const bank=[]
function signal(samples,sr){
    if(!samples||!Number.isSafeInteger(samples.length)||!Number.isFinite(sr)||sr<8000||sr>192000||samples.length<.5*sr||samples.length>15*sr)return null
    // Integrate each new sample bin, including the overlaps at non-integer rates.
    const stride=sr/RATE,x=new Float64Array(Math.floor(samples.length/stride))
    let prev=0
    for(let n=0;n<x.length;n++){
        const a=n*stride,b=(n+1)*stride
        let s=0
        for(let j=Math.floor(a);j<b&&j<samples.length;j++)s+=samples[j]*(Math.min(b,j+1)-Math.max(a,j))
        s/=stride
        x[n]=s-.965*prev;prev=s
    }
    return x
}
function features(samples,sr){
    const x=signal(samples,sr)
    if(!x)return null
    let size=1+Math.floor((x.length-N)/HOP)
    const energy=new Float64Array(size)
    for(let n=0;n<size;n++){
        let q=0
        for(let j=n*HOP;j<n*HOP+N;j++)q+=x[j]*x[j]
        energy[n]=q
    }
    const sort=energy.slice().sort(),peak=sort[Math.floor(size*.95)],floor=sort[Math.floor(size*.1)]
    if(!Number.isFinite(peak)||peak<1e-8||peak<2*floor)return null
    const gate=Math.max(peak*.0015,Math.min(.16*peak,floor*4))
    let beg=0,end=size
    while(beg<end&&energy[beg]<gate)beg++
    while(end>beg&&energy[end-1]<gate)end--
    beg=Math.max(0,beg-2);end=Math.min(size,end+2)
    const T=end-beg
    if(T*HOP<5120||T*HOP>65280)return null
    const rows=new Float32Array(T*DIM),a=new Float64Array(N),b=new Float64Array(N),mel=new Float64Array(CHANNELS)
    for(let i=0;i<T;i++){
        const left=(i+beg)*HOP
        for(let j=0;j<N;j++)a[REV[j]]=x[left+j]*WIN[j]
        b.fill(0)
        for(let m=1;m<N;m*=2){
            let skip=N/(2*m)
            for(let start=0;start<N;start+=2*m){
                for(let j=start,k=0;j<start+m;j++,k+=skip){
                   let o=j+m,c=COS[k],s=SIN[k],r=a[o]*c+b[o]*s,t=b[o]*c-a[o]*s
                   a[o]=a[j]-r;a[j]+=r;b[o]=b[j]-t;b[j]+=t
                }
            }
        }
        for(let j=1;j<=N/2;j++)a[j]=a[j]*a[j]+b[j]*b[j]
        for(let k=0;k<CHANNELS;k++){
            const lo=bins[k],mid=bins[k+1],hi=bins[k+2]
            let s=0
            for(let j=Math.floor(lo)+1;j<hi;j++)s+=a[j]*Math.min((j-lo)/(mid-lo),(hi-j)/(hi-mid))
            mel[k]=Math.log(s+peak*.0001)
        }
        for(let k=0;k<DIM;k++){
            let s=0
            for(let j=0;j<CHANNELS;j++)s+=mel[j]*DCT[k*CHANNELS+j]
            rows[i*DIM+k]=s
        }
    }
    // Per-utterance cepstral mean and variance normalization and down-weight fine pitch structure.
    const out=new Int8Array(rows.length)
    for(let k=0;k<DIM;k++){
        let sum=0,sq=0
        for(let j=k;j<rows.length;j+=DIM){sum+=rows[j];sq+=rows[j]*rows[j]}
        const avg=sum/T
        const scale=(k===0?25:k<=5?35:k<9?23:14)/Math.sqrt(Math.max(sq/T-avg*avg,1))
        for(let j=k;j<rows.length;j+=DIM)out[j]=Math.max(-127,Math.min(127,Math.round(scale*(rows[j]-avg))))
    }
    return out
}
// Optional acceleration. The scalar implementation is also the test oracle.
let engine,mem,i32,last
try {
 const b=/*KERNEL*/null
 if(b&&typeof WebAssembly!=='undefined'){
   const m=new WebAssembly.Module(Uint8Array.from(atob(b),c=>c.charCodeAt(0)))
   engine=new WebAssembly.Instance(m).exports
   mem=new Int8Array(engine.memory.buffer);i32=new Int32Array(engine.memory.buffer)
 }
}catch{engine=null}
function distance(x,y){
    if(!engine||x.length>5044||y.length>5044)return scalar(x,y)
    const n=x.length/DIM,m=y.length/DIM,band=Math.ceil(m*.2)
    let a=4096,b=4608
    const INF=1200000000
    i32.fill(INF,a,a+m+1);i32[a]=0
    if(x!==last){mem.set(x);last=x}
    mem.set(y,8192)
    for(let i=1;i<=n;i++){
        const c=Math.round(i*m/n),l=Math.max(0,c-band-1),h=Math.min(m,c+band)
        i32[b+l]=INF
        engine.row((i-1)*DIM,8192+l*DIM,(a+l)<<2,(b+l)<<2,(b+h)<<2)
        i32[b+h+1]=i32[b+h+2]=i32[b+h+3]=INF
        const t=a;a=b;b=t
    }
    return i32[a+m]/((m+n)*DIM*1024)
}
function scalar(x,y){
    const n=x.length/DIM,m=y.length/DIM,band=Math.ceil(m*.2)
    let a=new Float64Array(m+1),b=new Float64Array(m+1)
    a.fill(1e12);a[0]=0
    for(let i=1;i<=n;i++){
        let c=Math.round(i*m/n),lo=Math.max(1,c-band),hi=Math.min(m,c+band),p=(i-1)*DIM
        b[lo-1]=1e12
        for(let j=lo;j<=hi;j++){
            let r=(j-1)*DIM,z=0
            for(let k=0;k<DIM;k++){let d=x[p+k]-y[r+k];z+=d*d}
            b[j]=Math.min(a[j-1]+2*z,a[j]+z+1360,b[j-1]+z+1360)
        }
        if(hi<m)b.fill(1e12,hi+1,hi+4)
        let t=a;a=b;b=t
    }
    return a[m]/((m+n)*DIM*1024)
}
function score(feat){
    if(!feat)return {index:-1,candidate:-1,score:0,gap:0,reason:'signal'}
    let costs=[]
    for(let c=0;c<7;c++){
        let ds=[]
        for(let y of bank[c]){
            let ratio=feat.length/y.length
            // A partial phrase can match a stretched prefix. Penalize duration only outside ~1.4x.
            let stretch=.34*Math.max(0,Math.abs(Math.log(ratio))-.33)
            ds.push((ratio<.46||ratio>2.15)?2:distance(feat,y)+stretch)
        }
        ds.sort((x,y)=>x-y)
        costs.push({id:c,cost:ds[0]*.55+ds[1]*.3+ds[2]*.15})
    }
    costs.sort((x,y)=>x.cost-y.cost)
    let candidate=costs[0].id,cost=costs[0].cost,gap=costs[1].cost-cost
    const reason=cost>MAXCOST?'distance':gap<MINGAP?'ambiguous':'match'
    return {index:reason==='match'?candidate:-1,candidate,score:Math.max(0,1-cost),gap,reason}
}
const MAXCOST=.55,MINGAP=.11
const raw=/*TRAINED*/null
if(raw)for(const group of raw){
    bank.push(group.map(s=>Int8Array.from(atob(s),c=>c.charCodeAt(0))))
}
root.genieMatch=(samples,sampleRate)=>{
    try{return score(features(samples,sampleRate))}finally{last=null;if(engine)mem.fill(0,0,5044)}
}
root.genieMatch.backend=engine?'wasm':'js'
/*TRAIN_INTERFACE*/
})(typeof window!=='undefined'?window:globalThis)
