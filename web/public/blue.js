/* Genie Live · optional on-device Hebrew voice engine. Load only on explicit request. */
;(()=>{
 'use strict'
 const url=new URL('vendor/blue/worker.mjs',document.currentScript?.src||document.baseURI)
 let worker=null,loading=null,ready=false,num=0
 const calls=new Map()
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
   const old=worker;worker=null;ready=false;loading=null
   if(old){old.onmessage=old.onerror=null;old.terminate()}
   for(const {reject,timer} of calls.values()){clearTimeout(timer);reject(reason)}
   calls.clear()
 }
 function send(job,progress){
   return new Promise((resolve,reject)=>{
     const id=++num
     const timer=setTimeout(()=>stop(Error('זמן ההמתנה למנוע הקול הסתיים.')),job.kind==='load'?900000:90000)
     calls.set(id,{resolve,reject,timer,progress})
     try{worker.postMessage({...job,id})}
     catch(e){clearTimeout(timer);calls.delete(id);reject(e)}
   })
 }
 async function load(progress){
   if(ready)return
   if(loading)return loading
   if(!worker){
     const current=worker=spawn(url,{type:'module',name:'Genie Hebrew voice'})
     current.onerror=()=>{if(worker===current)stop(Error('הדפדפן לא הצליח לטעון את מנוע הקול.'))}
     current.onmessage=({data})=>{
       const job=calls.get(data.id)
       if(!job||worker!==current)return
       if(data.progress){try{job.progress?.(data.progress)}catch{};return}
       clearTimeout(job.timer);calls.delete(data.id)
       if(data.error)job.reject(Error(data.error))
       else job.resolve(data.result)
     }
   }
   const current=worker
   loading=send({kind:'load'},progress).then(()=>{if(worker===current)ready=true}).catch(e=>{
     if(worker===current)stop(e);throw e
   })
   return loading
 }
 async function synth(text,voice='noa'){
   if(!ready)throw Error('יש לטעון קודם את מנוע הקול.')
   if(typeof text!=='string'||typeof voice!=='string')throw TypeError('קלט לא תקין.')
   if(calls.size>=3)throw Error('תור ההקראה מלא.')
   return send({kind:'synth',text,voice})
 }
 async function dispose(){stop(new DOMException('בוטל','AbortError'))}
 globalThis.GenieBlue=Object.freeze({load,synth,dispose,get ready(){return ready}})
})()
