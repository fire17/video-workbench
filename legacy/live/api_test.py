"""Offline transport regression suite. Real loopback HTTP, WS and CLI. Fake model workers."""
import asyncio
import base64
import io
import json
from pathlib import Path
import sys
import tempfile
import wave

from aiohttp import ClientSession,web,WSServerHandshakeError
import api
import server


class Worker:
    ready = True
    def __init__(self, name):
        self.name = name
        self.calls = []
    async def start(self):
        self.ready = True
    async def close(self):
        self.ready = False
    async def stream(self, **kwargs):
        self.calls.append(kwargs)
        for text in ('שלום ', 'לך! ', 'בוקר טוב. ', 'נתראה.'):
            if kwargs['messages'][-1]['content']=='failure':
                raise RuntimeError('sensitive error')
            yield {'text':text}
            await asyncio.sleep(0.002)
    async def once(self, **kwargs):
        self.calls.append(kwargs)
        if 'delivery' in kwargs:
            return {'bias':.1}
        if 'p' in kwargs:
            if kwargs['p']['text']=='test failure':
                raise RuntimeError('sensitive error')
            return {'pcm':base64.b64encode(b'\x01\x00'*1201).decode(),'level':64}
        if kwargs.get('finish'):
            return {'text':'שמעתי'}
        if kwargs.get('reset'):
            return {}
        if self.name=='asr':
            return {'text':'heard'}
        return {'text':'שמע'}


