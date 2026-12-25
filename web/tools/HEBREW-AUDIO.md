# Hebrew speech tests

The baseline is Site commit `d0c4de1`. The measured candidate uses the updated Duplex front end (`9b4a5932`), the two-stage turn boundary and the reset of `Ear.recent` when a new voice starts. Results use Node 24.24, WebAssembly, pinned Noa, ReNikud and Zipformer models, and FFmpeg 7.1.6. No external chat model was run in the tests below.

## Continuous input

One uninterrupted 24 kHz mono signal per condition, with 500 ms initial quiet and 1.65 s gaps. The microphone front end processes 20 ms frames. The evaluator knows clip boundaries only when scoring. It never joins separate submitted turns. A hesitation may still be part of an open live caption. The phone condition applies 300–3400 Hz filtering and an 8 kHz G.711 μ-law round trip. It simulates bandwidth loss without packet loss.

| Input | Whole transcripts exact | Split turns | No submission | Median / p95 endpoint, ms |
| --- | ---: | ---: | ---: | ---: |
| 48 synthetic, baseline | 22 | 2 | 0 | 702 / 787 |
| 48 synthetic, candidate | 23 | 0 | 0 | 495 / 921 |
| 48 phone, baseline | 22 | 2 | 0 | 773 / 810 |
| 48 phone, candidate | 24 | 0 | 0 | 539 / 958 |
| 24 human-read, baseline | 4 | 7 | 0 | 634 / 763 |
| 24 human-read, candidate | 4 | 6 | 0 | 813 / 923 |
| 30 synthetic, set A | 22 | 0 | 0 | 851 / 958 |
| 30 phone, set A | 22 | 0 | 0 | 848 / 957 |
| 30 synthetic, set B | 20 | 0 | 0 | 525 / 919 |
| 30 phone, set B | 21 | 0 | 0 | 558 / 961 |

Exact comparison ignores punctuation and case. Spelled numbers and digits can differ. The first set of 48 includes nine code-switching cases plus arithmetic, memory and distractions. Both inserted 500 and 920 ms pauses after “מה הבירה של” produced two separate baseline submissions. Both now yielded a single “מה הבירה של יפן” on clean and phone input. A 260 ms pause produced “מה הבילה של יפן” on clean input.

Timing is measured on the signal clock for single submissions, from the last sample reaching a per-clip threshold of 2.5% of peak (capped at 0.015) to the turn decision. The table uses the upper median and nearest-rank p95. This proxy can be noisy. It excludes ASR compute, synthesis, transport and physical playback. Clear questions can finish earlier while uncertain clauses wait longer. Tail latency increased. Six of the longer human-read clips still split.

