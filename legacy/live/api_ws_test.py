"""Black-box WebSocket checks against server.py on an ephemeral loopback port.

Run as a fresh Python 3.12 process with aiohttp and NumPy. Only the model workers
are substituted. This tests wire behavior and lifecycle, not speech accuracy,
real-time latency, the browser audio filter, devices or cloud services.
"""
import asyncio
import base64
import json
import struct

from aiohttp import ClientSession, WSMsgType, WSServerHandshakeError, web

import server


# 1,999 samples exercise two complete 40 ms frames and a 79-sample remainder.
SAMPLES = 1999
SPEECH = struct.pack('<480h', *([2500, 3900, 5600, 3900] * 120))
SILENCE = bytes(960)


def audio_for(n):
    return struct.pack('<h', 300 + n) * SAMPLES


class Probe:
    """Reproducible worker boundary. No files, sockets, models or credentials."""
    def __init__(self, kind):
        self.kind = kind
        self.name = kind
        self.ready = False
        self.closed = False
        self.held = asyncio.Event()
        self.cancelled = asyncio.Event()
        self.history = []
        self.synth = []
        self.blocks = []
        self.transcripts = iter([
            ('כן', 'כן, אני איתך'),
            ('תעצרי', 'תעצרי בבקשה'),
            ('רק', 'רק תמלול'),
        ])
        self.current = None

    async def start(self):
        self.ready = True

    async def close(self):
        self.ready = False
        self.closed = True

    async def stream(self, messages):
        assert self.kind == 'brain'
        self.history.append(messages)
        request = messages[-1]['content']
        if request.startswith('hold'):
            self.held.clear()
            self.cancelled.clear()
            yield {'text': 'אני מתחילה סיפור. '}
            self.held.set()
            try:
                # Keep a real token iterator in flight until the transport cancels it.
                await asyncio.Event().wait()
            except asyncio.CancelledError:
                self.cancelled.set()
                raise
        else:
            yield {'text': 'שלום, '}
            yield {'text': 'איך אפשר לעזור?'}

    async def once(self, **job):
        if self.kind == 'tts':
            p = job['p']
            self.synth.append(p)
            return {'pcm': base64.b64encode(audio_for(p['index'])).decode(), 'level': p['level']}
        assert self.kind == 'vad', self.kind
        if job.get('reset'):
            self.current = None
            return {}
        if 'delivery' in job:
            return {'bias': .15}
        if 'intent' in job:
            return {'action': {'כן, אני איתך': 'backchannel', 'תעצרי בבקשה': 'stop'}[job['intent']]}
        if job.get('turn'):
            return {'score': 1.0}
        if job.get('finish'):
            result = self.current[1]
            self.current = None
            return {'text': result}
        raw = base64.b64decode(job['pcm'], validate=True)
        if job.get('he'):
            if self.current is None:
                self.current = next(self.transcripts)
                return {'text': self.current[0]}
            return {'text': None}
        assert len(raw) == 1024  # actual server resampling to 16 kHz, 32 ms
        detected = max(struct.unpack('<512h', raw)) > 1000
        self.blocks.append(detected)
        return {'score': .96 if detected else .01}


async def expect(ws, kind, **fields):
    message = await asyncio.wait_for(ws.receive(), 2)
    assert message.type == WSMsgType.TEXT, (kind, message.type)
    event = json.loads(message.data)
    assert event.get('type') == kind, (kind, event)
    assert all(event.get(k) == v for k, v in fields.items()), (event, fields)
    return event


async def packet_train(ws, turn, n, voice, level):
    phrase = await expect(ws, 'phrase', id=turn, n=n, frames=SAMPLES, voice=voice, level=level)
    pcm = bytearray()
    for size in (1920, 1920, 158):
        msg = await asyncio.wait_for(ws.receive(), 2)
        assert msg.type == WSMsgType.BINARY and len(msg.data) == 8 + size
        assert struct.unpack_from('<II', msg.data) == (turn, n)
        pcm.extend(msg.data[8:])
    assert bytes(pcm) == audio_for(n)
    return phrase


async def held_reply(ws, brain, label, voice='maya', level=65):
    await ws.send_json({'type': 'ask', 'text': 'hold ' + label})
    await expect(ws, 'flush', reason='new')
    turn = (await expect(ws, 'begin', read=False))['id']
    await expect(ws, 'delta', id=turn, text='אני מתחילה סיפור. ')
    await packet_train(ws, turn, 0, voice, level)
    assert brain.held.is_set() and not brain.cancelled.is_set()
    return turn


async def inject(ws, overlap):
    # The wire header is playback-state, near-speech evidence, echo evidence.
    # 24 real input buffers plus trailing silence. No wall-clock timing claims.
    for raw, count in ((SPEECH, 24), (SILENCE, 35)):
        header = struct.pack('<fff', float(overlap), .98, .01)
        for _ in range(count):
            await ws.send_bytes(header + raw)
    uid = (await expect(ws, 'speech', overlap=overlap))['uid']
    partial = await expect(ws, 'partial', uid=uid)
    if overlap:
        await expect(ws, 'duck', uid=uid)
    final = await expect(ws, 'final', uid=uid, completion=1.0)
    return partial['text'], final['text'], final['action']


async def refused(c, url, code, **kw):
    try:
        async with c.ws_connect(url + '/ws', **kw):
            raise AssertionError('unexpected accepted WebSocket')
    except WSServerHandshakeError as err:
        assert err.status == code, (code, err.status)