def sample(rate=24000,channels=1,width=2,duration=1):
    buf=io.BytesIO()
    with wave.open(buf,'wb') as wav:
        wav.setparams((channels,width,rate,0,'NONE','not compressed'))
        wav.writeframes(bytes([1,0])*(round(rate*duration)*channels*width//2))
    return buf.getvalue()


async def check():
    for kind in server.workers:
        server.workers[kind] = Worker(kind)
    runner = web.AppRunner(server.app,access_log=None)
    await runner.setup()
    bind = web.TCPSite(runner, '127.0.0.1',0)
    await bind.start()
    server.PORT=runner.addresses[0][1]
    url=f'http://127.0.0.1:{server.PORT}'
    wavheaders={'Content-Type':'audio/wav'}
    total=0

    async def cli(*args, expected=0, stdin=b''):
        nonlocal total
        cmd = [sys.executable,'-B'] + ([] if args[0]=='talk' or '--pcm' in args else ['-S'])
        cmd.extend([str(Path(__file__).with_name('genie.py')),'--port',str(server.PORT),*args])
        proc = await asyncio.create_subprocess_exec(*cmd, stdin=-1,stdout=-1,stderr=-1)
        out,err = await asyncio.wait_for(proc.communicate(stdin),10)
        assert proc.returncode==expected,(args,proc.returncode,out[:200],err[:500])
        total+=1
        return out,err

    try:
        async with ClientSession(trust_env=False) as c:
            async def req(path, code=200, method='POST', **kw):
                nonlocal total
                async with c.request(method,url+path,**kw) as resp:
                    b = await resp.read()
                    assert code==resp.status,(path,code,resp.status,b[:250])
                    if code==200:
                        assert resp.headers['Cache-Control']=='no-store'
                    total+=1
                    return b

            p='/v1/audio/speech'
            t='/v1/audio/transcriptions'
            q='/v1/chat'
            assert len(json.loads(await req('/v1/voices',method='GET'))['voices'])==15
            assert json.loads(await req('/v1/openapi.json',method='GET'))['openapi'].startswith('3.')
            await req(p,403,headers={'Origin':'https://other.invalid'})
            await req(p,403,headers={'Host':'other.invalid'})
            await req(p,403,headers={'Sec-Fetch-Site':'cross-site'})
            await req(p,415,data=b'missing content type')
            await req(p,400,headers={'Content-Type':'application/json'},data=b'{')
            await req(p,413,json={'text':'א'*19000})
            for bad in ({},None,[],{'voice':[]},{'text':'...'},{'text':'x','extra':3},
                        {'text':'x','level':True},{'text':'x','level':-1},{'text':'x','level':101},
                        {'text':'x','dynamic':1},{'text':'x','address':'unknown'},{'text':'x','voice':'bad'},
                        {'text':'x','style':'bad'},{'text':'x'*1601},{'text':'a. '*66}):
                await req(p,400,headers={'Content-Type':'application/json'},data=json.dumps(bad))
            err=await req(p,502,json={'text':'test failure'})
            assert b'sensitive' not in err
            server.workers['tts'].ready=False
            await req(p,503,json={'text':'text'})
            server.workers['tts'].ready=True
            async with c.ws_connect(url+'/ws',origin=url) as sock:
                assert (await sock.receive_json())['type']=='ready'
                await req(p,409,json={'text':'text'})
                try:
                    async with c.ws_connect(url+'/ws',origin=url):
                        raise AssertionError('second connection accepted')
                except WSServerHandshakeError as exc:
                    assert exc.status==409
            await asyncio.sleep(.025)
            result=await req(p,json={'text':'שלום. מה נשמע?', 'voice':'yael','level':90,
                    'dynamic':False,'style':'story','address':'f'},headers={'Origin':url})
            opts = server.workers['tts'].calls[-1]['p']
            assert opts['bias']==0 and opts['v']=='yael' and opts['address']=='f' and opts['index']==1
            with wave.open(io.BytesIO(result)) as w:
                assert w.getnchannels()==1 and w.getframerate()==24000 and w.getnframes()==1201*2+2760
            assert json.loads(await req(t,data=result,headers=wavheaders))['text']=='שמעתי'
            for rate in (8000,16000,22050,24000,44100,48000):
                for channels in (1,2):
                    data=sample(rate,channels)
                    pcm,seconds=api.audio16(data)
                    assert seconds==1 and len(pcm)==32000
                    assert json.loads(await req(t+'?language=en',data=data,headers=wavheaders))['text']=='heard'
            await req(t,400,data=b'bad',headers=wavheaders)
            await req(t,400,data=result[:-1],headers=wavheaders)
            await req(t,400,data=sample(width=1),headers=wavheaders)
            await req(t,400,data=sample(rate=7999),headers=wavheaders)
            await req(t,413,data=sample(duration=25),headers=wavheaders)
            await req(t,413,data=bytes(5*1024*1024+1),headers=wavheaders)
            await req(t+'?language=bad',400,data=result,headers=wavheaders)
            assert json.loads(await req(q,json={'text':'hey'}))['text']=='שלום לך! בוקר טוב. נתראה.'
            outs=await req(q,json={'text':'hey'},headers={'Accept':api.STREAM})
            assert [json.loads(x)['type'] for x in outs.splitlines()]==['delta']*4+['final']
            await req(q,400,json={'text':'hey','system':'untrusted'})
            badstream=await req(q,json={'text':'failure'},headers={'Accept':api.STREAM})
            assert json.loads(badstream)['type']=='error' and b'sensitive' not in badstream
            await req(q,502,json={'text':'failure'})
            await req(q,400,json={'text':{'bad':'field'}})
            await req(t,400,data=sample(rate=48000, duration=.00002),headers=wavheaders)
            await req(t,400,data=sample(channels=3),headers=wavheaders)
            await req(t,400,data=sample(rate=48001),headers=wavheaders)
            await req(t,400,data=sample(rate=44100,width=3),headers=wavheaders)
            await req(t,400,data=sample(rate=16000,width=4),headers=wavheaders)
            await req(t,400,data=sample(duration=0),headers=wavheaders)
            await req(t,200,data=sample(48000,channels=2,duration=24),headers=wavheaders)
            print('Loopback HTTP checks passed',total)
            count=total
            with tempfile.TemporaryDirectory() as tmp:
                wav=Path(tmp)/'reply.wav'
                assert json.loads((await cli('status'))[0])['ready']
                assert len(json.loads((await cli('voices'))[0])['voices'])==15
                await cli('say','שלום לך','--manual','--level','77','-o',str(wav))
                assert wav.read_bytes().startswith(b'RIFF')
                await cli('say','hello','-o',str(wav),expected=2)
                assert (await cli('say','-','-o','-',stdin=b'hey'))[0].startswith(b'RIFF')
                assert json.loads((await cli('transcribe',str(wav)))[0])['text']=='שמעתי'
                trans=(await cli('transcribe','-','--stream',stdin=wav.read_bytes()))[0]
                assert [json.loads(x)['type'] for x in trans.splitlines()]==['partial','final']
                assert json.loads((await cli('ask','hey'))[0])['text'].startswith('שלום')
                assert len((await cli('ask','--stream','hey'))[0].splitlines())==5
                await cli('ask','--voice','unknown','hello',expected=1)
                speech,events=await cli('say','זה טוב. זה טוב מאוד!','--pcm','--events')
                assert json.loads(events.splitlines()[-1])['count']==2
                assert len(speech)==1201*4+5520
                await cli('ask','failure','--stream',expected=1)
                await cli('say','hello','--level','105','-o','-',expected=2)
                await cli('transcribe','-',stdin=b'not wav',expected=1)
                ans=Path(tmp)/'out.wav'
                events=(await cli('talk','hey','--voice','adam','--events','-o',str(ans)))[0]
                assert json.loads(events.splitlines()[-1])['count']==3
                stream,err=await cli('talk','hey','--pcm','--events')
                with wave.open(str(ans)) as w:
                    assert w.readframes(w.getnframes())==stream
                assert json.loads(err.splitlines()[-1])['count']==3
                turns=(await cli('talk',stdin=b'hey\nagain\n/reset\nagain\n/quit\n'))[0]
                assert len(turns.splitlines())==3
                assert [len(x['messages']) for x in server.workers['brain'].calls[-3:]]==[2,4,2]
            print('CLI process checks passed',total-count)
    finally:
        await runner.cleanup()


if __name__=='__main__':
    asyncio.run(check())
