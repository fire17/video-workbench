"""Render independent, shareable Hebrew takes with matched words."""
from offline import restrict
restrict()
from emote import Voice,VOICES,plan
from pathlib import Path
import sys,json,time,re
import numpy as np, soundfile as sf
parts=[
 ['רגע, זאת באמת את? וואו, כמה התגעגעתי.', 'רגע. זאת באמת את? וואו, כמה התגעגעתי!', 'רגע... זאת באמת את?! וואו! כמה התגעגעתי!'],
 ['אתמול בלילה היה שקט מוזר בבית.', 'אתמול בלילה היה שקט מוזר בבית.', 'אתמול בלילה... היה שקט מוזר בבית.'],
 ['ואז שמעתי שלוש דפיקות בדלת.', 'ואז, שמעתי שלוש דפיקות בדלת.', 'ואז... שמעתי שלוש דפיקות בדלת!'],
 ['פתחתי את הדלת. אף אחד.', 'פתחתי את הדלת. אף אחד?', 'פתחתי את הדלת... אף אחד!'],
 ['פתאום משהו זז לי בין הרגליים.', 'פתאום, משהו זז לי בין הרגליים!', 'פתאום... משהו זז לי בין הרגליים!'],
 ['בסוף זה היה החתול של השכנים.', 'בסוף, זה היה החתול של השכנים.', 'בסוף... זה היה החתול של השכנים!'],
 ['הוא בא לבקש ארוחת ערב.', 'הוא בא לבקש ארוחת ערב.', 'הוא בא לבקש... ארוחת ערב!']]
levels=[6,50,97]
if __name__=='__main__':
    dest=Path(sys.argv[2]);dest.mkdir(exist_ok=True,parents=True)
    model=Voice(sys.argv[1])
    data={'voices':VOICES,'levels':levels,'lines':[p[1] for p in parts],'curve':[.87]+[round(plan(p[1],100,True,'story',i)['level']/100,2) for i,p in enumerate(parts[1:])]}
    (dest/'cast.json').write_text(json.dumps(data,ensure_ascii=False,indent=2))
    print(data,flush=True)
    for i in range(len(parts)):
        assert len({re.sub(r'[^א-ת]','',t) for t in parts[i]})==1
        for v in VOICES:
            for j,l in enumerate(levels):
                name=f'{v}-{i}-{j}';p=dest/(name+'.wav');q=dest/(name+'.json')
                if p.exists() and q.exists():continue
                t=time.perf_counter()
                x,s=model.render(parts[i][1],v,l,False,'story',i,'model',7,parts[i][j])
                elapsed=time.perf_counter()-t
                assert np.isfinite(x).all() and .012<x.std()<.23 and np.max(np.abs(x))<.99
                sf.write(p,x,s)
                q.write_text(json.dumps(dict(name=name,sr=s,duration=len(x)/s,seconds=elapsed,**model.last),ensure_ascii=False))
                print(name,round(elapsed,2),round(len(x)/s,2),model.last['phon'],flush=True)
