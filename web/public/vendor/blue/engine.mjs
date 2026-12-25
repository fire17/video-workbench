/* Inference for the Hebrew part of the BlueV3 release. Uses single-threaded ORT WASM. */
import * as ort from '../../tts/ort.wasm.min.mjs'
ort.env.wasm.numThreads=1
ort.env.wasm.proxy=false
ort.env.wasm.wasmPaths=new URL('../../tts/',import.meta.url).href
const base='https://huggingface.co/notmax123/BlueV3-onnx/resolve/e9fbcd90b01e0f265c176ce00533bb14fc329944/'
const g2p='https://huggingface.co/notmax123/RenikudPlus/resolve/679c56ca449d41873fb8ff7711ddf7563d28198f/model_int8.onnx'
const files={g:'reni',d:'onnx_plain/duration_predictor_style.onnx',e:'onnx_plain/text_encoder.onnx',v:'onnx_plain/vector_estimator.onnx',w:'onnx_plain/vocoder.onnx'}
const float=(data,dims)=>new ort.Tensor('float32',Float32Array.from(data),dims)
const big=(data,dims)=>new ort.Tensor('int64',BigInt64Array.from(data,x=>BigInt(x)),dims)
const ones=n=>new ort.Tensor('float32',new Float32Array(n).fill(1),[1,1,n])
const scalar=x=>float([x],[1])
const heb=/[א-ת]/
function clean(text){
 const s=text.normalize('NFC').replace(/[\u200b-\u200f\u202a-\u202e\u2066-\u2069]/gu,'').replace(/[’׳]/gu,"'").replace(/["״”“]/gu,'').replace(/[-־–—]/g,' ').replace(/…/g,'.').replace(/\s+/g,' ').trim()
 if(!heb.test(s)||s.length>210||/[^א-ת\u0591-\u05c7 ,.?!;:()']/u.test(s))throw Error('נדרש משפט קצר בעברית בלבד. יש לכתוב מספרים במילים.')
 return /[.!?,;:]$/.test(s)?s:s+'.'
}
function logp(x){
 const m=Math.max(...x),t=m+Math.log(x.reduce((s,a)=>s+Math.exp(a-m),0))
 return Array.from(x,a=>a-t)
}
function condition(x,w){return w[0].map((_,j)=>x.reduce((v,a,i)=>v+Math.exp(a)*w[i][j],0))}
function label(meta,g,index,ch){
 const logits=(k,n)=>g[k+'_logits'].data.subarray(index*n,index*n+n)
 const C=logp(logits('consonant',25)),V=logits('vowel',6),S=logits('stress',2)
 const vc=meta.vowel_cond_consonant,sc=meta.stress_cond_consonant,sv=meta.stress_cond_vowel
 const refV=condition(C,vc),refS=condition(C,sc),refW=condition(logp(V),sv)
 const best=[{score:-Infinity},{score:-Infinity}]
 for(const c of meta.letter_consonant_constraints[ch]){
  const v0=logp(refV.map((b,i)=>V[i]-b+vc[c][i]))
  for(let v=0;v<6;v++){
   const s0=logp(refS.map((b,i)=>S[i]-b-refW[i]+sc[c][i]+sv[v][i]))
   for(let i=0;i<=(v?1:0);i++){
    const score=C[c]+v0[v]+s0[i]
    if(score>best[i].score)best[i]={score,c,v}
   }
  }
 }
 return best
}
function render(meta,raw,text,g){
 const forms=new Map(Object.entries(meta.overrides).map(([k,v])=>[k.normalize('NFD'),v]))
 const pointed=raw.match(/[א-ת\u0591-\u05c7']+/gu)||[]
 let i=0
 const ipa=text.replace(/[א-ת']+/gu,(word,start)=>{
  const directed=forms.get(pointed[i++]?.normalize('NFD'))
  if(directed)return directed
  const scores=Array.from(word,(ch,j)=>heb.test(ch)?label(meta,g,start+j+1,ch):null)
  let peak=-Infinity,accent=-1
  scores.forEach((q,j)=>{if(q&&q[1].score-q[0].score>peak){peak=q[1].score-q[0].score;accent=j}})
  return scores.map((pair,j)=>{
   if(!pair)return ''
   const {c,v}=pair[Number(j===accent)]
   const letter=word[j]
   const con=(word[j+1]==="'"?meta.geresh_map[letter]:undefined) || (c?meta.consonant_vocab[c]:'')
   const vowel=(j===accent?'ˈ':'')+(v?meta.vowel_vocab[v]:'')
   return letter==='ח'&&j===word.length-1&&v===1?vowel+'χ':con+vowel
  }).join('')
 })
 return ipa.replaceAll('dʒ','ʤ').replaceAll('tʃ','ʧ').replaceAll('g','ɡ').replaceAll('r','ʁ')
}
export class Blue {
 constructor(){this.nets={};this.styles=new Map()}
 async bytes(name){
  const url=name==='reni'?g2p:base+name
  const cache=await globalThis.caches?.open('genie-blue-v1').catch(()=>null)
  const hit=await cache?.match(url)
  const res=hit||await fetch(url,{credentials:'omit',referrerPolicy:'no-referrer'})
  if(!res.ok)throw Error('הורדת קובץ הקול נכשלה.')
  const b=await res.arrayBuffer()
  const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',b)),x=>x.toString(16).padStart(2,'0')).join('')
  if(hash!==this.meta.checks[name]){await cache?.delete(url);throw Error('אימות קובץ הקול נכשל.')}
  if(!hit&&cache)await cache.put(url,new Response(b)).catch(()=>{})
  return b
 }
 async load(progress=()=>{}){
  this.meta=await (await fetch(new URL('meta.json',import.meta.url))).json()
  let i=0
  for(const [k,f] of Object.entries(files)){
   progress('טוען את מנוע הקול · '+(++i)+' מתוך 5')
   const b=await this.bytes(f)
   this.nets[k]=await ort.InferenceSession.create(new Uint8Array(b),{executionProviders:['wasm'],graphOptimizationLevel:'basic',enableCpuMemArena:false})
  }
 }
 async voice(name){
  const f='voices/'+name+'.json'
  if(!this.meta.checks[f]||!/^\w+$/.test(name))throw Error('הקול לא נמצא.')
  if(!this.styles.has(name)){
   const json=JSON.parse(new TextDecoder().decode(await this.bytes(f)))
   const toFloat=t=>float(t.data.flat(Infinity),t.dims)
   this.styles.set(name,{style_ttl:toFloat(json.style_ttl),style_dp:toFloat(json.style_dp),speed:json.speed_scale.he})
  }
  return this.styles.get(name)
 }
 async phones(sentence){
  const raw=clean(sentence)
  const text=raw.replace(/[\u0591-\u05c7]/gu,'')
  const m=this.meta
  const ids=[m.cls_token_id,...Array.from(text,c=>m.vocab[c]??m.vocab['[UNK]']??0),m.sep_token_id]
  const g=await this.nets.g.run({input_ids:big(ids,[1,ids.length]),attention_mask:big(ids.map(()=>1),[1,ids.length]),speaker:big([0],[1]),target_speaker:big([0],[1])})
  return render(m,raw,text,g)
 }
 async synth(sentence,voice='noa'){
  const style=await this.voice(voice)
  const spoken=await this.phones(sentence)
  const ids=Array.from('<he>'+spoken+'</he>',ch=>this.meta.code[ch]??0)
  if(ids.length>300||ids.includes(0))throw Error('נדרש משפט קצר ללא סימנים מיוחדים.')
  const text_ids=big(ids,[1,ids.length]),text_mask=ones(ids.length)
  const {duration}=await this.nets.d.run({text_ids,text_mask,style_dp:style.style_dp})
  const n=Math.ceil(Math.floor(duration.data[0]*44100/style.speed)/3072)
  if(!Number.isInteger(n)||n<2||n>270)throw Error('אורך המשפט חורג מהטווח.')
  const {text_emb}=await this.nets.e.run({text_ids,text_mask,style_ttl:style.style_ttl})
  const noise=new Float32Array(144*n)
  for(let i=0;i<noise.length;i+=2){
   const t=2*Math.PI*Math.random(),r=Math.sqrt(-2*Math.log(1-Math.random()))
   noise[i]=r*Math.cos(t);noise[i+1]=r*Math.sin(t)
  }
  let latent=new ort.Tensor('float32',noise,[1,144,n])
  const steps=6
  const common={text_mask,text_emb,style_ttl:style.style_ttl,latent_mask:ones(n),total_step:scalar(steps),cfg_scale:scalar(4)}
  for(let j=0;j<steps;j++)latent=(await this.nets.v.run({...common,noisy_latent:latent,current_step:scalar(j)})).denoised_latent
  const {waveform}=await this.nets.w.run({latent})
  const pcm=waveform.data
  let peak=0
  for(const v of pcm)peak=Math.max(peak,Math.abs(v))
  if(!Number.isFinite(peak)||peak<.001)throw Error('לא התקבל שמע תקין.')
  if(peak>.95)for(let i=0;i<pcm.length;i++)pcm[i]*=.95/peak
  return {pcm,rate:44100}
 }
 async dispose(){for(const s of Object.values(this.nets))await s.release();this.nets={};this.styles.clear()}
}
