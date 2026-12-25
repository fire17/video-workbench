# Independent Hebrew exam C

The script and scoring categories were frozen before the candidate was snapshotted. Verify the two scripts with `sha256sum -c frozen.sha256` in this directory, and the original implementation hashes from the Site root with `sha256sum -c tools/exam/impl.sha256`. Later revisions will differ.

This exam contains 28 spoken turns across six groups. Each language session starts fresh at the group boundary. The microphone simulation runs as a continuous stream through all six groups. Labels in `types.json` identify three setup turns and five open requests. Open requests are checked only for accidental local interception. The other twenty questions score against whole answer aliases. Fallback and split or missing turns cannot receive credit.

The supplied `exam-asr.json` contains only synthetic test transcriptions, interim hypotheses and signal-clock timings. The file `scores.json` contains raw session answers and classifications. The file `open-llm.json` supplies unedited clean ASR inputs for testing model fallback separately. No model fallback, generated audio response or duplex interaction is included in this exam.

Use the same pinned models and environment listed in `tools/HEBREW-AUDIO.md`. Preserve this snapshot. Run from the Site root in a separate output directory.

```sh
E=$(mktemp -d)
cp tools/exam/{exam.json,types.json,summarize.mjs} "$E"
node tools/prepare_speech_eval.mjs "$E"
node tools/gen.mjs "$E/noa" "$E/caller" "$E/exam.json"
node tools/test_continuous.mjs "$E/he" "$E/caller" "$E/exam-asr.json" medium clean,phone
node tools/test_knowledge_spoken.mjs "$E/exam-asr.json" "$E/scores.json"
(cd "$E" && node summarize.mjs)
```

## First pass on knowledge `6134f480` and conversation `719b823b`

| Condition | Matched / 20 | Different | Fallback | Open requests handed off / 5 | Exact ASR / 28 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Gold text | 10 | 0 | 10 | 5 | – |
| Clean | 7 | 0 | 13 | 5 | 19 |
| 8 kHz μ-law round trip | 7 | 0 | 13 | 5 | 21 |

For all 28 turns per audio condition the system emitted at least one interim hypothesis and exactly one final turn. Upper median / p95 on the signal clock were 507 / 923 ms clean and 543 / 963 ms over μ-law. The summary JSON reports the lower median for local scoring diagnostics. These timings exclude ASR compute and actual response playback.

One ASR error in c07 (“עיר הביבה שלה”) prevented the Australian capital lookup, so two otherwise clear follow-ups about New Zealand and its currency lost context. Remaining gaps also appeared on gold text, including personal details, chained arithmetic, fractions, quarter-hour conversion, time reasoning and a basic geometry question. The classification counts were checked against the actual reply text. Any updates tested on the same material are regression results.
