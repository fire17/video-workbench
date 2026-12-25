// Preserve Exam C's whole-alias rule, then inspect the raw replies for contradictions.
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const rows=readFileSync(process.argv[2]||new URL('./q4-clean.jsonl',import.meta.url),'utf8')
 .trim().split('\n').map(line=>JSON.parse(line)).filter(row=>row.id)
assert.equal(rows.length,28)
const norm=s=>String(s||'').toLowerCase().normalize('NFD').replace(/[\u0591-\u05bd\u05bf\u05c1\u05c2\u05c4\u05c5\u05c7]/g,'').replace(/[^\p{L}\p{N}]+/gu,' ').trim()
const match=row=>row.target.split('|').some(name=>{
 const key=norm(name),s=' '+norm(row.answer)+' '
 return key&&!s.includes(' לא '+key+' ')&&!s.includes(' אינה '+key+' ')&&s.includes(' '+key+' ')
})
const factual=rows.filter(x=>x.target)
const fallback=factual.filter(x=>x.route==='model')
const open=rows.filter(x=>['c10','c25','c26','c27','c28'].includes(x.id))
assert.equal(factual.length,20)
assert.equal(fallback.length,13)
assert.equal(open.length,5)
assert(open.every(x=>x.route==='model'))
const scoring=qs=>({count:qs.length,aliasHits:qs.filter(match).map(x=>x.id),aliasMisses:qs.filter(x=>!match(x)).map(x=>x.id)})
const latency=qs=>{
 const at=(k,p)=>qs.map(x=>x[k]).sort((a,b)=>a-b)[Math.ceil(qs.length*p)-1]
 return {count:qs.length,p50FirstMs:at('firstMs',.50),p95FirstMs:at('firstMs',.95),p50TotalMs:at('totalMs',.50),p95TotalMs:at('totalMs',.95)}
}
console.log(JSON.stringify({
 factual:scoring(factual),fallback:scoring(fallback),generated:latency([...fallback,...open]),
 openRequests:open.map(x=>({id:x.id,asr:x.input,answer:x.answer,firstMs:x.firstMs,totalMs:x.totalMs}))
},null,2))
