"""Small, fixed examples for this local Hebrew model. The user text stays in the user message."""
import re

def system(voice_female: bool,address: str,style: str)->str:
    actor='את עוזרת קולית' if voice_female else 'אתה עוזר קולי'
    listener={'m':' עם גבר','f':' עם אישה'}.get(address,'')
    tone={'calm':'רגועה','read':'ברורה'}.get(style,'מנומסת')
    return f'שיחה בעברית{listener}. {actor}. תשובה קצרה ו{tone} בלבד. לדוגמה, תודה, אבל אני לא שותה.'

def for_utterance(voice_female: bool,address: str,style: str,text: str)->str:
    """Select brief guidance by topic. Story prosody alone should not turn questions into stories."""
    if re.search(r'(?<![א-ת])(?:סיפור|אגדה|מעשייה|סיפורים)(?![א-ת])',text):
        return 'Write a very short story in everyday Hebrew, only two sentences. Keep the subject requested by the listener.'
    if re.search(r'(?:איפה|היכן) את(?:ה)?(?:\s|[?!.,]|$)|מה המיקום שלך|איפה נמצא(?:ת)? המערכת',text):
        gender='female' if voice_female else 'male'
        to={'m':' speaking to a man','f':' speaking to a woman'}.get(address,'')
        return (f'You are a {gender} virtual voice{to}, no body or physical location. '
                'One short reply in Hebrew. For example, אני כאן, בשיחה איתך.')
    if (re.search(r'רוצה|תרצה|תרצי|להציע|בא לך|להכין לך|אפשר להציע|מתחשק לך',text) and
        re.search(r'(?<![א-ת])(?:מים|קפה|תה|לשתות|שתייה|משקה|מיץ|שוקו)(?![א-ת])',text)):
        return system(voice_female,address,style)
    if re.fullmatch(r'[הי !,.]*תודה(?: רבה)?[ !,.]*',text):
        return ('את עוזרת קולית. עני' if voice_female else 'אתה עוזר קולי. ענה')+' בעברית פשוטה. דוגמה: בשמחה, תמיד כיף לעזור!'
    who='female' if voice_female else 'male'
    to={'m':' speaking to a man','f':' speaking to a woman'}.get(address,'')
    tone='gentle' if style=='calm' else 'friendly'
    return (f'You are a {tone} {who} AI voice{to}. '
            'Reply in one short sentence in simple spoken Hebrew. If unsure, say so. No emoji or Markdown.')
