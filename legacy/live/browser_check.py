"""Offline headless Chromium decoder-free PCM test for Duplex, with a synthetic echo path."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import os,base64,json,numpy as np,sys
from training import source
root=Path(sys.argv[1])
def wave(p):
    x=source(root/(p+'.wav')); x=x[np.flatnonzero(np.abs(x)>.01)[0]:]
    return x/np.std(x)
n=24000*4
def encode(x):return base64.b64encode(np.asarray(x,dtype='<f4').tobytes()).decode()
far=wave('cast-noa')[:n]*.115
near=np.pad(wave('message-daniel-m'),(24000,n))[:n]*.075
echo=np.pad(far,(2880,0))[:n]*.88
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'),args=['--disable-background-networking','--disable-gpu','--disable-software-rasterizer','--single-process','--no-zygote'])
    page=browser.new_page(offline=True)
    page.add_script_tag(content=Path(__file__).with_name('duplex.js').read_text())
    report=page.evaluate("""a=>{
      const p=a.map(x=>new Float32Array(Uint8Array.from(atob(x),c=>c.charCodeAt(0)).buffer))
      const f=new Duplex(),log=[]
      for(const m of p.slice(1)){
        const times=[]
        f.reset()
        for(let i=0;i<m.length;i+=480){
          f.reference(p[0].subarray(i,i+480))
          const q=f.process(m.subarray(i,i+480),true)
          if(!q.clean.every(Number.isFinite)||q.clean.length!==480||!Number.isFinite(q.probability+q.echo)) throw Error('Invalid DSP output')
          if(q.interrupt)times.push((i+480)/24)
        }
        log.push(times)
      }
      return log
    }""", list(map(encode,[far,echo,near+echo,near])))
    browser.close()
print('Interrupt event times in ms for echo, echo + near, isolated near with a playback reference',report)
assert not report[0] and all(1000<=h[0]<=1800 for h in report[1:])
