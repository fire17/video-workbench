"""Fetch or verify the pinned Silero VAD and quantized multilingual Whisper models."""
import argparse,hashlib,subprocess,tempfile
from pathlib import Path
models={
  'silero_vad.onnx':(
    'https://raw.githubusercontent.com/snakers4/silero-vad/7e30209a3e901f9842f81b225f3e93d8199902b1/src/silero_vad/data/',
    '1a153a22f4509e292a94e67d6f9b85e8deb25b4988682b7e174c65279d8788e3'),
  'ggml-small-q5_1.bin':(
    'https://huggingface.co/ggerganov/whisper.cpp/resolve/5359861c739e955e79d9a303bcbc70fb988958b1/',
    'ae85e4a935d7a567bd102fe55afc16bb595bdb618e11b2fc7591bc08120411bb'),
  'ggml-large-v3-turbo-q5_0.bin':(
    'https://huggingface.co/ggerganov/whisper.cpp/resolve/5359861c739e955e79d9a303bcbc70fb988958b1/',
    '394221709cd5ad1f40c46e6031ca61bce88931e6e088c188294c6d5a55ffa7e2')
}

def check(path,want):
    with path.open('rb') as f:
        if hashlib.file_digest(f,'sha256').hexdigest()!=want:
            raise ValueError(f"SHA-256 mismatch on {path.name}")

def fetch(root,verify_only=False,turbo=False):
    root.mkdir(parents=True,exist_ok=True)
    for name,(url,want) in models.items():
        if 'turbo' in name and not turbo:continue
        target=root/name
        if not target.exists() and not verify_only:
            with tempfile.NamedTemporaryFile(dir=root,delete_on_close=False) as f:
                f.close()
                tmp=Path(f.name)
                subprocess.run(['curl','-q','--proto','=https','--proto-redir','=https','-fsSL',
                    '--retry','2',url+name,'-o',str(tmp)],check=True)
                check(tmp,want)
                target.hardlink_to(tmp)
        check(target,want)
        print('Verified',name)

if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('directory',type=Path)
    p.add_argument('--check', action='store_true')
    p.add_argument('--turbo', action='store_true')
    a=p.parse_args()
    fetch(a.directory,a.check,a.turbo)
