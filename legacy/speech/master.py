"""Match dry speech levels and make a short conversation, a casting reel and an A/B reel."""
import json, re, subprocess, sys, wave
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
import numpy as np
src,dest,masters=map(Path,sys.argv[1:4])
for d in [dest,masters]:d.mkdir(exist_ok=True,parents=True)
panel,scene=[json.loads((src/f).read_text()) for f in ['panel.json','scene.json']]
sr=44100
def samples(t):return int(sr*t+.5)
def encode(x,p,title):
    subprocess.run(['ffmpeg','-v','error','-nostdin','-y','-f','s16le','-ar',str(sr),'-ac','1','-i','-',
               '-c:a','libmp3lame','-b:a','192k','-metadata','artist=Genie Voice Lab','-metadata',
               'title='+title,'-metadata','comment=Original synthetic Hebrew readings, BlueV3. Styles derived from LibriTTS-R and LibriTTS (CC BY 4.0).',str(p)],
               input=x.tobytes(),check=True)
def measure(p):
    q=subprocess.run(['ffmpeg','-nostdin','-nostats','-hide_banner','-xerror','-i',str(p),'-af','ebur128=peak=true','-f','null','-'],stderr=subprocess.PIPE,check=True)
    s=q.stderr.decode().split('Summary:')[-1]
    return [float(re.search(x+r':\s*([-\d.]+)',s)[1]) for x in ['I','Peak']]
def master(row):
    name=Path(row['file']).stem
    p=src/(name+'.wav')
    with wave.open(str(p),'rb') as f:
        assert (f.getframerate(),f.getnchannels(),f.getsampwidth())==(sr,1,2)
        data=np.frombuffer(f.readframes(f.getnframes()),dtype='<i2')/32768.
    loud,tp=measure(p)
    gain=min(-19-loud,-2-tp)
    # Keep breaths. Only remove long synthetic padding at the outer boundaries.
    audible=np.flatnonzero(np.abs(data)>.003)
    a,b=max(0,audible[0]-samples(.075)),min(len(data),audible[-1]+samples(.135))
    x=data[a:b]*10**(gain/20)
    fade=np.linspace(0,1,samples(.004))
    x[:len(fade)]*=fade
    x[-len(fade):]*=fade[::-1]
    assert np.max(np.abs(x))<.83
    pcm=np.round(x*32767).astype('<i2')
    if row['group']!='dialogue':
        encode(pcm,dest/row['file'],row['voice']+' • '+row['title']+' • '+{'m':'פנייה לגבר','f':'פנייה לאישה','':''}[row['target']])
    return name,pcm,dict(input_lufs=loud,peak=tp,gain_db=round(gain,1),offset_samples=int(a),frames=len(x))
with ThreadPoolExecutor(3) as pool:
    results=list(pool.map(master,panel+scene))
sounds={k:v for k,v,m in results}
lookup={Path(r['file']).stem:r for r in panel+scene}
(dest/'index.json').write_text(json.dumps(panel,ensure_ascii=False,indent=1))
(masters/'levels.json').write_text(json.dumps({n:m for n,x,m in results},indent=1))
def sequence(name,title,keys,gaps):
    pos=0;tracks=[];cue=[]
    assert len(gaps)==len(keys)
    for k,gap in zip(keys,gaps):
        x=sounds[k]
        r=lookup[k]
        cue.append(dict(start=round(pos/sr,3),end=round((pos+len(x))/sr,3),speaker=r['voice'],line=r['marked'],key=k))
        tracks.extend([x,np.zeros(samples(gap),dtype='<i2')])
        pos+=len(x)+samples(gap)
    x=np.concatenate(tracks)
    (masters/(name+'.json')).write_text(json.dumps(cue,ensure_ascii=False,indent=1))
    with wave.open(str(masters/(name+'.wav')),'wb') as f:
        f.setnchannels(1);f.setsampwidth(2);f.setframerate(sr);f.writeframes(x.tobytes())
    p=masters/(name+'.mp3')
    encode(x,p,title)
    print(name,round(pos/sr,2),measure(p))
sequence('Between-Us','בינינו • נועה ואדם',['phone-'+str(i) for i in range(6)],[.015,.045,.125,.48,.01,.16])
sequence('Lecha-Lach','אותו כתיב • שישה קולות',
         [k+'-'+g for k in ['window-noa','hear-adam','message-maya','know-ariel','find-tamar','keys-daniel'] for g in 'mf'],
         [.12,.54]*5+[.12,.14])
sequence('Before-After','הכתובת והעוגה • שתי קריאות',['door-base','door-new','cake-base','cake-new'],[.32,.72,.32,.19])
