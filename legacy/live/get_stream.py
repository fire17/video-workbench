"""Get Yakov Kolani's Hebrew Zipformer2 66M (CC BY 4.0) from the pinned ivrit-ai mirror.
https://huggingface.co/thewh1teagle/zipformer2-66m-streaming-he
https://creativecommons.org/licenses/by/4.0/
"""
import argparse,subprocess,tempfile
from pathlib import Path
from get_ear import check
URL='https://huggingface.co/ivrit-ai/zipformer2-66m-streaming-he/resolve/ee769a2a13b887f91572eec349458bfb0fe79e7a/sherpa-onnx/'
FILES={
 'encoder.int8.onnx':'6c6febcb74a09435315a1d872a6539f6e7fc2c333533f14c74edc0e85c49ffcd',
 'decoder.int8.onnx':'feb03e7c8aa761593a9284a6fa1e91259be3702de75f630062256c1a59c5a906',
 'joiner.int8.onnx':'1d2c6d8e6dabc5eb52de52e95718e9bdfbffbfe7ead3808fb5ffd74e83bd9cae',
 'tokens.txt':'e4ebb5e72a6aeef47437a55fa2308ebbedb7c51c557de7a89bf965c23ea9af4a'
}
def fetch(root,verify_only=False):
    dest=root/'he'
    dest.mkdir(exist_ok=True,parents=True)
    for name,want in FILES.items():
        target=dest/name
        if not target.exists() and not verify_only:
            with tempfile.TemporaryDirectory(dir=dest) as d:
                temp=Path(d)/'model.part'
                subprocess.run(['curl','-q','--proto','=https','--proto-redir','=https','-fsSL',
                    '--retry','2',URL+name,'-o',str(temp)],check=True)
                check(temp,want)
                target.hardlink_to(temp)
        check(target,want)
        print('Verified',target.name)

if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('directory',type=Path)
    p.add_argument('--check',action='store_true')
    args=p.parse_args()
    fetch(args.directory,args.check)
