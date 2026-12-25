# Genie Live 3.2 · שיחה בעברית

**[Download the complete ZIP · הורדת כל הפרויקט](https://github.com/fire17/video-workbench/archive/refs/heads/main.zip)**

[הבקשות המקוריות ותיעוד השיחה](docs/SESSION.he.md) · [מה חשוב לשמר ולשפר](docs/HANDOFF.he.md) · [Quality and experiments](docs/QUALITY.md) · [Version map and rollback](docs/HISTORY.md)

אחרי החילוץ פתחו מסוף בתיקייה שמכילה את README.md והפעילו את הפקודה הבאה עם Node.js 24. אין צורך ב־npm install.

```sh
node scripts/serve.mjs
```

פתחו את [Genie Live](http://127.0.0.1:8787/) ובחרו **שיחה**. הורדת מודלי השיחה עשויה לדרוש יותר מגיגה־בייט. כדי לשמוע את ההדגמה ללא מיקרופון או מודל, פתחו את [עמוד הניסוי](http://127.0.0.1:8787/trial.html) ולחצו על אחת משש הפניות. הקלטת הניסוי נוצרה עם קלט סינתטי. האתר הפרטי המקורי נשאר פרטי.

## Run it locally

The linked ZIP is a standalone project. Extract once, change into its directory and start the server above. The local address works while the server is running on that computer. Open the Studio for 15 recorded voice styles or Pronunciation to compare male and female address forms. Live dialogue uses separate recognition, decision and synthesis stages. No API key is required for the local path.

**Using a Git clone instead?** The server automatically restores missing assets from the bundled ZIP and a precompressed WebAssembly compatibility runtime on first use. It verifies their SHA-256 hashes without overwriting your edits. The complete standalone distribution already has the assets in place. Run `node scripts/unpack.mjs` separately if using only the legacy tools or the 3.1 restorer.

```sh
git clone https://github.com/fire17/video-workbench.git
cd video-workbench
node scripts/serve.mjs
```

## What to build next

Ask **מה העיר בירה של יפן?** Then switch countries, correct the premise and interrupt the answer. A quick transcript alone is insufficient. Measure the first useful audible reply, verify its meaning and check that the system can still hear the next request. In the inherited strict evaluation 12 of 20 factual turns were unambiguous and none of five open answers met the full bar. These failures are part of the release. The 1,000× goal is a research target. There is no verified parity claim or paid head-to-head run against Live 1.1.

| Area | Start here |
| --- | --- |
| Browser app | [Entry point](web/studio.html), [microphone and overlap](web/public/duplex.js), [conversation](web/public/conversation.js), [streaming controls](web/public/call-ui.js) |
| Hebrew | [Speech tests](web/tools/HEBREW-AUDIO.md), [phonetics](web/public/tts), [local recognition](web/public/asr) |
| Evidence | [Release notes](web/tools/RELEASE-3.2.md), [interruption study](web/tools/duplex/README.md), [exam](web/tools/exam/REPEAT.md), [model replay](web/tools/lm/README.md) |
| Local 2.1 kit | [Setup and limitations](legacy/INTEGRATION.md), [REST and WebSocket](legacy/live/API.md), [portable CLI](legacy/portable/README.md), [native previews](legacy/clients/README.md) |
| Improvement loop | [Comparison protocol](docs/QUALITY.md), [paired checker](docs/compare.py), [restore 3.1](docs/HISTORY.md) |
| Public scope | [Security, privacy, credits and license boundaries](SECURITY.md), [session record](docs/SESSION.he.md) |

## Verify

Run from the extracted root, or after restoring a clone. The first two commands need no network, credentials, paid inference, or user recordings.

```sh
node scripts/check.mjs
python3 -B docs/test_compare.py
```

For the additional audio tests install FFmpeg and set HE to an absolute directory containing the verified Zipformer encoder.int8.onnx, decoder.int8.onnx, joiner.int8.onnx and tokens.txt. Set NOA to the directory with piper.onnx and renikud.onnx. Run the Node command again. The checker examines the actual MP3, a bounded second decode and place-name phonemes. Human pronunciation ratings and physical echo tests remain necessary.

For a browser smoke test with Python Playwright and Chromium, start the server with PORT=8792 and run `python3 scripts/browser-smoke.py` in another terminal. This covers two viewport sizes and audio progress in the recorded trial. Service workers are disabled for that test. The cache suite runs separately.

The browser downloads optional model weights on demand. Browser storage may be evicted. The local server never enables the hosted paid reference gateway. Native clients, the 2.1 local engine and the 3.2 PWA have different capabilities. This is a development release.
