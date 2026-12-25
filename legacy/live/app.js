'use strict'
const $=id=>document.getElementById(id),all=sel=>[...document.querySelectorAll(sel)]
const symbols={restart:'M3 6v6h6 M3.6 11.3A8.5 8.5 0 1 1 6 18',skip:'M5 5v14l10-7z M19 5v14',play:'M7 4v16l13-8z',pause:'M8 5v14 M16 5v14',mic:'M9 5a3 3 0 0 1 6 0v6a3 3 0 0 1-6 0Z M5 10v1a7 7 0 0 0 14 0v-1 M12 18v4 M9 22h6',muted:'M3 3l18 18 M5 10a7 7 0 0 0 10 7 M19 10v2 M9 5a3 3 0 0 1 6 0v6 M12 18v4',stop:'M6 6h12v12H6z'}
function icon(k){return '<svg width="24" height="24" viewBox="0 0 24 24" fill="'+(['play','stop'].includes(k)?'currentColor':'none')+'" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="'+(k==='pause'?3.8:1.7)+'"><path d="'+symbols[k]+'"/></svg>'}
for(const k of ['restart','skip','stop'])$(k).innerHTML=icon(k)
$('mute').innerHTML=icon('mic');$('go').innerHTML=icon('play')
let cfg,voice='noa',mode='story',dynamic=true,live=false,level=86,index=0,playing=false,stamp=0,anchor=50
let ws=null,stream=null,peer=null,dc=null,remote=null,localReady=false,api=false,session=false,started=false,attempt=0,cloudTimer,toastTimer,role='local',busy=false
let records=[],partial=null,current=null,finished=false,actual=0
const sound=new Sound(send,onstate)
const put=(id,str)=>$(id).textContent=str
const status=s=>put('now',s)
const line=t=>put('line',t)
const el=(t,parent,name,txt)=>{const e=document.createElement(t);e.className=name||'';if(txt!==undefined)e.textContent=txt;parent.appendChild(e);return e}
const press=(e,b)=>e.setAttribute('aria-pressed',String(b))
function notify(t){put('toast',t);$('toast').hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').hidden=true,5200)}
function voices(){return Object.keys(cfg.voices)}
function count(){return mode==='story'?6:mode==='cast'?15:1}
function which(){return mode==='story'?index+1:0}
function intensity(i){return Math.round(level*(dynamic?cfg.curve[mode==='story'?i+1:0]:1))}
function display(){
 if(live)return
 actual=intensity(index)
 status(cfg.voices[voice]+'   ·   '+(dynamic?'הבעה דינמית':'הבעה ידנית')+'  '+actual+'%')
 line(cfg.lines[which()])
 $('track').hidden=count()===1
 $('go').innerHTML=icon(playing?'pause':'play')
 $('go').setAttribute('aria-label',playing?'השהיה':'נגינה')
 $('orb').setAttribute('aria-label',playing?'השהיה':'נגינה')
 all('#cases button').forEach(b=>press(b,b.dataset.case===mode))
 all('#cast button').forEach(b=>press(b,b.dataset.voice===voice))
 put('chosen',cfg.voices[voice]+'  ·  '+(voices().indexOf(voice)+1)+' מתוך 15')
 $('skip').disabled=count()===1
 if($('track').childElementCount!==count()){
    $('track').replaceChildren()
    for(let i=0;i<count();i++){let b=el('button',$('track'));b.setAttribute('aria-label','קטע '+(i+1));b.onclick=()=>jump(i)}
 }
 curve()
}
function curve(){
 const show=!live&&mode==='story'
 $('curve').hidden=!show
 if(!show)return
 if(!$('curve').childElementCount)for(let i=0;i<6;i++){
   const bar=el('button',$('curve'));bar.onclick=()=>jump(i)
 }
 all('#curve button').forEach((b,i)=>{b.style.height=intensity(i)+'%';b.classList.toggle('active',i===index);b.title=cfg.lines[i+1]+' · '+intensity(i)+'%';b.setAttribute('aria-label',b.title)})
}
function timeline(){
 const a=sound.el
 if(!live)all('#track button').forEach((b,i)=>b.style.setProperty('--at',(i<index?100:i===index&&a&&a.duration?100*a.currentTime/a.duration:0)+'%'))
}
function resetPreview(){
 stamp++;playing=false
 if(sound.el){sound.el.ontimeupdate=null;sound.el.onended=null;sound.el.pause();sound.el.removeAttribute('src');sound.el.load()}
}
async function preview(){
 if(live)return
 const turn=++stamp
 try{
   await sound.open()
   if(live||turn!==stamp)return
   let a=sound.el,k=Math.round(intensity(index)*.02)
   let name=voice+'-'+which()+'-'+k
   a.pause();a.src=EMBED?'data:audio/mpeg;base64,'+EMBED.files[name]:'bank/'+name+'.mp3'
   a.ontimeupdate=timeline
   a.onended=()=>{
      if(turn!==stamp)return
      if(index+1<count())jump(index+1)
      else{playing=false;display()}
   }
   playing=true;anchor=cfg.levels[k];display();sound.shape(actual,anchor)
   await a.play()
 }catch(e){if(turn===stamp){playing=false;display();notify('לא ניתן לנגן כאן. יש לפתוח את הקובץ בדפדפן.')}}
}
function jump(i){index=i%count();if(mode==='cast')voice=voices()[index];preview()}
function toggle(){
 if(live)return
 if(playing){playing=false;sound.el.pause();display();return}
 if(sound.el?.getAttribute('src')&&!sound.el.ended&&sound.el.currentTime>0){sound.el.play();playing=true;display();return}
 if(sound.el?.ended&&index===count()-1)index=0
 jump(index)
}
function choose(v){
 voice=v;put('chosen',cfg.voices[v]+'  ·  '+(voices().indexOf(v)+1)+' מתוך 15')
 all('#cast button').forEach(b=>press(b,b.dataset.voice===voice))
 if(live){config();return}
 if(mode==='cast')index=voices().indexOf(voice)
 preview()
}
function config(){
 const msg={type:'config',listenOnly:$('operation').value==='listen',v:voice,level,dynamic,style:$('style').value,address:$('address').value,language:$('language').value}
 if(role==='cloud'&&started){
   clearTimeout(cloudTimer)
   cloudTimer=setTimeout(()=>{if(started&&dc?.readyState==='open')dc.send(JSON.stringify({type:'session.instructions.append',delegation_id:null,event_id:crypto.randomUUID(),content:'For upcoming speech, set expressive intensity to '+level+' out of 100. '+(dynamic?'Adapt it naturally to the story, treating this as a ceiling.':'Keep the intensity consistent.')+' Do not mention these settings.'}))},350)
 }else if(ws?.readyState===1)send(msg)
}
function controls(){
 level=+$('level').value
 put('value',level+'%');$('level').style.setProperty('--lev',level+'%')
 $('auto').setAttribute('aria-checked',dynamic)
 put('autohelp',dynamic?'המחוון קובע את שיא ההבעה':'עוצמה קבועה לכל משפט')
 if(live){actual=level;config()}else display()
 sound.shape(actual,anchor)
}
function showCaptions(show){
 $('transcript').hidden=!show;$('settings').hidden=show
 put('heading',show?'תמלול השיחה':'בימוי קולי');put('switch',show?'בימוי קולי':'תמלול')
 if(show)$('captions').scrollTop=$('captions').scrollHeight
}
function write(role,text,preview=false){
 let b=el('p',$('captions'),role+(preview?' partial':''))
 const r={speaker:role==='you'?'אני':role==='read'?'הקראה':'Genie',text,time:new Date().toISOString(),node:b}
 if(!preview)records.push(r)
 el('small',b,null,r.speaker+'  ·  '+new Date().toLocaleTimeString('he-IL'))
 r.span=el('span',b,null,text);r.span.dir='auto';scroll();return r
}
function scroll(){const c=$('captions');c.scrollTop=c.scrollHeight}
function add(r,t){r.text+=t;r.span.textContent=r.text;scroll()}
function send(msg){
 if(ws?.readyState!==1)return
 if(ws.bufferedAmount>192000){notify('נוצר עיכוב בשמע. השיחה הופסקה כדי למנוע פיגור.');hang();return}
 ws.send(msg instanceof ArrayBuffer?msg:JSON.stringify(msg))
}
function onstate(type,m){
 if(type==='say'){if(current)current.lastStartedPhrase=m.n;status(cfg.voices[m.voice]+'  ·  '+m.level+'%');actual=m.level;line(m.text);anchor=m.level}
 if(type==='empty'&&finished)status(session?'מקשיב':'סיום ההקראה')
}
function receive(m){
 switch(m.type){
 case 'ready':config();break
 case 'speech':status(m.overlap?'מקשיב תוך כדי דיבור':'מקשיב');break
 case 'duck':sound.duck();break
 case 'restore':sound.restore();status(sound.sources.size?'ממשיך':$('operation').value==='listen'?'מתמלל':'מקשיב');break
 case 'partial':
    partial?.node.remove();partial=write('you',m.text,true);line(m.text);break
 case 'final':
    partial?.node.remove();partial=null
    if(!['echo','noise'].includes(m.action)&&m.text){write('you',m.text);line(m.text)}
    break
 case 'flush':
    if(current&&(sound.sources.size||!finished)){current.node.querySelector('small').textContent+=' · נקטע';current.interrupted=true}
    sound.flush();current=null;status(session?'מקשיב':'מוכן');break
 case 'begin':
    sound.start(m.id);finished=false;current=write(m.read?'read':'bot','');status(m.read?'מכין הקראה':'חושב');break
 case 'delta':if(m.id===sound.id&&current){add(current,m.text);if(!sound.sources.size)line(current.text.slice(-88))}break
 case 'phrase':sound.header(m);break
 case 'generated':finished=true;if(!sound.sources.size)status(session?'מקשיב':'מוכן');break
 case 'error':notify(m.text);status('לא הושלם');break
 }
}
async function local(){
 await sound.open()
 if(ws?.readyState===1)return
 if(!localReady)throw Error('לשיחה חיה צריך להפעיל את השרת המקומי שבערכה.')
 await new Promise((resolve,reject)=>{
   const socket=new WebSocket('ws://'+location.host+'/ws');socket.binaryType='arraybuffer';ws=socket
   const timer=setTimeout(()=>{socket.close();reject(Error('תם זמן החיבור'))},6000)
   socket.onmessage=e=>{
     if(socket!==ws)return
     if(typeof e.data!=='string'){sound.packet(e.data);return}
     const msg=JSON.parse(e.data)
     if(msg.type==='ready'){clearTimeout(timer);resolve()}
     receive(msg)
   }
   socket.onclose=()=>{
     clearTimeout(timer)
     if(socket!==ws)return
     ws=null;hang();reject(Error('השרת לא זמין או תפוס.'));notify('החיבור לשרת הסתיים')
   }
 })
}
function cloudEvent(m){
 if(m.type==='session.started'){started=true;config();status('מקשיב · GPT-Live-1.1');return}
 if(m.type==='session.closed'){hang();return}
 if(m.type==='error'){notify('התקבלה שגיאה משירות הקול');return}
 if(!['session.input_transcript.delta','session.output_transcript.delta'].includes(m.type))return
 const r=m.type.includes('input_')?'you':'bot',last=records.at(-1)
 const row=last?.kind===r&&m.start_ms-last.end_ms<1400?last:write(r,'')
 if(!row.parts){row.parts=[];row.start_ms=m.start_ms}
 row.kind=r;row.end_ms=m.end_ms;row.parts.push({start_ms:m.start_ms,end_ms:m.end_ms,delta:m.delta});add(row,m.delta)
 status(r==='you'?'מקשיב':$('apiVoice').value);line(row.text.slice(-94))
}
async function native(track,a){
 const pc=peer=new RTCPeerConnection()
 const el=remote=new Audio();el.autoplay=true;el.setAttribute('playsinline','')
 pc.ontrack=e=>{el.srcObject=e.streams[0]||new MediaStream([e.track]);el.play().catch(()=>notify('יש ללחוץ על העיגול להפעלת השמע'))}
 track.getTracks().forEach(t=>pc.addTrack(t,track))
 const pipe=dc=pc.createDataChannel('oai-events')
 pipe.onmessage=e=>{if(a===attempt)cloudEvent(JSON.parse(e.data))}
 pc.onconnectionstatechange=()=>{if(a===attempt&&['failed','closed'].includes(pc.connectionState))hang()}
 await pc.setLocalDescription(await pc.createOffer())
 if(pc.iceGatheringState!=='complete')await new Promise(r=>{pc.onicegatheringstatechange=()=>{if(pc.iceGatheringState==='complete')r()};setTimeout(r,3000)})
 if(a!==attempt)return
 const resp=await fetch('/api/live',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({sdp:pc.localDescription.sdp,voice:$('apiVoice').value,timing:$('timing').value}),signal:AbortSignal.timeout(32000)})
 if(!resp.ok)throw Error('החיבור נכשל. בדקו הרשאה וחיוב או נסו את הקול Marin בתזמון רגיל.')
 const data=await resp.json()
 if(a===attempt)await pc.setRemoteDescription({type:'answer',sdp:data.sdp})
}
function hang(){
 attempt++;clearTimeout(cloudTimer);session=false;started=false
 stream?.getTracks().forEach(t=>t.stop());stream=null
 const pipe=dc,pc=peer
 if(pipe?.readyState==='open'){
   pipe.onmessage=e=>{if(JSON.parse(e.data).type==='session.closed')pc?.close()}
   pipe.send(JSON.stringify({type:'session.close',event_id:crypto.randomUUID()}))
   setTimeout(()=>pc?.close(),2400)
 }else pc?.close()
 peer=null;dc=null
 if(remote){remote.pause();remote.srcObject=null;remote=null}
 if(ws){const old=ws;ws=null;old.close()}
 sound.unplug();partial?.node.remove();partial=null;current=null
 $('connect').classList.remove('on');put('connect','התחלת שיחה');$('engine').disabled=$('apiVoice').disabled=$('timing').disabled=false
 $('mute').disabled=true;$('mute').innerHTML=icon('mic')
 if(live){status('מוכן');line('על מה נדבר?')}
}
async function connect(){
 if(EMBED?.demos){await replay();return}
 if(session){hang();return}
 if(!localReady){$('info').showModal();return}
 const a=++attempt;session=true;$('engine').disabled=$('apiVoice').disabled=$('timing').disabled=true
 $('connect').classList.add('on');put('connect','סיום שיחה');status('מתחבר')
 try{
    const media=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true,channelCount:1},video:false})
    if(a!==attempt){media.getTracks().forEach(t=>t.stop());return}
    stream=media;media.getAudioTracks()[0].onended=()=>{if(a===attempt)hang()}
    if(role==='cloud'){await native(media,a)}
    else{await local();if(a!==attempt)return;await sound.listen(media);if(a!==attempt){sound.unplug();return}status('מקשיב')}
    if(a!==attempt)return
    $('mute').disabled=false;line('אני כאן. אפשר לדבר.');showCaptions(true)
 }catch(e){if(a===attempt){hang();notify(e.name==='NotAllowedError'?'נדרשת הרשאה למיקרופון':e.message||'אין גישה לקול')}}
}
function modeView(){
 const native=role==='cloud'&&live
 $('native').hidden=!native;$('styles').hidden=native;$('local').hidden=native
 $('compose').hidden=!live||native||!localReady
 $('stop').hidden=native||!localReady;$('mute').hidden=!localReady
 put('micnote',!localReady?'הקובץ העצמאי כולל את האולפן. לשיחה עם מיקרופון יש להפעיל את השרת שבערכה.':native?'המיקרופון נשלח ל־OpenAI. השימוש כרוך בחיוב API.':'השיחה עוברת דרך השרת במחשב שלך. המיקרופון נפתח רק בלחיצה על התחלת שיחה.')
 put('tip',live?(api?'ניתן לבחור במסלול מקומי או בענן.':'מנוע מקומי. חיבור OpenAI כבוי.'):'אולפן להאזנה · הביצוע מתחלף במשפט הבא. אפשר להפעיל מחדש כדי לשמוע את השינוי מיד.')
}
function view(on){
 if(on===live)return
 if(on||EMBED)resetPreview();else hang()
 live=on;press($('live'),on);press($('studio'),!on)
 $('track').hidden=on;$('listen').hidden=on;$('call').hidden=!on;$('more').hidden=!on;$('curve').hidden=on
 $('switch').hidden=!on;showCaptions(false)
 modeView()
 if(EMBED?.demos){
   $('recordings').hidden=$('cues').hidden=!on
   if(on){
     $('settings').hidden=$('switch').hidden=true
     put('heading','מה קורה בשיחה')
     $('orb').setAttribute('aria-label','השמעה או השהיה של בדיקת השיחה')
     fillDemo(clip);return
   }
 }
 if(on){
    status(localReady?'מוכן לשיחה':'מצב האזנה');line(localReady?'על מה נדבר?':'שיחה חיה עם Genie')
    put('connect',localReady?'התחלת שיחה':'איך מפעילים?');$('orb').setAttribute('aria-label','התחלת שיחה או סיום')
 }else display()
}
async function textInput(op){
 const t=$('draft').value.trim()
 if(!t||!localReady||role!=='local'||busy)return
 busy=true
 try{
   await local();if(!live)return
   if(op==='ask')write('you',t)
   send({type:op,text:t});$('draft').value='';showCaptions(true)
 }catch(e){notify(e.message)}finally{busy=false}
}
function animate(){
 const canvas=$('art'),ctx=canvas.getContext('2d'),motion=!matchMedia('(prefers-reduced-motion: reduce)').matches
 let prev=-1000,hue=0,amp=0,counter=0
 function paint(tm){
  requestAnimationFrame(paint)
  if(document.hidden||tm-prev<(motion?32:180))return
  prev=tm;counter++
  let w=canvas.clientWidth,h=canvas.clientHeight,ratio=Math.min(2,devicePixelRatio)
  if(!w||!h)return
  if(canvas.width!==Math.round(w*ratio)||canvas.height!==Math.round(h*ratio)){canvas.width=Math.round(w*ratio);canvas.height=Math.round(h*ratio)}
  ctx.setTransform(ratio,0,0,ratio,w*ratio/2,h*ratio/2)
  ctx.clearRect(-w/2,-h/2,w,h)
  const power=sound.rms()
  amp=.79*amp+.21*(power*.74+.28*actual/100)
  hue+=(voices().indexOf(voice)*9-hue)*.06
  const t=motion?tm*.00056:1.75
  const rad=Math.min(w*.32,h*.339)*(1+.11*amp)
  let glow=ctx.createRadialGradient(0,0,0,0,0,rad*1.55)
  glow.addColorStop(0,'#0b1a2e30');glow.addColorStop(.52,'hsla('+(211+hue)+',78%,54%,.21)');glow.addColorStop(1,'#14142900')
  ctx.fillStyle=glow;ctx.fillRect(-w/2,-h/2,w,h)
  ctx.globalCompositeOperation='lighter'
  const steps=134
  let grd=ctx.createLinearGradient(-rad,-rad*.3,rad,rad*.65)
  for(const [at,c] of [[0,164],[.29,191],[.58,224],[.8,265],[1,311]])grd.addColorStop(at,'hsl('+((c+hue*.56)%360)+',87%,69%)')
  ctx.strokeStyle=grd
  for(let j=0;j<68;j++){
   const f=j/67,k=f*6.283,phase=2.4*f+t*.76
   ctx.lineWidth=(.43+.21*Math.cos(k*3))*(1+amp*.45)
   ctx.globalAlpha=.18+.17*(1+Math.cos(k*2+t))*.5
   ctx.beginPath()
   for(let i=0;i<=steps;i++){
    const a=i*2*Math.PI/steps
    const r=rad*(.81+.155*Math.sin(3*a+phase)+(.095+.10*amp)*Math.sin(2*a-k+t)+.063*Math.cos(4*a+phase*3)+.031*Math.sin(7*a+k-t))
    const x=Math.cos(a)*r+rad*.131*Math.sin(phase+a),y=Math.sin(a)*r+rad*.11*Math.sin(k+2*a+t*.86)
    if(!i)ctx.moveTo(x,y);else ctx.lineTo(x,y)
   }
   ctx.closePath();ctx.stroke()
  }
  ctx.globalCompositeOperation='source-over';ctx.globalAlpha=1
  if(counter%4===0)timeline()
 }
 requestAnimationFrame(paint)
}
async function setup(){
 cfg=EMBED||await (await fetch('/bank.json')).json()
 if(!EMBED){
   try{const data=await (await fetch('/status')).json();localReady=data.ready;api=data.cloud;for(const x of data.voices||['marin'])$('apiVoice').add(new Option(x[0].toUpperCase()+x.slice(1),x))}catch{}
 }
 if(EMBED?.demos)put('live','הדגמות')
 $('cloud').disabled=!api
 put('badge',localReady?'שרת מקומי מחובר':'אולפן עצמאי')
 $('badge').classList.toggle('online',localReady)
 for(const [i,[v,name]] of Object.entries(Object.entries(cfg.voices))){
   const b=el('button',$('cast'),'',name);b.dataset.voice=v;b.onclick=()=>choose(v)
   b.style.setProperty('--chip','linear-gradient(130deg,hsl('+(163+i*5)+',90%,80%),hsl('+(220+i*9)+',92%,68%))')
 }
 $('go').onclick=toggle;$('restart').onclick=()=>jump(0);$('skip').onclick=()=>jump(index+1)
 $('orb').onclick=()=>{if(!live)toggle();else if(remote?.paused)remote.play();else connect()}
 $('help').onclick=()=>$('info').showModal();$('close').onclick=()=>$('info').close()
 all('#cases button').forEach(b=>b.onclick=()=>{mode=b.dataset.case;jump(0)})
 $('level').oninput=controls;$('auto').onclick=()=>{dynamic=!dynamic;controls()}
 $('switch').onclick=()=>showCaptions($('transcript').hidden)
 $('studio').onclick=()=>view(false);$('live').onclick=()=>view(true)
 $('engine').onchange=()=>{hang();role=$('engine').value;modeView()}
 $('operation').onchange=()=>{if($('operation').value==='listen'){sound.flush();send({type:'stop'})}config();status($('operation').value==='listen'?'תמלול בלבד':'שיחה דו־כיוונית')}
 for(const k of ['style','language','address'])$(k).onchange=config
 $('connect').onclick=connect
 $('mute').onclick=()=>{
   sound.muted=!sound.muted;stream?.getAudioTracks().forEach(t=>t.enabled=!sound.muted)
   $('mute').innerHTML=icon(sound.muted?'muted':'mic');press($('mute'),sound.muted)
   $('mute').setAttribute('aria-label',sound.muted?'ביטול השתקה':'השתקת המיקרופון')
   status(sound.muted?'המיקרופון מושתק':'מקשיב')
 }
 $('stop').onclick=()=>{sound.flush();send({type:'stop'})}
 $('export').onclick=()=>{
   const a=document.createElement('a')
   a.href=URL.createObjectURL(new Blob([JSON.stringify(records.map(({node,span,...r})=>r),null,2)],{type:'application/json'}))
   a.download='Genie-transcript.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)
 }
 $('clear').onclick=()=>{if(live&&role==='cloud')hang();records=[];partial=current=null;$('captions').replaceChildren();line('על מה נדבר?');send({type:'reset'})}
 $('ask').onclick=()=>textInput('ask');$('say').onclick=()=>textInput('read')
 $('draft').onkeydown=e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();textInput('ask')}}
 $('switch').hidden=true;modeView();controls();animate()
 window.addEventListener('pagehide',()=>{resetPreview();hang()})
}
setup().catch(e=>{status('האולפן לא נטען');line('יש לפתוח את הגרסה העצמאית או להפעיל את השרת המקומי.');console.error(e)})
