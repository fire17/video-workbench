package live.genie.studio;

import android.Manifest;
import android.app.Activity;
import android.content.*;
import android.content.pm.PackageManager;
import android.content.res.AssetFileDescriptor;
import android.graphics.*;
import android.graphics.drawable.GradientDrawable;
import android.media.*;
import android.net.Uri;
import android.os.*;
import android.speech.*;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.text.InputFilter;
import android.view.*;
import android.widget.*;
import org.json.JSONObject;
import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.util.*;
import java.util.concurrent.*;

public final class StudioActivity extends Activity {
    static final String SITE="http://127.0.0.1:8765";
    static final String ENDPOINT="http://127.0.0.1:8765/v1/audio/speech";
    static final int INK=0xffeef2fa, ICE=0xff97f5dd, PANEL=0xff191d2b;
    private final ArrayList<String> ids=new ArrayList<>(), names=new ArrayList<>();
    private final ExecutorService network=Executors.newCachedThreadPool();
    private final Handler main=new Handler(Looper.getMainLooper());
    private volatile HttpURLConnection connection;
    private volatile int epoch;
    private LinearLayout page;
    private EditText editor;
    private TextView result, strength;
    private Spinner voices, locale;
    private CheckBox dynamic;
    private SeekBar slider;
    private TextToSpeech speech;
    private SpeechRecognizer mic;
    private MediaPlayer player;
    private File temp;
    private boolean ready;
    private int requested=-1;
    private int px(int n){return (int)(n*getResources().getDisplayMetrics().density+.5f);}
    private <T extends View>T add(T v,int top){
        LinearLayout.LayoutParams p=new LinearLayout.LayoutParams(-1,-2);
        p.topMargin=px(top);page.addView(v,p);return v;
    }
    private TextView line(String t,int size,int color){
        TextView v=new TextView(this);v.setText(t);v.setTextColor(color);
        v.setTextSize(size);v.setGravity(Gravity.START);return add(v,12);
    }
    private void button(String t,boolean primary,Runnable action){
        Button b=new Button(this);b.setAllCaps(false);b.setText(t);b.setTextSize(17);
        b.setTextColor(primary?0xff0a161e:INK);b.setMinHeight(px(51));
        GradientDrawable g=new GradientDrawable();g.setColor(primary?ICE:PANEL);g.setCornerRadius(px(21));b.setBackground(g);
        b.setOnClickListener(v->action.run());add(b,8);
    }
    private Spinner choices(String label,List<String> entries){
        line(label,15,ICE);
        Spinner s=add(new Spinner(this),3);
        s.setAdapter(new ArrayAdapter<>(this,android.R.layout.simple_spinner_dropdown_item,entries));
        s.setMinimumHeight(px(48));s.setContentDescription(label);return s;
    }
    private String readAsset(String path) throws IOException{
        try(BufferedReader r=new BufferedReader(new InputStreamReader(getAssets().open(path),StandardCharsets.UTF_8))){
            StringBuilder b=new StringBuilder();String t;
            while((t=r.readLine())!=null)b.append(t).append('\n');
            return b.toString();
        }
    }
    @Override public void onCreate(Bundle saved){
        super.onCreate(saved);
        ScrollView outer=new ScrollView(this);outer.setLayoutDirection(View.LAYOUT_DIRECTION_RTL);
        outer.setOnApplyWindowInsetsListener((v,i)->{
            v.setPadding(i.getSystemWindowInsetLeft(),i.getSystemWindowInsetTop(),i.getSystemWindowInsetRight(),i.getSystemWindowInsetBottom());
            return i;
        });
        page=new LinearLayout(this);page.setOrientation(LinearLayout.VERTICAL);
        page.setPadding(px(20),px(16),px(20),px(30));outer.addView(page);setContentView(outer);
        line("Genie Live",32,INK).setTypeface(Typeface.DEFAULT_BOLD);
        line("אולפן קולי  ·  Android",16,ICE);
        try{
            for(String row:readAsset("voices.tsv").split("\n")){
                String[] a=row.split("\t");ids.add(a[0]);names.add(a[1]);
            }
        }catch(Exception e){ids.clear();names.clear();ids.add("noa");names.add("נועה");}
        editor=add(new EditText(this),15);editor.setTextSize(21);editor.setMinLines(4);
        editor.setFilters(new InputFilter[]{new InputFilter.LengthFilter(1600)});
        editor.setGravity(Gravity.START|Gravity.TOP);editor.setContentDescription("טקסט להקראה ולתמלול");
        editor.setHint("כתבו כאן או לחצו על הכתבה");editor.setText("רגע. זאת באמת את? וואו, כמה התגעגעתי!");
        result=line("מוכן",17,ICE);result.setAccessibilityLiveRegion(View.ACCESSIBILITY_LIVE_REGION_POLITE);
        button("עצירה",false,()->{halt();status("נעצר");});
        button("הכתבה לטקסט",true,this::dictate);
        button("הקראה בקול המכשיר",false,this::speak);
        button("העתקה",false,()->{
            getSystemService(ClipboardManager.class).setPrimaryClip(ClipData.newPlainText("Genie",editor.getText().toString()));status("הועתק");
        });
        button("ניקוי",false,()->{halt();editor.setText("");status("מוכן");});
        locale=choices("שפת המכשיר להכתבה ולהקראה",Arrays.asList("עברית","English"));
        strength=line("עוצמת הבעה · 65%",17,ICE);
        slider=add(new SeekBar(this),6);slider.setMax(100);slider.setProgress(65);slider.setMinimumHeight(px(48));
        slider.setContentDescription("עוצמת הבעה");
        slider.setOnSeekBarChangeListener(new SeekBar.OnSeekBarChangeListener(){
            public void onProgressChanged(SeekBar s,int p,boolean b){strength.setText("עוצמת הבעה · "+p+"%");}
            public void onStartTrackingTouch(SeekBar s){}
            public void onStopTrackingTouch(SeekBar s){}
        });
        voices=choices("קול Genie לדוגמה ולשרת המקומי",names);
        button("דוגמת געגוע · ללא אינטרנט",false,this::sample);
        dynamic=add(new CheckBox(this),10);dynamic.setText("הבעה דינמית בשרת המקומי");dynamic.setChecked(true);
        button("הקראת הטקסט בשרת Genie המקומי",false,this::render);
        line("הכתבה וקול מערכת תלויים בשירותי המכשיר ועשויים להשתמש ברשת. הקלטה תתחיל רק לאחר לחיצה על הכתבה. חיבור לשרת דורש שירות Genie מקומי בפורט 8765.",15,0xffb9c4d8);
        button("פתיחת האולפן באתר",false,()->{
            try{startActivity(new Intent(Intent.ACTION_VIEW,Uri.parse(SITE)));}catch(ActivityNotFoundException ex){status("לא נמצא דפדפן");}
        });
        button("קרדיטים",false,()->{try{new android.app.AlertDialog.Builder(this).setTitle("Genie Live").setMessage(readAsset("CREDITS.txt")).setPositiveButton("סגירה",null).show();}catch(IOException e){status("קובץ המקורות חסר");}});
        speech=new TextToSpeech(this,x->main.post(()->{
            if(isDestroyed()||x!=TextToSpeech.SUCCESS)return;
            ready=true;
            speech.setOnUtteranceProgressListener(new UtteranceProgressListener(){
                public void onStart(String s){}
                public void onDone(String s){notifyState(s,"מוכן");}
                public void onError(String s){notifyState(s,"ההקראה נכשלה");}
                private void notifyState(String id,String text){main.post(()->{if(id.equals(String.valueOf(epoch)))status(text);});}
            });
        }));
    }
    private Locale lang(){return Locale.forLanguageTag(locale.getSelectedItemPosition()==0?"he-IL":"en-US");}
    private void status(String t){result.setText(t);}
    private void halt(){
        epoch++;
        if(mic!=null){mic.cancel();mic.destroy();mic=null;}
        editor.setEnabled(true);
        if(ready)speech.stop();
        if(player!=null){player.release();player=null;}
        if(temp!=null){temp.delete();temp=null;}
        HttpURLConnection c=connection;connection=null;
        if(c!=null)network.execute(c::disconnect);
    }
    private void speak(){
        halt();String text=editor.getText().toString().trim();
        if(text.isEmpty()){status("חסר טקסט");return;}
        if(!ready||speech.setLanguage(lang())<0){status("נדרשת חבילת קול תואמת במכשיר");return;}
        speech.setSpeechRate(Delivery.rate(slider.getProgress()));speech.setPitch(Delivery.pitch(slider.getProgress()));
        status("מקריא בקול מערכת");
        if(speech.speak(text,TextToSpeech.QUEUE_FLUSH,null,String.valueOf(epoch))==TextToSpeech.ERROR)status("ההקראה נכשלה");
    }
    private void sample(){
        halt();String name=ids.get(voices.getSelectedItemPosition())+"-0-"+Delivery.band(slider.getProgress())+".mp3";
        try(AssetFileDescriptor a=getAssets().openFd(name)){
            player=new MediaPlayer();player.setDataSource(a.getFileDescriptor(),a.getStartOffset(),a.getLength());play();
        }catch(Exception e){halt();status("הדוגמה אינה זמינה");}
    }
    private void play(){
        int id=epoch;status("מנגן");
        player.setOnPreparedListener(p->{if(epoch==id)p.start();});
        player.setOnCompletionListener(p->{if(epoch==id){halt();status("מוכן");}});
        player.setOnErrorListener((p,w,e)->{if(epoch==id){halt();status("לא ניתן לנגן");}return true;});
        player.prepareAsync();
    }
    private void render(){
        halt();final int id=epoch;
        String text=editor.getText().toString().trim();
        if(text.isEmpty()){status("חסר טקסט");return;}
        final byte[] payload;
        try{
            payload=new JSONObject().put("text",text).put("voice",ids.get(voices.getSelectedItemPosition())).put("level",slider.getProgress())
                .put("dynamic",dynamic.isChecked()).toString().getBytes(StandardCharsets.UTF_8);
        }catch(Exception e){status("לא ניתן להכין את הבקשה");return;}
        status("מכין קול בשרת המקומי");
        network.execute(()->{
            HttpURLConnection c=null;File f=null;
            try{
                c=(HttpURLConnection)new URL(ENDPOINT).openConnection(Proxy.NO_PROXY);
                connection=c;if(epoch!=id)return;
                c.setInstanceFollowRedirects(false);c.setConnectTimeout(4500);c.setReadTimeout(150000);c.setDoOutput(true);
                c.setRequestMethod("POST");c.setRequestProperty("Content-Type","application/json");
                try(OutputStream o=c.getOutputStream()){o.write(payload);}
                if(c.getResponseCode()!=200)throw new IOException();
                f=File.createTempFile("voice", ".wav",getCacheDir());
                try(InputStream in=c.getInputStream();OutputStream out=new FileOutputStream(f)){
                    int n,total=0;byte[] b=new byte[16384];
                    while((n=in.read(b))!=-1){
                        total+=n;
                        if(total>32*1024*1024||epoch!=id)throw new IOException();
                        out.write(b,0,n);
                    }
                }
                File audio=f;
                main.post(()->{
                    if(epoch!=id){audio.delete();return;}
                    try{temp=audio;player=new MediaPlayer();player.setDataSource(audio.getAbsolutePath());play();}
                    catch(Exception e){halt();status("לא ניתן להשמיע את הקובץ");}
                });
                f=null;
            }catch(Exception e){main.post(()->{if(epoch==id)status("השרת המקומי תפוס או אינו זמין");});}
            finally{if(f!=null)f.delete();if(c!=null)c.disconnect();if(connection==c)connection=null;}
        });
    }
    private void dictate(){
        halt();if(checkSelfPermission(Manifest.permission.RECORD_AUDIO)!=PackageManager.PERMISSION_GRANTED){
            requested=epoch;requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO},14);return;
        }
        if(!SpeechRecognizer.isRecognitionAvailable(this)){status("אין שירות הכתבה במכשיר");return;}
        final int id=epoch;
        String saved=editor.getText().toString();
        Intent opts=new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
        opts.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL,RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
        opts.putExtra(RecognizerIntent.EXTRA_LANGUAGE,lang().toLanguageTag());opts.putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS,true);
        editor.setEnabled(false);status("מקשיב");
        try{
            mic=SpeechRecognizer.createSpeechRecognizer(this);
            mic.setRecognitionListener(new RecognitionListener(){
                private void update(Bundle r,boolean done){
                    if(id!=epoch)return;
                    ArrayList<String> words=r==null?null:r.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
                    if(words!=null&&!words.isEmpty())editor.setText(Delivery.combine(saved,words.get(0)));
                    if(done){halt();status("מוכן");}
                }
                public void onPartialResults(Bundle b){update(b,false);}
                public void onResults(Bundle b){update(b,true);}
                public void onError(int e){if(epoch==id){halt();status("שירות ההכתבה אינו זמין או שהדיבור לא זוהה ("+e+")");}}
                public void onEndOfSpeech(){if(epoch==id)status("מתמלל");}
                public void onReadyForSpeech(Bundle b){}
                public void onBeginningOfSpeech(){}
                public void onRmsChanged(float n){}
                public void onBufferReceived(byte[] b){}
                public void onEvent(int e,Bundle b){}
            });
            mic.startListening(opts);
        }catch(Exception e){halt();status("לא ניתן להתחיל הכתבה");}
    }
    @Override public void onRequestPermissionsResult(int code,String[] p,int[] grants){
        super.onRequestPermissionsResult(code,p,grants);
        if(code!=14||requested!=epoch)return;
        if(grants.length>0&&grants[0]==PackageManager.PERMISSION_GRANTED)dictate();else status("דרושה הרשאת מיקרופון");
    }
    @Override protected void onStop(){halt();status("נעצר");super.onStop();}
    @Override protected void onDestroy(){if(speech!=null)speech.shutdown();network.shutdownNow();super.onDestroy();}
}
