# Hebrew fallback check on frozen Exam C

## Replay

The frozen clean condition contains 28 synthetic spoken turns in six independent groups. The first-pass lookup resolved 7 of 20 factual questions. This replay passes every unanswered ASR transcript to DictaLM 3.0 1.7B Instruct Q4_K_M, including one setup turn, 13 remaining factual questions and five open requests. It retains ASR mistakes, the model's previous replies and the original local lookup replies. The dialogue starts fresh at each group boundary. Only the ASR input and conversational history enter the prompt. Gold text and labels stay in the evaluation log.

From the site root, use Node 24 and a local copy of the same model used by the desktop adapter.

```sh
node tools/lm/replay.mjs "$GGUF" public/dicta/cpu-model.mjs tools/exam/scores.json --threads > q4-repeat.jsonl
node tools/lm/score.mjs q4-repeat.jsonl
```

The local harness uses Node worker threads in place of browser workers and a local file in place of browser storage. The deployed Wllama WASM engine performs generation. Three threads need JSPI, SharedArrayBuffer and at least six visible CPUs. Omit `--threads` to run the single-thread path. Timing starts just before each generation call and ends when the first text delta or final answer arrives. The timings exclude microphone capture, recognition, speech generation and playback. All samples ran once on a shared CPU. They cannot predict handset performance or prove duplex audio quality.

## Pinned inputs

| Input | SHA-256 |
| --- | --- |
| Q4_K_M GGUF | `90df40343ae348b49f7429c2ff5da6aa0aa2a2d56c359c625f3cbc37f897396c` |
| Frozen scores | `37c6016d15d79b1d625ff55a52185a55eb76c35fd51f3e4cd16ca9f8177eec72` |
| CPU adapter used in this run | `d0790d99151f3cacdfe4dbce9f607ff2bb2caeb1ce5c1f32d5370cd8a5e66d13` |
| JSPI WASM | `4479bbad00e1d88b434c846313ceac3e47b4fb96107e691546e78ea3d99f62f5` |

## Findings

The frozen lookup handled seven factual questions. The model supplied a target alias for six of the other thirteen, bringing the combined count to 13/20. One alias hit needs qualification. The answer to c09 includes NZD but then brings Australia into a question about New Zealand. A stricter review accepting only unambiguous replies gives 12/20. The score applies to this frozen experiment. Later routing changes require a fresh run.

| Cases | Evidence |
| --- | --- |
| c03, c04, c06 | The recognizer dropped the city from the recall question. The model missed Holon, remembered Tamar and updated her name to Yael. |
| c07–c09 | The model called Sydney the Australian capital, then discussed tourism when asked about New Zealand. The next answer included NZD but confused the context. |
| c16, c17 | ASR returned “פריד מזה ארבע” after the result 54. The model invented a person named Farid with five items. Its next answer halved that invented quantity. |
| c18, c19 | The model said one quarter exceeds one third. It correctly subtracted three shekels from ten. |
| c22–c24 | ASR returned “לבע שעה” for “רבע שעה”. The model replied 24. It correctly calculated 10 AM and named three sides for a triangle. |

### Five open requests

These are qualitative observations. The factual score excludes these requests. None of the five supplied a complete and reliable response to the intended task.

| Request | Review |
| --- | --- |
| c10, two meanings of בירה | Repeated a drink description and gave neither “beer” nor “capital”. |
| c25, crescent Moon | Referred to different colors, missing the changing view of the Sun-lit portion. |
| c26, robot name | ASR merged שם מצחיק into שמצחיק. The reply was an analogy about a meteor, with no name. |
| c27, short apology | ASR changed בקצרה into בקצבה. The model produced an unfinished template with invented excuses. |
| c28, fact and opinion | Started a distinction but treated the shape of Earth as opinion and cut off the example. |

### Latency

The 18 generated questions exclude the setup turn. Nearest-rank p50 and p95 for first text were 2,304 and 5,250 ms. For complete responses they were 6,207 and 13,058 ms. With only 18 samples, p95 is the maximum observed. Loading verified local model bytes took 24,229 ms and the initial prompt warm-up took another 7,063 ms.

The original inputs, exact prompt, raw outputs, timings and scripted tool replies are preserved in `q4-clean.jsonl`. Running `node tools/lm/score.mjs` reads this saved replay. Automatic scoring checks whole aliases and two common negation forms. Human inspection is still needed for contradictions.
