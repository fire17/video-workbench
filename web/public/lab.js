'use strict'
;(()=>{
let page='studio',panel=[],title='',marks=true,reading=0,dict=null,pairTimer,example=0,spoken=null,clips=new Map()
const browserSpeech=window.speechSynthesis
const Recognition=window.SpeechRecognition||window.webkitSpeechRecognition
const tip=s=>put('engineNote',s)
function save(b,filename){
 const a=document.createElement('a');a.href=URL.createObjectURL(b);a.download=filename
 document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),60000)
}
window.stopLab=stop
function stop(){
 window.cancelExercise?.()
 clearTimeout(pairTimer);reading++;resetPreview()
 if(spoken){browserSpeech?.cancel();spoken=null}
 if(dict){const d=dict;dict=null;d.abort()}
 put('dictate','תמלול חי');put('speakText','הקראה')
 for(const k of ['heF','heM','dictate','speakText'])press($(k),false)
 put('interim','')
 if(page==='free')status('מוכן')
}
function pageTo(p){
 if(p==='talk'&&page==='talk')return
 if(page==='talk')window.callDesk?.leave()
 stop()
 if(EMBED?.demos&&live)view(false)
 page=p
 const extra=p==='free'||p==='pairs'||p==='talk'
 $('conversation').hidden=$('livePanel').hidden=p!=='talk'
 document.body.classList.toggle('conversation',p==='talk')
 $('side').hidden=extra;$('desk').hidden=!extra||p==='talk'
 $('workbench').hidden=$('doFree').hidden=p!=='free'
 $('compare').hidden=$('doPairs').hidden=p!=='pairs'
 $('renderTools').hidden=p!=='studio'
 if(p==='live')view(true)
 else{
  $('call').hidden=true;$('listen').hidden=extra
  if(extra){
   $('track').hidden=true
   $('orb').setAttribute('aria-label',p==='free'?'הקראת הטקסט':'השוואת ההגייה')
   if(p==='talk'){window.callDesk?.enter()}
   else if(p==='free'){voicesList();updateWords();status('דיבור במכשיר');tip('הקלדה או הכתבה בעברית. הזיהוי עשוי לעבור דרך שרתי הדפדפן.')}
   else{if(panel.length)showPair();else{line('טוען את ההשוואות…');status('הגייה')}}
  }else display()
 }
 for(const id of ['talk','studio','live','pairs','free'])press($(id),id===p)
}
for(const id of ['talk','studio','live','pairs','free'])$(id).onclick=()=>pageTo(id)
$('orb').onclick=()=>{if(page==='talk')window.callDesk?.click();else if(page==='free')speak();else if(page==='pairs')compare('both');else if(live)connect();else toggle()}
const tidy=t=>t.replace(/[\u0591-\u05c7]/g,'').replace(/[^א-תa-zA-Z0-9]+/g,' ').trim()
function matching(t){
 const s=tidy(t),g=$('to').value
 if(!s)return
 const group=panel.filter(r=>tidy(r.text)===s)
 if(group.length&&g==='auto'&&new Set(group.map(r=>r.marked)).size>1)return
 return group.find(r=>r.target===g)||(g==='auto'?group[0]:null)
}
const selected=(to='m')=>panel.find(r=>r.title===title&&r.voice===$('speaker').value&&r.target===to)
function showPair(){
 const r=selected()
 if(!r)return
 line(r.text);status(r.voice+' · לאותו משפט שתי קריאות')
 put('heTip','בחרו למי לפנות או האזינו לשתי הגרסאות ברצף.')
 all('#examples button').forEach(b=>press(b,b.textContent===title))
}
function chooseTitle(t){
 stop();title=t
 const s=$('speaker'),prev=s.value
 s.replaceChildren()
 for(const name of new Set(panel.filter(r=>r.title===title).map(r=>r.voice)))s.add(new Option(name,name))
 if([...s.options].some(x=>x.value===prev))s.value=prev
 if(page==='pairs')showPair()
}
fetch('he.json').then(r=>r.json()).then(rows=>{
 panel=rows
 for(const t of new Set(rows.map(x=>x.title))){
  const b=el('button',$('examples'),'',t);b.onclick=()=>{chooseTitle(t);compare('both')}
 }
 title=rows[0].title
 const s=$('speaker')
 for(const name of new Set(rows.filter(r=>r.title===title).map(r=>r.voice)))s.add(new Option(name,name))
 if(page==='pairs')showPair();if(page==='free')updateWords()
}).catch(()=>{put('heTip','קובצי ההשוואה לא נטענו. נסו לרענן בחיבור לרשת.');line('יש לרענן את הדף בחיבור לרשת.')})
async function cachedPlay(r,session,done,rate=1){
 try{
   await sound.open();if(session!==reading)return
   const a=sound.el
   a.pause();a.src='he/'+r.file;sound.shape(50,50);a.playbackRate=rate
   a.onended=()=>{if(session===reading)done()}
   await a.play()
 }catch{if(session===reading){stop();notify('הקובץ לא נפתח. בדקו את החיבור.')}} 
}
function compare(which){
 stop()
 const session=reading
 const run=t=>{
   const r=selected(t)
   if(!r)return
   press($('heM'),t==='m');press($('heF'),t==='f')
   status(r.voice+' · '+(t==='m'?'פנייה לגבר':'פנייה לאישה'));line(marks?r.marked:r.text)
   put('heTip',r.detail)
   cachedPlay(r,session,()=>{
     if(which==='both'&&t==='m')pairTimer=setTimeout(()=>run('f'),390)
     else{press($('heF'),false);press($('heM'),false)}
   })
 }
 run(which==='f'?'f':'m')
}
$('heM').onclick=()=>compare('m');$('heF').onclick=()=>compare('f');$('heBoth').onclick=()=>compare('both')
$('showVowels').onclick=()=>{marks=!marks;press($('showVowels'),marks);const r=selected($('heF').getAttribute('aria-pressed')==='true'?'f':'m');if(r)line(marks?r.marked:r.text)}
$('speaker').onchange=()=>{stop();showPair()}
function voicesList(){
 const sel=$('osVoice'),old=sel.value
 sel.replaceChildren(new Option('בחירה אוטומטית','auto'))
 for(const v of browserSpeech?.getVoices()||[]){
   if(!/^(he|iw|en|ar)(-|_|$)/i.test(v.lang))continue
   sel.add(new Option(v.name+' · '+v.lang+(v.localService?'':' · רשת'),v.voiceURI))
 }
 if([...sel.options].some(v=>v.value===old))sel.value=old
}
browserSpeech?.addEventListener('voiceschanged',voicesList)
function updateWords(){
 const t=$('words').value.trim(),r=matching(t)
 const hinted=r?.marked||hebrewHints(t,$('to').value)
 put('previewWords',hinted.slice(0,100)+(hinted.length>100?'…':''))
 if(page==='free'){line(t?t.slice(0,90)+(t.length>90?'…':''):'מה נשמע היום?')
  if(t)status(r&&$('osVoice').value==='auto'?r.voice+' · ביצוע מהאולפן':'הקראה בקול המכשיר')}
}
$('example').onclick=()=>{
 stop();const examples=['זה שלך? מצאתי את זה על הספה.','חיפשתי אותך בכל מקום.','השארתי לך הודעה. שמעת אותה?','שמרתי לך מקום ליד החלון.','תודה שבאת. יש לי הפתעה בשבילך!']
 $('words').value=examples[example++%examples.length];updateWords()
}
$('words').oninput=()=>{stop();updateWords()}
for(const id of ['to','osVoice','speechLang'])$(id).onchange=()=>{stop();updateWords()}
$('speed').oninput=()=>{put('speedVal',(+$('speed').value/100).toFixed(2)+'×');$('speed').style.setProperty('--lev',($('speed').value-65)*100/75+'%')}
function speak(){
 const t=$('words').value.trim()
 if(!t){$('words').focus();tip('כתבו קודם משפט או הכתיבו אותו.');return}
 stop();const session=reading,rate=+$('speed').value/100
 const r=matching(t)
 const ended=()=>{if(reading!==session)return;spoken=null;press($('speakText'),false);status('סיום ההקראה')}
 if(r&&$('osVoice').value==='auto'){
   status(r.voice+' · ביצוע מהאולפן');line(r.marked);tip('זהו ביצוע קיים בקול '+r.voice+'. לטקסט חדש נשתמש בקולות המכשיר.')
   press($('speakText'),true);cachedPlay(r,session,ended,rate);return
 }
 if(!browserSpeech){tip('הדפדפן לא תומך בהקראה. נסו את המשפטים שבאולפן.');return}
 const lang=/[א-ת]/.test(t)?'he-IL':/[\u0600-\u06ff]/.test(t)?'ar-IL':'en-US'
 const available=browserSpeech.getVoices()
 const voice=available.find(v=>v.voiceURI===$('osVoice').value)||available.find(v=>v.lang.slice(0,2)===lang.slice(0,2))
 if(available.length&&!voice){tip('לא נמצא קול בשפה המתאימה. אפשר להוסיף קול בהגדרות המכשיר, או לנסות טקסט לדוגמה.');return}
 const parts=hebrewHints(t,$('to').value).match(/[^.!?…\n]{1,140}(?:[.!?…]+|\s|$)|\S{1,140}/gu)||[t]
 const next=()=>{
   if(session!==reading)return
   if(!parts.length)return ended()
   const part=parts.shift(),u=spoken=new SpeechSynthesisUtterance(part)
   u.lang=lang;if(voice)u.voice=voice
   u.rate=rate;u.pitch=part.includes('!')?1.07:part.includes('?')?1.04:1
   u.onstart=()=>{if(session===reading){line(part.slice(0,88));status('מקריא · '+(voice?.name||'קול המכשיר'))}}
   u.onend=next;u.onerror=()=>{if(session===reading){stop();tip('לא התאפשרה הקראה. בדקו שקול מתאים מותקן במכשיר.')}};browserSpeech.speak(u)
 }
 tip('ההקראה תלויה במנוע של המכשיר ובתמיכתו בניקוד.');press($('speakText'),true);next()
}
$('speakText').onclick=speak
$('cut').onclick=()=>{stop();tip('נעצר.')}
$('clearWords').onclick=()=>{stop();$('words').value='';updateWords();$('words').focus()}
$('saveWords').onclick=()=>{if(!$('words').value.trim()){tip('אין עדיין טקסט לשמירה.');return}save(new Blob(['\ufeff',$('words').value],{type:'text/plain;charset=utf-8'}),'Genie-Transcript.txt')}
$('dictate').onclick=()=>{
 if(dict){dict.stop();return}
 stop()
 if(!Recognition){tip('אין זיהוי דיבור בדפדפן הזה. אפשר להשתמש בהכתבה במקלדת המכשיר.');return}
 const d=dict=new Recognition(),s=reading
 let base=$('words').value.trim()
 if(example===0&&base==='שמרתי לך מקום ליד החלון.')base=''
 d.lang=$('speechLang').value;d.interimResults=true;d.continuous=true
 d.onstart=()=>{if(s===reading){tip('התמלול מתעדכן תוך כדי הדיבור. לסיום לחצו על עצירה.');status('מקשיב');press($('dictate'),true);put('dictate','סיום');line('אפשר לדבר…')}}
 d.onresult=e=>{
  if(s!==reading)return
  const results=Array.from(e.results)
  const final=results.filter(i=>i.isFinal).map(i=>i[0].transcript).join(' ')
  const mid=results.filter(i=>!i.isFinal).map(i=>i[0].transcript).join(' ')
  const full=[base,final].filter(Boolean).join(' ')
  $('words').value=full.slice(0,2200);put('interim',mid);updateWords()
  status('מקשיב');line((mid||full).slice(-90))
  if(full.length>=2200){d.stop();tip('הגעת למגבלת הטקסט. אפשר לייצא את הקטע ולהתחיל מחדש.')}
 }
 d.onerror=e=>{if(s===reading){stop();tip(({'not-allowed':'אין הרשאה למיקרופון. אפשר לאשר דרך הגדרות האתר.','no-speech':'לא זוהה דיבור.','network':'שירות התמלול אינו נגיש כרגע. אפשר להכתיב ממקלדת הטלפון.','audio-capture':'המיקרופון לא זמין.'})[e.error]||'התמלול אינו זמין כרגע בשפה הזו.')}}
 d.onend=()=>{if(s===reading){dict=null;stop();updateWords();tip('ההאזנה הסתיימה. אפשר לערוך או לייצא את הטקסט.')}}
 try{d.start()}catch{stop();tip('לא ניתן להפעיל את המיקרופון.')}
}
$('downloadStory').onclick=async function(){
 this.disabled=true
 const items=Array.from({length:count()},(_,i)=>{const pow=intensity(i);return [mode==='cast'?voices()[i]:voice,mode==='story'?i+1:0,Math.round(pow*.02),pow]})
 try{
  await sound.open()
  if(!await pcm.ready)throw Error('wasm')
  const parts=[],rate=sound.ctx.sampleRate
  for(const [i,[v,n,t,p]] of items.entries()){
   put('progress','מכין קובץ · '+(i+1)+' מתוך '+items.length)
   const resp=await fetch('bank/'+v+'-'+n+'-'+t+'.mp3')
   if(!resp.ok)throw Error('audio')
   const x=await sound.ctx.decodeAudioData(await resp.arrayBuffer())
   if(i)parts.push(new Float32Array(Math.round(rate*.19)))
   parts.push(pcm.master(x.getChannelData(0),p))
  }
  save(new Blob([pcm.wav(parts,rate)],{type:'audio/wav'}),'Genie-'+(items.length===15?'Cast':items[0][0])+'.wav')
  put('progress','קובץ ה־WAV מוכן · '+rate/1000+' kHz')
 }catch{put('progress','הייצוא נכשל. נדרשת תמיכה ב־WebAssembly וגישה לקטעים.')}
 finally{this.disabled=false}
}
window.addEventListener('pagehide',stop)
})()
