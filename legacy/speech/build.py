"""Build the self-contained listening room. Usage: python build.py PRIVATE_DIR out.html"""
import sys, json, subprocess, base64, io, wave, array, math
from pathlib import Path

ROOT = Path(sys.argv[1])
OUT = Path(sys.argv[2])
NEU = 'NeuTTS Mini 1'
BLUE = 'BlueV3'
def take(name):
    return json.loads((ROOT / (name+'.json')).read_text(encoding='utf8'))

def audio(name):
    path=ROOT / (name+'.wav')
    # Keep uncompressed PCM; remove ancillary chunks and filenames from embedded audio.
    probe=json.loads(subprocess.check_output(['ffprobe','-v','error','-select_streams','a:0','-show_entries','stream=channels,sample_rate','-of','json',str(path)]))['streams'][0]
    ch=int(probe['channels'])
    rate=int(probe['sample_rate'])
    pcm=subprocess.check_output(['ffmpeg','-nostdin','-v','error','-xerror','-i',str(path),'-map','0:a:0','-f','s16le','-'])
    duration=len(pcm)/(2*ch*rate)
    if not duration or ch not in (1,2):
        raise ValueError(path)
    buf=io.BytesIO()
    with wave.open(buf,'wb') as out:
        out.setnchannels(ch)
        out.setsampwidth(2)
        out.setframerate(rate)
        out.writeframes(pcm)
    a=array.array('h',pcm)
    if sys.byteorder!='little': a.byteswap()
    levels=[]
    for k in range(460):
        start=k*len(a)//460
        end=(k+1)*len(a)//460
        frag=a[start:end]
        levels.append(math.sqrt(sum(i*i for i in frag)/len(frag)))
    max_level=max(levels)
    if max_level<10: raise ValueError('Silent audio '+name)
    return dict(src=base64.b64encode(buf.getvalue()).decode('ascii'),time=duration,
                bars=[round(255*(x/max_level)**.65) for x in levels],rate=rate,channels=ch)

tracks=[]
def add(name,title,lang,voice,engine,parts=None):
    script=[take(n)['text'] for n in (parts or [name])]
    tracks.append(dict(title=title,lang=lang,voice=voice,engine=engine,script=script,
                       name=name.split('/')[-1],**audio(name)))

add('masters/Atlas','Atlas','English','Oscar & Amelia',NEU,['takes/atlas-42','takes/control-42','takes/camera-42'])
add('masters/Shell-EN','The Shell','English','Amelia',NEU,['takes/ocean-42','takes/desk-42'])
add('masters/Shell-HE','הצדף','Hebrew','Noa',BLUE,['cycles/noa-sea','cycles/noa-desk'])
for file,title in [('paris','Paris, 1998'),('berlin','Berlin, 2003'),('ocean','The Ocean'),('years','In My Pocket'),('years2','In My Pocket')]:
    name='takes/'+file+'-42'
    meta=take(name)
    add(name,title,meta['language'],meta['voice'],NEU)
for file,title,lang in [('noa-en','The Ocean','English'),('noa-sea','הים','Hebrew'),('he-11','ד״ר לוי','Hebrew'),('new-11','דוקטור לוי','Hebrew'),('he-12','Zoom','Hebrew'),('new-12','זום','Hebrew')]:
    add('cycles/'+file,title,lang,'Noa',BLUE)

tracks.append(dict(title="Hebrew experiment",lang="Italian",voice="Giulia · Phonetic input",engine=NEU,script=["Target · שלום, אני נועה. היום נצא למסע קטן בזמן.",take("bridge/bridge-it-42")["text"],"An Italian preset reads a manual approximation. No native Hebrew support."],name="Mini-phonetic-test",**audio("bridge/bridge-it-42")))
tracks.append(dict(title="מסע בזמן",lang="Hebrew",voice="Noa",engine=BLUE,script=["שלום, אני נועה. היום נצא למסע קטן בזמן."],name="Noa-Hebrew",**audio("validation/noa")))
for num,title in [('20','המלח'),('23','מפתחות ודלתות'),('27','תל אביב')]:
    for folder in ('reserve','retest'):
        record=next(r for r in (json.loads(l) for l in (ROOT/'validation'/folder/'observations.jsonl').read_text().splitlines()) if r['id']==num)
        caption='Before' if folder=='reserve' else 'After'
        tracks.append(dict(title=title,lang='Hebrew',voice="Noa · "+caption,engine=BLUE,script=[record['input'],record['spoken'] if record['spoken']!=record['input'] else ("מֶלַח" if folder=='reserve' else "מַלָּח")],name='HE-'+num+'-'+caption,**audio('validation/'+folder+'/he-'+num)))
