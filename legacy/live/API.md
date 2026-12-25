# Genie Live · API and command line

## הפעלה מהירה

ה־API משתמש במנוע המקומי. פתחו מסוף בתיקיית `live` והפעילו `bash launch.sh` על מחשב ה־Linux שבו הותקן המנוע. המתינו לעליית ארבעת השירותים. פתחו מסוף שני באותה תיקייה והריצו

```sh
python3 genie.py status
python3 genie.py voices
python3 genie.py say 'השארתי לך הודעה. נוח לך לדבר?' --voice noa --address f --style chat --level 70 -o noa.wav
python3 genie.py transcribe noa.wav --stream
python3 genie.py ask 'אפשר רעיון לסיפור על חתול?' --stream
```

לשיחה רציפה עם זיכרון זמני בחרו `talk`. השתמשו ב־Python של המנוע שבו מותקנת החבילה aiohttp. כתבו הודעה בכל שורה. הפקודה `/reset` מאפסת את היסטוריית השיחה ו־`/quit` סוגרת אותה. בשיחה יש פלט טקסט ובחירה בין שמירה לקובץ, הזרמה לנגן או קבלת אירועי JSON. לקלט חי מהמיקרופון השתמשו בדפדפן המקומי.

```sh
P="$HOME/.local/share/genie-live/venv/bin/python"
"$P" genie.py talk --voice adam --style story --level 90
"$P" genie.py talk 'ספר לי על גשם' --events -o rain.wav
"$P" genie.py say 'התחיל לרדת גשם.' --voice maya --pcm | ffplay -nodisp -autoexit -f s16le -ar 24000 -ch_layout mono -
```

