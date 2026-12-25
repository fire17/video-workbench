// Local generation. The only cross-origin request made here downloads public model weights.
import {Wllama} from './wllama.mjs'
import {sha256} from './sha256.mjs'
const bytes=939534432
const digest='73a2f3aca00ea6a2e09569f411331dc0d393e256d39c4c084a0b08eb3907e224'
const url='https://huggingface.co/ADVEU/DictaLM-3.0-1.7B-Instruct-Q3_K_M-GGUF/resolve/0f94e62de50235e27b7bf8a9e15cd63ae267c7d7/dictalm-3.0-1.7b-instruct-Q3_K_M.gguf'
const cacheName='genie-llm-phone-dicta-v1'
const wasm=new URL('./wllama.wasm',import.meta.url).href
const log={debug(){},log(){},warn(){},error(){}}
let boot,engine,fetchAbort,active,queued=Promise.resolve()
const canceled=()=>new DOMException('Interrupted','AbortError')
function check(signal){if(signal.aborted)throw canceled()}
const available=async()=>{
 try{
   return globalThis.isSecureContext!==false&&typeof Worker==='function'&&typeof ReadableStream==='function'
   &&WebAssembly.validate(Uint8Array.of(0,97,115,109,1,0,0,0,1,5,1,96,0,1,123,3,2,1,0,10,10,1,8,0,65,0,253,15,253,98,11))
   &&WebAssembly.validate(Uint8Array.of(0,97,115,109,1,0,0,0,1,4,1,96,0,0,3,2,1,0,10,8,1,6,0,6,64,25,11,11))
 }catch{return false}
}
async function checked(res,signal,progress,label,{file,writer}={}){

 if(!res?.ok||res.status!==200||!res.body)throw Error('אי אפשר להוריד את המודל כרגע. נסו בחיבור יציב.')
 const reader=res.body.getReader(),hash=sha256.create()
 let done=0,pc=-1
 const cancel=()=>reader.cancel().catch(()=>{})
 signal.addEventListener('abort',cancel,{once:true})
 try{
  const data=new ReadableStream({
    async pull(ctrl){
     check(signal)
     const frame=await reader.read()
     if(frame.done){ctrl.close();return}
     done+=frame.value.byteLength
     if(done>bytes)throw Error('גודל המודל אינו תקין')
     hash.update(frame.value);ctrl.enqueue(frame.value)
     const q=Math.floor(100*done/bytes)
     if(q!==pc){pc=q;progress(label+' · '+pc+'%')}
    },cancel
  })
  let blob=file
  if(file||writer){
    const stream=data.getReader()
    for(;;){
      const {value,done}=await stream.read()
      if(done)break
      check(signal)
      if(writer)await writer.write(value)
    }
  }else blob=await new Response(data).blob()
  check(signal)
  if(done!==bytes||Array.from(hash.digest(),x=>x.toString(16).padStart(2,'0')).join('')!==digest)throw Error('הורדה חלקית או קובץ לא תקין. יש לנסות שוב.')
  return blob
 }finally{signal.removeEventListener('abort',cancel);cancel()}
}
const fileName=cacheName+'-'+digest+'.gguf'
async function folder(){
 try{return await globalThis.navigator.storage.getDirectory()}catch{}
}
async function localFile(dir){
 try{
  const file=await (await dir.getFileHandle(fileName)).getFile()
  if(file.size===bytes)return file
 }catch{}
}
async function hasCached(){
 if(await localFile(await folder()))return true
 try{
  if(!await caches.has(cacheName))return false
  const hit=await (await caches.open(cacheName)).match(url)
  if(!hit)return false
  hit.body?.cancel().catch(()=>{})
  const n=hit.headers.get('content-length')
  return !n||Number(n)===bytes
 }catch{return false}
}
async function clearStorage(){
 if(boot){fetchAbort?.abort();await boot.catch(()=>{})}
 let ok=true
 try{
  if(globalThis.navigator?.storage?.getDirectory){
   const dir=await navigator.storage.getDirectory()
   await dir.removeEntry(fileName)
  }
 }catch(e){if(e.name!=='NotFoundError')ok=false}
 try{
  if(globalThis.caches&&await caches.has(cacheName))await (await caches.open(cacheName)).delete(url)
 }catch{ok=false}
 return ok&&!await hasCached()
}
const download=signal=>fetch(url,{mode:'cors',credentials:'omit',referrerPolicy:'no-referrer',cache:'no-store',signal})
async function weights(progress,signal){
 const dir=await folder()
 const file=await localFile(dir)
 const label='בדיקת העותק השמור'
 if(file){
   try{return await checked(new Response(file),signal,progress,label,{file})}
   catch{check(signal);await dir.removeEntry(fileName).catch(()=>{})}
 }
 let cache,hit
 try{cache=await caches.open(cacheName);hit=await cache.match(url)}catch{}
 if(hit){
   try{return await checked(hit,signal,progress,label)}
   catch{check(signal);await cache.delete(url).catch(()=>{})}
 }
 check(signal)
 progress('הורדת מודל עברי · 940 MB')
 if(dir){
  let writer,handle,storageError=false
  try{
   const estimate=await navigator.storage.estimate?.().catch(()=>{})
   if(!(estimate?.quota-estimate?.usage < bytes)){
     handle=await dir.getFileHandle(fileName,{create:true})
     writer=await handle.createWritable()
   }
  }catch{}
  if(writer){
   try{
    const res=await download(signal)
    // Await every disk write. Only commit verified bytes, then hand the file to WASM.
    const sink={async write(data){
     try{await writer.write(data)}catch(e){storageError=true;throw e}
    }}
    await checked(res,signal,progress,'הורדת מודל מקומי',{writer:sink})
    check(signal)
    storageError=true
    await writer.close()
    const stored=await handle.getFile()
    if(stored.size===bytes)return stored
   }catch(e){
    await writer.abort().catch(()=>{})
    check(signal)
    if(!storageError)throw e
   }
   progress('השמירה במכשיר נכשלה. מנסה שוב במטמון הדפדפן')
  }
 }
 check(signal)
 const res=await download(signal)
 const blob=await checked(res,signal,progress,'הורדת מודל מקומי')
 check(signal)
 try{await cache.put(url,new Response(blob,{headers:{'Content-Length':String(bytes)}}))}
 catch{progress('אין די מקום לשמירה קבועה. המודל זמין לשיחה הנוכחית.')}
 return blob
}
let acceleration='cpu'
// Request a GPU only on explicit opt-in. Some browsers expose a software
// adapter or impose limits too small for the embedding table. Do not use it.
async function gpuCandidate(signal){
 let timer,stop
 try{
  if(!globalThis.navigator?.gpu?.requestAdapter||signal.aborted)return false
  const timeout=new Promise(resolve=>{
   stop=()=>resolve(null)
   signal.addEventListener('abort',stop,{once:true})
   timer=setTimeout(stop,1600)
  })
  const adapter=await Promise.race([timeout,navigator.gpu.requestAdapter()])
  if(!adapter||adapter.isFallbackAdapter||adapter.info?.isFallbackAdapter)return false
  return adapter.features?.has('shader-f16')&&
   adapter.limits?.maxBufferSize>=268435456&&adapter.limits?.maxStorageBufferBindingSize>=268435456
 }catch{return false}
 finally{clearTimeout(timer);if(stop)signal.removeEventListener('abort',stop)}
}
async function start(progress,signal,options){
 if(!await available())throw Error('הדפדפן חסר תמיכת WebAssembly מתאימה')
 const blob=await weights(progress,signal)
 check(signal)
 progress('טוען את מודל השיחה במכשיר')
 if(options?.webgpu===true){
  if(await gpuCandidate(signal)){
   check(signal)
   progress('בודק את ההאצה הגרפית')
   try{
    await bootEngine(blob,signal,99999)
    // The worker may fall back to CPU internally, so never claim verified hardware use.
    acceleration='webgpu-requested'
    return
   }catch{check(signal)}
  }
  check(signal)
  progress('ההאצה הגרפית אינה זמינה. עובר למעבד')
  acceleration='cpu-fallback'
 }else acceleration='cpu'
 check(signal)
 // Leave cores free for transcription, speech synthesis and the UI. Browsers
 // without cross-origin isolation retain the original single-worker path.
 if(globalThis.crossOriginIsolated===true&&typeof SharedArrayBuffer==='function'&&
    typeof WebAssembly.Suspending==='function'&&navigator.hardwareConcurrency>=6){
  try{return await bootEngine(blob,signal,0,3)}
  catch{check(signal);progress('מפעיל את המודל במצב תאימות')}
 }
 check(signal)
 return bootEngine(blob,signal,0)
}
async function bootEngine(blob,signal,layers,threads=1){
 const model=new Wllama({default:wasm},{suppressNativeLog:true,logger:log,cacheManager:{}})
 model.setCompat({wasm:new URL('./compat.wasm',import.meta.url).href})
 let timer,stop
 try{
  const timeout=new Promise((_,reject)=>{
    stop=()=>reject(canceled())
    signal.addEventListener('abort',stop,{once:true})
    timer=setTimeout(()=>reject(Error('הפעלת המודל ארכה זמן רב מדי. יש לבדוק זיכרון פנוי ותמיכה ב־WASM.')),layers||threads>1?45000:90000)
  })
  const ready=model.loadModel([blob],{chat_template:'chatml',n_threads:threads,n_gpu_layers:layers,n_ctx:1024,n_batch:96,seed:100}).then(async()=>{
   check(signal)
   if(layers){
    // Device limits or shader compilation may fail only during the first decode.
    await model.createChatCompletion({messages:[{role:'user',content:'שלום'}],max_tokens:1,temperature:0,stream:false,abortSignal:signal})
   }
  })
  await Promise.race([timeout,ready])
  check(signal)
  engine=model
 }catch(e){
  // A worker blocked during initialization cannot answer the normal exit request.
  model.proxy?.worker?.terminate()
  throw e
 }finally{clearTimeout(timer);signal.removeEventListener('abort',stop)}
}
function load(progress=()=>{},options={}){
 if(engine)return Promise.resolve()
 if(!boot){
  fetchAbort=new AbortController()
  boot=start(progress,fetchAbort.signal,options).finally(()=>{boot=null;fetchAbort=null})
 }
 return boot
}
function interrupt(){fetchAbort?.abort();active?.abort()}
const clean=x=>String(x).replace(/<\|/g,'‹|').replace(/<\/?think>/gu,'').trim()
async function buildPrompt(model,messages){
 let sys=messages.find(m=>m.role==='system')?.content||'ענה בעברית במשפט קצר וברור.'
 let turns=messages.filter(m=>m.role==='user'||m.role==='assistant').slice(-25)
 while(turns[0]?.role==='assistant')turns.shift()
 for(;;){
   const prepared=[{role:'system',content:clean(String(sys).slice(0,350))},...turns.map(m=>({role:m.role,content:clean(String(m.content).slice(-900))}))]
   const count=(await model.tokenize(prepared.map(m=>m.content).join('\n'))).length+8*prepared.length
   if(count<900)return prepared
   if(turns.length<=1)throw Error('הבקשה ארוכה מדי למודל המקומי. נסו משפט קצר יותר.')
   turns=turns.slice(Math.max(2,turns.length-7))
 }
}
// Keep the current slot warm after a locally answered turn. Model-generated
// replies are already cached. Do not replace an in-flight foreground request.
function prefill(messages,signal){
 if(!engine||active||signal?.aborted)return Promise.resolve(false)
 const model=engine,controller=new AbortController()
 active=controller
 const stop=()=>controller.abort()
 signal?.addEventListener('abort',stop,{once:true})
 const job=queued.then(async()=>{
   check(controller.signal)
   const prior=messages.at(-1)?.role==='assistant'?[...messages,{role:'user',content:''}]:messages
   const prompt=await buildPrompt(model,prior)
   check(controller.signal)
   // Use the same chat template and token boundaries as normal generation.
   // The one dummy token never reaches the user or the conversation history.
   await model.createChatCompletion({messages:prompt,cache_prompt:true,stream:false,max_tokens:1,
      temperature:.25,seed:100,abortSignal:controller.signal})
   return !controller.signal.aborted
 }).catch(()=>false).finally(()=>{
   if(active===controller)active=null
   signal?.removeEventListener('abort',stop)
 })
 queued=job
 return job
}
function generate(messages,send,signal){
 if(!engine)return Promise.reject(Error('המודל לא נטען'))
 active?.abort()
 const controller=new AbortController(), model=engine
 active=controller
 const stop=()=>controller.abort()
 signal?.addEventListener('abort',stop,{once:true})
 if(signal?.aborted)stop()
 const job=queued.then(async()=>{
   check(controller.signal)
   const prompt=await buildPrompt(model,messages)
   check(controller.signal)
   try{
    await model.createChatCompletion({
      messages:prompt,
      cache_prompt:true,stream:true,max_tokens:64,temperature:.25,seed:100,abortSignal:controller.signal,
      onData:chunk=>{
       const delta=chunk.choices?.[0]?.delta?.content
       if(delta&&!controller.signal.aborted)send(delta)
      }
    })
   }finally{check(controller.signal)}
 }).finally(()=>{if(active===controller)active=null;signal?.removeEventListener('abort',stop)})
 queued=job.catch(()=>{})
 return job
}
// Compile WASM kernels and populate the reusable prompt prefix during startup.
// No sampled text from this warm-up enters the conversation.
let prepared=false
async function prepare(system){
 if(!engine||prepared)return
 const controller=new AbortController()
 try{
   await generate([{role:'system',content:system},{role:'user',content:'שלום'}],()=>controller.abort(),controller.signal)
 }catch(e){if(e.name!=='AbortError')throw e}
 if(engine&&controller.signal.aborted)prepared=true
}
async function dispose(){
 acceleration='cpu'
 prepared=false
 interrupt()
 const previous=engine
 engine=null
 if(boot)await boot.catch(()=>{})
 await queued
 if(previous)await previous.exit()
}
globalThis.PhoneModel={get threads(){return engine?.getNumThreads?.()||1},get acceleration(){return acceleration},prefill,prepare,hasCached,clearStorage,availability:available,load,generate,interrupt,dispose}
