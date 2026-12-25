# Duplex acoustic frontend

The browser receives separate render-reference and microphone PCM. Keep the platform's acoustic echo cancellation enabled. Run the additional filter at 24 kHz, mono, with 480 float samples per 20 ms frame. Reference the speaker mix after local gain changes. Queueing audio at the network layer is too early. Use a common capture clock for both streams. Supply zeros during playback gaps and reset when the stream or device changes.

```js
const dsp = new Duplex(24000)
function tick(speakerFrame, microphoneFrame, playing) {
  dsp.reference(speakerFrame)
  const result = dsp.process(microphoneFrame, playing)
  sendAudioFrame(result.clean)
  if (result.interrupt) duckTemporarily()
}
```

A normalized correlation search covers lags through 320 ms. A 96-tap adaptive filter tracks the main echo after aligning to its delay. The update rate is reduced during low coherence. Residual attenuation follows echo coherence and a change in estimated leakage. An embedded neural network evaluates 29 acoustic features using 24 and 10 hidden units. Its training input consists of 62,896 labeled 20 ms windows derived from 32 synthetic Hebrew recordings, synthetic noise and transformations. Its confidence is an uncalibrated score. A separate temporal decision debounces candidate onset, with a short speech tail.

- `clean` contains continuous audio. Send this signal on every frame, including low-confidence and double-talk periods. No speech threshold gates the output.
- `probability` and `echo` are bounded indicators. Neither value measures intent.
- `speech` denotes local acoustic speech activity. `interrupt` is a one-frame event when sustained evidence coincides with playback. It is appropriate for temporary volume reduction. Permanent cancellation and conversation history truncation should require a semantic decision upstream. Acknowledgments, background speech, song vocals and conversation with a third party may sound like speech and do not by themselves establish a request to interrupt.

## Reproducing the tests

Use Node 24 and Python 3.12 with NumPy 2.3.5, SciPy 1.17.0 and scikit-learn 1.8.0. Set PACK to the extracted Hebrew voice kit's selected directory with the original WAV and JSON pairs. Keep the JS and Python files together. Run in a private working directory. The model is embedded in duplex.js. The optional training command replaces its weights in a working copy only.

```sh
python3 -B bench.py "$PACK" --write
python3 -B bench.py "$PACK" --unseen --write
# Optional refit, in a scratch copy
python3 -B training.py "$PACK"
```

Each suite has 100 negative and 100 positive 5.4 s trials. The same four far-end clips are crossed with five acoustic paths and five noise conditions. The paths are direct delay, synthetic room reflections, saturating distortion, a 28 ms delay change, and acoustic isolation. Interference conditions include a small noise floor, colored fan-like noise, superposed steady tones, a frequency sweep and impulses. The candidate speech uses Tamar and Daniel styles excluded from model fitting. The development suite has fixed gains and delays. The second suite uses four different near-end recordings with the same two styles, independently varied start positions, gains and delays, and the same noise families. This is a deterministic simulation, not an independent speaker-population study.

Detection means an event occurs within 800 ms after the inserted onset frame. Delays are reported to the end of the triggering frame, in 20 ms increments, on detections only. Early events in positive trials and all events in negative trials are tallied separately. Attenuation compares total input and output energy on negative cases. This includes background reduction, so it cannot be read as pure echo return loss enhancement. CPU timings vary with load. These tests do not assess audio quality, recognition error, semantic judgment, networking, hardware microphones, actual music or field conditions. The detector can miss soft speech or fire on noise. No claim of complete echo immunity is warranted.

## Measured browser-frontend algorithm results

The local simulations run the exact JavaScript in Node, without the browser's own echo cancellation, microphones, networking, decoder or server. One call processes each 20 ms of audio. The 400 test trials total 36 minutes of generated signal. Four far-end recordings and two held-out near-end speaker styles are reused in the trials. These are engineering checks on a narrow corpus.

| Test set | Detected within 800 ms | False events in 100 no-near trials | Premature events in 100 near trials | Median / 95th percentile on detected onsets | Median no-near energy attenuation |
|---|---:|---:|---:|---:|---:|
| Fixed development trials | 91 / 100 | 1 | 0 | 160 / 560 ms | 16.7 dB |
| Changed near clips and random delays | 97 / 100 | 3 | 1 | 240 / 520 ms | 15.5 dB |

The worst missed cases in development had very strong speaker coupling with a shorter near-end utterance. On the second set, two of the negative false detections coincided with a path change and one with direct leakage. Temporary ducking and streamed semantic confirmation are separate stages. The simulated trigger latency cannot be interpreted as the delay before the product stops talking.

Attribution for the synthetic training and test sources follows the original Hebrew voice kit. BlueV3 by Maxim Melichov with RenikudPlus and Supertonic 3. Synthetic Hebrew readings created with styles based on LibriTTS-R (Koizumi et al., 2023), derived from LibriTTS (Zen et al., 2019), CC BY 4.0, https://creativecommons.org/licenses/by/4.0/. No WAVs in this source folder.
