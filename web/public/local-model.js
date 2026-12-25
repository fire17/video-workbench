/* Genie Live · on-device inference. No network activity until an explicit load().
 * The runtime + GPU kernel are local. The public, revision-pinned weights load via
 * WebLLM's browser cache, independently from the PWA's speech sample cache. */
;(() => {
  'use strict'
  const id='Qwen3-0.6B-q4f16_1-MLC'
  const revision='8c14ce481d4c692769976ad52afea453a102df19'
  const base=new URL('.',document.currentScript?.src || document.baseURI)
  const record={
    model_id:id, model:'https://huggingface.co/mlc-ai/'+id+'/resolve/'+revision+'/',
    model_lib:new URL('vendor/webllm/qwen3.wasm',base).href,
    required_features:['shader-f16'],
    overrides:{context_window_size:1024},
    integrity:{
      config:'sha256-GQpRxWuaB6jYchJm+ORZvNGxaJvN/ylHlc0r/6ID/y0=',
      model_lib:'sha256-snd5f/8SQLqrpngre6Zxg0+GECK5KDyT/LS7fAbQNz0=',
      tokenizer:{'tokenizer.json':'sha256-rrEzB6cazY/oGGHZStVKtonfdzMYgJ7tPL55S0SS2uQ='},
      onFailure:'error'
    }
  }
  let engine=null,loading=null,active=null,epoch=0,draining=null
  const abort=()=>new DOMException('בוטל','AbortError')
  async function availability(){
    if(engine)return true
    try{
      if(!globalThis.isSecureContext || !globalThis.crypto?.subtle || !globalThis.WebAssembly || !globalThis.caches)return false
      const adapter=await navigator.gpu?.requestAdapter()
      const limits=adapter?.limits
      // WebLLM 0.2.89 requests these limits even on its smallest configuration.
      return !!(adapter?.features.has('shader-f16') &&
        limits.maxBufferSize>=268435456 && limits.maxStorageBufferBindingSize>=134217728 &&
        limits.maxComputeWorkgroupStorageSize>=32768 && limits.maxStorageBuffersPerShaderStage>=10)
    }catch{return false}
  }
  async function start(job){
    const check=()=>{if(job.epoch!==epoch)throw abort()}
    const emit=s=>{if(job.epoch===epoch)for(const fn of job.progress){try{fn(s)}catch{}}}
    emit('בודק תמיכה בזיכרון ובמעבד הגרפי…')
    if(!await availability())throw Error('המכשיר או הדפדפן אינם תומכים במודל WebGPU הזה.')
    check()
    emit('טוען את מנוע השיחה למכשיר…')
    const {MLCEngine}=await import('./vendor/webllm/index.js')
    check()
    const runtime=new MLCEngine({
      logLevel:'ERROR',appConfig:{model_list:[record],cacheBackend:'cache'},
      initProgressCallback:({progress})=>{
        if(!Number.isFinite(progress))return
        emit(progress>=1?'מכין את השיחה…':'טעינת המודל במכשיר · '+Math.max(0,Math.floor(progress*100))+'%')
      }
    })
    job.runtime=runtime
    try{
      await runtime.reload(id)
      check()
      engine=runtime
      emit('מודל השיחה נטען במכשיר')
    }catch(e){
      await runtime.unload().catch(()=>{})
      check()
      throw e
    }finally{job.runtime=null}
  }
  async function load(onProgress){
    if(draining)await draining
    if(engine)return
    const progress=typeof onProgress==='function'?onProgress:()=>{}
    if(loading){loading.progress.add(progress);return loading.done}
    const job=loading={epoch,progress:new Set([progress])}
    job.done=start(job).finally(()=>{if(loading===job)loading=null;job.progress.clear()})
    return job.done
  }
  function interrupt(){
    if(!active)return
    active.cancelled=true
    void active.engine.interruptGenerate().catch(()=>{})
  }
  function prompt(messages){
    if(!Array.isArray(messages)||messages.at(-1)?.role!=='user')throw TypeError('נדרשת הודעת משתמש בסוף השיחה.')
    const clean=messages.map(({role,content},i)=>{
      if((!['user','assistant'].includes(role)&&!(role==='system'&&i===0))||typeof content!=='string')
        throw TypeError('הודעה לא תקינה')
      return {role,content:content.replace(/<\|(?:im_start|im_end|endoftext)\|>/g,'').trim()}
    })
    const prefix=clean[0].role==='system'?[clean.shift()]:[]
    const last=clean.pop()
    if(!last.content)throw Error('אין טקסט לשליחה.')
    // Keep recent complete exchanges. Older text remains visible in the UI.
    const recent=[last]
    let remaining=1100-last.content.length-(prefix[0]?.content.length||0)
    while(clean.length>=2 && recent.length<9){
      const a=clean.pop(),u=clean.pop()
      if(a.role!=='assistant'||u.role!=='user')break
      remaining-=a.content.length+u.content.length
      if(remaining<0)break
      recent.unshift(u,a)
    }
    return [...prefix,...recent]
  }
  // Suppress model control tags even when the stream splits them across deltas.
  function outputFilter(emit){
    let text='',hidden=false,started=false
    return (s,flush=false)=>{
      text+=s
      while(text){
        if(text.startsWith('<think>')){text=text.slice(7);hidden=true;continue}
        if(text.startsWith('</think>')){text=text.slice(8);hidden=false;continue}
        if(text[0]==='<'&&['<think>','</think>'].some(tag=>tag.startsWith(text))){
          if(flush)text=''
          break
        }
        const i=text.indexOf('<',1),n=i<0?text.length:i
        const block=text.slice(0,n);text=text.slice(n)
        if(hidden)continue
        const visible=started?block:block.trimStart()
        if(visible){started=true;emit(visible)}
      }
      return started
    }
  }
  async function generate(messages,onDelta,signal){
    if(signal?.aborted)throw abort()
    if(!engine||draining)throw Error('צריך לטעון את המודל לפני השיחה.')
    if(typeof onDelta!=='function')throw TypeError('נדרשת פונקציה להצגת התשובה.')
    const previous=active
    if(previous)interrupt()
    const job=active={engine,cancelled:false}
    const check=()=>{if(job.cancelled||active!==job||signal?.aborted||engine!==job.engine)throw abort()}
    const cancel=()=>{if(active===job)interrupt()}
    signal?.addEventListener('abort',cancel,{once:true})
    job.done=(async()=>{
      if(previous)await previous.done.catch(()=>{})
      check()
      let turns=prompt(messages)
      for(;;){
        let shown=false
        const output=outputFilter(s=>{check();shown=true;onDelta(s)})
        try{
          const stream=await job.engine.chat.completions.create({
            messages:turns,stream:true,max_tokens:108,temperature:0.55,top_p:0.88,
            repetition_penalty:1.08,extra_body:{enable_thinking:false}
          })
          for await(const part of stream){
            check()
            const delta=part.choices?.[0]?.delta?.content
            if(typeof delta==='string')output(delta)
          }
          check()
          if(!output('',true))throw Error('לא התקבלה תשובה קולית מהמודל. נסו שאלה קצרה יותר.')
          return
        }catch(err){
          check()
          if(shown||err.name!=='ContextWindowSizeExceededError')throw err
          const start=turns[0].role==='system'?1:0
          if(turns.length-start<3)throw Error('ההודעה ארוכה מדי למודל במכשיר. נסו לקצר אותה.')
          turns.splice(start,2)
        }
      }
    })()
    try{await job.done}
    finally{
      signal?.removeEventListener('abort',cancel)
      if(active===job)active=null
    }
  }
  async function dispose(){
    if(draining)return draining
    ++epoch
    const pending=loading,turn=active,old=engine
    engine=null
    interrupt()
    draining=(async()=>{
      if(pending?.runtime)await pending.runtime.unload().catch(()=>{})
      if(pending)await pending.done.catch(()=>{})
      if(turn)await turn.done.catch(()=>{})
      if(old)await old.unload()
    })().finally(()=>{draining=null})
    return draining
  }
  globalThis.GenieModel=Object.freeze({availability,load,generate,interrupt,dispose})
})()
