// Provider completely mocked. The test must never call getUserMedia, network APIs or a paid model.
const vm=require('node:vm'),fs=require('node:fs'),assert=require('node:assert/strict')
const trace=JSON.parse(fs.readFileSync('public/trial/trace.json'))
const el={},events={},sent=[],timeouts=new Map(),links=[]
for(const id of ['compare','referenceInfo','referenceText','run','agree','player','markers','referenceControls'])
 el[id]={hidden:true,disabled:false,checked:false,children:[],textContent:'',controls:true,pause(){}}
const bus={stream:{getTracks:()=>[{stop(){sent.push('stop')}}]}}
class MockAudio{
 constructor(){this.currentTime=.25;this.destination='loudspeaker'}
 createMediaStreamDestination(){return bus}
 createBufferSource(){return {connect(a){links.push(a)},start(t){sent.push(t)}}}
 async decodeAudioData(){return {duration:1.5}}
 async resume(){}
 async close(){}
}
let upstream=false,paid=0,exits=0
const ctx={document:{getElementById:id=>el[id],addEventListener:(k,f)=>events[k]=f},
 window:{addEventListener:(k,f)=>events[k]=f},AudioContext:MockAudio,
 GenieCall:{Cloud:class{
   constructor(ui){this.ui=ui}
   async connect(stream){assert.equal(stream,bus.stream);paid++;this.ui.ready()}
   close(){exits++}
 }},setTimeout(fn,n){timeouts.set(n,fn);return n},clearTimeout(n){timeouts.delete(n)},clearInterval(){},
 fetch:async path=>{
   assert.match(path,/^(?:\/api\/voice|trial\/(?:trace.json|[1-6].wav))$/)
   return {ok:true,json:async()=>path==='/api/voice'?{ready:upstream}:trace,arrayBuffer:async()=>new ArrayBuffer(2)}
 }}
const setup=()=>vm.runInNewContext(fs.readFileSync('public/reference.js','utf8'),ctx)
const tick=()=>new Promise(ok=>setImmediate(ok))
;(async()=>{
 setup();await tick();el.agree.checked=true;await el.compare.onclick()
 assert.equal(paid,0)
 upstream=true;el.agree.checked=false;setup();await tick();await el.compare.onclick()
 assert.equal(paid,0)
 el.agree.checked=true;el.agree.onchange();await el.compare.onclick()
 assert.equal(paid,1)
 assert.deepEqual(sent,trace.events.filter(e=>e.type==='input').map(e=>e.ms/1000+.25))
 assert.equal(links.filter(x=>x===bus).length,6)
 assert.equal(links.filter(x=>x==='loudspeaker').length,6)
 timeouts.get(32000)()
 assert.equal(exits,1);assert(!el.agree.checked);assert.equal(sent.at(-1),'stop')
 el.agree.checked=true;el.agree.onchange();await el.compare.onclick();events.pagehide()
 assert.equal(exits,2)
 console.log('PASS simulated reference. Disabled until ready + explicit opt-in, synthetic media only, six timed inputs, timeout, page exit, reset.')
})().catch(e=>{console.error(e);process.exitCode=1})
