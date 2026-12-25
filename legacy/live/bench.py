"""Repeatable controlled echo trials. No real microphone, playback or AEC stack."""
from pathlib import Path
import numpy as np
import sys,subprocess,json,scipy.signal as dsp
from training import source
fs=24000;frame=480;rows=270;n=rows*frame
fresh='--unseen' in sys.argv
rng=np.random.default_rng(91023 if fresh else 739)
def clip(p):
    x=source(Path(sys.argv[1])/(p+'.wav'));x=x[np.flatnonzero(np.abs(x)>.01)[0]:]
    return x/np.std(x)
def fill(x,start,length=n):
    return np.pad(x,(int(start*fs),n))[:n]
def delay(x,seconds):
    return fill(x,seconds)
def room(far,lag,level,variant):
    echo=delay(far,lag)*level
    if variant=='clean':return echo
    echo=dsp.lfilter([.56,.28,.12,.04],[1],echo)
    r=echo+.28*delay(echo,.0019)-.19*delay(echo,.0034)+.08*delay(echo,.015)
    if variant=='clipped':
        r+=delay(echo,.037)*.12
        r=.22*np.tanh(r/.22)
    if variant=='switch':
        r[n//2:]=delay(r,.028)[n//2:]*.75
    return r
def background(kind):
    x=rng.normal(size=n); t=np.arange(n)/fs
    if kind=='floor':return x*.0003
    if kind=='fan':return dsp.lfilter([.004],[1,-.87],x)+.006*np.sin(t*325)
    if kind=='tones':
        return .005*x+.025*np.sin(2*np.pi*192*t)+.015*np.sin(2*np.pi*881*t)+.022*np.sin(2*np.pi*2523*t)
    if kind=='buzz':
        return dsp.chirp(t,600,t[-1],2300)*.04+.0009*x
    if kind=='clicks':
        return x*.002+np.clip(dsp.lfilter([1],[1,-.97],x*(rng.uniform(size=n)<.0005)),-.8,.8)*.17
    raise ValueError(kind)
out=[];meta=[]
for variant in ['clean','room','clipped','switch','none']:
  for noise in ['floor','fan','tones','buzz','clicks']:
    for k in range(4):
      far=fill(clip(['cast-adam','cast-noa','cast-maya','cast-ariel'][k])*.12,0)
      lag=float(rng.uniform(.027,.254)) if fresh else [.046,.0983,.15125,.2381][k]
      level=(float(rng.uniform(.3,1.35)) if fresh else [.37,.65,1.25,.9][k]) if variant!='none' else 0
      mic=room(far,lag,level,variant)+background(noise)
      for near in [False,True]:
        idx=float(rng.uniform(.59,3.4)) if fresh else [.77,1.34,2.21,3.42][k]
        x=fill(clip((['mine-tamar-f','keys-daniel-f','for-tamar-f','said-daniel-m'] if fresh else ['know-tamar-f','message-daniel-m','mine-tamar-m','said-daniel-f'])[k])*.075,idx) if near else np.zeros(n)
        out.append(np.stack([far,np.clip(mic+x,-1,1)],axis=0).reshape(2,rows,frame).transpose(1,0,2).astype('<f4'))
        meta.append((variant,noise,k,near,int(idx*50)))
s=np.asarray(json.loads(subprocess.check_output(['node',str(Path(__file__).with_name('inspect.cjs')),str(rows)],input=np.stack(out).tobytes()))).reshape(len(out),rows,-1)
results=[]
if '--trace' in sys.argv: np.save('trace.npy',s)
for key,row in zip(meta,s):
    variant,noise,k,near,idx=key
    hits=np.where(row[:,0]>0)[0]
    valid=[h for h in hits if idx<=h<idx+40]
    outcome=dict(variant=variant,noise=noise,k=k,near=near,delay_ms=float((valid[0]-idx+1)*20) if near and valid else None,
        false_events=int((hits<idx).sum() if near else len(hits)),energy_drop=float(10*np.log10(row[:,6].sum()/row[:,5].sum())))
    results.append(outcome)
    if '--debug' in sys.argv and (outcome['false_events'] or (near and not valid)):
        print('Case',key,'hits',hits,'voice',idx)
        c=hits[0] if len(hits)>0 and hits[0]<idx else idx+4
        print(np.round(row[max(0,c-7):c+5,[0,2,3,4,5,6]],3))
for field,keys in [('variant',['all','clean','room','clipped','switch','none']),('noise',['floor','fan','tones','buzz','clicks'])]:
 for val in keys:
    group=[o for o in results if val=='all' or o[field]==val]
    silent=[o for o in group if not o['near']]
    near=[o for o in group if o['near']]
    detections=[o['delay_ms'] for o in near if o['delay_ms']!=None]
    print('%9s'%val,'no-near FP events',sum(o['false_events'] for o in silent),'/',len(silent),'premature events',sum(o['false_events'] for o in near),'detected',len(detections),'/',len(near),'delay p50/p95 ms',np.round(np.percentile(detections,[50,95]),1) if detections else None,'median attenuation dB',round(np.median([o['energy_drop'] for o in silent]),1))
print('p50 p95 p99 compute ms/frame',np.round(np.percentile(s[:,:,7],[50,95,99]),3))
if '--write' in sys.argv: Path('validation.json' if fresh else 'results.json').write_text(json.dumps(results,indent=1))
