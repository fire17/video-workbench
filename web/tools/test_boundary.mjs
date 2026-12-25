// Deterministic tests of the turn coordinator using scripted ASR events.
// Real audio / recognition paths are covered separately in test_continuous.
import {strict as assert} from 'node:assert'
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
const load=path=>import(pathToFileURL(resolve(path)))
await load('public/duplex.js')
await load(process.argv[2]||'public/conversation.js')
const {Local,Ear,TurnBoundary}=GenieCall
async function drive(mode){
 const asked=[],turns=[],failures=[]
 const ui={activity(){},note(){},interim(){},ready(){},fail:m=>failures.push(m),turn:(role,s)=>turns.push([role,s])}
 const asr={feed:async msg=>msg,reset:()=>Promise.resolve()}
 const call=new Local(ui,{timing:mode,deviceVoice:'silent',listenOnly:false,level:50},null,asr)
 call.ask=s=>asked.push(s)
 const boundary=call.boundary=new TurnBoundary(mode)
 const ear=call.ear=new Ear(()=>{},boundary.delay)
 boundary.attach(ear,age=>call.expire(age))
 const input=(s,last=true)=>{ear.afterFrame(true);if(last)boundary.end();call.consume(s,last)}
 const wait=n=>{for(let i=0;i<n;i+=20)ear.afterFrame(false)}
 // Queue the whole event stream before allowing feed() to resolve, like a slow phone worker.
 input('מה הבירה של');wait(400);input('יפן')
 await call.tasks
 assert.deepEqual(asked,['מה הבירה של יפן'])
 input('מה הבירה של');wait(2100);input('ספרד');wait(920)
 await call.tasks
 assert.deepEqual(asked.slice(-2),['מה הבירה של','ספרד'])
 input('כמה זה שבע ועוד');input('עצור')
 await call.tasks
 assert.deepEqual(turns.at(-1),['me','עצור'])
 input('לוח הכפל');wait(920);await call.tasks;assert.equal(asked.at(-1),'לוח הכפל')
 input('איזה עיר נמצאת בין');await call.tasks
 call.setMute(true);call.setMute(false)
 input('איפה אני נמצא?');await call.tasks;assert.equal(asked.at(-1),'איפה אני נמצא?')
 input('דבר אחד');wait(920);input('דבר שני');wait(920);await call.tasks;assert.deepEqual(asked.slice(-2),['דבר אחד','דבר שני'])
 input('מי');input('יודע?');await call.tasks;assert.equal(asked.at(-1),'מי יודע?')
 input('שאלה נוספת על');call.close();wait(2400);await call.tasks;assert.equal(asked.at(-1),'מי יודע?')
 assert.deepEqual(failures,[])
}
for(const mode of ['medium','low','high'])await drive(mode)
console.log('PASS delayed callbacks, silence deadline, cancellation, ordinary turns, mute and shutdown on all three modes')

// A long stretch of prior silence must not consume the next turn's voiced
// grace interval if the weak-speech admission branch fired before majority VAD.
for(const mode of ['medium','high','low']){
 let completed=0
 const b=new TurnBoundary(mode)
 const ear=new Ear((_,final)=>{if(final)completed++},b.delay)
 ear.filter={noise:1e-6,process:pcm=>({speech:false,probability:pcm[0]?0.18:0,clean:pcm})}
 const silence=new Float32Array(480),vowel=new Float32Array(480).fill(.08)
 for(let i=0;i<110;i++)ear.frame(silence)
 for(let i=0;i<42;i++)ear.frame(vowel)
 assert.equal(completed,0,'start of new voice must not inherit recent silence')
 for(let i=0;i<70;i++)ear.frame(silence)
 assert.equal(completed,1,'quiet must still end the turn')
}
console.log('PASS 2.2 s leading silence → 840 ms weak-speech onset → single endpoint')
