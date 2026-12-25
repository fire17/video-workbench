# Genie Live · engineering handoff

The user wants to speak naturally in Hebrew, hear a quick and correct answer, interrupt it, and continue from the right place. A fast transcript followed by a long silence failed that test. Make the **first useful sound and the next conversational turn** the primary experience under study. Preserve English quality and measure Hebrew independently.

“1,000×” is the research ambition. Give it a denominator for each claim. For a fixed workload and equal quality, report baseline CPU seconds divided by candidate CPU seconds, or false cuts per hour under identical exposure. Publish both numbers, hours, hardware and uncertainty. A zero observed failure count only bounds the failure rate. Never multiply unrelated gains or fold pronunciation, safety, cost and correctness into one score.

## Evidence inherited from the project

These are historical observations. Recheck them on each release. The web path uses Hebrew Zipformer recognition, local tools or DictaLM generation, then separate synthesis. It can listen during playback. Native speech-to-speech equivalence and superiority to the requested “Live 1.1” reference remain unproven.

| Test and scope | Recorded result | Interpretation |
| --- | --- | --- |
| [Exam C first pass](../web/tools/exam/REPEAT.md), six groups, 28 turns | 7/20 facts by tool on clean synthetic ASR, 10/20 on gold text. Five open requests, three setup turns. | Routing and ASR both matter. The exam excluded answer audio. |
| [Frozen Q4 replay](../web/tools/lm/README.md) | 13/20 including alias hits, 12/20 unambiguous. Manual review found 0/5 complete, reliable open replies. | The New Zealand currency answer mixed up countries. Score meaning and follow-ups. |
| [Exposed rerun](../web/tools/RELEASE-3.2.md) | Tools alone reached 16/20 clean and 19/20 narrowband. A compressed Japan question failed before a constrained re-decode recovered Tokyo. | These cases are permanent regression tests. They cannot establish new generalization. |
| [Paced overlap](../web/tools/duplex/README.md), nine synthetic interruptions | Median cancellation 2,254 → 1,076 ms. Cancellation during caller speech 0/9 → 7/9. Three acknowledgements and three playback-only controls per build. | A gain command at median 119 ms measures an earlier event. Hardware output remained unmeasured. |
| Accelerated replay of 24 human read clips with simulated echo | 284 → 145 word edits per 398 reference words. Candidate had 21/24 single replies. | Remaining 36.4% word error rate warrants work. This excludes real room acoustics and spontaneous conversations. |
| [Six-input demonstration](../web/tools/RELEASE-3.2.md) | Five first outputs at 890, 1070, 1005, 974 and 1088 ms. Gain reduced by command at 100 ms, cancellation at 660 ms. | One synthetic tool-only run. Reference controls were tested with mocks. No paid reference comparison took place. |

## Preserve these behaviors

| Dimension | Reproducible test and failure signal |
| --- | --- |
| Knowledge and reasoning | Ask “מה עיר הבירה של יפן?” Expect טוקיו. Follow with “ושל אוסטרליה?” Expect קנברה. Contrast “אפשר בירה קרה?” Check repairs, names, arithmetic, invented premises and open explanations. Run gold text, ASR replay and full microphone audio separately. Score complete correct turns, inappropriate confidence, useful clarification, false tool interception and follow-up consistency. Break down by tool, model and fallback. |
| Hebrew phonetics | Cross speaker and addressee independently. Read “אני רוצה להראות לך משהו” with רוֹצֶה / רוֹצָה and לְךָ / לָךְ in all four combinations. Add שלך, איתך, verbs, mixed English, dates, quantities, fully pointed overrides, conflicting cues and unknown addressees. Preserve the original caption. Score heard vowels and stress with native listeners. Record abstention and mistaken rewrites separately. |
| Voices and emotion | Test each voice with identical new text at minimum, midpoint, maximum and adaptive expression. Include a neutral instruction, a story that builds then settles, and an abrupt mid-phrase change. Time the first heard change and next phrase separately. Rate naturalness, accent, intelligibility, speaker identity and appropriate emotion independently from emotional intensity. Separate recorded lines from freely generated speech. |
| Recognition and captions | Keep raw and normalized word error rates, character error rate, dropped, merged and split turns, first stable interim time, finalization lag and caption-to-playback skew. Freeze Hebrew normalization before testing. Include accents, fillers, corrections, hesitations and code-switching. Flag captions or memory that include cancelled, unheard text. |
| Concurrent speech and listening | Log microphone frame sequence while output is live. Interrupt with “רגע, תעצרי” and a replacement question. Contrast “כן, אני איתך”, a pause mid-clause, near silence, echo alone, music alone and another speaker. Count missed interruptions, false permanent cuts, reversible dips, lost first syllables, self-replies and duplicate replies. Check the resumed answer. Loudness alone cannot establish intent. |
| Delivery and reliability | Test web, installed PWA and WebAssembly with single and multiple workers, cold and warm cache, reload, offline startup, cache eviction, model digest mismatch and interrupted download. Track download bytes, peak memory, CPU, battery use, crashes and recovery. Verify bidirectional text, keyboard access, screen reader labels, visible microphone state, mute and erase. |
| Platform parity | Separately build, install and exercise native iPhone, Android, macOS, Windows and Linux clients on named hardware. Test permission denial, audio route changes, backgrounding, headset removal and a 30-minute call. Record pass, fail or untested per feature and device. Distinguish the older studio, limited phrase matcher and live engine. |
| API, CLI and privacy | Replay the same turns through each supported interface. Assert event order, partial and final transcripts, cancellation, backpressure, disconnect, clean exit and no stale audio on reconnect. Verify local mode with network blocked after provisioning. Keep local services loopback-only. Check deletion of cached data and session history. Require explicit consent for hosted processing. |

