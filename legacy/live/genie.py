#!/usr/bin/env python3
"""Genie Live command line client for a personal loopback engine."""
import argparse
import asyncio
import http.client
import io
import json
import os
from pathlib import Path
import struct
import sys
import wave

MAX = 5 * 1024 * 1024
MAX_RESPONSE = 12 * 1024 * 1024


def show(obj, *, file=None):
    print(json.dumps(obj, ensure_ascii=False), file=file or sys.stdout, flush=True)


def settings(args):
    opts = {k: getattr(args,k) for k in ('voice','style','level','address','language')
            if getattr(args,k,None) is not None}
    if getattr(args, 'manual', False):
        opts['dynamic'] = False
    return opts


def write_wav(path, data):
    if not data.startswith(b'RIFF') or data[8:12] != b'WAVE':
        raise ValueError('Server response is not WAV audio')
    with wave.open(io.BytesIO(data)) as wav:
        if (wav.getnchannels(),wav.getframerate(),wav.getsampwidth()) != (1,24000,2):
            raise ValueError('Unexpected WAV format')
        if not wav.getnframes() or len(wav.readframes(wav.getnframes())) != wav.getnframes()*2:
            raise ValueError('Incomplete WAV response')
    if path == '-':
        sys.stdout.buffer.write(data)
        sys.stdout.buffer.flush()
    else:
        fd = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL | getattr(os,'O_BINARY',0), 0o600)
        with os.fdopen(fd, 'wb') as f:
            f.write(data)
        print(f'Saved {path}', file=sys.stderr)


def request(args, path, data=None, is_audio=False):
    """HTTPConnection uses a fixed local address, no environment proxy or redirects."""
    conn = http.client.HTTPConnection('127.0.0.1', args.port, timeout=155)
    streaming = getattr(args,'stream',False)
    try:
        headers = {'Accept':'application/x-ndjson' if streaming else
                   'audio/wav' if args.command=='say' else 'application/json'}
        if data is not None:
            if is_audio:
                headers['Content-Type'] = 'audio/wav'
            else:
                data = json.dumps(data,ensure_ascii=False).encode()
                headers['Content-Type'] = 'application/json'
        conn.request('GET' if data is None else 'POST',path,data,headers)
        r = conn.getresponse()
        if r.status != 200:
            try:
                detail = json.loads(r.read(4096)).get('error','Request failed')
            except (ValueError,AttributeError):
                detail = 'Request failed'
            raise ValueError(f'HTTP {r.status} · {detail}')
        if streaming:
            total = 0
            while True:
                line=r.readline(65537)
                if not line:
                    break
                total+=len(line)
                if total > MAX_RESPONSE or len(line)>65536:
                    raise ValueError('Event limit exceeded')
                event = json.loads(line)
                show(event)
                if event['type']=='error':
                    raise ValueError(event.get('error','Request failed'))
                if event['type']=='final':
                    return
            raise ValueError('Missing final event')
        raw = r.read(MAX_RESPONSE + 1)
        if len(raw)>MAX_RESPONSE:
            raise ValueError('Oversize response')
        if args.command == 'say':
            write_wav(args.output,raw)
        else:
            show(json.loads(raw))
    finally:
        conn.close()


async def talk(args):
    try:
        from aiohttp import ClientSession, WSMsgType, ClientError, TraceConfig
    except ImportError as e:
        raise ValueError('Streaming PCM or conversation needs aiohttp. Use the engine Python environment.') from e
    origin = f'http://127.0.0.1:{args.port}'
    event_out = sys.stderr if args.pcm else sys.stdout
    async def turn(ws, text):
        if not 1<=len(text.strip())<=1600:
            raise ValueError('Expected 1 to 1600 characters')
        await ws.send_json(dict(type='read' if args.command=='say' else 'ask',text=text))
        current = None
        number, left, count = -1, 0, 0
        pcm = bytearray()
        async for msg in ws:
            if msg.type == WSMsgType.TEXT:
                obj=json.loads(msg.data)
                event=obj['type']
                if args.events:
                    show(obj,file=event_out)
                if event=='error':
                    raise ValueError(obj['text'])
                if event=='begin':
                    current=obj['id']
                if event=='delta' and not args.events:
                    print(obj['text'],end='',file=event_out,flush=True)
                if event=='phrase':
                    if left or current!=obj['id'] or obj['n']!=number+1 or not 1<=obj['frames']<=24000*60:
                        raise ValueError('Invalid phrase sequence')
                    number=obj['n']
                    left=obj['frames']*2
                    count+=left+(5520 if number else 0)
                    if count>MAX_RESPONSE:
                        raise ValueError('Speech exceeds time limit')
                    if number:
                        if args.pcm:
                            sys.stdout.buffer.write(bytes(5520))
                        elif args.output:
                            pcm.extend(bytes(5520))
                if event=='generated':
                    if obj['id']!=current or left or obj['count']!=number+1:
                        raise ValueError('Incomplete audio stream')
                    if not args.events:
                        print(file=event_out,flush=True)
                    if args.output:
                        buf=io.BytesIO()
                        with wave.open(buf,'wb') as wav:
                            wav.setparams((1,2,24000,0,'NONE','not compressed'))
                            wav.writeframes(pcm)
                        write_wav(args.output,buf.getvalue())
                    return
            elif msg.type == WSMsgType.BINARY:
                if not (8<len(msg.data)<=1928 and len(msg.data)%2==0):
                    raise ValueError('Invalid audio packet length')
                ids = struct.unpack_from('<II', msg.data)
                chunk = msg.data[8:]
                if ids!=(current,number) or len(chunk)>left:
                    raise ValueError('Unexpected audio packet')
                if args.pcm:
                    sys.stdout.buffer.write(chunk)
                    sys.stdout.buffer.flush()
                elif args.output:
                    pcm.extend(chunk)
                left-=len(chunk)
                if left==0:
                    # CLI confirms receipt, since playback happens in a separate player.
                    await ws.send_json(dict(type='heard',id=current,n=number))
        raise ValueError('Socket closed before the end of the reply')
    async def no_redirect(*unused):
        raise ValueError('Unexpected redirect from local server')
    trace = TraceConfig()
    trace.on_request_redirect.append(no_redirect)
    try:
        async with ClientSession(trust_env=False,trace_configs=[trace]) as session:
            async with session.ws_connect(origin+'/ws',origin=origin,
                                          max_msg_size=65536,heartbeat=15) as ws:
                opts = settings(args)
                if 'voice' in opts:
                    opts['v'] = opts.pop('voice')
                await ws.send_json(dict(type='config',**opts))
                async with asyncio.timeout(15):
                    if (await ws.receive_json())['type']!='ready':
                        raise ValueError('Server is not ready')
                    response=await ws.receive_json()
                    if response['type']!='config' or any(response['config'].get(k)!=v for k,v in opts.items()):
                        raise ValueError('Unsupported conversation settings')
                if args.text is not None:
                    async with asyncio.timeout(155):
                        await turn(ws,args.text)
                else:
                    if sys.stdin.isatty():
                        print('Type a message, /reset to clear history or /quit to finish.',file=sys.stderr)
                    while True:
                        line=await asyncio.to_thread(sys.stdin.readline)
                        if not line or line.strip()=='/quit':
                            break
                        if line.strip()=='/reset':
                            await ws.send_json(dict(type='reset'))
                            continue
                        if line.strip():
                            async with asyncio.timeout(155):
                                await turn(ws,line.strip())
    except ClientError as e:
        raise ValueError(f'Socket unavailable ({getattr(e,"status","check engine")})') from e


