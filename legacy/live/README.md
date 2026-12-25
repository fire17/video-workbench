# Genie Live • local Hebrew voice lab

See [START-HERE.md](START-HERE.md) for the Hebrew walkthrough. This is a single-user engineering preview for desktop Linux. The portable studio runs locally as one HTML file. The live conversation requires the separate loopback process.

## What to listen for

Switch from manual expression to dynamic expression in the same voice. The 0–100 control sets the target in manual mode and the ceiling in dynamic mode. A low setting keeps the voice's identity and everyday inflection. A high setting allows more pitch variation, stronger timing cues and changes of pace. The scale represents an instruction to the renderer. It has no calibrated relationship to a human rating.

The studio has 15 styles × 7 lines × 3 complete performances, each rendered separately. During playback fine tempo and spectral changes respond immediately. A different full performance starts at the next phrase or when replaying the current one. The studio uses a directed story arc. Two optional synthetic dialogue recordings from the original listening kit are excluded here.

In a local call, the server splits text on phrase boundaries. A multilingual MiniLM encoder compares each outgoing phrase with examples of calm, animated and ordinary delivery. Sufficient separation from competing scores nudges the target. Punctuation, style, story position and lexical cues also contribute. A conservative override helps with sad and quiet lines. Manual mode bypasses semantic direction. Voice style, phrasing, inference guidance, speed, seed and a pitch-synchronous range adjustment affect new renders. Already prepared audio may be one phrase ahead. This is a prosody controller, with no guarantee of a particular feeling or accent. It never classifies the user's emotional state.

## Signal path

1. Browser capture requests hardware/browser echo cancellation, suppression and automatic gain. The AudioWorklet collects both microphone and playback reference. The adaptive echo filter and a small trained classifier operate on 20 ms frames. Continuous filtered PCM reaches the server. The client classifier by itself performed poorly on music.
2. A recurrent Silero detector validates sustained speech. A 608 ms lookback protects the first syllables. An overlapping utterance can lower playback temporarily. The endpoint uses Pipecat Smart Turn v3.2 with a bounded silence window, roughly 384–864 ms. The local session caps one input segment at about 24 s.
3. Hebrew Zipformer2 produces revisions while listening. English/auto uses repeated buffered Whisper-small decoding. A short stop request may cancel playback on a partial. Final intent combines transcript checks, echo comparison and multilingual semantic similarity. Uncertain requests usually take the floor. Acknowledgments resume normal gain. A literal repetition can be mistaken for echo and a partial can change after cancellation. Listen-only mode transcribes the microphone without starting a reply.
4. Qwen3.5-2B Q4_K_M generates text incrementally on CPU. The live worker caps generation at 144 tokens. The model has a limited context and sees transcribed words. It can produce awkward Hebrew or inaccurate answers. The drink example has a matching short example in prompt.py, so it is a playback and interruption test with guidance. It measures no general question-answering accuracy.
5. BlueV3 renders short clauses. PCM is delivered in packets of up to 40 ms. Synthesis waits for a clause and its waveform. Generation and microphone input run concurrently. Stopping invalidates the playout queue, cancels token consumption and discards stale output. An in-progress synthesis operation may still consume CPU. Only fully played response phrases are added to subsequent text history. The transcript retains generated text with an interruption marker.