PAGE=r'''<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; media-src data: blob:; connect-src 'none'">
<title>Genie · Voice Lab</title>
<style>
:root{color-scheme:dark;--ink:#f6f5fc;--muted:#abb0c4;--line:#ffffff1a;--ice:#b6f6ef;--panel:#15161e;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Arial,sans-serif}
*{box-sizing:border-box}body{margin:0;background:radial-gradient(110% 85% at 16% 5%,#161b29,transparent 66%),#090a0f;min-height:100vh;color:var(--ink);-webkit-font-smoothing:antialiased}main{width:min(1130px,92%);margin:auto;padding:0 0 30px}
button,a{color:inherit;font:inherit;background:none;border:none;padding:0;cursor:pointer;-webkit-tap-highlight-color:transparent;touch-action:manipulation;text-decoration:none}
button:focus-visible,a:focus-visible,summary:focus-visible,.wave:focus-within{outline:2px solid var(--ice);outline-offset:3px}button:active,a:active{transform:scale(.97)}
svg{display:block;flex:none}header,.flex,.meta,.timing,nav,.item,.pair{display:flex;align-items:center}
header{padding:30px 0 24px;gap:11px;letter-spacing:-.03em;font-size:19px}header strong{font-weight:600}header .slash{color:#737d96;font-weight:200;margin:0 2px}header small{margin-left:auto;display:flex;align-items:center;gap:7px;color:var(--muted);font-size:12px;letter-spacing:0}
.grid{display:grid;grid-template-columns:1.26fr 1fr;gap:clamp(30px,5.4vw,72px);align-items:start}
.deck{padding:clamp(24px,3.2vw,42px);border:1px solid #ffffff26;border-radius:26px;background:linear-gradient(135deg,#2e394d5e,transparent 63%),linear-gradient(180deg,#10121d,#11111a);position:relative;overflow:hidden;isolation:isolate;box-shadow:0 22px 60px #0003}
#silk{position:absolute;pointer-events:none;width:100%;height:62%;top:-4%;left:0;z-index:-1;mask-image:linear-gradient(100deg,#0001,#0003 35%,#000 72%);opacity:.94}
.label,.timer,.time,.index,.trackno,.tiny{font:12px/1.3 ui-monospace,SFMono-Regular,Consolas,monospace;font-variant-numeric:tabular-nums}
.label,.tiny{color:var(--ice);letter-spacing:.13em;text-transform:uppercase;font-size:11px}
h1{font:normal clamp(54px,6.1vw,80px)/1.04 Georgia,"Times New Roman",serif;letter-spacing:-.056em;margin:56px 0 13px;overflow-wrap:anywhere;width:fit-content;max-width:100%;text-shadow:0 0 25px #10111e}
h1[lang=he]{font-family:Arial,sans-serif;letter-spacing:-.04em}
.meta{font-size:15px;gap:8px;flex-wrap:wrap}.sub{font-size:13px;color:var(--muted);margin-top:7px}.sep{color:#8994ab}
.wave{height:105px;position:relative;margin:32px 0 0;touch-action:none}
canvas{width:100%;height:100%;display:block}input[type=range]{position:absolute;inset:0;width:100%;height:100%;opacity:0;margin:0;touch-action:none;cursor:ew-resize}
.timing{justify-content:space-between;color:var(--muted);padding:5px 0 0}.timer{color:var(--ice)}
.controls{display:grid;grid-template-columns:1fr auto auto auto 1fr;align-items:center;margin-top:12px;column-gap:clamp(8px,1.6vw,25px)}
.controls>*{min-width:44px;height:44px;display:grid;place-items:center;justify-self:start;border-radius:50%;transition:background .15s}.controls>*:last-child{justify-self:end}.dim{color:var(--muted)}
#play{background:#f1f8ff;color:#121524;width:70px;height:70px;box-shadow:0 5px 29px #c7fbff22}
#loop[aria-pressed=true]{background:#b6f6ef18;color:var(--ice)}
#warn{color:#ffdcc7;font-size:13px}
details{padding:0 5px;margin-top:20px}summary{cursor:pointer;color:#d8deec;font-size:14px;font-weight:500;list-style:none;display:flex;align-items:center;justify-content:space-between;min-height:40px}summary::-webkit-details-marker{display:none}summary::after{content:'+';font-size:21px;color:var(--muted)}details[open] summary::after{content:'−'}#words p{font:normal 19px/1.5 Georgia,serif;color:#d3d6e2;margin:5px 0 14px}#words[lang=he] p{font-family:Arial,sans-serif}#detail{font-size:13px;line-height:1.6;color:var(--muted);padding-bottom:8px}
aside{min-width:0}nav{border-bottom:1px solid var(--line);gap:28px}nav button{color:var(--muted);font-size:15px;font-weight:500;min-height:51px;position:relative}nav button[aria-pressed=true]{color:var(--ink)}nav button[aria-pressed=true]::after{position:absolute;content:"";height:2px;background:var(--ice);inset:auto 0 -1px}
.item{width:100%;gap:15px;min-height:73px;padding:12px 12px;text-align:left;border-radius:13px;margin:4px 0}
.item[aria-pressed=true]{background:linear-gradient(110deg,#95ddd619,#9284f016);box-shadow:inset 0 0 0 1px #a8dadd23}
.index{width:26px;color:#969eb3;display:flex;align-items:center;justify-content:center}.item[aria-pressed=true] .index,.item[aria-pressed=true] .time{color:var(--ice)}
.name{font-size:16px;letter-spacing:-.01em;line-height:1.3}.name small{display:block;font:normal 13px/1.3 -apple-system,BlinkMacSystemFont,"Segoe UI",Arial,sans-serif;color:var(--muted);margin-top:4px;letter-spacing:0}
.time{color:var(--muted);margin-left:auto}.hint{color:var(--muted);font-size:14px;line-height:1.55;max-width:51ch;margin:18px 0 16px}
.pair{gap:10px;margin:7px 0 19px}.choice,.both{height:45px;border:1px solid var(--line);border-radius:10px;background:#ffffff06;display:flex;align-items:center;justify-content:center;gap:7px;font-size:14px}.choice{flex:1}.both{padding:0 12px;color:var(--muted)}.choice[aria-pressed=true],.both[aria-pressed=true]{color:var(--ice);background:#93ede416;border-color:#b6f6ef4d}.pairtitle{font-size:14px;color:#e4e4ee;margin:0 0 2px}.tiny{font-size:10px}
footer{border-top:1px solid var(--line);margin:28px 0 0;padding-top:18px;display:flex;gap:20px;justify-content:space-between;color:var(--muted);font-size:12px;line-height:1.6}
@media(hover:hover){.item:hover,.controls>*:hover,.choice:hover,.both:hover{background-color:#ffffff0d;color:white}#play:hover{background:var(--ice)}nav button:hover{color:white}}
@media(max-width:830px){main{width:min(92%,610px)}header{padding:19px 0}.grid{grid-template-columns:1fr;gap:10px}.deck{padding:24px 24px 20px;border-radius:21px}h1{margin-top:41px}.wave{height:79px;margin-top:22px}.controls{margin-top:8px;column-gap:16px}#play{width:60px;height:60px}details{margin-top:7px}.item{min-height:62px;padding:9px 10px}.hint{margin:13px 0}footer{display:block}footer div+div{margin-top:5px}}
@media(max-width:440px){header{font-size:17px;gap:8px}header small{font-size:11px}.deck{padding:21px 19px 17px}h1{font-size:clamp(40px,12.2vw,53px);margin:32px 0 10px}.meta{font-size:14px}.wave{height:73px;margin-top:19px}.controls{column-gap:5px}.name{font-size:15px}.name small{font-size:12px}.item{gap:9px}.pair{gap:6px}.choice,.both{font-size:13px}.both{padding:0 9px}.sub{font-size:12px}nav{justify-content:space-between;gap:0}.tiny{font-size:9px}}
</style></head><body>
<main>
<header>
<svg width="30" height="30" viewBox="0 0 32 32" fill="none" aria-hidden="true"><defs><linearGradient id="opal" x2="1" y2="1"><stop stop-color="#acfeee"/><stop offset=".52" stop-color="#9dcaff"/><stop offset="1" stop-color="#e7aef9"/></linearGradient></defs><g stroke="url(#opal)" stroke-width="2.2" stroke-linecap="round"><path d="M3 13v6m5-10v14m5-19v24m5-18v12m5-14v16m5-11v6"/></g></svg><strong>Genie</strong><span class="slash">/</span>Voice Lab<small id="total"></small></header>
<div class="grid">
<section aria-label="Now playing"><div class="deck">
<svg id="silk" viewBox="0 0 600 330" preserveAspectRatio="none" aria-hidden="true"><defs>
<linearGradient id="edge" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#5a5acc"/><stop offset=".32" stop-color="#748ce7"/><stop offset=".53" stop-color="#dda7ff"/><stop offset=".7" stop-color="#b4ebff"/><stop offset=".86" stop-color="#74ffe7"/><stop offset="1" stop-color="#626ed7"/></linearGradient>
<radialGradient id="bloom"><stop stop-color="#7583ce" stop-opacity=".25"/><stop offset="1" stop-color="#8f7fea" stop-opacity="0"/></radialGradient></defs><ellipse fill="url(#bloom)" cx="476" cy="162" rx="252" ry="168"/><g id="threads" fill="none" stroke="url(#edge)"></g></svg>
<div id="label" class="label"></div><div aria-live="polite"><h1 id="title" dir="auto"></h1><div class="meta"><span id="voice"></span><span class="sep">·</span><span id="lang"></span></div><div id="model" class="sub"></div></div>
<div class="wave"><canvas id="trace" aria-hidden="true"></canvas><input type="range" id="seek" min="0" step=".01" value="0" aria-label="Seek in recording"></div>
<div class="timing"><span class="timer" id="clock">0:00</span><span id="end" class="time"></span></div>
<div class="controls">
<button id="loop" class="dim" aria-label="Repeat recording" aria-pressed="false" title="Repeat recording"></button>
<button id="prev" aria-label="Previous recording" title="Previous"></button>
<button id="play" aria-label="Play"></button>
<button id="next" aria-label="Next recording" title="Next"></button>
<a id="save" class="dim" aria-label="Save WAV" title="Save WAV" download></a></div>
<div id="warn" role="alert"></div></div>
<details><summary>Script & recording details</summary><div id="words" dir="auto"></div><div id="detail"></div></details></section>
<aside><nav aria-label="Browse recordings"></nav><div id="list"></div></aside>
</div>
<footer><div>Synthetic speech · Offline playback<br>BlueV3 styles from LibriTTS-R (CC BY 4.0)<br>Mini voices from Common Voice and FLEURS</div><div>NeuTTS Mini 1 · Hosted generation<br>BlueV3 · Local generation</div></footer>
</main>
<audio id="sound" preload="metadata" playsinline></audio>
<script>
const tracks=DATA_HERE;
const $=id=>document.getElementById(id),audio=$('sound'),seek=$('seek'),canvas=$('trace'),ctx=canvas.getContext('2d');
const icons={play:'<path fill="currentColor" stroke="none" d="M6 3.8Q6 2 7.7 3L21 11q1.6 1 0 2L7.7 21Q6 22 6 20.2Z"/>',pause:'<path d="M8 5v14M16 5v14" stroke-width="4"/>',prev:'<path d="M5 5v14M19 5 9 12l10 7Z" fill="currentColor"/>',next:'<path d="M19 5v14M5 5l10 7-10 7Z" fill="currentColor"/>',loop:'<path d="m15 2 4 4-4 4M19 6H7a4 4 0 0 0-4 4v2m6 10-4-4 4-4m-4 4h12a4 4 0 0 0 4-4v-2"/>',save:'<path d="M12 3v12m-5-5 5 5 5-5M4 16v3q0 2 2 2h12q2 0 2-2v-3"/>'};
function icon(key,s=20){return '<svg aria-hidden="true" width="'+s+'" height="'+s+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.75">'+icons[key]+'</svg>'}
for(const id of ['loop','save','prev','next'])$(id).innerHTML=icon(id);
const secs=x=>Math.floor(x/60)+':'+String(Math.floor(x%60)).padStart(2,'0'),pad=x=>String(x).padStart(2,'0');
const sections=['Scenes','Voices','Compare'],tabs=[[0,1,2],[3,4,5,6,7],[6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21]];
const pairs=[['In My Pocket · Same script',6,7,'Oscar','Amelia'],['Noa · Same voice',8,9,'English','עברית'],['Doctor · Hebrew abbreviation',10,11,'ד״ר','דוקטור'],['Zoom · Hebrew spelling',12,13,'Zoom','זום'],['Salt or sailor? · Context',16,17,'Before','After'],['Two keys · Grammatical gender',18,19,'Before','After'],['Tel Aviv · City abbreviation',20,21,'Before','After'],['Hebrew · Experimental vs native input',14,15,'Mini · Italian','Blue · עברית']];
const langs={English:'en',French:'fr',German:'de',Italian:'it',Hebrew:'he'};
let current=0,group=0,follow=-1,selectedPair=-1,raf=0,media='',sequence=0;
$('total').textContent=tracks.length+' recordings';
function silk(seed){
 let html='';
 for(let j=0;j<96;j++){
 const u=j/95,m=Math.cos(u*3.14+seed*.4),y=80+56*Math.sin(seed*.55);
 const d='M-25 '+(83+u*84)+' C216 '+(260-u*360)+' 250 '+(45+u*215)+' 390 '+(y+72*m)+' S517 '+(60+u*302)+' 660 '+(115-298*u);
 html+='<path d="'+d+'" stroke-width="'+(.52+.16*Math.cos(j))+'" opacity="'+(.2+.58*Math.pow(Math.sin(5*u+.6),6))+'"/>';
 }$('threads').innerHTML=html;
}
function draw(){
 const w=canvas.clientWidth,h=canvas.clientHeight,d=Math.min(devicePixelRatio||1,3);
 if(canvas.width!==Math.round(w*d)||canvas.height!==Math.round(h*d)){canvas.width=Math.round(w*d);canvas.height=Math.round(h*d)}
 ctx.setTransform(d,0,0,d,0,0);ctx.clearRect(0,0,w,h);
 const tr=tracks[current],p=Math.min(1,Math.max(0,audio.currentTime/tr.time)),v=tr.bars,n=Math.max(1,Math.floor(w/3.5)),pitch=w/n;
 const grad=ctx.createLinearGradient(0,0,w,0);grad.addColorStop(0,'#aff4e7');grad.addColorStop(.5,'#b6d8ff');grad.addColorStop(1,'#e9b7f8');
 ctx.lineCap='round';ctx.lineWidth=2.05;ctx.strokeStyle=grad;
 for(let j=0;j<n;j++){
  const x=(j+.5)*pitch;let out=0;
  for(let k=Math.floor(j*v.length/n);k<Math.floor((j+1)*v.length/n);k++)out=Math.max(out,v[k]);
  const z=Math.max(.45,out/255*(h/2-6));ctx.globalAlpha=x<=p*w?1:.45;ctx.beginPath();ctx.moveTo(x,h/2-z);ctx.lineTo(x,h/2+z);ctx.stroke();
 }
 ctx.globalAlpha=1;ctx.fillStyle='#f5fbff';ctx.fillRect(Math.max(0,Math.min(w-1.5,p*w)),0,1.5,h);
 seek.value=audio.currentTime;seek.setAttribute('aria-valuetext',secs(audio.currentTime)+' of '+secs(tr.time));$('clock').textContent=secs(audio.currentTime);
}
function update(){draw();if(!audio.paused)raf=requestAnimationFrame(update)}
function state(){
 const live=!audio.paused&&!audio.ended;
 $('play').innerHTML=icon(live?'pause':'play',25);$('play').setAttribute('aria-label',live?'Pause':'Play');
 document.querySelectorAll('[data-tr]').forEach(el=>{const i=Number(el.dataset.tr);el.setAttribute('aria-pressed',i===current);const glyph=el.querySelector('.glyph');if(glyph)glyph.innerHTML=icon(i===current&&live?'pause':'play',14)});
 document.querySelectorAll('.both').forEach((el,i)=>el.setAttribute('aria-pressed',i===selectedPair));
 cancelAnimationFrame(raf);update();
}
function run(){
 let id=++sequence;
 audio.play().catch(e=>{if(id===sequence&&e.name!=='AbortError')$('warn').textContent='Playback unavailable. Save the WAV using the download button.'})
}
function toggle(){if(audio.paused){if(audio.ended)audio.currentTime=0;run()}else audio.pause()}
function clearPair(){follow=-1;selectedPair=-1}
function select(i,start=true,paired=false){
 if(!paired)clearPair();
 sequence++;audio.pause();current=i;
 const tr=tracks[i],lang=langs[tr.lang];
 $('warn').textContent='';$('title').textContent=tr.title;$('title').lang=lang;$('voice').textContent=tr.voice;$('model').textContent=tr.engine+' · '+(i<3?'Sound design':'Voice only');$('lang').textContent=tr.lang;
 $('label').textContent=(i<3?'Scene':i<8?'Voice':'Study')+'  /  '+pad(i+1);
 $('words').replaceChildren();$('words').lang=lang;$('words').dir=lang==='he'?'rtl':'ltr';
 for(const line of tr.script){const p=document.createElement('p');p.textContent=line;$('words').append(p)}
 $('detail').textContent=tr.engine+' · '+(tr.engine==='BlueV3'?'Local':'Hosted')+' · '+tr.rate/1000+' kHz · '+(tr.channels===2?'Stereo':'Mono')+' · 16-bit WAV';
 const bin=atob(tr.src),bytes=new Uint8Array(bin.length);for(let j=0;j<bin.length;j++)bytes[j]=bin.charCodeAt(j);
 if(media)URL.revokeObjectURL(media);media=URL.createObjectURL(new Blob([bytes],{type:'audio/wav'}));audio.src=media;$('save').href=media;$('save').download=tr.name+'.wav';
 seek.max=tr.time;$('end').textContent=secs(Math.round(tr.time));silk(i);state();if(start)run();
}
function pick(i){if(current===i){clearPair();toggle();state()}else select(i)}
function button(label,cls,click,parent){const el=document.createElement('button');el.className=cls;el.textContent=label;el.onclick=click;parent.append(el);return el}
function show(g,initial=false){
 group=g;const nav=document.querySelector('nav');Array.from(nav.children).forEach((el,i)=>el.setAttribute('aria-pressed',g===i));
 const list=$('list');list.replaceChildren();const note=document.createElement('p');note.className='hint';note.textContent=['A radio exchange and two tellings of a childhood memory. Select a scene to listen.','Hear the voices on their own. Open the script to follow each reading.','Play a pair in sequence or select either take. The last pair uses Italian spelling to approximate Hebrew, then reads the Hebrew directly.'][g];list.append(note);
 if(g<2){
 for(const i of tabs[g]){
 const tr=tracks[i],el=button('','item',()=>pick(i),list);el.dataset.tr=i;
 el.innerHTML='<span class="index glyph"></span><span class="name"><bdi lang="'+langs[tr.lang]+'">'+tr.title+'</bdi><small>'+tr.voice+' · '+tr.lang+'</small></span><span class="time">'+secs(Math.round(tr.time))+'</span>';
 }
 }else pairs.forEach(([name,a,b,x,y],idx)=>{
 const title=document.createElement('div');title.className='pairtitle';title.textContent=name;list.append(title);
 const row=document.createElement('div');row.className='pair';list.append(row);
 for(const [i,l] of [[a,x],[b,y]]){const el=button('','choice',()=>pick(i),row);el.dataset.tr=i;el.setAttribute('aria-label',name+' '+l);el.innerHTML='<span class="glyph"></span><bdi>'+l+'</bdi>'}
 const both=button('A → B','both',()=>{if(selectedPair===idx){clearPair();audio.pause();state();return}loop(false);selectedPair=idx;follow=b;select(a,true,true)},row);both.setAttribute('aria-label','Play both takes of '+name);
 });
 if(initial)select(0,false);else state();
}
sections.forEach((s,g)=>button(s,'',()=>show(g),document.querySelector('nav')));
function loop(enabled){audio.loop=enabled;$('loop').setAttribute('aria-pressed',enabled)}
$('loop').onclick=()=>{clearPair();loop(!audio.loop);state()};
function step(k){const queue=tabs[group],i=queue.indexOf(current);select(queue[i===-1?(k===1?0:queue.length-1):(i+k+queue.length)%queue.length])}
$('prev').onclick=()=>step(-1);$('next').onclick=()=>step(1);$('play').onclick=toggle;
audio.onplay=state;audio.onpause=state;audio.onloadedmetadata=draw;audio.onseeked=draw;
audio.onended=()=>{if(follow>=0){const b=follow;follow=-1;select(b,true,true)}else{clearPair();state()}};
seek.oninput=()=>{audio.currentTime=Number(seek.value);draw()};
window.addEventListener('resize',draw);
document.addEventListener('keydown',e=>{if(e.target.closest('input,a,button,summary')||e.altKey||e.ctrlKey||e.metaKey)return;if(e.code==='Space'){e.preventDefault();toggle()}else if(['ArrowLeft','ArrowRight'].includes(e.code)){e.preventDefault();audio.currentTime=Math.max(0,Math.min(tracks[current].time,audio.currentTime+(e.code==='ArrowLeft'?-2:2)))}});
show(0,true);
</script></body></html>'''
OUT.write_text(PAGE.replace('DATA_HERE',json.dumps(tracks,ensure_ascii=False,separators=(',',':')).replace('<','\\u003c')),encoding='utf-8')
print(f'{OUT.name}: {len(tracks)} recordings, {sum(t["time"] for t in tracks):.2f}s, {OUT.stat().st_size:,} bytes')
