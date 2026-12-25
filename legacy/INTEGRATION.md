# Genie Live local engine and clients

This folder preserves the 2.1 engineering preview. The [3.2 web app](../web/) is a separate client. Running both does not redirect the web app to Python. Use the older browser interface served by `live/server.py` for the local WebSocket session. Its UI and audio worklets belong to that protocol. Keep the two browser tabs from capturing the microphone at the same time.

## Start with the samples

Run these commands from the directory containing this file. Python 3.12, Node.js 20+ and FFmpeg are sufficient for this path. The helper reads the 15-voice synthetic bank from the sibling `web/public`, checks its shape and distinct files, then copies it into ignored paths in `live/`. Pass another folder containing the same `bank.json` and `bank/` as its first argument if necessary. It refuses to overwrite different files.

```sh
node ../scripts/unpack.mjs
python3 prepare_bank.py
node portable/genie.mjs voices
node portable/test.mjs
python3 live/standalone.py studio.html
node portable/genie.mjs serve
```

Open the generated `studio.html` for offline sample playback or [inspect the portable voice list](http://127.0.0.1:8766/v1/voices). Stop the server with Ctrl+C. The [portable API and CLI](portable/README.md) select prerecorded performances and [recognize seven fixed Hebrew lines](recognizer/MATCHER.md). Arbitrary dictation and generative conversation require another engine.

## Run a local conversation

Use Linux x86-64 with AVX2, Python 3.12 and venv, curl, libseccomp2, libgomp1, libstdc++6 and a microphone-capable Chromium browser. Prepare the bank first. Allow at least 6 GB of spare disk for packages and weights. Review [model provenance](live/README.md#credits-and-model-provenance) and external terms before downloading. Default storage is under `~/.local/share/genie-live`. The installer contacts third-party package and model hosts.

```sh
unset GENIE_ENABLE_CLOUD OPENAI_API_KEY
bash live/launch.sh install
bash live/launch.sh check
bash live/launch.sh start
```

Wait for all four workers. Open [the local call interface](http://127.0.0.1:8765/) and follow the [Hebrew walkthrough](live/START-HERE.md). In a second terminal, close any active call before trying the single-session [API and CLI](live/API.md) or inspecting its [OpenAPI schema](live/openapi.json).

```sh
python3 live/genie.py status
python3 live/genie.py voices
python3 live/genie.py say 'השארתי לך הודעה. נוח לך לדבר?' --voice noa --address f --style chat --level 70 -o noa.wav
python3 live/genie.py transcribe noa.wav --stream
```

Keep both servers on trusted loopback interfaces. Neither provides multi-user authentication. The optional cloud bridge is disabled by default. Its local mock covers the request format only. Account access, compatibility, cost and audio transfer require separate review before enabling it. The historical `speech/takes.py` demo sends its listed sample texts to an external service when explicitly run.

## Native previews

Run `python3 clients/prepare.py` after the bank import. This prepares 45 samples and credits. Follow the [platform build notes](clients/README.md). The studio links now point to the local interface on port 8765. A phone's loopback address reaches the phone itself. A Linux desktop running the engine is not reachable there. Use OS speech features or the samples on mobile. A secured transport and device testing are still needed for remote live calls.

## Recheck changes without weights

Python needs NumPy and aiohttp for the local transport checks. The Hebrew scripts also invoke Node.js. Run from this folder.

```sh
set -e
(cd speech && python3 -B test_address.py && python3 -B test_inflections.py)
(cd live && python3 -B test_core.py && python3 -B test_bridge.py && python3 -B api_test.py && python3 -B api_ws_test.py)
```

The HTTP, CLI and WebSocket checks use real loopback transport with simulated workers. The Hebrew reserve set currently repairs 12 of 16 challenging cases and preserves 12 of 12 guard cases. Review the four misses even when the script exits successfully. For native checks with the GTK, Java and FFmpeg prerequisites, run the two scripts under [clients/tests](clients/tests/) as described in the build notes.

Historical performance tables describe earlier experiments. Full recognition experiments require a separate set of 84 synthetic negative clips and metadata. Other historical recipes refer to separate materials such as `selected`, `extra`, `exams` and listening mixes. Those recordings, private test reports, earlier Git history, weights, credentials and native binaries are excluded. The portable tests only need the shared bank. None of these checks establishes conversational correctness, physical echo cancellation, production readiness or parity with a commercial service.
