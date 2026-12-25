/* Audio transport controller. No account key, no logging or transcript storage. */
;(()=>{
'use strict'
const limits={ice:10000,answer:31000,setup:19000,shutdown:15000}
const uuid=()=>crypto.randomUUID()
const errors={credentials:'יש לעדכן את הרשאת השרת ל־OpenAI.',access:'אין בחשבון גישה למודל השיחה.',origin:'יש לפתוח את האתר בחלון נפרד באותו חשבון.',private:'נדרשת כניסה מחדש לאתר.',billing:'שירות החיוב של ה־API אינו זמין.',wait:'נסו שוב בעוד כמה שניות.',setup:'חיבור OpenAI טרם הוגדר.',capacity:'שירות הקול עמוס או שמכסת השימוש נוצלה.',configuration:'הגדרת השיחה לא התקבלה. נסו את הקול Marin.',network:'החיבור לשירות הקול נכשל.',model:'דגם הקול אינו זמין בחשבון.',timeout:'תם זמן ההמתנה לשירות הקול.'}
class Cloud {
 constructor(ui,settings){this.ui=ui;this.p=settings;this.active=true;this.abort=new AbortController()}
 send(type,data={}){
   if(!this.started||this.pipe?.readyState!=='open')return
   const event_id=uuid()
   try{this.pipe.send(JSON.stringify({type,event_id,...data}));return event_id}catch{}
 }
 async connect(stream){
  const ui=this.ui,p=this.p
  const pc=this.pc=new RTCPeerConnection()
  const out=this.audio=new Audio()
  out.setAttribute('playsinline','');out.autoplay=true
  pc.ontrack=e=>{
   if(!this.active)return
   out.srcObject=e.streams?.[0]||new MediaStream([e.track])
   out.play()?.catch(()=>{if(this.active)ui.autoplay()})
  }
  stream.getAudioTracks().forEach(t=>pc.addTrack(t,stream))
  const pipe=this.pipe=pc.createDataChannel('oai-events')
  pipe.onmessage=e=>{try{this.message(JSON.parse(e.data))}catch{}}
  pipe.onclose=()=>{if(this.active)ui.fail('ערוץ השיחה נסגר.');this.release()}
  pc.onconnectionstatechange=()=>{
    clearTimeout(this.lost)
    if(!this.active)return
    if(['failed','closed'].includes(pc.connectionState))ui.fail('החיבור לשיחה נותק.')
    if(pc.connectionState==='disconnected')this.lost=setTimeout(()=>{if(this.active)ui.fail('החיבור לשיחה נותק.')},6500)
  }
  await pc.setLocalDescription(await pc.createOffer())
  if(!this.active)return
  if(pc.iceGatheringState!=='complete')await new Promise((ok,no)=>{
    let id
    const done=err=>{clearTimeout(id);pc.onicegatheringstatechange=null;this.endICE=null;err?no(err):ok()}
    this.endICE=()=>done()
    id=setTimeout(()=>done(Error('לא ניתן להקים חיבור שמע ברשת הזו.')),limits.ice)
    pc.onicegatheringstatechange=()=>{if(pc.iceGatheringState==='complete')done()}
  })
  if(!this.active)return
  ui.note('מתחבר ל־GPT-Live-1.1…')
  const timeout=setTimeout(()=>this.abort.abort(),limits.answer)
  try{
   const r=await fetch('/api/voice',{method:'POST',credentials:'same-origin',cache:'no-store',redirect:'error',
    signal:this.abort.signal,headers:{'content-type':'application/json','x-genie-start':'explicit-call'},
    body:JSON.stringify({sdp:pc.localDescription.sdp,voice:p.voice,timing:p.timing,level:p.level,dynamic:p.dynamic,address:p.address})})
   const data=await r.json()
   if(!this.active)return
   if(!r.ok||!data.sdp)throw Error(errors[data.error]||'שירות השיחה לא החזיר תשובה תקינה.')
   this.wait=setTimeout(()=>{if(this.active&&!this.started)ui.fail('שירות הקול לא אישר את תחילת השיחה.')},limits.setup)
   await pc.setRemoteDescription({type:'answer',sdp:data.sdp})
  }finally{clearTimeout(timeout)}
 }
 message(m){
  if(m.type==='session.closed'){if(this.active)this.ui.fail('השיחה הסתיימה.');this.release();return}
  if(!this.active)return
  if(m.type==='session.started'&&!this.started){
    this.started=true;clearTimeout(this.wait);this.ui.ready()
  }
  if(m.type==='error'){
    if(!this.started)this.ui.fail('השרת לא אישר את השיחה.')
    else this.ui.note('פעולת בקרה לא אושרה. אפשר לסיים את השיחה בכל רגע.')
  }
  if(m.type==='session.input_transcript.delta'||m.type==='session.output_transcript.delta'){
   if(typeof m.delta!=='string')return
   this.ui.cloudText(m.type.includes('.input_')?'me':'ai',m)
  }
 }
 setMute(b){/* Physical track.enabled is authoritative, including during setup. */
  if(!this.started)return
  this.send(b?'session.input_audio.mute':'session.input_audio.unmute')
 }
 express(level,dynamic){
   clearTimeout(this.emote)
   this.emote=setTimeout(()=>this.send('session.instructions.append',{delegation_id:null,content:'For upcoming speech use expressiveness '+level+'/100. '+(dynamic?'Adapt naturally, using it as a ceiling.':'Keep it steady.')+' Do not discuss the controls.'}),420)
 }
 interrupt(){
   this.send('session.instructions.append',{delegation_id:null,content:'The listener asks you to stop speaking now. Listen quietly for their next turn.'})
 }
 release(){
  clearTimeout(this.deadline);clearTimeout(this.wait);clearTimeout(this.lost)
  if(this.pipe){this.pipe.onclose=this.pipe.onmessage=null;this.pipe.close();this.pipe=null}
  if(this.pc){this.pc.onconnectionstatechange=this.pc.ontrack=null;this.pc.close();this.pc=null}
 }
 close(){
  if(!this.active)return
  this.active=false;this.abort.abort();this.endICE?.()
  clearTimeout(this.wait);clearTimeout(this.emote);clearTimeout(this.lost)
  if(this.audio){this.audio.pause();this.audio.srcObject=null}
  if(this.send('session.close'))this.deadline=setTimeout(()=>this.release(),limits.shutdown)
  else this.release()
 }
}
const normalize=s=>s.toLowerCase().replace(/[\u0591-\u05c7]/g,'').replace(/[^\p{Letter}\p{Number}]+/gu,' ').trim()
// Never commit an acoustic trigger as an interruption on its own. Match text
// against recent TTS output and wait for a substantive phrase or explicit stop.
function intent(s,recent,overlap){
 const text=normalize(s)
 if(!text)return 'empty'
 const words=text.split(' '),ref=normalize(recent)
 if(ref&&(' '+ref+' ').includes(' '+text+' '))return 'echo'
 if(words.length>=3&&ref){
   const tokens=new Set(ref.split(' '))
   const pairs=words.slice(1).filter((w,i)=>(' '+ref+' ').includes(' '+words[i]+' '+w+' ')).length
   if(pairs/(words.length-1)>=.6&&words.filter(x=>tokens.has(x)).length/words.length>=.75)return 'echo'
 }
 if(overlap){
   const ack=x=>/^(?:(?:כן|אה|אהה|אהמ|טוב|וואו|נו|ברור|נכון|ממ|אוקיי|אוקי|בדיוק|יפה|סבבה|הבנתי|מעניין|יופי|הבנתי אותך|אני איתך|אני מבין|אני מבינה|אני מקשיב|אני מקשיבה|תמשיך|תמשיכי|תמשיכו|המשך|המשיכי|המשיכו|לך על זה|כן כן)(?: |$)){1,4}$/.test(x)||
      /^(?:כן |נו |אוקיי |אוקי |טוב )?(?:תמשיך|תמשיכי|המשך|המשיכי) (?:לדבר|לספר|בבקשה)$/.test(x)
   if(ack(text))return 'backchannel'
   // During simultaneous speech, a recognizable bit of playback can sit
   // either side of a short acknowledgement. Preserve questions and stops.
   if(ref&&words.length>=3&&!/(?:^| )(?:למה|מתי|איך|מי|איפה|כמה|האם|אל|לא|רגע|עצור|עצרי|תפסיקי?|חכה|חכי|תעצור|תעצרי|די|stop)(?: |$)/.test(text)){
     if(words[0].length>=3&&ref.startsWith(words[0]+' ')&&ack(words.slice(1).join(' ')))return 'backchannel'
     if(/[.?!…]+\s+/u.test(s)&&words.at(-1).length<=3)for(let i=1;i<=Math.min(4,words.length-4);i++){
       const edge=words.slice(i,-1).join(' ')
       if((' '+ref+' ').includes(' '+edge+' ')&&ack(words.slice(0,i).join(' ')))return 'backchannel'
     }
   }
 }
 if(/^(?:רגע|די|עצור|עצרי|תפסיקי?|חכה|חכי|תעצור|תעצרי|תעצרוי|תעצרו|תעצורו|שקט|עצירה|רק שניה|רק שנייה|מספיק|אל תמשיכי|אל תמשיך|stop)(?: (?:רגע|שנייה|שניה|בבקשה|חכי|חכה|אחת|לדבר|תעצור|תעצרי|לי|please)){0,3}$/.test(text))return 'stop'
 return 'reply'
}
// Clip a trailing playback phrase only when the recognizer marked a clause
// boundary. Single words and independent short stop requests are preserved.
function stripReturn(input,recent){
 if(!recent||!input)return input
 const ref=normalize(recent).split(' ')
 for(const part of input.matchAll(/[.?!…]+\s+/gu)){
   const cut=part.index+part[0].length
   const prefix=input.slice(0,cut).trim()
   if(normalize(prefix).split(' ').length<2)continue
   const tail=normalize(input.slice(cut)).split(' ')
   if(tail.length<2||tail.length>ref.length)continue
   const offset=ref.length-tail.length
   if(!tail.slice(0,-1).every((word,i)=>word===ref[offset+i]))continue
   const x=tail.at(-1),y=ref.at(-1)
   if(x===y||Math.min(x.length,y.length)>=5&&Math.abs(x.length-y.length)===1&&(y.startsWith(x)||x.startsWith(y)))return prefix
 }
 return input
}
function resample24(frame){
 const out=new Float32Array(320)
 for(let j=0,i=0;i<480;i+=3){out[j++]=(2*frame[i]+frame[i+1])/3;out[j++]=(frame[i+1]+2*frame[i+2])/3}
 return out
}
// Partial ASR is tentative. Do not submit this text to the model. A clear
// stop or at least two new words can yield the turn before endpointing.
function floorBid(raw,ref){
 const text=normalize(raw),kind=intent(raw,ref,true)
 if(kind==='stop')return !/^(רגע|שקט|די)$/.test(text)
 if(kind!=='reply')return false
 const words=text.split(' ')
 if(words.length<2||text.startsWith('אני ')&&words.length<3)return false
 if(/^(?:אה|אהה|נו|טוב|מעניין|וואו|תמשיך|תמשיכי|בדיוק|אוקי|אוקיי|נכון|ברור|כן)(?: |$)/.test(text)&&words.length<4)return false
 const known=new Set(normalize(ref).split(' '))
 const novel=words.filter(w=>w.length>=2&&!known.has(w))
 return novel.length>=2||novel.length===1&&/^(?:אבל |רגע )?(?:איך|למה|מתי|כמה|מה|מי|אפשר|איפה|האם|לא) /.test(text)
}
// A segment of recognized speech may only be a clause. Hold it in the live
// caption until a continuation, or a deadline measured on the capture clock.
// Enqueue deadline events in the same serial queue as ASR. A slow worker
// must not cut off a continuation that has already reached the microphone.
class TurnBoundary{
 constructor(mode='medium'){
  this.delay=({low:660,medium:440,high:300})[mode]||440
  this.normal=({low:980,medium:860,high:600})[mode]||860
  this.maxIdle=({low:1600,medium:1400,high:1080})[mode]||1400
  this.reset()
 }
 reset(){this.pending='';this.idle=-1;this.until=0}
 attach(ear,onExpire){
  ear.afterFrame=active=>{
    if(active){this.idle=-1;return}
    if(this.idle<0)return
    this.idle+=20
    if(this.idle===this.normal)onExpire(this.idle)
    if(this.idle>=this.maxIdle){this.idle=-1;onExpire(this.maxIdle)}
  }
 }
 end(){this.idle=this.delay}
 accept(raw,final,age=0){
  if(age){
   if(age<this.until)return {text:this.pending,final:false}
   const text=this.pending
   this.pending=''
   return {text,final:!!text}
  }
  if(!raw)return {text:this.pending,final:false}
  const text=this.pending?(this.pending+' '+raw):raw
  if(!final)return {text,final:false}
  const t=normalize(text)
  const hanging=/(?:^| )(ו|של|על|את|עם|או|וגם|אבל|ועוד|פחות|כפול|חלקי|מתוך|שבין|בין|אם|האם|מי|מהי|לפי|בגלל|לגבי|שאלתי|הבירה|בירת|לומר|כלומר|כמו|הייתי רוצה|אני רוצה|התכוונתי|מה זה|what is|what about|the|of|plus|minus)$/.test(t)
  const question=/^(?:אז |תגיד[י]? |רגע |עכשיו |ו)?(?:מה|מהי|מהו|מתי|איך|איפה|היכן|לאן|כמה|למה|מי|איזה|איזו|באיזו|באיזה|למי|האם|מדוע|what|which|who|when|where|why|how) /.test(t)||/\?$/.test(text)
  const short=/^(שלום|היי|הי|תודה|כן|לא|נכון|הבנתי|בסדר|תמשיך|תמשיכי|שוב|hi|yes|no|thanks)$/.test(t)
  if(text.length<200&&(hanging||!(question||short))){
   this.until=hanging?this.maxIdle:this.normal
   this.pending=text
   return {text,final:false}
  }
  this.pending=''
  return {text,final:true}
 }
}
class Ear{
 constructor(push,delay=700){
   this.push=push;this.delay=delay;this.filter=new Duplex(24000)
   this.reset()
 }
 reset(){this.ring=[];this.active=false;this.silence=0;this.count=0;this.buffer=[];this.filter.reset();this.recent=0;this.voice=0;this.lastNear=0}
 frame(pcm,reference){
   if(reference)this.filter.reference(reference)
   const m=this.filter.process(pcm,this.filter.tail>0)
   const x=resample24(m.clean)
   this.observe?.(m,x)
   let e=0
   for(const y of x)e+=y*y
   e/=x.length
   const strong=e>Math.max(3e-6,this.filter.noise*2.4)
   if(strong&&m.probability>.25)this.lastNear=performance.now()
   this.voice=strong?Math.min(8,this.voice+1):Math.max(0,this.voice-1)
   this.recent=m.speech?0:this.recent+1
   if(!this.active){
    this.ring.push(x)
    if(this.ring.length>40)this.ring.shift()
    if(!m.speech&&!(this.voice>=4&&m.probability>.15)){this.afterFrame?.(false);return}
    this.active=true;this.recent=0;this.buffer=this.ring;this.ring=[];this.count=0
   }else this.buffer.push(x)
   this.afterFrame?.(true)
   this.count++
   this.silence=m.speech||(strong&&this.recent<60)?0:this.silence+1
   const final=this.silence*20>=this.delay||this.count>=950
   if(this.buffer.length>=8||final){
    const out=new Float32Array(this.buffer.length*320)
    this.buffer.forEach((a,i)=>out.set(a,i*320));this.buffer=[]
    this.push(out,final)
   }
   if(final){this.active=false;this.silence=0}
 }
}

// Index of the first complete speech phrase, or -1 when more text is needed.
// Keep separator bytes in the emitted prefix so concatenating chunks is lossless.
function speechBreak(s,early=false){
 const stop=s.search(/[?!…\n]|(?<!\d)\.(?=\s|$)|(?<=\d)\.(?=\s)/u)
 if(stop>=0)return stop
 // A standalone introductory phrase, for example "באנגלית,", can be spoken
 // as soon as the comma arrives. Never split thousands, decimal values or times.
 for(const m of s.matchAll(/[,;:]/gu)){
  const head=s.slice(0,m.index).trim()
  if(head.length>=6&&/\p{L}["'״׳)]?$/u.test(head))return m.index
 }
 if(s.length>=20){
  const boundary=s.search(/ (?:אבל|ולכן|כדי|למרות|ואז|בגלל|כלומר|ואילו|מפני|כך ש|כי|שבו|שבה)(?=\s)/u)
  if(boundary>=14)return boundary
 }
 if(s.length>(early?33:48)){
  const space=s.lastIndexOf(' ')
  if(space>(early?21:30)&&!/(?: של| את| על| או| אל| אבל| כי| לא| עם| כל)$/u.test(s.slice(0,space)))return space
 }
 return -1
}

function systemPrompt(address){
 return ('אתה בינה מלאכותית, מדבר בלבד. אין לך גוף. אמור בכנות מה אינך יכול לדעת או לעשות. ענה במשפט אחד בעברית טבעית. '+({m:'פנה לגבר.',f:'פנה לאישה.',auto:''})[address]).trim()
}
class Local{
 constructor(ui,p,model,asr=globalThis.GenieASR){
  this.ui=ui;this.p=p;this.model=model;this.asr=asr;this.active=true
  this.history=[];this.serial=0;this.earSerial=0;this.lastSpeech=0;this.recent='';this.voicing=false
  this.tasks=Promise.resolve();this.previous=Promise.resolve()
  if(globalThis.GenieKnowledge)this.knowledge=new globalThis.GenieKnowledge.Session()
  this.ahead=null
 }
 async connect(stream,ctx,injected=null){
  this.ctx=ctx
  if(stream||injected){
   await ctx.audioWorklet.addModule('./call-mic.js')
   if(!this.active)return
   this.source=injected||ctx.createMediaStreamSource(stream)
   this.tap=new AudioWorkletNode(ctx,'live-input',{numberOfInputs:2,numberOfOutputs:1,channelCount:1,outputChannelCount:[1],channelCountMode:'explicit'})
   this.boundary=this.p.listenOnly?null:new TurnBoundary(this.p.timing)
   this.ear=new Ear((x,end)=>{if(end)this.boundary?.end();this.consume(x,end)},this.boundary?.delay??({low:880,medium:700,high:420})[this.p.timing])
   this.boundary?.attach(this.ear,age=>this.expire(age))
   this.ear.observe=(m,x)=>this.observe(m,x)
   this.tap.port.onmessage=e=>{
     if(!this.active||this.muted)return
     const ref=e.data.subarray(480)
     if(this.waitForAudio&&this.voicing&&ref.some(v=>Math.abs(v)>.004)){
       const {at,silence,id}=this.waitForAudio
       this.waitForAudio=null
       if(id===this.serial)this.ui.audible?.(performance.now()-at,silence)
     }
     this.ear.frame(e.data.subarray(0,480),ref)
   }
   this.source.connect(this.tap);this.tap.connect(ctx.destination)
   this.speaker=ctx.createGain()
   this.speaker.connect(ctx.destination);this.speaker.connect(this.tap,0,1)
  }
  this.ui.ready()
 }
 restoreSpeaker(){
   if(this.floor){
     this.floor.resume?.();this.floor=null
     this.speaker?.gain?.setTargetAtTime?.(1,this.ctx.currentTime,.055)
   }
   this.nearVotes=0;this.lead=[]
 }
 observe(m,x){
   // This hook runs on each capture frame, independent of transcription backlog.
   // Neural speech evidence only lowers the gain. Cancellation needs text.
   if(!this.active||this.muted||this.p.listenOnly||!this.usesAudio())return
   if(!this.busy){
     if(this.lead?.length||this.floor)this.restoreSpeaker()
     return
   }
   this.lead??=[]
   this.lead.push(x)
   if(this.lead.length>60)this.lead.shift()
   const likely=m.probability>.56
   this.nearVotes=Math.max(0,Math.min(8,(this.nearVotes||0)+(likely?m.probability:-.64)))
   if(!this.floor){
     if(!m.speech||this.nearVotes<2.55||this.cooldown>0){if(this.cooldown>0)this.cooldown--;return}
     this.floor={id:this.serial,count:0,quiet:0,ref:this.voicing?this.recent:''}
     const floor=this.floor
     floor.pass=new Promise(resolve=>{floor.resume=resolve})
     this.speaker?.gain?.setTargetAtTime?.(.22,this.ctx.currentTime,.019)
   }
   const a=this.floor
   a.count++
   if(likely)a.quiet=0
   else a.quiet++
   if((a.quiet>=23||a.count>85)&&(!a.between||a.count>120||a.quiet>55)){this.restoreSpeaker();this.cooldown=8;return}
   if(a.count===17||a.count===39&&a.quick)this.probeFloor(a)
 }
 async probeFloor(a){
   if(!this.asr?.probe||this.checking||this.probes>=2)return
   this.probes=(this.probes||0)+1
   const x=this.lead.slice(-Math.min(60,a.count+26)),pcm=new Float32Array(x.length*320)
   x.forEach((v,i)=>pcm.set(v,320*i))
   this.checking=true
   const start=performance.now()
   try{
     const raw=await this.asr.probe(pcm)
     if(!this.active||this.muted||a!==this.floor||a.id!==this.serial||!this.busy)return
     a.quick=performance.now()-start<380
     const kind=intent(raw,a.ref,true)
     if(kind==='backchannel'||kind==='echo'){
       // Avoid interpreting a second, clipped suffix of the very same
       // acknowledgement as a fresh request. Main recognition continues.
       if(kind==='backchannel')this.probes=2
       this.restoreSpeaker();this.cooldown=26
     }else if(floorBid(raw,a.ref))this.interrupt()
   }catch{}finally{this.checking=false}
 }
 expire(age){
  const job=this.earSerial
  this.tasks=this.tasks.then(()=>{
    if(!this.active||job!==this.earSerial||!this.boundary?.pending)return
    const phrase=this.boundary.accept('',true,age)
    if(phrase.final){this.ui.interim('');this.ask(phrase.text,true)}
  }).catch(()=>{if(this.active&&job===this.earSerial)this.ui.fail('השלמת התמלול נכשלה.')})
 }
 consume(x,end){
  const job=this.earSerial
  const heard=this.voicing||performance.now()-this.lastSpeech<1450&&this.lastSpeech>0
  if(heard)this.turnRef=this.recent
  if(this.voicing)this.overlap=true
  const overlapped=!!this.overlap||this.busy
  if(end){this.overlap=false;this.probes=0}
  const ref=this.turnRef||''
  if(end)this.turnRef=''
  this.tasks=this.tasks.then(async()=>{
    if(!this.active||job!==this.earSerial)return
    // Keep only a bounded current utterance in memory. The recognizer
    // returns a fresh final stream, so the retry cannot contaminate the next turn.
    const mayCheck=!this.p.listenOnly&&this.knowledge&&this.asr.transcribe&&x instanceof Float32Array
    if(mayCheck){
      this.turnSamples=(this.turnSamples||0)+x.length
      if(this.turnSamples<=96000)(this.frames??=[]).push(x)
      else this.frames=null
    }
    const frames=end&&mayCheck?this.frames:null
    if(end){this.frames=null;this.turnSamples=0}
    const result=await this.asr.feed(x,end)
    if(!this.active||job!==this.earSerial)return
    let raw=result.trim()
    if(frames?.length&&raw&&!this.boundary?.pending){
      const guess=this.knowledge.preview(raw)
      const stopCheck=overlapped&&/^(?:תע[א-ת]{2,5}|עצ[א-ת]{1,3}|תפס[א-ת]{1,4})(?: בבקשה| רגע)?$/u.test(normalize(raw))&&intent(raw,ref,true)==='reply'
      if(stopCheck||!overlapped&&guess?.kind==='clarify'&&guess.confirm){
        this.ui.interim(raw)
        const captured=new Float32Array(frames.reduce((n,a)=>n+a.length,0))
        let at=0
        for(const a of frames){captured.set(a,at);at+=a.length}
        const first=captured.findIndex(t=>Math.abs(t)>.004)
        const lead=first<0?0:Math.max(0,first-960)
        const audio=new Float32Array(5440+captured.length-lead)
        audio.set(captured.subarray(lead),5440)
        const other=await this.asr.transcribe(audio).catch(()=>'')
        if(!this.active||job!==this.earSerial)return
        const revised=this.knowledge.preview(other)
        if(stopCheck&&intent(other,ref,true)==='stop')raw=other.trim()
        else if(!stopCheck&&revised?.kind==='capital'&&revised.place===guess.confirm&&/(?:בירה|בירת)/u.test(other)){
          this.ui.note('השאלה זוהתה לאחר בדיקת שמע נוספת.')
          raw=other.trim()
        }
      }
    }
    const full=intent(raw,ref,overlapped)
    const s=!this.p.listenOnly&&end&&full==='reply'?stripReturn(raw,ref):raw
    const action=this.p.listenOnly?(s?'reply':'empty'):s===raw?full:intent(s,ref,overlapped)
    const phrase=this.boundary&&action==='reply'?this.boundary.accept(s,end):{text:s,final:end}
    if(end&&action==='stop'&&this.boundary)this.boundary.pending=''
    if(!phrase.final){
      if(action==='reply'||action==='stop')this.ui.interim(phrase.text)
      if(action==='reply'&&!this.busy&&!this.p.listenOnly)this.preview(phrase.text)
      if(this.busy&&(action==='stop'&&!/^רגע$/.test(normalize(s))||this.floor&&floorBid(s,ref)))this.interrupt()
      if(action==='backchannel'&&this.floor){this.restoreSpeaker();this.cooldown=26;this.probes=2}
      return
    }
    this.ui.interim('')
    this.restoreSpeaker()
    if(action==='stop'){this.interrupt();this.ui.turn('me',s);this.ui.note('עצרתי. אפשר להמשיך.');return}
    if(action==='reply'){if(this.p.listenOnly)this.ui.turn('me',phrase.text);else this.ask(phrase.text,true)}
  }).catch(()=>{if(this.active&&job===this.earSerial)this.ui.fail('התמלול במכשיר הופסק. אפשר לנסות להפעיל את השיחה מחדש.')})
 }
 setMute(b){
   this.restoreSpeaker();this.overlap=false;this.cooldown=0;this.probes=0
   this.frames=null;this.turnSamples=0;this.ahead=null;this.boundary?.reset();this.muted=b;this.turnRef='';this.earSerial++;this.ear?.reset()
   this.ui.interim('')
   this.tasks=this.tasks.then(()=>this.asr?.reset?.()).catch(()=>{})
 }
 express(level,dynamic){
   this.p.level=level;this.p.dynamic=dynamic
   if(this.playing)this.playing.playbackRate.setTargetAtTime(this.speed(),this.ctx.currentTime,.05)
 }
 speed(){
   const power=this.p.level*.01*(this.p.dynamic?(/[!?]/.test(this.segment)?1:.52):1)
   return .96+power*.095
 }
 usesAudio(){return this.p.deviceVoice==='neural'||this.p.deviceVoice?.startsWith('blue-')}
 // Only speculate for exact tool results. The final turn must independently
 // resolve to the same answer. No audio or transcript is emitted here.
 preview(text){
   if(!this.knowledge||this.p.deviceVoice!=='neural'||!this.active||text.length<6)return
   const answer=this.knowledge.preview(text)
   if(!answer||!['capital','math','language','currency','units','calendar','location','recall'].includes(answer.kind)||answer.text.length>42)return
   if(this.ahead&&performance.now()-this.ahead.at<1800)return
   this.ahead={at:performance.now(),text:answer.text,pcm:this.prepare(answer.text,this.serial)}
 }
 async prepare(text,id){
   if(id!==this.serial||!this.active||!/[א-תa-z0-9]/i.test(text))return null
   const raw=text.replace(/([0-9])\s*\+\s*(?=[0-9])/g,'$1 ועוד ').replace(/=/g,' שווה ')
   const spoken=globalThis.hebrewHints?.(raw,this.p.address)||raw
   try{
     if(this.p.deviceVoice==='neural')return await globalThis.GenieSpeak.synth(spoken)
     const digits='אפס אחת שתיים שלוש ארבע חמש שש שבע שמונה תשע עשר'.split(' ')
     const he=spoken.replace(/\d+/g,x=>' '+(digits[x]||Array.from(x,n=>digits[n]).join(' '))+' ').replace(/%/g,' אחוזים ')
     return await globalThis.GenieBlue.synth(he,this.p.deviceVoice.slice(5))
   }catch{return {error:true}}
 }
 async neural(text,id,prepared){
   const ctx=this.ctx
   try{
    const result=await (prepared||this.prepare(text,id))
    if(!result)return
    const {pcm,rate}=result
    // Don't start another sentence over a likely interruption. A brief
    // acknowledgement releases the hold and keeps the same queued audio.
    const floor=this.floor
    if(floor?.pass&&floor.id===id&&floor.count>=5){
       floor.between=true
       let timeout
       try{await Promise.race([floor.pass,new Promise(ok=>{timeout=setTimeout(ok,2100)})])}
       finally{clearTimeout(timeout)}
    }
    if(!this.active||id!==this.serial)return
    if(!pcm?.length)throw Error('empty')
    if(ctx.state!=='running')await ctx.resume()
    if(!this.active||id!==this.serial)return
    // Trim model padding, keeping a small lead before the first non-silent consonant.
    let first=0
    while(first<pcm.length&&Math.abs(pcm[first])<.0018)first++
    const start=Math.max(0,first-Math.round(rate*.018))
    const b=ctx.createBuffer(1,pcm.length-start,rate)
    b.getChannelData(0).set(pcm.subarray(start))
    const source=ctx.createBufferSource()
    this.segment=text;source.buffer=b;source.playbackRate.value=this.speed()
    source.connect(this.speaker||ctx.destination)
    await new Promise((ok,no)=>{
      let done=false
      const finish=err=>{
        if(done)return
        done=true;source.onended=null;source.disconnect()
        if(this.playing===source)this.playing=null
        if(id===this.serial){this.voicing=false;this.lastSpeech=performance.now();this.spoken=null}
        if(err)no(err);else ok()
      }
      this.playing=source
      this.spoken=()=>{try{source.stop()}catch{};finish()}
      source.onended=()=>finish()
      this.voicing=true;this.recent=(this.recent+' '+text).slice(-390)
      this.ui.activity('speak')
      try{
        source.start()
        this.onClip?.(text,id)
        this.firstMs??=performance.now()-this.requestAt
        this.rendered+=b.duration
        this.ui.measured?.(this.firstMs,this.rendered)
      }catch(e){finish(e)}
    })
   }catch{
     if(this.active&&id===this.serial)this.onClip?.(text,id)
     if(this.active&&id===this.serial)this.ui.note('יצירת הקול לא הצליחה. התשובה מוצגת בתמלול.')
   }
 }
 interrupt(){
   this.restoreSpeaker();this.cooldown=0;this.probes=0
   this.serial++
   this.waitForAudio=null;this.ahead=null;this.controller?.abort();this.controller=null
   this.model?.interrupt()
   this.busy=false
   this.spoken?.();this.spoken=null
   if(this.voicing){if(!this.usesAudio())globalThis.speechSynthesis?.cancel();this.lastSpeech=performance.now()}
   this.voicing=false
   if(this.active)this.ui.activity('listen')
 }
 say(s,id,prepared){
   if(!this.active||id!==this.serial||!s.trim())return Promise.resolve()
   if(this.p.deviceVoice==='silent')return Promise.resolve()
   if(this.usesAudio())return this.neural(s,id,prepared)
   const synth=globalThis.speechSynthesis,voices=synth?.getVoices()||[]
   const he=voices.filter(v=>/^(he|iw)([-_]|$)/i.test(v.lang))
   const v=he.find(x=>x.voiceURI===this.p.deviceVoice)||he.find(x=>x.localService)||he[0]
   if(!synth||!globalThis.SpeechSynthesisUtterance||(!v&&voices.length)){
     this.ui.note('אין קול עברי זמין במכשיר. התשובה מופיעה בתמלול.');return Promise.resolve()
   }
   const text=s.replace(/[*#_`~]+/g,'').trim()
   if(!text)return Promise.resolve()
   return new Promise(ok=>{
    const u=new SpeechSynthesisUtterance(globalThis.hebrewHints?.(text,this.p.address)||text)
    u.lang='he-IL';if(v)u.voice=v
    const power=this.p.level*.01*(this.p.dynamic?(/[!?]/.test(text)?1:.63):1)
    u.pitch=.97+power*.10;u.rate=.97+power*.075
    let alarm
    const finish=()=>{
      clearTimeout(alarm);u.onend=u.onerror=u.onstart=null
      if(id===this.serial){this.voicing=false;this.lastSpeech=performance.now();this.spoken=null}
      ok()
    }
    this.voicing=true;this.spoken=finish;this.recent=(this.recent+' '+text).slice(-390)
    this.ui.activity('speak')
    u.onend=finish
    u.onerror=()=>{if(id===this.serial)this.ui.note('הקול במכשיר לא פעל. אפשר לקרוא את התשובה או לבחור קול עברי אחר.');finish()}
    alarm=setTimeout(()=>{finish();synth.cancel()},Math.min(44000,7000+text.length*130))
    try{synth.speak(u)}catch{finish()}
   })
 }
 ask(s,fromMic=false){
  if(!this.active||!s.trim())return
  if(this.boundary)this.boundary.pending=''
  const ahead=this.ahead
  this.interrupt()
  const job=this.serial
  const ac=this.controller=new AbortController(),ui=this.ui
  this.requestAt=performance.now();this.firstMs=null;this.rendered=0
  const at=fromMic&&this.ear?.lastNear
  if(at&&this.requestAt-at<6000&&this.usesAudio())this.waitForAudio={at,silence:this.requestAt-at,id:job}
  const answer=this.knowledge?.reply(s)
  if(answer?.kind==='forget')this.history=[]
  this.busy=true;ui.turn('me',s);ui.route?.(answer?.kind||'model')
  ui.activity('think')
  const prompt=systemPrompt(this.p.address)
  const msgs=[{role:'system',content:prompt},...this.history,{role:'user',content:s}]
  let out='',pending='',row,voice=Promise.resolve(),slot=voice
  const syncCaptions=!!this.knowledge&&this.usesAudio()
  const show=delta=>{
    if(job!==this.serial||!delta)return
    if(!row)row=ui.turn('ai','')
    ui.append(row,delta)
  }
  this.onClip=(text,id)=>{if(syncCaptions&&id===job)show((row?' ':'')+text)}
  const enqueue=t=>{
    while(t.trim()){
      const n=t.length<=96?t.length:Math.max(60,t.lastIndexOf(' ',96))
      const chunk=t.slice(0,n).trim();t=t.slice(n)
      if(chunk){
        // Start synthesizing at most one phrase ahead of playback.
        const ready=ahead&&ahead.text===chunk&&performance.now()-ahead.at<4500
        const prepared=this.usesAudio()?(ready?ahead.pcm:slot.then(()=>this.prepare(chunk,job))):null
        slot=voice
        voice=voice.then(()=>this.say(chunk,job,prepared))
      }
    }
  }
  const generate=async()=>{
    if(job!==this.serial)return
    if(answer){
      out=answer.text
      if(!syncCaptions)show(out)
      // Start playing the first complete fact while the next is synthesized.
      for(const piece of out.split(/(?<=[.!?])\s+/u))enqueue(piece)
      return
    }
    await this.model.generate(msgs,delta=>{
       if(job!==this.serial||!delta)return
       if(!syncCaptions)show(delta)
       out+=delta;pending+=delta
       const mark=speechBreak(pending,!row)
       if(mark>=0||pending.length>96){
         const n=mark>=0?mark+1:Math.max(pending.lastIndexOf(' '),70)
         enqueue(pending.slice(0,n));pending=pending.slice(n)
       }
    },ac.signal)
  }
  // A completed local calculation must never wait on an aborted WASM prompt.
  this.previous=answer?Promise.resolve().then(generate):this.previous.catch(()=>{}).then(generate)
  this.previous.then(async()=>{
    if(job!==this.serial)return
    enqueue(pending);await voice
    if(job!==this.serial)return
    if(syncCaptions&&!row&&out.trim())show(out)
    if(out.trim())this.history=[...this.history,{role:'user',content:s},{role:'assistant',content:out.trim()}].slice(-24)
    else ui.note('לא התקבלה תשובה. נסו לנסח את השאלה מחדש.')
    this.busy=false;ui.activity('listen')
  }).catch(()=>{if(job===this.serial){this.interrupt();ui.note('יצירת התשובה הופסקה. נסו שאלה קצרה או מנוע אחר.')}})
 }
 close(){
  this.restoreSpeaker();this.active=false;this.frames=null;this.turnSamples=0;this.boundary?.reset();this.earSerial++
  this.interrupt()
  if(this.tap){this.tap.port.onmessage=null;this.tap.port.close();this.tap.disconnect()}
  this.speaker?.disconnect();this.source?.disconnect();this.ear?.reset();this.history=[];this.knowledge=null;this.onClip=null
  this.asr?.reset?.()?.catch?.(()=>{})
 }
}
globalThis.GenieCall={speechBreak,TurnBoundary,Cloud,Local,Ear,intent,resample24,systemPrompt,stripReturn}
})()
