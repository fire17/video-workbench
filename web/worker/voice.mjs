// Only the owner-authenticated, private Site may originate calls. Never log offers,
// credentials, visitor identities, provider response bodies or transcripts.
const voices=['marin','pearl','stone','willow','yomna','nader','ripple','halo','vesper','tempo','gleam','cinder']
const recent=new Map()
const json=(status,o)=>Response.json(o,{status,headers:{
 'cache-control':'private, no-store', 'x-content-type-options':'nosniff',
 'cross-origin-resource-policy':'same-origin','referrer-policy':'no-referrer'
}})
async function bounded(req){
 if(Number(req.headers.get('content-length'))>49152||!req.body)throw Error()
 const r=req.body.getReader(),dec=new TextDecoder('utf-8',{fatal:true})
 let total=0,s=''
 for(;;){
  const {value,done}=await r.read()
  if(done)break
  total+=value.byteLength
  if(total>49152){await r.cancel();throw Error()}
  s+=dec.decode(value,{stream:true})
 }
 return JSON.parse(s+dec.decode())
}
function validate(m){
 return m&&typeof m.sdp==='string'&&m.sdp.length<=40000&&m.sdp.startsWith('v=0')&&
  /^m=audio /m.test(m.sdp)&&/^m=application /m.test(m.sdp)&&!/^m=(?!audio |application )/m.test(m.sdp)
  &&voices.includes(m.voice)&&['medium','low','high'].includes(m.timing)
  &&Number.isInteger(m.level)&&m.level>=0&&m.level<=100&&typeof m.dynamic==='boolean'&&['auto','m','f'].includes(m.address)
}
export async function voice(request,env,upstream=fetch){
 const visitor=request.headers.get('oai-authenticated-user-id')
 const url=new URL(request.url)
 if(!visitor||url.search)return json(403,{error:'private'})
 const secret=env.OPENAI_API_KEY?.trim()
 if(request.method==='GET')return json(200,{ready:!!secret,voices,model:'gpt-live-1.1'})
 if(request.method!=='POST')return json(405,{error:'method'})
 if(request.headers.get('origin')!==url.origin||!['same-origin',null].includes(request.headers.get('sec-fetch-site'))||
    request.headers.get('x-genie-start')!=='explicit-call'||request.headers.get('content-type')?.split(';')[0]!=='application/json')return json(403,{error:'origin'})
 if(!secret)return json(503,{error:'setup'})
 let m
 try{m=await bounded(request)}catch{return json(400,{error:'body'})}
 if(!validate(m))return json(400,{error:'offer'})
 const t=Date.now()
 if(recent.get(visitor)>t)return json(429,{error:'wait'})
 for(const [k,v] of recent)if(v<=t)recent.delete(k)
 recent.set(visitor,t+9000)
 const address={m:'Use masculine singular address for this listener, for instance לְךָ and שֶׁלְּךָ.',f:'Use feminine singular address for this listener, for instance לָךְ and שֶׁלָּךְ.',auto:'Use the listener’s preferred Hebrew form of address if established. Otherwise prefer natural neutral phrasing.'}
 const session={model:'gpt-live-1.1',store:false,speech_eagerness:m.timing,audio:{output:{voice:m.voice}},
  instructions:[
   'You are Genie, a warm, thoughtful AI voice partner. Speak conversational Israeli Hebrew, fluent and idiomatic, unless the caller requests another language.',
   'Start with a short Hebrew hello and wait for the caller. Keep answers short unless a story or explanation is requested. Do not read out formatting.',
   'Listen as you speak. Yield promptly to an interruption or correction. Keep going through brief encouraging acknowledgments. Background music and the playback of your own voice are not commands.',
   'Respect natural pauses. Do not finish a hesitant caller’s sentence. If speech is unclear, ask a short question.',
   address[m.address], 'Expressiveness '+m.level+' of 100. '+(m.dynamic?'Use this as a ceiling. Let emotion, pacing and energy follow context, rising and settling in stories.':'Keep a steady emotional register.')
  ].join(' ')}
 const ac=new AbortController(),timer=setTimeout(()=>ac.abort(),28000)
 const abort=()=>ac.abort()
 request.signal?.addEventListener('abort',abort,{once:true})
 try{
  if(request.signal?.aborted)return json(408,{error:'cancelled'})
  const r=await upstream('https://api.openai.com/v1/live/sessions',{
    method:'POST',redirect:'error',headers:{'Content-Type':'application/json','Authorization':'Bearer '+secret},
    body:JSON.stringify({session,transport:{type:'webrtc',sdp:m.sdp}}),signal:ac.signal})
  if(r.status!==201){
    const error=({400:'configuration',401:'credentials',402:'billing',403:'access',404:'model',429:'capacity'})[r.status]||'upstream'
    return json(r.status===429?429:502,{error})
  }
  const result=await r.json()
  const sdp=result.transport?.sdp
  if(typeof sdp!=='string'||!sdp.startsWith('v=0')||!/^m=audio /m.test(sdp))return json(502,{error:'answer'})
  return json(200,{sdp})
 }catch{return json(502,{error:ac.signal.aborted?'timeout':'network'})}
 finally{clearTimeout(timer);request.signal?.removeEventListener('abort',abort)}
}
