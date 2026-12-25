"""Synthesize locally with explicit selection of model and language. No network or voice cloning."""
import argparse,sys,re,json,os,time
from pathlib import Path
from refine import patch,correct
def prepare(text):
    # Expand the title, keep English API intact, protect ordinary words like דר.
    text=re.sub(r'(?<![א-ת])ד[״"]ר(?=\s+[א-ת])','דוקטור',text)
    text=re.sub(r'(?<![א-ת])([בכלמ])־(?=\d)',r'\1',text)
    text=re.sub(r'(?<![א-ת])([בלמכ])־(?=Zoom\b)',r'\1',text)
    return patch(re.sub(r'(?<![a-zA-Z])Zoom\b','זום',text))
def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('model',type=Path,help='BlueV3 bundle root, or authorized NeuTTS Mini 1 GGUF folder')
    p.add_argument('output',type=Path)
    p.add_argument('--engine',choices=['blue','mini'],default='blue')
    p.add_argument('--lang',choices=['he','en','fr','de'],default='he')
    p.add_argument('--voice')
    p.add_argument('--seed',type=int,default=11)
    p.add_argument('--steps',type=int,choices=[4,6,7,8,9,10,12],default=8)
    p.add_argument('--guidance',type=float,choices=[3,3.5,4,4.5,5],default=4.)
    p.add_argument('--address',choices=['m','f','model','auto'],default='model',
                   help='Single addressee in a Hebrew utterance, independent of voice')
    p.add_argument('--rate',type=float,default=1.,help='Blue speaking rate, 0.8 to 1.25')
    p.add_argument('--raw',action='store_true',help='Disable added Hebrew rules')
    p.add_argument('--verify-panel',action='store_true',help='Blue only. Write a new directory for the 12 reserve Hebrew cases.')
    a=p.parse_args()
    if not .8<=a.rate<=1.25 or (a.engine!='blue' and a.rate!=1.):p.error('Rate is for Blue, range 0.8 to 1.25')
    if a.address!='model' and (a.lang!='he' or a.raw or a.verify_panel):p.error('Use --address with a single Hebrew utterance and without --raw')
    if not a.model.is_dir():p.error('Supply an existing local model folder')
    if a.output.exists():p.error('Use a new output path')
    if a.engine=='mini' and (a.lang=='he' or a.verify_panel):p.error('No native Hebrew voice in NeuTTS Mini 1. Select blue.')
    if a.engine=='blue' and a.lang not in ['he','en']:p.error('This BlueV3 configuration provides Hebrew and English.')
    if a.voice and not re.fullmatch('[a-z]+',a.voice):p.error('Use a lowercase preset name')
    if a.verify_panel and a.lang!='he':p.error('Reserve mode is for Hebrew')
    if not a.verify_panel:
        text=sys.stdin.read().strip()
        if not text:p.error('Provide text via stdin')
        if a.lang!='he' and re.search('[א-ת]',text):p.error('Use --lang he with Blue for Hebrew or mixed text')
        if a.output.suffix.lower()!='.wav':p.error('Output must be WAV')
    from offline import restrict
    restrict(onnx=a.engine=='blue')
    import soundfile as sf, numpy as np
    if a.engine=='mini':
        from neutts import NeuTTSMini
        t=NeuTTSMini(str(a.model.resolve()),language=a.lang,seed=a.seed,neural_engine='off',telemetry=False)
        with sf.SoundFile(str(a.output),mode='x',samplerate=24000,channels=1,format='WAV',subtype='PCM_16') as f:
            f.write(t.infer(text,speaker=a.voice))
        return
    from blue_onnx import BlueTTS,prepare_text_for_synthesis
    from blue_onnx.ipa_text import tag_latin_runs
    t=BlueTTS(onnx_dir=str(a.model/'onnx'),style_json=str(a.model/'voices'/((a.voice or 'noa')+'.json')),precision='fp32')
    def synth(text,path):
        np.random.seed(a.seed)
        v=text if a.raw or a.lang!='he' else prepare(text)
        t0=time.perf_counter()
        if a.lang=='he' and not a.raw and ('המלח' in v or a.address!='model'):
            phones=t.tts.g2p.phonemize(tag_latin_runs(prepare_text_for_synthesis(v,'he',False),'he'),'he')
            if a.address!='model':
                from address import choose
                phones,trace=choose(prepare_text_for_synthesis(v,'he',False),phones,a.address)
                print('Address',trace['chosen'],'changes',len(trace['changes']),'skipped',len(trace['skipped']))
            x,r=t.synthesize(correct(v,phones),lang='he',text_is_phonemes=True,total_step=a.steps,cfg_scale=a.guidance,speed=a.rate)
        else:
            x,r=t.synthesize(v,lang=a.lang,total_step=a.steps,cfg_scale=a.guidance,speed=a.rate)
        elapsed=time.perf_counter()-t0
        if not np.isfinite(x).all() or np.std(x)<1e-4 or abs(x).max()>=1:raise ValueError('Invalid audio')
        with sf.SoundFile(str(path),mode='x',samplerate=r,channels=1,format='WAV',subtype='PCM_16') as f:f.write(x.squeeze())
        print(path.name,round(len(x)/r,2),'s, RTF',round(elapsed*r/len(x),3),flush=True)
        return v
    if not a.verify_panel:
        synth(text,a.output)
        return
    import csv
    a.output.mkdir()
    with (a.output/'observations.jsonl').open('x') as trace:
        for item in csv.DictReader(open(Path(__file__).parent/'checks/pairs.tsv'),delimiter='\t'):
            if item['split']!='reserve':continue
            src=item['he_input']
            v=synth(src,a.output/('he-'+item['id']+'.wav'))
            spoken=prepare_text_for_synthesis(v,'he',False)
            ipa=t.tts.g2p.phonemize(tag_latin_runs(spoken,'he'),'he')
            if not a.raw:ipa=correct(v,ipa)
            trace.write(json.dumps(dict(id=item['id'],input=src,spoken=spoken,ipa=ipa,reference=item['he_spoken']),ensure_ascii=False)+'\n')
            trace.flush()
if __name__=='__main__':main()
