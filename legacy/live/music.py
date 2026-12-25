"""Probe a frozen browser acoustic filter under independently playing instrumental audio.
Accepts an existing Hebrew voice pack and an authorized instrumental recording.
Produces metrics only. No audio files written. See DUPLEX.md for interpretation.
"""
from pathlib import Path
import argparse,json,subprocess
import numpy as np
from scipy.io import wavfile
from scipy.signal import resample_poly, lfilter

parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument('pack',type=Path,help='Folder of dry readings and panel.json')
parser.add_argument('instrumental',type=Path,help='PCM recording at least 5 seconds long')
parser.add_argument('--live',action='store_true')
parser.add_argument('--silero',type=Path,help='Path to the server VAD model for post-filter scoring')
parser.add_argument('--output',type=Path)
args=parser.parse_args()
rate=24000
block=480
frames=225
length=frames*block
def read(path):
    sr,x=wavfile.read(path)
    div=1. if x.dtype.kind=='f' else float(np.iinfo(x.dtype).max)+1.
    x=x.astype('float64')/div
    if x.ndim==2:x=x.mean(axis=1)
    return resample_poly(x,rate,sr)
def rms(x):
    return float(np.sqrt(np.mean(x*x)))
def fit(x,delay):
    return np.pad(x,(delay,max(0,length-delay-len(x))))[:length]
def reading(row):
    rel=Path(row['file']).with_suffix('.wav')
    assert rel.name==str(rel) and (args.pack/rel).resolve().is_relative_to(args.pack.resolve())
    x=read(args.pack/rel)
    x=x[np.flatnonzero(np.abs(x)>.01)[0]:]
    return x/rms(x)
def room(far,lag,gain):
    delayed=fit(far,round(lag*rate))
    y=lfilter([.56,.28,.12,.04],[1],delayed)*gain
    return y+.28*fit(y,46)-.19*fit(y,82)+.08*fit(y,360)
rows=json.loads((args.pack/'panel.json').read_text())
casts=[r for r in rows if r['group']=='voices']
render=[reading(casts[j]) for j in (0,2,3,5)]
user=[reading(rows[j]) for j in (15,18,20,29,38,44,49,9)]
assert all(rows[j]['voice'] in (casts[1]['voice'],casts[4]['voice']) for j in (15,18,20,29,38,44,49,9))
track=read(args.instrumental)
if len(track)<5*rate:raise ValueError('At least five seconds of audio required')
data=[]; labels=[]
for i,offset in enumerate(np.linspace(0,len(track)-length,num=len(user),dtype=int)):
    start=50+7*(i%4)
    far=fit(render[i%4],0)*.099
    near=fit(user[i],start*block)*.055
    part=track[offset:offset+length]
    window=slice(start*block,min(length,start*block+len(user[i])))
    if rms(part[window])<1e-6:raise ValueError('Empty music segment')
    for db in (12,0,-6):
        bg=part*rms(near[window])/(rms(part[window])*10**(db/20))
        for echo in (False,True):
            mixed=bg.copy()
            if echo:mixed+=room(far,.046+.027*i,.57+.085*i)
            for target in (False,True):
                mic=mixed+near if target else mixed
                # Keep microphones within normalized PCM range while preserving relative levels.
                mic*=min(1.,.97/(np.max(np.abs(mic))+1e-9))
                frames_in=np.stack([far,mic]).reshape(2,frames,block).transpose(1,0,2)
                data.append(frames_in.astype('<f4'))
                labels.append((i,db,echo,target,start))
prog=Path(__file__).with_name('inspect.cjs')
events={}
if args.silero:
    raw=subprocess.check_output(['node',str(prog),str(frames),'--clean'],input=np.stack(data).tobytes())
    clean=np.frombuffer(raw,dtype='<f4').reshape(len(data),-1)
    from ear import VAD
    vad=VAD(args.silero)
    for (i,db,echo,target,start),r in zip(labels,clean):
        vad.reset()
        if args.live:
            from convert import Resample
            down=Resample()
            r=np.rint(np.clip(r,-1,1)*32767).astype('<i2').astype('float32')
            chunks=np.concatenate([np.clip(down.next(x),-32768,32767).astype('<i2') for x in r.reshape(-1,480)])/32768.
        else:chunks=resample_poly(r,2,3)
        scores=np.asarray([vad.score(block) for block in np.pad(chunks,(0,-len(chunks)%512)).reshape(-1,512)])
        active=np.convolve((scores>.6).astype(int),np.ones(6,dtype=int),mode='full')[:len(scores)]>=4
        rising=active & ~np.r_[False,active[:-1]]
        events[i,db,echo,target]=(np.flatnonzero(rising)+1)*32-start*20
else:
    traces=np.asarray(json.loads(subprocess.check_output(['node',str(prog),str(frames)],input=np.stack(data).tobytes()))).reshape(len(data),frames,-1)
    for (i,db,echo,target,start),r in zip(labels,traces):
        events[i,db,echo,target]=(np.flatnonzero(r[:,0]>0)+1-start)*20
all_delays=[]
summary=[]
for echo in (False,True):
 for db in (12,0,-6):
    without=[events[i,db,echo,False] for i in range(len(user))]
    overlap=[events[i,db,echo,True] for i in range(len(user))]
    delays=[]
    distinct=0
    for neg,pos in zip(without,overlap):
        onsets=[int(h) for h in pos if 0<h<=800]
        if onsets:
            delays.append(onsets[0])
            # Stricter paired measure avoids crediting detections from background alone.
            if not np.any((neg>0)&(neg<=800)):distinct+=1
    all_delays.extend(delays)
    summary.append(dict(echo=echo,speech_music_db=db,pairs=len(overlap),negative_trials_triggered=sum(bool(len(t)) for t in without),
      negative_events=sum(len(t) for t in without),positive_early_trials=sum(bool(np.any(t<=0)) for t in overlap),
      positive_onsets_in_window=len(delays),unconfounded_pairs=distinct,median_ms=float(np.median(delays)) if delays else None))
out=dict(live_resampler=args.live,detector="silero-after-clean" if args.silero else "local-acoustic",window_ms=800,trials=len(data),seconds_each=length/rate,conditions=summary)
out['total']={k:sum(r[k] for r in summary) for k in ('pairs','negative_trials_triggered','negative_events','positive_early_trials','positive_onsets_in_window','unconfounded_pairs')}
out['total']['p50_ms'],out['total']['p95_ms']=np.round(np.percentile(all_delays,[50,95]),1).tolist() if all_delays else (None,None)
print(json.dumps(out,indent=2))
if args.output:args.output.write_text(json.dumps(out,indent=2)+'\n')
