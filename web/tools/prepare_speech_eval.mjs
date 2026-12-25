// Run at the Site root. Use a directory outside version control.
// Already downloaded assets are verified before reuse. No user audio leaves
// the device. Downloads use only the URLs pinned in the shipped app.
import {readFileSync as read,mkdirSync,existsSync,writeFileSync} from 'node:fs'
import {resolve,join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {createHash} from 'node:crypto'
import {strict as assert} from 'node:assert'
import {execFileSync} from 'node:child_process'
const root=process.argv[2]
assert(root,'usage: node tools/prepare_speech_eval.mjs OUTPUT_DIR')
const load=x=>import(pathToFileURL(resolve(x)))
const {files:asr,origin}=await load('public/asr/core.js')
const {files:tts}=await load('public/tts/loader.js')
for(const d of ['he','noa'])mkdirSync(join(root,d),{recursive:true})
const modelFiles=[
 ...asr.slice(1).map(([f,n,sha])=>['he/'+f,n,sha,origin+f]),
 ...tts.slice(1).map(([f,n,sha,url])=>['noa/'+(f==='voice'?'piper.onnx':'renikud.onnx'),n,sha,url])
]
for(const [file,n,expected,url] of modelFiles){
 const target=join(root,file),cached=existsSync(target)
 const bytes=cached?read(target):execFileSync('curl',['--fail','--silent','--show-error','--location','--proto','=https','--connect-timeout','20','--max-time','300',url],{maxBuffer:n+2048})
 assert.equal(bytes.length,n,file+' byte count')
 assert.equal(createHash('sha256').update(bytes).digest('hex'),expected,file+' integrity')
 if(!cached)writeFileSync(target,bytes,{flag:'wx'})
 console.log(file,'verified')
}
