"""CPU Hebrew/English voice detector and speech-to-text. Import only in an isolated Linux worker."""
from offline import restrict
restrict()

import math
from pathlib import Path
from threading import Lock
import numpy as np
import onnxruntime as ort

def audio(data):
    x = np.asarray(data, dtype=np.float32)
    if x.ndim != 1 or not np.isfinite(x).all():
        raise ValueError("Need finite mono float32 audio at 16 kHz")
    return np.ascontiguousarray(x.clip(-1.,1.))

class VAD:
    """Silero VAD v6.2.1 streaming adapter. Use one state per session, 512 samples per call."""
    def __init__(self, path):
        opts = ort.SessionOptions()
        opts.intra_op_num_threads=1
        opts.inter_op_num_threads=1
        self.net=ort.InferenceSession(str(Path(path).resolve(strict=True)),sess_options=opts,
                                      providers=["CPUExecutionProvider"])
        self.rate=np.asarray(16000,dtype=np.int64)
        self.reset()

    def reset(self):
        self.state=np.zeros((2,1,128),dtype=np.float32)
        self.x=np.zeros((1,64+512),dtype=np.float32)

    def score(self, pcm16k512float32):
        x=audio(pcm16k512float32)
        if len(x)!=512:
            raise ValueError("VAD needs one 32 ms block at 16 kHz")
        self.x[0,64:]=x
        score,self.state=self.net.run(None,{'input':self.x,'state':self.state,'sr':self.rate})
        self.x[0,:64]=x[-64:]
        return float(score[0,0])

class ASR:
    """CPU whisper.cpp. A call decodes one bounded utterance/window, not an incremental token delta."""
    def __init__(self, weights_path, threads=4):
        from pywhispercpp.model import Model
        path=Path(weights_path).resolve(strict=True)
        if not path.is_file():
            raise ValueError('Supply a local ggml file')
        self.model=Model(str(path),n_threads=int(threads),redirect_whispercpp_logs_to=None,
                         print_progress=False, print_realtime=False, print_timestamps=False,
                         context_params={'use_gpu':False}, no_context=True,
                         suppress_nst=True, no_timestamps=False, single_segment=True,
                         translate=False,temperature=0.,temperature_inc=0.)
        self.lock=Lock()

    def transcribe(self, pcm16kFloat32numpyArray, language='he', *, full=False, abort=None):
        x=audio(pcm16kFloat32numpyArray)
        if language not in ('he','en','auto'):
            raise ValueError('Supported hints are he, en and auto')
        if len(x)<2400 or not np.any(x):return ''
        if len(x)>29*16000:
            raise ValueError("Split longer turns into windows of 29 seconds or less")
        x=np.pad(x,(4800,min(12000,30*16000-len(x)-4800)))
        ctx=0 if full else min(1500,max(240,math.ceil((len(x)/320+48)/16)*16))
        with self.lock:
            result=self.model.transcribe(x,language=language,audio_ctx=ctx,abort_callback=abort,
                initial_prompt='שלום, מה נשמע?' if language=='he' else '',
                max_tokens=min(192,round(8*len(x)/16000)+9))
        if abort is not None and abort():return ''
        words=' '.join(s.text.strip() for s in result).strip().split()
        # On very short clips the decoder can emit a runaway loop. Only drop
        # an exact repeated suffix occurring 3+ times, preserving a double emphasis.
        for n in range(1,len(words)//3+1):
            while len(words)>=3*n and words[-3*n:-2*n]==words[-2*n:-n]==words[-n:]:
                del words[-n:]
        return ' '.join(words).rstrip('�').strip()

def read_file(wav):
    import subprocess
    path=Path(wav).resolve(strict=True)
    return np.frombuffer(subprocess.check_output(['ffmpeg','-nostdin','-v','error','-xerror','-protocol_whitelist','file','-i',str(path),
                '-ar','16000','-ac','1','-f','f32le','-']),'<f4')

if __name__=='__main__':
    import argparse, json, time
    p=argparse.ArgumentParser(description='Transcribe local audio files in short turns')
    p.add_argument('models',type=Path)
    p.add_argument('files',nargs='+')
    p.add_argument('--language',choices=('he','en','auto'),default='he')
    p.add_argument('--threads',type=int,default=4)
    p.add_argument('--turbo',action='store_true')
    p.add_argument('--full',action='store_true')
    args=p.parse_args()
    vad=VAD(args.models/'silero_vad.onnx')
    asr=ASR(args.models/('ggml-large-v3-turbo-q5_0.bin' if args.turbo else 'ggml-small-q5_1.bin'),args.threads)
    for path in args.files:
        x=read_file(path)
        vad.reset()
        blocks=np.pad(x,(0,-len(x)%512)).reshape(-1,512)
        t=time.perf_counter()
        v=[vad.score(b) for b in blocks]
        t1=time.perf_counter()
        text=asr.transcribe(x,args.language,full=args.full) if max(v,default=0)>.5 else ''
        print(json.dumps(dict(file=Path(path).name,duration=round(len(x)/16000,3),
                              vad_s=round(t1-t,4),peak_voice=max(v,default=0),
                              asr_s=round(time.perf_counter()-t1,3),text=text),ensure_ascii=False),flush=True)
