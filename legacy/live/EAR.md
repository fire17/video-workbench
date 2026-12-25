# Local speech input

The Hebrew path uses a **stateful acoustic transducer** with incremental updates. The multilingual fallback decodes a short buffered window. Each update replaces the current hypothesis. A partial can end mid-word. Wait for the final result before treating the last words as committed.

## Reproduce

On Linux x86-64 with Python 3.12, libseccomp2, FFmpeg and curl installed, run from this folder. Use the project's Python environment. The detector and recognizer can also run separately with numpy==2.5.5, onnxruntime==1.29.0, sherpa-onnx==2.0.4 and pywhispercpp==1.5.1. Set MODELS to a private directory. The fetch scripts only need Python and curl. They verify the SHA-256 of every asset and support a local-only check via `--check`.

```sh
export PYTHONPATH=../speech OPENBLAS_NUM_THREADS=1
python3 -B get_ear.py "$MODELS"
python3 -B get_turn.py "$MODELS"
python3 -B get_stream.py "$MODELS"
python3 -B streaming.py "$MODELS/he" --partials example.wav
python3 -B ear.py "$MODELS" example.wav --language he
python3 -B turn.py "$MODELS/turn.onnx" example.wav
```

After downloading, launch recognition in a separate process. Importing ear.py invokes the Linux socket restriction in speech/offline.py. Avoid importing ear, turn or streaming into the networking process. Inputs are 16 kHz mono floats from −1 to +1. Each VAD score consumes 512 consecutive samples and advances recurrent state. Reset the VAD per session. Reset the Hebrew recognizer per user utterance or after cancellation. The final call pushes synthetic padding immediately into the decoder without requiring extra recorded silence.

## Test protocol

Use the earlier private Hebrew voice kit's selected directory for SELECTED. The 84 dry, synthetic Hebrew clips contain 35 distinct input strings including variations in punctuation. Do not run the transcript benchmark on private user recordings. Its console output contains the full synthetic reference and hypothesis.

```sh
python3 -B test_stream.py "$MODELS" "$SELECTED"
python3 -B vad_check.py "$MODELS" "$SELECTED"
```

On one CPU run, greedy decoding with one thread gave 72 exact lexical matches across 84 clips. The normalized word error rate was 12/520 or 2.31%. The metric counts insertions, deletions and substitutions after tokenizing Hebrew letters only. Punctuation and vocalization are excluded. Seven edits were spelling variants (הכול / הכל and לאמא / לאימא). The other errors concerned tense (הסתדר / יסתדר) or number (בוא / בואו). Gender forms that share their spelling cannot be evaluated with this metric.

The recognizer emitted partial updates on 83 clips. The median first update required 1.44 seconds of accumulated audio at 32 ms feeding intervals. Subsequent updates can occur at intervals of 1.28 s. Total CPU processing per utterance had a median of 142 ms and a 95th percentile of 339 ms. The final flush took 50 ms and 109 ms respectively. Overall recognition compute time was 5.83% of recording duration. Timings exclude startup, file conversion, browser capture, endpoint waiting, networking, language generation and speech output. The measurements apply to this CPU trial only.

Silero exceeded a speech probability of 0.5 on at least three blocks for every dry clip and every clip mixed with equal-RMS white noise. Blocks need not have been consecutive. There were no positive blocks on the four 10-second negative controls of silence, white noise, brown noise and fan-like noise. Median block processing took 0.16 ms with 0.56 ms at the 95th percentile. This is a coarse detector test. It does not evaluate word recognition under noise, music suppression or echo cancellation.

Smart Turn v3.2 uses a left-padded 8-second normalized waveform and Whisper-style log-mel features. We compared the NumPy frontend against Transformers 4.57.3 WhisperFeatureExtractor on five examples. The feature tensors matched exactly. In a deliberately difficult probe with 200 ms of appended silence, both complete clips and clips cut in half exceeded a 0.5 completion probability in 9 of 12 examples. A hard cut need not indicate linguistic incompleteness. The model should contribute only a bounded influence over pause timing. Clean synthetic speech alone cannot validate live turn-taking, natural interruptions or difficult physical rooms.

## Attribution and models

- [Yakov Kolani, Hebrew Zipformer2 66M](https://huggingface.co/thewh1teagle/zipformer2-66m-streaming-he), [ivrit-ai mirror](https://huggingface.co/ivrit-ai/zipformer2-66m-streaming-he), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The original quantized ONNX weights and vocabulary are fetched unchanged. The adapter uses sherpa-onnx.
- [Silero VAD v6.2.1](https://github.com/snakers4/silero-vad/tree/v6.2.1), MIT.
- [Pipecat Smart Turn v3.2 CPU](https://huggingface.co/pipecat-ai/smart-turn-v3), BSD-2-Clause.
- [Whisper](https://github.com/openai/whisper), [whisper.cpp models](https://huggingface.co/ggerganov/whisper.cpp), MIT. The small quantized multilingual model is available for windowed recognition. Do not infer multilingual accuracy from the Hebrew transducer results.
