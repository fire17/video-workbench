"""Adversarial address probes. Compare by substituting the previous choose function, if supplied."""
import argparse,csv,json,subprocess,collections,importlib.util
from pathlib import Path
from address import TOKEN,unpoint,choose
from inflections import PRESENT,ADDRESS
import make_hints
base=Path(__file__).resolve().parent

def scenarios(name):
    with (base/'checks'/('address_'+name+'.tsv')).open() as fp:
        return list(csv.DictReader(fp,delimiter='\t'))

def score(fn,rows):
    counts=collections.Counter()
    missed=[]
    for row in rows:
        tokens=TOKEN.findall(row['text'])
        index=int(row['position'])
        # Only the marked target is a model input hypothesis. The other tokens
        # are alignment placeholders and do not purport to be a full transcription.
        slots=['ʔˈat' if k=='את' else 'z' for k in tokens]
        if row['object_marker']!='-':
            obj=int(row['object_marker'])
            assert tokens[obj]=='את' and obj!=index
            slots[obj]='ʔˈet'
        slots[index]=row['supplied']
        prompt='<he>'+' '.join(slots)+'</he>'
        slots[index]=row['expected']
        expected='<he>'+' '.join(slots)+'</he>'
        result=fn(row['text'],prompt,row['mode'])[0]
        if result!=expected:missed.append(row['text'])
        counts[(row['task'],result==expected)]+=1
    return {k: [counts[k,True],counts[k,True]+counts[k,False]] for k in ('repair','guard')},missed

def jsprobe(pairs):
    path=base/'hints.js'
    assert path.read_text()==make_hints.build()
    js="""require(process.argv[1])
    const rows=JSON.parse(require('fs').readFileSync(0,'utf8'))
    process.stdout.write(JSON.stringify(rows.map(([t,g])=>{const h=hebrewHints(t,g);return [h,hebrewHints(h,g)]})))"""
    results=json.loads(subprocess.check_output(['node','-e',js,str(path)],input=json.dumps(pairs,ensure_ascii=False).encode()))
    for ((t,g,expected),(h,again)) in zip(pairs,results):
        assert unpoint(t)==unpoint(h) and h==again,(t,g,h,again)
        assert h==expected,(t,g,expected,h)
    return len(pairs)

def controls():
    cases=[]
    for k,(m,f,a,b) in PRESENT.items():
        for pref,phone,g,hint,input_phone,expected in [('את','ʔˈat','f',f,a,b),('אתה','ʔatˈa','m',m,b,a)]:
            phrase=pref+' '+k
            cases.append((phrase,'auto',pref+' '+hint))
            assert choose(phrase,'<he>'+phone+' '+input_phone+'</he>','auto')[0]=='<he>'+phone+' '+expected+'</he>'
            for neutral in ['אני','היא','הוא','אנחנו']:
                cases.append((neutral+' '+k,g,neutral+' '+k))
    for t in ['היא תגיד לך מתי לצאת.','יש לך הזמנה?','אתה יודע, בואי נביא לך מתנה.','מה קורה אצלך?']:
        cases.append((t,'auto',t))
    for t in ['לך הביתה.','תיכף אני רוצה לקחת מים.','צלחת מרק ליד הצלחת.','הצלחת לבנה.','שאלת המחקר פתוחה.',
              'ראיתי אֶת עונה שלוש.','המלך מולך כאן.','שמרתי לָךְ מקום.','מי שמת זוכרים אותו.','חיפשתי אותך ב-Zoom','יש לך 2 הודעות']:
        cases.append((t,'m',t))
    return cases

def panel(folder):
    pairs=[]
    for row in json.loads((folder/'panel.json').read_text()):
        if row['group']!='pairs':continue
        rec=json.loads((folder/Path(row['file']).with_suffix('.json')).read_text())
        assert choose(row['text'],rec['model_ipa'],row['target'])[0]==rec['ipa']
        pairs.append((row['text'],row['target'],row['marked']))
    return pairs

def stress():
    # Check invariants alone. Deliberately random strings have no gold pronunciation.
    js="""require(process.argv[1])
    let seed=83740
    const pick=(arr)=>arr[Math.floor(((seed=(1664525*seed+1013904223)>>>0)/4294967296)*arr.length)]
    const words=['אני','אתה','את','שוב','כבר','אמרת','שאלת','הזמנת','רוצה','מקוה','בשבילך','אתמול','קפה','לך','מולך','לָךְ','מתי','לקחת','הספר','Hello','מה','?','לְךָ','איתך','תשמעי','דיברת','תראה','שם','הצלחת','לעשות','זה',',',':','או','אתמול','פעם','קחי']
    const unpoint=s=>s.replace(/[\u0591-\u05bd\u05bf\u05c1\u05c2\u05c4\u05c5\u05c7]/gu,'')
    let changed=0
    for(let n=0;n<10000;n++){
        const t=Array.from({length:9},()=>pick(words)).join(' ')+pick(['?','.','!','…'])
        const g=pick(['m','f','auto'])
        const h=hebrewHints(t,g)
        if(unpoint(t)!==unpoint(h)||h!==hebrewHints(h,g))throw Error('Invariant failed at '+n)
        if(t!==h)changed++
    }
    console.log('10,000 invariant trials passed,',changed,'with new marks')"""
    subprocess.run(['node','-e',js,str(base/'hints.js')],check=True)

if __name__=='__main__':
    a=argparse.ArgumentParser()
    a.add_argument('--selected',type=Path)
    a.add_argument('--baseline',type=Path)
    args=a.parse_args()
    if args.baseline:
        spec=importlib.util.spec_from_file_location('previous',args.baseline)
        prev=importlib.util.module_from_spec(spec);spec.loader.exec_module(prev)
    for name in ('context','reserve'):
        rows=scenarios(name)
        if args.baseline:print(name,'previous',score(prev.choose,rows)[0])
        scores,missed=score(choose,rows)
        print(name,'new',scores,'Remaining cases',missed)
        assert scores['guard'][0]==scores['guard'][1]
        assert scores['repair'][0]>=(24 if name=='context' else 12)
    print('Browser direct and guard probes',jsprobe(controls()))
    if args.selected:print('Replayed archived IPA and exact browser niqqud',jsprobe(panel(args.selected)))
    stress()