The optional GPT-Live-1.1 WebRTC bridge negotiates via the server using the documented [session flow](https://developers.openai.com/api/docs/guides/voice-webrtc) and [session controls](https://developers.openai.com/api/docs/guides/live-conversations). It requests store=false. Browser media goes to OpenAI only on explicit cloud selection and connection. Disable the cloud option on a shared computer. The bridge has no delegation backend, camera, screen or external tools. The list of voice and response timing settings is based on family-level documentation and may differ by model and account. Only the local request construction, validation and response parsing were tested with a stub. No authenticated comparison was performed. No claim of product or protocol parity is made.

## Evidence in the ZIP

| Test | Measured result | Scope |
|---|---|---|
| Offline studio | 315 distinct MP3 digests, all decoded and checked. Playback tested across 15 voices, both dialogue recordings and three viewport widths. | Chromium with network disabled at 320, 390 and 1310 px. |
| Hebrew recognition | 12 word edits across 520 words, 2.31% word error rate. 72 of 84 sentences matched all words. 83 produced partials, median first update after 1.44 s of input. | 35 distinct scripts, dry synthetic speech, Hebrew words only. See exams/transcripts.jsonl. |
| Music and echo | 47/48 insertions detected within 800 ms. Zero detections in 48 paired background-only trials. Median 236 ms and p95 558 ms among in-window detections. | The miss included echo with music 6 dB above speech. One instrumental and simulated room paths. Detector timing excludes response, playback and transport. See MUSIC-TEST.md and exams/music_live.json. |
| Overlap decisions | 7/8 in the first pass, then 12/12 after a targeted correction and four additional probes. Raw embedding retrieval alone was correct in 31/35 separate text examples. | This is a tuned regression set. The server test injects clean PCM plus synthetic activity indicators. See exams/overlap*.jsonl and semantic.jsonl. |
| Complete browser flow | Three runs with the guided coffee question. Correct final question, volume reduction and queue cancellation. First synthesized answer segment arrived 2.22, 2.30 and 3.27 s after the final transcript. | Input was injected into a browser media stream. The third run included a concurrent studio test. See exams/browser1.json through browser3.json. A prior shorter pre-roll lost initial words once. |
| Overlapping requests | The story carried on after an acknowledgement, then a partial stop request cancelled queued audio. Repeated after semantic direction was enabled. | See exams/continue-and-stop*.json. The recordings preserve pauses and browser playback. |
| Dynamic steering | At a ceiling of 90, one sorrowful line shifted from 51 to 28, a laughing line from 51 to 77 and a train announcement remained at 51. | Planner outputs in exams/delivery.jsonl. Human naturalness and language preference need listening tests. |

There was no physical microphone, loudspeaker, moving person, sung music, handset, Bluetooth, live caller or paid OpenAI session in this evaluation. Use an actual speakerphone and several human listeners before relying on these results. Start with headphones and repeat on speakers. Check quiet acknowledgments, a new question, a stop request, nearby voices, independent background music, and a device that clips at high volume. Measure missed words and unwanted interruptions separately from response delay.

## Reproduce

First follow [INTEGRATION.md](../INTEGRATION.md) from the parent of this folder. Historical paths such as selected, extra and exams refer to separately stored materials. The examples using them require those local fixtures. The virtual environment and weights are outside Git under ~/.local/share/genie-live. GENIE_VENV and GENIE_ROOT override those paths. Use an absolute path for each. Model downloads are separate from this package.

```bash
bash live/launch.sh install
bash live/launch.sh check
cd live
export PYTHONPATH="$PWD/../speech" OPENBLAS_NUM_THREADS=1
P="$HOME/.local/share/genie-live/venv/bin/python"
M="$HOME/.local/share/genie-live/models"
"$P" -B test_core.py
"$P" -B test_bridge.py
"$P" -B affect.py "$M"
"$P" -B test_stream.py "$M" ../../selected
python3 -B standalone.py ../../studio-copy.html
```

For system tests, start the application in another terminal and keep the app tab closed so the single session is available. The following test driver environment needs Python, aiohttp, FFmpeg and Playwright with Chromium. Set CHROMIUM_PATH to a Chromium executable if needed. Acoustic studies also use SciPy and Node. See [DUPLEX.md](DUPLEX.md), [EAR.md](EAR.md), [BRAIN.md](BRAIN.md) and [MUSIC-TEST.md](MUSIC-TEST.md). The test recording of instrumental music is separate and excluded from the ZIP.

```bash
python3 -B cases.py ../../extra
python3 -B test_browser.py ../../selected ../../coffee-check
python3 -B test_overlap.py ../../extra ../../overlap-check
python3 -B check_session.py ../../selected ../../session-check
```

## Credits and model provenance

These are original synthetic readings. Timing, phrasing, voice conditioning, pitch and mixing were modified for this project. [BlueV3](https://huggingface.co/notmax123/BlueV3-onnx) by Maxim Melichov, RenikudPlus and polyg2p. The vocoder derives from Supertonic 3 by Supertone Inc. and carries OpenRAIL-M use restrictions. The setup fetches license notices beside the models.

Voice styles are derived from LibriTTS-R by Y. Koizumi et al. (2023), based on LibriTTS by H. Zen et al. (2019) and LibriVox. [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Style and speaker IDs in the order of the voice comparison are Noa 1088, Adam 8088, Shira 6548, David 708, Tamar 3513, Ariel 6954, Emma 1050, Ethan 340, Maya 6135, Daniel 6209, Lily 6147, Jonathan 8419, Sara 6388, Michael 7228 and Yael 6104.

Hebrew recognition uses [Yakov Kolani's Zipformer2 66M](https://huggingface.co/thewh1teagle/zipformer2-66m-streaming-he) under CC BY 4.0 via the ivrit-ai mirror. The local setup also uses Whisper, Silero VAD, Pipecat Smart Turn, sentence-transformers multilingual MiniLM and Qwen3.5-2B via llama.cpp. The get_* scripts identify the revisions and asset hashes. The package contains no model weights or original third-party reference recordings.