## Run an experiment

1. **Freeze the contract.** Register one hypothesis, changed component, target metric, tolerances and stopping rule. Pin build IDs, model digests, prompt, voice, worker count, dataset and grader revisions. Keep private inputs, consent records, credentials, URLs, traces and recordings outside Git. Save each reversible change with a separate commit and verified remote checkpoint.
2. **Separate development and evaluation.** Reserve new speakers, room captures, wording, entities and dialogue chains. Lock labels away from the runtime. Run both frozen builds on the unseen set before inspecting either output. Once reviewed, retire that set to regression. Preserve every failed run, including timeouts. Reload context at group boundaries only.
3. **Pair conditions.** For each device and route, counterbalance build order and repeat each scenario three times with fixed seeds. Separate cold from warm. Test headphones and physical speakers at 25%, 60% and 90% device volume in quiet and reverberant rooms. Log actual measured levels and distance. Use cleared background audio at +10 and 0 dB speech-to-background ratio. Test echo only, music only, then both with a caller. Use a calibrated playback rig at safe levels.
4. **Measure the entire path.** Align input and output to one monotonic clock with a synchronization pulse. Mark speech onset, end, first interim, final, route, first generated delta, synthesis start, first rendered frame, first meaningful audible answer and last audible cancelled sample. Use an independent physical reference recording for acoustic claims. Exclude fillers from answer onset. Report end-of-user-speech to useful audio, interruption onset to duck, cancel and audible silence separately. Report p50/p95, sample counts, overlaps, timeouts and scheduling skew. Keep signal-clock replay, wall time and physical measurements separate.
5. **Judge blind.** Randomize paired playback at matched loudness. Use three independent native speakers per pair, allow ties, score naturalness and expression on separate 1–5 scales and adjudicate factual disagreements. For a hosted reference record the exact accessible model ID, version, route, settings and budget. With authorization, run identical prerecorded inputs and a separate adaptive turn-taking test on each system. Keep the judge independent. Mark unavailable comparisons untested.
6. **Decide and repeat.** Report paired differences with 95% intervals from 10,000 bootstrap samples resampling speakers or dialogue groups, retaining their repeats together. Small pilot sets are descriptive. Require the target improvement and each prespecified guardrail, including English and Hebrew separately. Block privacy leaks, self-reply loops and stale speech. If evidence is weak, collect fresh cases. Preserve the previous release for rollback. After three consecutive inconclusive or losing iterations on one hypothesis, document the failures and move to the next measured bottleneck.

## Quick checks

From the repository root, these smoke checks need Node 24 and Python 3. They exercise logic only. Model-backed tests and optional fixture requirements are documented in [Hebrew audio](../web/tools/HEBREW-AUDIO.md) and the evidence links above.

```sh
set -e
(cd web && node tools/test_session.cjs && node tools/test_call_controller.cjs && node tools/test-stream-cut.mjs)
python3 -B docs/test_compare.py
python3 -B docs/compare.py "$BASELINE_JSON" "$CANDIDATE_JSON"
```

The last command takes two private JSON files, one condition per comparison. Use a shared condition identifier derived from the frozen protocol, fixture list, hardware, clock and route. The build ID identifies the changed system. Mark exposure as `unseen` or `regression`. The following values illustrate the format only.

```json
{
  "build": "example-a",
  "condition": "example-device-quiet-warm-v1",
  "exposure": "regression",
  "trials": [
    {"id": "a1", "kind": "answer", "ok": true, "ms": 930},
    {"id": "b1", "kind": "cut", "ok": false, "ms": null},
    {"id": "c1", "kind": "ignore", "ok": true, "ms": null}
  ]
}
```

Use unique IDs including the repetition index. An answer must be correct and audible. A cut requires playback active at onset, successful interruption and no stale resumption. A control passes when the agent avoids a false cut or self-reply throughout the window. Use a 10-second deadline and mark failures with null latency. Rerun invalid setups and log their frequency separately.

[compare.py](compare.py) reports baseline then candidate by task, penalizes failed timed trials at 10,000 ms and uses nearest-rank quantiles. Exit 1 flags any newly failed case or worse penalized p50/p95. Exit 2 rejects invalid or unmatched inputs. Exit 0 clears this narrow deterministic check only. Independent grading, raw latency distributions, holdout integrity and physical device tests remain essential.
