# Local language worker

The model runs as a CPU-only text generator. Speech recognition, playout timing and synthesis are separate. This model sees a text transcript, so it cannot hear pitch, overlapping voices, music, or hesitations excluded from that transcript. It may improvise, mistranslate or make factual errors. The speech worker should discard queued words as soon as a session is interrupted.

Use Linux x86-64 with AVX2, libseccomp2, curl and Python 3.12. The following commands assume the directory containing offline.py is on PYTHONPATH and the language-worker files are in the working directory. Set the destination to a private filesystem outside source control. Only setup needs network access.

```bash
export BRAIN_DIR="$HOME/.local/share/genie-brain"
mkdir -p "$BRAIN_DIR"
python3 -m pip install --target "$BRAIN_DIR/deps" -r brain-requirements.txt
python3 get_brain.py "$BRAIN_DIR/qwen.gguf"
python3 get_brain.py "$BRAIN_DIR/qwen.gguf" --check
export PYTHONPATH="$BRAIN_DIR/deps:${PYTHONPATH:-}"
export BRAIN_THREADS=4 OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=4
python3 test_brain.py "$BRAIN_DIR/qwen.gguf"
```

Model file size 1,280,835,840 bytes. The installer verifies the file against the revision-specific SHA-256 from Unsloth. The decoder uses Qwen3.5-2B with Q4_K_M text weights, no image projection or hidden deliberation. See the [model](https://huggingface.co/unsloth/Qwen3.5-2B-GGUF/tree/f6d5376be1edb4d416d56da11e5397a961aca8ae), [base license](https://huggingface.co/Qwen/Qwen3.5-2B/blob/main/LICENSE), [Python interface](https://github.com/abetlen/llama-cpp-python) and [engine](https://github.com/ggml-org/llama.cpp). No weights are included. The installation file pins the runtime wheel by digest.

Use a single worker process per active conversation, separate from networking, with a single consumer of the iterator. The constructor applies the Linux network filter before loading the runtime. A second consumer waits until the first call releases the lock. The service that accepts messages should validate input lengths, retain the latest corrected transcript and provide the system message itself. Never accept a user-supplied system role from a remote client. History is clipped to the most recent 24 messages and to the context budget. The default response cap is 112 generated tokens. The cap can cut off a phrase.

```python
from contextlib import closing
from threading import Event
from brain import Brain
import os

stop = Event()
model = Brain(os.path.expanduser("~/.local/share/genie-brain/qwen.gguf"))
messages = [{"role": "user", "content": "מהי בירת צרפת?"}]
try:
    with closing(model.stream(messages, cancel=stop)) as reply:
        for delta in reply:
            print(delta, end="", flush=True)
finally:
    model.close()
```

For barge-in another thread may set the event. The generator checks it at the start and between decoded increments. That allows already-running prompt evaluation to finish. Cancel the playback buffer independently. Closing an unconsumed generator in its own thread is also supported. The smoke test times from the beginning of a call through the first visible text delta and the completed reply. It also tests cancellation and a subsequent history query. Its output is not a measure of total speech latency.

## Local CPU observations

One run of the included test on the shared EPYC 9V74 virtual machine with four inference threads had a 1.789 s model load. The six replies took a median 1.078 s to their first nonempty text increment and 2.563 s to complete. Peak process memory reached 1,925 MiB. Timings reflect concurrent work on the host. Music, echo, transcription and synthesis are outside these numbers.

| Test | First text in seconds | Completed in seconds | Observation |
|---|---:|---:|---|
| Greeting | 1.051 | 2.705 | Grammatical but awkward |
| Capital of France | 1.037 | 2.055 | Correct |
| Dog story | 1.105 | 6.114 | Disjointed, unnatural wording |
| Short translation | 1.150 | 2.421 | Correct |
| Picnic at the beach | 1.006 | 5.251 | Poor item suggestions |
| Name recall after an interrupted response | 1.225 | 1.706 | Correct |

An earlier experiment with Qwen3-1.7B Q4_K_M missed the name recall and produced a malformed city name. A shorter Hebrew system prompt on the 2B model reduced first-text delay in some trials but also mixed Arabic letters into a Hebrew greeting. These were small informal checks without listener blinding or controlled load. The included model is an offline fallback. Open-ended Hebrew generation remains a significant weakness.
