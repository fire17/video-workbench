"""Exercise the server boundary with a stub response. No requests leave the process."""
import asyncio,os,json,server
from aiohttp import web
from unittest.mock import patch
from types import SimpleNamespace
class StubSession:
    def __init__(self,**kw):pass
    async def __aenter__(self):return self
    async def __aexit__(self,*ex):pass
    def post(self,url,json,headers,**kw):
        assert url=='https://api.openai.com/v1/live/sessions'
        assert headers['Authorization']=='Bearer dummy'
        assert not kw['allow_redirects']
        assert json['session']['model']=='gpt-live-1.1'
        assert json['session']['store'] is False
        assert json['session']['audio']['output']['voice']==self.voice
        assert json['session'].get('speech_eagerness','medium')==self.timing
        assert json['transport']==dict(sdp='v=0',type='webrtc')
        return self
    status=201
    async def json(self):return {'transport':{'sdp':'dummy_answer'}}
async def request():return dict(sdp='v=0',voice=test.voice,timing=test.timing)
test=SimpleNamespace(json=request)
async def check():
    with patch.object(server,'ClientSession',StubSession),patch.dict(os.environ,{'OPENAI_API_KEY':'dummy'}):
        server.cloud=False
        try:await server.native(test)
        except web.HTTPForbidden:pass
        else:raise AssertionError()
        server.cloud=True
        for v in server.CLOUD_VOICES:
            for t in ('medium','high','low'):
                test.voice=StubSession.voice=v
                test.timing=StubSession.timing=t
                assert json.loads((await server.native(test)).body)=={'sdp':'dummy_answer'}
        test.voice='unknown'
        try:await server.native(test)
        except web.HTTPBadRequest:pass
        else:raise AssertionError()
        print('Local stub passed',len(server.CLOUD_VOICES),'voice options x 3 eagerness settings, disabled mode and invalid input')
asyncio.run(check())
