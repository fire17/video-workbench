"""Static project checks, real Java logic test and in-process Linux fixture. Never contacts a production server."""
from pathlib import Path
import sys,json,re,subprocess,tempfile,plistlib,xml.etree.ElementTree as et
import hashlib,shutil,threading,io,wave
from unittest.mock import patch
root=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(root/'Linux'))
import studio

def check_projects():
    xmls=list((root/'Android').rglob('*.xml'))+list((root/'Windows').glob('*.xaml'))+list((root/'Windows').glob('*.csproj'))
    for f in xmls:et.parse(f)
    xaml=(root/'Windows/Studio.xaml').read_text()
    cs=(root/'Windows/Studio.xaml.cs').read_text()
    for cb in re.findall(r'Click="(\w+)"',xaml):
        assert re.search(r'void '+cb+r'\(',cs), cb
    plist=plistlib.loads((root/'Apple/Info.plist').read_bytes())
    assert plist['NSMicrophoneUsageDescription'] and plist['NSSpeechRecognitionUsageDescription']
    assert plistlib.loads((root/'Apple/Genie.entitlements').read_bytes())['com.apple.security.device.audio-input']
    project=(root/'Apple/Genie.xcodeproj/project.pbxproj').read_text()
    ids=set(re.findall(r'\bA[A-F0-9]{23}\b',project))
    definitions=re.findall(r'\b(A[A-F0-9]{23})\s*=\s*\{',project)
    assert ids==set(definitions) and len(ids)==len(definitions)==20
    for f in ['Apple/Genie.swift','Windows/Studio.xaml.cs','Android/app/src/main/java/live/genie/studio/StudioActivity.java']:
        data=(root/f).read_text()
        assert studio.SITE in data and 'http://127.0.0.1:8765/v1/audio/speech' in data
    print(f'Parsed {len(xmls)} XML/XAML projects and resources, both Apple plists, 20 PBX object references, event handlers and URL parity.')
def java(d):
    src=root/'Android/app/src/main/java/live/genie/studio'
    cmd=['java','-m','jdk.compiler/com.sun.tools.javac.Main','-d',d,'-encoding','UTF-8']
    subprocess.run(cmd+[root/'tests/Parse.java',src/'Delivery.java',root/'tests/Check.java'],check=True)
    subprocess.run(['java','-cp',d,'Parse',*src.glob('*.java')],check=True)
    subprocess.run(['java','-cp',d,'live.genie.studio.Check'],check=True)
def bank(d):
    out=Path(d)/'assets'
    if (root.parent/'live/bank').exists():
        subprocess.run([sys.executable,root/'prepare.py','--output',out],check=True)
    else:out=root/'NativeAssets'
    clips=list(out.glob('*.mp3'));assert len(clips)==45
    for f in clips:
        subprocess.run(['ffmpeg','-nostdin','-xerror','-v','error','-i',f,'-f','null','-'],check=True)
    print('Decoded all 45 sampler files.')
def linux():
    assert [studio.band(i) for i in (0,27,28,73,74,100)]==[0,0,1,1,2,2]
    pcm=b'\x10\x22'*16000
    area=studio.as_wav(pcm)
    with wave.open(io.BytesIO(area),'rb') as w:assert w.getframerate()==16000 and w.readframes(16000)==pcm
    class Stub:
        def __init__(self,host,port,timeout):assert host=='127.0.0.1' and port==8765
        def request(self,m,route,body,h):
            assert m=='POST' and route.startswith('/v1/')
            self.path=route;self.status=200
            if 'transcriptions' in route:
                assert body==area and h['Content-Type']=='audio/wav'
                self.lines=[('partial','של'),('final','שלום')]
            elif route=='/v1/chat':
                assert json.loads(body)['text']=='בדיקה'
                self.lines=[('delta','א'),('delta','ב'),('final','אב')]
            else:assert route=='/v1/audio/speech'
        def readline(self,n):
            t,s=self.lines.pop(0)
            return json.dumps(dict(type=t,text=s)).encode()+b'\n'
        def getresponse(self):return self
        def read(self,n):return area
        def close(self):pass
    with patch.object(studio.http.client,'HTTPConnection',Stub):
        cancel=threading.Event();arr=[]
        studio.request('chat',dict(text='בדיקה'),arr.append,cancel)
        assert arr==['א','אב','אב']
        arr.clear()
        studio.request('audio/transcriptions?language=he',area,arr.append,cancel)
        assert arr==['של','שלום']
        assert studio.request('audio/speech',{},arr.append,cancel)==area
        cancel.set();assert studio.request('audio/speech',{},arr.append,cancel) is None
    print('GTK imported. PCM and NDJSON chat, recognition, speech, cancel tests passed with a local stub.')

if __name__=='__main__':
    check_projects()
    with tempfile.TemporaryDirectory() as d:
        java(d);linux();bank(d)
