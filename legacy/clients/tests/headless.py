"""Display-free integration exercise. UI rendering and hardware playback stay unverified."""
import sys,os,time,hashlib,subprocess
from pathlib import Path
base=Path(__file__).resolve().parent
sys.path.insert(0,str(base.parent/'Linux'))
os.environ['SDL_AUDIODRIVER']='dummy'
os.environ['SDL_VIDEODRIVER']='dummy'
import studio
from studio import Gtk, GLib
studio.ASSETS=base.parent/'NativeAssets'
import gi
gi.require_version('Pango','1.0')
gi.require_version('PangoCairo','1.0')
from gi.repository import Pango,PangoCairo,Gio
import cairo
print('GTK display available:',Gtk.init_check([])[0])
Gtk.Widget.set_default_direction(Gtk.TextDirection.RTL)
assert Gtk.Widget.get_default_direction()==Gtk.TextDirection.RTL
provider=Gtk.CssProvider()
provider.load_from_data(studio.DARK)

class Text:
    def __init__(self):self.text='';self.history=[]
    def set_text(self,t):self.text=t;self.history.append(t)
    set_label=set_text
class Editor:
    def set_editable(self,v):self.editable=v
class Choice:
    def __init__(self):self.key='noa'
    def get_active_id(self):return self.key
    def get_active(self):return True
class Harness:
    text=studio.Studio.text
    stop=studio.Studio.stop
    clear=studio.Studio.clear
    begin=studio.Studio.begin
    submitting=studio.Studio.submitting
    def __init__(self):
        self.buf=Gtk.TextBuffer()
        self.buf.set_text('רגע. זאת באמת את? וואו, כמה התגעגעתי!')
        self.level=Gtk.Adjustment(value=6,lower=0,upper=100,step_increment=1)
        self.select=Choice();self.dynamic=Choice()
        self.rec=Text();self.status=Text();self.editor=Editor()
        self.job=None;self.recording=False
        self.play=Gio.SimpleAction.new('play',None)
        self.play.connect('activate',lambda *_:self.begin('sample'))
        self.cancel=Gio.SimpleAction.new('stop',None)
        self.cancel.connect('activate',lambda *_:self.stop())

# Observe actual FFplay launches and exact bytes sent to them.
pops=[]
RealPopen=subprocess.Popen
class Observed(RealPopen):
    def __init__(self,*a,**kw):
        super().__init__(*a,**kw)
        pops.append(self)
    def communicate(self,input=None,timeout=None):
        if input:self.digest=hashlib.sha256(input).hexdigest()
        return super().communicate(input,timeout)
subprocess.Popen=Observed
def await_until(fn,limit=8):
    start=time.monotonic(); context=GLib.MainContext.default()
    while not fn():
        if time.monotonic()-start>limit:raise RuntimeError((h.status.history,[(p.pid,p.poll()) for p in pops]))
        while context.pending():context.iteration(False)
        time.sleep(0.005)
    return time.monotonic()-start
h=Harness()
assert h.text()=='רגע. זאת באמת את? וואו, כמה התגעגעתי!'
surface=cairo.ImageSurface(cairo.FORMAT_ARGB32,500,80)
layout=Pango.Layout.new(PangoCairo.FontMap.get_default().create_context())
layout.set_font_description(Pango.FontDescription('DejaVu Sans 14'))
layout.set_text(h.text(),-1)
layout.set_width(470*Pango.SCALE)
layout.set_auto_dir(True)
assert layout.get_line_readonly(0).get_resolved_direction()==Pango.Direction.RTL
assert layout.get_unknown_glyphs_count()==0
assert layout.get_pixel_size()[0]>0

print('RTL default, CSS, real Gtk.TextBuffer and Cairo/Pango Hebrew shaping passed, unknown glyphs 0.')
for key,n,level in [('noa',0,6),('adam',1,50),('maya',2,97)]:
    h.select.key=key;h.level.set_value(level)
    h.play.activate(None);job=h.job
    secs=await_until(lambda: h.job is None)
    assert h.status.text=='מוכן' and h.status.history[-2]=='מנגן'
    q=pops[-1]
    assert q.returncode==0 and q.args[0]=='ffplay' and job.process is None
    assert q.digest==hashlib.sha256((studio.ASSETS/f'{key}-0-{n}.mp3').read_bytes()).hexdigest()
    assert secs>1
    print(key,n,round(secs,3),'s, exact MP3 digest, FFplay exit',q.returncode)
h.play.activate(None);job=h.job
await_until(lambda:job.process is not None and h.status.text=='מנגן')
time.sleep(.18)
assert job.process.poll() is None
h.cancel.activate(None)
delay=await_until(lambda:job.process is None)
assert job.cancel.is_set() and h.status.text=='נעצר' and h.editor.editable and h.job is None
h.clear()
assert h.text()=='' and h.status.text=='נעצר'
# Discard stale state changes queued by the cancelled worker.
ctx=GLib.MainContext.default()
time.sleep(.1)
while ctx.pending():ctx.iteration(False)
assert h.status.text=='נעצר' and all(p.poll() is not None for p in pops)
print('Stop during fourth active clip, cleanup, clear and stale callback suppression passed.',round(delay,3),'s')
