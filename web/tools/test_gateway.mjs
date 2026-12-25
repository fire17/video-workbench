import assert from 'node:assert/strict'
import {voice} from '../worker/voice.mjs'
const origin='https://genie.invalid',url=origin+'/api/voice'
const sdp='v=0\r\nm=audio 9 UDP/TLS/RTP/SAVPF 111\r\nm=application 9 UDP/DTLS/SCTP webrtc-datachannel\r\n'
const env={OPENAI_API_KEY:'DUMMY'}
const base={sdp,voice:'marin',timing:'medium',level:50,dynamic:true,address:'f'}
const auth={'oai-authenticated-user-id':'visitor'}
const headers={...auth,origin,'x-genie-start':'explicit-call','content-type':'application/json'}
const post=(change={},head={})=>new Request(url,{method:'POST',headers:{...headers,...head},body:JSON.stringify({...base,...change})})
let calls=0
const upstream=async(u,opts)=>{
 calls++
 assert.equal(u,'https://api.openai.com/v1/live/sessions')
 assert.equal(opts.headers.Authorization,'Bearer DUMMY')
 const {session,transport}=JSON.parse(opts.body)
 assert.equal(session.store,false);assert.equal(session.model,'gpt-live-1.1');assert.equal(session.audio.output.voice,'marin')
 assert(session.instructions.includes('לָךְ'));assert.equal(transport.sdp,sdp);assert.equal(transport.type,'webrtc')
 return Response.json({transport:{sdp},id:'private',key:'DUMMY'},{status:201})
}
assert.equal((await voice(new Request(url),env,upstream)).status,403)
assert.equal((await (await voice(new Request(url,{headers:auth}),{},upstream)).json()).ready,false)
assert.equal((await (await voice(new Request(url,{headers:auth}),env,upstream)).json()).ready,true)
assert.equal((await voice(post(),{},upstream)).status,503)
for(let head of [{origin:'null'},{origin:'https://another.invalid'},{'sec-fetch-site':'cross-site'},{'x-genie-start':''},{'content-type':'text/plain'},{'oai-authenticated-user-id':''}]){
 assert.equal((await voice(post({},head),env,upstream)).status,403)
}
for(let o of [{level:120},{level:1.1},{voice:'rogue'},{dynamic:1},{timing:'fast'},{address:'x'},{sdp:''},{sdp:sdp+'m=video 9\r\n'},{sdp:'a'.repeat(50000)}]){
 assert.equal((await voice(post(o),env,upstream)).status,400)
}
assert.equal(calls,0)
const result=await voice(post(),env,upstream);assert.equal(result.status,200)
assert.deepEqual(await result.json(),{sdp});assert.match(result.headers.get('cache-control'),/no-store/)
assert.equal((await voice(post(),env,upstream)).status,429);assert.equal(calls,1)
for(const code of [400,401,402,403,404,429,500]){
 const r=await voice(post({},{'oai-authenticated-user-id':'u'+code}),env,async()=>new Response('DUMMY',{status:code}))
 assert.equal(r.status,code===429?429:502);assert(!(await r.text()).includes('DUMMY'))
}
console.log('Gateway passed auth, origin, configuration, bounded SDP, WebRTC contract, redaction, throttling and upstream errors with fake provider')
