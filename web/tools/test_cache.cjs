// Run from dist. Service worker uses the real fetch event handler with local cache
// and network doubles. This checks byte-for-byte responses, not mobile eviction.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict')
const scope='https://example.invalid/studio/',routes={},data=new Map()
let offline=false
class Store{
 items=new Map()
 async put(u,r){this.items.set(u,r)}
 async match(u){return this.items.get(u)?.clone()}
 async keys(){return [...this.items.keys()].map(url=>({url}))}
}
const caches={async open(n){if(!data.has(n))data.set(n,new Store);return data.get(n)},async keys(){return [...data.keys()]},async delete(k){return data.delete(k)}}
const body=u=>fs.readFileSync(u.slice(scope.length)||'../studio.html')
async function fetch(req){
 if(offline)throw Error('disconnect')
 const url=typeof req==='string'?req:req.url
 const x=new Response(body(url),{headers:{'Content-Type':url===scope?'text/html':'application/octet-stream'}})
 Object.defineProperty(x,'url',{value:url})
 return x
}
const self={registration:{scope},addEventListener(k,f){routes[k]=f}}
vm.runInNewContext(fs.readFileSync('sw.js','utf8'),{self,URL,caches,TextDecoder,Response,Headers,fetch,setTimeout})
const get=(url,headers)=>{let r;routes.fetch({request:new Request(url,{headers}),respondWith(p){r=p}});return r}
async function exercise(){
 let task,done
 routes.message({data:'pack',ports:[{postMessage(r){if(r.done)done=r}}],waitUntil(p){task=p}})
 await task
 assert.match(done.text,/379/)
 const cache=[...data.values()][0]
 const entries=await cache.keys()
 assert.equal(entries.length,422)
 offline=true
 for(const {url} of entries){
   const r=await get(url);assert.equal(r.status,200)
   const v=Buffer.from(await r.arrayBuffer());assert.ok(v.equals(body(url)),url)
 }
 assert((await (await get(scope+'index.html')).text()).includes('Genie Live 3.2'))
 const url=scope+'bank/noa-2-1.mp3'
 for(const ver of ['current','previous']){
  if(ver==='previous'){data.clear();data.set('genie-web-r3',cache)}
  const p=await get(url,{Range:'bytes=502-710'})
  assert.equal(p.status,206);assert.deepEqual(Buffer.from(await p.arrayBuffer()),body(url).subarray(502,711))
  assert.equal((await get(url,{Range:'bytes=8000000-'})).status,416)
 }
 for(const x of ['v1/upload','bank/noa-1-1.mp3?token=example','ws'])assert.equal(get(scope+x),undefined)
 console.log('Service worker simulation, network off: 422 resources identical, shell alias, current and earlier audio ranges, 416 and route exclusions passed.')
}
exercise().catch(e=>{console.error(e);process.exitCode=1})
