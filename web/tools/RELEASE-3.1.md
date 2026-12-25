# Genie Live 3.1

The private site's browser client can answer free-form Hebrew via local models. It is an experiment. Local calls run speech recognition, streamed text generation and queued audio generation. These stages can overlap. The language model receives text. The monitor keeps listening during speaker playback and uses its reference signal, a learned speech detector and transcript checks. The instructions, voice and interruption mechanism differ from direct GPT-Live WebRTC.

The first desktop preset uses DictaLM with Noa. Mobile and devices reporting 4 GB or less start with a smaller Qwen model. Models are downloaded on request. Cache retention is browser-dependent. The test browser required a fresh large download after reload even with the storage fallback enabled. Reuse an open tab when possible. No microphone input is saved as part of the model cache. Switching away from the site ends an active call.

## Evidence and limitations

- Chrome preview, synthetic Hebrew MP3, default DictaLM and Noa. The original first sound started 13.3 seconds after recognition. A second run with a different system prompt, warm-up and earlier phrase boundaries took 5.5 seconds. One observation each, excluding startup and ASR. The measurements describe Web Audio scheduling, not acoustic speaker latency. The new startup process can take longer. The same input had been used during prompt selection.
- Node 24 used real local weights. On 84 synthetic inputs with 520 reference words, the live ASR path at the normal endpoint delay made 13 word edits, had 4 splits and emitted partials on all 84. The evaluation is not a human speech benchmark. The three synthetic questions in the web UI produced synthesized replies in the integration test. The model still gives unreliable or awkward answers.
- With one synthetic playback and one synthetic question, six simulated room paths gave zero echo-only replies and retained the question keyword six times. Three transcriptions matched the question exactly after suffix filtering, versus two before. The other three still contained extra words. No real room, music, human preference test, phone hardware or paid service was tested.
- BlueV3 worker operation was tested in Node with a subset of the available styles. It can be slower than playback. See public/vendor/blue/CREDITS.txt and the linked terms.
- The WebRTC gateway was tested with simulated provider responses only. It requires an authenticated host request, approved server credentials and a deliberate paid-call click. Keep access owner-only.

## Reproduction

Run Node 24 from the site root. FFmpeg is required for tests decoding audio. Model URLs, revisions and digests are in the modules in public/. Supply local official weights where required. Never commit personal recordings, authentication or raw logs.

```sh
node tools/test_gateway.mjs
node tools/test_call_controller.cjs
node tools/test-dicta-cache.mjs
node tools/device/test-model.mjs public
(cd public && node ../tools/test_cache.cjs && node ../tools/test_duet.cjs)
(cd public && node ../tools/test_dsp.mjs /tmp/genie-test-output.wav)
node tools/test_live_asr.mjs "$SELECTED_WAVS" "$ASR_DIR"
node tools/test_double_talk.mjs "$ASR_DIR"
node tools/test_audio_answer.mjs "$DICTA_GGUF" "$ASR_DIR" "$NOA_DIR"
node tools/test_voice_roundtrip.mjs "$NOA_DIR" "$ASR_DIR"
node tools/test_blue.mjs "$BLUE_PARENT"
```

NOA_DIR contains renikud.onnx and piper.onnx. ASR_DIR contains the three ONNX files and tokens.txt. BLUE_PARENT contains weights/reni.onnx, weights/onnx_plain and weights/voices. The prior desktop kit is a separate release. Preserve both version histories.