async def check():
    if not __debug__:
        raise RuntimeError('Run without Python -O')
    for name in server.workers:
        server.workers[name] = Probe(name)
    brain, tts, vad = (server.workers[k] for k in ('brain', 'tts', 'vad'))
    server.cloud = False
    runner = web.AppRunner(server.app, access_log=None)
    await runner.setup()
    try:
        await web.TCPSite(runner, '127.0.0.1', 0).start()
        server.PORT = runner.addresses[0][1]
        url = 'http://127.0.0.1:' + str(server.PORT)
        async with ClientSession(trust_env=False) as client:
            async def idle():
                async with asyncio.timeout(2):
                    while True:
                        async with client.get(url + '/status') as status:
                            state = await status.json()
                        assert state['ready'] and not state['cloud']
                        if not state['busy']:
                            return
                        await asyncio.sleep(.01)

            await idle()
            await refused(client, url, 403)
            await refused(client, url, 403, origin='null')
            await refused(client, url, 403, origin='https://example.invalid')
            await refused(client, url, 403, origin=url, headers={'Host': 'example.invalid'})
            print('PASS Origin required, null and foreign origins rejected, foreign Host rejected')
            async with client.ws_connect(url + '/ws', origin=url) as ws:
                ready = (await expect(ws, 'ready'))['config']
                assert ready['v'] == 'noa' and ready['language'] == 'he'
                await refused(client, url, 409, origin=url)
                async with client.post(url + '/v1/chat', json={'text': 'test'}) as busy:
                    assert busy.status == 409
                config = dict(v='maya', address='m', style='story', level=65, dynamic=False,
                              language='he', listenOnly=False)
                await ws.send_json(dict(type='config', **config))
                await expect(ws, 'config', config=config)
                print('PASS greeting, exclusive lock, selected voice, address and style')

                # Fragmented PCM from three clauses. Acking the first allows the third.
                script = 'הוא נכנס. היא חיכתה. הם צחקו.'
                await ws.send_json(dict(type='read', text=script))
                await expect(ws, 'flush', reason='new')
                turn = (await expect(ws, 'begin', read=True))['id']
                await expect(ws, 'delta', id=turn, text=script)
                for n in range(2):
                    await packet_train(ws, turn, n, 'maya', 65)
                # A control message is a barrier on this same ordered connection.
                await ws.send_json(dict(type='heard', id=turn+99, n=0))
                await ws.send_json(dict(type='config', v='adam', level=33))
                cfg2 = dict(config, v='adam', level=33)
                await expect(ws, 'config', config=cfg2)
                await ws.send_json(dict(type='heard', id=turn, n=0))
                await packet_train(ws, turn, 2, 'adam', 33)
                await expect(ws, 'generated', id=turn, count=3)
                assert [p['text'] for p in tts.synth] == ['הוא נכנס.', 'היא חיכתה.', 'הם צחקו.']
                assert all(p['address']=='m' and p['style']=='story' and p['bias']==0 for p in tts.synth)
                print('PASS PCM byte order, packet lengths, stale acknowledgment and mid-flight steering')

                await ws.send_json(dict(type='config', **config))
                await expect(ws, 'config', config=config)
                await ws.send_bytes(b'short')
                await ws.send_bytes(struct.pack('<fff', 1, float('nan'), 0) + SPEECH)
                turn = await held_reply(ws, brain, 'overlap')
                await ws.send_json(dict(type='playing', value=True))
                assert await inject(ws, True) == ('כן', 'כן, אני איתך', 'backchannel')
                await expect(ws, 'restore')
                assert not brain.cancelled.is_set()
                assert await inject(ws, True) == ('תעצרי', 'תעצרי בבקשה', 'stop')
                await expect(ws, 'flush', id=turn, reason='stop')
                await asyncio.wait_for(brain.cancelled.wait(), 2)
                assert any(vad.blocks) and not all(vad.blocks)
                print('PASS real binary input, resampling, partial/final, duck, restore and spoken stop')

                await ws.send_json(dict(type='config', listenOnly=True))
                await expect(ws, 'config', config=dict(config, listenOnly=True))
                assert await inject(ws, False) == ('רק', 'רק תמלול', 'reply')
                await expect(ws, 'restore')
                await ws.send_json(dict(type='config', listenOnly=False))
                await expect(ws, 'config', config=config)
                assert len(brain.history)==1
                turn = await held_reply(ws, brain, 'manual')
                await ws.send_json(dict(type='stop'))
                await expect(ws,'flush',id=turn,reason='manual')
                await asyncio.wait_for(brain.cancelled.wait(), 2)
                await ws.send_json(dict(type='reset'))
                await expect(ws,'flush',reason='reset')
                await held_reply(ws, brain, 'disconnect')
                assert len(brain.history[-1])==2
                print('PASS listen-only mode, manual cancellation, reset and history isolation')

            await asyncio.wait_for(brain.cancelled.wait(), 2)
            await idle()
            async with client.ws_connect(url + '/ws', origin=url) as ws:
                await expect(ws, 'ready', config=ready)
                await ws.send_json(dict(type='ask', text='שלום'))
                await expect(ws,'flush',reason='new')
                turn=(await expect(ws,'begin',read=False))['id']
                await expect(ws,'delta',id=turn,text='שלום, ')
                await expect(ws,'delta',id=turn,text='איך אפשר לעזור?')
                await packet_train(ws, turn, 0, ready['v'], ready['level'])
                await expect(ws, 'generated', id=turn, count=1)
                assert len(brain.history[-1])==2 and tts.synth[-1]['bias']==.15
            await idle()
            print('PASS active disconnect cancellation, slot release, fresh session and new reply')
    finally:
        await runner.cleanup()
    assert all(w.closed and not w.ready for w in server.workers.values())
    print('PASS clean shutdown of all four model probes')


if __name__=='__main__':
    asyncio.run(asyncio.wait_for(check(), 20))
