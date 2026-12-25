"""Optional addressee control for Modern Hebrew. Independent of speaker identity."""
import re
from inflections import ADDRESS,PRESENT,M_CUES,F_CUES,F_WORDS,ADVERBS,unpoint
# Keep compatibility with the original single-word audit.
FORMS={k:v[2:] for k,v in ADDRESS.items()}
FORMS['רוצה']=PRESENT['רוצה'][2:]
READINGS={**FORMS,**{k:v[2:] for k,v in PRESENT.items()}}
TOKEN=re.compile(r'[א-ת][א-ת\u0591-\u05bd\u05bf\u05c1\u05c2\u05c4\u05c5\u05c7]*')
def infer(text):
    words=list(TOKEN.finditer(text))
    raw=[t.group() for t in words]
    keys=list(map(unpoint,raw))
    genders=set()
    for i,w in enumerate(keys):
        head=(not i or re.search('[,;:!?…—.\n]',text[words[i-1].end():words[i].start()]))
        if w=='אתה' or (head and w in M_CUES):genders.add('m')
        if head and w in F_CUES:genders.add('f')
        if w=='את' and '\u05b6' not in raw[i] and i+1<len(keys):
            j=i+1+(keys[i+1] in ADVERBS)
            if j<len(keys) and keys[j] in F_WORDS and all(text[words[n].end():words[n+1].start()].isspace() for n in range(i,j)):
                genders.add('f')
    return next(iter(genders)) if len(genders)==1 else None

def choose(text,ipa,target):
    """One utterance, one addressee. Abstain on mixed scripts or uncertain alignment."""
    if target not in ('m','f','auto','model'):raise ValueError('Unknown addressee')
    src=unpoint(text)
    hint=infer(text)
    choice=hint if target=='auto' else target
    log={'request':target,'detected':hint,'chosen':choice,'changes':[],'skipped':[]}
    if not choice or choice=='model':return ipa,log
    if not (ipa.startswith('<he>') and ipa.endswith('</he>')) or re.search('[a-zA-Z0-9<>]',src) or '<' in ipa[4:-5]:
        log['skipped'].append('mixed-language input');return ipa,log
    tokens=list(TOKEN.finditer(text))
    raw=[t.group() for t in tokens]
    ws=list(map(unpoint,raw))
    spans=[s for s in re.finditer(r"[a-zʔˈʁχʃʒɡʦʤʧˌ]+",ipa) if 4<=s.start()<len(ipa)-5]
    if len(ws)!=len(spans):
        log['skipped'].append('token mismatch');return ipa,log
    out=ipa
    for i in reversed(range(len(ws))):
        key=ws[i];span=spans[i]
        if key not in READINGS or raw[i]!=key:continue
        observed=span.group()
        if key in PRESENT:
            j=i-1
            if j>=0 and ws[j] in ADVERBS:j-=1
            if j<0 or ws[j] not in ('אתה','את'):continue
            if ws[j]=='את' and ('\u05b6' in raw[j] or spans[j].group().replace('ˈ','').replace('ʔ','')=='et'):continue
            if not all(text[tokens[n].end():tokens[n+1].start()].isspace() for n in range(j,i)):continue
        if key=='לך' and observed=='lˈeχ':continue
        def norm(s):return s.replace('ˈ','').replace('ʔ','').replace('h','').replace('g','ɡ')
        if norm(observed) not in map(norm,READINGS[key]):
            log['skipped'].append([key,observed]);continue
        forced=READINGS[key][choice=='f']
        if observed!=forced:
            log['changes'].append([i,key,observed,forced])
            out=out[:span.start()]+forced+out[span.end():]
    return out,log
