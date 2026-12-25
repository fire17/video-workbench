# Genie Live 3.2

The private Site keeps the original speech pipeline. It recognizes microphone audio with a Hebrew Zipformer, selects a local dialogue tool or a generative model, and speaks via a separate synthesizer. The microphone can remain open during output. This architecture still depends on transcribed text for answers. It does not establish native speech-to-speech parity.

## User-visible changes

- Fresh mobile configurations start with the Hebrew DictaLM Q3 model. Desktop starts with Q4. Explicit older selections remain available. All weights are checked against fixed digests. On supported isolated browsers with at least six logical CPUs the JSPI adapter can use three workers, with single-worker fallback.
- ASR and speech load first. Local knowledge, arithmetic and current-call recall are usable while the generative model prepares. A queued request can be cancelled without cancelling the download. Ending the call during loading disposes of the adapter. Cold downloads remain expensive. This Chrome profile downloaded Q4 again after a page reload.
- The speech controller can lower the speaker during possible double-talk, test provisional speech without changing the main recognition stream, and cancel only with additional evidence. Quiet deadlines follow the microphone clock. Short questions can be submitted sooner. An unfinished clause can span a pause.
- The main session accepts captured Hebrew text, short references, corrections and uncertain transcriptions. A second bounded decode can replace a suspect geography question only if the new decode explicitly names a capital and agrees on the country. Otherwise it asks for confirmation. No recording or prompt leaves the device in the local neural speech mode. The downloaded local models themselves require network access on initial setup.
- Neural captions now start at phrase playback. The live timing label approximates the interval between the latest detected near-end speech and actual playback frames. Typed and file inputs have a different clock, measured after transcription. The timing does not include the physical speaker.
- The trial page includes a timed replay, a fresh browser test with actual recognition and synthesis, and a gated paid reference test. The reference test is unavailable until the private gateway is configured. It sends six synthetic inputs at fixed offsets and requests shutdown after 32 seconds. It does not open a microphone and is never run on page load. The cloud gateway and test controls were verified with mocks only. No payment, provider session or head-to-head score was obtained.

## Evidence

- The delivered recording is one full run on a wall clock with 20 ms input packets, retriggered live playback, a delayed 29 percent echo path and no edited gaps. It is not an average. Five responses had input-end to first nonquiet output times of 890, 1070, 1005, 974 and 1088 ms. The fourth answer was interrupted. The speaker received a gain command after 100 ms and stopped after 660 ms. Input scheduling skew reached 99 ms under load. Both sides use synthetic Noa speech. The prompt audio is fixed, the responses are regenerated with the local tools. No general language model was required. The recorded clip was decoded separately. Its returned sound contained five distinct outputs. Automatic re-transcription missed Paris and caught only part of the cut-off answer.
- The first six-input Chrome run used an earlier candidate. Output appeared after 1450, 1670, 1305, 2374 and 1388 ms. The interruption gain command came after 60 ms and cancellation after 820 ms. Another development run with segmented output failed to recognize the stop correctly. Review repeated runs and device data before drawing conclusions.
- In the main app, Chrome initially transcribed the compressed Japan fixture as מה היו בינה של יפן. The model invented a Japanese AI product. The same fixture passed after the conservative second decode. It returned Tokyo before the large model was ready. A separate typed correction returned Madrid.
- The first untouched Exam C had 20 scored facts, five open requests and three setup turns. The tool-only first pass resolved 7 facts. A replay with Q4, prior dialogue and those recognized inputs answered 12 unambiguously. None of the five open answers was fully satisfactory in manual review. Q3 had 12 strict successes too. Later replays of these same questions measure regression after exposure. A correct answer by a tool is not evidence of the raw language model's knowledge.
- A Q3 voice run with one WASM worker under concurrent load took 14.6 seconds to speak on an open question about leaves and invented scientific terms. A subsequent Q4 three-worker trial took 5.98 seconds on that question and still failed to explain chlorophyll. Model, CPU load and phrase timing changed together. No speedup ratio can be attributed to one change.
- The 63 CPU-native generations comparing three model variants and three prompts on seven questions are in lm/alternate. The desktop choice remained Dicta. A larger parameter count did not predict a better result at this file-size budget. Experimental prefill was left inactive because a foreground interruption could stall behind work already submitted.
- See HEBREW-AUDIO.md for 672 pitch and timing variations. The updated router re-scored 281 of 300 variants of 25 capital requests correctly and returned zero capitals on the 372 controls. The transcripts themselves were exact on 416 of 672. The cases are correlated and were used in development.
- See duplex/README.md for the paired real-time cancellation and human-speech tests. In 24 human read-speech trials with a simulated playback path the word error rate was 36.4 percent. The 24 samples came from a public test set. No human audio or reference transcripts are included. No acoustic test on a physical phone or live music robustness claim was made.

## Reproduction

Use Node 24 and FFmpeg from the Site root. Model files belong outside this project. See tools/HEBREW-AUDIO.md, tools/exam/REPEAT.md, tools/lm/README.md and tools/duplex/README.md for per-experiment instructions.

```sh
node tools/test_session.cjs
node tools/test_boundary.mjs
node tools/test_reference.cjs
node tools/test_call_controller.cjs
node tools/test_gateway.mjs
node tools/test-stream-cut.mjs
node tools/test-dicta-cache.mjs
node tools/test-acceleration.mjs
(cd public && node ../tools/test_cache.cjs)
node tools/test_redecode.mjs "$HE"
node tools/test_place_audio.mjs "$NOA"
node tools/test_recording.mjs "$HE"
STANDARD=1 node tools/voice-trial.mjs "$HE" "$NOA" "$OUT/repeat"
THREADS=1 node tools/voice-trial.mjs "$HE" "$NOA" "$OUT/open" "$GGUF" public/dicta/cpu-model.mjs
```

The committed trace is evidence. Save new recordings in a separate private directory. Do not add real user recordings, identity data, private links or keys to the source history.

## Follow-up after publication

On a fresh Chrome run the multi-country audio decoded as עיר הבהירה and no overlapping output was available. The controller now handles this error only within a geography question including the noun עיר or ערי and a matching place. The browser reports whether playback was active at interruption time. A word resembling בירה on its own never authorizes this correction.

The regression folder preserves the pre-fix Q4 replay and the re-score after this change. The controlled prompt count for Exam C is unchanged. Given the 28 frozen turns the updated tools handle 16/20 clean factual questions and 19/20 on narrowband transcripts. These are post-exposure numbers and exclude responses from the model on deferred questions. Do not claim independent generalization from this repeat. The corresponding pitch results remain 281/300 correct and zero capital responses on the 372 non-capital controls.
