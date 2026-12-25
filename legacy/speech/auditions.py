"""Synthesize the Hebrew listening panel offline. Usage: python auditions.py MODEL OUT."""
from offline import restrict
restrict()
from pathlib import Path
import numpy as np, soundfile as sf
from blue_onnx import BlueTTS,load_voice_style
from address import choose,unpoint
import json,sys,time,hashlib,functools,re
root,out=map(Path,sys.argv[1:3])
out.mkdir(exist_ok=True,parents=True)
voices=dict(noa='נועה',tamar='תמר',maya='מאיה',adam='אדם',daniel='דניאל',ariel='אריאל')
t=BlueTTS(onnx_dir=str(root/'onnx'),style_json=str(root/'voices/noa.json'),precision='fp32')
voice={v:load_voice_style([str(root/'voices'/(v+'.json'))]) for v in voices}
records=[]
@functools.lru_cache(None)
def phones(s):return t.tts.g2p.phonemize(s,lang='he')
def make(id,group,title,v,target,marked,detail,variant='new',seed=27,rate=1.055,steps=8,cfg=3.5,custom=None,how='explicit'):
    raw=unpoint(marked)
    given=custom or raw
    before=phones(given)
    ipa,log=choose(given,before,target if target and how=='explicit' else 'model')
    config=dict(id=id,source=given,speaker=v,ipa=ipa,seed=seed,rate=rate,steps=steps,cfg=cfg)
    digest=hashlib.sha256(json.dumps(config,sort_keys=True).encode()).hexdigest()
    meta=out/(id+'.json');p=out/(id+'.wav')
    if meta.exists() and p.exists() and json.load(open(meta))['digest']==digest:
        info=json.load(open(meta))
    else:
        np.random.seed(seed);start=time.monotonic()
        a,sr=t.synthesize(ipa,lang='he',style=voice[v],text_is_phonemes=True,total_step=steps,cfg_scale=cfg,speed=rate)
        run=time.monotonic()-start
        assert np.all(np.isfinite(a)) and np.std(a)>.003 and max(abs(a))<1
        sf.write(p,a,sr,subtype='PCM_16')
        info=dict(digest=digest,seconds=len(a)/sr,render=run)
    info.update(config,model_ipa=before,control=log)
    meta.write_text(json.dumps(info,ensure_ascii=False,indent=2))
    print(id,ipa,log['skipped'],round(info['seconds'],2),flush=True)
    records.append(dict(file=id+'.mp3',group=group,title=title,voice=voices[v],target=target,variant=variant,text=raw,marked=marked,detail=detail))
pairs=[
 ('window','לך','שמרתי {לְךָ|לָךְ} מקום ליד החלון.',list(voices)),
 ('mine','שלך','זה {שֶׁלְּךָ|שֶׁלָּךְ}? מצאתי את זה על הספה.',['adam','tamar']),
 ('message','קיבלת','רגע, {קִיבַּלְתָּ|קִיבַּלְתְּ} את ההודעה שלי?',['maya','daniel']),
 ('find','אותך','חיפשתי {אוֹתְךָ|אוֹתָךְ} בכל מקום.',['tamar','adam']),
 ('with','איתך','אני {אִיתְּךָ|אִיתָּךְ}, מה שלא יהיה.',['noa','ariel']),
 ('keys','שמת','איפה {שַׂמְתָּ|שַׂמְתְּ} את המפתחות?',['daniel','noa']),
 ('hear','לך · שמעת','השארתי {לְךָ|לָךְ} הודעה. {שָׁמַעְתָּ|שָׁמַעְתְּ} אותה?',['adam','maya']),
 ('know','ידעת','איך {יָדַעְתָּ|יָדַעְתְּ} שזה אני?',['ariel','tamar']),
 ('here','אצלך','{אֶצְלְךָ|אֶצְלֵךְ} או אצלי?',['maya','adam']),
 ('said','אמרת · לך','אתמול {אָמַרְתָּ|אָמַרְתְּ} שאין {לְךָ|לָךְ} זמן.',['daniel','noa']),
 ('for','בשבילך','זה {בִּשְׁבִילְךָ|בִּשְׁבִילֵךְ}. כן, במיוחד {בִּשְׁבִילְךָ|בִּשְׁבִילֵךְ}.',['tamar','ariel']),
 ('look','ראית','{רָאִיתָ|רָאִיתְ}? בסוף זה הסתדר.',['adam','noa'])]
