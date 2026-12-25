import assert from 'node:assert/strict'
import '../public/conversation.js'
const {speechBreak}=globalThis.GenieCall
for(const s of ['באנגלית,','למשל ככה:','הילדים כבר כאן!','הם התקשרו.','הם התקשרו?']){
 assert.equal(speechBreak(s),s.length-1)
}
for(const s of ['המחיר היה 1,000','נגיע היום ב־13:30','הסכום ששולם היה 3.5','שלושה שבועות','השיר היה מוכר שמו','התוצאה של התרגיל היא 3.','הסיכום של שבועות ארוכים מאוד'])assert.equal(speechBreak(s),-1)
const tests=[
 ['זה סיפור עם התחלה טובה אבל סוף לא ברור','זה סיפור עם התחלה טובה'],
 ['בחדר יש 3,200 ספרים, מהם כרכים ישנים','בחדר יש 3,200 ספרים'],
 ['לשאלה עניתי 3. נמשיך','לשאלה עניתי 3.']
]
for(const [s,want] of tests)assert.equal(s.slice(0,speechBreak(s)+1).trim().replace(/,$/,''),want)
console.log('PASS punctuation, Hebrew clause boundaries, decimals, dates and quantities')
