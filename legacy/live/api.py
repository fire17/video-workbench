"""Bounded, local-only Genie v1 routes. The duplex socket and file jobs share the engine."""
import asyncio
import base64
import contextlib
import io
import json
import re
import struct
import wave
from pathlib import Path

import numpy as np
from aiohttp import web

from emote import VOICES, FEMALE
from prompt import for_utterance

MAX_WAV = 5 * 1024 * 1024
MAX_JSON = 16 * 1024
SECONDS = 24
MAX_SPEECH = 240 * 48000
DEFAULTS = dict(voice='noa', style='chat', address='auto', level=78, dynamic=True)
CHOICES = dict(voice=tuple(VOICES), style=('chat','story','calm','read'),
               address=('m','f','auto','model'), language=('he','en','auto'))
HEADERS = {'Cache-Control':'no-store', 'X-Content-Type-Options':'nosniff'}
STREAM = 'application/x-ndjson'


class Invalid(Exception):
    def __init__(self, message, code=400):
        self.code = code
        self.message = message


def problem(message, code):
    return web.json_response({'error':message}, status=code, headers=HEADERS)


async def body(request, expected, limit):
    if request.content_type not in expected or request.headers.get('Content-Encoding', 'identity') != 'identity':
        raise Invalid('Unsupported content type or encoding', 415)
    if request.content_length is not None and request.content_length > limit:
        raise Invalid('Request exceeds size limit', 413)
    data = bytearray()
    async with asyncio.timeout(15):
        async for piece in request.content.iter_chunked(16384):
            if len(data) + len(piece) > limit:
                raise Invalid('Request exceeds size limit', 413)
            data.extend(piece)
    return bytes(data)


async def options(request, chat=False):
    raw = await body(request, {'application/json'}, MAX_JSON)
    try:
        data = json.loads(raw.decode('utf-8'))
        if isinstance(data, dict) and isinstance(data.get('text'), str):
            data['text'] = data['text'].strip()
            data['text'].encode('utf-8')
    except (ValueError, UnicodeError, RecursionError):
        raise Invalid('Invalid UTF-8 JSON')
    defaults = dict(DEFAULTS)
    if chat:
        defaults.pop('level')
        defaults.pop('dynamic')
        defaults['language'] = 'he'
    if not isinstance(data, dict) or set(data) - set(defaults) - {'text'}:
        raise Invalid('Unexpected request field')
    text = data.pop('text', None)
    if not isinstance(text, str) or not 1 <= len(text) <= 1600 or '\0' in text:
        raise Invalid('Provide text of length 1 to 1600')
    if not re.search(r'[A-Za-zא-ת0-9]', text):
        raise Invalid('Provide Hebrew or English text')
    for k, value in data.items():
        if k in CHOICES and value not in CHOICES[k]:
            raise Invalid('Unsupported ' + k)
        if k == 'level' and (type(value) is not int or not 0 <= value <= 100):
            raise Invalid('level must be an integer from 0 to 100')
        if k == 'dynamic' and type(value) is not bool:
            raise Invalid('dynamic must be a boolean')
    return text, defaults | data


def audio16(data):
    """Bound the declared frame count before reading it. Decode PCM only."""
    try:
        with wave.open(io.BytesIO(data), 'rb') as wav:
            rate, channels, frames = wav.getframerate(), wav.getnchannels(), wav.getnframes()
            if not (8000 <= rate <= 48000 and channels in (1,2) and wav.getsampwidth()==2
                    and wav.getcomptype()=='NONE' and frames > 0):
                raise Invalid('Expected PCM16 mono or stereo WAV at 8 to 48 kHz')
            if frames > SECONDS * rate:
                raise Invalid('Audio exceeds 24 seconds', 413)
            raw = wav.readframes(frames)
            if len(raw) != frames * channels * 2:
                raise Invalid('Incomplete WAV')
    except (wave.Error, EOFError, ValueError, struct.error, OSError, RuntimeError, ZeroDivisionError):
        raise Invalid('Invalid PCM16 WAV')
    x = np.frombuffer(raw, dtype='<i2').astype(np.float32)
    if channels == 2:
        x = x.reshape((-1,2)).mean(axis=1)
    if rate > 16000:
        # Filter frequencies above the target Nyquist limit before downsampling.
        n = np.arange(-44,45)
        cutoff = 14800 / rate
        taps = np.sinc(cutoff*n)*np.hamming(len(n))
        x = np.convolve(np.pad(x,44), taps/taps.sum(), mode='valid')
    if rate != 16000:
        times = np.arange(round(frames*16000/rate)) * rate/16000
        x = np.interp(times, np.arange(len(x)), x)
    if not len(x):
        raise Invalid('Empty WAV after resampling')
    return np.clip(np.rint(x), -32768, 32767).astype('<i2').tobytes(), frames/rate


def wave24(pcm):
    out = io.BytesIO()
    with wave.open(out, 'wb') as wav:
        wav.setparams((1,2,24000,0,'NONE','not compressed'))
        wav.writeframes(pcm)
    return out.getvalue()


