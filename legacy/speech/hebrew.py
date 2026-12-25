"""Offline Hebrew voice auditions, paired controls and a small front-end ablation."""
from offline import restrict
restrict()
from pathlib import Path
import csv,json,sys,time,re,resource,hashlib,os
import numpy as np
import soundfile as sf
from blue_onnx import BlueTTS,load_voice_style,prepare_text_for_synthesis
from blue_onnx.ipa_text import tag_latin_runs
root,out=map(Path,sys.argv[1:3])
out.mkdir(exist_ok=True,parents=True)
for r in json.loads((root/'MANIFEST.json').read_text())['files']:
    p=root/r['path']
    if p.is_file() and p.suffix in ('.json','.onnx','.npz','.lex','.g2p'):
        with p.open('rb') as f:
            if hashlib.file_digest(f,'sha256').hexdigest()!=r['sha256']:raise ValueError(p)
def frontend(t,level):
    if level>=1:
        t=re.sub(r'(?<![א-ת])ד[״"]ר(?=\s+[א-ת])','דוקטור',t)
        t=re.sub(r'(?<![א-ת])([בכלמ])־(?=\d)',r'\1',t)
    if level>=2:
        t=re.sub(r'(?<![א-ת])([בלמכ])־(?=[A-Za-z])',r'\1',t)
        t=re.sub(r'(?<![a-zA-Z])Zoom\b','זום',t)
        t=re.sub(r'(?<![a-zA-Z])API\b','איי פי איי',t)
    return t
def norm(t):return re.sub('[^א-תa-zA-Z0-9]','',t).lower()
items=[r for r in csv.DictReader(open(Path(__file__).parent/'checks/pairs.tsv'),delimiter='\t') if r['split']=='dev']
tests=[]
for level in range(3):
    for row in items:
        s=frontend(row['he_input'],level)
        text=prepare_text_for_synthesis(s,'he',False)
        tests.append(dict(id=row['id'],level=level,input=row['he_input'],normalized=text,reference=row['he_spoken'],match=norm(text)==norm(row['he_spoken'])))
    print('Front end',level,'reference strings matched',sum(r['match'] for r in tests if r['level']==level))
(out/'normalizations.json').write_text(json.dumps(tests,ensure_ascii=False,indent=1))
load=time.perf_counter()
tts=BlueTTS(onnx_dir=str(root/'onnx'),style_json=str(root/'voices/noa.json'),precision='fp32')
print('Model load, before lazy G2P',time.perf_counter()-load)
def run(name,text,v='noa',seed=11,speed=1.,steps=8,lang='he',cfg=4.0):
    wav=out/(name+'.wav')
    if wav.exists() and wav.with_suffix('.json').exists():return
    style=load_voice_style([str(root/f'voices/{v}.json')])
    np.random.seed(seed)
    start=time.perf_counter()
    x,sr=tts.synthesize(text,lang=lang,total_step=steps,style=style,speed=speed,cfg_scale=cfg)
    sec=time.perf_counter()-start
    x=x.squeeze()
    spoken=prepare_text_for_synthesis(text,lang,False)
    ipa=tts.tts.g2p.phonemize(tag_latin_runs(spoken,lang),lang)
    assert np.all(np.isfinite(x)) and np.max(abs(x))<1 and np.std(x)>.001
    sf.write(str(wav),x,sr,subtype='PCM_16')
    rec=dict(file=name,lang=lang,voice=v,text=text,spoken=spoken,ipa=ipa,seed=seed,speed=speed,steps=steps,cfg=cfg,sr=sr,seconds=len(x)/sr,elapsed=sec,rtf=sec*sr/len(x),peak_dBFS=20*np.log10(float(np.max(abs(x)))),rssMiB=resource.getrusage(resource.RUSAGE_SELF).ru_maxrss/1024)
    wav.with_suffix('.json').write_text(json.dumps(rec,ensure_ascii=False,indent=2))
    print(name,round(sec,2),round(rec['seconds'],2),ipa,flush=True)
sea='בפעם הראשונה ששמעתי את הים, הייתי בת שמונה. הצמדתי צדף לאוזן, ולרגע, כל החדר נעלם.'
desk='שלושים שנה אחר כך, מצאתי את הצדף הזה במגירה של אבא. בפנים, בכתב היד שלו, היו שתי מילים. למקרה חירום.'
if 'cast' in sys.argv:
    for v in ['noa','maya','shira','yael','tamar']:
        run(v+'-sea',sea,v)
        run(v+'-desk',desk,v)
    run('noa-en','The first time I heard the ocean, I was eight. I held a shell to my ear, and for a second, the whole room disappeared.',lang='en')
if 'probe' in sys.argv:
    for row in items:
        for lang in ('he','en'):
            text=row[lang+'_input']
            run(lang+'-'+row['id'],text,lang=lang)
            if lang=='he' and frontend(text,2)!=text:
                run('new-'+row['id'],frontend(text,2))
    for steps in (6,8,12):
        for idx in (0,5,12,15,16,17):
            row=items[idx]
            run('steps%d-%s'%(steps,row['id']),frontend(row['he_input'],2),steps=steps)
