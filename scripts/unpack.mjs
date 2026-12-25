// Bootstraps the bundled, hash-pinned assets from a public checkout.
// Handles this project's own ZIP layout only. Never uses archive paths for output.
import { inflateRawSync, gunzipSync } from 'node:zlib'
import { createHash } from 'node:crypto'
import { existsSync, lstatSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../',import.meta.url))
const file = join(root,'Genie-Live-Assets.zip')
const digest = data=>createHash('sha256').update(data).digest('hex')
const verify = (condition, msg)=>{if(!condition) throw Error(msg)}
const manifest = JSON.parse(readFileSync(join(root,'scripts/assets.json'),'utf8'))
const wanted = new Map(Object.entries(manifest))
const missing = new Set()
for (const [p,hash] of wanted) {
  verify(/^web\/public\/[\w./-]+$/.test(p) && !p.includes('..'), 'Invalid manifest path')
  let dest=root
  for (const segment of p.split('/')){
    dest=join(dest,segment)
    verify(!lstatSync(dest,{throwIfNoEntry:false})?.isSymbolicLink(),'Refusing symlink at '+p)
  }
  if (!existsSync(dest)) missing.add(p)
  else verify(digest(readFileSync(dest))===hash, 'Existing asset changed, refusing overwrite of '+p)
}
const count=missing.size
const compat='web/public/dicta/compat.wasm'
if(missing.has(compat)){
  const dest=join(root,compat)
  const plain=gunzipSync(readFileSync(dest+'.gz'),{maxOutputLength:32*1024*1024})
  verify(digest(plain)===wanted.get(compat),'Invalid compatibility runtime')
  writeFileSync(dest,plain,{flag:'wx'})
  missing.delete(compat)
}
if(missing.size){
  verify(existsSync(file),'Missing assets. Extract the complete release or clone the entire repository.')
  const zip=readFileSync(file)
  const expected=readFileSync(file+'.sha256','utf8').split(/\s+/)[0]
  verify(digest(zip)===expected,'Asset archive checksum mismatch')
  const u16=i=>zip.readUInt16LE(i),u32=i=>zip.readUInt32LE(i)
  let i=0
  while(u32(i)===0x04034b50){
    const method=u16(i+8),size=u32(i+18),length=u32(i+22),n=u16(i+26)
    const p=zip.toString('utf8',i+30,i+30+n)
    verify(wanted.has(p) && !(u16(i+6)&9) && (method===8||method===0) && length<=32*1024*1024, 'Unsupported asset entry')
    i+=30+n+u16(i+28)
    if(missing.has(p)){
      const data=zip.subarray(i,i+size)
      const plain=method===8?inflateRawSync(data,{maxOutputLength:length}):data
      verify(plain.length===length && digest(plain)===wanted.get(p),'Invalid bundled data for '+p)
      const path=join(root,p)
      mkdirSync(dirname(path),{recursive:true})
      writeFileSync(path,plain,{flag:'wx'})
      missing.delete(p)
    }
    i+=size
  }
  verify(missing.size===0,'Incomplete assets. Re-download a clean copy.')
}
console.log(wanted.size+' assets verified, '+count+' restored')
