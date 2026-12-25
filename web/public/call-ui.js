;(()=>{
'use strict'
let visible=false,token=0,phase='idle',call,stream,model,elapsed,started=0,muted=false,typed=false
let records=[],activity='idle',seconds=0,showRecord=false,cloud=false,verified=false,loadModel,gpu=null,analyser=null,monitor=null
let remoteVoices=['marin'],everChosen=false,deviceModel
const bluePresets={adam:'אדם',ariel:'אריאל',daniel:'דניאל',david:'דוד',emma:'אמה',ethan:'איתן',jonathan:'יונתן',lily:'לילי',maya:'מאיה',michael:'מיכאל',noa:'נועה',sara:'שרה',shira:'שירה',tamar:'תמר',yael:'יעל'}
const blueVoice=v=>v?.startsWith('blue-')
const engine=()=>$('connectTo').value
const listen=()=>engine()==='listen'
const online=()=>engine()==='openai'
const disk={dicta:false,cpu:false,phone:false}
async function moduleFor(id){
 if(id==='dicta'){await import('./dicta/cpu-model.mjs');return globalThis.DictaModel}
 if(id==='phone'){await import('./dicta/phone-model.mjs');return globalThis.PhoneModel}
 if(id==='cpu'){await import('./cpu/cpu-model.mjs');return globalThis.CpuModel}
 return globalThis.GenieModel
}
async function storageState(id){
 if(!Object.hasOwn(disk,id))return
 try{disk[id]=await (await moduleFor(id)).hasCached()}catch{disk[id]=false}
 if(phase==='idle'&&engine()===id)idle()
}
const output=t=>put('liveNote',t)
const states={listen:'מקשיב',think:'מכין תשובה',speak:'מדבר',idle:'שיחה חיה'}
const time=n=>[Math.floor(n/60),Math.floor(n%60)].map(a=>('0'+a).slice(-2)).join(':')
const measures=new Float32Array(256)
const preference=(key)=>{try{return localStorage.getItem('genie:'+key)}catch{return null}}
function remember(key,val){try{localStorage.setItem('genie:'+key,val)}catch{}}
function transcript(on){
 showRecord=on
 $('liveSet').hidden=on;$('liveRecord').hidden=!on
 put('configure',on?'הגדרות':'תמלול');put('liveHead',on?'תמלול חי':'שיחה קולית')
 if(on)$('liveCaptions').scrollTop=$('liveCaptions').scrollHeight
 $('eraseTranscript').disabled=phase!=='idle'
}
$('configure').onclick=()=>transcript(!showRecord)
function resetText(){records=[];$('liveCaptions').replaceChildren();put('hearing','');$('liveDraft').value=''}
$('eraseTranscript').onclick=()=>{if(phase==='idle')resetText()}
$('keepTranscript').onclick=()=>{
 if(!records.length)return output('אין עדיין תמלול לשמירה.')
 const b=new Blob([JSON.stringify(records.map(({node,...x})=>x),null,2)],{type:'application/json;charset=utf-8'})
 const a=document.createElement('a');a.href=URL.createObjectURL(b);a.download='Genie-Live-'+Date.now()+'.json';document.body.append(a);a.click();a.remove()
 setTimeout(()=>URL.revokeObjectURL(a.href),60000)
}
function voiceOptions(){
 const s=$('speakAs'),v=s.value
 s.replaceChildren()
 if(online()){
  for(const id of remoteVoices)s.add(new Option(id[0].toUpperCase()+id.slice(1),id))
 }else{
  const hebrew=(window.speechSynthesis?.getVoices()||[]).filter(v=>/^(he|iw)(-|_|$)/i.test(v.lang))
  s.add(new Option('נועה · במכשיר','neural'))
  s.add(new Option('קול מערכת · אוטומטי','auto'))
  for(const x of hebrew)s.add(new Option(x.name+(x.localService?'':' · רשת'),x.voiceURI))
  const family=document.createElement('optgroup')
  family.label='BlueV3 · ניסוי במחשב · 710 MB'
  for(const [id,name] of Object.entries(bluePresets))family.append(new Option(name+' · Blue','blue-'+id))
  s.append(family)
 }
 const pref=preference(online()?'oaVoice':'osVoice')
 for(const x of [v,pref])if(x&&[...s.options].some(o=>o.value===x))s.value=x
}
window.speechSynthesis?.addEventListener('voiceschanged',()=>{if(!online()&&phase==='idle')voiceOptions()})
$('speakAs').onchange=()=>{remember(online()?'oaVoice':'osVoice',$('speakAs').value);idle()}
function settings(){
 return {listenOnly:listen(),level:Number($('intense').value),dynamic:$('dynamicLive').checked,timing:$('eager').value,address:$('formOfAddress').value,voice:$('speakAs').value,deviceVoice:$('speakAs').value}
}
for(const id of ['intense','dynamicLive','eager','formOfAddress']){
 const saved=preference(id)
 if(saved!==null){
  if(id==='dynamicLive')$(id).checked=saved==='true'
  else if(id==='intense'||[...$(id).options].some(o=>o.value===saved))$(id).value=saved
 }
 $(id).oninput=()=>{
   const p=settings()
   put('intensityVal',p.level+'%');$('intense').style.setProperty('--lev',p.level+'%')
   remember(id,id==='dynamicLive'?String(p.dynamic):$(id).value)
   if(phase==='active')call?.express(p.level,p.dynamic)
 }
}
$('intense').oninput()
function readyName(){return listen()?'תמלול עברי':engine()==='dicta'?'DictaLM Q4':engine()==='phone'?'DictaLM Q3':engine()==='cpu'?'WebAssembly':engine()==='gpu'?'WebGPU':'GPT-Live-1.1'}
function idle(){
 if(!visible||phase!=='idle')return
 for(const k of ['speakAs','formOfAddress','dynamicLive','intensityVal'])$(k).parentElement.hidden=listen()
 $('intense').hidden=listen()
 const paid=online(),fast=engine()==='gpu',large=['phone','dicta'].includes(engine()),neural=$('speakAs').value==='neural'
 const blue=!listen()&&!paid&&blueVoice($('speakAs').value)
 $('blueInfo').hidden=!blue
 const mb=(engine()==='phone'?1043:large?1211:fast?447:486)+(neural?109:blue?710:0)
 const size=mb>1000?(mb/1000).toFixed(2)+' GB':mb+' MB'
 const blocked=paid&&!cloud||fast&&gpu===false
 const ready=(listen()||deviceModel===engine())&&GenieASR.ready&&(listen()||(blue?GenieBlue.ready:!neural||GenieSpeak.ready))
 const used=(listen()||fast||disk[engine()])&&preference('heard')==='1'&&(listen()||preference('warm:'+engine())==='1')&&(listen()||(blue?preference('blue')==='1':!neural||preference('noa')==='1'))
 status(listen()?'תמלול במכשיר':paid?'OpenAI · שיחה בענן':'שיחה במכשיר · ניסוי')
 put('badge',readyName())
 line(listen()?'מה נרצה לתמלל?':blocked?(paid?'נדרש חיבור לחשבון API':'WebGPU אינו זמין כאן'):'על מה נדבר?')
 put('begin',listen()?((used||ready)?'התחלת תמלול':'הורדה והתחלת תמלול'):paid?(cloud?'התחלת שיחה בתשלום':verified?'נדרש חיבור API':'בודק חיבור…'):(used||ready)?'התחלת שיחה':'הורדה והתחלת שיחה')
 $('begin').disabled=blocked
 $('orb').setAttribute('aria-label',$('begin').textContent)
 $('tryTyped').hidden=listen()||paid||blocked
 $('checkVoice').hidden=paid||blocked
 $('clearModels').hidden=paid
 put('callMeta',listen()?(ready?'זיהוי מקומי · עברית':'הכנה ראשונה · כ־86 MB. המיקרופון ייפתח אחרי הטעינה.'):paid?(cloud?'שמע חי דרך OpenAI · חיוב בחשבון ה־API':'אפשר לבחור במנוע במכשיר ולדבר בלי חשבון API.'):
   blocked?'בחרו WebAssembly כדי להפעיל את השיחה במעבד הרגיל.':
   ready?'המודלים טעונים. השיחה תשתמש במיקרופון.':
   used?'המודלים ייבדקו לפני תחילת השיחה. ייתכן שרכיבים חסרים יירדו מחדש.':
   'להפעלה דרושים כ־'+size+'. מומלץ Wi-Fi. '+(large?'אחרי טעינת הקול והתמלול אפשר לדבר. המודל לשאלות פתוחות נטען ברקע.':'המיקרופון ייפתח אחרי הטעינה.'))
 put('serviceNote',listen()?'תמלול חופשי בעברית בלי תשובות מהמודל. אפשר לייצא את הטקסט לקובץ.':paid?(cloud?'קול השיחה נשלח ל־OpenAI. החיוב מתחיל בהקמת השיחה. היציאה מהמסך מסיימת אותה.':'מנוע הענן דורש חיבור API מוגדר בשרת. אין להזין מפתח בדפדפן.'):(large?'מודל עברית במכשיר. אם אין די זיכרון, בחרו במנוע החסכוני.':'מצב חסכוני בזיכרון. מודל Qwen3 קטן מתקשה בעברית. מומלץ לעבור ל־DictaLM אם אפשר.')+' התשובות עשויות להתעכב או להכיל טעויות.'+(neural||blue?' הקול נוצר במכשיר.':' קול מערכת עשוי לשלוח טקסט לספק הקול.'))
 put('direction',listen()?'השהיה ארוכה יותר יכולה לסייע בשמירה על רצף המשפט.':paid?'הקול ותזמון התגובה נקבעים בתחילת השיחה. עוצמת ההבעה עוברת כהנחיה למודל.':'הבעה משפיעה על הקצב וגובה הקול לפי תמיכת המכשיר. מומלץ להשתמש באוזניות.')
}
function setActivity(next){
 activity=next
 if(phase==='active'){
   status((muted?'המיקרופון מושתק · ':'')+(typed&&next==='listen'?'אפשר להקליד':states[next]))
   if(next==='think'){put('callMeta',typed?'המיקרופון סגור':'אפשר להמשיך לדבר')}
 }
}
function updateMeter(){
 const el=$('liveMic')
 el.innerHTML=icon(muted?'muted':'mic');press(el,muted)
 el.setAttribute('aria-label',muted?'ביטול השתקה':'השתקת המיקרופון')
}
function lock(b){
 for(const id of ['connectTo','eager','speakAs','formOfAddress','clearModels','eraseTranscript'])$(id).disabled=b
 document.body.classList.toggle('callActive',b)
 $('tryTyped').hidden=b||online()
 $('checkVoice').hidden=b||online();$('trialLink').hidden=b
 $('begin').classList.toggle('running',b)
 $('liveMic').hidden=$('yield').hidden=$('typedAsk').hidden=$('voiceAgain').hidden=$('resumeSpeaker').hidden=true
 if(b){put('begin','ביטול');$('orb').setAttribute('aria-label','ביטול ההתחברות')}
}
function releaseMedia(){
 if(stream){stream.getTracks().forEach(t=>{t.onended=null;t.stop()});stream=null}
 try{monitor?.disconnect();analyser?.disconnect()}catch{}
 monitor=analyser=null
}
function finish(reason=''){
 ++token;clearInterval(elapsed)
 const old=call,was=phase;phase='idle';call=null;releaseMedia()
 try{old?.close()}catch{}
 if(was!=='prepare'&&loadModel){
    const waiting=loadModel;loadModel=null
    waiting.dispose?.()?.catch?.(()=>{})
 }
 if(was==='prepare'){
    model?.interrupt?.()
    const current=loadModel;loadModel=null
    current?.dispose?.()?.catch?.(()=>{})
    GenieASR.dispose().catch(()=>{});GenieSpeak.dispose().catch(()=>{});GenieBlue.dispose().catch(()=>{})
    if(current===model){deviceModel=null;model=null}
 }
 muted=false;typed=false;activity='idle';lock(false)
 put('hearing','');put('loadingLanguage','');idle();output(reason)
 if(was==='active'&&records.length)transcript(true)
}
function uiFor(id,isFixture,prior){
 const current=()=>id===token
 function turn(role,text,start_ms){
   if(!current())return
   const node=el('article',$('liveCaptions'),role)
   const at=start_ms??Math.max(0,Math.round(performance.now()-started))
   el('small',node,'',(role==='me'?'אני':'Genie')+' · '+time(at/1000))
   const span=el('span',node,'',text);span.dir='auto'
   const r={role,start_ms:at,text,node:span}
   records.push(r)
   if(text)line(text.slice(-104))
   $('liveCaptions').scrollTop=$('liveCaptions').scrollHeight
   return r
 }
 function append(r,delta){
   if(!current()||!r)return
   r.text+=delta;r.node.textContent=r.text
   $('liveCaptions').scrollTop=$('liveCaptions').scrollHeight;line(r.text.slice(-104))
 }
 const latest={}
 return {
   turn,append,activity:s=>{if(current())setActivity(s)},
   interim:s=>{if(current()){put('hearing',s);if(s)line(s.slice(-104))}},
   fail:s=>{if(current())finish(s)},
   note:s=>{if(current())output(s)},
   route(kind){
    if(!current())return
    const label=({logic:'השוואה',clarify:'בקשת הבהרה',capital:'גאוגרפיה',currency:'מטבעות',language:'שפות',location:'גאוגרפיה',math:'חישוב',units:'המרת יחידות',calendar:'לוח שנה',recall:'זיכרון השיחה',memory:'זיכרון השיחה',forget:'זיכרון השיחה',repeat:'חזרה',social:'שיחה קצרה',model:readyName()})[kind]||'ידע במכשיר'
    $('liveStats').hidden=false;put('liveStats',label)
   },
   audible(elapsed,endpoint){
    if(!current())return
    const row=records.at(-1)
    if(row?.role==='ai'){row.approxResponseMs=Math.round(elapsed);row.approxEndpointMs=Math.round(endpoint)}
    put('callMeta','מסוף הדיבור המשוער עד לשמע · '+(elapsed/1000).toFixed(2)+' שנ׳')
   },
   measured(ms,sec){
    if(records.at(-1)?.approxResponseMs)return
    if(current())put('callMeta',(typed?'המיקרופון סגור':'אפשר לדבר גם בזמן התשובה')+' · מתמלול סופי לשמע '+(ms/1000).toFixed(1)+' ש׳ · '+sec.toFixed(1)+' ש׳ קול הופקו')
   },
   autoplay(){if(current())$('resumeSpeaker').hidden=false},
   cloudText(role,m){
    if(!current())return
    let r=latest[role]
    if(!r||m.start_ms-r.end_ms>1250){r=latest[role]=turn(role,'',m.start_ms);r.parts=[]}
    r.end_ms=m.end_ms;r.parts.push({start_ms:m.start_ms,end_ms:m.end_ms,delta:m.delta})
    append(r,m.delta);setActivity(role==='me'?'listen':'speak')
   },
   ready(){
     if(!current())return
     phase='active';started=prior?.started||performance.now();seconds=0
     put('time','00:00')
     elapsed=setInterval(()=>{
       if(!current())return
       seconds=(performance.now()-started)/1000
       put('time',time(seconds))
     },500)
     $('liveMic').hidden=typed;$('yield').hidden=listen();$('typedAsk').hidden=online()||listen();$('voiceAgain').hidden=!typed
     put('begin',listen()?'סיום תמלול':'סיום שיחה');$('orb').setAttribute('aria-label',listen()?'השתקת המיקרופון':'עצירת התשובה')
     put('callMeta',listen()?'תמלול עברי · המיקרופון פתוח':online()?'GPT-Live-1.1 · שימוש בתשלום':typed?'שיחת טקסט במכשיר · מיקרופון סגור':'אפשר לדבר גם בזמן התשובה.')
     transcript(true);setActivity('listen')
     line(listen()?'אפשר להתחיל לדבר.':typed?'מה מעניין אותך?':'אני כאן. אפשר לדבר.')
     if(typed&&!listen()&&!isFixture)$('liveDraft').focus()
   }
 }
}
function progress(id,t){
 if(id!==token||phase!=='prepare')return
 const note=String(t)
 put('callMeta',note)
 status('הכנה במכשיר')
}
// Speech and local tools are usable before the large language model is warm.
// Cancelling a conversational turn must never cancel a background download.
function progressive(adapter,selected,settings,current){
 const report=t=>{if(current())put('loadingLanguage','שאלות פתוחות · '+String(t))}
 let ready=false,failed=false
 const promise=(async()=>{
   try{
     await adapter.load(report)
     if(!current())return
     report('הכנה לשיחה')
     await adapter.prepare?.(GenieCall.systemPrompt(settings.address))
     if(!current())return
     ready=true;model=adapter;deviceModel=selected;loadModel=null
     remember('warm:'+selected,'1')
     put('loadingLanguage','מודל השיחה מוכן')
     storageState(selected)
     setTimeout(()=>{if(current())put('loadingLanguage','')},3200)
   }catch{
     failed=true
     if(current())put('loadingLanguage','המודל לשאלות פתוחות לא נטען. חישוב, ידע מקומי וזיכרון עדיין זמינים.')
   }
 })()
 return {
   interrupt(){if(ready)adapter.interrupt()},
   async generate(messages,send,signal){
     if(!ready&&!failed){
       let cb
       try{
         if(signal.aborted)return
         await Promise.race([promise,new Promise(resolve=>{cb=()=>resolve();signal.addEventListener('abort',cb,{once:true})})])
       }finally{if(cb)signal.removeEventListener('abort',cb)}
     }
     if(!current()||signal.aborted)return
     if(!ready)throw Error('unavailable')
     return adapter.generate(messages,send,signal)
   }
 }
}
function getModel(){return engine()==='gpu'?globalThis.GenieModel:engine()==='dicta'?globalThis.DictaModel:engine()==='phone'?globalThis.PhoneModel:globalThis.CpuModel}
async function start(textOnly=false,fixture=null,prior=null){
 if(phase!=='idle'||$('begin').disabled||!visible)return
 const id=++token,current=()=>token===id
 const cloudMode=online(),selected=engine(),initial=settings()
 const early=['dicta','phone'].includes(selected)&&deviceModel!==selected
 let gate
 if(cloudMode&&!cloud)return
 phase=cloudMode?'connect':'prepare';typed=textOnly;muted=false
 if(!prior)resetText()
 $('liveStats').hidden=true
 output('');lock(true);updateMeter();transcript(false);put('time','')
 put('callMeta',cloudMode?'האישור יישלח לאחר פתיחת המיקרופון':textOnly?'המיקרופון נשאר סגור':'מכין את המודלים במכשיר')
 status('מתחבר');line(cloudMode?'מחבר את השיחה…':'מכין את המנוע…')
 try{
  if(listen()){
    await sound.open();if(!current())return
    await GenieASR.load(t=>progress(id,t));if(!current())return
  }else if(!cloudMode){
    const blue=blueVoice(initial.deviceVoice)
    if(!textOnly||fixture||blue||initial.deviceVoice==='neural')await sound.open()
    if(!current())return
    if(!blue&&GenieBlue.ready)await GenieBlue.dispose()
    if(initial.deviceVoice!=='neural'&&GenieSpeak.ready)await GenieSpeak.dispose()
    if(!current())return
    if(model&&deviceModel!==selected){const last=model;model=null;deviceModel=null;await last.dispose()}
    if(!current())return
    await moduleFor(selected)
    if(!current())return
    loadModel=getModel()
    if(!await loadModel.availability())throw Error('הדפדפן אינו תומך במנוע שנבחר. אפשר לבחור מנוע אחר.')
    if(!current())return
    if(!textOnly||fixture)await GenieASR.load(t=>progress(id,t))
    if(!current())return
    let prep
    if(!early){
      await loadModel.load(t=>progress(id,t))
      if(!current())return
      model=loadModel;deviceModel=selected;loadModel=null;storageState(selected)
      prep=model.prepare?.(GenieCall.systemPrompt(initial.address)).catch(()=>{})
    }
    if(blue||initial.deviceVoice==='neural'){
      try{
        await (blue?GenieBlue:GenieSpeak).load(t=>progress(id,t))
        if(current())remember(blue?'blue':'noa','1')
      }catch{
        if(!current())return
        initial.deviceVoice='silent'
        output('טעינת הקול נכשלה. התשובה תוצג בתמלול. אפשר לנסות קול מערכת בהגדרות.')
      }
    }
    if(prep&&current()){
      progress(id,'מכין את המודל לשיחה…')
      await prep
    }
  }
  if(!current())return
  if(!online()&&GenieASR.ready)remember('heard','1')
  if(!listen()&&!online()&&model){
    remember('warm:'+selected,'1')
    if(model.hasCached){
      disk[selected]=await model.hasCached()
      if(!current())return
      if(!disk[selected]&&initial.deviceVoice!=='silent')output('המודל זמין בלשונית הזאת. ייתכן שרענון הדף ידרוש הורדה נוספת.')
    }
  }
  phase='connect'
  if(!textOnly){
   line('מחכה למיקרופון…');put('callMeta','יש לאשר גישה למיקרופון במכשיר')
   try{
     const media=await navigator.mediaDevices.getUserMedia({audio:{channelCount:1,echoCancellation:true,noiseSuppression:true,autoGainControl:true},video:false})
     if(!current()){media.getTracks().forEach(t=>t.stop());return}
     stream=media
     media.getAudioTracks()[0].onended=()=>{if(current())finish('המיקרופון נותק.')}
     if(!cloudMode){
       await sound.open()
       if(!current())return
       monitor=sound.ctx.createMediaStreamSource(media);analyser=sound.ctx.createAnalyser();analyser.fftSize=256;monitor.connect(analyser)
     }
   }catch{
    if(!current())return
    releaseMedia()
    if(cloudMode||listen())throw Error('לשיחה הקולית צריך לאשר גישה למיקרופון בהגדרות האתר.')
    typed=true;output('לא התקבלה גישה למיקרופון. אפשר להקליד או להפעיל את המיקרופון שוב.')
   }
  }
  if(!current())return
  if(early)gate=progressive(loadModel,selected,initial,current)
  call=cloudMode?new GenieCall.Cloud(uiFor(id),initial):new GenieCall.Local(uiFor(id,!!fixture,prior),initial,gate||model)
  if(prior&&!cloudMode){call.history=prior.history;call.knowledge=prior.knowledge}
  line('מתחבר…')
  await call.connect(stream,sound.ctx)
  if(fixture&&current()){
    put('callMeta','שמע מקובץ · המיקרופון סגור');line('מזהה את הדיבור…')
    const buf=typeof fixture==='string'?await (await fetch('he/'+fixture+'.mp3')).arrayBuffer():await fixture.arrayBuffer()
    if(!current())return
    const audio=await sound.ctx.decodeAudioData(buf)
    if(!current())return
    if(audio.duration>15.1||audio.duration<.35)throw Error('בחרו קובץ באורך של עד 15 שניות.')
    const raw=audio.getChannelData(0),pcm=new Float32Array(raw.length+48480)
    pcm.set(raw,12000)
    const c=call,ear=new GenieCall.Ear((data,final)=>c.consume(data,final),700)
    for(let j=0;j<raw.length+48000;j+=480)ear.frame(pcm.subarray(j,j+480))
    if(ear.active)c.consume(new Float32Array(),true)
    await c.tasks
    if(current()&&!records.length)line('לא זוהה דיבור ברור בקובץ.')
  }
 }catch(e){
  if(current()){
   const info=e.message||''
   finish(/[א-ת]/.test(info)?info:phase==='prepare'?'טעינת המודל נכשלה. בדקו את החיבור, הזיכרון הפנוי והתמיכה במכשיר.':'לא ניתן להפעיל את השיחה. בדקו חיבור והרשאות מיקרופון.')
  }
 }
}
$('begin').onclick=()=>phase==='idle'?start():finish(phase==='active'?'השיחה הסתיימה. המיקרופון סגור.':'ההתחברות בוטלה.')
$('yield').innerHTML=icon('stop')
$('yield').onclick=()=>{call?.interrupt();output(online()?'נשלחה בקשה לעצור ולהקשיב.':'אפשר להמשיך.')}
$('liveMic').onclick=()=>{
 if(phase!=='active'||!stream)return
 muted=!muted
 stream.getAudioTracks().forEach(t=>t.enabled=!muted)
 if(!online())call.setMute(muted)
 updateMeter();setActivity(activity)
}
$('resumeSpeaker').onclick=async()=>{try{await call.audio.play();$('resumeSpeaker').hidden=true}catch{output('בדקו את הרשאות השמע בדפדפן.')}}
$('voiceAgain').onclick=()=>{if(!call||!typed||online())return;const prior={started,history:call.history.slice(),knowledge:call.knowledge?.fork()};finish();start(false,null,prior)}
$('tryTyped').onclick=()=>start(true)
function startFixture(x){
 if(online())return
 start(true,x)
}
$('runFixture').onclick=()=>startFixture($('fixture').value)
$('customAudio').onchange=e=>{
 const f=e.target.files[0];e.target.value=''
 if(!f)return
 if(f.size>4500000)return output('יש לבחור קובץ שמע קטן מ־4.5 MB.')
 startFixture(f)
}
$('liveForm').onsubmit=e=>{
 e.preventDefault()
 const txt=$('liveDraft').value.trim()
 if(phase!=='active'||!txt||online())return
 $('liveDraft').value='';call.ask(txt)
}
$('connectTo').onchange=()=>{
 if(phase!=='idle')return
 everChosen=true;remember('engine',engine());storageState(engine());output('');voiceOptions();idle()
}
$('clearModels').onclick=async()=>{
 if(phase!=='idle')return
 try{
   await Promise.all([model?.dispose(),GenieASR.dispose(),GenieSpeak.dispose(),GenieBlue.dispose()]);model=null;deviceModel=null
   const removed=await Promise.all(['cpu','phone','dicta'].map(async k=>{disk[k]=false;return (await moduleFor(k)).clearStorage()}))
   for(const k of await caches.keys())if(k.startsWith('genie-blue-')||k.startsWith('genie-tts-')||k.startsWith('genie-asr-')||k.startsWith('genie-llm-')||k.startsWith('webllm/'))await caches.delete(k)
   for(const k of ['heard','noa','blue','warm:dicta','warm:phone','warm:cpu','warm:gpu'])remember(k,'0');output(removed.every(Boolean)?'מטמון המודלים של השיחה נמחק.':'לא ניתן לוודא שכל קובצי המודלים נמחקו.');idle()
 }catch{output('הדפדפן לא אפשר למחוק את כל המטמון.')}
}
function stopIfAway(){if(phase!=='idle')finish('השיחה נעצרה ביציאה מהמסך. המיקרופון סגור.')}
document.addEventListener('visibilitychange',()=>{if(document.hidden)stopIfAway()})
window.addEventListener('pagehide',stopIfAway)
const stored=preference('engine')
if(['dicta','phone','cpu','gpu','listen','openai'].includes(stored))$('connectTo').value=stored
else if(/iPhone|iPad|iPod|Android/i.test(navigator.userAgent)||navigator.maxTouchPoints>1&&navigator.platform==='MacIntel'||navigator.deviceMemory<=4)$('connectTo').value='phone'
const desk=window.callDesk={
 enter(){visible=true;voiceOptions();idle();transcript(false)},
 leave(){stopIfAway();visible=false;put('badge','אולפן קולי')},
 click(){if(phase==='active'&&listen())$('liveMic').click();else if(phase==='active')$('yield').click();else if(phase!=='idle')$('begin').click();else if(!online())$('begin').click();else $('begin').focus()},
 tint(){if(visible)return activity==='speak'?82:activity==='think'?39:4},
 power(){if(!visible||phase!=='active')return 0
  if(!analyser||muted)return activity==='speak'?.32:0
  analyser.getFloatTimeDomainData(measures);let n=0
  for(const x of measures)n+=x*x
  return Math.min(.99,Math.sqrt(n/measures.length)*8+(activity==='speak'?.26:0))
 }
}
$('talk').click()
if(preference('warm:'+engine())==='1')storageState(engine())
GenieModel.availability().then(yes=>{
 gpu=yes
 if(phase!=='idle'||everChosen)return

 idle()
})
fetch('/api/voice',{cache:'no-store',credentials:'same-origin',redirect:'error'}).then(r=>r.json()).then(data=>{
 cloud=data.ready===true
 if(data.voices?.length)remoteVoices=data.voices

}).catch(()=>{}).finally(()=>{verified=true;if(phase==='idle'){voiceOptions();idle()}})
})()