השרת מקבל פעולה אחת בכל פעם. סגרו שיחה פעילה בדפדפן לפני שימוש ב־CLI. כתובת השירות המקומית היא [127.0.0.1:8765](http://127.0.0.1:8765). אתר האולפן המאוחסן בנפרד אינו מתחבר לשרת הפרטי.

## Scope

The loopback API runs in the Python engine process. No account or API key is required. The server binds only to 127.0.0.1. Native clients and command line clients on the same machine may call it directly. The service trusts local processes and has no per-user authentication. Use it on a trusted personal machine. Avoid port forwarding to public addresses, exposing the service to a network or adding open CORS headers. It rejects browser requests from a different origin and checks Host. There is no HTTP endpoint for arbitrary filesystem paths or network URLs.

The portable Python 3.11+ client uses the standard library for HTTP. Use the Python executable available on your OS, e.g. `py -3` in Windows. The `talk` and `say --pcm` commands additionally use aiohttp from the engine environment. The server remains a Linux process. On a separate trusted workstation, one option is to use an authenticated SSH tunnel with both endpoints bound to 127.0.0.1 and run the CLI locally. It always connects to IPv4 loopback. Set the port before the command using `python3 genie.py --port 8765 status` or GENIE_PORT. The client ignores proxy settings, rejects redirects and refuses to overwrite an existing file. A dash instead of an input text or WAV path reads standard input. Prefer stdin when command history would expose a private prompt. The audio consumer is responsible for playing or storing streamed PCM.

| Method | Path | Body | Result |
|---|---|---|---|
| GET | /status | None | Ready, busy and optional bridge state |
| GET | /v1/openapi.json | None | OpenAPI 3.0 HTTP schema |
| GET | /v1/voices | None | Version and local voice IDs with Hebrew labels |
| POST | /v1/audio/speech | UTF-8 JSON | Mono PCM16 WAV at 24 kHz |
| POST | /v1/audio/transcriptions?language=he | Binary WAV | Final text or NDJSON events |
| POST | /v1/chat | UTF-8 JSON | One answer or NDJSON events |
| GET | /ws | WebSocket upgrade | Bidirectional session with memory and audio |

Use Content-Type `application/json` for speech or chat. Use `audio/wav` for transcription. For incremental events set Accept to `application/x-ndjson`. The HTTP transcription path reads the complete WAV first. The Hebrew recognizer then emits zero or more `partial` events, each replacing the previous hypothesis. English and auto use a buffered multilingual decoder. Chat emits `delta` events whose text should be appended. Both streams end in a single `final` event containing the full text or `error` if generation failed. Treat a truncated stream without a terminal event as a failure. Normal JSON requests return the final value directly.

```sh
curl --fail --noproxy '*' http://127.0.0.1:8765/v1/voices
curl --fail --noproxy '*' http://127.0.0.1:8765/v1/audio/speech \
  -H 'Content-Type: application/json' \
  -d '{"text":"אפשר לספר לך משהו?","voice":"yael","address":"m","dynamic":true,"level":84}' \
  -o voice.wav
curl --fail --noproxy '*' -N http://127.0.0.1:8765/v1/audio/transcriptions?language=he \
  -H 'Content-Type: audio/wav' -H 'Accept: application/x-ndjson' --data-binary @voice.wav
curl --fail --noproxy '*' -N http://127.0.0.1:8765/v1/chat \
  -H 'Content-Type: application/json' -H 'Accept: application/x-ndjson' \
  -d '{"text":"ספר לי סיפור קצר.","style":"story"}'
```

Speech and chat require text of 1–1600 characters within 16 KiB of JSON. Common optional fields are voice (default noa), style (chat, calm, read or story) and address (auto, model, m or f). The address describes the listener. Speech also supports dynamic (default true) and level (integer 0–100, default 78). Setting dynamic to false or passing `--manual` fixes the level. Chat and recognition accept language (he, en or auto). HTTP speech accepts at most 64 phrases with a 240-second output bound. Recognition accepts up to 24 seconds of uncompressed PCM16 WAV at 8–48 kHz, mono or stereo, at most 5 MiB. Split longer recordings near natural pauses or use the local WebSocket. The API never silently retries a busy engine.

| HTTP code | Meaning |
|---|---|
| 400 | Invalid text, option or WAV |
| 403 | Incorrect host or browser origin |
| 409 | Inference job or conversation in progress |
| 413 | Size or duration limit |
| 415 | Unsupported body format or encoding |
| 502, 503, 504 | Worker failure, unavailable service or timeout |

## WebSocket protocol

Open `ws://127.0.0.1:8765/ws` with Origin `http://127.0.0.1:8765`. Use the same port for both. Wait for `ready` before writing. Send `{"type":"config","v":"noa","level":75,"dynamic":true,"style":"chat","address":"auto","language":"he","listenOnly":false}` and verify the returned config. Use `v` for the socket voice ID. A text request is either `{"type":"ask","text":"שלום"}` for a model answer or `{"type":"read","text":"שלום"}` for direct speech.

- `begin` starts a new response ID. Append the text in each `delta` for that ID.
- Each `phrase` contains an id, zero-based n and frames count. Subsequent binary packets begin with little-endian uint32 id and uint32 n, followed by up to 960 signed little-endian 16-bit mono samples at 24 kHz. Synthesis and direction are performed per phrase.
- Track received frames and send `{"type":"heard","id":1,"n":0}` using the actual id and n after playback. The example CLI acknowledges each fully received phrase because its player may be external. Its history reflects delivery. The browser acknowledges playback completion. At most two unacknowledged phrases are rendered ahead.
- Send `{"type":"playing","value":true}` when audio starts and false when it ends. `generated` denotes completion of synthesis. `flush` invalidates queued playback for the old id. Handle `duck` and `restore` by lowering and restoring gain. Send `{"type":"stop"}` to cancel or `{"type":"reset"}` to clear the conversation.
- For microphone input, send 20 ms binary frames continuously. The fixed 972-byte message is three little-endian float32 values (playing, near speech evidence, echo evidence) and 480 PCM16 mono samples at 24 kHz. See sound.js and duplex.js for the reference-aware capture path. `speech`, `partial` and `final` events carry the utterance ID. The final action distinguishes an acknowledgment, stop request, reply, noise or echo. Listen-only mode suppresses automatic spoken responses.

## Verification

Run `python3 -B api_test.py` with aiohttp and NumPy. It starts a temporary loopback listener using deterministic substitute workers. It verifies HTTP boundaries, WAV conversion, NDJSON, errors, concurrency and actual CLI subprocesses, including multi-turn WebSocket audio. No model weights are loaded by this suite. To measure the installed models, run `python3 -B api_roundtrip.py` against an idle engine with the browser closed. This second check synthesizes speech, recognizes the WAV, checks text deltas and captures a spoken answer. Inspect its printed transcript manually for word errors. These checks do not rate pronunciation or device acoustics.

### Check a bidirectional session

Run `python3 -B -W error -X dev api_ws_test.py` beside server.py with NumPy and aiohttp installed. This opens a real WebSocket on a temporary loopback port, with the four model workers replaced by controlled probes. The checks cover origin and host validation, contention, audio input and packet order, partial and final transcripts, voice changes during playback, volume reduction and restoration, cancellation, listening without a reply, disconnect, reset and a clean reconnect. No external service or microphone is used.
