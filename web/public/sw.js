const CACHE='genie-web-r9'
const root=self.registration.scope
const url=p=>new URL(p,root).href
self.addEventListener('install',e=>e.waitUntil(self.skipWaiting()))
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()))
const shell=['','trial.html','trial.js','reference.js','trial/trace.json','trial/stream.mp3','trial/1.wav','trial/2.wav','trial/3.wav','trial/4.wav','trial/5.wav','trial/6.wav','he/japan-qa.mp3','conversation.js','knowledge.js','call-ui.js','call-mic.js','tts/genie-speak.js','blue.js','asr/genie-asr.js','local-model.js','audio.wasm','matcher.js','endpoint.js','practice.js','mic-worklet.js','hints.js','lab.js','pcm.js','he.json','style.css','app.js','sound.js','bank.json','pwa.js','duplex.js','replay.js','manifest.webmanifest','mark.svg','icon192.png','icon512.png']
const allowed=p=>p.startsWith(root)&&(/^(bank|demo|he)\/[a-zA-Z0-9-]+\.mp3$/.test(p.slice(root.length))||shell.includes(p.slice(root.length))||p===url('index.html'))
async function getFile(c,path){
 const u=url(path)
 if(!allowed(u))throw Error('no asset')
 let problem=''
 for(let i=0;i<3;i++){
  try{
   const r=await fetch(u,{cache:'no-cache',credentials:'same-origin'})
   if(r.status!==200||!r.url.startsWith(root))throw Error('HTTP '+r.status)
   const t=r.headers.get('content-type')||'application/octet-stream'
   if(path&&t.includes('text/html'))throw Error('type')
   const body=await r.arrayBuffer()
   if(body.byteLength<32)throw Error('empty')
   if(!path&&!new TextDecoder().decode(body).includes('id="practiceFile"'))throw Error('shell')
   const h=new Headers({'Content-Type':t,'Content-Length':String(body.byteLength)})
   if(path.endsWith('.mp3'))h.set('Content-Type','audio/mpeg')
   await c.put(u,new Response(body,{status:200,headers:h}))
   return
  }catch(e){problem=e.message.slice(0,30);await new Promise(res=>setTimeout(res,140*(i+1)))}
 }
 throw Error((path||'home')+' · '+problem)
}
let packing=false
self.addEventListener('message',e=>{
 if(e.data!=='pack'||!e.ports[0])return
 e.waitUntil((async()=>{
  const send=(text,done=false)=>e.ports[0].postMessage({text,done})
  if(packing){send('יש כבר הורדה פעילה.',true);return}
  packing=true
  try{
   const c=await caches.open(CACHE)
   const files=[...shell,'demo/Listen-and-Stop.mp3','demo/Live-Interruption.mp3']
   const panel=await (await fetch(url('he.json'))).json()
   for(const r of panel)files.push('he/'+r.file)
   const bank=await (await fetch(url('bank.json'))).json()
   for(const v of Object.keys(bank.voices))for(let i=0;i<7;i++)for(let j=0;j<3;j++)files.push('bank/'+v+'-'+i+'-'+j+'.mp3')
   const saved=new Set((await c.keys()).map(k=>k.url))
   let count=0,total=files.length,at=0,err
   await Promise.all(Array.from({length:5},async()=>{
    while(at<total&&!err){
     const path=files[at++]
     try{if(!path.endsWith('.mp3')||!saved.has(url(path)))await getFile(c,path)}
     catch(e){err=e;break}
     if(++count%10===0||count===1)send('נשמרו '+count+' מתוך '+total)
    }
   }))
   if(err)throw err
   const have=new Set((await c.keys()).map(k=>k.url))
   if(files.some(p=>!have.has(url(p))))throw Error('verification')
   for(const k of await caches.keys())if(k.startsWith('genie-web-')&&k!==CACHE)await caches.delete(k)
   send('נשמרו כל 379 הביצועים ושתי הדגמות השיחה במכשיר הזה.',true)
  }catch(e){send('השמירה לא הושלמה. אפשר לנסות שוב להשלמת הקבצים. '+e.message.slice(0,72),true)}
  finally{packing=false}
 })())
})
async function respond(req){
 const u=req.url===url('index.html')?root:req.url
 const cache=await caches.open(CACHE)
 let hit=await cache.match(u)
 if(!hit)for(const k of (await caches.keys()).reverse())if(k!==CACHE&&k.startsWith('genie-web-')){
   hit=await (await caches.open(k)).match(u);if(hit)break
 }
 if(hit&&u.endsWith('.mp3')&&req.headers.has('range')){
  const m=/^bytes=(\d+)-(\d*)$/.exec(req.headers.get('range'))
  if(m){
   const bytes=await hit.arrayBuffer(),a=+m[1],b=Math.min(bytes.byteLength-1,m[2]?+m[2]:Infinity)
   if(a>b)return new Response(null,{status:416,headers:{'Content-Range':'bytes */'+bytes.byteLength}})
   return new Response(bytes.slice(a,b+1),{status:206,headers:{'Content-Range':'bytes '+a+'-'+b+'/'+bytes.byteLength,'Accept-Ranges':'bytes','Content-Length':String(b+1-a),'Content-Type':'audio/mpeg'}})
  }
 }
 if(hit&&req.url.endsWith('.mp3'))return hit
 try{return await fetch(req)}catch{
  if(hit)return hit
  throw Error('offline')
 }
}
self.addEventListener('fetch',e=>{if(e.request.method==='GET'&&allowed(e.request.url))e.respondWith(respond(e.request))})
