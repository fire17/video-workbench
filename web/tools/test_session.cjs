// Real routing, memory, browser boot gate and interruption handling. No HTTP or API calls.
const vm=require('node:vm'),fs=require('node:fs'),assert=require('node:assert/strict')
const read=name=>fs.readFileSync('public/'+name,'utf8')
require('../public/knowledge.js')
require('../public/conversation.js')
const {Session}=GenieKnowledge
const check=(items,s=new Session())=>{for(const [x,re] of items)assert.match(s.reply(x)?.text||'',re,x)}
check([['מה העיר בירה של יפן',/טוקיו/],['ושל צרפת?',/פריז/],['לא התכוונתי לספרד',/מדריד/],['ומה עם פורטוגל',/ליסבון/]])
check([['מה היו בינה של יפן',/התכוונת/],['כן בדיוק',/טוקיו/]])
check([['מהי רביווה של יפן',/בירה/],['לא',/שוב/],['כן',/^$/]])
check([['מה הבירה הכי פופולרית בגרמניה',/^$/],['למה בירת יפן עברה מקיוטו לטוקיו',/^$/],['מי כתב ספר על עיר הבירה של איטליה',/^$/],['מהי בינה מלאכותית של יפן',/^$/]])
check([['רות גבוהה מגיל וגיל גבוה מאריאל מי הכי נמוך?',/אריאל/],['אור מהירה מתמר ותמר מהירה מאור מי הכי מהירה?',/סתירה/],['אור מהירה מתמר ונועה מהירה מתמר מי הכי מהירה?',/מספיק/]])
check([['קוראים לי עדי ואני גרה בעכו',/עדי/],['איך קוראים לי?',/עדי/],['איפה אני גרה?',/עכו/],['עברתי לגור בחיפה',/אזכור/],['מה העיר שלי היום?',/חיפה/],['תשכח את הכל',/מחקתי/],['מה השם שלי?',/עדיין/]])
check([['כמה זה 6 כפול 7',/ארבעים ושתיים/],['תוריד מזה שתיים',/ארבעים/],['כמה זה חצי מהתוצאה',/עשרים/],['כמה זה שתיים עשרה כפול שמונה',/תשעים ושש/],['כמה זה 5 חלקי אפס',/באפס/],['כמה דקות יש בשעתיים וחצי?',/מאה וחמישים/],['מה יותר קטן, חמישית או שליש?',/חמישית/]])
check([['מה עיר הבהירה של קנדה, של יפן ושל צרפת?',/אוטווה.*טוקיו.*פריז/],['שאלה על אוסטרליה, סידני עיר הביבה שלה',/קנברה/],['ומה עם ניו זילנד?',/ולינגטון/],['באיזה מטבע משלמים שם?',/דולר/]])
check([['מה הצבע של החולצה הבהירה של יפן',/^$/],['הבהירה של קנדה',/^$/],['מהי בינה מלאכותית של יפן',/^$/]])
for(const p of GenieKnowledge.places){
 const q='מה עיר הבירה של '+p.country
 const answer=new Session().reply(q)
 assert.equal(answer?.text,p.capital+'.',q)
}
const ui=read('call-ui.js'),script=ui.slice(ui.indexOf('function progressive('),ui.indexOf('function getModel()'))
const ctx={put(){},remember(){},storageState(){},setTimeout(){},GenieCall}
vm.runInNewContext(script,ctx)
const next=()=>new Promise(r=>setImmediate(r))
async function test(){
 let settle,seen=[],interrupted=0,alive=true
 const adapter={load(){return new Promise(r=>settle=r)},interrupt(){interrupted++},prepare:async()=>{},generate:async msgs=>seen.push(msgs)}
 const gate=ctx.progressive(adapter,'dicta',{address:'auto'},()=>alive)
 const abort=new AbortController()
 const gen=gate.generate('old',()=>{},abort.signal)
 gate.interrupt();abort.abort()
 await gen
 assert.equal(interrupted,0)
 const good=gate.generate('new',()=>{},new AbortController().signal)
 settle();await good
 assert.deepEqual(seen,['new']);assert.equal(ctx.model,adapter)
 gate.interrupt();assert.equal(interrupted,1)
 alive=false;await gate.generate('stale',()=>{},new AbortController().signal)
 assert.deepEqual(seen,['new'])
 const failing=ctx.progressive({load:async()=>{throw Error('offline')}},'phone',{},()=>true)
 await assert.rejects(failing.generate('ask',()=>{},new AbortController().signal))
 let tts=0,say=[],resolve
 globalThis.GenieSpeak={synth:async text=>{tts++;return {pcm:new Float32Array(512).fill(.1),rate:22050}}}
 const local=new GenieCall.Local({turn(){return{}},activity(){},append(_,s){say.push(s)},note(){}},
   {address:'auto',level:60,deviceVoice:'neural'},{interrupt(){},generate:async()=>assert.fail('unexpected generation')})
 const audio={state:'running',createBuffer:(_,n)=>({getChannelData:()=>new Float32Array(n),duration:.03}),
  createBufferSource:()=>({connect(){},playbackRate:{},disconnect(){},start(){resolve=()=>this.onended?.()},stop(){}})}
 local.ctx=audio
 local.preview('מה בירת ספרד');assert.equal(tts,1)
 local.ask('מה בירת קנדה')
 await next()
 assert.deepEqual(say,['אוטווה.'])
 resolve();await next()
 local.ask('מה הבירה של קנדה וצרפת')
 await next()
 const floor=local.floor={id:local.serial,count:12}
 floor.pass=new Promise(ok=>floor.resume=ok)
 resolve();await next()
 assert.equal(floor.between,true)
 local.interrupt();await next()
 assert.equal(say.some(s=>s.includes('פריז')),false)
 local.close()
 console.log('PASS '+GenieKnowledge.places.length+' atlas rows, ambiguous ASR, multi-turn correction, memory erase, logic, arithmetic, delayed load, rejection, stale audio, interruption between phrases')
}
test().catch(e=>{console.error(e);process.exitCode=1})
