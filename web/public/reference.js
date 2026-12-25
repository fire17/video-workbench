// Optional paid reference run. Only the six pre-recorded synthetic clips
// enter the outbound MediaStream. No microphone or user text.
;(()=>{
const el=id=>document.getElementById(id)
const action=el('compare'),notice=el('referenceInfo'),result=el('referenceText'),run=el('run')
let job=null,ready=false
const label='הפעלת מבחן בתשלום ב־GPT-Live-1.1'
function sync(){
  action.disabled=!job&&(!ready||!el('agree').checked||!el('player').controls)
}
function end(j,text){
 if(j!==job)return
 job=null
 clearTimeout(j.timer);clearInterval(j.poll)
 j.call?.close()
 j.stream?.getTracks().forEach(t=>t.stop())
 j.ctx.close().catch(()=>{})
 action.textContent=label
 notice.textContent=text
 el('agree').checked=false;el('agree').disabled=false;run.disabled=false
 el('player').controls=true
 for(const b of el('markers').children)b.disabled=false
 sync()
}
el('agree').onchange=sync
window.addEventListener('pagehide',()=>{if(job)end(job,'ההשוואה נסגרה.')})
document.addEventListener('visibilitychange',()=>{if(document.hidden&&job)end(job,'ההשוואה נסגרה ביציאה מהעמוד.')})
action.onclick=async()=>{
 if(job){end(job,'נשלחה בקשה לסיים את השיחה.');return}
 if(!ready||!el('agree').checked||!el('player').controls||run.disabled)return
 const ctx=new AudioContext({sampleRate:24000,latencyHint:'interactive'})
 const j=job={ctx}
 el('agree').disabled=true;run.disabled=true
 el('player').pause();el('player').controls=false
 for(const b of el('markers').children)b.disabled=true
 action.textContent='סיום השוואה עכשיו';result.textContent=''
 notice.textContent='מכין את קובצי הבדיקה. המיקרופון סגור.'
 const current=()=>job===j
 const stop=t=>end(j,t)
 const fail=()=>stop('המבחן לא הושלם. יש לבדוק את הרשאות החיבור לשירות.')
 j.timer=setTimeout(fail,75000)
 try{
   await ctx.resume()
   const [trace,...clips]=await Promise.all([fetch('trial/trace.json').then(r=>r.json()),...Array.from({length:6},async(_,n)=>{
      const r=await fetch('trial/'+(n+1)+'.wav')
      if(!r.ok)throw Error()
      return ctx.decodeAudioData(await r.arrayBuffer())
   })])
   if(!current())return
   const offsets=trace.events.filter(e=>e.type==='input').map(e=>e.ms/1000)
   if(offsets.length!==6||offsets.some(x=>!Number.isFinite(x)||x<0||x>25)||clips.some(b=>b.duration>6))throw Error()
   const bus=ctx.createMediaStreamDestination()
   j.stream=bus.stream
   let last='',origin=0
   const ui={
    ready(){
     if(!current())return
     clearTimeout(j.timer)
     origin=ctx.currentTime
     for(const [i,clip] of clips.entries()){
       const s=ctx.createBufferSource();s.buffer=clip
       // No input from the room or the provider connects to this bus.
       s.connect(bus);s.connect(ctx.destination)
       s.start(origin+offsets[i])
     }
     j.timer=setTimeout(()=>stop('קלט הבדיקה הסתיים. נשלחה בקשה לסיום השיחה.'),32000)
     notice.textContent='מבחן בתשלום פועל · שש פניות מוקלטות בתזמון קבוע'
    },
    note(t){if(current())notice.textContent=t},
    fail(t){if(current())stop(t)},
    autoplay(){stop('הדפדפן חסם את הפעלת השמע. נשלחה בקשת סיום.')},
    cloudText(role,e){
      if(!current())return
      if(role!==last){
        const t=Math.max(0,ctx.currentTime-origin).toFixed(1)
        result.textContent+=(last?'\n':'')+t+' · '+(role==='me'?'קלט':'GPT-Live')+'   '
        last=role
      }
      result.textContent+=e.delta
    }
   }
   j.call=new GenieCall.Cloud(ui,{voice:'marin',level:62,timing:'medium',address:'auto',dynamic:true})
   await j.call.connect(j.stream)
 }catch{if(current())fail()}
}
fetch('/api/voice',{cache:'no-store',credentials:'same-origin',redirect:'error'})
 .then(r=>r.ok?r.json():null).then(x=>{
   if(x?.ready!==true)return
   ready=true
   notice.textContent='השירות מוגדר. תחילת שיחה תחויב בחשבון ה־API של האתר.'
   el('referenceControls').hidden=false;sync()
 }).catch(()=>{})
})()
