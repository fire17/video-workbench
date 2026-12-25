from pathlib import Path
p=Path('dist/index.html')
s=p.read_text()
s=s.replace('<button id="live"','<button id="free" aria-pressed="false">דיבור</button><button id="pairs" aria-pressed="false">הגייה</button><button id="live"')
s=s.replace('</nav>','</nav>')
s=s.replace('</section>\n<aside>', '''<div id="desk" hidden>
 <div id="doPairs" hidden><div class="actions"><button id="heM">לגבר</button><button id="heBoth" class="action">השוואה</button><button id="heF">לאישה</button></div><p id="heTip"></p></div>
 <div id="doFree" hidden>
 <div class="actions"><button id="speakText" class="action">הקראה</button><button id="dictate">תמלול חי</button><button id="cut">עצירה</button></div>
 <div id="engineNote" role="status"></div>
 </div>
</div>
<div id="renderTools"><button id="downloadStory" class="linkButton">שמירת הקטע כ־WAV</button><span id="progress" role="status"></span></div>
</section>
<aside id="side">''')
s=s.replace('<section id="compose"', '''<aside id="compare" hidden>
<div class="top"><strong>אותו כתיב, הגייה שונה</strong><button class="pill" id="showVowels" aria-pressed="true">ניקוד</button></div>
<div class="row"><label for="speaker">הקול להשוואה</label><select id="speaker"></select></div>
<div id="examples"></div>
<p class="note">בחרו מילה או משפט. בהשוואה תשמעו קודם פנייה לגבר ואחר כך לאישה, באותו קול.</p>
</aside>
<aside id="workbench" hidden>
<div class="top"><strong>הקראה ותמלול</strong><button class="pill" id="example">טקסט לדוגמה</button></div>
<textarea id="words" maxlength="2200" dir="auto" rows="4" aria-label="טקסט להקראה" placeholder="כתבו כאן או לחצו על תמלול חי…">שמרתי לך מקום ליד החלון.</textarea>
<div class="row"><label for="to">פנייה</label><select id="to"><option value="m">לגבר</option><option value="f">לאישה</option><option value="auto">לפי ההקשר</option></select></div>
<p id="previewWords" dir="auto"></p>
<div class="row"><label for="osVoice">קול להקראה</label><select id="osVoice"></select></div>
<div class="row"><label for="speechLang">שפת התמלול</label><select id="speechLang"><option value="he-IL">עברית</option><option value="en-US">English</option><option value="ar-IL">العربية</option></select></div>
<div class="row"><label for="speed">קצב הקראה</label><output id="speedVal" dir="ltr">1.0×</output></div>
<input type="range" min="65" max="140" step="5" value="100" id="speed" dir="ltr">
<div id="interim" aria-live="polite"></div>
<div class="row"><button class="pill" id="saveWords">ייצוא טקסט</button><button class="pill" id="clearWords">ניקוי</button></div>
<p class="note">טקסט חופשי משתמש בקולות המכשיר. הדפדפן עשוי להעביר דיבור או טקסט לספק הקול שלו. לאתר אין שרת הקלטות. אין להכתיב מידע רגיש.</p>
</aside>
<section id="compose"''')
s=s.replace('<script src="pwa.js">','<script src="hints.js"></script><script src="pwa.js">').replace('</body>','<script src="pcm.js"></script><script src="lab.js"></script></body>')
s=s.replace('13MB','16MB').replace('כדי לנהל שיחה או להקריא טקסט חדש, מפעילים את השרת שבערכה ופותחים את הכתובת המקומית.', 'בלשונית דיבור ניתן להקריא טקסט חופשי ולהכתיב לפי תמיכת המכשיר. לשיחה עם מנוע המודלים המלא מפעילים את השרת בערכה המקומית.')
s=s.replace('קולות סינתטיים · עברית ישראלית','Genie Live 2.0 · קולות סינתטיים')
s=s.replace('id="close"','id="close"')
p.write_text(s)
