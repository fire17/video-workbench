// Open-vocabulary Hebrew synthesis in an isolated worker. See CREDITS.txt.
import * as ort from './ort.wasm.min.mjs'
import {map} from './phonemes.js'
const tr=(n,dims)=>new ort.Tensor('int64',BigInt64Array.from(n,x=>BigInt(x)),dims)
const candidates=(o,i,options=null)=>{
 const cols=o.dims[2],start=i*cols
 let best=-Infinity,k=0
 for(const j of options||Array.from({length:cols},(_,t)=>t)){
   const v=o.data[start+j]
   if(v>best){best=v;k=j}
 }
 return k
}
const nums='אפס אחת שתיים שלוש ארבע חמש שש שבע שמונה תשע עשר'.split(' ')
const letters='איי בי סי די אי אף ג׳י אייץ׳ איי ג׳יי קיי אל אם אן או פי קיו אר אס טי יו וי דאבליו אקס וואי זד'.split(' ')
const abbrev={ai:'איי איי',openai:'אופן איי איי',genie:'ג׳יני',live:'לייב',yes:'יס',no:'נו',hello:'הלו',google:'גוגל',chatgpt:'צ׳אט ג׳י פי טי',iphone:'אייפון',android:'אנדרואיד',windows:'ווינדוס',linux:'לינוקס',hebrew:'היברו'}
function prepare(input){
 return input.normalize('NFD').replace(/[׳`´’]/g,"'").replace(/[״“”]/g,'"').replace(/[־—–-]/g,' ').replace(/…/g,'.')
 .replace(/[0-9]+/g,s=>' '+(nums[s]??[...s].map(k=>nums[k]).join(' '))+' ').replace(/%/g,' אחוזים ')
 .replace(/[A-Za-z]+/g,s=>' '+(abbrev[s.toLowerCase()]??[...s.toLowerCase()].map(k=>letters[k.charCodeAt(0)-97]).join(' '))+' ')
 .replace(/[^\u0591-\u05C7א-ת'".,:;?! ]+/gu,' ').replace(/\s+/g,' ').replace(/([.!?]){2,}/g,'$1').trim()
}
// Israeli pronunciations for isolated place names. Do not change ordinary
// sentences in which an identical spelling can be a verb or a personal name.
const citySounds=new Map(Object.entries({
 'בייג׳ינג':'bejdʒˈinɡ','סיאול':'seʔˈul','טאיפיי':'tajpˈej','דלהי':'dˈelhi','קטמנדו':'katmandˈu',
 'דאקה':'dˈaka','איסלמבאד':'ʔislamabˈad','האנוי':'hanˈoj','בנגקוק':'banɡkˈok','מנילה':'manˈila',
 'קנברה':'kˈanbeʁa','ולינגטון':'wˈelinɡton','ברזיליה':'bʁazˈilja','בואנוס':'bwˈenos','איירס':'ʔˈajʁes',
 'בוגוטה':'boɡotˈa','מונטווידאו':'montevidˈeo','קראקס':'kaʁˈakas','קיטו':'kˈito','דומינגו':'domˈinɡo',
 'דבלין':'dˈablin','רומא':'ʁˈoma','ליסבון':'lisbˈon','בריסל':'bʁˈisel','וינה':'vˈina','ברן':'bˈeʁn',
 'קופנהגן':'kopenhˈaɡen','הלסינקי':'helsˈinki','אתונה':'ʔatˈuna','ניקוסיה':'nikˈosja','ורשה':'vˈaʁʃa',
 'פראג':'pʁˈaɡ','ברטיסלבה':'bʁatʔislˈava','בודפשט':'budapˈeʃt','בוקרשט':'bukaʁˈeʃt','זאגרב':'zˈaɡʁeb',
 'טירנה':'tiʁˈana','סקופיה':'skˈopje','קייב':'kˈijev','מינסק':'mˈinsk','מוסקבה':'moskvˈa',
 'טביליסי':'tbilˈisi','ירוואן':'jeʁevˈan','טשקנט':'taʃkˈent','אסטנה':'ʔastanˈa','ביירות':'bejʁˈut',
 'טהראן':'teheʁˈan','ריאד':'ʁijˈad','דוחה':'dˈoχa','כווית':'kuwˈejt','אבוג׳ה':'ʔabˈudʒa',
 'קמפלה':'kampˈala','קיגאלי':'kiɡˈali','הרארה':'haʁˈaʁe','לוסקה':'lusˈaka'
}))
export async function phonetics(session,text){
 const plain=prepare(text)
 const fixes=new Map()
 const short=text.replace(/[.!?]+$/,'').trim()
 const place=short.includes(' — ')?short.split(' — ').at(-1):short.startsWith('בירת ')&&short.includes(' היא ')?short.split(' היא ').at(-1):short
 const names=citySounds.has(place)||['ניו דלהי','בואנוס איירס','סנטו דומינגו','כווית סיטי'].includes(place)?new Set(place.split(' ')):null
 let clean=''
 for(const part of plain.split(/([א-ת\u0591-\u05C7]+(?:'[א-ת]+)?)/)){
   const fixed=part.replaceAll(String.fromCharCode(39),'׳')
   const override=map.forms[part]||(names?.has(fixed)&&citySounds.get(fixed))
   const word=part.replace(/[\u0591-\u05C7]/g,'')
   if(override)fixes.set(clean.length,{length:word.length,ipa:override})
   clean+=word
 }
 if(!/[א-ת]/.test(clean))return ''
 if(clean.length>380)throw Error('טקסט ארוך מדי להקראה אחת')
 if(!/[.,?!;:]$/.test(clean))clean+='.'
 const ids=[1,...Array.from(clean,c=>map.vocab[c]??3),2]
 const {consonant_logits:cs,vowel_logits:vs,stress_logits:ss}=await session.run({
   input_ids:tr(ids,[1,ids.length]),attention_mask:tr(ids.map(()=>1),[1,ids.length])})
 const focus=new Set()
 for(const word of clean.matchAll(/\S+/g)){
   let best=-Infinity,index=word.index
   for(let i=word.index;i<word.index+word[0].length;i++){
     const weight=ss.data[(i+1)*2+1]
     if(weight>best){best=weight;index=i}
   }
   focus.add(index)
 }
 let ipa=''
 for(let i=0;i<clean.length;i++){
   if(fixes.has(i)){const f=fixes.get(i);ipa+=f.ipa;i+=f.length-1;continue}
   const k=i+1,ch=clean[i]
   if(!/[א-ת]/.test(ch)){if(!/['"]/.test(ch))ipa+=ch;continue}
   const sharp=clean[k]==="'"&&map.geresh_map[ch]
   const consonant=sharp||map.consonant_vocab[candidates(cs,k,map.letter_consonant_constraints[ch])]
   const vowel=map.vowel_vocab[candidates(vs,k)]
   const accent=focus.has(i)?'ˈ':''
   ipa+=ch==='ח'&&vowel==='a'&&!/[א-ת]/.test(clean[k]||'')?accent+'aχ':consonant+accent+vowel
 }
 return ipa.replaceAll('∅','').replace(/\s+([.,;?!])/g,'$1')
}
export async function initVoice(assets,progress=()=>{}){
 ort.env.wasm.numThreads=1
 ort.env.wasm.proxy=false
 ort.env.logLevel='error'
 ort.env.wasm.wasmBinary=await assets('wasm')
 const config={executionProviders:['wasm'],graphOptimizationLevel:'all',enableMemPattern:false}
 const lang=await ort.InferenceSession.create(await assets('lang'),config)
 const weights=await assets('voice')
 progress('הכנת הקול העברי במכשיר…')
 const speech=await ort.InferenceSession.create(weights,config)
 return {phonemes:t=>phonetics(lang,t),async synth(text){
   const ipa=await phonetics(lang,text)
   if(!ipa)return {pcm:new Float32Array(),rate:22050}
   const ids=[1,0]
   for(const c of ipa){if(map.ph[c])ids.push(...map.ph[c],0)}
   if(ids.length>900)throw Error('יש לחלק את המשפט לקטעים קצרים יותר')
   ids.push(2)
   const {output}=await speech.run({input:tr(ids,[1,ids.length]),input_lengths:tr([ids.length],[1]),
    scales:new ort.Tensor('float32',new Float32Array([.5,1,.58]),[3]),sid:tr([0],[1])})
   const pcm=output.data.slice()
   output.dispose()
   let peak=0
   for(const x of pcm)peak=Math.max(peak,Math.abs(x))
   if(!Number.isFinite(peak)||peak<.001)throw Error('לא נוצר דיבור')
   const scale=.89/peak
   for(let i=0;i<pcm.length;i++)pcm[i]*=scale
   return {pcm,rate:22050}
 },async release(){await speech.release();await lang.release()}}
}
