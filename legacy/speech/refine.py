"""Small, reviewable Hebrew fixes. Keep code spelling distinct from phonetic overrides."""
import re
def patch(t):
    t=re.sub(r'(?<![א-ת])([ובלמהכ]{0,2})ת[״"]א(?![א-ת])',r'\1תל אביב',t)
    # Grammatical gender is lexical. Some masculine nouns end in -ot.
    t=re.sub(r'(?<![\d.])2 (?=(?:מפתחות|חלונות|שולחנות|כיסאות|ארונות|מקומות|רחובות|לילות)(?![א-ת]))','שני ',t)
    return t
def correct(t,ipa):
    # Narrowly restrict the intervention to maritime uses, never kitchen salt.
    for sentence in re.split(r'[.?!;\n]',t):
        if (re.match('^המלח (?:עלה|ירד|טיפס|עמד|עבד|נופף|הפליג|הצדיע|קשר|משך|יצא) ',sentence.strip())
            and re.search('סיפון|תורן|מפרש|סירה|ספינה|עוגן|נמל|הפלגה|רציף',sentence)
            and t.count('המלח')==1):
            return ipa.replace('hamˈelaχ','hamalˈaχ',1)
    return ipa
