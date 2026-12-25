"""Make a few original, non-sensitive demo reads via the official public Gradio endpoint."""
import argparse,base64,json,pathlib,subprocess,sys,time,wave,re
BASE = "https://neuphonic-neutts-mini-1.hf.space/gradio_api/call/generate"
lines={
'bridge-it': ('Giulia',"Scialòm, anì Nòa. Aiòm netsè lemassà katàn bazmàn."),
'bridge-de': ('Lena',"Schalom, ani Noa. Hajom netze lemassa katan basman."),
'bridge-fr': ('Camille',"Chalome, ani Noa. Hayome nétsé lémassa katane bazmane."),
'ocean': ('Amelia',"The first time I heard the ocean, I was eight. I held a shell to my ear, and for a second, the whole room disappeared."),
'desk': ('Amelia',"Thirty years later, I found that shell in my father's desk. And there, in his handwriting, were two words. For emergencies."),
'atlas': ('Oscar',"Control, this is Atlas. I've got a light on the surface. About two hundred meters east of the lander."),
'control': ('Amelia',"We see it too, Atlas. We're watching your camera feed."),
'camera': ('Oscar',"Control, that's impossible. I turned the camera off eleven minutes ago."),
'years': ('Oscar',"In 1998, a camera with eight megabytes of memory cost me three hundred dollars. By 2003, I could fit a whole summer in my pocket."),
'years2': ('Amelia',"In 1998, a camera with eight megabytes of memory cost me three hundred dollars. By 2003, I could fit a whole summer in my pocket."),
'paris': ('Camille',"À Paris, en 1998, mon père a pris une seule photo de la tour Eiffel. Sur toutes les autres, on voit ma mère qui rit."),
'berlin': ('Felix',"Im Sommer 2003 bin ich zum ersten Mal nach Berlin gefahren. Ich hatte eine Kamera, zwei Filme und keinen Plan."),
}
def save(sse,out,spec):
    if 'event: complete' not in sse: raise ValueError('Incomplete synthesis')
    frames=[json.loads(line[6:]) for line in sse.splitlines() if line.startswith('data: [')]
    feed=max((f[0] for f in frames if isinstance(f[0],list)),key=len)
    assert feed[-1]['done'] and feed[0]['sr']==24000 and [c['k'] for c in feed[1:]]==list(range(1,len(feed)))
    pcm=b''.join(base64.b64decode(c['a'],validate=True) for c in feed[1:])
    words=[w for c in feed[1:] for w in c['w']]
    assert len(pcm)>48000 and words and len(pcm)/48000+0.08>=words[-1][2]
    with wave.open(str(out)+'.wav','wb') as f:
        f.setparams((1,2,24000,0,'NONE',''));f.writeframes(pcm)
    report=dict(model="Neuphonic NeuTTS Mini 1",mode="official hosted Space",voice=spec[3],text=spec[0],language=spec[1],seed=int(spec[-1]),seconds=len(pcm)/48000,words=words)
    pathlib.Path(str(out)+'.json').write_text(json.dumps(report,ensure_ascii=False,indent=1))
    print(out,report['seconds'],len(words),flush=True)
def call(name,seed,outdir,existing=None):
    out=pathlib.Path(outdir)/(name+'-'+str(seed))
    out.parent.mkdir(parents=True,exist_ok=True)
    if out.with_suffix('.json').exists():return
    voice,txt=lines[name]
    spec=[txt,{'Camille':'French','Felix':'German','Giulia':'Italian','Lena':'German'}.get(voice,'English'),'Built-in voice',voice,None,'',str(seed)]
    if existing: return save(pathlib.Path(existing).read_text(),out,spec)
    def curl(url,*args):return subprocess.check_output(['curl','-q','-fsS','--max-time','100',url,*args],text=True)
    job=json.loads(curl(BASE,'-H','Content-Type: application/json','--data-binary',json.dumps({'data':spec})))['event_id']
    assert re.fullmatch('[0-9a-f]+',job)
    save(curl(BASE+'/'+job),out,spec)
if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('output');p.add_argument('names',nargs='+',choices=lines)
    p.add_argument('--seed',type=int,default=42)
    a=p.parse_args()
    for name in a.names:
        call(name,a.seed,a.output)
        time.sleep(1)
