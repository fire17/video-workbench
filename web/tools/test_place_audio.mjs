// Give a directory containing the verified Noa and Renikud files, never credentials.
import {initVoice} from '../public/tts/voice.js'
import {map} from '../public/tts/phonemes.js'
import '../public/knowledge.js'
import fs from 'node:fs'
import path from 'node:path'
import assert from 'node:assert/strict'
const voice=await initVoice(k=>fs.readFileSync(k==='wasm'?'public/tts/ort-wasm-simd-threaded.wasm':path.join(process.argv[2],k==='lang'?'renikud.onnx':'piper.onnx')))
for(const row of GenieKnowledge.places){
 const symbols=await voice.phonemes(row.capital+'.')
 const missing=Array.from(symbols).filter(c=>!map.ph[c])
 assert(!missing.length,[row.capital,symbols,missing].join(' '))
}
for(const [word,ipa] of Object.entries({'פריז':'paʁˈiz','טוקיו':'tˈokjo','רומא':'ʁˈoma','ברזיליה':'bʁazˈilja','מדריד':'madʁˈid','קנברה':'kˈanbeʁa','פראג':'pʁˈaɡ','בייג׳ינג':'bejdʒˈinɡ','וינה':'vˈina','בירת קטאר היא דוחה':'dˈoχa'})){
 assert((await voice.phonemes(word+'.')).endsWith(ipa+'.'),word)
 const {pcm,rate}=await voice.synth(word+'.')
 assert(pcm.length>rate*.15&&pcm.every(x=>Number.isFinite(x)&&Math.abs(x)<1))
}
assert(!(await voice.phonemes('הוא דוחה את הפגישה.')).includes('dˈoχa'))
await voice.release()
console.log('PASS phoneme coverage on all 115 place names and ten voiced examples with expected phoneme endings. Not a listener evaluation.')
