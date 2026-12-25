"""Run in speech with python -B test_address.py [folder from auditions.py]."""
from address import FORMS,choose,unpoint
from pathlib import Path
import re,json,sys
from collections import defaultdict
def basic():
    for key,(a,b) in FORMS.items():
        for source,want,mode in [(a,b,'f'),(b,a,'m')]:
            pre,ipa=('את ','ʔˈat ') if key=='רוצה' else ('','')
            res,log=choose(pre+key,'<he>'+ipa+source+'.</he>',mode)
            assert res=='<he>'+ipa+want+'.</he>',key
    for t,p,g in [('לך הביתה','lˈeχ habˈajta','f'),('אני רוצה','ʔanˈi ʁotsˈe','f'),
              ('לך','leχˈa','auto'),('אפשר לקחת','ʔefʃˈaʁ lakˈaχat','f'),
              ('אתה יודע, תגידי לך','ʔatˈa jodˈea taɡˈidi leχˈa','auto'),
              ('זה לך','leχˈa','f'),('לך Zoom','leχˈa zum','f')]:
        p='<he>'+p+'</he>'
        assert choose(t,p,g)[0]==p,t
    assert choose('תגידי, יש לך','<he>taɡˈidi, jˈeʃ leχˈa</he>','auto')[0].endswith('lˈaχ</he>')
    print('Lexicon paths',len(FORMS)*2,'guard and inference cases',8)
def panel(d):
    groups=defaultdict(list)
    rows=json.loads((d/'panel.json').read_text())
    expected=['leχˈa','lˈaχ','ʔotχˈa','ʔotˈaχ','ʁotsˈe','ʁotsˈa','ʔamˈaʁta','ʔamˈaʁt']
    ctx=0
    for r in rows:
        info=json.loads((d/(Path(r['file']).stem+'.json')).read_text())
        assert info['source']==r['text']==unpoint(r['marked'])
        assert not info['control']['skipped']
        if r['group']=='pairs':
            groups[(r['voice'],r['title'])].append((info,r))
            for word in r['title'].split(' · '):
                phoneme=FORMS[word][r['target']=='f']
                assert word in re.findall('[א-ת]+',info['source']) and re.split('[ .,?!]+',info['ipa'][4:-5]).count(phoneme)==re.findall('[א-ת]+',info['source']).count(word),r
        if r['group']=='context':
            assert info['model_ipa']==info['ipa'] and expected[ctx] in re.split('[ .,?!]+',info['ipa'][4:-5])
            assert info['control']['request']=='model'
            ctx+=1
    for (a,b) in groups.values():
        for k in ['source','speaker','rate','seed','cfg','steps']:assert a[0][k]==b[0][k]
        assert a[0]['ipa']!=b[0]['ipa']
        assert [a[1]['target'],b[1]['target']]==['m','f']
    assert len(rows)==78 and len(groups)==28 and ctx==8
    print('Matched pronunciation pairs',len(groups),'context-only forms',ctx,'panel files',len(rows))
if __name__=='__main__':
    basic()
    if len(sys.argv)>1: panel(Path(sys.argv[1]))
