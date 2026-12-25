"""Create a private self-contained Hebrew listening room from index.json and MP3s."""
import base64, json, subprocess, sys
from array import array
from pathlib import Path

def compile_audio(folder,masters):
    clips = json.loads((folder/"index.json").read_text(encoding="utf-8"))
    for name,title,detail in [('Between-Us','בינינו','נועה ואדם בשיחת טלפון קצרה.'),('Lecha-Lach','אותן מילים, שישה קולות','בכל זוג שומעים קודם פנייה לגבר ואחר כך פנייה לאישה.'),('Before-After','לפני ואחרי','בכל השוואה נשמעת קודם גרסת הבסיס, ואחריה הקריאה החדשה.')]:
        cues=json.loads((masters/(name+'.json')).read_text())
        for c in cues:
            key=c['key']
            if name=='Between-Us':
                c['line']=c['line'].replace('יש לך','יש לְךָ').replace('בשבילך','בִּשְׁבִילֵךְ')
            if name=='Lecha-Lach':
                c['speaker']+=' · '+('פנייה לגבר' if key.endswith('-m') else 'פנייה לאישה')
            if name=='Before-After':
                c['speaker']+=' · '+('גרסת בסיס' if key.endswith('-base') else 'גרסה חדשה')
        clips.append(dict(file=name+'.mp3',group='reels',title=title,detail=detail,text=title,voice='',target='',cues=cues))
    for row in clips:
        directory=masters if row['group']=='reels' else folder
        path = (directory / row["file"]).resolve()
        if not path.is_relative_to(directory.resolve()) or path.suffix.lower() != ".mp3":
            raise ValueError(path)
        sample = array('h')
        sample.frombytes(subprocess.check_output(['ffmpeg','-v','error','-xerror','-nostdin','-i',str(path),'-map','0:a:0','-ac','1','-ar','12000','-f','s16le','-']))
        if sys.byteorder!='little':sample.byteswap()
        n=len(sample)
        bins=[max(map(abs,sample[i*n//384:(i+1)*n//384])) for i in range(384)]
        if max(bins)<20:raise ValueError(path)
        row.update(seconds=n/12000, bars=[round(255*(v/max(bins))**.7) for v in bins],
                   data=base64.b64encode(path.read_bytes()).decode(),file=path.name)
    if not clips:raise ValueError("Empty collection")
    return clips

html=r'''<!doctype html>
<html lang="he" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; media-src blob: data:; connect-src 'none'">
<title>Genie • מעבדת הקול בעברית</title>
<style>
*{box-sizing:border-box;-webkit-tap-highlight-color:transparent}
:root{color-scheme:dark;--ink:#f4f6fe;--muted:#acb4c9;--line:#ffffff1c;--lit:#9ceadb;--soft:#9ceadb13;--violet:#d4bcff}
body{background:radial-gradient(ellipse 85% 490px at 75% 0,#151829,transparent),#090a0f;color:var(--ink);font:16px/1.5 Arial,"Noto Sans Hebrew",sans-serif;margin:0;min-height:100vh}
button,a,input{cursor:pointer;color:inherit;font:inherit;touch-action:manipulation}
button,a{display:flex;align-items:center;justify-content:center;gap:8px;background:none;border:0;padding:0;min-height:42px;border-radius:13px;text-decoration:none}
button:focus-visible,a:focus-visible,input:focus-visible,summary:focus-visible{outline:2px solid var(--lit);outline-offset:3px}
button:active,a:active{opacity:.75}
button:disabled{opacity:.35;cursor:default}
svg{display:block;flex:none}
main{max-width:1130px;padding:0 30px;margin:auto}
header,footer,.row,.controls,nav,.wordline,.meta{display:flex;align-items:center;justify-content:space-between}
header{height:86px;direction:ltr}
.logo{display:flex;align-items:center;font-size:19px;font-weight:700;letter-spacing:-.35px;gap:9px}
.logo i{font-size:16px;color:#9ca3bc;font-weight:400;font-style:normal;border-left:1px solid var(--line);padding-left:12px;margin-left:3px;letter-spacing:0}
header small{font-size:14px;color:#c6cce0}
nav{border-bottom:1px solid var(--line);margin-bottom:26px;justify-content:flex-start;gap:34px}
nav button{color:var(--muted);border-radius:0;border-bottom:2px solid transparent;font-weight:500;padding:0 5px 10px;font-size:17px}
nav button[aria-pressed=true]{border-color:var(--lit);color:var(--ink)}
.layout{display:grid;grid-template-columns:minmax(0,1.64fr) minmax(0,1fr);gap:34px;align-items:start}
.panel{position:relative;overflow:hidden;background:linear-gradient(162deg,#1a2030,#10111c 53%,#101117);border:1px solid #ffffff20;border-radius:27px;isolation:isolate;padding:25px 29px;box-shadow:0 15px 60px #0002}
#opal{position:absolute;width:100%;height:210px;top:0;left:0;z-index:-1;opacity:.73;pointer-events:none;mask-image:linear-gradient(#000 10%,transparent)}
.meta{align-items:center;direction:ltr;color:#c2c9de;letter-spacing:1.8px;font:12px monospace}
.meta strong{font:normal 14px Arial;letter-spacing:0;background:#111421bd;border-radius:40px;border:1px solid #ffffff25;padding:3px 11px;direction:rtl}
#sentence{font-size:clamp(26px,3.5vw,41px);font-weight:500;line-height:1.56;margin:16px 0 20px;text-wrap:balance;overflow-wrap:anywhere}
#sentence.medium{font-size:26px}#sentence.long{font-size:22px}
mark{color:var(--lit);background:none;font-weight:700}
#variants{display:flex;gap:9px}
#variants button{padding:11px 7px;flex:1;color:#c5c8d8;background:#0809144d;border:1px solid var(--line);font-size:16px}
#variants button[aria-pressed=true],.voice[aria-pressed=true],#repeat[aria-pressed=true]{border-color:#9ceadb78;color:var(--lit);background:var(--soft)}
#variants button:last-child[aria-pressed=true]{color:var(--violet);background:#cca3ff12;border-color:#cfb4ff80}
.alt mark{color:var(--violet)}
#pair{font-size:14px;color:#e5e5fd;width:100%;margin-top:5px}
#pair[aria-pressed=true]{color:var(--lit)}
#voices{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.voice{border:1px solid #ffffff25;color:#e0e3f3;border-radius:25px;min-height:38px;padding:4px 15px;font-size:15px}
#who{color:var(--muted);font-size:14px;margin-top:16px}
#who b{color:var(--ink);font-weight:500;margin-right:6px}
#who:not(:empty)+#voices:not(:empty){margin-top:8px}
#wave{height:74px;position:relative;direction:ltr;margin-top:11px}
#faint{opacity:.42}#needle{width:2px;height:100%;position:absolute;top:0;left:0;background:white;will-change:transform}canvas,#seek{position:absolute;inset:0;width:100%;height:100%;margin:0}
#seek{opacity:0;touch-action:pan-y;cursor:ew-resize}
#wave:focus-within{outline:1px solid #ffffff4f;border-radius:8px}
.row{direction:ltr;font:12px monospace;color:var(--muted)}
.controls{direction:ltr;justify-content:center;gap:17px;margin-top:3px}
.controls button,.controls a{width:44px;height:44px}
#play{height:60px;width:60px;background:var(--ink);color:#131620;border-radius:50%;box-shadow:0 0 22px #abc1ff18}
#save,#repeat{color:var(--muted)}
#save{margin-left:auto}#repeat{margin-right:auto}
#info{color:var(--muted);font-size:15px;padding:12px 7px}
#info:empty,#variants:empty,[hidden]{display:none!important}
#issue{color:#ffa5ab}
article,aside{min-width:0}aside{padding-top:3px}
#heading{font-size:21px;font-weight:600;margin:0 0 4px}
#hint{font-size:15px;color:var(--muted);margin:0 0 17px;text-wrap:pretty}
.entry{width:100%;min-height:61px;border:1px solid transparent;text-align:right;padding:9px 10px;gap:11px;justify-content:start;border-radius:15px;color:#e8e9f5}
.entry .index{font:12px monospace;direction:ltr;color:#8791af;min-width:25px;text-align:center}
.entry[aria-pressed=true]{background:linear-gradient(105deg,#a593ee14,#9ceadb11);border-color:#bbe8f02d}
.entry[aria-pressed=true] .index{color:var(--lit)}
.entry .name{flex:1;min-width:0;font-size:17px;font-weight:500}
.name small{display:block;font-weight:400;color:var(--muted);font-size:14px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:100%}
.entry svg{color:#99a4bc}
.entry[aria-pressed=true] svg{color:var(--lit)}
footer{margin:32px 0 0;padding:20px 0 35px;border-top:1px solid var(--line);font-size:13px;color:#98a1b8}
@media(hover:hover){button:hover,a:hover{background:#ffffff0d;color:white}}
@media(min-width:821px){article{position:sticky;top:22px}}
@media(max-width:820px){main{padding:0 16px;max-width:630px}header{height:63px}.logo{font-size:17px}.logo i{font-size:14px}header small{font-size:13px}.layout{grid-template-columns:minmax(0,1fr);gap:13px}nav{justify-content:space-between;gap:0;margin-bottom:14px}nav button{font-size:15px;padding:0 4px 5px}.panel{border-radius:23px;padding:16px 17px 17px}#sentence{margin:11px 0 16px;line-height:1.5;font-size:29px}#sentence.medium{font-size:23px}#sentence.long{font-size:20px}#variants button{font-size:15px;padding:8px 4px}#wave{height:55px;margin-top:7px}.controls{gap:6px;margin-top:0}#play{height:52px;width:52px}#who{margin-top:9px}.voice{padding:3px 13px;min-height:37px}#hint,#info{font-size:14px}#hint{margin-bottom:9px}#heading{font-size:18px}#pair{margin-top:2px}.meta strong{font-size:13px}footer{flex-wrap:wrap;gap:8px;margin-top:21px}}
@media(max-width:366px){main{padding:0 11px}.panel{padding:14px}.controls{gap:1px}nav button{font-size:14px}#variants button{font-size:14px}.logo{gap:6px}.logo i{padding-left:7px}}
.reel #sentence,.reel #sentence.medium{min-height:5em;font-size:clamp(23px,3vw,32px);display:block}
@media(max-width:366px){nav button{padding-inline:1px;font-size:13px}.reel #sentence.medium{min-height:6.2em}}
@media(prefers-reduced-motion:reduce){*{transition:none!important}}
</style></head><body>
<main>
<header><div class="logo"><svg viewBox="0 0 32 32" width="29" height="29"><defs><linearGradient id="logo" x2="1" y2="1"><stop stop-color="#8fffd8"/><stop offset="1" stop-color="#d9aaff"/></linearGradient></defs><path d="M3 13v6m5-10v14m5-19v24m5-18v12m5-14v16m5-11v6" fill="none" stroke="url(#logo)" stroke-width="2.2" stroke-linecap="round"/></svg>Genie<i>Voice Lab</i></div><small id="count" dir="rtl"></small></header>
<nav aria-label="מצב האזנה"></nav>
<div class="layout">
<article><div class="panel" id="panel">
<svg id="opal" viewBox="0 0 620 210" preserveAspectRatio="none" fill="none" aria-hidden="true"><defs><linearGradient id="g"><stop stop-color="#8bffe8"/><stop offset=".3" stop-color="#82aaff"/><stop offset=".68" stop-color="#c1a4ff"/><stop offset="1" stop-color="#afefff"/></linearGradient></defs><g id="threads" stroke="url(#g)"></g></svg>
<div class="meta"><span id="num"></span><strong id="status"></strong></div>
<h1 id="sentence" dir="auto"></h1>
<div id="variants"></div>
<button id="pair"></button>
<div id="who"></div><div id="voices"></div>
<div id="wave"><canvas id="faint"></canvas><canvas id="strong"></canvas><div id="needle"></div><input id="seek" type="range" min="0" max="1" step=".01" value="0" aria-label="מיקום בהקלטה"></div>
<div class="row"><span id="clock">0:00</span><span id="end"></span></div>
<div class="controls"><button id="repeat" aria-label="חזרה על ההקלטה" aria-pressed="false"></button><button id="prev" aria-label="הדוגמה הקודמת"></button><button id="play" aria-label="ניגון"></button><button id="next" aria-label="הדוגמה הבאה"></button><a id="save" aria-label="הורדת הקלטה" download></a></div>
<div id="issue" role="alert"></div></div><div id="info"></div>
</article>
<aside><h2 id="heading"></h2><p id="hint"></p><div id="list"></div></aside>
</div>
<footer><span>קולות סינתטיים · עיבוד מקומי</span><span dir="ltr">BlueV3 &nbsp; / &nbsp; עברית</span></footer><details style="margin:-16px 0 28px;color:var(--muted);font-size:13px"><summary style="cursor:pointer">על הקולות והבדיקה</summary><p>הטקסטים נכתבו במיוחד להאזנה. במבחן ההקשר המנוע קיבל משפטים ללא ניקוד. במבחן הפנייה הגדרנו למי מדברים. הניקוד המוצג מדגיש את ההגייה שנבדקה. כל ההקלטות נוצרו מראש.</p><p dir="ltr">BlueV3 by Maxim Melichov with RenikudPlus and Supertonic 3. Synthetic performances with Noa (1088), Tamar (3513), Maya (6135), Adam (8088), Daniel (6209) and Ariel (6954). Voice styles derived from LibriTTS-R (Koizumi et al., 2023), based on LibriTTS (Zen et al., 2019), <a href="https://creativecommons.org/licenses/by/4.0/" style="color:var(--lit)" target="_blank" rel="noopener noreferrer">CC BY 4.0</a>. New text, timing and levels.</p></details>
</main><audio id="audio" playsinline preload="auto"></audio>
<script>
const clips=__CLIPS__;
const $=s=>document.getElementById(s), audio=$('audio'),seek=$('seek'),canvas=$('faint'),ctx=canvas.getContext('2d');
const groups={pairs:['למי פונים?','אותו כתיב, הגייה שונה','משנים את הפנייה מגבר לאישה ושומעים איך אותה מילה נשמעת באותו קול.'],context:['הקשר','רמזים במשפט','הקשיבו למילה המודגשת. שאר המשפט רומז למי היא נאמרת.'],voices:['קולות','מבחן הקולות','אותו משפט בקולות שונים. לחצו על שם כדי לשמוע את ההבדל.'],style:['טבעיות','קצב והבעה','השוו בין שתי קריאות באותו קול והקשיבו לקצב, להפסקות ולהדגשות.'],reels:['ברצף','קטעים נבחרים','שיחה, מבחן הגייה והשוואת ביצועים. הטקסט מתחלף עם הקול.']};
const icons={play:'M7 5v14l12-7Z',pause:'M6 5h4v14H6zm8 0h4v14h-4z',prev:'M5 5h2v14H5zm14 0v14L8 12Z',next:'M17 5h2v14h-2zM5 5v14l11-7Z',save:'M12 3v11m-5-4 5 5 5-5M4 16v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3',repeat:'M17 2l4 4-4 4M3 11V9a3 3 0 0 1 3-3h15M7 22l-4-4 4-4m18-1v2a3 3 0 0 1-3 3H3',both:'M4 6v12l8-6zm9 0v12l8-6z'};
const icon=(k,w=21)=>'<svg width="'+w+'" height="'+w+'" viewBox="0 0 24 24" aria-hidden="true"><path d="'+icons[k]+'" '+(['save','repeat'].includes(k)?'fill="none" stroke="currentColor" stroke-linejoin="round" stroke-linecap="round" stroke-width="1.7"':'fill="currentColor"')+'/></svg>';
for(const id of ['repeat','prev','next','save'])$(id).innerHTML=icon(id);
let mode='',titles=[],title='',voice='',take=null,options=[],queue=[],seq=false,url='',raf=0,token=0;
const uniq=xs=>[...new Set(xs)],pad=n=>String(n).padStart(2,'0'),tm=t=>Math.floor(t/60)+':'+pad(Math.floor(t%60));
$('count').textContent=uniq(clips.filter(c=>c.group==='voices').map(c=>c.voice)).length+' קולות בעברית';
$('threads').innerHTML=Array.from({length:92},(_,i)=>{let t=i/91;return '<path opacity="'+(.08+.41*(1-t)**2)+'" stroke-width=".63" d="M-20 '+(40+t*120)+' C120 '+(-190+t*340)+' 180 '+(160-190*t)+' 320 '+(24+50*t)+' S520 '+(10-220*t)+' 660 '+(70+50*t)+'"/>'}).join('');
function btn(parent,label,cls,action){const b=document.createElement('button');b.className=cls;b.textContent=label;b.onclick=action;parent.appendChild(b);return b}
let painted=null,currentCue=null;
function words(text){
 const h=$('sentence');h.replaceChildren();h.className=text.length>85?'long':text.length>42?'medium':'';
 for(const word of text.split(/(\s+)/)){const span=document.createElement(/[\u0591-\u05BD\u05C1-\u05C7]/.test(word)?'mark':'span');span.textContent=word;h.appendChild(span)}
}
function draw(){
 const w=canvas.clientWidth,h=canvas.clientHeight,d=Math.min(devicePixelRatio||1,3),f=Math.min(1,audio.currentTime/take.seconds);
 if(!w||!h)return;
 if(take.cues){
   let cue=take.cues[0]; for(const c of take.cues){if(c.start>audio.currentTime)break;cue=c}
   if(currentCue!==cue){
     currentCue=cue;words(cue.line);$('status').textContent=cue.speaker;
     $('panel').classList.toggle('alt',take.cues.indexOf(cue)%2===1)
   }
 }
 const width=Math.round(w*d),height=Math.round(h*d);
 if(painted!==take||canvas.width!==width||canvas.height!==height){
  canvas.width=width;canvas.height=height;ctx.setTransform(d,0,0,d,0,0);
  const v=take.bars,n=Math.max(1,Math.min(v.length,Math.round(w/3.4))),step=w/n;
  const g=ctx.createLinearGradient(0,0,w,0);g.addColorStop(0,'#99f5df');g.addColorStop(.5,'#b1caff');g.addColorStop(1,'#e2baff');
  ctx.strokeStyle=g;ctx.lineWidth=2;ctx.lineCap='round';ctx.beginPath();
  for(let i=0;i<n;i++){
   const amp=Math.max(...v.slice(Math.floor(i*v.length/n),Math.floor((i+1)*v.length/n)));
   const x=(i+.5)*step,k=Math.max(.4,(h/2-5)*amp/255);ctx.moveTo(x,h/2-k);ctx.lineTo(x,h/2+k)
  }
  ctx.stroke();$('strong').width=width;$('strong').height=height;$('strong').getContext('2d').drawImage(canvas,0,0);painted=take;
 }
 $('strong').style.clipPath='inset(0 '+(100-100*f)+'% 0 0)';
 $('needle').style.transform='translateX('+Math.min(w*f,w-2)+'px)';
 if(Math.abs(+seek.value-audio.currentTime)>.01)seek.value=audio.currentTime;
 const stamp=tm(audio.currentTime);if($('clock').textContent!==stamp)$('clock').textContent=stamp;
}
function animate(){draw();if(!audio.paused)raf=requestAnimationFrame(animate)}
function state(){
 const live=!audio.paused&&!audio.ended;
 $('play').innerHTML=icon(live?'pause':'play',25);$('play').setAttribute('aria-label',live?'השהיה':'ניגון');
 $('pair').setAttribute('aria-pressed',seq);$('pair').innerHTML=seq?'עצירת ההשוואה':icon('both',16)+(mode==='voices'?'כל הקולות ברצף':'שתי הגרסאות ברצף');
 document.querySelectorAll('[data-file]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.file===take.file));
 document.querySelectorAll('.entry').forEach((b,i)=>{const on=titles[i]===title;b.setAttribute('aria-pressed',on);b.lastChild.innerHTML=icon(live&&on?'pause':'play',17)});
 $('repeat').setAttribute('aria-pressed',audio.loop);
 cancelAnimationFrame(raf);animate();
}
function play(){const id=++token;audio.play().catch(e=>{if(id===token&&e.name!=='AbortError')$('issue').textContent='הניגון לא זמין כאן. אפשר להוריד את ההקלטה או לפתוח את הקובץ בדפדפן.'})}
function cancel(){seq=false;queue=[]}
function load(c,start=true,keep=false){
 if(!keep)cancel();token++;audio.pause();take=c;voice=c.voice;
 $('issue').textContent='';$('panel').classList.toggle('alt',c.target==='f'||(mode==='style'&&c.variant==='new'));
 $('status').textContent=mode==='style'?(c.variant==='base'?'גרסת בסיס':'גרסה חדשה'):mode==='voices'?'בקול של '+c.voice:c.target==='m'?'פנייה לגבר':'פנייה לאישה';
 currentCue=null;words(c.marked||c.text);
 $('panel').classList.toggle('reel',!!c.cues);
 document.querySelectorAll('[data-voice]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.voice===voice));
 $('info').textContent=c.detail||'';
 const bytes=Uint8Array.from(atob(c.data),ch=>ch.charCodeAt(0));if(url)URL.revokeObjectURL(url);
 url=URL.createObjectURL(new Blob([bytes],{type:'audio/mpeg'}));audio.src=url;$('save').href=url;$('save').download=c.file;
 seek.max=c.seconds;$('end').textContent=tm(Math.round(c.seconds));state();if(start)play()
}
function choose(t,start=true){
 title=t;const rows=clips.filter(c=>c.group===mode&&c.title===t),voices=uniq(rows.map(c=>c.voice));
 if(!voices.includes(voice))voice=voices[0];
 const variants=$('variants'),vs=$('voices');variants.replaceChildren();vs.replaceChildren();
 $('num').textContent='HE  /  '+pad(titles.indexOf(title)+1)+' — '+pad(titles.length);
 function pickVoice(name,autoplay){
   voice=name;variants.replaceChildren();
   options=mode==='voices'?rows:rows.filter(c=>c.voice===voice).sort((a,b)=>Number(a.target==='f'||a.variant==='new'&&mode==='style')-Number(b.target==='f'||b.variant==='new'&&mode==='style'));
   if(mode!=='voices'&&mode!=='reels')for(const c of options){
     const label=mode==='style'?c.variant==='base'?'גרסת בסיס':'גרסה חדשה':c.target==='m'?'פנייה לגבר':'פנייה לאישה';
     const b=btn(variants,label,'',()=>load(c));b.dataset.file=c.file;b.insertAdjacentHTML('afterbegin',icon('play',15));
   }
   $('pair').hidden=options.length<2;
   load(options.find(c=>c.voice===name&&(mode==='voices'||(take?.group===mode&&c.target===take.target&&c.variant===take.variant)))||options[0],autoplay);
 }
 $('who').textContent=voices.length>1?'בחירת קול':'';
 if(mode==='reels')$('who').textContent='';else if(voices.length===1){$('who').append('בקול של '+voice)}
 else voices.forEach(v=>{const b=btn(vs,v,'voice',()=>pickVoice(v,true));b.dataset.voice=v});
 pickVoice(voice,start);
}
function change(m){
 mode=m;titles=uniq(clips.filter(c=>c.group===m).map(c=>c.title));
 for(const b of document.querySelectorAll('nav button'))b.setAttribute('aria-pressed',b.dataset.mode===m);
 $('heading').textContent=groups[m][1];$('hint').textContent=groups[m][2];$('list').replaceChildren();
 titles.forEach((t,i)=>{
  const r=clips.find(c=>c.group===m&&c.title===t);
  const b=btn($('list'),'','entry',()=>{if(t===title)toggle();else choose(t);if(innerWidth<=820)$('panel').scrollIntoView({behavior:'smooth',block:'nearest'})});
  const ix=document.createElement('span');ix.className='index';ix.textContent=pad(i+1);
  const block=document.createElement('span');block.className='name';block.textContent=t;
  if(t!==r.text){const s=document.createElement('small');s.textContent=r.text;block.appendChild(s)}
  b.append(ix,block,document.createElement('span'))
 });
 choose(titles[0],false)
}
function toggle(){if(audio.paused)play();else audio.pause()}
for(const m of Object.keys(groups))if(clips.some(c=>c.group===m)){btn(document.querySelector('nav'),groups[m][0],'',()=>{if(mode!==m)change(m)}).dataset.mode=m}
$('repeat').onclick=()=>{cancel();audio.loop=!audio.loop;state()};
$('pair').onclick=()=>{if(seq){cancel();audio.pause();state();return}audio.loop=false;seq=true;queue=options.slice(1);load(options[0],true,true)};
$('play').onclick=toggle;
function move(n){if(titles.length===1){load(options[(options.indexOf(take)+n+options.length)%options.length]);return}choose(titles[(titles.indexOf(title)+n+titles.length)%titles.length])}
$('prev').onclick=()=>move(-1);$('next').onclick=()=>move(1);
audio.onplay=audio.onpause=state;audio.onloadedmetadata=audio.onseeked=draw;
audio.onended=()=>{if(queue.length)load(queue.shift(),true,true);else{cancel();state()}};
seek.oninput=()=>{audio.currentTime=Number(seek.value);draw()};
window.addEventListener('resize',draw);
change(document.querySelector('nav button').dataset.mode);
</script></body></html>'''

if __name__=='__main__':
    rows=compile_audio(Path(sys.argv[1]),Path(sys.argv[2]))
    Path(sys.argv[3]).write_text(html.replace('__CLIPS__',json.dumps(rows,ensure_ascii=False,separators=(',',':')).replace('<','\\u003c')),encoding='utf-8')
    print(len(rows),'recordings',round(sum(r["seconds"] for r in rows),1),'seconds')
