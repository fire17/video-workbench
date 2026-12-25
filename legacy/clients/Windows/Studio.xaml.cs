using System;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Media;
using System.Net.Http;
using System.Speech.Recognition;
using System.Speech.Synthesis;
using System.Text;
using System.Threading;
using System.Threading.Tasks;
using System.Web.Script.Serialization;
using System.Windows;
using System.Windows.Media;

namespace Genie {
 public partial class Studio : Window {
    const string URL = "http://127.0.0.1:8765";
    const string Endpoint = "http://127.0.0.1:8765/v1/audio/speech";
    readonly string dir = Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "NativeAssets");
    readonly HttpClient http = new HttpClient(new HttpClientHandler { UseProxy=false, AllowAutoRedirect=false })
        {Timeout=TimeSpan.FromSeconds(150), MaxResponseContentBufferSize=33554432};
    int epoch;
    string[] ids;
    string SelectedLanguage => Locale.SelectedIndex == 0 ? "he" : "en";
    SpeechRecognitionEngine mic;
    SpeechSynthesizer speech;
    MediaPlayer sample;
    SoundPlayer player;
    MemoryStream wav;
    CancellationTokenSource transfer;

    public Studio() {
        InitializeComponent();
        var rows = File.ReadAllLines(Path.Combine(dir,"voices.tsv"),Encoding.UTF8).Select(s=>s.Split('\t')).ToArray();
        ids = rows.Select(s=>s[0]).ToArray();
        Voice.ItemsSource = rows.Select(s=>s[1]).ToArray();
        Voice.SelectedIndex = 0;
        Closed += (s,e)=>{Stop();http.Dispose();};
    }
    void Stop(string text="נעצר"){
        epoch++;Editor.IsReadOnly=false;
        if(transfer!=null){transfer.Cancel();transfer.Dispose();transfer=null;}
        if(mic!=null){
            try {mic.RecognizeAsyncCancel();} catch(InvalidOperationException){}
            mic.Dispose();mic=null;
        }
        if(speech!=null){speech.SpeakAsyncCancelAll();speech.Dispose();speech=null;}
        if(sample!=null){sample.Close();sample=null;}
        if(player!=null){player.Stop();player.Dispose();player=null;}
        if(wav!=null){wav.Dispose();wav=null;}
        Status.Text=text;
    }
    void StopClick(object s,RoutedEventArgs e){Stop();}
    void Clear(object s,RoutedEventArgs e){Stop("מוכן");Editor.Clear();}
    void Copy(object s,RoutedEventArgs e){
        try {Clipboard.SetText(Editor.Text);Status.Text="הועתק";} catch(Exception){Status.Text="לא ניתן להעתיק כעת";}
    }
    void Site(object s,RoutedEventArgs e){
        try {Process.Start(new ProcessStartInfo(URL){UseShellExecute=true});} catch(Exception){Status.Text="לא נמצא דפדפן";}
    }
    void Credits(object s,RoutedEventArgs e){MessageBox.Show(File.ReadAllText(Path.Combine(dir,"CREDITS.txt")),"Genie Live");}
    void IfCurrent(int id,Action callback){
        Dispatcher.BeginInvoke(new Action(()=>{if(epoch==id)callback();}));
    }
    void Dictate(object s,RoutedEventArgs e){
        Stop("מקשיב");int id=epoch;var before=Editor.Text.Trim();
        try {
            var lang=SpeechRecognitionEngine.InstalledRecognizers().FirstOrDefault(r=>r.Culture.TwoLetterISOLanguageName==SelectedLanguage);
            if(lang==null){Stop("אין מזהה דיבור בשפה שבחרת. אפשר לנסות Win + H בתוך תיבת הטקסט.");return;}
            mic=new SpeechRecognitionEngine(lang);
            mic.LoadGrammar(new DictationGrammar());mic.SetInputToDefaultAudioDevice();
            Editor.IsReadOnly=true;
            Action<string> insert=t=>{if(!string.IsNullOrWhiteSpace(t))Editor.Text=(before.Length==0?"":before+"\r\n")+t;};
            mic.SpeechHypothesized += (sender,args)=>{var t=args.Result.Text;IfCurrent(id,()=>insert(t));};
            mic.RecognizeCompleted += (sender,args)=>{
                var t=args.Cancelled||args.Error!=null?null:args.Result?.Text;
                IfCurrent(id,()=>{insert(t);Stop(string.IsNullOrEmpty(t)?"הדיבור לא זוהה במלואו":"מוכן");});
            };
            mic.RecognizeAsync(RecognizeMode.Single);
        } catch(Exception){Stop("נדרש שירות זיהוי שפה ומיקרופון זמין");}
    }
    void ReadDevice(object s,RoutedEventArgs e){
        Stop("מקריא בקול מערכת");int id=epoch;
        try{
            speech=new SpeechSynthesizer();
            var match=speech.GetInstalledVoices().FirstOrDefault(v=>v.Enabled&&v.VoiceInfo.Culture.TwoLetterISOLanguageName==SelectedLanguage);
            if(match==null){Stop("לא מותקן קול מתאים. אפשר לנסות את שרת Genie המקומי.");return;}
            speech.SelectVoice(match.VoiceInfo.Name);
            speech.Rate=(int)Math.Round((Level.Value-50)/25);
            speech.SpeakCompleted+=(sender,args)=>IfCurrent(id,()=>Stop(args.Error==null?"מוכן":"ההקראה נכשלה"));
            speech.SpeakAsync(Editor.Text.Trim());
        }catch(Exception){Stop("לא ניתן להשמיע את הטקסט");}
    }
    void Sample(object s,RoutedEventArgs e){
        Stop("מנגן");int id=epoch;
        var n=Level.Value<28?0:Level.Value<74?1:2;
        var file=Path.Combine(dir,ids[Voice.SelectedIndex]+"-0-"+n+".mp3");
        sample=new MediaPlayer();
        sample.MediaEnded+=(sender,args)=>IfCurrent(id,()=>Stop("מוכן"));
        sample.MediaFailed+=(sender,args)=>IfCurrent(id,()=>Stop("לא ניתן לנגן את הדוגמה"));
        sample.Open(new Uri(file));sample.Play();
    }
    async void RenderVoice(object s,RoutedEventArgs e){
        Stop("מכין קול בשרת המקומי");int id=epoch;
        string text=Editor.Text.Trim();
        if(text.Length<1||text.Length>1600){Stop("נדרש טקסט באורך של עד 1,600 תווים");return;}
        transfer=new CancellationTokenSource();
        var token=transfer.Token;
        try{
            var payload=new JavaScriptSerializer().Serialize(new {text, voice=ids[Voice.SelectedIndex],level=(int)Level.Value,dynamic=Dynamic.IsChecked==true});
            using(var data=new StringContent(payload,Encoding.UTF8,"application/json"))
            using(var answer=await http.PostAsync(Endpoint,data,token)){
                answer.EnsureSuccessStatusCode();
                var b=await answer.Content.ReadAsByteArrayAsync();
                if(id!=epoch)return;
                if(b.Length<44 || Encoding.ASCII.GetString(b,0,4)!="RIFF")throw new InvalidDataException();
                wav=new MemoryStream(b);player=new SoundPlayer(wav);Status.Text="מנגן";
                // The loopback API returns a standard 44-byte PCM header, mono 24 kHz PCM16.
                player.Play();
                await Task.Delay(TimeSpan.FromSeconds((b.Length-44)/48000d+.25),token);
                if(id==epoch)Stop("מוכן");
            }
        }catch(Exception){if(epoch==id)Stop("השרת המקומי תפוס או אינו זמין");}
    }
 }
}
