"""Semantic anchors for relative *delivery*, never a diagnosis of the speaker."""
AFFINITY={
 'subdued':['לילה טוב וחלומות נעימים','הוא נח בשלווה', 'השקט נעים ומרגיע','נרדמנו בשקט','דבר בשקט כדי לא להעיר אותה','קשה לי ואני בוכה','זה עצוב וכואב מאוד','אני מצטערת על האובדן שלך','כולנו מתגעגעים אליו','אני מפחדת','קח נשימה עמוקה','הכול בסדר, אפשר להירגע','שברון לב','זה ממש מאכזב','אני מבינה את הכאב שלך','מצטער לשמוע שזה קרה לך','a quiet lullaby','I am truly sorry for your loss'],
 'animated':['איזה כיף שזכינו בתחרות','זאת הפתעה מדהימה','אף אחד לא האמין למראה עיניו','כולם צחקו בקול רם','הוא התרגש עד השמיים','סוף סוף הצלחנו','כולם פרצו במחיאות כפיים','כל כך התגעגעתי אליך','זה פשוט קורע מצחוק','אני מאושרת עד הגג','הוא ניצח בגמר','אני נרגש לקראת ההרפתקה','משהו מוזר קרה פתאום','we won the race','what a wonderful surprise'],
 'plain':['מה שלומך','היום יום חמישי','נסענו ברכבת','יש לי שאלה','אסביר איך עושים את זה','אני בבית','סיימתי את המשימה','אני פה איתך','הקובץ נשמר במחשב','אפשר לעשות את זה אחר כך','הוא הלך לעבודה','בשבע בבוקר','איך אני יכולה לעזור','אני לא יודע','the meeting is at nine']}

class Direction:
    def __init__(self,embed):
        self.embed=embed
        self.regions={k:embed.encode(x) for k,x in AFFINITY.items()}

    def assess(self,line):
        import re
        v=self.embed.encode([line])[0]
        score={k:float((mat@v).max()) for k,mat in self.regions.items()}
        a,b,_=sorted(score,key=score.get,reverse=True)
        high=score[a]
        margin=high-score[b]
        bias=0.
        if a!='plain' and high>.56 and margin>.07:
            bias=(1 if a=='animated' else -1)*min(.29,(high-.54)*1.5,(margin-.05)*2.1)
        if bias>0 and re.search(r'\b(?:לא|אין|בלי|אף פעם|not|never)\b',line):bias=0.
        return {'bias':round(bias,3),'scores':{k:round(n,3) for k,n in score.items()}}

if __name__=='__main__':
    from semantic import Semantic
    from pathlib import Path
    import json,sys
    from emote import plan
    d=Direction(Semantic(Path(sys.argv[1])/'intent'))
    trials=['יש רגעים שהלב נשבר.','פרצנו בצחוק.','הרכבת יוצאת בשבע.','הוא ניצח את כל החברים שלו במשחק.','זה לא מצחיק בכלל!','שכבנו מחובקים ונרדמנו.','תפסנו את האוטובוס האחרון.','הצחוק שלהם הדביק את כולם.','הוא היה זקוק למנוחה.','אבא שלי הלך לעולמו.','מחר תהיה מסיבה גדולה.','מה נשמע?','לילה טוב.','הצלחנו לנצח במשחק.','היא רק רצתה לעצום את העיניים.','איבדתי את הטלפון.']
    for t in trials:
        r=d.assess(t)
        base=plan(t,90,True,'chat',0)['level']
        adjusted=plan(t,90,True,'chat',0,r['bias'])['level']
        for level in [0,10,44,90,100]:
            for style in ['story','calm','chat','read']:
                assert plan(t,level,False,style,1,r['bias'])['level']==level
                assert 0<=plan(t,level,True,style,1,r['bias'])['level']<=level
        print(json.dumps(dict(text=t,base=base,adjusted=adjusted,**r),ensure_ascii=False))
