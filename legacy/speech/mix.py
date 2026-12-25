"""Rebuild the three listening masters from the synthetic sources. Python, NumPy, SciPy, FFmpeg."""
import sys,subprocess,pathlib,math,re,json
import numpy as np
from scipy.signal import butter,sosfilt,fftconvolve,resample_poly
from scipy.io import wavfile
from scipy.ndimage import maximum_filter1d,uniform_filter1d
root=pathlib.Path(sys.argv[1])
dest=root/'masters';dest.mkdir(exist_ok=True)
R=48000
N=lambda t:round(t*R)
db=lambda d:10**(d/20)
rng=np.random.default_rng(428)
def read(name):
    sr,x=wavfile.read(root/(name+'.wav'))
    x=x.astype(np.float64)/32768
    d=math.gcd(R,sr)
    return resample_poly(x,R//d,sr//d,axis=0) if sr!=R else x
def filt(x,f,mode='low',order=2):
    return sosfilt(butter(order,f,btype=mode,fs=R,output='sos'),x,axis=0)
def loud(x):
    y=subprocess.run(['ffmpeg','-nostdin','-nostats','-hide_banner','-f','f32le','-ar',str(R),'-ac',str(x.shape[1] if x.ndim>1 else 1),'-i','pipe:0','-af','ebur128=peak=true','-f','null','-'],input=x.astype('<f4').tobytes(),stderr=subprocess.PIPE,check=True).stderr.decode().split('Summary:')[-1]
    return float(re.search(r'I:\s*([\d.-]+) LUFS',y)[1]),float(re.search(r'Peak:\s*([\d.-]+) dBFS',y)[1])
def level(x,L):
    return x*db(L-loud(x)[0])
def rms(x):
    return np.mean(x*x)**.5
def fade(x,a=.006,b=.02):
    x[:N(a)]*=np.sin(np.linspace(0,np.pi/2,N(a)))**2
    x[-N(b):]*=np.cos(np.linspace(0,np.pi/2,N(b)))**2
    return x
def room(x,decay,weight):
    y=[]
    for k in range(2):
        t=np.arange(N(decay))/R
        ir=filt(rng.normal(size=len(t)),[260,7200],'band')*np.exp(-6.6*t/decay)
        ir[:N(.021+k*.004)]=0
        ir=ir/np.linalg.norm(ir)
        ir[N(.027+k*.009)]+=.34
        ir[N(.064-k*.007)]+=.22
        y.append(fftconvolve(x,ir)*weight)
    return np.stack(y,1)
def put(bus,x,t,pan=0):
    i=N(t)
    if x.ndim==1:x=x[:,None]*np.sqrt([1-pan,1+pan])
    bus[i:i+len(x)]+=x
def clean(x):
    x=filt(x,74,'high')
    x+=.095*filt(x,[155,410],'band')+.043*filt(x,6500,'high')
    amp=np.sqrt(np.maximum(uniform_filter1d(x*x,N(.040)),1e-10))
    g=uniform_filter1d(np.minimum(1.,(.20/amp)**.35),N(.027))
    return fade(x*g,.003,.015)
def master(name,x):
    x=level(x,-16.6)
    for _ in range(2):
        peak=maximum_filter1d(abs(x).max(axis=1),N(.024))
        gain=uniform_filter1d(np.minimum(1,db(-1.85)/np.maximum(peak,.0001)),N(.016))
        x*=gain[:,None]
        i,p=loud(x)
        x*=db(min(-16.6-i,-1.55-p))
    for k in range(2):fade(x[:,k],.12,.68)
    assert abs(x).max()<.99
    out=dest/(name+'.wav')
    wavfile.write(out,R,np.rint(np.clip(x*32767+rng.triangular(-1,0,1,x.shape),-32767,32767)).astype('<i2'))
    subprocess.run(['ffmpeg','-hide_banner','-loglevel','error','-y','-i',str(out),'-c:a','libmp3lame','-b:a','256k',str(out.with_suffix('.mp3'))],check=True)
    print(name, len(x)/R, loud(x),flush=True)
def shell(he):
    first,second=['cycles/noa-sea','cycles/noa-desk'] if he else ['takes/ocean-42','takes/desk-42']
    a,b=[level(clean(read(p)),-20) for p in [first,second]]
    if not he:
        pause=N(6.925)
        b=np.r_[fade(b[:pause].copy(),.003,.005),np.zeros(N(.39)),fade(b[pause:].copy(),.005,.012)]
    start=1.14
    end1=start+len(a)/R
    start2=end1+(.89 if he else 1.15)
    end2=start2+len(b)/R
    length=end2+2.35
    times=np.arange(N(length))/R
    sea=filt(read('takes/shore')[:len(times)],65,'high')
    sea*=db(-30)/rms(sea)
    env=np.interp(times,[0,.45,start+.05,end1-3,end1-.4,end1+.47,start2+.22,start2+3,end2-2,end2-.3,end2+.54,length-1,length],[0,1.4,.44,.33,.45,1.3,.4,.33,.17,.16,1.15,.79,0])
    x=sea*env[:,None]
    for voice,t in [(a,start),(b,start2)]:
        put(x,voice,t)
        put(x,room(voice,.67,.062),t)
    master('Shell-HE' if he else 'Shell-EN',x)
def atlas():
    x=filt(read('takes/cabin'),31,'high')
    x=x*(db(-32)/rms(x))
    flap=[(.89,'atlas'),(8.55,'control'),(13.52,'camera')]
    for i,(t,name) in enumerate(flap):
        a=clean(read('takes/'+name+'-42'))
        radio=i==1
        if radio:
            a=filt(a,[325,4100],'band',3)
            a=np.tanh(4.7*a)
            a+=filt(rng.normal(size=len(a)),[650,5200],'band')*.017
            a=fade(a)
        else:
            a=filt(a,9800,'low')
            a=.84*a+.16*filt(a,[130,4550],'band')
        a=level(a,-19.7 if not radio else -20.65)
        put(x,a,t,.109 if radio else -.045)
        put(x,room(a,.28 if not radio else .40,.081 if not radio else .13),t)
        if radio:
            put(x,a*.059,t+.106,-.57)
        for j,at in enumerate([t-.1,t+len(a)/R+.023]):
            duration=.11 if j==0 else .16
            z=np.arange(N(duration))/R
            hiss=filt(rng.normal(size=len(z)),[670,5300],'band')
            transient=filt(rng.normal(size=len(z)),[140,1300],'band')
            squelch=.079*hiss*np.exp(-40*z)+.32*transient*np.exp(-145*z)
            put(x,fade(squelch,.001,.013),at,.12 if radio else -.1)
    # Leave the final beat open, with one returning burst of carrier noise.
    z=np.arange(N(.60))/R
    put(x,fade(.025*filt(rng.normal(size=len(z)),[650,4500],'band')*(.35+.65*np.exp(-10*z)),.008,.28),19.84,.28)
    x[-N(1.35):]*=np.linspace(1,0,N(1.35))[:,None]
    master('Atlas',x)
shell(False);shell(True);atlas()
