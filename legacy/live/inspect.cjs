const fs=require('node:fs');
require('./duplex.js');
const a=fs.readFileSync(0), samples=new Float32Array(a.buffer,a.byteOffset,a.byteLength/4), stats=[];
const k=480, rows=Number(process.argv[2]);
if(!rows||samples.length%(k*rows*2))throw Error("Input length");
const d=new Duplex(),pcm=process.argv.includes("--clean")?new Float32Array(samples.length/2):null;
for(let i=0;i<samples.length;i+=2*k){
 if((i/k/2)%rows===0)d.reset();
 const far=samples.subarray(i,i+k),mic=samples.subarray(i+k,i+2*k);
 const t=performance.now();d.reference(far);const f=d.process(mic,true);
 if(pcm)pcm.set(f.clean,i/2);
 const duration=performance.now()-t;
 let energy=0,input=0;
 for(let n=0;n<k;n++){energy+=f.clean[n]**2;input+=mic[n]**2}
 if(!Number.isFinite(energy+f.probability+f.echo))throw Error('Nonfinite filter output');
 stats.push([Number(f.interrupt),Number(f.speech),f.probability,f.echo,d.lag,energy,input,duration]);
}
process.stdout.write(pcm?Buffer.from(pcm.buffer):JSON.stringify(stats));
