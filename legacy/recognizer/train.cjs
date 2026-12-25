// The exact same JS feature extraction and distance code runs during training and inference.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm')
const dir=process.argv[2]||'cache'
const read=k=>JSON.parse(fs.readFileSync(path.join(dir,k),'utf8'))
const split=read('split.json')
const readPCM=k=>{let buf=fs.readFileSync(path.join(dir,k+'.pcm'));return Float32Array.from(new Int16Array(buf.buffer,buf.byteOffset,buf.length/2),n=>n/32768)}
const src=fs.readFileSync('matcher.src.js','utf8').replace('/*KERNEL*/null',JSON.stringify(require('./kernel.cjs').toString('base64')))
vm.runInThisContext(src.replace('/*TRAIN_INTERFACE*/','root.training={features,bank,distance}'))
const names=Object.keys(split).filter(k=>split[k]==='train')
const speakers=[...new Set(names.map(k=>k.split('-')[0]))].sort()
if(speakers.length!==8)throw Error('expected eight training voices')
const groups=Array.from({length:7},()=>[])
for(let line=0;line<7;line++){
 for(let i=0;i<speakers.length;i++){
    let name=speakers[i]+'-'+line+'-'+i%3
    if(split[name]!=='train')throw Error(name)
    const f=training.features(readPCM(name),16000)
    if(!f)throw Error(name)
    groups[line].push(Buffer.from(f.buffer).toString('base64'))
 }
}
fs.writeFileSync('matcher.js',src.replace('/*TRAINED*/null',JSON.stringify(groups)).replace('/*TRAIN_INTERFACE*/',''))
console.log('Training voices',speakers,fs.statSync('matcher.js').size)
