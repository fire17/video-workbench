// Hebrew Zipformer2 66M by Yakov Kolani, CC BY 4.0. See CREDITS.txt for model and runtime licenses.
import init from './asr-B3QtWJoU.js'
import {createOnlineRecognizer} from './index.js'
export const origin='https://huggingface.co/ivrit-ai/zipformer2-66m-streaming-he/resolve/ee769a2a13b887f91572eec349458bfb0fe79e7a/sherpa-onnx/'
export const files=[
 ['prebuilt/asr.wasm',13788938,'e0dbc36b03561a45a0e41d9da7f4974ceaf4c550cec5a9b8ea50cef84a2f4f43'],
 ['decoder.int8.onnx',1049105,'feb03e7c8aa761593a9284a6fa1e91259be3702de75f630062256c1a59c5a906'],
 ['joiner.int8.onnx',771805,'1d2c6d8e6dabc5eb52de52e95718e9bdfbffbfe7ead3808fb5ffd74e83bd9cae'],
 ['tokens.txt',17086,'e4ebb5e72a6aeef47437a55fa2308ebbedb7c51c557de7a89bf965c23ea9af4a'],
 ['encoder.int8.onnx',70478964,'6c6febcb74a09435315a1d872a6539f6e7fc2c333533f14c74edc0e85c49ffcd']
]
export const cacheName='genie-asr-he-1'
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
   shown=pct;progress('טעינת זיהוי דיבור בעברית · '+pct+'%')
 }
 async function get(file){
   const [name,n,digest]=file
   const isWasm=name.endsWith('.wasm')
   const url=isWasm?new URL(name,import.meta.url).href:origin+name
   // Cache only versioned, validated model artifacts. Never store speech.
   const key=new URL('./model-cache/'+digest,import.meta.url).href
   report(processed)
   let cached
   try{cached=await (await cache?.match(key))?.arrayBuffer()}catch{}
   if(cached && await matches(cached,file)){processed+=n;report(processed);return new Uint8Array(cached)}
   const res=await download(url,{credentials:isWasm?'same-origin':'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(180000)})
   if(!res.ok)throw Error('הורדת רכיב הזיהוי נכשלה · '+res.status)
   const arr=new Uint8Array(n)
   let at=0
   const read=res.body?.getReader()
   if(read){
     for(;;){
       const {value,done}=await read.read()
       if(done)break
       if(at+value.length>n){await read.cancel();throw Error('רכיב הזיהוי חורג מהגודל הצפוי')}
       arr.set(value,at);at+=value.length;report(processed+at)
     }
   }else{const raw=await res.arrayBuffer();arr.set(new Uint8Array(raw));at=raw.byteLength}
   if(at!==n||!await matches(arr,file))throw Error('בדיקת השלמות של רכיב הזיהוי נכשלה')
   try{if(cache)await cache.put(key,new Response(arr))}catch{}
   processed+=n;report(processed);return arr
 }
 const m=await init({wasmBinary:await get(files[0])})
 const list=files.slice(1)
 for(const f of list)m.FS_createDataFile('/',f[0].replace('.int8',''),await get(f),true,false,true)
 progress('הפעלת מנוע העברית במכשיר…')
 const r=createOnlineRecognizer(m,{modelConfig:{debug:0,modelType:'zipformer2',numThreads:1},enableEndpoint:0})
 for(const f of list)m.FS_unlink('/'+f[0].replace('.int8',''))
 let stream=null,tot=0
 function reset(){if(stream)stream.free();stream=null;tot=0}
 function feed(x,final=false){
   if(!(x instanceof Float32Array)||x.length+tot>16000*45){reset();throw Error('אפשר לזהות עד 45 שניות בכל מקטע')}
   if(!stream&&!x.length)return ''
   if(!stream)stream=r.createStream()
   try{
     if(x.length)stream.acceptWaveform(16000,x)
     tot+=x.length
     if(final){stream.acceptWaveform(16000,new Float32Array(24000));stream.inputFinished()}
     while(r.isReady(stream))r.decode(stream)
     return r.getResult(stream).text.trim()
   }catch(e){reset();throw e}
   finally{if(final)reset()}
 }
 // Provisional recognition for a possible interruption. Share the model and
 // its worker. Never finish, rewind or contaminate the main microphone stream.
 function probe(x){
   if(!(x instanceof Float32Array)||!x.length||x.length>19200)return ''
   const p=r.createStream()
   try{
     p.acceptWaveform(16000,x)
     // 141 input frames and 128-frame decode stride. One decode is enough.
     p.acceptWaveform(16000,new Float32Array(24000-x.length))
     p.inputFinished()
     if(r.isReady(p))r.decode(p)
     return r.getResult(p).text.trim()
   }finally{p.free()}
 }
 return {feed,reset,probe,transcribe(x){reset();return feed(x,true)},dispose(){reset();r.free()}}
}
