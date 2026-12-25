"""Tests using the installed environment, without media, network or the large model weights."""
from server import chunk,intent
from emote import plan
def split(t):
    return [s for s,_ in chunk(t,True)]
assert split('טוב, אז נתחיל. זה סיפור.')==['טוב, אז נתחיל.','זה סיפור.']
assert split('השעה 7.15 בבוקר. עברו 3.2 שניות!')==['השעה 7.15 בבוקר.','עברו 3.2 שניות!']
assert len(split('word '*231+'.'))>10
assert all(len(s)<=74 for s in split('א'*153))
assert list(chunk('אני רוצה לומר לך'))==[]
assert list(chunk('טוב, אז נתחיל. יש '))==[('טוב, אז נתחיל.','יש ')]
assert intent('אל תמשיכי',True,'')=='stop'
assert intent('תמשיכי בבקשה',True,'')=='backchannel'
assert intent('תמשיכי בבקשה',False,'')=='reply'
assert intent('תמשיכי מחר',True,'')=='reply'
assert intent('החתול ישן',True,'החתול ישן על השטיח')=='echo'
assert plan('רגע!')['level']>plan('רגעים יפים')['level']
assert plan('אבא שלי הלך לעולמו.',100,bias=.2)['level']<=22
assert plan('פרצנו בצחוק.',90,bias=.29)['level']==77
print('Core segmentation, overlap and direction tests passed.')
