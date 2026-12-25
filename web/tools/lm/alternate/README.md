# Native screening of language model alternatives

The tests use standalone requests without conversation history. Two Japan phrasings are followed by the five open requests from the clean ASR track in frozen Exam C, including recognition errors. The corresponding full conversation is a separate experiment under `tools/lm/`. The prompts, exact input strings, output strings, completion status, model file names, release revisions, byte sizes and SHA-256 digests are in `results.json`.

Run from the site root with Python 3.11 or newer, a local copy of llama-server b13712 and a verified GGUF from the model list.

```sh
python tools/lm/alternate/screen.py "$LLAMA_SERVER" "$GGUF" tools/exam/scores.json > hebrew-system.jsonl
python tools/lm/alternate/screen.py "$LLAMA_SERVER" "$GGUF" tools/exam/scores.json --english > english-system.jsonl
```

The native server is started locally with downloads, web UI, vision and thinking disabled. Sampling uses temperature 0.25, seed 100, a 64-token response limit and a 1,024-token context. Each cell is a single sample on a shared CPU. Times describe isolated text generation. The measurements exclude the model download, setup, speech recognition and playback.

## Review

The original Dicta Q4 answered both Japan questions correctly under all three system prompts. The brief Hebrew instruction gave a usable spoken apology for c27. Neither prompt language resolved both meanings of בירה, and a correct crescent Moon explanation was still missing.

Qwen3.5-2B Q4_K_M passed five of six Japan prompts. On the colloquial form under the production instruction it denied that Japan has a single capital. Its answer to the Moon question called the Moon a star and introduced a shoe analogy. In another prompt it offered the caller a choice between two identical transcriptions. This run gives no evidence to replace Dicta Q4 with the 2B model.


Qwen3.5-4B required a more heavily quantized file to stay within the same download budget. With the production prompt it included “Tokyo” in parentheses but gave two different, incorrect Hebrew spellings. On the question about the Moon it repeated a nonsensical phrase until the length limit. That behavior matters in speech, where the listener may hear only the first transliteration.

The automatic verification script counts exact Hebrew mentions of טוקיו, separately from manual review of transliterations. Run it with `python tools/lm/alternate/verify.py`. Its length-stop counts refer only to open answers. A completed answer can still be incorrect. The two alternative models use different sizes and quantizers, so this comparison cannot isolate the effect of either factor.

## Native measurements

| GGUF | Exact Hebrew Tokyo mentions | Open replies at length limit | Median first text, ms | Median full reply, ms |
| --- | ---: | ---: | ---: | ---: |
| dictalm-1.7b-q4km.gguf | 6/6 | 1/15 | 453 | 2488 |
| Qwen3.5-2B-Q4_K_M.gguf | 5/6 | 5/15 | 507 | 3527 |
| Qwen3.5-4B-UD-IQ2_XXS.gguf | 2/6 | 7/15 | 2045 | 9465 |

The two time columns summarize the 15 open requests per model. The automatic check counts exact character strings. Manual review checks meaning. For example, Tokyo in Latin spelling receives no exact Hebrew match, even when it identifies the right city. Different system prompts and shared load also affect latency.
