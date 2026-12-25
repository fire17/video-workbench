"""Exercise the shipped processing stack with overlapping synthetic input fixtures."""
from aiohttp import ClientSession,WSMsgType
from pathlib import Path
import asyncio as A, sys, struct, subprocess, os, time,json
async def run():
    d=Path(sys.argv[1]);port=os.getenv('GENIE_PORT','8765');url='http://127.0.0.1:'+port
    case={'yes':'backchannel','ok':'backchannel','pause':'stop','stop':'stop','question':'reply','wait':'reply','still':'backchannel','no':'reply','neg':'stop','enc':'backchannel','later':'reply','clarify':'reply'}
    async with ClientSession() as c:
        async with c.ws_connect(url+'/ws',origin=url) as ws:
            events=A.Queue()
            async def receive():
                async for msg in ws:
                    if msg.type==WSMsgType.TEXT:
                        m=json.loads(msg.data)
                        if m['type']=='final':events.put_nowait(m)
            task=A.create_task(receive())
            wrong=[]
            for key,want in case.items():
                wav=d/(key+'.wav')
                buf=subprocess.check_output(['ffmpeg','-v','error','-i',str(wav),'-ac','1','-ar','24000','-f','s16le','-'])
                await ws.send_json({'type':'reset'})
                await ws.send_json({'type':'playing','value':True})
                data=bytes(960*10)+buf+bytes(960*60-len(buf)%960)
                for j in range(0,len(data),960):
                    await ws.send_bytes(struct.pack('<fff',1,.97,.02)+data[j:j+960])
                    await A.sleep(.012)
                try:
                    m=await A.wait_for(events.get(),3)
                except TimeoutError:m={'action':'none'}
                if m["action"]!=want:wrong.append(key)
                print(json.dumps(dict(key=key,expected=want,**m),ensure_ascii=False),flush=True)
            task.cancel()
            if wrong:raise SystemExit("Misclassified "+str(wrong))
A.run(run())
