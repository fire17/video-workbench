'use strict'
;(()=>{
 let recording=null,run=0,timer,loaded,source,mic,tap,duet=0,turnTimer,detach,watchdog
 const msg=s=>put('practiceStatus',s)
 const btn=$('practiceBtn'),together=$('duet'),choose=$('phrase')
 cfg.lines.forEach((t,i)=>choose.add(new Option(t,String(i))))
 choose.value='1'
 function closeTurn(){
   clearTimeout(timer)
   if(tap){tap.port.onmessage=null;tap.port.close();tap.disconnect();tap=null}
   source?.disconnect();source=null;recording?.clear();recording=null
   if(mic)mic.getAudioTracks()[0].enabled=false
 }
 function release(){
   ++run;clearTimeout(turnTimer);clearTimeout(watchdog);closeTurn()
   if(detach){detach();detach=null}
   mic?.getTracks().forEach(t=>{t.onended=null;t.stop()});mic=null
   if(duet)resetPreview()
   duet=0;put('duet','קריאה בתורות');press(together,false)
   put('practiceBtn','הקלטה מקומית');press(btn,false);btn.disabled=false
   together.disabled=false
 }
 function show(m,dur){
   if(m.index<0){msg('לא זוהה משפט מהרשימה. נסו להקריא משפט שלם בסביבה שקטה.');return}
   const hit=m.index===+choose.value
   msg((hit?'זוהה המשפט שבחרת':'זוהה משפט אחר')+' · '+cfg.lines[m.index]+' · זמן חישוב '+dur+' מ״ש · '+(genieMatch.backend==='wasm'?'WebAssembly':'JS'))
 }
 function result(x,rate){
   const begin=performance.now(),m=genieMatch(x,rate)
   show(m,Math.round(performance.now()-begin))
 }
 function logTurn(name,i){
  const p=el('p',$('duetLog'));el('b',p,'',name+' · ');el('span',p,'',cfg.lines[i])
 }
 function finish(){
  if(!recording)return
  const begin=performance.now()
  const m=genieMatch(recording.samples.subarray(0,recording.n),recording.rate)
  const dur=Math.round(performance.now()-begin)
  closeTurn()
  if(!duet){release();show(m,dur);return}
  if(m.index!==duet){
   const i=duet
   release();status('הקריאה נעצרה');line(cfg.lines[i])
   choose.value=String(i)
   msg('לא התקבלה התאמה לשורה הזו. אפשר להתאמן עליה בנפרד ולנסות שוב.')
   return
  }
  logTurn('אני',duet)
  if(duet===6){
   release();status('סיימנו יחד');line('ואיך הסיפור שלך נגמר?')
   msg('זוהו שלוש השורות שלך. המיקרופון סגור.');return
  }
  duet++;readPartner(run)
 }
 function beginTurn(job){
  if(job!==run)return
  const c=sound.ctx
  try{
   recording=new GenieSegment(c.sampleRate)
   mic.getAudioTracks()[0].enabled=true
   source=c.createMediaStreamSource(mic)
   tap=new AudioWorkletNode(c,'genie-capture',{numberOfInputs:1,numberOfOutputs:1,outputChannelCount:[1]})
   source.connect(tap);tap.connect(c.destination)
   const current=recording
   let interim=-1
   tap.port.onmessage=({data})=>{
     if(job!==run||recording!==current)return
     const tick=current.feed(data)
     const seconds=current.n/c.sampleRate
     if(tick)interim=tick.index
     if(tick?.done||seconds>=7){finish();return}
     msg((interim>=0?'התאמה זמנית · '+cfg.lines[interim]:'מקליט במכשיר')+' · '+seconds.toFixed(1)+' שניות')
   }
   timer=setTimeout(()=>{if(recording===current)finish()},7500)
   if(!duet){btn.disabled=false;put('practiceBtn','סיום וזיהוי');press(btn,true)}
   else{status('תורך · '+(duet/2)+' מתוך 3');line(cfg.lines[duet]);msg('אפשר להתחיל לקרוא…')}
  }catch{release();msg('ההקלטה אינה זמינה במכשיר הזה.')}
 }
 function readPartner(job){
   const i=duet,a=sound.el,role=cfg.voices[voice]
   status(role+' · '+i+' מתוך 6');line(cfg.lines[i]);msg('המיקרופון מושתק · תכף תורך')
   const pow=intensityForStory(i)
   a.src='bank/'+voice+'-'+i+'-'+Math.round(pow*.02)+'.mp3'
   sound.shape(pow,cfg.levels[Math.round(pow*.02)])
   const fail=()=>{if(job===run&&duet===i){release();status('נעצר');msg('ההשמעה נכשלה. נסו שוב בחיבור לרשת. המיקרופון סגור.')}}
   watchdog=setTimeout(fail,15000)
   const ended=()=>{
     if(job!==run||duet!==i)return
     clearTimeout(watchdog);detach();detach=null
     logTurn(role,i);duet++
     turnTimer=setTimeout(()=>beginTurn(job),300)
   }
   detach=()=>{a.removeEventListener('ended',ended);a.removeEventListener('error',fail)}
   a.addEventListener('ended',ended);a.addEventListener('error',fail)
   a.play().catch(fail)
 }
 const intensityForStory=i=>Math.round(level*(dynamic?cfg.curve[i]:1))
 function abort(){
   const wasDuet=duet
   release();msg('');$('duetLog').replaceChildren()
   if(wasDuet){status('הקריאה נעצרה');line('המיקרופון סגור.')}
 }
 window.cancelExercise=abort
 async function start(pair){
   window.stopLab()
   const job=++run
   btn.disabled=true;msg('ממתין להרשאה למיקרופון…')
   if(pair){duet=1;put('duet','סיום');press(together,true)}
   try{
    await sound.open()
    const c=sound.ctx
    if(!loaded)loaded=c.audioWorklet.addModule('./mic-worklet.js').catch(e=>{loaded=null;throw e})
    await loaded
    if(job!==run)return
    const stream=await navigator.mediaDevices.getUserMedia({audio:{channelCount:1,noiseSuppression:true,echoCancellation:true,autoGainControl:true},video:false})
    if(job!==run){stream.getTracks().forEach(t=>t.stop());return}
    mic=stream;const track=mic.getAudioTracks()[0];track.enabled=false
    track.onended=()=>{if(job===run){abort();msg('ההקלטה הופסקה במכשיר.')}}
    if(pair)readPartner(job);else beginTurn(job)
   }catch(e){if(job===run){abort();msg('לא ניתן לגשת למיקרופון. אפשר לטעון קטע שמע קצר.')}}
 }
 btn.onclick=()=>recording?finish():start(false)
 together.onclick=()=>{if(duet){abort();return}start(true)}
 $('practiceFile').onchange=async e=>{
   const f=e.target.files[0];e.target.value=''
   if(!f)return
   window.stopLab()
   const job=++run
   if(f.size>1800000){msg('בחרו קטע שמע של עד שבע שניות ועד 1.8MB.');return}
   try{
    await sound.open()
    const audio=await sound.ctx.decodeAudioData(await f.arrayBuffer())
    if(job!==run)return
    if(audio.duration>7.5)throw Error()
    result(audio.getChannelData(0),audio.sampleRate)
   }catch{if(job===run)msg('לא ניתן לפענח את הקובץ. נסו WAV קצר של עד שבע שניות.')}
 }
 $('practiceSample').onclick=async()=>{
   window.stopLab()
   const job=++run
   msg('מפענח דוגמה…')
   try{
     await sound.open()
     const i=+choose.value
     const resp=await fetch('bank/'+voice+'-'+i+'-1.mp3')
     const b=await sound.ctx.decodeAudioData(await resp.arrayBuffer())
     if(job!==run)return
     result(b.getChannelData(0),b.sampleRate)
     const a=sound.el;a.src='bank/'+voice+'-'+i+'-1.mp3';sound.shape(50,50);await a.play()
   }catch{if(job===run)msg('לא ניתן לנגן את הדוגמה.')}
 }
 choose.onchange=()=>window.stopLab()
 $('practice').ontoggle=()=>{if(!$('practice').open)window.stopLab()}
 document.addEventListener('visibilitychange',()=>{if(document.hidden)abort()})
})()
