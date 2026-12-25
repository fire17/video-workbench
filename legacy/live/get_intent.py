"""Sentence Transformers multilingual MiniLM, pinned AVX2 ONNX release."""
from pathlib import Path
import sys,subprocess,tempfile
from get_ear import check
base='https://huggingface.co/sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2/resolve/e8f8c211226b894fcb81acc59f3b34ba3efd5f42/'
files={'onnx/model_quint8_avx2.onnx':'98a01d88b7de996cdea58c32ca71208c09968d143798814b2ea09d3439dc334f','tokenizer.json':'2c3387be76557bd40970cec13153b3bbf80407865484b209e655e5e4729076b8'}
def fetch(root,verify_only=False):
    dest=Path(root)/'intent';dest.mkdir(parents=True,exist_ok=True)
    for k,h in files.items():
        f=dest/Path(k).name
        if not f.exists() and not verify_only:
            with tempfile.TemporaryDirectory(dir=dest) as tmp:
                new=Path(tmp)/'download'
                subprocess.run(['curl','-q','--proto','=https','--proto-redir','=https','-fsSL','--retry','2',base+k,'-o',str(new)],check=True)
                check(new,h);f.hardlink_to(new)
        check(f,h);print('Verified',f.name)
if __name__=='__main__':fetch(sys.argv[1],'--check' in sys.argv)
