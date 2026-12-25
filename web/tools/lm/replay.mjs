// Node 24. No network. Arguments are model GGUF, trusted adapter, frozen exam scores and --threads.
// Use with the matching local WASM, JS and digest implementation next to the adapter.
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
const bytes=readFileSync(process.argv[4])
const scores=JSON.parse(bytes)
const input=scores.results.filter(x=>x.mode==='clean')
assert.equal(input.length,28)
assert.equal(input.filter(x=>x.grade==='fallback').length,13)
assert.equal(input.filter(x=>x.grade==='hit').length,7)
assert(input.every(x=>x.parts.length===1))
const {m}=await import('./engine.mjs')
const prompt='אתה בינה מלאכותית, מדבר בלבד. אין לך גוף. אמור בכנות מה אינך יכול לדעת או לעשות. ענה במשפט אחד בעברית טבעית.'
const system={role:'system',content:prompt}
const emit=x=>console.log(JSON.stringify(x))
try{
 if(process.argv.includes('--threads'))assert.equal(m.threads,3)
 const t=performance.now()
 await m.prepare?.(prompt)
 emit({type:'setup',threads:m.threads,prompt,prepareMs:Math.round(performance.now()-t),scoresSha256:createHash('sha256').update(bytes).digest('hex')})
 let group='',history=[]
 for(const row of input){
  if(group!==row.group){group=row.group;history=[]}
  const text=row.parts[0].input
  const user={role:'user',content:text}
  let out=row.parts[0].text||'',firstMs=null,totalMs=null,chunks=0
  const route=out?'tool':'model'
  if(!out){
   const t=performance.now()
   await m.generate([system,...history,user],delta=>{
     firstMs??=Math.round(performance.now()-t)
     out+=delta;chunks++
   })
   totalMs=Math.round(performance.now()-t)
  }
  emit({id:row.id,group,historyTurns:history.length/2,route,source:row.source,input:text,target:row.target,answer:out,firstMs,totalMs,chunks})
  if(out.trim())history.push(user,{role:'assistant',content:out.trim()})
 }
}finally{await m.dispose()}
