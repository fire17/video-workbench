import {initVoice} from './voice.js'
export const files=[
 ['wasm',11210254,'71aef04959c5c1b6de461b6538e2058e306610034a85aad2742d0c7fd4533fe4',new URL('./ort-wasm-simd-threaded.wasm',import.meta.url).href],
 ['lang',20620594,'8b881a3a8f00283d86c6d1feea44d37e09c1ea6609a4de7d820d937e7f3dbbca','https://huggingface.co/renikud/renikud/resolve/a59c632c8cbac0f8c63f298cad77ef3a3a2547c9/model.onnx'],
 ['voice',77056101,'83b18c0b8fad6ac00fcea5c5bdf3c1fdbec182f9eadad9f97bc423ab4e22be7d','https://huggingface.co/thewh1teagle/piper-he-noa/resolve/23f8e06909e9a1e562a50f99df63e3785451379a/he_IL-noa-medium.onnx']
]
export const cacheName='genie-tts-he-1'
const size=files.reduce((s,f)=>s+f[1],0)
export async function matches(buf,file){
 if(!buf||buf.byteLength!==file[1])return false
 const digest=await crypto.subtle.digest('SHA-256',buf)
 return Array.from(new Uint8Array(digest),v=>v.toString(16).padStart(2,'0')).join('')===file[2]
}
export async function build(progress=()=>{},download=fetch){
 let cache,processed=0,shown=-1
 try{cache=await globalThis.caches?.open(cacheName)}catch{}
 const report=bytes=>{
   const pct=Math.min(100,Math.floor(bytes*100/size))
   if(pct===shown)return
   shown=pct;progress('טעינת הקול העברי · '+pct+'%')
 }
 async function get(file){
   const [name,n,digest]=file
   const isWasm=name==='wasm'
   const url=file[3]
   // Cache only versioned, validated model artifacts. Never store speech.
   const key=new URL('./model-cache/'+digest,import.meta.url).href
   report(processed)
   let cached
   try{cached=await (await cache?.match(key))?.arrayBuffer()}catch{}
   if(cached && await matches(cached,file)){processed+=n;report(processed);return new Uint8Array(cached)}
   const res=await download(url,{credentials:isWasm?'same-origin':'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(180000)})
   if(!res.ok)throw Error('הורדת רכיב הקול נכשלה · '+res.status)
   const arr=new Uint8Array(n)
   let at=0
   const read=res.body?.getReader()
   if(read){
     for(;;){
       const {value,done}=await read.read()
       if(done)break
       if(at+value.length>n){await read.cancel();throw Error('רכיב הקול חורג מהגודל הצפוי')}
       arr.set(value,at);at+=value.length;report(processed+at)
     }
   }else{const raw=await res.arrayBuffer();arr.set(new Uint8Array(raw));at=raw.byteLength}
   if(at!==n||!await matches(arr,file))throw Error('בדיקת השלמות של רכיב הקול נכשלה')
   try{if(cache)await cache.put(key,new Response(arr))}catch{}
   processed+=n;report(processed);return arr
 }
 return initVoice(name=>get(files.find(f=>f[0]===name)),progress)
}
