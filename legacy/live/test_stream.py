"""Benchmark Hebrew ASR partials and lexical errors on synthetic listening-kit clips only."""
import argparse,json,re,time
from pathlib import Path
from streaming import Streaming
from ear import np,read_file

def edits(a,b):
    prev=list(range(len(b)+1))
    for i,w in enumerate(a):
        now=[i+1]
        for j,v in enumerate(b):
            now.append(min(prev[j]+int(w!=v),1+prev[j+1],1+now[j]))
        prev=now
    return prev[-1]

def check(models,selected,beam=False):
    asr=Streaming(models/'he',beam=beam)
    assert not asr.finish()
    cumulative=[]
    for clip in sorted(selected.glob('*.wav')):
        truth=json.loads(clip.with_suffix('.json').read_text())['source']
        x=read_file(clip)
        updates=[]
        t=time.perf_counter()
        for idx in range(0,len(x),512):
            partial=asr.append(x[idx:idx+512])
            if partial is not None:
                updates.append([round(min(len(x),idx+512)/16000,3),partial])
        t1=time.perf_counter()
        hypothesis=asr.finish()
        t2=time.perf_counter()
        assert asr.text==''
        a,b=[re.findall('[א-ת]+',s) for s in (truth,hypothesis)]
        assert a
        info=dict(clip=clip.name,reference=truth,recognized=hypothesis,reference_words=len(a),
            edits=edits(a,b),duration_s=len(x)/16000,updates=updates,compute_s=t2-t,flush_s=t2-t1)
        print(json.dumps(info,ensure_ascii=False),flush=True)
        cumulative.append(info)
    assert cumulative
    words=sum(r['reference_words'] for r in cumulative)
    n_edits=sum(r['edits'] for r in cumulative)
    compute=[r['compute_s'] for r in cumulative]
    flush=[r['flush_s'] for r in cumulative]
    starts=[r['updates'][0][0] for r in cumulative if r['updates']]
    count=len(cumulative)
    summary=dict(samples=count,exact=sum(r['edits']==0 for r in cumulative),
        unique_texts=len(set(r['reference'] for r in cumulative)),words=words,
        edits=n_edits,wer=n_edits/words,compute_s_p50_p95=np.percentile(compute,[50,95]).tolist(),
        flush_s_p50_p95=np.percentile(flush,[50,95]).tolist(),
        with_partials=len(starts),first_partial_input_s_p50=float(np.median(starts)) if starts else None,
        rtf=sum(compute)/sum(r['duration_s'] for r in cumulative))
    print(json.dumps(summary))

if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('models',type=Path)
    p.add_argument('selected',type=Path)
    p.add_argument('--beam',action='store_true')
    a=p.parse_args()
    check(a.models,a.selected,a.beam)
