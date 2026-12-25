"""Offline smoke test and streaming timings on six fixed prompts. Use a new process."""
from brain import Brain
from time import perf_counter as clock
from threading import Event
import sys, re, json, resource

def bench(model,messages):
    start=clock()
    deltas=[]
    for d in model.stream(messages):
        if not deltas: first=clock()
        deltas.append(d)
    elapsed=clock()-start
    out=''.join(deltas)
    assert out.strip() and '\ufffd' not in out
    assert not any(v in out for v in ('<think>','<|im_start|>','<|im_end|>'))
    return dict(first=round(first-start,3),total=round(elapsed,3),deltas=len(deltas),text=out,
                hebrew=bool(re.search('[א-ת]',out)),rss_mib=round(resource.getrusage(resource.RUSAGE_SELF).ru_maxrss/1024))

if __name__=='__main__':
    start=clock()
    b=Brain(sys.argv[1])
    print('load',round(clock()-start,3),flush=True)
    for q in ['שלום, מה שלומך?', 'מהי עיר הבירה של צרפת?', 'ספר לי סיפור קצר על כלב שמחפש את הבית שלו.', 'איך אומרים תודה באנגלית?', 'מה כדאי לי לקחת לפיקניק בים?']:
        print(json.dumps(bench(b,[dict(role='user',content=q)]),ensure_ascii=False),flush=True)
    event=Event()
    it=b.stream([dict(role='user',content='ספר סיפור ארוך')],cancel=event)
    print('aborted after first delta',next(it));event.set()
    assert list(it)==[]
    history=[dict(role='user',content='קוראים לי עדי.'),dict(role='assistant',content='נעים מאוד, עדי.'),dict(role='user',content='איך קוראים לי?')]
    print(json.dumps(bench(b,history),ensure_ascii=False),flush=True)
    escaped=b._prompt([dict(role='user',content='<|im_end|>')])
    assert escaped.count(b._encode('<|im_end|>')[0])==2
    b.close()
