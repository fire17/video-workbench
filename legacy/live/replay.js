/* These are real-time recordings of automated local tests with synthetic microphone input.
   Approximate display cues describe the recordings. They never create a live connection. */
const scenes=[
 {key:'Listen-and-Stop',title:'אישור ואז עצירה',parts:[
  [0,'הקלטת בדיקה','הסיפור מתחיל'],
  [1.2,'נועה · סיפור','אתמול בלילה היה שקט מוזר בבית.'],
  [2.43,'אריאל · תוך כדי הסיפור','כן, אני איתך.'],
  [4.24,'נועה · ממשיכה','ואז שמעתי שלוש דפיקות בדלת.'],
  [7.3,'נועה · ממשיכה','הצצתי בעינית.'],
  [8.27,'אדם · מבקש לעצור','רגע, חכי שנייה.'],
  [9.47,'ההקראה נעצרה','רגע, חכי שנייה.']]},
 {key:'Live-Interruption',title:'שאלה באמצע הסיפור',parts:[
  [0,'הקלטת בדיקה','הסיפור מתחיל'],
  [1.24,'נועה · סיפור','אתמול בלילה היה שקט מוזר בבית.'],
  [2.22,'מאיה · שאלה','את רוצה קפה?'],
  [3.95,'התשובה בהכנה','את רוצה קפה?'],
  [6.18,'נועה · עונה','תודה, אבל אני לא שותה.']]}
]
let clip=0
function fillDemo(i){
 clip=i
 const t=scenes[i],d=$('recordings')
 d.replaceChildren()
 scenes.forEach((m,j)=>{
    const b=el('button',d,'',m.title);press(b,j===i)
    b.onclick=()=>{resetPreview();fillDemo(j);replay()}
 })
 const list=$('cues');list.replaceChildren()
 t.parts.forEach(([time,name,words],j)=>{
    const b=el('button',list,'')
    el('small',b,null,name+' · 0:'+String(Math.floor(time)).padStart(2,'0'));el('span',b,null,words)
    b.onclick=()=>replay(time)
 })
 put('connect','השמעת השיחה')
 put('micnote','הקלטת בדיקה בדפדפן עם קלט סינתטי, בקצב המקורי. לשיחה חיה מפעילים את השרת שבערכה.')
 cue(0)
}
function cue(s){
 const t=scenes[clip],i=t.parts.reduce((v,r,j)=>s>=r[0]?j:v,0)
 line(t.parts[i][2]);status(t.parts[i][1])
 all('#cues button').forEach((b,j)=>press(b,i===j))
}
async function replay(time=null){
 if(!EMBED?.demos||!live)return
 if(playing&&time===null){
   sound.el.pause();playing=false;put('connect','המשך');return
 }
 const turn=++stamp
 try{
   await sound.open()
   if(turn!==stamp||!live)return
   const a=sound.el
   if(!a.getAttribute('src')){
      a.src='data:audio/mpeg;base64,'+EMBED.demos[scenes[clip].key]
      a.ontimeupdate=()=>{if(live)cue(a.currentTime)}
      a.onended=()=>{playing=false;put('connect','השמעה חוזרת');status('סוף ההקלטה')}
   }
   sound.shape(50,50)
   if(time!==null||a.ended)a.currentTime=time||0
   await a.play()
   if(turn===stamp){playing=true;put('connect','השהיה')}
 }catch(e){if(turn===stamp)notify('יש לפתוח את הקובץ בדפדפן התומך בשמע.')}
}
