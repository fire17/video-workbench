"""Run the held-out neural VAD smoke test. Supply synthetic 44.1 kHz WAV clips from the private kit."""
from ear import VAD,np,read_file
from pathlib import Path
import json,time,sys
vad=VAD(Path(sys.argv[1])/'silero_vad.onnx')
rng=np.random.default_rng(39215)

def detect(x):
    vad.reset()
    b=np.pad(x,(0,-len(x)%512)).reshape(-1,512)
    scores=[]
    for frame in b:
        t=time.monotonic()
        scores.append(vad.score(frame))
        compute.append(1000*(time.monotonic()-t))
    return np.asarray(scores)

compute=[]
neg={}
for name,x in [('silence',np.zeros(160000)), ('white',rng.normal(0,.08,160000)), ('brown',np.cumsum(rng.normal(0,.0004,160000))), ('fan',np.sin(2*np.pi*120*np.arange(160000)/16000)*.06+rng.normal(0,.01,160000))]:
    s=detect(x)
    assert np.all((s>=0)&(s<=1))
    neg[name]=dict(peak=float(s.max()),active_blocks=int(np.sum(s>.5)),total=len(s))
print(neg,flush=True)
rows=[]
for path in sorted(Path(sys.argv[2]).glob('*.wav')):
    x=read_file(path)
    clean=detect(x)
    assert np.array_equal(clean,detect(x))
    noise=rng.normal(size=len(x))
    snr=x+noise*np.std(x)/np.std(noise)
    noisy=detect(snr)
    rows.append((path.name, int(np.sum(clean>.5)), int(np.sum(noisy>.5))))
print(dict(positive_clips=len(rows), detected_at_least_three_blocks=sum(a>=3 for _,a,b in rows),detected_0db=sum(b>=3 for _,a,b in rows),
   vad_ms_p50=float(np.median(compute)),vad_ms_p95=float(np.percentile(compute,95)), nblocks=len(compute)))
