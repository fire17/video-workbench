"""Restricted, conversational singular second-person readings for Modern Hebrew.

Rows contain the two vocalizations and the two phoneme strings of each spelling.
Keep changes conditional on lexical, speaker/addressee and alignment checks.
"""
import re

MARKS = re.compile('[\u0591-\u05bd\u05bf\u05c1\u05c2\u05c4\u05c5\u05c7]')
def unpoint(s):
    return MARKS.sub('',s)

def forms(rows):
    out={}
    for row in rows.strip().splitlines():
        m,f,a,b=row.split()
        assert unpoint(m)==unpoint(f) and unpoint(m) not in out, row
        out[unpoint(m)]=(m,f,a,b)
    return out

# These readings are keyed by consonantal spelling. Do not conflate full and short spellings.
ADDRESS=forms("""
לְךָ לָךְ leχˈa lˈaχ
שֶׁלְּךָ שֶׁלָּךְ ʃelχˈa ʃelˈaχ
אוֹתְךָ אוֹתָךְ ʔotχˈa ʔotˈaχ
אִתְּךָ אִתָּךְ ʔitχˈa ʔitˈaχ
אִיתְּךָ אִיתָּךְ ʔitχˈa ʔitˈaχ
אֶצְלְךָ אֶצְלֵךְ ʔetsleχˈa ʔetslˈeχ
בִּשְׁבִילְךָ בִּשְׁבִילֵךְ biʃvilχˈa biʃvilˈeχ
שְׁלוֹמְךָ שְׁלוֹמֵךְ ʃlomχˈa ʃlomˈeχ
מִמְּךָ מִמֵּךְ mimχˈa mimˈeχ
בִּגְלָלְךָ בִּגְלָלֵךְ biɡlalχˈa biɡlalˈeχ
בִּמְקוֹמְךָ בִּמְקוֹמֵךְ bimkomχˈa bimkomˈeχ
לְיָדְךָ לְיָדֵךְ lejadχˈa lejadˈeχ
כָּמוֹךָ כָּמוֹךְ kamˈoχa kamˈoχ
מוּלְךָ מוּלֵךְ mulχˈa mulˈeχ
עֲבוּרְךָ עֲבוּרֵךְ ʔavuʁχˈa ʔavuʁˈeχ
בִּשְׁמְךָ בִּשְׁמֵךְ biʃmχˈa biʃmˈeχ
לְדַעְתְּךָ לְדַעְתֵּךְ ledaʔatχˈa ledaʔatˈeχ
אָמַרְתָּ אָמַרְתְּ ʔamˈaʁta ʔamˈaʁt
שָׁמַעְתָּ שָׁמַעְתְּ ʃamˈaʔta ʃamˈaʔt
שַׂמְתָּ שַׂמְתְּ sˈamta sˈamt
יָדַעְתָּ יָדַעְתְּ jadˈata jadˈat
קִיבַּלְתָּ קִיבַּלְתְּ kibˈalta kibˈalt
הֵבַנְתָּ הֵבַנְתְּ hevˈanta hevˈant
רָצִיתָ רָצִיתְ ʁatsˈita ʁatsˈit
רָאִיתָ רָאִיתְ ʁaʔˈita ʁaʔˈit
בָּאתָ בָּאתְּ bˈata bˈat
הִגַּעְתָּ הִגַּעְתְּ hiɡˈata hiɡˈat
כָּתַבְתָּ כָּתַבְתְּ katˈavta katˈavt
הָלַכְתָּ הָלַכְתְּ halˈaχta halˈaχt
הָיִיתָ הָיִיתְ hajˈita hajˈit
לָקַחְתָּ לָקַחְתְּ lakˈaχta lakˈaχt
עָשִׂיתָ עָשִׂיתְ ʔasˈita ʔasˈit
נָסַעְתָּ נָסַעְתְּ nasˈata nasˈat
חָשַׁבְתָּ חָשַׁבְתְּ χaʃˈavta χaʃˈavt
מָצָאתָ מָצָאתְ matsˈata matsˈat
קָרָאתָ קָרָאתְ kaʁˈata kaʁˈat
לָמַדְתָּ לָמַדְתְּ lamˈadta lamˈadt
עָבַדְתָּ עָבַדְתְּ ʔavˈadta ʔavˈadt
יָשַׁנְתָּ יָשַׁנְתְּ jaʃˈanta jaʃˈant
זָכַרְתָּ זָכַרְתְּ zaχˈaʁta zaχˈaʁt
אָכַלְתָּ אָכַלְתְּ ʔaχˈalta ʔaχˈalt
שָׁתִיתָ שָׁתִיתְ ʃatˈita ʃatˈit
פָּתַחְתָּ פָּתַחְתְּ patˈaχta patˈaχt
סָגַרְתָּ סָגַרְתְּ saɡˈaʁta saɡˈaʁt
חָזַרְתָּ חָזַרְתְּ χazˈaʁta χazˈaʁt
סיימְתָּ סיימְתְּ sijˈamta sijˈamt
הִצְלַחְתָּ הִצְלַחְתְּ hitslˈaχta hitslˈaχt
בָּדַקְתָּ בָּדַקְתְּ badˈakta badˈakt
שָׁלַחְתָּ שָׁלַחְתְּ ʃalˈaχta ʃalˈaχt
הִזְמַנְתָּ הִזְמַנְתְּ hizmˈanta hizmˈant
שָׁאַלְתָּ שָׁאַלְתְּ ʃaʔˈalta ʃaʔˈalt
דִּיבַּרְתָּ דִּיבַּרְתְּ dibˈaʁta dibˈaʁt
שִׁילַּמְתָּ שִׁילַּמְתְּ ʃilˈamta ʃilˈamt
""")
PRESENT=forms("""
רוֹצֶה רוֹצָה ʁotsˈe ʁotsˈa
עוֹשֶׂה עוֹשָׂה ʔosˈe ʔosˈa
שׁוֹתֶה שׁוֹתָה ʃotˈe ʃotˈa
קוֹנֶה קוֹנָה konˈe konˈa
רוֹאֶה רוֹאָה ʁoʔˈe ʁoʔˈa
עוֹנֶה עוֹנָה ʔonˈe ʔonˈa
בּוֹנֶה בּוֹנָה bonˈe bonˈa
עוֹלֶה עוֹלָה ʔolˈe ʔolˈa
מְנַסֶּה מְנַסָּה menasˈe menasˈa
מְחַכֶּה מְחַכָּה meχakˈe meχakˈa
מְקַוֶּה מְקַוָּה mekavˈe mekavˈa
""")
ADVERBS='כבר שוב עדיין תמיד עכשיו לא באמת גם דווקא אולי בכלל כרגע עוד'.split()
M_CUES='אתה תגיד בוא תשמע תקשיב תזכור תשב תראה תבטיח תחזור תספר תסביר תחכה תבחר תשלח תבדוק תפתח תסגור תרגיש שים קח'.split()
F_CUES='תגידי בואי תשמעי תקשיבי תזכרי תשבי תראי תבטיחי תחזרי תספרי תסבירי תחכי תבחרי תשלחי תבדקי תפתחי תסגרי תרגישי שימי קחי'.split()
F_WORDS='יודעת עייפה זוכרת יכולה אוהבת צריכה מוכנה מבינה בטוחה מגיעה חושבת מכירה מתכוונת מחפשת שומעת מרגישה מציעה מעדיפה שמחה מתכננת לומדת נמצאת חוזרת עסוקה מוזמנת חייבת מתקשרת יוצאת קוראת מתלבטת'.split()+list(PRESENT)
