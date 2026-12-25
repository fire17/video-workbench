"""Verify/download the 8.7 MB Pipecat Smart Turn v3.2 CPU model (BSD-2-Clause)."""
import argparse,subprocess,tempfile
from pathlib import Path
from get_ear import check
URL='https://huggingface.co/pipecat-ai/smart-turn-v3/resolve/f766f81d3cfdf7737ac64aad813d91bbfd56bf93/smart-turn-v3.2-cpu.onnx'
HASH='2bb026316b14a660486a75b1733cd3fbab8c2fd0314dc9af7be49f8cca967e4f'

def fetch(root,verify_only=False):
    root.mkdir(exist_ok=True,parents=True)
    target=root/'turn.onnx'
    if not target.exists() and not verify_only:
        with tempfile.TemporaryDirectory(dir=root) as d:
            temp=Path(d)/'model.part'
            subprocess.run(['curl','-q','--proto','=https','--proto-redir','=https','-fsSL',
                            '--retry','2',URL,'-o',str(temp)],check=True)
            check(temp,HASH)
            target.hardlink_to(temp)
    check(target,HASH)
    print('Verified',target.name)

if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('directory',type=Path)
    p.add_argument('--check',action='store_true')
    args=p.parse_args()
    fetch(args.directory,args.check)