async def events(request, iterator):
    """Emit one JSON value per line. The final value is also the non-streaming result."""
    async with contextlib.aclosing(iterator):
        if not any(m.strip().lower()==STREAM for m in request.headers.get('Accept','').split(',')):
            async for obj in iterator:
                if obj['type'] == 'final':
                    return web.json_response(obj, headers=HEADERS)
            raise Invalid('Missing final result', 502)
        resp = web.StreamResponse(headers={**HEADERS,'Content-Type':STREAM})
        await resp.prepare(request)
        async def send(obj):
            await resp.write((json.dumps(obj, ensure_ascii=False)+'\n').encode())
        try:
            # Leave room in the global job deadline for one terminal failure event.
            async with asyncio.timeout(120):
                async for obj in iterator:
                    await send(obj)
        except ConnectionError:
            raise
        except Exception:
            await send({'type':'error','error':'Inference failed'})
        await resp.write_eof()
        return resp


def register(app, workers, lock, split):
    spec_bytes=Path(__file__).with_name('openapi.json').read_bytes()
    async def voices(request):
        return web.json_response({'version':1,'voices':[{'id':v, 'name':name}
                                for v,name in VOICES.items()]}, headers=HEADERS)

    async def spec(request):
        return web.Response(body=spec_bytes,
                            content_type='application/json', headers=HEADERS)

    async def speech(request):
        text, cfg = await options(request)
        cfg['v'] = cfg.pop('voice')
        parts = [part for part,_ in split(text,True)]
        if not parts or len(parts) > 64:
            raise Invalid('Provide 1 to 64 spoken phrases')
        pcm = bytearray()
        for index, part in enumerate(parts):
            bias = 0.
            if cfg['dynamic']:
                bias = (await workers['vad'].once(delivery=part))['bias']
            result = await workers['tts'].once(p=dict(cfg, text=part, bias=bias, steps=6, index=index))
            clip = base64.b64decode(result['pcm'], validate=True)
            if not clip or len(clip)%2:
                raise Invalid('Invalid synthesis output', 502)
            if index:
                pcm.extend(bytes(2*2760))  # Same 115 ms pause as the browser.
            if len(pcm)+len(clip) > MAX_SPEECH:
                raise Invalid('Generated audio exceeds limit',413)
            pcm.extend(clip)
        return web.Response(body=wave24(pcm), content_type='audio/wav',
                            headers={**HEADERS,'X-Genie-Phrases':str(len(parts))})

    async def transcribe(request):
        language = request.query.get('language','he')
        if language not in CHOICES['language'] or set(request.query)-{'language'}:
            raise Invalid('Select he, en or auto')
        raw = await body(request, {'audio/wav','audio/x-wav'}, MAX_WAV)
        pcm, seconds = await asyncio.to_thread(audio16, raw)
        async def results():
            if language == 'he':
                vad = workers['vad']
                await vad.once(reset=True)
                for i in range(0,len(pcm),8192):
                    out = await vad.once(he=True,pcm=base64.b64encode(pcm[i:i+8192]).decode())
                    if out.get('text'):
                        yield dict(type='partial',text=out['text'])
                text = (await vad.once(finish=True))['text']
            else:
                text = (await workers['asr'].once(language=language,
                        pcm=base64.b64encode(pcm).decode()))['text']
            yield dict(type='final',text=text,language=language,duration_s=round(seconds,4))
        return await events(request, results())

    async def chat(request):
        text, cfg = await options(request, True)
        instructions = for_utterance(cfg['voice'] in FEMALE,cfg['address'],cfg['style'],text)
        if cfg['language'] == 'en':
            instructions='Reply briefly in plain English.'
        elif cfg['language'] == 'auto':
            instructions='Reply in the language you were addressed in, concisely.'
        messages = [dict(role='system',content=instructions),dict(role='user',content=text)]
        async def results():
            answer = []
            async with contextlib.aclosing(workers['brain'].stream(messages=messages)) as stream:
                async for item in stream:
                    answer.append(item['text'])
                    yield dict(type='delta',text=item['text'])
            yield dict(type='final',text=''.join(answer))
        return await events(request, results())

    def exclusive(fn):
        async def handle(request):
            if lock.locked():
                return problem('Engine busy',409)
            if not all(w.ready for w in workers.values()):
                return problem('Engine unavailable',503)
            try:
                async with lock, asyncio.timeout(145):
                    return await fn(request)
            except Invalid as err:
                return problem(err.message,err.code)
            except TimeoutError:
                return problem('Request timed out',504)
            except ConnectionError:
                raise
            except Exception:
                return problem('Inference failed',502)
        return handle
    app.add_routes([web.get('/v1/voices',voices), web.get('/v1/openapi.json',spec),
                    web.post('/v1/audio/speech',exclusive(speech)),
                    web.post('/v1/audio/transcriptions',exclusive(transcribe)),
                    web.post('/v1/chat',exclusive(chat))])
