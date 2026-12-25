# Genie Live · מהדורה ניידת

אפשר לנסות את הקולות, להשמיע דוגמה ולזהות איזה משבעת המשפטים הוקרא על מחשב עם Node.js מגרסה 20 ומעלה. אין צורך בהורדת משקלי מודלים, בהתקנת חבילות npm או במפתח API. לאחר חילוץ מלא של הערכה פתחו מסוף בתיקייה שבה נמצאת התיקייה `portable`.

```sh
node portable/genie.mjs voices
node portable/genie.mjs sample yael 2 97 yael.mp3
node portable/genie.mjs identify attempt.wav
node portable/genie.mjs serve
```

הפקודה הראשונה מדפיסה את הקולות, המשפטים ורמות ההבעה. השנייה שומרת קובץ חדש שבו יעל קוראת ״ואז, שמעתי שלוש דפיקות בדלת״. המספר 2 הוא מספר המשפט בטווח 0–6. העוצמה היא מספר שלם בטווח 0–100. נבחרת ההקלטה הקרובה ביותר מתוך 6%, 50% ו־97%. בשוויון נבחרת העוצמה הנמוכה יותר. אפשר לבחור כל אחד מ־15 הקולות.

לתרגול הקליטו בקולכם משפט שלם מהרשימה ושמרו אותו בקובץ WAV ללא דחיסה. החליפו בשם הקובץ את `attempt.wav`. הזיהוי המקומי משווה את ההקלטה לשבעת המשפטים בלבד. תוצאה עם `accepted: false` וסימון `index: -1` משמעה שאין התאמה מספקת. המספרים score ו־gap מיועדים לאבחון. אין להסיק מהם עד כמה ההגייה טובה. תמלול חופשי, דיבור מטקסט חדש ושיחה זמינים במנוע המלא לפי [הוראות ההתקנה](../live/START-HERE.md).

הפקודה האחרונה מפעילה שירות HTTP מקומי. פתחו את [רשימת הקולות](http://127.0.0.1:8766/v1/voices) או את [הדוגמה של יעל](http://127.0.0.1:8766/v1/sample?voice=yael&index=2&level=97) במחשב הזה. לסיום לחצו Ctrl+C במסוף. אפשר לבחור מספר פורט אחר באמצעות `serve 9876`.

## Portable client and service

Keep the original directory layout. The program reads the bundled audio and metadata from `../live/bank/` and `../live/bank.json` and imports the fixed [recognizer](../recognizer/MATCHER.md) in `../recognizer/matcher.js`. Only the checks below use FFmpeg. The CLI supports binary pipes. With PowerShell or other text-oriented shells, use the explicit output and input paths above to avoid encoding audio as text.

```sh
node portable/genie.mjs sample yael 2 97 > clip.mp3
ffmpeg -v error -i clip.mp3 -ar 16000 -ac 1 -c:a pcm_s16le clip.wav
node portable/genie.mjs identify < clip.wav
```

The REST server listens on 127.0.0.1 only. Native requests can omit Origin. A browser Origin, if present, must exactly match the loopback origin. Cross-site fetches and CORS preflights are blocked. The service trusts local processes, never saves uploads and exposes no static file paths. This personal service should stay on a trusted computer.

| Endpoint | Request | Response |
|---|---|---|
| GET /v1/voices | No parameters | Local voice IDs, Hebrew names, seven indexed lines and three recorded levels |
| GET /v1/sample | Required voice, index and level query parameters | MP3 with X-Genie-Voice, X-Genie-Index and X-Genie-Level response headers |
| POST /v1/identify | Raw audio/wav with a single line, 1–7 seconds, PCM16 mono or stereo at 8–48 kHz, at most 1,400,000 bytes | JSON containing accepted, index, text, reason, score, gap and scope |

```sh
curl --fail --noproxy '*' http://127.0.0.1:8766/v1/voices
curl --fail --noproxy '*' 'http://127.0.0.1:8766/v1/sample?voice=yael&index=2&level=97' -o sample.mp3
curl --fail --noproxy '*' -H 'Content-Type: audio/wav' --data-binary @clip.wav http://127.0.0.1:8766/v1/identify
```

A valid recording with no accepted match returns HTTP 200, index −1 and null text. Malformed input returns 400, oversized input 413 and other content types 415. Invalid CLI arguments exit with a nonzero code. A named MP3 output is created exclusively to avoid overwriting existing files.

## Reproduction

Run `node portable/test.mjs` with FFmpeg on PATH. The suite starts a temporary loopback service, checks all 315 MP3 responses against local bytes and recognizes seven synthetic Yael readings through both interfaces. The seven WAV files use different sampling rates with alternating mono and stereo. Checks also cover silence, invalid input, size and duration limits, browser isolation and rejected file routes. No recorded human voice or microphone is used. These checks verify integration. See [evaluation and limitations](../recognizer/MATCHER.md) for wider results and [credits](../live/README.md) for voice provenance.
