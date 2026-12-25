"""Browser integration with an injected synthetic microphone and genuine loopback services."""
from playwright.sync_api import sync_playwright
from pathlib import Path
import os,json,base64,subprocess,sys,time
src=Path(sys.argv[1]);out=Path(sys.argv[2]);out.mkdir(exist_ok=True,parents=True)
port=int(os.environ.get('GENIE_PORT','8765'))
def read(name):
    return base64.b64encode(subprocess.check_output(['ffmpeg','-nostdin','-v','error','-i',str(src/(name+'.wav')),'-ar','24000','-ac','1','-f','s16le','-'])).decode()
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'),args=['--disable-background-networking','--disable-gpu','--disable-software-rasterizer','--single-process','--no-zygote','--autoplay-policy=no-user-gesture-required'])
    p=b.new_page(viewport={'width':390,'height':844});p.set_default_timeout(18000)
    errors=[];p.on('pageerror',lambda e:errors.append(e.message))
    p.on('console',lambda m:print(m.type,m.text[:150]) if m.type=='error' else None)
    try:
        p.goto('http://127.0.0.1:'+str(port))
        p.wait_for_function('localReady && cfg.voices.noa')
        p.evaluate("""()=>{
          const ac=new AudioContext({sampleRate:24000}),dst=ac.createMediaStreamDestination()
          navigator.mediaDevices.getUserMedia=async()=>{await ac.resume();return dst.stream}
          window.inject=(wav)=>{
              const samples=new Int16Array(Uint8Array.from(atob(wav),c=>c.charCodeAt(0)).buffer)
              const b=ac.createBuffer(1,samples.length,24000);b.copyToChannel(Float32Array.from(samples,x=>x/32768),0)
              const s=ac.createBufferSource();s.buffer=b;s.connect(dst);s.start()
          }
          window.log=[];const f=receive
          receive=m=>{log.push({...m,time:performance.now(),queued:sound.sources.size});f(m)}
        }""")
        p.click('#live');p.click('#connect')
        p.wait_for_function('session && !!sound.tap && ws.readyState===1')
        # Record just this explicit synthetic integration run, including the injected source.
        p.evaluate('''()=>{
          window.monitor=sound.ctx.createMediaStreamDestination()
          sound.gain.connect(monitor)
          sound.micro.connect(monitor)
          window.recording=[]
          window.recorder=new MediaRecorder(monitor.stream)
          recorder.ondataavailable=e=>recording.push(e.data)
          window.t0=performance.now();recorder.start()
        }''')
        p.click('#switch')
        p.select_option('#style','story')
        p.fill('#draft','אתמול בלילה היה שקט מוזר בבית. ואז שמעתי שלוש דפיקות בדלת. הצצתי בעינית. אף אחד. פתחתי את הדלת ממש לאט. ופתאום, מיאו! החתול של השכנים ישב שם. על הראש שלו היה כובע.')
        p.click('#say')
        p.wait_for_function('sound.sources.size>0&&sound.rms()>.01')
        p.wait_for_timeout(1060)
        p.evaluate('wav=>inject(wav)',read('yes'))
        p.wait_for_function("log.some(m=>m.type==='final')")
        assert p.evaluate("log.find(m=>m.type==='final').action==='backchannel' && sound.id===1 && sound.sources.size>0")
        p.wait_for_function("log.filter(m=>m.type==='phrase').length>=4")
        p.wait_for_timeout(740)
        p.evaluate('wav=>inject(wav)',read('pause'))
        p.wait_for_function("log.filter(m=>m.type==='final').length>=2")
        assert p.evaluate("log.filter(m=>m.type==='final')[1].action==='stop' && log.some(m=>m.type==='flush' && m.reason==='stop' && m.queued>0)")
        p.wait_for_function("sound.sources.size===0")
        p.wait_for_timeout(350)
        data=p.evaluate('''async()=>{
          const stopped=new Promise(r=>recorder.onstop=r)
          recorder.stop();await stopped
          const buf=new Uint8Array(await new Blob(recording).arrayBuffer())
          let str='';for(let i=0;i<buf.length;i+=8192)str+=String.fromCharCode(...buf.subarray(i,i+8192))
          return btoa(str)
        }''')
        (out/'browser.webm').write_bytes(base64.b64decode(data))
        assert not errors
        p.click('#connect')
        print('Browser continue and stop test passed')
    finally:
        events=p.evaluate('(window.log||[]).map(m=>({...m,time:m.time-(window.t0||0)}))')
        (out/'log.json').write_text(json.dumps(events,ensure_ascii=False,indent=1))
        print('events',[(m['type'],m.get('text','')[:60]) for m in events if m['type']!='delta'][-21:])
        print('debug',errors,p.evaluate("document.getElementById('toast').textContent"))
        b.close()
