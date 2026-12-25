"""End-of-turn probability for a recent 16 kHz mono speech window. Run inside the ear worker."""
from ear import audio, np, ort, Path

def mel_bands():
    # Slaney scale: linear below 1 kHz and log above, with area normalization.
    m = np.linspace(0,15+27*np.log(8)/np.log(6.4),82)
    hz = np.where(m<15,m*(200./3),1000*np.exp((m-15)*np.log(6.4)/27))
    bins = np.linspace(0.,8000.,201)
    up=(bins[None,:]-hz[:-2,None])/np.diff(hz)[:-1,None]
    down=(hz[2:,None]-bins[None,:])/np.diff(hz)[1:,None]
    return (np.maximum(0.,np.minimum(up,down))*2/(hz[2:]-hz[:-2])[:,None])

class Turn:
    """Pipecat Smart Turn v3.2 CPU. Evaluate at likely pauses, never on silence alone."""
    def __init__(self,path):
        opts=ort.SessionOptions()
        opts.intra_op_num_threads=1
        opts.inter_op_num_threads=1
        opts.execution_mode=ort.ExecutionMode.ORT_SEQUENTIAL
        self.net=ort.InferenceSession(str(Path(path).resolve(strict=True)),sess_options=opts,
                                      providers=['CPUExecutionProvider'])
        self.win=np.hanning(401)[:-1]
        self.bands=mel_bands()

    def features(self,pcm):
        x=audio(pcm)[-128000:]
        x=np.pad(x,(128000-len(x),0))
        x=(x-x.mean())/np.sqrt(x.var()+1e-7)
        frames=np.lib.stride_tricks.sliding_window_view(np.pad(x,200,mode='reflect'),400)[::160][:-1]
        power=np.abs(np.fft.rfft(frames*self.win,axis=-1).astype(np.complex64),dtype=np.float64)**2
        lm=np.log10(np.maximum(self.bands@power.T,1.e-10)).astype(np.float32)
        lm=np.maximum(lm,lm.max()-8)
        return np.ascontiguousarray((lm[None]+4)*.25,dtype=np.float32)

    def score(self,pcm16kFloat32numpyArray):
        f=self.features(pcm16kFloat32numpyArray)
        return float(self.net.run(None,{'input_features':f})[0].item())

if __name__=='__main__':
    import sys,time
    from ear import read_file
    model=Turn(sys.argv[1])
    for name in sys.argv[2:]:
        x=read_file(name)
        scores=[]
        for segment in (x[:len(x)//2],x):
            t=time.perf_counter()
            pr=model.score(np.pad(segment,(0,3200)))
            scores.append((round(pr,4),round(1000*(time.perf_counter()-t),2)))
        print(Path(name).name,'p,ms half/full',scores,flush=True)
