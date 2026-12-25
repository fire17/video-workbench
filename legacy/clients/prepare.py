"""Copy licensed, synthetic sampler audio into an untracked shared assets directory."""
from pathlib import Path
from hashlib import sha256
import argparse,json,shutil
root=Path(__file__).resolve().parent
p=argparse.ArgumentParser()
p.add_argument('--live',type=Path,default=root.parent/'live')
p.add_argument('--output',type=Path,default=root/'NativeAssets')
a=p.parse_args()
bank=json.loads((a.live/'bank.json').read_text(encoding='utf-8'))
labels=list(bank['voices'].items())
assert len(labels)==15 and bank['levels']==[6,50,97]
digests=set()
a.output.mkdir(exist_ok=True,parents=True)
for name,label in labels:
    assert name.isascii() and name.isalpha()
    for i in range(3):
        source=a.live/'bank'/f'{name}-0-{i}.mp3'
        digest=sha256(source.read_bytes()).hexdigest()
        assert source.stat().st_size>2000 and digest not in digests
        digests.add(digest)
        shutil.copyfile(source,a.output/source.name)
(a.output/'voices.tsv').write_text(''.join(f'{name}\t{label}\n' for name,label in labels),encoding='utf-8')
shutil.copyfile(root/'CREDITS.txt',a.output/'CREDITS.txt')
print('Prepared',len(digests),'unique audio assets')
