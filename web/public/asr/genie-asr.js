// Lazy, single-thread speech recognition in a module worker.
// Audio data stays on this device. No microphone access is requested here.
;(()=>{
 const path=new URL('./worker.js',document.currentScript?.src||new URL('asr/genie-asr.js',location.href))
 let worker,loading,loaded=false,seq=0
 const jobs=new Map()
 // Same-origin module workers inherit isolation from a local bootstrap,
 // including hosts that do not set COEP on static JavaScript responses.
 function spawn(url,options){
   if(!globalThis.crossOriginIsolated||typeof window==='undefined'||!globalThis.location)return new Worker(url,options)
   if(url.origin!==location.origin)throw Error('Unexpected module origin')
   const boot=URL.createObjectURL(new Blob(['import '+JSON.stringify(url.href)],{type:'text/javascript'}))
   try{return new Worker(boot,options)}
   finally{setTimeout(()=>URL.revokeObjectURL(boot),5000)}
 }
 function stop(reason){
   const w=worker;worker=undefined;loading=undefined;loaded=false
   if(w){w.onmessage=w.onerror=w.onmessageerror=null;w.terminate()}
   for(const {reject,timer} of jobs.values()){clearTimeout(timer);reject(reason)}
   jobs.clear()
 }
 function rpc(op,pcm,final,progress){
   return new Promise((resolve,reject)=>{
     if(!worker)return reject(Error('זיהוי הדיבור לא הופעל'))
     const id=++seq
     const timer=setTimeout(()=>stop(Error('תם זמן ההמתנה למנוע העברית')),op==='load'?340000:60000)
     jobs.set(id,{resolve,reject,progress,timer})
     try{
       const copy=pcm?.slice()
       worker.postMessage({id,op,pcm:copy,final},copy?[copy.buffer]:[])
     }catch(e){clearTimeout(timer);jobs.delete(id);reject(e)}
   })
 }
 async function load(progress=()=>{}){
   if(loaded)return true
   if(loading)return loading
   const w=worker=spawn(path,{type:'module',name:'genie-hebrew'})
   w.onerror=w.onmessageerror=()=>{if(w===worker)stop(Error('טעינת מנוע זיהוי הדיבור נכשלה'))}
   w.onmessage=({data})=>{
     if(w!==worker)return
     const job=jobs.get(data.id)
     if(!job)return
     if(data.progress!==undefined){job.progress?.(data.progress);return}
     jobs.delete(data.id);clearTimeout(job.timer)
     if(data.error)job.reject(Error(data.error))
     else job.resolve(data.result)
   }
   loading=rpc('load',null,false,progress).then(()=>{if(w!==worker)throw new DOMException('בוטל','AbortError');loaded=true;return true}).catch(e=>{if(w===worker)stop(e);throw e})
   return loading
 }
 globalThis.GenieASR={
   load,probe:x=>rpc('probe',x),transcribe:pcm=>rpc('transcribe',pcm,true),feed:(pcm,final=false)=>rpc('feed',pcm,final),
   reset:()=>loaded?rpc('reset').catch(()=>{}):Promise.resolve(),
   dispose:async()=>stop(new DOMException('בוטל','AbortError')),
   get ready(){return loaded}
 }
})()
