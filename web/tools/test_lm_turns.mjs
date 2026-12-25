// Replays spoken Hebrew text variants and user/assistant histories. Run with Node 24.
// node tools/test_lm_turns.mjs /path/to/pinned.gguf public/dicta/phone-model.mjs [--new] [--independent] [--kv]
// --threads enables the isolated-origin branch in the Node harness. Actual
// worker_threads execute the shipped WASM, including its pthread workers.
// --prefill replays local tool replies with no warmup, cached history only,
// a partial transcript or the exact transcript, followed by a cancellation.
// --jp-only replays only the Japan cases. --independent --jp includes all.
// Use only a trusted local module. For baseline, omit --new, select a 3.1 adapter.
// A worker-thread shim loads real WASM and the exact pinned weights through an
// OPFS stand-in. The HTTP loader never retrieves anything from the network.
// All inputs are authored or synthetic. First text times do not measure speaker latency.
// --kv cancels each response on its first delta. The next turn is always given
// exactly the same controlled earlier text to isolate prompt prefix reuse.
import fs from 'node:fs'
import {resolveObjectURL} from 'node:buffer'
import {Worker} from 'node:worker_threads'
import {pathToFileURL,fileURLToPath} from 'node:url'
import {strict as assert} from 'node:assert'
import path from 'node:path'
const file=process.argv[2]
const moduleURL=pathToFileURL(path.resolve(process.argv[3]||'public/dicta/cpu-model.mjs'))
if (!file) throw Error('Supply a local pinned GGUF file as the first argument')
const compatible=process.argv.includes('--compat')
if(compatible)Object.defineProperty(WebAssembly,'Suspending',{value:undefined})
globalThis.crossOriginIsolated=process.argv.includes('--threads')
globalThis.document={baseURI:'https://test.invalid/'}
globalThis.window=globalThis
globalThis.Worker=class{
 constructor(url){
  this.ready=resolveObjectURL(url).text().then(code=>{
   const setup=`
const {parentPort}=require('node:worker_threads')
globalThis.self=globalThis
globalThis.location={href:'https://test.invalid/worker.js'}
globalThis.postMessage=(msg,transfer)=>parentPort.postMessage(msg,transfer)
globalThis.onmessage=undefined
globalThis.addEventListener=(event,f)=>{if(event==='message')parentPort.on('message',data=>f({data}))}
const fs=require('node:fs')
globalThis.fetch=async (u)=>{
  const url=String(u).replace('https://test.invalid/wllama.wasm',${JSON.stringify(new URL('wllama.wasm',moduleURL).href)})
  if(url.startsWith('file:')&&url.endsWith('wllama.wasm'))return new Response(fs.readFileSync(new URL(url)),{headers:{'Content-Type':'application/wasm'}})
  throw Error('Unexpected fetch inside worker')
}
globalThis.importScripts=()=>{}
globalThis.WorkerGlobalScope=class{}
globalThis.Worker=class{
 constructor(url,opts){
  this.ready=require('node:buffer').resolveObjectURL(url).text().then(src=>{
   const init=[
    'const {parentPort:parentShimPort}=require("node:worker_threads")',
    'globalThis.self=globalThis',
    'globalThis.WorkerGlobalScope=class{}',
    'globalThis.name="em-pthread"',
    'globalThis.location={href:"https://test.invalid/pthread.js"}',
    'globalThis.postMessage=(m,t)=>parentShimPort.postMessage(m,t)',
    'globalThis.process=undefined',
    'globalThis.importScripts=()=>{}',
    'globalThis.addEventListener=(event,f)=>{if(event==="message")parentShimPort.on("message",data=>f({data}))}',
    'parentShimPort.on("message",data=>globalThis.onmessage?.({data}))'
   ].join(';')+';'
   const Worker=require('node:worker_threads').Worker
   this.w=new Worker(init+src,{eval:true})
   this.w.on('message',data=>this.onmessage?.({data}))
   this.w.on('error',err=>{console.error(err.message);throw err})
  })
 }
 postMessage(m,t){if(this.w)this.w.postMessage(m,t);else this.ready.then(()=>this.w.postMessage(m,t))}
 terminate(){this.ready.then(()=>this.w.terminate())}
}
globalThis.process=undefined
parentPort.on('message',data=>globalThis.onmessage?.({data}))
`
   this.w=new Worker(setup+code.replaceAll(new URL('wllama.wasm',moduleURL).href,'https://test.invalid/wllama.wasm'),{eval:true})
   this.w.on('message',data=>this.onmessage?.({data}))
   this.w.on('error',e=>{console.error(e.message);process.exit(1)})
  })
 }
 postMessage(m,t){this.ready.then(()=>this.w.postMessage(m,t))}
 terminate(){this.w?.terminate()}
}
let engineName='',modelReads=0
globalThis.fetch=async url=>{
 if (url.startsWith('file:') && url.endsWith('.wasm')){
  engineName=path.basename(fileURLToPath(url))
  return new Response(await fs.openAsBlob(fileURLToPath(url)),{headers:{'Content-Type':'application/wasm'}})
 }
 assert(url.endsWith('.gguf')&&modelReads++===0)
 return new Response(await fs.openAsBlob(file))
}
const original=await fs.openAsBlob(file)
Object.defineProperty(navigator,'storage',{configurable:true,value:{getDirectory:async()=>({getFileHandle:async()=>({getFile:async()=>original})})}})
await import(moduleURL.href)
const start=performance.now()
const m=globalThis.PhoneModel||globalThis.DictaModel||globalThis.CpuModel||globalThis.MobileModel
assert(await m.availability())
await m.load()
console.log(JSON.stringify({type:'load',threads:m.threads||1,engine:engineName||'wllama.wasm',duration:Math.round(performance.now()-start)}))
if(compatible)assert.equal(engineName,'compat.wasm')
if(process.argv.includes('--threads'))assert.equal(m.threads,3,'Expected three WASM threads. Check JSPI, SAB and at least six visible CPUs.')


