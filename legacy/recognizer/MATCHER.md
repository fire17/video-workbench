# Local seven-line Hebrew recognizer

Use `matcher.js` as a plain script. All 56 reference templates are embedded. It requires no network, external models or additional libraries. Calling `window.genieMatch(monoFloat32, sampleRateHz)` synchronously compares one full recorded line against the seven lines in bank.json. Use only `result.index` to select a line. A value of −1 means the system abstains. Numeric score and gap are uncalibrated distance diagnostics. The closest candidate on a rejection is not an accepted transcript. Keep recognizer output out of assistant replies and irreversible actions.

| Index | Expected Hebrew utterance |
|---|---|
| 0 | רגע. זאת באמת את? וואו, כמה התגעגעתי! |
| 1 | אתמול בלילה היה שקט מוזר בבית. |
| 2 | ואז, שמעתי שלוש דפיקות בדלת. |
| 3 | פתחתי את הדלת. אף אחד? |
| 4 | פתאום, משהו זז לי בין הרגליים! |
| 5 | בסוף, זה היה החתול של השכנים. |
| 6 | הוא בא לבקש ארוחת ערב. |

Capture one line per call with mono samples around −1 to +1. The supported sampling range is 8 to 192 kHz. Provide a few seconds, with short pauses before and after speech. Input over 15 s or estimated active audio outside roughly 0.64–8.16 s is rejected. Never play the reference line through speakers during the attempt. A recording of the correct phrase can trigger it. This is a speech practice feature, unsuitable for identifying a person, assessing pronunciation quality or transcribing arbitrary dialogue.

## Implementation

The trainer and runtime use the same JS feature extractor. It applies box resampling to 8 kHz, pre-emphasis and energy trimming, then 32 ms Hamming windows with a 21 ms hop. A radix-2 FFT, 24 triangular mel filters and a cosine transform give 13 cepstral coefficients. Per-utterance normalization reduces speaker and gain variations. Templates are signed 8-bit values. The classifier uses dynamic time warping with a sloped band, a soft duration penalty and a weighted three-match distance per label. Acceptance requires a score of at least 0.45 and a runner-up gap of at least 0.11. A smaller 21 ms-hop implementation replaced the 16 ms-hop development variant after both had the same development counts. The released file is 119,860 bytes.

Training uses one of three delivery levels per speaker for each line. Speakers Adam, Ariel, David, Emma, Ethan, Noa, Shira and Tamar supply the references. Daniel and Maya provide 42 calibration recordings. Jonathan, Lily, Michael, Sara and Yael are reserved for evaluation across all three expression levels. Decisions on feature extraction, duration, thresholds and model size used development data. The Node evaluation runs the release with no training data access during prediction.

## Held-out results

| Scenario | Correct | Abstentions on positive trials |
|---|---:|---:|
| Clean held-out speech | 105/105 | 0 |
| 15 dB nominal SNR plus 72 ms delayed echo at 28.5% amplitude | 104/105 | 1 |
| Speed and pitch ×1.077 with 25 dB noise | 105/105 | 0 |
| Speed and pitch ×0.925 with 25 dB noise | 105/105 | 0 |
| 8 dB noise | 102/105 | 3 |

The four missed attempts were rejections. No incorrect positive class was accepted. Unrelated Hebrew speech gave 49/49 clean rejections and 98/98 rejections with the noisy variants. Two of the 49 negative recordings have punctuation variants in development. Removing both leaves 47/47 clean rejections from 19 distinct normalized scripts. All 315 reversed, first-half and second-half clips and four signal controls were rejected. The clean Node median on this host was 3.30 ms, with a 6.44 ms 95th percentile. This times classification after recording. Browser scheduling, endpoint detection and microphone capture are excluded.

All speech is synthetic and comes from the same engine family. The repeated perturbations are correlated. Noise is seeded uniform noise and a delayed copy simulates echo. A real phone, noisy room or human accent could give much lower accuracy. No live caller, song or physical device was tested. The result does not establish reliability for free speech.

## WebAssembly and streaming in 2.1

The 64 KiB WebAssembly linear memory holds two rows of the dynamic program plus quantized features. The scalar JavaScript version remains the fallback if WebAssembly compilation is disabled. The public call clears the input feature region after each prediction. A paired timing run compared 105 utterances twice after warmup, alternating execution order, on Node 24.24.0. JavaScript took 8.84 ms median and 15.12 ms p95. WebAssembly took 3.31 and 5.59 ms respectively. All returned objects matched exactly. Development and validation outputs also agreed across 1,436 cases including perturbations. Device timings will differ. The code in kernel.cjs builds the instructions from source.

The streaming practice mode consumes 2,048-sample frames at 24 kHz. It starts matching after 1.12 seconds, then once every three frames. Two consecutive label agreements allow a provisional preview. Automatic completion also needs score, margin and 360 ms of relatively quiet tail. The exercise ends after seven seconds if no endpoint was accepted. An early manual stop uses the sample prefix. This endpoint is specific to the short reading exercise. The full conversational engine uses a different turn detector.

| Stream test | Automatic endpoints | Correct final decisions including timeout | Wrong label |
|---|---:|---:|---:|
| 105 clean | 105 | 105 | 0 |
| 105 with 15 dB simulated noise and delayed echo | 82 | 102 | 0 |
| 49 unrelated recordings | 0 | 49 rejections | 0 |
| 105 first halves | 0 | 105 rejections | 0 |

For clean recordings the automatic endpoint arrived a median 463 ms after the last reference sample above 13% of utterance RMS. The 95th percentile was 612 ms. No automatic endpoint preceded that reference. These values measure positions along the input waveform, excluding CPU, network and actual pause behavior. Silence at the end of each test was padded as if the user waited. The 15 dB streaming simulation uses fixed 24 kHz and longer padding, unlike the single-shot 48 kHz case above. Real speech, spontaneous pauses and device acoustics remain to be tested.

## Reproduce

Run from this folder with Python, FFmpeg and Node 24. Set BANK to the 315 studio MP3 files' directory and SELECTED to the 84 dry WAV files' directory in the private kit. Use a new empty cache path for changed inputs. The decoder converts local files to mono 16 kHz signed PCM. The generated model is deterministic for the same decoded inputs. Timing varies.

```sh
python3 -B decode.py "$BANK" "$SELECTED" cache
node train.cjs cache
node evaluate.cjs cache dev
node evaluate.cjs cache test
node test.cjs cache
node speed.cjs cache
node endpoint_test.cjs cache dev
node endpoint_test.cjs cache test
```

The generated metrics.json contains per-condition counts, SHA-256 of the JS artifact, file size and clean timing. The intermediate cache and raw evaluation files are disposable. `test.cjs` also checks the window-level interface on a full seven-line set and invalid input.

## Attribution

The template bank contains transformed cepstral representations of new synthetic readings generated using BlueV3 by Maxim Melichov. Voice styles derive from LibriTTS-R by Y. Koizumi et al. (2023), based on LibriTTS by H. Zen et al. (2019), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Reference speaker IDs by style are Adam 8088, Ariel 6954, David 708, Emma 1050, Ethan 340, Noa 1088, Shira 6548 and Tamar 3513. The recognizer contains no speech recordings.
