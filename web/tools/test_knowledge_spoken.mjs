// Node 24. Release harness. Chat histories reset on mode and group boundaries.
// node tools/test_knowledge_spoken.mjs input-asr.json output-results.json [path/to/knowledge.js]
// User turns come exclusively from the supplied ASR log, with gold inputs for a separate control.
// Fallback calls are not run here and are counted as unresolved, never as errors solved by AI.
import {readFileSync as read,writeFileSync as write} from 'node:fs'
import {createHash} from 'node:crypto'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {strict as assert} from 'node:assert'
const [src,out,knowledge='public/knowledge.js']=process.argv.slice(2)
assert(src&&out,'Please specify the ASR log and output file')
const records=JSON.parse(read(src))
const sha=path=>createHash('sha256').update(read(path)).digest('hex')
await import(pathToFileURL(resolve(knowledge)))
assert(globalThis.GenieKnowledge?.Session)
const norm=s=>String(s||'').toLowerCase().normalize('NFD').replace(/[\u0591-\u05bd\u05bf\u05c1\u05c2\u05c4\u05c5\u05c7]/g,'').replace(/[^\p{L}\p{N}]+/gu,' ').trim()
function match(text,target){
 const a=' '+norm(text)+' '
 return target.split('|').some(word=>{
  const key=norm(word)
  if(!key||a.includes(' לא '+key+' ')||a.includes(' אינה '+key+' '))return false
  return a.includes(' '+key+' ')
 })
}
const count=(rows,fn)=>rows.filter(fn).length
const quantile=(values,p)=>values.slice().sort((a,b)=>a-b)[Math.max(0,Math.ceil(values.length*p)-1)]??null
const results=[],summary={}
for(const mode of ['text','clean','phone']){
 const rows=records.filter(x=>x.mode===(mode==='text'?'clean':mode))
 assert(rows.length>0&&rows.every(x=>Array.isArray(x.final)))
 const seen=new Set()
 let k,group
 const report=[]
 for(const row of rows){
  assert(!seen.has(row.id));seen.add(row.id)
  if(row.group!==group){group=row.group;k=new globalThis.GenieKnowledge.Session()}
  const inputs=mode==='text'?[row.source]:row.final.map(x=>x.text.trim()).filter(Boolean)
  const parts=[]
  for(const input of inputs){
    const start=performance.now()
    const answer=k.reply(input)
    const resolveMs=Number((performance.now()-start).toFixed(3))
    parts.push({input,kind:answer?.kind||null,text:answer?.text||null,resolveMs})
  }
  const answer=parts.at(-1)?.text
  const grade=!row.answer?'context':!inputs.length?'missed':inputs.length>1?'split':!answer?'fallback':match(answer,row.answer)?'hit':'different'
  const item={id:row.id,group,mode,grade,source:row.source,target:row.answer,parts}
  if(mode!=='text')Object.assign(item,{exact:row.exact,audioMs:row.audioMs,endpointMs:row.endpointMs,partial:row.partial})
  report.push(item);results.push(item)
 }
 const replies=report.filter(x=>x.target)
 const resolved=replies.filter(x=>['hit','different'].includes(x.grade))
 const times=resolved.map(x=>x.parts.at(-1).resolveMs)
 const info={turns:report.length,queries:replies.length,hits:count(replies,x=>x.grade==='hit'),different:count(replies,x=>x.grade==='different'),unresolved:count(replies,x=>x.grade==='fallback'),missed:count(replies,x=>x.grade==='missed'),medianLookupMs:quantile(times,.5),p95LookupMs:quantile(times,.95)}
 if(mode!=='text')Object.assign(info,{exactAsr:count(report,x=>x.exact),split:count(report,x=>x.parts.length>1),withPartials:count(report,x=>x.partial.length),endpointMedianMs:quantile(rows.map(x=>x.endpointMs).filter(Number.isFinite),.5)})
 summary[mode]=info
}
assert(summary.text.turns===summary.phone.turns&&summary.clean.queries>0)
write(out,JSON.stringify({knowledgeSHA256:sha(knowledge),asrSHA256:sha(src),summary,results},null,1))
console.log(JSON.stringify(summary,null,1))
