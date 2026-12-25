"""Fit an offline frame confidence estimator to the included synthetic, dry Hebrew voice pack.
This is acoustic speech-vs-noise classification, not semantic interruption detection.
"""
import os
for k in ('OMP_NUM_THREADS','OPENBLAS_NUM_THREADS','MKL_NUM_THREADS'):os.environ[k]='1'
from pathlib import Path
import json,sys
import numpy as np, scipy.signal as dsp, scipy.io.wavfile as wav
from sklearn.neural_network import MLPClassifier
from sklearn.preprocessing import StandardScaler
rng=np.random.default_rng(81346)
fs=24000
def source(p):
    rate,x=wav.read(p);x=x.astype(float)/32768
    return dsp.resample_poly(x,80,147) if rate==44100 else dsp.resample_poly(x,fs,rate)
def noise(n,kind):
    t=np.arange(n)/fs
    x=rng.normal(0,1,n)
    f=rng.uniform
    if kind==0:return np.zeros(n)
    if kind==1:return x
    if kind==2:return dsp.lfilter([1],[1,-f(.75,.995)],x)
    if kind==3:return dsp.sosfilt(dsp.butter(2,[f(55,800),f(1000,7200)],fs=fs,btype='bandpass',output='sos'),x)
    if kind==4:return np.sin(t*f(45,130)*np.pi*2)+.07*x
    if kind==5:return np.sin(np.pi*2*t*f(65,1300))+.02*x
    if kind==6:return dsp.chirp(t,f(50,500),len(t)/fs,f(500,2400))+.01*x
    if kind==7:return np.sum([np.sin(t*f(50,3100)*np.pi*2+f(0,4)) for _ in range(rng.integers(3,10))],axis=0)+f(.05,.7)*x
    if kind==8:return dsp.lfilter([1],[1,-.8],x)*(rng.uniform(size=n)<.004)
    if kind==9:return dsp.lfilter([1],[1,-.96],x)*(1+np.sin(t*f(8,68)))
    if kind==10:return dsp.sosfilt(dsp.butter(3,f(2000,6400),fs=fs,btype='highpass',output='sos'),x)
    if kind==11:return dsp.lfilter([1],[1,-.5],x)*rng.uniform(.1,1,(n+2399)//2400).repeat(2400)[:n]
    raise ValueError
def features(a):
    p=np.abs(np.fft.rfft(a*np.hanning(480),512,axis=1)[:,:256])**2+1e-12
    p/=np.sum(p,axis=1,keepdims=True)
    bands=np.log(np.add.reduceat(p,[0,2,4,6,9,13,18,25,33,44,58,79,100,130,170,220],axis=1)+1e-6)
    e=np.mean(a*a,axis=1)+1e-12
    zcr=np.mean(a[:,1:]*a[:,:-1]<0,axis=1)
    peak=np.max(p,axis=1)
    h=-np.sum(p*np.log(p),axis=1)
    crest=np.log1p(np.max(a*a,axis=1)/e)
    flat=np.mean(np.log(p+1e-8),axis=1)
    sub=a.reshape(len(a),4,-1)
    env=np.std(np.log(np.mean(sub*sub,axis=2)+1e-10),axis=1)
    corr=[np.mean(a[:,k:]*a[:,:-k],axis=1)/e for k in (1,2,4,8,16,32,64)]
    return np.column_stack([bands,zcr,peak,h,crest,flat,env,*corr])
if __name__=='__main__':
    snippets=[]
    for p in sorted(Path(sys.argv[1]).glob('*.wav')):
        meta=json.loads(p.with_suffix('.json').read_text())
        if meta['speaker'] in ('noa','adam','ariel','maya') and not p.name.startswith(('cast-','window-','ctx','phone-','cake-')):
            snippets.append(source(p))
    print('Training recordings',len(snippets))
    train=[];labels=[]
    for i in range(600):
        n=480*110
        x=snippets[rng.integers(len(snippets))]
        start=rng.integers(0,max(1,len(x)-n))
        x=np.pad(x[start:start+n],(0,n-len(x[start:start+n])))
        if rng.random()<.5:
            x=dsp.sosfilt(dsp.butter(2,[rng.uniform(70,280),rng.uniform(3350,11400)],fs=fs,output='sos',btype='bandpass'),x)
        if rng.random()<.55:
            x=x+np.roll(x,rng.integers(5,450))*rng.uniform(-.5,.6)
        if rng.random()<.38:x=x*0
        x=x*10**(rng.uniform(-35,-12)/20)/(np.std(x)+1e-8)
        bg=noise(n,i%12);bg=bg/(np.std(bg)+1e-9)*10**(rng.uniform(-52,-20)/20)
        bg+=rng.normal(0,10**(rng.uniform(-75,-45)/20),n)
        S=np.std(x.reshape(-1,480),axis=1);N=np.std(bg.reshape(-1,480),axis=1)
        y=(S>.0015)&(S>N*.65)
        keep=y|(S<N*.25)|(S<.0006)
        train.append(features(np.clip((x+bg),-1,1).reshape(-1,480))[keep])
        labels.append(y[keep])
    X=np.vstack(train);Y=np.concatenate(labels)
    scaler=StandardScaler();X=scaler.fit_transform(X)
    clf=MLPClassifier(hidden_layer_sizes=(24,10),random_state=287,early_stopping=True,max_iter=55,batch_size=256,alpha=.03)
    clf.fit(X,Y)
    print('Training frames',len(Y),'Positive',Y.sum(),'Steps',clf.n_iter_)
    params=[scaler.mean_,scaler.scale_,*sum([[w.T,b] for w,b in zip(clf.coefs_,clf.intercepts_)],[])]
    code=json.dumps([np.round(v,6).tolist() for v in params],separators=(',',':'))
    src=Path(__file__).with_name('duplex.js')
    if src.exists():
        lines=src.read_text().splitlines()
        src.write_text('\n'.join('const NET='+code+';' if s.startswith('const NET=') else s for s in lines)+'\n')
    else:Path('net.json').write_text(code)