The human set uses the first 24 rows in the Hebrew test split of [FLEURS](https://huggingface.co/datasets/google/fleurs/tree/70bb2e84b976b7e960aa89f1c648e09c59f894dd/parquet-data/he_il), Conneau et al., Google, 2022, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Only aggregate outcomes are shared. These are readings, with no echo or interruption. No live handset or full-duplex claim follows from this table.

## Local answers

Each session receives every submitted turn in order. A match requires one expected alias in the local answer. Fallback means unresolved here. Exact ASR, answer matching, and speech quality are distinct measures. The controls include unscored setup turns.

| Set and knowledge SHA prefix | Text | Clean | Phone |
| --- | ---: | ---: | ---: |
| A, first test, `f3e7df48`, isolated audio | 17/23 | 16/23 | 17/23 |
| B, first test, `b84dd3f3`, continuous input before onset reset | 13/26 | 9/26 | 10/26 |
| A, regression, `184e52b1`, candidate continuous input | 23/23 | 22/23 | 22/23 |
| B, regression, `184e52b1`, candidate continuous input | 13/26 | 10/26 | 10/26 |

The first A and B scripts were frozen before candidate review. After exposure these sets became regression checks. Audio protocols also changed between runs. In B the clean first pass had two split turns. On the candidate, clean B had two different replies and 14 fallbacks. In both audio conditions the synthesis text contained “שתיים עשרה כפול שמונה” but the recognizer gave “2 כפול 8” and the resolver returned 16. In A the country “דרום קוריאה” was heard as “דרום קורעה”.

## Pitch and onset sensitivity

56 synthetic utterances × three pitch factors (0.92, 1.00, 1.08) × four leading silence values (0, 200, 400, 600 ms) yielded 672 real decodes. FFmpeg Rubber Band preserves tempo. The recognizer received 16 kHz PCM with 440 ms tail silence before its normal flush, bypassing endpoint logic. Variants share one synthetic speaker. The answer checks use `184e52b1` and a fresh session per clip.

| Pitch | Exact transcript / 224 | Capital term recognized / 100 | Correct capital / 100 | Spurious capital / 124 controls |
| --- | ---: | ---: | ---: | ---: |
| −8% | 141 | 91 | 89 | 3 |
| Original | 138 | 91 | 93 | 4 |
| +8% | 137 | 92 | 95 | 3 |

Correct capital counts at the four offsets were 70, 68, 72, 67 out of 75. Ten false capital answers came from variants of the beer question “מה הבירה הכי פופולרית בגרמניה?”. The answer matcher counted 277/300 correct capital replies overall. Exact transcript matches were 416/672.

Adding 200 ms of silence changed 102 of 504 matched transcripts. Always replacing the first result gained five capital matches and lost eight. A conditional retry required an unresolved question naming a country and a second transcript with an explicit capital term and the same country. It triggered 33 times, accepted three changes and raised 210/225 to 213/225, with nine false capital replies unchanged in the matched controls. The three recoveries included “מהי רבייה של ספרד”, “מה ביראת אורוגוואי” and “מהי הבהירה של וייטנאם”. Retrying is an offline experiment. It adds a full recognition pass.

A four-path modified beam search was also tried on eight selected difficult phrases, 96 decodes. It scored the same 50/72 correct capitals as greedy decoding and 29/96 exact transcripts versus 31/96. Both recognized 12 correctly on only 2/12 variants of the multiplication question.

## Repeat from the Site root

Use a fresh private directory outside Git. The setup command verifies each asset and downloads only missing files from the pinned manifest. FFmpeg needs the flite and rubberband filters. For paired baseline runs, invoke the same test scripts from the old checkout with `baseline` in place of `medium`.

```sh
E=$(mktemp -d)
node tools/prepare_speech_eval.mjs "$E"
node tools/test_boundary.mjs
node tools/gen.mjs "$E/noa" "$E/dev"
for S in holdout holdout2 challenge
do
  node tools/gen.mjs "$E/noa" "$E/$S" "tools/$S.json"
done
for S in dev holdout holdout2
do
  node tools/test_continuous.mjs "$E/he" "$E/$S" "$E/$S-asr.json" medium clean,phone
  node tools/test_knowledge_spoken.mjs "$E/$S-asr.json" "$E/$S-replies.json"
done
node tools/asr_eval.mjs "$E/he" "$E/holdout" "$E/isolated.json" 700 clean,phone
node tools/test_pitch_phase.mjs "$E/he" "$E/matrix.json" "$E/dev" "$E/holdout" "$E/holdout2" "$E/challenge"
node tools/score_pitch_phase.mjs public/knowledge.js "$E/pitch.json" "$E/matrix.json"
```

For the human run, install pyarrow, obtain the pinned FLEURS file above, and use `python tools/fleurs_cases.py /path/to/test-00000-of-00001.parquet "$E/read" 24` followed by `node tools/test_continuous.mjs "$E/he" "$E/read" "$E/read.json" medium clean`. Keep audio and logs private. For the optional beam experiment use a disposable checkout with `decodingMethod:'modified_beam_search',maxActivePaths:4` in the online recognizer config, and run the matrix with `PHASE_FILTER_IDS=jp1,jp9,fact0,h03,b05,b07,m02,m14`.
