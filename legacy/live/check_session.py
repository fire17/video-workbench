"""End-to-end loopback conversation smoke test with a synthetic microphone."""
import asyncio as A,json,struct,sys,time,wave,subprocess,os
from pathlib import Path
from aiohttp import ClientSession,WSMsgType
async def test():
    port=int(os.getenv('GENIE_PORT','8765'));url='http://127.0.0.1:'+str(port)
    pack=Path(sys.argv[1]);out=Path(sys.argv[2]);out.mkdir(exist_ok=True)
    async with ClientSession() as c:
        async with c.ws_connect(url+'/ws',origin=url) as ws:
            marks=[];audio={};begin=time.monotonic()
            def duration():return round(time.monotonic()-begin,3)
            async def read():
                async for msg in ws:
                    if msg.type==WSMsgType.TEXT:
                        e=json.loads(msg.data);e['t']=duration();marks.append(e)
                        if e['type'] not in ['delta']:print(e,flush=True)
                        if e['type']=='phrase':audio[(e['id'],e['n'])]=bytearray()
                    elif msg.type==WSMsgType.BINARY:
                        k=struct.unpack_from('<II',msg.data)
                        if not audio[k]:marks.append(dict(type='first_pcm',id=k[0],t=duration()))
                        audio[k].extend(msg.data[8:])
                        if len(audio[k])==next(e['frames']*2 for e in marks if e['type']=='phrase' and e['id']==k[0] and e['n']==k[1]):
                            await ws.send_json(dict(type='heard',id=k[0],n=k[1]))
            rd=A.create_task(read())
            async def mic(name,playing):
                b=subprocess.check_output(['ffmpeg','-v','error','-i',str(pack/(name+'.wav')),'-ac','1','-ar','24000','-f','s16le','-'])
                b+=bytes(-len(b)%960+960*60);t=time.monotonic()
                for i in range(0,len(b),960):
                    await ws.send_bytes(struct.pack('<fff',float(playing),.97,.02)+b[i:i+960])
                    await A.sleep(max(0,t+i/48000+.02-time.monotonic()))
            async def wait(kind,n):
                async with A.timeout(80):
                    while sum(m['type']==kind for m in marks)<n:await A.sleep(.05)
            await wait('ready',1)
            await ws.send_json(dict(type='config',v='shira',level=76,style='story'))
            await ws.send_json(dict(type='read',text='יש לי סיפור קטן לספר לך. אתמול בערב יצאתי לטיול ליד הים. פתאום ראיתי משהו מוזר. בתוך המים ראיתי דולפין קטן וחמוד.'))
            await wait('phrase',1)
            await ws.send_json(dict(type='playing',value=True))
            await mic('ctx2-f',True)
            await wait('final',1)
            await wait('first_pcm',2)
            await wait('generated',1)
            await A.sleep(1)
            assert any(e['type']=='delta' and e['id']>=2 for e in marks)
            assert any(e['type']=='final' and 'קפה' in e['text'] for e in marks)
            assert any(e['type']=='phrase' and e['id']>=2 for e in marks)
            await ws.send_json(dict(type='stop'))
            await ws.send_json(dict(type='reset'));await A.sleep(.1)
            rd.cancel()
            for pair,data in audio.items():
                with wave.open(str(out/('out-%d-%d.wav'%pair)),'wb') as f:
                    f.setnchannels(1);f.setframerate(24000);f.setsampwidth(2);f.writeframes(data)
            (out/'events.json').write_text(json.dumps(marks,ensure_ascii=False,indent=1))
            print('passed',duration())
A.run(test())
