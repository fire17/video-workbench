"""Bundle the rendering bank and controls for file:// playback, no live backend."""
import json,base64,sys
from pathlib import Path
home=Path(__file__).resolve().parent
def source(k):return (home/k).read_text()
data=json.loads(source('bank.json'))
data['files']={p.stem:base64.b64encode(p.read_bytes()).decode() for p in sorted((home/'bank').glob('*.mp3'))}
assert len(data['files'])==len(data['voices'])*len(data['lines'])*3
base=Path(sys.argv[1]).resolve().parent
for folder in (base,home.parents[1]/'deliver',home/'demos'):
    demos={k:folder/(k+'.mp3') for k in ['Listen-and-Stop','Live-Interruption']}
    if all(x.is_file() for x in demos.values()):
        data['demos']={k:base64.b64encode(x.read_bytes()).decode() for k,x in demos.items()}
        break
s=source('index.html').replace('/*BANK*/null',json.dumps(data,ensure_ascii=False))
s=s.replace('<link rel="stylesheet" href="style.css">','<style>'+source('style.css')+'</style>')
for code in ['duplex.js','sound.js','replay.js','app.js']:
    s=s.replace(f'<script src="{code}"></script>','<script>'+source(code)+'</script>')
s=s.replace('<title>',"""<meta http-equiv="Content-Security-Policy" content="default-src 'none'; media-src data: blob:; style-src 'unsafe-inline'; script-src 'unsafe-inline'"><title>""")
Path(sys.argv[1]).write_text(s)