for i,(name,title,template,vs) in enumerate(pairs):
    for v in vs:
        for k,g in enumerate('mf'):
            marked=re.sub(r'\{(.*?)\|(.*?)\}',lambda m:m.group(k+1),template)
            seed,rate,guide={('window','daniel'):(58,1.065,3.5),('mine','tamar'):(16,1.075,4.)}.get((name,v),(31+i,1.045,3.5))
            make(f'{name}-{v}-{g}','pairs',title,v,g,marked,'אותו כתיב, אותו קול. צורת הפנייה נבחרה במפורש.',seed=seed,rate=rate,cfg=guide)
for v in voices:
    make('cast-'+v,'voices','וידוי קטן',v,'','טוב, יש לי וידוי קטן. כל הדרך לכאן חשבתי מה להגיד, ועכשיו שכחתי הכול.','אותו משפט ואותן הגדרות בכל הקולות.')
for i,(title,v,m,f) in enumerate([
 ('תגיד או תגידי','noa','תגיד, איך היה לְךָ אתמול?','תגידי, איך היה לָךְ אתמול?'),
 ('עייף או עייפה','ariel','אם אתה עייף, אני אחליף אוֹתְךָ.','אם את עייפה, אני אחליף אוֹתָךְ.'),
 ('רוצה קפה','maya','אתה רוֹצֶה קפה?','את רוֹצָה קפה?'),
 ('זוכר או זוכרת','adam','אתה זוכר מה אָמַרְתָּ לי אז?','את זוכרת מה אָמַרְתְּ לי אז?')]):
    for g,marked in zip('mf',[m,f]):
        make('ctx%d-%s'%(i,g),'context',title,v,g,marked,'המודל קיבל טקסט ללא ניקוד. ההגייה נקבעה לפי ההקשר בלבד.',seed=52+i,how='model')
styles=[
 ('door','הכתובת','tamar','תקשיב, אני ליד הדלת. רגע, אוי, אני בבניין הלא נכון.','תקשיב, אני ליד הדלת. רגע. אוי... אני בבניין הלא נכון!'),
 ('tip','קצה הלשון','ariel','רגע, רגע, אל תגידי לי. אני יודע את זה. נו, זה על קצה הלשון.','רגע רגע! אל תגידי לי, אני יודע את זה. נו... זה על קצה הלשון!'),
 ('cake','העוגה','noa','אמא, אל תכעסי. זוכרת את העוגה ששמרנו למחר? אז היא הייתה ממש טעימה.','אמא? אל תכעסי! זוכרת את העוגה ששמרנו למחר? אז... היא הייתה ממש טעימה!'),
 ('late','בדרך','daniel','אני כבר בדרך. טוב, האמת היא שרק עכשיו יצאתי מהמיטה.','אני כבר בדרך! טוב, האמת היא... שרק עכשיו יצאתי מהמיטה.')]
for i,(key,title,v,plain,performed) in enumerate(styles):
    assert re.findall('[א-ת]+',plain)==re.findall('[א-ת]+',performed)
    make(key+'-base','style',title,v,'',plain,'קריאת בסיס בהגדרות הרגילות של המנוע.',variant='base',seed=11,rate=1,cfg=4)
    make(key+'-new','style',title,v,'',performed,'אותו קול ואותן מילים. שינינו את הפיסוק, הגברנו מעט את הקצב ובחרנו ביצוע אחר.',seed=16,rate=1.075,cfg=4)
(out/'panel.json').write_text(json.dumps(records,ensure_ascii=False,indent=1))
records.clear()
for i,(v,g,s,seed,speed,cfg) in enumerate([
    ('noa','m','תגיד, יש לך שנייה?',107,1.065,3.5),
    ('adam','f','בשבילך? תמיד! מה קרה?',16,1.075,4.),
    ('noa','m','תקשיב, אני כבר רבע שעה מחפשת את הטלפון שלי.',16,1.075,4.),
    ('adam','f','רגע, אז מאיזה טלפון את מתקשרת אליי עכשיו?',58,1.065,3.5),
    ('noa','m','טוב... בוא נשאיר את זה בינינו, בסדר?',16,1.075,4.),
    ('adam','f','כן, בטח. אני רק מספר לאמא.',16,1.075,4.)]):
    make(f'phone-{i}','dialogue','בינינו',v,g,s,'',seed=seed,rate=speed,cfg=cfg)
(out/'scene.json').write_text(json.dumps(records,ensure_ascii=False,indent=1))
