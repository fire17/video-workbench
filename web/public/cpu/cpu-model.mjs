// Local generation. The only cross-origin request made here downloads public model weights.
import {Wllama} from './wllama.mjs'
import {sha256} from './sha256.mjs'
const bytes=396705472
const digest='ac2d97712095a558e31573f62f466a3f9d93990898b0ec79d7c974c1780d524a'
const url='https://huggingface.co/unsloth/Qwen3-0.6B-GGUF/resolve/50968a4468ef4233ed78cd7c3de230dd1d61a56b/Qwen3-0.6B-Q4_K_M.gguf'
const cacheName='genie-llm-v1'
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
 progress('הורדת מודל עברי · 1.11 GB')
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
async function start(progress,signal){
 if(!await available())throw Error('הדפדפן חסר תמיכת WebAssembly מתאימה')
 const blob=await weights(progress,signal)
 check(signal)
 progress('טוען את מודל השיחה במכשיר')
 const model=new Wllama({'single-thread/wllama.wasm':wasm},{suppressNativeLog:true,logger:log})
 let timer,stop
 try{
  const timeout=new Promise((_,reject)=>{
    stop=()=>reject(canceled())
    signal.addEventListener('abort',stop,{once:true})
    timer=setTimeout(()=>reject(Error('הפעלת המודל ארכה זמן רב מדי. יש לבדוק זיכרון פנוי ותמיכה ב־WASM.')),90000)
  })
  await Promise.race([timeout,model.loadModel([blob],{n_threads:1,n_ctx:1024,n_batch:96,seed:100})])
  check(signal)
  engine=model
 }catch(e){
  // A worker blocked during initialization cannot answer the normal exit request.
  model.proxy?.worker?.terminate()
  throw e
 }finally{clearTimeout(timer);signal.removeEventListener('abort',stop)}
}
function load(progress=()=>{}){
 if(engine)return Promise.resolve()
 if(!boot){
  fetchAbort=new AbortController()
  boot=start(progress,fetchAbort.signal).finally(()=>{boot=null;fetchAbort=null})
 }
 return boot
}
function interrupt(){fetchAbort?.abort();active?.abort()}
const clean=x=>String(x).replace(/<\|/g,'‹|').replace(/<\/?think>/gu,'').trim()
async function buildPrompt(model,messages){
 let sys=messages.find(m=>m.role==='system')?.content||'ענה בעברית במשפט קצר וברור.'
 let turns=messages.filter(m=>m.role==='user'||m.role==='assistant').slice(-25)
 while(turns[0]?.role==='assistant')turns.shift()
 const encode=(role,text)=>'<|im_start|>'+role+'\n'+clean(text)+'<|im_end|>\n'
 for(;;){
   const prompt=encode('system',String(sys).slice(0,350))+turns.map(m=>encode(m.role,String(m.content).slice(-900))).join('')+'<|im_start|>assistant\n<think>\n\n</think>\n\n'
   if((await model.tokenize(prompt,true)).length<930)return prompt
   if(turns.length<=1)throw Error('הבקשה ארוכה מדי למודל המקומי. נסו משפט קצר יותר.')
   turns=turns.slice(Math.max(2,turns.length-7))
 }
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
   const decoder=new TextDecoder()
   await model.createCompletion(prompt,{
    nPredict:76,useCache:true,abortSignal:controller.signal,
    sampling:{temp:.25,top_k:20,top_p:.85,penalty_repeat:1.07},
    onNewToken:(_token,piece)=>{
      if(controller.signal.aborted)return
      const chunk=decoder.decode(piece,{stream:true})
      if(chunk)send(chunk)
    }
   })
   check(controller.signal)
   const last=decoder.decode().replace(/\uFFFD+$/gu,'')
   if(last)send(last)
 }).finally(()=>{if(active===controller)active=null;signal?.removeEventListener('abort',stop)})
 queued=job.catch(()=>{})
 return job
}
async function dispose(){
 interrupt()
 const previous=engine
 engine=null
 if(boot)await boot.catch(()=>{})
 await queued
 if(previous)await previous.exit()
}
globalThis.CpuModel={hasCached,clearStorage,availability:available,load,generate,interrupt,dispose}
