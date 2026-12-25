// On-device dialogue tools. No web calls, persistent profile or hand-written test replies.
// Israeli Hebrew names and common alternate spellings, country code, capital, currency.
// Regional aliases are only accepted in the relevant question scope.
;(()=>{
'use strict'
const atlas=`JP|יפן,ג׳פן,ג׳פאן,JPan,ניפון|טוקיו,טוקיו יפן|JPY
CN|סין|בייג׳ינג,פקינג|CNY
KR|קוריאה הדרומית,דרום קוריאה,דרום קוראה,דרום קורעה|סיאול|KRW
KP|קוריאה הצפונית,צפון קוריאה|פיונגיאנג|KPW
TW|טייוואן,טאיוואן|טאיפיי|TWD
IN|הודו|ניו דלהי|INR
NP|נפאל|קטמנדו|NPR
BD|בנגלדש|דאקה|BDT
PK|פקיסטן,פקיסטאן|איסלמבאד|PKR
AF|אפגניסטן|קאבול|AFN
MN|מונגוליה|אולן בטור|MNT
SG|סינגפור|סינגפור|SGD
VN|וייטנאם,ויאטנם,ויטנאם,וייטנם,ויאטנאם|האנוי|VND
TH|תאילנד,תאילאנד|בנגקוק|THB
LA|לאוס|ויינטיאן|LAK
KH|קמבודיה|פנום פן|KHR
PH|הפיליפינים,פיליפינים|מנילה|PHP
MY|מלזיה|קואלה לומפור|MYR
AU|אוסטרליה|קנברה|AUD
NZ|ניו זילנד|ולינגטון,וולינגטון|NZD
FJ|פיג׳י|סובה|FJD
US|ארצות הברית,ארהב,ארצות הברית של אמריקה,USA,US,United States of America|וושינגטון די סי,וושינגטון,ושינגטון|USD
CA|קנדה|אוטווה,אוטבה,אוטאוה|CAD
MX|מקסיקו,מכסיקו|מקסיקו סיטי|MXN
BR|ברזיל|ברזיליה|BRL
AR|ארגנטינה|בואנוס איירס,בואנוס אירס|ARS
CO|קולומביה|בוגוטה|COP
CL|צ׳ילה,צ׳ילי|סנטיאגו|CLP
PE|פרו|לימה|PEN
UY|אורוגוואי|מונטווידאו|UYU
VE|ונצואלה|קראקס|VES
EC|אקוודור|קיטו|USD
PY|פרגוואי|אסונסיון|PYG
CR|קוסטה ריקה|סן חוסה|CRC
PA|פנמה|פנמה סיטי|PAB
CU|קובה|הוואנה|CUP
JM|ג׳מייקה|קינגסטון|JMD
DO|הרפובליקה הדומיניקנית|סנטו דומינגו|DOP
GT|גואטמלה|גואטמלה סיטי|GTQ
GB|בריטניה,הממלכה המאוחדת,בריטניה הגדולה,אנגליה,UK,England,Britain|לונדון|GBP
IE|אירלנד|דבלין|EUR
FR|צרפת,פראנס|פריז,פאריס,פריס|EUR
DE|גרמניה|ברלין|EUR
ES|ספרד|מדריד|EUR
IT|איטליה|רומא,רומה|EUR
PT|פורטוגל|ליסבון|EUR
NL|הולנד,ארצות השפלה,נידרלנד,Holland|אמסטרדם|EUR
BE|בלגיה|בריסל|EUR
LU|לוקסמבורג|לוקסמבורג|EUR
AT|אוסטריה|וינה,ווינה|EUR
CH|שווייץ,שוויץ|ברן|CHF
DK|דנמרק|קופנהגן|DKK
FI|פינלנד|הלסינקי|EUR
SE|שוודיה,שבדיה|סטוקהולם,שטוקהולם|SEK
NO|נורווגיה,נורבגיה|אוסלו|NOK
IS|איסלנד|רייקיאוויק|ISK
GR|יוון,יון|אתונה|EUR
CY|קפריסין|ניקוסיה|EUR
MT|מלטה|ולטה|EUR
PL|פולין|ורשה,וורשה|PLN
CZ|צ׳כיה,הרפובליקה הצ׳כית,Czech Republic|פראג|CZK
SK|סלובקיה|ברטיסלבה|EUR
HU|הונגריה|בודפשט|HUF
RO|רומניה|בוקרשט|RON
BG|בולגריה|סופיה|EUR
HR|קרואטיה|זאגרב|EUR
SI|סלובניה|ליובליאנה|EUR
RS|סרביה|בלגרד|RSD
ME|מונטנגרו|פודגוריצה|EUR
BA|בוסניה והרצגובינה|סרייבו|BAM
AL|אלבניה|טירנה|ALL
MK|מקדוניה הצפונית,צפון מקדוניה|סקופיה|MKD
UA|אוקראינה|קייב,קיוב|UAH
BY|בלארוס,ביילורוסיה|מינסק|BYN
RU|רוסיה|מוסקבה|RUB
MD|מולדובה|קישינב|MDL
EE|אסטוניה|טאלין|EUR
LV|לטביה|ריגה|EUR
LT|ליטא|וילנה,וילניוס|EUR
TR|טורקיה,תורכיה,Turkey|אנקרה|TRY
GE|גאורגיה,גרוזיה,גיאורגיה|טביליסי|GEL
AM|ארמניה|ירוואן|AMD
AZ|אזרבייג׳ן|באקו|AZN
UZ|אוזבקיסטן|טשקנט|UZS
KZ|קזחסטן,קזחסטאן|אסטנה|KZT
IL|ישראל,מדינת ישראל|ירושלים|ILS
EG|מצרים|קהיר|EGP
JO|ירדן|עמאן,רבת עמון|JOD
LB|לבנון|ביירות|LBP
SY|סוריה|דמשק|SYP
IQ|עיראק,עירק|בגדד|IQD
IR|איראן,אירן|טהראן|IRR
SA|ערב הסעודית,סעודיה|ריאד|SAR
AE|איחוד האמירויות,איחוד האמירויות הערביות,האמירויות,UAE|אבו דאבי|AED
BH|בחריין,בחרין|מנאמה|BHD
QA|קטר,קטאר|דוחה|QAR
KW|כווית,כוויית|כווית סיטי|KWD
OM|עומאן|מוסקט|OMR
MA|מרוקו|רבאט|MAD
TN|תוניסיה,טוניסיה|תוניס|TND
DZ|אלג׳יריה|אלג׳יר|DZD
LY|לוב|טריפולי|LYD
ET|אתיופיה|אדיס אבבה|ETB
KE|קניה,קנייה|ניירובי|KES
UG|אוגנדה|קמפלה|UGX
NG|ניגריה|אבוג׳ה|NGN
GH|גאנה|אקרה|GHS
TZ|טנזניה|דודומה|TZS
SN|סנגל|דקר|XOF
RW|רואנדה|קיגאלי|RWF
AO|אנגולה|לואנדה|AOA
MG|מדגסקר|אנטננריבו|MGA
ZW|זימבבואה|הרארה|
ZM|זמביה|לוסקה|ZMW
NA|נמיביה|וינדהוק|NAD`
const clean=s=>String(s??'').toLowerCase().normalize('NFKD').replace(/['"’״׳\u0591-\u05c7]/gu,'').replace(/[^\p{L}\p{N}+\-*/%=.]+/gu,' ').replace(/\.(?!\d)/gu,' ').trim().replace(/\s+/gu,' ')
const display=(lang,type)=>{try{return new Intl.DisplayNames([lang],{type})}catch{return {of:()=>''}}}
const en=display('en','region'),he=display('he','currency')
const alias=new Map(),cities=new Map()
const places=atlas.split('\n').map(row=>{
 const [id,labels,names,currency]=row.split('|'),country=labels.split(',')[0],capital=names.split(',')[0]
 const place={id,country,capital,currency,amount:currency?he.of(currency):null}
 for(const label of [...labels.split(','),en.of(id)])if(label)alias.set(clean(label),place)
 for(const label of names.split(','))cities.set(clean(label),place)
 return place
})
function mentions(s,map,glue=false){
 const a=s.split(' '),found=[]
 for(let i=0;i<a.length;i++){
  for(let n=Math.min(5,a.length-i);n;n--){
   const p=a.slice(i,i+n).join(' ')
   const q=map.get(p)||map.get(p.replace(/^(ושל|של|ול|וב|מ|ל|ב|ו)(?=[א-ת]{2})/u,''))||glue&&map.get(p.replace(/^וש(?=[א-ת]{3})/u,''))
   if(q){found.push({place:q,position:i});i+=n-1;break}
  }
 }
 return found
}


const ones='אפס אחת שתיים שלוש ארבע חמש שש שבע שמונה תשע עשר'.split(' ')
const teens=['עשר','אחת עשרה','שתים עשרה','שלוש עשרה','ארבע עשרה','חמש עשרה','שש עשרה','שבע עשרה','שמונה עשרה','תשע עשרה']
const tens='אפס עשר עשרים שלושים ארבעים חמישים שישים שבעים שמונים תשעים'.split(' ')
const masc='אפס אחד שני שלושה ארבעה חמישה שישה שבעה שמונה תשעה עשרה'.split(' ')
function spoken(n){
 if(!Number.isFinite(n)||Math.abs(n)>99999)return String(n)
 if(n<0)return 'מינוס '+spoken(-n)
 if(!Number.isInteger(n)){
   const [hi,lo]=String(+n.toFixed(5)).split('.')
   return spoken(+hi)+(lo?' נקודה '+Array.from(lo,x=>ones[x]).join(' '):'')
 }
 if(n<=10)return ones[n]
 if(n<20)return teens[n-10]
 if(n<100)return tens[Math.floor(n/10)]+(n%10?' ו'+ones[n%10]:'')
 if(n<1000)return (n<200?'מאה':n<300?'מאתיים':ones[Math.floor(n/100)]+' מאות')+(n%100?(n%100<20||n%10===0?' ו':' ')+spoken(n%100):'')
 const hi=Math.floor(n/1000)
 return (hi===1?'אלף':hi===2?'אלפיים':hi<10?masc[hi]+' אלפים':spoken(hi)+' אלף')+(n%1000?(n%1000<20?' ו':' ')+spoken(n%1000):'')
}
const nums=new Map()
for(const [i,n] of [...ones].entries()){nums.set(n,i);nums.set(masc[i],i)}
for(let i=2;i<=9;i++)nums.set(tens[i],10*i)
for(const [w,n] of Object.entries({'שתי':2,'שתים':2,'שנים':2,'שניים':2,'שני':2,'שתיים':2,'שלשים':30,'ששים':60,'מאה':100,'מאתיים':200,'אלף':1000,'אלפיים':2000,'חצי':.5,'רבע':.25}))nums.set(w,n)
const num=s=>{
 if(!s)return null
 if(/^-?\d{1,6}(?:\.\d{1,5})?$/.test(s))return Number(s)
 if(nums.has(s))return nums.get(s)
 const w=s.split(' ')
 if(w.length>1){
   const first=nums.get(w[0]),last=num(w.slice(1).join(' ').replace(/^ו/u,''))
   if(first>=1&&first<10&&(last===10||w.length===2&&w[1]==='עשרה'))return first+10
   if(first>=20&&last!=null&&last>0&&last<(first>=100?100:10))return first+last
   if(first>=3&&first<=9&&w[1]==='מאות'&&w.length===2)return first*100
 }
 return null
}
const calcOps={'+':(a,b)=>a+b,'-':(a,b)=>a-b,'*':(a,b)=>a*b,'/':(a,b)=>b?a/b:null,'%':(a,b)=>a*b/100}
function arithmetic(s,previous){
 const follow=s.match(/^(?:אם |ואם |עכשיו )?(מוסיפים|מחסרים|מורידים|מכפילים|מחלקים) (?:את |מ|ל)?(?:זה|זה ב|ה?תוצאה|התוצאה ב) ב?([א-ת\d ]{1,24})(?: כמה זה יוצא| מה מקבלים| כמה נקבל| מה תהיה התוצאה)?$/u)
 if(follow&&previous!=null){
   const op={מוסיפים:'ועוד',מחסרים:'פחות',מורידים:'פחות',מכפילים:'כפול',מחלקים:'חלקי'}[follow[1]]
   const n=num(follow[2].replace(/ (?:כמה|מה) .*$/u,''))
   if(n!=null)return arithmetic(previous+' '+op+' '+n,null)
 }
 const expr=s.replace(/^(?:מה (?:זה|התוצאה של|שווה)|כמה זה|כמה הם|חשב לי) /u,'').replace(/^(חצי|רבע) מ(?:תוך |-| )?/u,'$1 * ').replace(/אחוז(?:ים)? מתוך /gu,'אחוז מ').replace(/^.*?(?:כמה (?:זה |הם |יוצא |שווה |שווים |יעלה )?|תחשב(?:י)? (?:לי )?|what is |calculate )/u,'').replace(/ (?:בבקשה|מהר|שווה|תודה)$/u,'')
 .replace(/(?:כפול|כפו |פעמים|times|multiplied by)/gu,' * ').replace(/(?:לחלק ל|חלקי|מחולק ב|לחלק ב|divided by)/gu,' / ')
 .replace(/(?:ועוד|עוד|פלוס|plus)/gu,' + ').replace(/(?:פחות|מינוס|minus)/gu,' - ').replace(/(?:אחוזים? מ|אחוז מ|% מ|percent of)/gu,' % ').replace(/\s+/g,' ').trim()
 if(expr.length>95)return null
 const parts=expr.split(/\s*([+\-*/%])\s*/u)
 if(parts.length<3||parts.length>11)return null
 const tokens=parts.map((x,i)=>i%2?x:num(x))
 if(tokens[0]==null&&['','ועל זה','זה','לתוצאה'].includes(parts[0])&&previous!=null)tokens[0]=previous
 if(tokens.some(x=>x==null))return null
 for(const ops of ['*/%','+-']){
   for(let i=1;i<tokens.length;){
     if(!ops.includes(tokens[i])){i+=2;continue}
     const r=calcOps[tokens[i]](tokens[i-1],tokens[i+1])
     if(r==null)return {kind:'math',text:'אי אפשר לחלק באפס.'}
     tokens.splice(i-1,3,r)
   }
 }
 const n=tokens[0]
 if(!Number.isFinite(n)||Math.abs(n)>99999)return null
 const answer=+n.toFixed(5)
 return {text:(Math.abs(n-answer)>1e-9?'בערך ':'')+spoken(answer)+'.',value:answer,kind:'math'}
}
const unitSets=[
 [[1,'שנייה','שניה','שניות'],[60,'דקה','דקות'],[3600,'שעה','שעות'],[86400,'יום','ימים','יממה','יממות'],[604800,'שבוע','שבועות']],
 [[1,'חודש','חודשים'],[12,'שנה','שנים'],[120,'עשור','עשורים']],
 [[1,'מילימטר','מילימטרים','ממ'],[10,'סנטימטר','סנטימטרים','סמ'],[1000,'מטר','מטרים'],[1000000,'קילומטר','קילומטרים','קמ'],[1609344,'מייל','מיילים']],
 [[1,'גרם','גרמים'],[1000,'קילוגרם','קילוגרמים','קילו','קג'],[1e6,'טונה','טונות']],
 [[1,'מיליליטר','מיליליטרים','מל'],[1000,'ליטר','ליטרים']]
]
function convert(s){
 const swap=s.match(/^(?:בבקשה )?(?:המר|המירי|תמירי?|תעבירי?) (?:לי )?(.+) ל([^ ]+)$/u)
 const a=swap?['',swap[2],swap[1]]:s.match(/(?:^| )כמה (\S+) (?:זה |הם |(?:יש |נכנסים |הם )?ב)(.+)$/u)
 if(!a)return null
 for(const units of unitSets){
  const to=units.find(g=>g.includes(a[1]))
  if(!to)continue
  const dual={שעתיים:'שעות',יומיים:'ימים',שבועיים:'שבועות',שנתיים:'שנים',חודשיים:'חודשים'}
  const extras={'וחצי':.5,'ורבע':.25,'ושלושת רבעי':.75}
  let phrase=a[2].trim(),extra=0
  for(const [term,value] of Object.entries(extras))if(phrase.endsWith(' '+term)){phrase=phrase.slice(0,-term.length).trim();extra=value;break}
  if(dual[phrase])phrase='2 '+dual[phrase]
  const src=phrase.replace(/ (?:אחד|אחת|בבקשה)$/u,'').split(' '),from=units.find(g=>g.includes(src.at(-1)))
  if(!from)continue
  const count=src.length===1?1:num(src.slice(0,-1).join(' '))
  if(count==null||count<0||(count+extra)*from[0]/to[0]>99999)continue
  const n=(count+extra)*from[0]/to[0]
  const name=to[1],male=/^(יום|שבוע|חודש|עשור|מילימטר|סנטימטר|מטר|קילומטר|מייל|גרם|קילוגרם|ליטר|מיליליטר)$/u.test(name)
  const amount=n===2?'שני':masc[n]
  const words=male&&n===2?'שניים':male&&amount?amount:Number.isInteger(n/1000)&&n>=3000&&n<=9000?'שלושת ארבעת חמשת ששת שבעת שמונת תשעת'.split(' ')[n/1000-3]+' אלפים':spoken(n)
  return {kind:'units',text:words+'.',value:n}
 }
 return null
}
const languages={FR:'צרפתית',DE:'גרמנית',AT:'גרמנית',IT:'איטלקית',ES:'ספרדית',AR:'ספרדית',CO:'ספרדית',MX:'ספרדית',PE:'ספרדית',CL:'ספרדית',BR:'פורטוגזית',PT:'פורטוגזית',JP:'יפנית',CN:'מנדרינית',KR:'קוריאנית',US:'אנגלית',AU:'אנגלית',GB:'אנגלית',PL:'פולנית',TR:'טורקית',NL:'הולנדית',GR:'יוונית',RU:'רוסית',SE:'שוודית',DK:'דנית',EG:'ערבית',IL:'עברית',TH:'תאית',VN:'וייטנאמית'}
const capRE=/(?:^| )(?:[והשלב]*ביר(?:[הת]|ות)|[והש]*קפיטל|capital|[וה]*בילה של)(?: |$)/u
function geo(s,last){
 s=s.replace(/^(?:(?:תעני|תענה|תגיד|תגידי) (?:לי )?(?:בקצרה |בבקשה )?|אם כבר |אז |עכשיו )+/u,'')
 // Require the noun 'city' and a country in the same geographic frame.
 // Bare בהירה (bright) and בינה (intelligence) are not synonyms of בירה.
 const spokenCity=/(?:^| )(?:עיר|ערי) ה?(?:בהירה|ביבה|בירה|בירת|בהירות) (?:של |שלה(?: |$))/u.test(s)
 const cap=capRE.test(s)||spokenCity,money=/(?:^| )ו?ה?מטבע(?: |$)|currency/u.test(s),lang=/(?:שפה |שפות |מדברים ב|language)/u.test(s)
 const follow=!!last&&s.length<53&&/^(?:בשל |ו?של|וש|ו?מה (?:עם|לגבי)|ו?ב|ו?לגבי|ו?עכשיו|סליחה|לא |רגע|התכוונתי|ו?גם |and |what about |ו[א-ת])/u.test(s)
 const city=mentions(s,cities)
 const where=/(?:מדינה|ארץ|איפה נמצאת|איפה נמצא|איפה זה|בירתה של מי|של איזו|של איזה|which country)/u.test(s)
 const refs=mentions(s,alias,follow)
 const correcting=/(?:התכוונתי ל|סליחה|בעצם|כלומר|תיקון|instead)/u.test(s)
 const target=correcting?refs.slice(-1):refs
 const distinct=[...new Set(target.map(x=>x.place))]
 if(/(?:מתוך|בהשוואה|מזג |מה המרחק|של מי|כמה עולה|איך להגיע|כדאי |תכתוב|כתוב |סיפור|משפט |תרג[מו]|למה |מדוע |היסטור|לשעבר|עתיקה|עתיקת|הייתה|היתה|הישן|לפני |מתי |מי הקים|החליפה|כתב |כתבתי |מי כתב|ספר על|מה הספר|מי בנה|תספר|ספר לי|לטייל|המלצ|כדורגל|לשתות|אלכוהול|טעימה|מבשל|שתיתי|מכבי|בבקבוק|בירה קרה|פופולרי|טעים|מותג|הכי טובה|נמכרת|משקה|פאב|סוג של בירה|why |former |when |tell me|capitalism|population)/u.test(s))return null
 if(city.length===1&&where&&(!distinct.length||city[0].place===distinct[0])){
   const p=city[0].place
   return {text:p.id==='GB'?'לונדון נמצאת באנגליה, בבריטניה.':p.capital+' נמצאת ב'+p.country+'.',kind:'location',place:p}
 }
 if((cap&&lang)||(cap&&money)||lang&&money)return null
 const kind=money?'currency':lang?'language':cap?'capital':follow?last.kind:null
 if(!['currency','language','capital'].includes(kind))return null
 if(!cap&&!lang&&!money&&!correcting&&s.split(' ').length>6)return null
 if(!distinct.length&&last&&/(?:שלה|שלהם|שם|הזאת|הבירה שלה|מה הבירה$|ומה המטבע$|its capital|their capital)/u.test(s))distinct.push(last.place)
 if(!distinct.length||distinct.length>3)return null
 const values=distinct.map(p=>kind==='capital'?p.capital:kind==='language'?languages[p.id]:p.amount)
 if(values.some(v=>!v))return null
 const p=distinct.at(-1)
 const text=distinct.length>1?distinct.map((x,i)=>x.country+' — '+values[i]).join('. ')+'.':
  kind==='language'?'השפה הנפוצה ב'+p.country+' היא '+values[0]+'.':
  kind==='currency'?'המטבע של '+p.country+' הוא '+values[0]+'.':
  /(?:האם|נכון|היא |אמרו לי| או )/u.test(s)?'בירת '+p.country+' היא '+p.capital+'.':p.capital+'.'
 return {kind,text,place:p}
}


// Resolve a connected set of comparative statements by reachability.
// Refuse cycles, gaps, mixed dimensions, ties, conditionals and negation.
const orders=[
 ['age','מבוגר','מבוגרת','צעיר','צעירה'],
 ['height','גבוה','גבוהה','נמוך','נמוכה'],
 ['speed','מהיר','מהירה','איטי','איטית'],
 ['weight','כבד','כבדה','קל','קלה'],
 ['length','ארוך','ארוכה','קצר','קצרה'],
 ['size','גדול','גדולה','קטן','קטנה'],
 ['cost','יקר','יקרה','זול','זולה']
]
function ranking(s){
 const i=s.lastIndexOf('מי ')
 if(i<8||/(?:^| )(?:לא|אולי|או|אם כי|פחות|אינו|אינה|לפעמים|רק|אף|היה|הייתה|יהיה|האם) /.test(s))return
 const q=s.slice(i).match(/^מי (?:מהם |מהן |מביניהם |מביניהן |מכולם |מכולן )?(?:הכי |ה|יותר )?([א-ת]+)(?: מכולם| מכולן| ביותר| יותר)?$/u)
 const group=q&&orders.find(a=>a.includes(q[1]))
 if(!group)return
 const greater=w=>group.indexOf(w)<=2
 const raw=s.slice(0,i).replace(/(?: אז| ו| אז ו| תגיד לי| תגידי לי)?\s*$/u,'').replace(/^(?:אם |נניח ש|נניח )/u,'')
 const pieces=raw.split(' '),edges=new Map()
 while(pieces.length){
   const name=pieces.shift()
   if(!/^[א-ת]{2,12}$/u.test(name))return
   const a=edges.size&&name.startsWith('ו')?name.slice(1):name
   if(['הוא','היא'].includes(pieces[0]))pieces.shift()
   if(pieces[0]==='יותר')pieces.shift()
   const word=pieces.shift()
   if(!group.includes(word))return
   if(pieces[0]==='יותר')pieces.shift()
   let other=pieces.shift()||''
   if(other==='מ'||other==='מאשר')other='מ'+(pieces.shift()||'')
   if(!/^מ[א-ת]{2,12}$/u.test(other))return
   const b=other.slice(1)
   if(['מנו','מנה','כולם','כולן','זה','זאת','מני','איתנו'].includes(b))return
   for(const x of [a,b])if(!edges.has(x))edges.set(x,new Set())
   const [x,y]=greater(word)===greater(q[1])?[a,b]:[b,a]
   edges.get(x).add(y)
 }
 for(const [_,targets] of edges)for(const y of targets)for(const z of edges.get(y))targets.add(z)
 const reaches=(x,seen=new Set())=>{if(!seen.has(x)){seen.add(x);for(const y of edges.get(x))reaches(y,seen)}return seen}
 const all=[...edges.keys()]
 if(!all.length)return
 if(all.some(x=>[...edges.get(x)].some(y=>reaches(y).has(x))))return {text:'יש כאן סתירה בין ההשוואות.',kind:'logic'}
 const top=all.filter(x=>reaches(x).size===all.length)
 return {kind:'logic',text:top.length===1?top[0]+'.':'אין מספיק מידע כדי להכריע.'}
}
// Do not silently replace a noisy transcription with a plausible different question.
// Ask for a confirmation only when both the question frame and place are unambiguous.
function clarify(s){
 if(capRE.test(s))return
 if(/(?:לפני|עלות|ריבית|ביטוי|ביטוח|ביולוגיה|מלאכותית|מזג|שפה|מטבע|רבייה|פריחה|טעם|אוכל|חשב|מה היה|מדוע|למה|מחיר|תקציב)/u.test(s))return
 const found=mentions(s,alias)
 if(found.length===1){
   const f=found[0].place
   const frame=/(?:^| )מה[יו]? (?:(?:היו|העיר|עיר|יהיו|היא) )?(?:[הל]?בי[ונברל][אהות]?|[ה]?ב[יו]רא?ת|[הרל]?ביו?ו[הא]|[ה]?בהירה|[הר]בה|הביב[הת]) (?:של |ב)?[א-ת ]{2,21}$/u
   if(frame.test(s)||/(?:^| )עיר ה?בי(?:ב|נ|ל)(?:ה|ת)(?: |$)/u.test(s))
     return {kind:'clarify',confirm:f,text:'התכוונת לעיר הבירה של '+f.country+'?'}
 }
 if(!/^(?:אז |תגיד[י]? )?מה[יו]? (?:עיר |העיר |יהיו )?[הלר]?ב?[יו]?[בירלו][א-ת]{0,4} של [א-ת ]{2,20}$/u.test(s))return
 const split=s.split(' של ')
 if(split.length!==2||!/[ב]י[ורל]/.test(split[0])&&!/רבי[וו]/u.test(split[0]))return
 if(/ביום|ביוב|ביולוג|ריבית|ביטוח|ביקור|הבילוי|רביב|האוויר|ביטוי/.test(s))return
 const p=alias.get(split[1])
 if(!p)return
 return {kind:'clarify',confirm:p,text:'השאלה היא מה עיר הבירה של '+p.country+'?'}
}

const family={
 'הכלב שלי נקרא':'dog','הכלבה שלי נקראת':'dog','השם של הכלב שלי':'dog','החתול שלי נקרא':'cat','החתולה שלי נקראת':'cat','השם של החתול שלי':'cat',
 'שמי':'name','השם שלי':'name','קוראים לי':'name','תקרא לי':'name','תקראי לי':'name','אני גר ב':'home','אני גרה ב':'home','העיר שלי':'home',
 'הצבע האהוב עלי':'color','הצבע האהוב עליי':'color','הצבע שאני הכי אוהב':'color','הצבע שאני הכי אוהבת':'color',
 'המילה שלי':'word','המילה הסודית':'word','מילת הקוד':'word','מילת הקוד שלי':'word','מילת הקסם':'word',
 'לכלב שלי קוראים':'dog','לכלבה שלי קוראים':'dog','לחתול שלי קוראים':'cat','לחתולה שלי קוראים':'cat'
}
function remember(s,slots){
 s=s.replace(/^(?:אז |ורגע |אגב |רק )+/u,'').replace(/^ו(?=תזכיר|תזכר|אתה זוכר|את זוכרת)/u,'')
 .replace(/^נעים מאוד אני (?=[א-ת]{2,9}$)/u,'קוראים לי ').replace('שם הפרטי שלי','שם שלי')
 if(/^(?:איזו|איזה|באיזו) עיר (?:הזכרתי|אמרתי|ציינתי)(?: עכשיו| קודם| מקודם| קודם לכן)?$/u.test(s)&&slots.home)return {kind:'recall',text:slots.home+'.'}
 const intro=s.match(/^(.+?) ו(אני גרה? ב.+|קוראים לי .+|השם שלי .+|ל(?:כלב|חתול) שלי קוראים .+)$/u)
 if(intro){
   const draft=Object.assign(Object.create(null),slots)
   const a=remember(intro[1],draft),b=remember(intro[2],draft)
   if(b?.kind==='memory'&&(!a||a.kind==='memory')){
     Object.assign(slots,draft)
     return a?.kind==='memory'&&a.text.startsWith('נעים')?a:b
   }
 }
 if(/^(?:תשכח|שכח|תמחק|מחק)(?:י)? (?:את )?(?:הכל|הכול|מה שאמרתי|כל מה שאמרתי|מה שסיפרתי|הפרטים שלי)$/u.test(s)){
   for(const k of Object.keys(slots))delete slots[k]
   return {kind:'forget',text:'מחקתי את הפרטים מזיכרון השיחה.'}
 }
 const home=s.match(/^(?:(?:לא|רגע|בעצם|תיקון|עכשיו|אז|אתמול|כבר) )*(?:עברתי (?:לגור )?[בל]|אני (?:כעת |עכשיו )?גרה? (?:היום |עכשיו )?ב)([א-ת ]{2,22})$/u)
 if(home&&!/ (?:כי|עם|אבל|ויש|כבר|במשך) /u.test(home[1])){
    slots.home=home[1];return {kind:'memory',text:'אזכור את זה בשיחה שלנו.'}
 }
 const color=s.match(/(?:^| )אני (?:מעדיפה?|הכי אוהב(?:ת)?) (?:את )?(?:ה?צבע )?ה?(כחול|אדום|ירוק|צהוב|סגול|כתום|תכלת|ורוד|לבן|חום|שחור|אפור|טורקיז)$/u)
 if(color){slots.color=color[1];return {kind:'memory',text:'אזכור את זה בשיחה שלנו.'}}
 const question=/^(?:ו?מה|ו?מי|ו?איך|ו?איפה|ו?איזה|ו?באיז[וה]|זוכר|זוכרת|אתה זוכר|את זוכרת|תגיד לי מה|תזכיר|תזכירי|האם)/u.test(s)
 if(question){
   const key=/(?:לכלב|לכלבה|הכלב|הכלבה)/u.test(s)?'dog':/(?:לחתול|לחתולה|החתול|החתולה)/u.test(s)?'cat':
    /(?:קוראים לי|השם שלי|מה שמי|מה השם שאמרתי)/u.test(s)?'name':/(?:איפה אני גר|באיז[וה] עיר אני גר|העיר שלי|איפה אני גרה היום)/u.test(s)?'home':
    /(?:הצבע שלי|צבע.*(?:אהוב|אוהב|מעדיפ|העדפתי))/u.test(s)?'color':/(?:מיל[הת] |מילת |המילה|הקוד שלי|מלת הקוד)/u.test(s)?'word':null
   if(key&&slots[key])return {kind:'recall',text:slots[key]+'.'}
   if(key==='name'&&/^(?:איך קוראים לי|מה שמי|מה השם שלי)$/u.test(s))return {kind:'recall',text:'עדיין לא שמעתי את השם שלך.'}
   return null
 }
 const a=s.replace(/^(?:(?:אהלן|שלום|היי|סליחה|בעצם|רגע|תיקון|לא|טעות|מהיום|תזכרי?|תזכור|זכור|בבקשה|רק) )+/u,'').replace(/^ש(?=קוראים לי|הצבע|השם|מילת)/u,'')
 for(const label of Object.keys(family).sort((x,y)=>y.length-x.length)){
   const key=family[label]
   if(!a.startsWith(label+(key==='home'&&label.endsWith(' ב')?'':' ')))continue
   const val=a.slice(label.length).trim().replace(/^(?:הוא|היא|זה|זו|יהיה|תהיה|זהו) /u,'').replace(/ (?:מעכשיו|תזכור את זה|תזכרי את זה|בבקשה)$/u,'')
   if(!val||val.length>30||val.split(' ').length>3||/^(?:איך|מה|כי |לא |איפה|מי |למה|על |את )|(?: ואני| אבל| כמה )/u.test(val))continue
   slots[key]=val
   return {kind:'memory',text:key==='name'?'נעים מאוד, '+val+'.':'אזכור את זה בשיחה שלנו.'}
 }
 return null
}
const weekdays='ראשון שני שלישי רביעי חמישי שישי שבת'.split(' ')
function relativeDay(s,slots){
 if(!/(?:מתי יהיה מחר|איזה יום|איזהו יום|איזה היום|באיזה יום|מה היום|היום יום|היום שבת|מה יהיה מחר|מה היה אתמול|מה יום)/u.test(s))return null
 if(/תאריך|בחודש|בשנה|לועזי|עברי|הולדת/u.test(s))return null
 const phrase=s.match(/(?:היום|נניח שהיום|היום הוא) (?:יום )?(ראשון|שני|שלישי|רביעי|חמישי|שישי|שבת)/u)
 if(phrase)slots.day=weekdays.indexOf(phrase[1])
 const distance=s.match(/(בעוד|לפני|עוד) ([א-ת\d ]{1,20}) ימים/u)
 let offset=0
 if(distance){
   const n=num(distance[2])
   if(!Number.isInteger(n))return null
   offset=n*(distance[1]==='לפני'?-1:1)
 }else if(s.includes('מחרתיים'))offset=2
 else if(s.includes('שלשום'))offset=-2
 else if(s.includes('מחר'))offset=1
 else if(s.includes('אתמול'))offset=-1
 else if(!s.includes('היום'))return null
 if(!distance&&/(?:בעוד|לפני|בעוד שבוע|שעבר|הבא|אחרי)/u.test(s))return null
 const day=weekdays[(((slots.day??new Date().getDay())+offset)%7+7)%7]
 return {kind:'calendar',text:(day==='שבת'?'':'יום ')+day+'.'}
}
function applied(s,previous){
 const f={חצי:.5,שליש:1/3,רבע:.25,חמישית:.2,שישית:1/6,שביעית:1/7,שמינית:1/8,תשיעית:1/9,עשירית:.1}
 const fact=s.match(/^(?:מה|איזה שבר) (?:יותר |הכי )?(גדול|קטן|גבוה|נמוך)(?: יותר)? ([א-ת]+) או ([א-ת]+)$/u)
 if(fact&&f[fact[2]]&&f[fact[3]]){
   const [,what,a,b]=fact,big=what==='גדול'||what==='גבוה'
   return {kind:'math',text:(a===b?'הם שווים':big===(f[a]>f[b])?a:b)+'.'}
 }
 if(previous!=null){
   const cut=s.match(/^(?:ו?עכשיו |ו)?(תוריד[יו]?|תחסיר[יו]?|תוסיף[יו]?|תכפיל[יו]?|תחלק[יו]?) (?:מזה |את זה |לזה |מהתוצאה |לתוצאה |את התוצאה )?ב?([א-ת\d ]+?)(?: (?:כמה|מה) .*)?$/u)
   if(cut){
     const n=num(cut[2]),op=/^(תוריד|תחסיר)/u.test(cut[1])?'-':cut[1].startsWith('תוסיף')?'+':cut[1].startsWith('תכפיל')?'*':'/'
     if(n!=null)return arithmetic(previous+' '+op+' '+n,null)
   }
   const part=s.match(/^(?:ו?כמה (?:זה |הם )?)?([א-ת]+) מ(?:התוצאה|זה|המספר הזה|מה שיצא)$/u)
   if(part&&f[part[1]])return arithmetic(previous+' / '+Math.round(1/f[part[1]]),null)
 }
 const paid=s.match(/^(?:יש|היו|היה) לי ([א-ת\d ]+) (שקלים|דולרים|תפוחים|שקל|אגוזים|בלונים|ספרים|כדורים) ו?(?:שילמתי|נתתי|הוצאתי|איבדתי|אכלתי|בזבזתי) ([א-ת\d ]+?) כמה (?:נשאר|נשארו)(?: לי)?$/u)
 if(paid){
   const a=num(paid[1]),b=num(paid[3].replace(new RegExp(' '+paid[2]+'$'),''))
   if(a!=null&&b!=null&&a>=b)return {kind:'math',value:a-b,text:(a-b===2?'שניים':masc[a-b]||spoken(a-b))+'.'}
 }
 const shape=s.match(/^כמה (?:צלעות|קודקודים|קדקודים|זוויות) יש (?:ל|ב)(?:ה)?([א-ת]+)$/u)
 const sides={משולש:3,מרובע:4,ריבוע:4,טרפז:4,מעוין:4,מלבן:4,דלתון:4,מקבילית:4,מחומש:5,משושה:6,משובע:7,מתומן:8,מתושע:9,מעושר:10}
 if(shape&&sides[shape[1]]){const n=sides[shape[1]];return {kind:'math',text:(/קודקודים|קדקודים/.test(s)?masc[n]:spoken(n))+'.',value:n}}
 const at=s.match(/^(?:עכשיו |אם )?(?:השעה |השעה כרגע )?([א-ת\d ]+?) (בבוקר|בערב|בלילה|אחרי הצהריים) (?:מה תהיה השעה|מה השעה|מה תהיה השעה בדיוק) (?:בעוד|עוד) ([א-ת\d ]+)$/u)
 if(at){
  const hour=num(at[1]),diff=at[3]==='שעתיים'?2:at[3]==='שעה'?1:num(at[3].replace(/ שעות$/u,''))
  if(hour>0&&hour<=12&&diff!=null&&Number.isInteger(diff))return {kind:'calendar',text:spoken((hour+diff)%12||12)+'.'}
 }
}
function quantityChange(s){
 const change=s.match(/(?:^| )(?:היו לי|יש לי|היה לי|קניתי) (.+?) ([א-ת]+) ו?(קיבלתי|קניתי|הוספתי|הוצאתי|נתתי|אכלתי|איבדתי|מכרתי) (?:עוד )?(.+?) כמה (?:נשארו?|יש) לי(?: עכשיו| בסך הכל)?$/u)
 if(!change)return null
 const first=num(change[1])
 const count=num(change[4].replace(new RegExp(' '+change[2]+'$','u'),''))
 if(first==null||count==null)return null
 const n=first+count*(/קיבלתי|קניתי|הוספתי/u.test(change[3])?1:-1)
 return {kind:'math',value:n,text:spoken(n)+'.'}
}
class Session{
 constructor(){this.slots=Object.create(null);this.last=null;this.previous=null;this.topic=null;this.steps=0}
 fork(){const k=Object.assign(new Session(),this);k.slots=Object.assign(Object.create(null),this.slots);return k}
 preview(input){return this.fork().reply(input)}
 reply(input){
  const s=clean(input)
  if(!s||s.length>220)return null
  const previous=this.previous,last=this.topic
  const check=this.clarification;this.clarification=null
  let r=check&&/^(?:כן|נכון|בדיוק|כן בדיוק|כן נכון|כן בבקשה|כן זה מה ששאלתי)$/.test(s)?{kind:'capital',place:check,text:check.capital+'.'}:remember(s,this.slots)
  if(check&&!r&&/^(לא|לא משנה|ממש לא)$/.test(s))r={kind:'social',text:'אפשר לנסח את השאלה שוב?'}
  if(!r&&this.last&&/^(?:אפשר )?(?:תחזור|תחזרי|חזור|תגיד שוב|תגידי שוב|עוד פעם|מה אמרת|פעם נוספת|תגיד את זה שוב)(?: על זה| שוב| על התשובה| בבקשה)?$/u.test(s))r={text:this.last,kind:'repeat'}
  if(!r)r=applied(s,previous)||arithmetic(s,previous)||quantityChange(s)||convert(s)||relativeDay(s,this.slots)||ranking(s)||geo(s,check?{kind:'capital',place:check}:last)||clarify(s)
  if(r?.confirm)this.clarification=r.confirm
  if(!r&&/^(?:שלום|היי|הי|אהלן|מה נשמע|שלום לך|הלו|היי גיני|היי מה נשמע|שלום מה נשמע)$/u.test(s))r={kind:'social',text:this.slots.name?'היי '+this.slots.name+', מה נשמע?':'היי, על מה נדבר?'}
  if(!r&&/^(?:אתה שומע|את שומעת|שומעים|שומע|שומעת)(?: אותי)?(?: עכשיו| טוב| ברור)?$/u.test(s))r={kind:'social',text:'כן, אני כאן.'}
  if(!r&&/^(?:תודה|תודה רבה|תודה לך|תודה על העזרה|מעולה תודה|סבבה תודה)$/u.test(s))r={kind:'social',text:'בשמחה.'}
  if(r?.kind==='forget'){this.steps=0;this.topic=null}
  if(r?.place){this.steps=0;this.topic=r}
  else if(++this.steps>1||r?.kind==='forget')this.topic=null
  this.previous=r?.value??null
  this.last=r?.kind==='forget'?null:r?.text??null
  return r
 }
}
globalThis.GenieKnowledge={Session,places,spoken,clean}
})()

