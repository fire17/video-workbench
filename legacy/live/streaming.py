"""Stateful Hebrew ASR for local workers. One instance per conversation, reset per user turn.
Model by Yakov Kolani (thewh1teagle/zipformer2-66m-streaming-he), mirrored by ivrit-ai, CC BY 4.0.
"""
from ear import np, audio, Path

class Streaming:
    def __init__(self,path,threads=1,beam=False):
        import sherpa_onnx
        p=Path(path)
        files={n:str((p/(n+'.int8.onnx')).resolve(strict=True)) for n in ('encoder','decoder','joiner')}
        self.net=sherpa_onnx.OnlineRecognizer.from_transducer(
            **files,tokens=str((p/'tokens.txt').resolve(strict=True)),
            model_type='zipformer2',num_threads=threads,
            decoding_method='modified_beam_search' if beam else 'greedy_search')
        self.reset()
    def reset(self):
        self.stream=self.net.create_stream()
        self.text=''
    def feed(self,pcm16kFloat32numpyArray,final=False):
        x=audio(pcm16kFloat32numpyArray)
        if len(x):self.stream.accept_waveform(16000,x)
        if final:
            self.stream.accept_waveform(16000,np.zeros(24000,np.float32))
            self.stream.input_finished()
        changed=False
        while self.net.is_ready(self.stream):
            self.net.decode_stream(self.stream)
            changed=True
        if changed:self.text=self.net.get_result(self.stream).strip()
        out=self.text
        if final:self.reset()
        return out
    def append(self, samples):
        """Pass the next block at 16 kHz. Replace partial text when a string is returned."""
        previous=self.text
        now=self.feed(samples)
        return now if now!=previous else None
    def finish(self):
        """Consume a synthetic tail immediately, returning the final string and resetting state."""
        return self.feed([],final=True)
    def transcribe(self, pcm16kFloat32numpyArray, language='he'):
        if language!='he':raise ValueError('Hebrew only')
        self.reset()
        return self.feed(pcm16kFloat32numpyArray,final=True)

if __name__=='__main__':
    import argparse, time
    from ear import read_file
    p=argparse.ArgumentParser()
    p.add_argument('directory')
    p.add_argument('clips',nargs='+')
    p.add_argument('--beam',action='store_true')
    p.add_argument('--partials',action='store_true')
    args=p.parse_args()
    he=Streaming(args.directory,beam=args.beam)
    for name in args.clips:
        x=read_file(name)
        t=time.perf_counter()
        for start in range(0,len(x),512):
            partial=he.append(x[start:start+512])
            if args.partials and partial is not None:
                print('partial',round(min(start+512,len(x))/16000,3),partial,flush=True)
        tx=he.finish()
        print(Path(name).name,round(time.perf_counter()-t,3),tx,flush=True)
