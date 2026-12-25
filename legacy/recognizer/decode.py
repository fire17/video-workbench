"""Prepare 16k PCM with ffmpeg. No network or model downloads."""
from pathlib import Path
import argparse,subprocess,concurrent.futures as cf,json
p=argparse.ArgumentParser()
p.add_argument('bank',type=Path)
p.add_argument('selected',type=Path)
p.add_argument('cache',type=Path)
a=p.parse_args()
a.cache.mkdir(parents=True,exist_ok=True)
def decode(pair):
    k,v=pair
    dst=a.cache/(k+'.pcm')
    if dst.exists():return
    subprocess.run(['ffmpeg','-nostdin','-loglevel','error','-y','-i',str(v),'-ac','1','-ar','16000','-f','s16le',str(dst)],check=True)
items={p.stem:p for p in sorted(a.bank.glob('*-*-*.mp3'))}
items.update({'other_'+p.stem:p for p in sorted(a.selected.glob('*.wav'))})
sentences={}
split={}
for k,v in items.items():
    if k.startswith('other_'):
        s=json.loads(v.with_suffix('.json').read_text())['source']
        idx=sentences.setdefault(s,len(sentences))
        split[k]='negative-dev' if idx%3==0 else 'negative-test'
    else:
        speaker=k.split('-')[0]
        split[k]='train' if speaker in 'noa adam shira david tamar ariel emma ethan'.split() else 'dev' if speaker in ['maya','daniel'] else 'test'
assert len(items)==399
(a.cache/'split.json').write_text(json.dumps(split,indent=1))
with cf.ThreadPoolExecutor(4) as pool:list(pool.map(decode,items.items()))
print('decoded',len(items))
