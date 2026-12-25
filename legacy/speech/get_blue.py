"""Fetch only public, pinned Hebrew/English inference assets and verify against the released manifest."""
import hashlib,json,sys,subprocess
from pathlib import Path
rev='e9fbcd90b01e0f265c176ce00533bb14fc329944'
base='https://huggingface.co/notmax123/BlueV3-onnx/resolve/'+rev+'/'
root=Path(sys.argv[1])
root.mkdir(exist_ok=True,parents=True)
def digest(p):
    with p.open('rb') as f: return hashlib.file_digest(f,'sha256').hexdigest()
def fetch(name,checksum=None):
    p=root/name
    if p.exists():
        if checksum and digest(p)!=checksum:raise ValueError(f'Mismatch: {p}. Use a clean destination.')
        return p
    if '--check' in sys.argv:raise FileNotFoundError(p)
    p.parent.mkdir(parents=True,exist_ok=True)
    temp=p.with_name(p.name+'.part')
    subprocess.run(['curl','-q','-fLSs','--proto','=https','--proto-redir','=https','--retry','2',base+name,'-o',str(temp)],check=True)
    if checksum and digest(temp)!=checksum:raise ValueError(f'Hash mismatch: {name}')
    temp.rename(p)
    return p
manifest=json.loads(fetch('MANIFEST.json','b6dee0ef132d2e77ff0572653d01cb695cf400344adcc7a7636b5c7d5aba812d').read_text())
names={'onnx/'+f for f in ['vocab.json','tts.json','stats.npz','uncond.npz','duration_predictor_style.onnx','text_encoder.onnx','vector_estimator.onnx','vocoder.onnx']}
names.update({'frontend/polyg2p_data/'+n for n in ['en.lex','en.g2p','en-large.g2p']})
names.add('frontend/renikud/model.onnx')
names.update({'voices/'+n+'.json' for n in 'noa maya yael shira tamar adam daniel ariel david emma ethan jonathan lily michael sara'.split()})
checks={r['path']:r['sha256'] for r in manifest['files']}
for name in sorted(names):fetch(name,checks[name])
print(len(names),'verified voice, frontend and acoustic assets')
for name in ['LICENSES.md','LICENSE.OpenRAIL-M','frontend/renikud/LICENSE']:fetch(name)