def main():
    for output in (sys.stdout,sys.stderr):
        if getattr(output,'reconfigure',None):
            output.reconfigure(encoding='utf-8')
    parser=argparse.ArgumentParser(description='Genie Live · local speech and conversation')
    parser.add_argument('--port',type=int,default=os.environ.get('GENIE_PORT','8765'))
    sub=parser.add_subparsers(dest='command',required=True)
    sub.add_parser('status',help='Check engine availability')
    sub.add_parser('voices',help='List local voice IDs')
    for key,help_text in [('say','Write a 24 kHz WAV'),('transcribe','Recognize one PCM16 WAV'),
                           ('ask','One text question'),('talk','Streaming spoken answers via WebSocket')]:
        p=sub.add_parser(key,help=help_text)
        if key=='transcribe':
            p.add_argument('file',help='WAV path or - for standard input')
        else:
            p.add_argument('text',nargs='?' if key=='talk' else None,
                           help='Prompt or - for stdin. Omit with talk for multiple turns.')
            p.add_argument('--voice',help='ID from voices')
            p.add_argument('--style',choices=['chat','story','calm','read'])
            p.add_argument('--address',choices=['auto','model','m','f'])
        if key!='say':
            p.add_argument('--language',choices=['he','en','auto'],default='he')
        if key in ('say','talk'):
            p.add_argument('--level',type=int,help='Expression level from 0 to 100')
            p.add_argument('--manual',action='store_true',help='Disable dynamic expression')
            group=p.add_mutually_exclusive_group(required=key=='say')
            group.add_argument('-o','--output',help='New WAV path or - for binary stdout with say')
            group.add_argument('--pcm',action='store_true',help='Stream raw s16le mono at 24 kHz on stdout')
            p.add_argument('--events',action='store_true',help='Emit WebSocket JSON events')
        else:
            p.add_argument('--stream',action='store_true',help='Print newline-delimited JSON events')
    args=parser.parse_args()
    if not 1<=args.port<=65535:
        parser.error('Invalid port')
    if getattr(args,'text',None)=='-':
        args.text=sys.stdin.read(1601)
    if args.command in ('say','talk'):
        if args.level is not None and not 0<=args.level<=100:
            parser.error('--level must be between 0 and 100')
        if args.output and args.output!='-' and Path(args.output).exists():
            parser.error('Output exists. Choose a new filename.')
    if args.command=='status':
        request(args,'/status')
    elif args.command=='voices':
        request(args,'/v1/voices')
    elif args.command=='transcribe':
        if args.file=='-':
            raw=sys.stdin.buffer.read(MAX+1)
        else:
            with open(args.file,'rb') as src:
                raw=src.read(MAX+1)
        if len(raw)>MAX:
            parser.error('WAV file exceeds 5 MiB')
        request(args,'/v1/audio/transcriptions?language='+args.language,raw,True)
    elif args.command=='talk' or (args.command=='say' and args.pcm):
        if args.output and (not args.text or args.output=='-'):
            parser.error('Use talk -o PATH with one prompt, or --pcm for streaming stdout')
        asyncio.run(talk(args))
    else:
        if args.command=='say' and args.events:
            parser.error('Use --pcm to request synthesis events')
        request(args,'/v1/chat' if args.command=='ask' else '/v1/audio/speech',dict(text=args.text,**settings(args)))


if __name__=='__main__':
    try:
        main()
    except (ValueError,OSError,KeyError,TypeError,http.client.HTTPException,wave.Error,EOFError) as e:
        print(f'Genie · {str(e) or type(e).__name__}',file=sys.stderr)
        sys.exit(1)
    except KeyboardInterrupt:
        sys.exit(130)
