"""Download one public quantized model into an unused path. No account is used."""
from pathlib import Path
import hashlib, subprocess, tempfile, sys
URL='https://huggingface.co/unsloth/Qwen3.5-2B-GGUF/resolve/f6d5376be1edb4d416d56da11e5397a961aca8ae/Qwen3.5-2B-Q4_K_M.gguf'
SHA='aaf42c8b7c3cab2bf3d69c355048d4a0ee9973d48f16c731c0520ee914699223'
SIZE=1280835840

def verify(path):
    p=Path(path)
    with p.open('rb') as io:
        if p.stat().st_size!=SIZE or hashlib.file_digest(io,'sha256').hexdigest()!=SHA:
            raise ValueError('Unexpected model bytes. Use a fresh destination.')
    return p

def fetch(path, check=False):
    p=Path(path)
    if p.exists() or check:
        return verify(p)
    p.parent.mkdir(parents=True,exist_ok=True)
    with tempfile.TemporaryDirectory(dir=p.parent) as stage:
        tmp=Path(stage)/'artifact'
        subprocess.run(['curl','-q','-fsSL','--retry','2','--proto','=https','--proto-redir','=https',
                        '--max-filesize',str(SIZE),URL,'-o',str(tmp)],check=True)
        verify(tmp)
        p.hardlink_to(tmp)
    return p

if __name__=='__main__':
    print('Verified',fetch(sys.argv[1], '--check' in sys.argv))
