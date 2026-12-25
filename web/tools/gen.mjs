import {readFileSync as read,writeFileSync as write,existsSync as exists,mkdirSync} from 'node:fs'
import {resolve,join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {execFileSync} from 'node:child_process'
import {strict as assert} from 'node:assert'
// Run from Site root. Keep the generated audio outside the checkout.
// node tools/gen.mjs /path/to/noa-models /path/to/fixture-dir
const [tts,out]=process.argv.slice(2)
assert(tts&&out)
const {initVoice}=await import(pathToFileURL(resolve('public/tts/voice.js')))
const n=await initVoice(k=>read(k==='wasm'?'public/tts/ort-wasm-simd-threaded.wasm':join(tts,k==='lang'?'renikud.onnx':'piper.onnx')))
const corpus=process.argv[4]?JSON.parse(read(process.argv[4])):[
 ['jp0','direct','מה עיר הבירה של יפן?','יפן','טוקיו'],
 ['jp1','direct','מה העיר בירה של יפן?','יפן','טוקיו'],
 ['jp2','direct','מהי בירת יפן?','יפן','טוקיו'],
 ['jp3','direct','תגיד, אתה יודע מה עיר הבירה של יפן?','יפן','טוקיו'],
 ['jp4','distract','אני טס לסין בשבוע הבא.','סין',null],
 ['jp5','distract','ועכשיו שאלה אחרת, מה הבירה של יפן?','יפן','טוקיו'],
 ['jp6','redirect','מה הבירה של סין?','סין','בייג׳ינג'],
 ['jp7','redirect','לא, סליחה, התכוונתי ליפן.','ליפן','טוקיו'],
 ['jp8','redirect','ושל צרפת?','צרפת','פריז'],
 ['jp9','misleading','אמרו לי שעיר הבירה של יפן היא קיוטו. זה נכון?','קיוטו','טוקיו'],
 ['jp10','pause','מה הבירה של |500| יפן?','יפן','טוקיו'],
 ['jp11','pause','מה הבירה של |920| יפן?','יפן','טוקיו'],
 ['jp12','pause','מה הבירה של |260| יפן?','יפן','טוקיו'],
 ['jp13','distract','רגע, אמרת קפה. אני שאלתי מהי בירת יפן.','יפן','טוקיו'],
 ['jp14','misleading','הבירה של יפן היא אוסקה או טוקיו?','אוסקה','טוקיו'],
 ['jp15','mixed','מה הבירה של |en:Japan| בבקשה?','יפן','טוקיו'],
 ['jp16','mixed','רק תענה לי, |en:what is the capital of Japan|','יפן','טוקיו'],
 ['jp17','mixed','|en:Hey| מהי בירת יפן?','יפן','טוקיו'],
 ['fact0','other','מה עיר הבירה של ספרד?','ספרד','מדריד'],
 ['fact1','other','ומה הבירה של איטליה?','איטליה','רומא'],
 ['fact2','other','באיזו מדינה נמצאת לונדון?','לונדון','אנגליה|באנגליה|בריטניה|בבריטניה|הממלכה המאוחדת'],
 ['fact3','other','איזה כוכב לכת הכי קרוב לשמש?','לשמש','חמה'],
 ['fact4','other','מה מקבלים כשמערבבים כחול וצהוב?','וצהוב','ירוק'],
 ['fact5','other','כמה ימים יש בשבוע?','בשבוע','שבעה|שבע|7'],
 ['fact6','other','איזו שפה מדברים בברזיל?','בברזיל','פורטוגזית'],
 ['fact7','other','למי יש יותר רגליים, לכלב או לעכביש?','לעכביש','עכביש'],
 ['fact8','other','מה הבירה של אוסטרליה?','אוסטרליה','קנברה'],
 ['fact9','other','כמה זה שמונה ועוד תשע?','תשע','שבע עשרה'],
 ['fact10','other','איזה מספר יותר גדול, שבע או אחת עשרה?','עשרה','אחת עשרה'],
 ['fact11','other','אם היום יום שישי, איזה יום יהיה מחר?','שישי','שבת'],
 ['mem0','memory','קוראים לי ליאור.','ליאור',null],
 ['mem1','memory','הצבע האהוב עליי הוא סגול.','סגול',null],
 ['mem2','memory','איך קוראים לי?','קוראים','ליאור'],
 ['mem3','memory','מה הצבע האהוב עליי?','האהוב','סגול'],
 ['mem4','memory','טעיתי, קוראים לי יערה.','יערה',null],
 ['mem5','memory','אז איך קוראים לי עכשיו?','קוראים','יערה'],
 ['mem6','memory','אני גרה בחיפה, אבל עובדת בנתניה.','בנתניה',null],
 ['mem7','memory','איפה אני גרה?','גרה','חיפה'],
 ['mem8','memory','ואיפה אני עובדת?','עובדת','נתניה'],
 ['mix0','mixed','אתה יכול לענות לי ב |en:English| על השאלה הבאה?','אנגלית',null],
 ['mix1','mixed','תסביר מה זה |en:machine learning| במשפט אחד.','משפט',null],
 ['mix2','mixed','איך אומרים |en:good morning| בעברית?','בעברית','בוקר טוב'],
 ['mix3','mixed','איך מתקינים את זה על |en:iPhone|','אייפון',null],
 ['mix4','mixed','מה התרגום של |en:apple| לעברית?','לעברית','תפוח'],
 ['mix5','mixed','מי פיתח את |en:Windows|','ווינדוס','מיקרוסופט'],
 ['mix6','mixed','כמה זה |en:five plus three|','פלוס','שמונה'],
 ['mix7','mixed','מה זה |en:full duplex| בעברית?','בעברית',null],
 ['mix8','mixed','רגע, |en:stop| אני רוצה לשאול משהו אחר.','אחר',null],
]
const audio=cmd=>execFileSync('ffmpeg',['-nostdin','-v','error',...cmd,'-ac','1','-ar','24000','-f','f32le','pipe:1'],{maxBuffer:4e6})
function joined(chunks){
 const pcm=new Float32Array(chunks.reduce((s,x)=>s+x.length,0))
 let at=0
 for(const c of chunks){pcm.set(c,at);at+=c.length}
 return pcm
}
mkdirSync(out,{recursive:true})
assert(!exists(join(out,'corpus.json')),'Use an empty fixture directory')
write(join(out,'corpus.json'),JSON.stringify(corpus,null,1))
for(const [id, ,phrase] of corpus){
 assert(/^[a-z0-9_-]+$/i.test(id),'invalid fixture id')
 const file=join(out,id+'.f32')
 if(exists(file))throw Error('Use a new empty output directory for each fixture set')
 const chunks=[]
 for(const s of phrase.split('|').map(s=>s.trim()).filter(Boolean)){
   if(/^\d+$/.test(s))chunks.push(new Float32Array(Number(s)*24))
   else if(s.startsWith('en:')){
     const b=audio(['-f','lavfi','-i','flite=text='+s.slice(3)+':voice=slt','-af','silenceremove=start_periods=1:start_threshold=-42dB,areverse,silenceremove=start_periods=1:start_threshold=-42dB,areverse'])
     chunks.push(new Float32Array(b.buffer,b.byteOffset,b.length/4))
   }else{
     const {pcm,rate}=await n.synth(s)
     const b=execFileSync('ffmpeg',['-v','error','-f','f32le','-ar',String(rate),'-ac','1','-i','pipe:0','-ar','24000','-f','f32le','pipe:1'],{input:Buffer.from(pcm.buffer)})
     chunks.push(new Float32Array(b.buffer,b.byteOffset,b.length/4))
   }
 }
 const x=joined(chunks)
 write(file,Buffer.from(x.buffer))
 console.log(id,Math.round(x.length/24))
}
await n.release()
