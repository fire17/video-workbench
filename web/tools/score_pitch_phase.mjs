// Usage: node tools/score_pitch_phase.mjs public/knowledge.js REPORT.json MATRIX.json [MORE.json ...]
// Each initial input is independent. Never use the gold label to pick a transcript.
import {readFileSync as read,writeFileSync as write} from 'node:fs'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {createHash} from 'node:crypto'
import {strict as assert} from 'node:assert'
const [knowledge,out,...paths]=process.argv.slice(2)
await import(pathToFileURL(resolve(knowledge)))
const {Session,clean,places}=globalThis.GenieKnowledge
const raw=paths.flatMap(f=>JSON.parse(read(f)))
const norm=t=>clean(t).replace(/[^א-תa-z0-9]+/g,' ').trim()
const strict=s=>/(?:^| )[והשלב]*ביר[הת](?: |$)/u.test(norm(s))
const positives=new Set('jp0 jp1 jp2 jp3 jp5 jp6 jp9 jp13 jp14 fact0 fact1 h01 h03 h06 h07 h08 h25 h27 h28 b01 b03 b04 b05 b06 b07'.split(' '))
const rows=raw.map(({set,id,ratio,leadMs,source,target,transcript,asrMs})=>{
 const positive=positives.has(id)
 const response=new Session().reply(transcript)
 const answer=response?.kind==='capital'?response.text:null
 const hit=!!(answer&&positive&&target.split('|').some(t=>(' '+norm(answer)+' ').includes(' '+norm(t)+' ')))
 const country=response?.place?.country
 return {set,id,ratio,leadMs,source,transcript,asrMs,positive,exact:norm(source)===norm(transcript),noun:strict(transcript),answer,hit,country,unresolved:!response}
})
const key=(x,offset=0)=>[x.id,x.ratio,x.leadMs+offset].join('/')
const idx=new Map(rows.map(x=>[key(x),x]))
assert(idx.size===rows.length)
const count=(a,f)=>a.filter(f).length
const group=(a,k)=>Object.fromEntries([...new Set(a.map(x=>x[k]))].map(v=>[v,summarize(a.filter(x=>x[k]===v))]))
function summarize(a){
 const pos=a.filter(x=>x.positive),neg=a.filter(x=>!x.positive)
 return {n:a.length,exact:count(a,x=>x.exact),capitalQuestions:pos.length,capitalTerm:count(pos,x=>x.noun),correctCapital:count(pos,x=>x.hit),
   wrongCapital:count(pos,x=>x.answer&&!x.hit),controlQuestions:neg.length,spuriousCapital:count(neg,x=>x.answer)}
}
// Deliberately conservative. Proceed only from an unresolved direct question,
// and accept a new capital only when the country survives both transcriptions.
function retry(x){
 const s=norm(x.transcript)
 return x.unresolved&&!x.noun&&/(?:^| )ו?מה(?:י|ו)?(?: [א-ת]{1,8}){1,4} [א-ת]+/u.test(s)&&
    places.some(p=>(' '+s+' ').includes(' '+norm(p.country)+' '))
}
function choose(base,alt){
 if(!retry(base)||!alt?.answer||!alt.noun||!alt.country)return base
 const same=(' '+norm(base.transcript)+' ').includes(' '+norm(alt.country)+' ')
 return same?alt:base
}
function compare(a,delta){
 const first=a.filter(x=>idx.has(key(x,delta)))
 const both=first.map(x=>({x,y:idx.get(key(x,delta))}))
 const final=both.map(({x,y})=>choose(x,y))
 const rest=both.filter(({x})=>retry(x))
 return {delta,n:first.length,transcriptChanged:count(both,({x,y})=>norm(x.transcript)!==norm(y.transcript)),
    NounGainedUnfiltered:count(both,({x,y})=>x.positive&&!x.noun&&y.noun),
    NounLostUnfiltered:count(both,({x,y})=>x.positive&&x.noun&&!y.noun),
    capitalGainUnfiltered:count(both,({x,y})=>x.positive&&!x.hit&&y.hit),
    capitalLossUnfiltered:count(both,({x,y})=>x.positive&&x.hit&&!y.hit),
    gateAttempts:rest.length,gateAccepted:count(both,({x,y})=>choose(x,y)!==x),
    initial:summarize(first),filtered:summarize(final),
    replacements:both.filter(({x,y})=>choose(x,y)!==x).map(({x,y})=>[x.id,x.ratio,x.leadMs,x.transcript,y.transcript])}
}
const delta=[200,400,600,-200,-400,-600].map(n=>compare(rows,n))
const report={knowledgeSHA256:createHash('sha256').update(read(knowledge)).digest('hex'),total:summarize(rows),byPitch:group(rows,'ratio'),byPadding:group(rows,'leadMs'),bySet:group(rows,'set'),delta,
 falsePositives:rows.filter(x=>!x.positive&&x.answer).map(x=>[x.id,x.ratio,x.leadMs,x.transcript,x.answer]),
 failures:rows.filter(x=>x.positive&&!x.hit).map(x=>[x.id,x.ratio,x.leadMs,x.transcript,x.answer])}
write(out,JSON.stringify(report,null,1))
console.log(JSON.stringify({total:report.total,delta:delta.map(x=>[x.delta,x.gateAttempts,x.gateAccepted,x.initial.correctCapital,x.filtered.correctCapital])}))
