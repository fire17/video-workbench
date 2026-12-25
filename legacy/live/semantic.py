"""Conservative speech-act retrieval for overlapping turns. Scores are cosine, not probabilities."""
from ear import np,ort,Path
import os
os.environ['TOKENIZERS_PARALLELISM']='false'
from tokenizers import Tokenizer
EXAMPLES={
 'backchannel': ['אני מקשיב לך','ממש מעניין','זה הגיוני','כן נכון','הבנתי','אה אוקיי','נשמע טוב','אהה','בדיוק ככה','אני מבינה','תמשיך לספר','אני איתך','אה כן ברור','uh huh','keep going','I follow','right','okay'],
 'stop': ['חכי רגע','עצור','די','תפסיקי לדבר','שקט בבקשה','תן לי שנייה','שנייה אחת','רגע רגע','אפשר לעצור פה','חכה שנייה','זה מספיק','stop talking','pause for a moment','hold on','let me speak'],
 'reply':['לא לזה התכוונתי','אפשר לשאול שאלה','לא הבנתי','מה אמרת עכשיו','תחזור על מה שאמרת','ספר לי עוד על זה','בואי נדבר על משהו אחר','אפשר לשנות נושא','זה לא נכון','לא מסכים','מה זה אומר','יש לי רעיון אחר','why is that','could you repeat it','what do you mean','actually I meant something else']}
class Semantic:
    def __init__(self,path):
        opts=ort.SessionOptions();opts.intra_op_num_threads=1;opts.inter_op_num_threads=1
        opts.add_session_config_entry('session.intra_op.allow_spinning','0')
        self.model=ort.InferenceSession(str(Path(path)/'model_quint8_avx2.onnx'),opts,providers=['CPUExecutionProvider'])
        self.tok=Tokenizer.from_file(str(Path(path)/'tokenizer.json'))
        self.tok.enable_truncation(max_length=72);self.tok.enable_padding()
        self.bank={k:self.encode(v) for k,v in EXAMPLES.items()}
    def encode(self,strings):
        items=self.tok.encode_batch(strings)
        ids=np.asarray([i.ids for i in items],dtype='int64')
        mask=np.asarray([i.attention_mask for i in items],dtype='int64')
        f=dict(input_ids=ids,attention_mask=mask,token_type_ids=np.zeros_like(ids))
        z=self.model.run(None,{i.name:f[i.name] for i in self.model.get_inputs()})[0]
        x=(z*mask[:,:,None]).sum(axis=1)
        return x/(np.linalg.norm(x,axis=1,keepdims=True)+1e-8)
    def predict(self,text):
        v=self.encode([text])[0]
        scores={k:float(np.max(mat@v)) for k,mat in self.bank.items()}
        a,b,*_=sorted(scores,key=scores.get,reverse=True)
        if scores[a]<.68 or scores[a]-scores[b]<.09 or len(text.split())>6:a='reply'
        return {'action':a,'scores':{k:round(x,3) for k,x in scores.items()}}
if __name__=='__main__':
    import sys,time,json
    model=Semantic(Path(sys.argv[1])/'intent')
    trials={'backchannel':['כן אני מקשיבה','אני מבין אותך','נו תמשיכי','אה עכשיו זה הגיוני','זה ממש מעניין','אוקיי סבבה','אה הבנתי אותך','נכון לגמרי','בדיוק מה שחשבתי','כן כן אני איתך'],
            'stop':['רק שנייה אחת','רגע בבקשה','עצרי רגע','אפשר שנייה שקט','חכה לי רגע','מספיק כרגע','תפסיק לדבר','הפסקה קטנה בבקשה','let me finish','stop please'],
            'reply':['רגע יש לי שאלה אחרת','אני לא מבין בכלל','איפה זה קרה','את רוצה קפה','איך הגעת לזה','זה ממש לא נכון','דווקא לא','תסבירי את זה שוב','תמשיך מהמשפט הקודם','למה להפסיק עכשיו','תקראי לי סיפור','לא כל כך הבנתי','אפשר להמשיך מחר','איך היה לך אתמול','איזה יופי של סיפור תספרי עוד אחד']}
    for k,ts in trials.items():
        for t in ts:
            start=time.monotonic();y=model.predict(t)
            print(json.dumps(dict(text=t,expected=k,ms=round((time.monotonic()-start)*1000,2),**y),ensure_ascii=False))
