// node tools/test-dicta-cache.mjs [public/dicta/cpu-model.mjs]
// Small deterministic fixture, real loader and digest, mocked OPFS / Cache / WASM.
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {strict as assert} from 'node:assert'
import {pathToFileURL} from 'node:url'
const file=pathToFileURL(process.argv[2]||'public/dicta/cpu-model.mjs')
const fixture='שלום'.repeat(50000)
const source=readFileSync(file,'utf8')
 .replace("import {Wllama} from './wllama.mjs'",'const Wllama=globalThis.Mock')
 .replace('./sha256.mjs',new URL('./sha256.mjs',file).href)
 .replaceAll('import.meta.url',JSON.stringify(file.href))
 .replace(/const bytes=\d+/, 'const bytes='+Buffer.byteLength(fixture))
 .replace(/const digest='\w+'/, "const digest='"+createHash('sha256').update(fixture).digest('hex')+"'")
let stored,cache,fail=false,n=0
const handle={
 async getFile(){return stored},
 async createWritable(){
  const parts=[]
  return {async write(value){if(fail)throw Error('quota');parts.push(value)},
   async close(){stored=new File(parts,'test')},async abort(){}}
 }
}
const dir={async getFileHandle(){return handle},async removeEntry(){stored=null}}
navigator.storage={async getDirectory(){return dir},async estimate(){return {quota:1e10,usage:0}}}
globalThis.Worker=class{}
globalThis.Mock=class{setCompat(){} async loadModel([blob]){assert.equal(await blob.text(),fixture)} async exit(){}}
globalThis.fetch=async()=>{n++;return new Response(fixture)}
globalThis.caches={async has(){return !!cache},async open(){return {
 async put(url,response){cache=await response.blob()},async match(){if(cache)return new Response(cache)},
 async delete(){cache=null}
}}}
await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'))
const m=globalThis.DictaModel
async function run(count){await m.load();assert.equal(n,count);assert.equal(await m.hasCached(),true);await m.dispose()}
assert.equal(await m.hasCached(),false)
await run(1);assert(stored);assert(!cache)
await run(1)
stored=new File(['z'.repeat(stored.size)],'corrupt')
await run(2)
assert(await m.clearStorage())
assert(!stored)
fail=true
await run(4);assert(cache)
await run(4)
assert(await m.clearStorage());assert(!cache)
delete navigator.storage
await run(5);await run(5)
assert(await m.clearStorage())
console.log('PASS OPFS reuse, corrupt-file recovery, write-failure fallback, cache-only reuse, clearStorage')
