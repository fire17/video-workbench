"""Speech direction with a live intensity cap. No dependencies for the planner."""
import re,math
VOICES=dict(noa='נועה',adam='אדם',shira='שירה',david='דוד',tamar='תמר',ariel='אריאל',emma='אמה',ethan='איתן',maya='מאיה',daniel='דניאל',lily='לילי',jonathan='יונתן',sara='שרה',michael='מיכאל',yael='יעל')
FEMALE={'noa','shira','tamar','emma','maya','lily','sara','yael'}
def clamp(x):
    return max(0.,min(100.,float(x)))
def plan(text,level=80,dynamic=True,style='chat',index=0,bias=0.):
    """A bounded prosody heuristic, with sentence-level steering and a separate style."""
    t=text.strip().lower()
    arc={'chat':.57,'story':.48,'calm':.28,'read':.42}.get(style,.55)
    if index and style=='story':arc+=.13*math.sin(index*1.24)+.1
    if re.search(r'פתאום|ואז|\bאבל\b|\bרגע\b|מאחורי|הדלת|suddenly|door|then |wait',t):arc+=.24
    if re.search(r'איזה כיף|סוף סוף|הצלח|וואו|יופי|ניצח|surprise|wow|finally|amazing',t):arc+=.29
    if '?' in t:arc+=.16
    if '!' in t:arc+=.22
    arc+=max(-.29,min(.29,bias))
    if re.search(r'לא מצחיק|לא הצלח|לא ניצח|נכשל|הלך לעולמו|נרדמ|שקט|בלחש|בחשאי|עצוב|ישנ|כואב|נפטר|מצטער|חרדה|מפחד|לישון|בשקט|sorry|quiet|asleep|passed away|grief',t):arc=min(arc,.22)
    if style=='calm':arc=min(arc,.42)
    if re.search(r'בסוף|בסך הכול|נרגע|נרגעתי|מתברר|מסתבר|turns out',t):arc*=.62
    power=clamp(level)*(min(1,max(.08,arc)) if dynamic else 1)
    p=power*.01
    return dict(level=round(power),speed=round((.97 if style=='calm' else 1.0)+p*.091,3),
                guidance=round(3.45+.55*p,2),pause=round((.27 if style=='story' else .145)+.12*(1-p)),
                seed=16 if p>=.71 else 27 if p>=.35 else 11)
def phrasing(t,e):
    # Retain questions, token order and semantic content. Direction affects pauses only.
    if e<28:return re.sub(r'!+$','.',t.replace('... ', ', '))
    if e<68:return t
    if re.search(r'^(?:רגע|פתאום|ואז|וואו|טוב|אוי|wait|wow|suddenly)[, ]',t,re.I):
        t=re.sub(r'^([^, ]+),?\s+',r'\1... ',t,count=1)
    if t.endswith('.') and not t.endswith('...'):t=t[:-1]+'!'
    return t

class Voice:
    """Call only inside network-restricted worker, with one request at a time."""
    def __init__(self,models):
        import numpy as np
        from blue_onnx import BlueTTS,load_voice_style
        from pathlib import Path
        self.root=Path(models)
        self.model=BlueTTS(onnx_dir=str(self.root/'onnx'),style_json=str(self.root/'voices/noa.json'),precision='fp32')
        self.styles={v:load_voice_style([str(self.root/'voices'/(v+'.json'))]) for v in VOICES}
        # Avoid two competing thread pools for G2P and the vocoder.
        from renikud_onnx import G2P
        import onnxruntime as ort,os
        opts=ort.SessionOptions()
        opts.intra_op_num_threads=int(os.getenv('ORT_NUM_THREADS','3'))
        opts.add_session_config_entry('session.intra_op.allow_spinning','0')
        self.model.tts.g2p.renikud=G2P(self.root/'frontend/renikud/model.onnx',session_options=opts)
        self.last=None
        self.memo={}
    def render(self,text,v='noa',level=65,dynamic=True,style='chat',index=0,address='model',steps=6,directed=None,bias=0.):
        import numpy as np
        from blue_onnx import prepare_text_for_synthesis
        from blue_onnx.ipa_text import tag_latin_runs
        from address import choose
        from speak import prepare
        from refine import correct
        cfg=plan(text,level,dynamic,style,index,bias)
        script=directed or phrasing(text,cfg['level'])
        lang='he' if re.search('[א-ת]',script) else 'en'
        clean=prepare(script) if lang=='he' else script
        normalized=prepare_text_for_synthesis(clean,lang,False)
        g=self.model.tts.g2p
        g.speaker=2 if v in FEMALE else 1
        g.target_speaker={'m':1,'f':2}.get(address,0)
        key=(lang,normalized,g.speaker,g.target_speaker)
        phon=self.memo.get(key)
        if phon is None:
            phon=self.model.tts.g2p.phonemize(tag_latin_runs(normalized,lang),lang)
            if len(self.memo)>96:self.memo.clear()
            self.memo[key]=phon
        if lang=='he':
            phon,meta=choose(normalized,phon,address)
            phon=correct(clean,phon)
        np.random.seed(cfg['seed'])
        x,sr=self.model.synthesize(phon,lang=lang,style=self.styles[v],text_is_phonemes=True,total_step=steps,cfg_scale=cfg['guidance'],speed=cfg['speed'])
        x=x.reshape(-1)
        if len(x)<1200 or not np.isfinite(x).all() or x.std()<1e-4:raise RuntimeError('Silent or invalid waveform')
        # Retain onset consonants and breaths, trim only outer padding.
        active=np.flatnonzero(np.abs(x)>.003)
        if active.size:x=x[max(0,active[0]-int(.062*sr)):active[-1]+int(.10*sr)]
        x=contour(x,sr,cfg['level'])
        x=x*min(.89/np.max(np.abs(x)),.119/max(x.std(),.02))
        tail=min(190,len(x)//3)
        ramp=np.linspace(0,1,tail)
        x[:tail]*=ramp;x[-tail:]*=ramp[::-1]
        self.last=dict(phon=phon,script=script,**cfg)
        return x.astype('float32'),sr
def contour(x,sr,level):
    """Pitch-synchronous adjustment of the *range* around the speaker's median F0."""
    import numpy as np,parselmouth as pm
    from parselmouth.praat import call
    scale=.81+.40*(level/100.)
    if abs(scale-1)<.025 or len(x)<sr*.35:return x
    s=pm.Sound(x,sampling_frequency=sr)
    try:
        m=call(s,'To Manipulation',.01,75,440)
        tier=call(m,'Extract pitch tier')
        arr=np.array([(call(tier,'Get time from index',k),call(tier,'Get value at index',k)) for k in range(1,call(tier,'Get number of points')+1)])
        if len(arr)<12:return x
        mid=np.median(arr[:,1])
        new=call('Create PitchTier','expressive',0,s.duration)
        for t,h in arr:
            dh=np.clip(np.log2(h/mid),-.47,.47)
            call(new,'Add point',t,h*2**((scale-1)*dh))
        call([new,m],'Replace pitch tier')
        y=call(m,'Get resynthesis (overlap-add)').values[0]
        if len(y)==len(x) and np.isfinite(y).all() and .7 < y.std()/x.std() < 1.4:return y
    except pm.PraatError:pass
    return x
