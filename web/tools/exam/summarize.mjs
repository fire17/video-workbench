// Run within the exam result directory after generating scores.json.
import {readFileSync as read,writeFileSync as write} from 'node:fs'
import {strict as assert} from 'node:assert'
const load=p=>JSON.parse(read(p))
const cases=load('exam.json'),spec=load('types.json'),scores=load('scores.json')
const expected=cases.filter(row=>row[4]!==null)
assert.equal(expected.length,spec.factualCount)
const report={}
const prompts=[]
for(const mode of ['text','clean','phone']){
 const all=scores.results.filter(x=>x.mode===mode)
 assert.equal(all.length,cases.length)
 const closed=all.filter(x=>x.target),open=all.filter(x=>spec.open.includes(x.id)),setup=all.filter(x=>spec.setup.includes(x.id))
 assert.equal(closed.length+open.length+setup.length,cases.length)
 const toLine=x=>({id:x.id,input:x.parts.map(j=>j.input),output:x.parts.map(j=>j.text),status:x.grade})
 const mismatches=closed.filter(x=>x.grade!=='hit')
 const interception=open.filter(x=>x.parts.some(p=>!!p.text))
 const missed=open.filter(x=>x.parts.length!==1)
 const deferred=open.filter(x=>x.parts.length===1&&!x.parts[0].text)
 report[mode]={...scores.summary[mode],open:open.length,openDeferred:deferred.length,openIntercepted:interception.length,
  openMissedOrSplit:missed.length,failed:mismatches.map(toLine),openReplies:interception.map(toLine)}
 if(mode==='clean')for(const x of deferred)prompts.push({id:x.id,text:x.parts[0].input,source:x.source})
}
write('summary.json',JSON.stringify(report,null,2))
write('open-llm.json',JSON.stringify(prompts,null,2))
console.log(JSON.stringify(Object.fromEntries(Object.entries(report).map(([m,x])=>[m,[x.hits,x.queries,x.openDeferred,x.open]]))))
