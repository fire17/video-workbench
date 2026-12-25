"""Validate and package a voice bank. Audio never belongs to public history."""
from pathlib import Path
import sys,json,subprocess,hashlib,base64,wave,statistics,concurrent.futures
import numpy as np
from emote import VOICES
def encode(k):
    src=raw/(k+'.wav')
    meta=json.loads((raw/(k+'.json')).read_text())
    with wave.open(str(src)) as f:
        assert f.getframerate()==44100 and f.getnchannels()==1 and f.getsampwidth()==2
        x=np.frombuffer(f.readframes(f.getnframes()),'<i2')/32768
        assert max(abs(x))<.97 and .008<x.std()<.24 and .5<len(x)/44100<12 and abs(len(x)/44100-meta['duration'])<.001
    path=bank/(k+'.mp3')
    if not path.exists() or path.stat().st_mtime<src.stat().st_mtime:
        subprocess.run(['ffmpeg','-v','error','-y','-nostdin','-i',str(src),'-c:a','libmp3lame','-b:a','112k','-ar','32000','-metadata','artist=Genie Lab','-metadata','comment=BlueV3 / LibriTTS-R CC BY 4.0 / synthetic speech',str(path)],check=True)
    y=np.frombuffer(subprocess.check_output(['ffmpeg','-xerror','-v','error','-nostdin','-i',str(path),'-f','f32le','-']),'<f4')
    assert abs(len(y)/32000-meta['duration'])<.02 and y.std()>.008 and abs(y).max()<1.0,k
    return k,dict(duration=meta['duration'],level=meta['level'],seconds=meta['seconds'],peak=round(float(max(abs(y))),3),sha256=hashlib.sha256(path.read_bytes()).hexdigest())
def reel(name,ids,pause=0.23):
    out=base/(name+'.mp3')
    pcm=bytearray()
    for i,k in enumerate(ids):
        with wave.open(str(raw/(k+'.wav'))) as f:pcm.extend(f.readframes(f.getnframes()))
        if i+1<len(ids):pcm.extend(bytes(round(pause*44100)*2))
    subprocess.run(['ffmpeg','-v','error','-y','-f','s16le','-ar','44100','-ac','1','-i','-','-c:a','libmp3lame','-b:a','192k','-metadata','artist=Genie Lab','-metadata','title='+name,'-metadata','comment=BlueV3 / LibriTTS-R CC BY 4.0 / synthetic speech',str(out)],input=pcm,check=True)
    subprocess.run(['ffmpeg','-xerror','-v','error','-i',str(out),'-f','null','-'],check=True)
    print(name,round(len(pcm)/88200,2))
if __name__=='__main__':
    raw,base=map(Path,sys.argv[1:3])
    bank=base/'bank';bank.mkdir(exist_ok=True,parents=True)
    info=json.loads((raw/'cast.json').read_text())
    n=1 if '--first' in sys.argv else len(info['lines'])
    keys=[f'{v}-{i}-{l}' for v in VOICES for i in range(n) for l in range(3)]
    with concurrent.futures.ThreadPoolExecutor(3) as pool:
        results=dict(pool.map(encode,keys))
    assert len({c['sha256'] for c in results.values()})==len(results)
    (base/'manifest.json').write_text(json.dumps(results,indent=1))
    (base/'bank.json').write_text(json.dumps(info,ensure_ascii=False))
    print(len(keys),'clips',round(sum(r['duration'] for r in results.values()),1),'seconds',flush=True)
    reel('Expression',[f'noa-0-{i}' for i in range(3)]+[f'adam-0-{i}' for i in range(3)],.34)
    reel('Fifteen-Voices',[f'{v}-0-1' for v in VOICES])
    if n>1:
        reel('Knock-at-the-Door',[f'noa-{i}-{int(round(info["curve"][i]*.95*2))}' for i in range(1,n)],.245)
