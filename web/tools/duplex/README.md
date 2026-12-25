# Hebrew local interruption tests

The controller yielded sooner during overlapping speech. On read human speech with simulated echo, its word error rate was still **36.4%**. These tests measure microphone processing and turn handling. They do not measure generated answer quality, time to the first audible reply, real loudspeakers, music rejection, or parity with a hosted voice model.

The baseline is Site commit `d0c4de1`. The candidate includes a 520 ms delay search, sparse reflection cancellation, reversible gain reduction, provisional recognition in a separate stream of the resident Hebrew recognizer, and adaptive turn boundaries. A provisional transcript can yield playback. Only the main transcript can trigger the next answer.

## Wall-clock replay on development examples

Each build received 15 trials. Four distinct synthetic caller recordings and a playback-only control were each replayed in three room simulations. The caller clips were two questions, one stop command and one acknowledgement. These cases were used during development. The harness schedules 20 ms microphone and reference frames against wall time and runs the shipped ASR RPC client, worker and WASM recognizer via Node worker threads.

| Metric | Baseline | Candidate |
| --- | ---: | ---: |
| Correct stop or single reply action | 6/9 | 9/9 |
| Cancellation before the caller finished | 0/9 | 7/9 |
| Median onset to cancellation | 2,254 ms | 1,076 ms |
| 95th percentile onset to cancellation | 3,507 ms | 2,147 ms |
| Median end of speech to controller action | 960 ms | 741 ms |
| False cut on acknowledgement | 3/3 | 0/3 |
| False cut on playback alone | 1/3 | 0/3 |

The candidate first **commanded** lower gain at a median of 119 ms after onset, with a 577 ms 95th percentile. That reversible dip precedes cancellation. Device output latency is unmeasured. Host load and worker scheduling affect timings.

## Accelerated replay

These additional tests feed actual audio through the signal processor, controller and WebAssembly recognizer as quickly as possible. They await processing between frames. Cancellation during speech uses the simulated capture timeline plus processing time for the triggering frame. Use the paced run above for wall-clock timing.

| Test | Baseline | Candidate |
| --- | ---: | ---: |
| Fresh synthetic audit, correct single reply | 27/32 | 32/32 |
| Audit, cancellation during caller speech | 0/32 | 21/32 |
| Audit, playback-only false cut | 1/8 | 0/8 |
| Audit, word edits / reference words | 48/136 | 7/136 |
| Human read speech, single reply | 18/24 | 21/24 |
| Human read speech, cancellation during caller speech | 4/24 | 24/24 |
| Human read speech, word edits / reference words | 284/398 | 145/398 |

- The audit was run after choosing the controller. Four **new** synthetic caller clips plus one silent control were each mixed with eight new sets of room parameters. In the moving path, gain dipped before the caller started in all four trials and also in its silent control. No permanent cut followed in that control. Repeated mixes share speech and room parameters.
- The human replay uses the first 24 Hebrew FLEURS test recordings, covering 23 distinct texts. Each was mixed once, three per room across eight existing simulations. The team had used this corpus for endpoint and padding experiments. Treat these as diagnostic results. Three candidate recordings produced multiple replies, and only two transcripts matched exactly.
- A separate candidate replay kept the same capture session running through an acknowledgement and a later interruption 3.2 seconds apart. It reused the four development caller clips across six simulations. All 18 trials preserved the first acknowledgement and made the requested second action, with 3 word edits across 66 reference words.
- Overall these comparisons used 32 distinct caller recordings, including the 24 human clips. The legacy `--held` flag selects a fixture set later reused during tuning. Only `--audit` was reserved for the final comparison.

The harness uses prerecorded assistant speech, a simulated gain node, room delays, reflections, noise and nonlinear clipping. It replaces answer generation with an action recorder. A correct action measures the routing decision. Word edits are token-level Levenshtein distance after normalization. Empty and split transcripts count in the word totals. No claim about real conversations follows from synthetic room scores alone.

## Reproduce from the Site root

Use Node 24 and FFmpeg. The measured versions were 24.24.0 and 7.1.6. Keep models, optional recordings and output outside version control. The audit and isolation check use the Site's existing speech bank.

```sh
WORK="$(mktemp -d)"
node tools/prepare_speech_eval.mjs "$WORK"
TEST=tools/duplex/test_streamed_overlap.mjs
node tools/duplex/test_probe.mjs "$WORK/he"
node "$TEST" "$WORK/he" --audit > "$WORK/audit.jsonl"
```

For a baseline, check out `d0c4de1` in a separate directory and set `CONTROLLER` to that checkout's absolute `public` path for the replay command. Keep the candidate harness and speech bank fixed. The baseline predates the isolated probe.

For human replay use the official Hebrew test parquet identified in `tools/fleurs_cases.py`. Google FLEURS, Conneau et al. (2022), CC BY 4.0. The extractor checks the source digest and resamples to mono 24 kHz. The harness trims and normalizes caller levels before mixing. Human transcripts are excluded from the result.

```sh
python tools/fleurs_cases.py "$PARQUET" "$WORK/human" 24
HUMAN="$WORK/human" node "$TEST" "$WORK/he" --held > "$WORK/human.jsonl"
```

The exact paced and two-turn runs additionally require the workbench's three optional synthetic WAV fixtures. Their hashes are in `optional-fixtures.sha256`. Set `EXTRA` to the fixture directory. The output includes aggregate measurements on stderr and case records on stdout.

```sh
ROOMS=small,fan,saturated CLIPS=none,enc,neg,keys-daniel-f,clarify \
  node "$TEST" "$WORK/he" "$EXTRA" --held --paced > "$WORK/clock.jsonl"
ROOMS=small,speaker,reverb,distant,moving,fan CLIPS=neg,keys-daniel-f,clarify \
  node "$TEST" "$WORK/he" "$EXTRA" --held --duet > "$WORK/pairs.jsonl"
```
