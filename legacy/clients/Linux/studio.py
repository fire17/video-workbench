#!/usr/bin/python3
"""Linux GTK 3 client. Requests only the loopback API. Redirection is disabled."""
import http.client, io, json, os, queue, signal, subprocess, threading, wave, webbrowser
from pathlib import Path
import gi
gi.require_version("Gtk","3.0")
gi.require_version("Gdk","3.0")
from gi.repository import Gdk, GLib, Gtk

SITE="http://127.0.0.1:8765"
ASSETS=Path(__file__).resolve().parents[1]/"NativeAssets"
DARK=b"""
window, scrolledwindow {background-color:#0d101b;color:#eff5ff;}
label {color:#d6e2f6;font-size:16px;}
#title {font-size:30px;font-weight:bold;color:#a5f5df;}
#status {color:#9cf4da;}
button,combobox button {background:#20273a;border:1px solid #3c445a;border-radius:14px;padding:9px;}
button:hover {background:#323f59;}
button:focus {border-color:#96ffe4;}
textview text {background:#181e2b;color:#fff;font-size:21px;}
"""

def band(level):
    return 0 if level<28 else 1 if level<74 else 2

def as_wav(raw):
    if len(raw)<3200:
        raise ValueError("לא הוקלט מספיק שמע")
    b=io.BytesIO()
    with wave.open(b,"wb") as w:
        w.setparams((1,2,16000,0,"NONE","PCM"))
        w.writeframes(raw[:min(32000*24,len(raw)//2*2)])
    return b.getvalue()

def request(route,payload,emit,cancel):
    stream=route!="audio/speech"
    data=payload if isinstance(payload,bytes) else json.dumps(payload,ensure_ascii=False).encode()
    headers={"Content-Type":"audio/wav" if isinstance(payload,bytes) else "application/json",
             "Accept":"application/x-ndjson" if stream else "audio/wav"}
    conn=http.client.HTTPConnection("127.0.0.1",8765,timeout=155)
    try:
        if cancel.is_set():return
        conn.request("POST","/v1/"+route,data,headers)
        r=conn.getresponse()
        if r.status!=200:raise ValueError(f"שגיאה בשרת המקומי ({r.status})")
        if not stream:
            b=r.read(16000001)
            if len(b)>16000000 or not b.startswith(b"RIFF"):raise ValueError("התקבל שמע לא תקין")
            return b
        partial=""
        while not cancel.is_set():
            row=r.readline(65536)
            if not row:break
            m=json.loads(row)
            if m['type']=='delta':partial+=m['text']
            elif m['type']=='partial':partial=m['text']
            elif m['type']=='final':emit(m['text']);return
            else:raise ValueError("העיבוד לא הושלם")
            emit(partial)
        if not cancel.is_set():raise ValueError("התשובה נקטעה")
    finally:
        conn.close()

class Job:
    def __init__(self):
        self.cancel=threading.Event()
        self.lock=threading.Lock()
        self.process=None
    def run(self,args,payload=None,record=False):
        with self.lock:
            if self.cancel.is_set():return b""
            self.process=p=subprocess.Popen(args,stdin=subprocess.PIPE if payload else subprocess.DEVNULL,
                                            stdout=subprocess.PIPE,stderr=subprocess.DEVNULL)
        try:
            out,_=p.communicate(payload,timeout=32 if record else 260)
            if p.returncode and not (record and out):raise ValueError("אין גישה להתקן השמע")
            return out
        finally:
            if p.poll() is None:p.kill();p.wait()
            with self.lock:self.process=None
    def stop(self,finish=False):
        if not finish:self.cancel.set()
        with self.lock:
            if self.process and self.process.poll() is None:
                try:self.process.send_signal(signal.SIGINT if finish else signal.SIGTERM)
                except ProcessLookupError:pass

class Studio(Gtk.Window):
    def __init__(self):
        super().__init__(title="Genie Live")
        self.set_default_size(535,745)
        self.job=None
        self.recording=False
        provider=Gtk.CssProvider();provider.load_from_data(DARK)
        Gtk.StyleContext.add_provider_for_screen(self.get_screen(),provider,Gtk.STYLE_PROVIDER_PRIORITY_APPLICATION)
        outer=Gtk.Box(orientation=Gtk.Orientation.VERTICAL,spacing=8)
        outer.set_border_width(18);self.add(outer)
        panel=Gtk.ScrolledWindow()
        panel.set_policy(Gtk.PolicyType.NEVER,Gtk.PolicyType.AUTOMATIC)
        outer.pack_start(panel,True,True,0)
        page=Gtk.Box(orientation=Gtk.Orientation.VERTICAL,spacing=10);panel.add(page)
        def label(s,owner=page):
            q=Gtk.Label(label=s,xalign=1);q.set_line_wrap(True);owner.pack_start(q,False,False,0);return q
        def button(s,fn,owner=page):
            b=Gtk.Button.new_with_label(s);b.connect("clicked",lambda _:fn());owner.pack_start(b,True,True,0);return b
        def row(owner=page):
            box=Gtk.Box(spacing=9);owner.pack_start(box,False,False,0);return box
        label("Genie Live").set_name("title")
        label("אולפן קולי  ·  Linux")
        self.editor=Gtk.TextView()
        self.editor.set_wrap_mode(Gtk.WrapMode.WORD_CHAR)
        self.editor.set_justification(Gtk.Justification.RIGHT)
        self.editor.set_right_margin(10);self.editor.set_top_margin(12);self.editor.set_left_margin(10)
        self.buf=self.editor.get_buffer()
        self.buf.set_text("רגע. זאת באמת את? וואו, כמה התגעגעתי!")
        sc=Gtk.ScrolledWindow();sc.set_min_content_height(135);sc.add(self.editor);page.pack_start(sc,False,False,0)
        actions=row()
        self.rec=button("הכתבה",lambda:self.begin("mic"),actions)
        button("שאלה למודל",lambda:self.begin("chat"),actions)
        actions=row()
        button("העתקה",self.copy,actions);button("ניקוי",self.clear,actions)
        label("קול Genie")
        self.select=Gtk.ComboBoxText()
        for r in (ASSETS/"voices.tsv").read_text().splitlines():
            key,name=r.split("\t");self.select.append(key,name)
        self.select.set_active(0);page.pack_start(self.select,False,False,0)
        label("עוצמת הבעה")
        self.level=Gtk.Scale.new_with_range(Gtk.Orientation.HORIZONTAL,0,100,1)
        self.level.set_direction(Gtk.TextDirection.LTR)
        self.level.set_value(65);page.pack_start(self.level,False,False,0)
        self.dynamic=Gtk.CheckButton.new_with_label("הבעה דינמית בשרת המקומי");self.dynamic.set_active(True)
        page.pack_start(self.dynamic,False,False,0)
        button("הקראה בשרת Genie המקומי",lambda:self.begin("tts"))
        button("דוגמת געגוע · ללא אינטרנט",lambda:self.begin("sample"))
        label("הכתבה של עד 24 שניות, שאלה והקראה דורשות שרת מקומי בפורט 8765. הטקסט שנבחר לשאלה יוחלף בתשובה.")
        r=row();button("פתיחת האתר",lambda:webbrowser.open(SITE),r);button("קרדיטים",self.credits,r)
        self.status=label("מוכן",outer);self.status.set_name("status")
        button("עצירה וביטול",self.stop,outer)
        self.connect("destroy",lambda *_:(self.stop(),Gtk.main_quit()))
    def credits(self):
        dlg=Gtk.MessageDialog(transient_for=self,modal=True,buttons=Gtk.ButtonsType.CLOSE,text="Genie Live")
        dlg.format_secondary_text((ASSETS/"CREDITS.txt").read_text());dlg.run();dlg.destroy()
    def text(self):return self.buf.get_text(*self.buf.get_bounds(),True).strip()
    def copy(self):Gtk.Clipboard.get(Gdk.SELECTION_CLIPBOARD).set_text(self.text(),-1)
    def clear(self):self.stop();self.buf.set_text("")
    def stop(self,message="נעצר"):
        if self.job:self.job.stop()
        self.job=None;self.editor.set_editable(True);self.recording=False
        self.rec.set_label("הכתבה");self.status.set_text(message)
    def submitting(self):
        self.recording=False
        self.rec.set_label("הכתבה")
        self.status.set_text("מתמלל")
    def begin(self,mode):
        if mode=="mic" and self.recording:
            self.job.stop(True);self.submitting();return
        self.stop("מעבד")
        text=self.text()
        if mode in ("tts","chat") and not 1<=len(text)<=1600:self.status.set_text("נדרש טקסט באורך עד 1,600 תווים");return
        voice=self.select.get_active_id();level=int(self.level.get_value());dyn=self.dynamic.get_active()
        job=self.job=Job()
        def dispatch(fn,*args):
            def apply():
                if self.job is job:fn(*args)
                return False
            GLib.idle_add(apply)
        def show(t):dispatch(self.buf.set_text,((text+"\n") if text and mode=="mic" else "")+t)
        if mode in ("chat","mic"):self.editor.set_editable(False)
        if mode=="mic":
            self.recording=True;self.rec.set_label("סיום ותמלול");self.status.set_text("מקשיב")
        def task():
            try:
                if mode=="mic":
                    raw=job.run(["ffmpeg","-v","error","-nostdin","-f","pulse","-i","default","-t","24","-ar","16000","-ac","1","-f","s16le","-"],record=True)
                    dispatch(self.submitting)
                    request("audio/transcriptions?language=he",as_wav(raw),show,job.cancel)
                elif mode=="chat":
                    request("chat",dict(text=text,voice=voice,language="he"),show,job.cancel)
                else:
                    data=(ASSETS/f"{voice}-0-{band(level)}.mp3").read_bytes() if mode=="sample" else request("audio/speech",dict(text=text,voice=voice,level=level,dynamic=dyn),show,job.cancel)
                    if not data:return
                    dispatch(self.status.set_text,"מנגן")
                    job.run(["ffplay","-loglevel","error","-nodisp","-autoexit","-i","pipe:0"],data)
                dispatch(self.stop,"מוכן")
            except ValueError as e:dispatch(self.stop,str(e))
            except FileNotFoundError:dispatch(self.stop,"חסרים קובצי שמע או FFmpeg")
            except (OSError,subprocess.SubprocessError,http.client.HTTPException):dispatch(self.stop,"לא ניתן לגשת לשרת או להתקן השמע")
            except Exception:dispatch(self.stop,"הפעולה לא הושלמה")
        threading.Thread(target=task,daemon=True).start()

if __name__=="__main__":
    Gtk.Widget.set_default_direction(Gtk.TextDirection.RTL)
    s=Studio();s.show_all();Gtk.main()
