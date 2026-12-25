# Voice Lab • first listening round

Start with Atlas, then hear The Shell in English and Hebrew. Use the Voices tab for unprocessed model audio and Compare for paired examples. These are original scripts and synthesized voices. For the English demo and the native Hebrew scene both voice and engine change. The Noa comparison holds the engine and voice constant. It still compares different languages and does not establish superiority.

## What changed

| Test | Finding | Decision |
|---|---|---|
| NeuTTS Mini 1 | Both English voices read the camera script with the intended years, memory size and price. One automated transcript collapsed the two reads together. | Keep both raw clips for human comparison. |
| Phonetic Hebrew in Mini | Italian, German and French approximations of one short Hebrew prompt produced audible accents. | Use only as an explicitly labeled experiment. |
| Local BlueV3 | Five voices auditioned on the same two Hebrew passages. One Shira read repeated part of a phrase. | Keep Noa for the main scene and same-voice English control. |
| Doctor and Zoom | The original doctor title was read as a short word. The original request used a past-tense verb. | Expand the title and localize Zoom. Keep the before and after audio. |
| API | An expansion increased the scripted text-match score and made the initials sound wrong. Whisper returned I-PI on the modified take. | Keep the Latin acronym. The search history retains the rejected experiment. |
| Twelve additional Hebrew prompts | A sailor became salt, the count used feminine agreement with keys, and the abbreviation for Tel Aviv lost its meaning. | Add narrow contextual or lexical rules. The three affected clips changed. The other nine had byte-identical PCM files. This was a retest on known failures. |
| Speed | Six short test sentences at 6, 8 and 12 inference steps gave median real-time factors of 0.283, 0.347 and 0.554 respectively. | Keep eight steps by default. Fastest settings need listener approval. |

## Adaptive speed search

Ten settings on four Hebrew sentences each. The worker used five ONNX threads, fp32 and seed 11. Median wall time per audio second is the real-time factor. Lower is faster. This is warm, single-machine CPU synthesis. Model loading and initial Hebrew pronunciation model startup are excluded. The first two columns define the sampler. The score is a local acoustic estimate, not a human rating.

| Steps | Guidance | Median RTF | Mean acoustic estimate | Eligible |
|---:|---:|---:|---:|:---|
| 8 | 4.0 | 0.378 | 3.115 | Yes |
| 6 | 4.0 | 0.317 | 3.042 | No |
| 4 | 4.0 | 0.238 | 3.094 | No |
| 10 | 4.0 | 0.509 | 3.118 | Yes |
| 8 | 3.0 | 0.338 | 3.086 | No |
| 8 | 3.5 | 0.348 | 3.161 | Yes |
| 8 | 4.5 | 0.349 | 3.065 | Yes |
| 8 | 5.0 | 0.417 | 3.059 | No |
| 7 | 3.5 | 0.342 | 3.113 | Yes |
| 9 | 3.5 | 0.424 | 3.152 | Yes |

The fastest eligible point used seven steps at 3.5 guidance. It took about 10% less time per second than the starting point on these four clips. Its acoustic estimate was effectively unchanged. A separate run of the rain passage using the CLI reproduced the exact WAV. This small, single-pass experiment cannot distinguish small gains from timing noise. Eight steps with 3.5 guidance also merits a blind comparison. No claim of a global optimum is justified.

## Next Hebrew work

1. Build a fresh test set with independent native speakers, including casual voice notes, names, Hebrew/English switching, phone numbers, decimal prices, acronyms, punctuation and ambiguous gender. Avoid using this round's scripts to judge new models.
2. Separate text normalization, contextual pronunciation, voice rendering and device latency. Compare one intervention at a time with paired random order. Check how the same voices handle long paragraphs without drift.
3. Use the blind protocol in checks/. Review word and meaning errors first. Then score phrasing, naturalness, noise and consistency. Track cold and warm latency separately on the actual target devices. Reject a faster setting if it introduces a consequential error.
4. Keep the BlueV3 route while testing a native Hebrew path for Mini. Before attempting model adaptation, verify the actual training code, phoneme inventory, licensing and access to consented recordings. A new written front end cannot teach sounds or prosody absent in the acoustic model.
5. Stop a search when two independent reruns show no reliable improvement across fresh prompts. Reopen it when new data, voices or models justify another comparison. No scheduled jobs or training run are active.
