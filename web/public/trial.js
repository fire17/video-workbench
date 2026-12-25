'use strict'
;(()=>{
const id=k=>document.getElementById(k)
const status=s=>{id('status').textContent=s}
const log=s=>{id('trace').textContent+=s+'\n'}
const player=id('player'),run=id('run')
const ms=t=>Math.round(t).toLocaleString('he-IL')+' מ״ש'
const label=t=>Math.floor(t/60000)+':'+String(Math.floor(t/1000)%60).padStart(2,'0')
const buttonLabel=run.textContent
let active=null
async function evidence(){
 const r=await fetch('trial/trace.json')
 if(!r.ok)throw Error()
 const {events,rows}=await r.json(),steps=events.filter(e=>e.type==='input'),markers=[]
 id('asrTrace').textContent=rows.map(r=>(r.role==='me'?'זוהה · ':'Genie · ')+r.text).join('\n')
 for(const [j,row] of steps.entries()){
   const list=events.filter(e=>e.ms>=row.ms&&e.ms<(steps[j+1]?.ms??Infinity))
   const find=t=>list.find(e=>e.type===t)
   const btn=document.createElement('button')
   const t=document.createElement('time'),subject=document.createElement('span'),value=document.createElement('i')
   const end=find('inputEnd'),start=find('audible'),cut=find('cut')||find('cancelBetween'),duck=list.find(e=>e.type==='gain'&&e.value<1)
   t.textContent=label(row.ms);subject.textContent=row.value
   value.textContent=cut?'עצירה '+ms(cut.ms-row.ms):start&&end?ms(start.ms-end.ms-20+end.value):'ללא מענה'
   if(cut)id('metrics').textContent=(duck?'בקשת הנמכה אחרי '+ms(duck.ms-row.ms)+'. ':'')+(cut.type==='cut'?'עצירת הניגון אחרי ':'ביטול המשך התשובה בין משפטים אחרי ')+ms(cut.ms-row.ms)+' מתחילת הקטיעה. שאר הזמנים נמדדו מסוף השאלה ועד לתחילת התשובה.'
   btn.append(t,subject,value);id('markers').append(btn);markers.push(btn)
   btn.onclick=()=>{if(active)finish('הניסוי נעצר כדי להשמיע את ההקלטה.');player.currentTime=Math.max(0,row.ms/1000-(j===4?1:.25));player.play().catch(()=>status('יש ללחוץ על הפעלה בנגן.'))}
 }
 player.ontimeupdate=()=>{const now=player.currentTime*1000;markers.forEach((b,i)=>b.classList.toggle('current',now>=steps[i].ms&&now<(steps[i+1]?.ms??Infinity)))}
}
evidence().catch(()=>{id('metrics').textContent='לא ניתן לטעון את נתוני התזמון כרגע.'})
function finish(text){
 const r=active
 if(!r)return
 active=null
 r.controller?.close()
 r.ctx?.close().catch(()=>{})
 if(r.loading){GenieASR.dispose();GenieSpeak.dispose()}
 player.controls=true
 id('agree')?.onchange?.()
 run.textContent=buttonLabel
 status(text)
}
window.addEventListener('pagehide',()=>finish('הניסוי נסגר.'))
run.onclick=async()=>{
 if(active)return finish('הניסוי בוטל.')
 const r=active={loading:true}
 const current=()=>r===active
 id('trace').textContent=''
 player.pause();player.controls=false;id('agree')?.onchange?.()
 run.textContent='ביטול הבדיקה'
 const progress=x=>{if(current())status(String(x))}
 try{
  const ctx=r.ctx=new AudioContext({sampleRate:24000,latencyHint:'interactive'})
  await ctx.resume()
  if(!current())return
  if(ctx.sampleRate!==24000)throw Error('הדפדפן לא תומך בקצב השמע הדרוש.')
  const clips=await Promise.all([1,2,3,4,5,6].map(async n=>{
    const req=await fetch('trial/'+n+'.wav')
    if(!req.ok)throw Error('לא ניתן לטעון את השאלות.')
    return ctx.decodeAudioData(await req.arrayBuffer())
  }))
  if(!current())return
  await GenieASR.load(progress)
  if(!current())return
  await GenieSpeak.load(progress)
  if(!current())return
  await GenieASR.reset()
  if(!current())return
  r.loading=false
  let inputEnd=0,frame=0,turn=-1,queued=20,heard=false,fired=false,started=0
  const bus=ctx.createGain()
  const adapter={interrupt(){},async generate(){throw Error('Outside test scope')}}
  const ui={
    activity(){},ready(){},interim(){},
    note(s){if(current()&&!s.includes('יצירת התשובה'))log(s)},
    fail(s){if(current())finish(s)},
    route(s){if(s==='model'){r.misses=(r.misses||0)+1;log('לא נמצאה תשובה בכלים המקומיים. מודל השפה לא מופעל בניסוי.')}},
    turn(role,s){if(role==='me')log('זוהה · '+s);return {}},append(_,s){log('Genie · '+s)}
  }
  const c=r.controller=new GenieCall.Local(ui,{address:'auto',deviceVoice:'neural',level:62,dynamic:true,timing:'medium'},adapter)
  await c.connect(null,ctx,bus)
  if(!current())return
  const delay=ctx.createDelay(1),g=ctx.createGain()
  delay.delayTime.value=.08;g.gain.value=.29
  c.speaker.connect(delay).connect(g).connect(bus)
  const receive=c.tap.port.onmessage,interrupt=c.interrupt.bind(c)
  c.interrupt=()=>{
    if(turn===4&&c.busy&&!r.cut){
      r.cut=true;log((c.playing?'עצירת הניגון':'ביטול המשך התשובה בין משפטים')+' · '+ms((frame-started)*20))
    }
    interrupt()
  }
  const observe=c.observe.bind(c)
  c.observe=(m,x)=>{
    const prev=c.floor
    observe(m,x)
    if(!prev&&c.floor&&turn===4)log('בקשת הנמכה · '+ms((frame-started)*20))
  }
  status('הבדיקה פועלת. המיקרופון סגור.')
  c.tap.port.onmessage=e=>{
    if(!current())return
    receive(e)
    if(!current())return
    frame++
    if(frame>=queued){
      if(turn===4&&fired){
        if(r.lastOutput)log('מתחילת הקטיעה עד לדגימת הקול האחרונה · '+ms((r.lastOutput-started)*20))
        else log('לא נמדד פלט מעל סף המדידה בזמן הקטיעה.')
      }
      if(++turn>=clips.length){
        const result=!fired?'הבדיקה הסתיימה בלי חפיפה שניתנת למדידה.':
          r.misses?'הבדיקה הסתיימה. חלק מהפניות לא זוהו או לא קיבלו מענה.':
          !r.cut?'הבדיקה הסתיימה. לא זוהה ביטול לפני סיום התשובה.':'הבדיקה הסתיימה. התוצאות מהמכשיר שלך מופיעות כאן.'
        finish(result);return
      }
      const src=ctx.createBufferSource()
      src.buffer=clips[turn];src.connect(bus);src.connect(ctx.destination)
      src.onended=()=>src.disconnect()
      if(turn===4)fired=!!c.playing
      queued=Infinity;heard=false;started=frame;inputEnd=frame+src.buffer.duration*50
      src.start()
      status('פנייה '+(turn+1)+' מתוך 6 · המיקרופון סגור')
    }
    if(turn<0)return
    const sound=e.data.subarray(480).some(x=>Math.abs(x)>.004)
    if(turn===4&&sound&&frame>started)r.lastOutput=frame
    if(turn!==4&&!heard&&frame>inputEnd&&sound){
      heard=true;log('עד להשמעה · '+ms((frame-inputEnd)*20))
      if(turn===3){queued=frame+20}
    }
    if(frame>inputEnd+65&&queued===Infinity&&!c.busy&&!c.ear.active&&!c.boundary.pending)queued=frame+21
    if(frame>inputEnd+1100)finish('זמן ההמתנה חרג מהמגבלה. אפשר לנסות שוב.')
  }
 }catch(e){
   if(current())finish(/[א-ת]/.test(e.message)?e.message:'הטעינה נכשלה. כדאי לבדוק חיבור, תמיכה בשמע וב־WASM וזיכרון פנוי.')
 }
}
})()