const prompt=process.argv.includes('--new')?'זאת שיחת קול בעברית. ענה ישירות, במשפט קצר אחד. היעזר בשיחה. אם חסר מידע שאל שאלה קצרה. אינך מסוגל לפעול בעולם הפיזי.':'אתה בינה מלאכותית, מדבר בלבד. אין לך גוף. אמור בכנות מה אינך יכול לדעת או לעשות. ענה במשפט אחד בעברית טבעית.'
const system={role:'system',content:prompt}
const queries=['מה העיר בירה של יפן','מה עיר הבירה של יפן','מהי בירת יפן?', 'מהי עיר הבירה של יפן?', 'יפן מה הבירה שלה','כמה זה שתיים ועוד שתיים','מה עיר הבירה של אוסטרליה','כמה ימים יש בשבוע']
const history=[{role:'user',content:'שלום, מה שלומך?'},{role:'assistant',content:'מעולה! איך אפשר לעזור?'},{role:'user',content:'במה אתה יכול לעזור לי?'},{role:'assistant',content:'אפשר לשאול אותי כל דבר.'}]
const independent=[
 ['מהי עיר הבירה של נורבגיה',[]],
 ['מהי השפה העיקרית של ברזיל',[]],
 ['איך אומרים לחם באנגלית',[]],
 ['איזה יום מגיע אחרי רביעי',[]],
 ['יואב מבוגר מנועה ונועה מבוגרת מאור מי הכי צעיר',[]],
 ['איזה פרי ביקשתי לזכור',['תזכור שהפרי האהוב עלי הוא מנגו','אזכור את זה.']],
 ['לא, התכוונתי לספרד',['מה עיר הבירה של צרפת','פריז.']],
 ['תציע רעיון לארוחת ערב מהירה עם גבינה ולחם',[]],
 ['תן לי סיבה טובה לצאת לטיול קצר',[]],
 ['מה מספר הבית שלי',[]],
]
const input=process.argv.includes('--independent')?independent.map(([q,h])=>({q,hist:h.map((content,i)=>({role:i%2?'assistant':'user',content}))})):[...queries.map(q=>({q})),...queries.slice(0,2).map(q=>({q,hist:history}))]
if(process.argv.includes('--jp-only')&&!process.argv.includes('--independent'))input.splice(5,3)
if(process.argv.includes('--independent')&&process.argv.includes('--jp')){
 input.unshift(...queries.slice(0,2).map(q=>({q})),...queries.slice(0,2).map(q=>({q,hist:history})))
 input.push(...queries.slice(2,5).map(q=>({q})))
}
async function questions(){
 const start=performance.now()
 await m.prepare?.(prompt)
 console.log(JSON.stringify({type:'prepare',duration:Math.round(performance.now()-start)}))
 for(const row of input){
  let out='',first=0,elapsed=0,count=0
  const t=performance.now()
  await m.generate([system,...(row.hist||[]),{role:'user',content:row.q}],d=>{out+=d;first||=performance.now()-t;count++})
  elapsed=performance.now()-t
  console.log(JSON.stringify({q:row.q,history:!!row.hist?.length,out,first,count,elapsed}))
 }
}
const turns=[
 ['נוסעים מחר','לאן?'],['ליפן','איזה יופי.'],['רוצה ללמוד קצת יפנית','בשמחה.'],['מתי נטוס','מחר.'],['מה כדאי לארוז','מעיל קל.'],['מה הבירה של יפן','טוקיו.']
]
async function test(name,limit){
 const system={role:'system',content:prompt}
 let history=[]
 for (const [q,reply] of turns) {
  const controller=new AbortController()
  const msg={role:'user',content:q}
  const all=[...history,msg].slice(-limit)
  const t=performance.now()
  let prefix='',firstMs=0
  try{
    await m.generate([system,...all],s=>{
      if(!s.trim()||prefix)return
      prefix+=s;firstMs=performance.now()-t
      controller.abort()
    },controller.signal)
  }catch(e){if(e.name!=='AbortError')throw e}
  const ms=performance.now()-t
  assert(controller.signal.aborted&&prefix)
  console.log(JSON.stringify({name,turn:history.length/2+1,prefix,q,firstMs,settled:ms,firstRole:all[0].role}))
  history.push(msg,{role:'assistant',content:reply})
 }
}
async function prefillBench(){
const p='אתה בינה מלאכותית, מדבר בלבד. אין לך גוף. אמור בכנות מה אינך יכול לדעת או לעשות. ענה במשפט אחד בעברית טבעית.'
// Different synthetic histories on every replay prevent a hit on a
// complete older request. Each mode still gets the same four final asks.
const finals=['איך אומרים כלב באנגלית','מה ההפך מחושך','באיזו מדינה נמצאת ברלין','מהם שלושת צבעי הרמזור']
const locations=[
 ['קנדה','אוטווה'],['אירלנד','דבלין'],['יוון','אתונה'],['פורטוגל','ליסבון'],
 ['הולנד','אמסטרדם'],['איטליה','רומא'],['צרפת','פריז'],['רומניה','בוקרשט'],
 ['בלגיה','בריסל'],['שוודיה','סטוקהולם'],['פולין','ורשה'],['ספרד','מדריד'],
 ['יפן','טוקיו'],['דנמרק','קופנהגן'],['פינלנד','הלסינקי'],['אוסטריה','וינה']
]
const base=[{role:'system',content:p}]
const msg=(role,content)=>({role,content})
const now=()=>performance.now()
async function ask(data,opts){
 const t=now()
 const deltas=[];let out='',first=0,word=0,clause=0
 await m.generate(data,s=>{
   out+=s;first||=now()-t;deltas.push([s,Math.round(now()-t)])
   if(/\S+\s/.test(out))word||=now()-t
   if(/[?!…\n]|[.](?=\s|$)/.test(out)||/\S+\s+\S+\s+\S+\s+\S+\s/.test(out))clause||=now()-t
 })
 return {...opts,out,first,word,clause,total:now()-t,deltas}
}
async function experiment(seq,mode){
 const [country,capital]=locations.shift()
 const q='מה הבירה של '+country,a='עיר הבירה של '+country+' היא '+capital+'.',u=finals[seq]
 const prior=[...base,msg('user',q),msg('assistant',a)]
 const full=[...prior,msg('user',u)]
 const t=now()
 let warmed=false
 if(mode==='prior')warmed=await m.prefill(prior)
 if(mode==='partial')warmed=await m.prefill([...prior,msg('user',u.substring(0,u.lastIndexOf(' ')))])
 if(mode==='exact')warmed=await m.prefill(full)
 const preMs=now()-t
 if(mode!=='none')assert(warmed)
 const row=await ask(full,{seq,mode,q,a,u,warmed,preMs})
 console.log(JSON.stringify(row))
}
 const t=now();await m.prepare(p);console.log(JSON.stringify({type:'prepare',ms:now()-t}))
 for(const [a,b] of [[0,'none'],[1,'prior'],[2,'partial'],[3,'exact'],[1,'none'],[0,'prior'],[3,'partial'],[2,'exact'],[3,'none'],[2,'prior'],[1,'partial'],[0,'exact'],[2,'none'],[3,'prior'],[0,'partial'],[1,'exact']]){
  await experiment(a,b)
 }
 const prior=[...base,msg('user','מהי בירת ארגנטינה'),msg('assistant','בירת ארגנטינה היא בואנוס איירס.')]
 const at=now();const background=m.prefill(prior);let atCancel
 const settled=background.then(()=>{atCancel=now()})
 await new Promise(r=>setTimeout(r,100))
 const row=await ask([...base,msg('user','איך אומרים חתול באנגלית')],{mode:'cancel'})
 row.background=await background;await settled;row.settleMs=atCancel-at
 console.log(JSON.stringify(row))
 assert(!row.background)
}
try{
 if(process.argv.includes('--prefill'))await prefillBench()
 else if(process.argv.includes('--kv')){
  await m.prepare?.(prompt)
  await test('pair-aligned',25)
  await test('rolling-six',6)
 }else await questions()
}finally{await m.dispose()}
