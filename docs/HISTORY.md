# Version map and rollback

Use [web](../web/) for the latest browser build in this snapshot. The [2.1 kit](../legacy/INTEGRATION.md) runs separately. For a matched browser comparison, reconstruct 3.1 from this export using the procedure below.

The short IDs and historical tag names identify the source revisions used during development. They let readers reconcile older experiment notes with this release. The public repository starts a fresh history. Use its own public commit IDs to pin a checkout. The two original histories and host configuration are excluded.

## Browser milestones

| Sites source ID | Milestone | What changed |
| --- | --- | --- |
| `f7b1d9d` → `d79976a` → `c5e0025` | Studio and guided Hebrew practice | Playback, pronunciation hints, local phrase matching, microphone capture and turn boundaries. |
| `3257478` | Browser conversation foundation | Local model adapters, ASR, synthesis and duplex controller. Service worker cache r6. |
| `d0c4de1` | [3.1](../web/tools/RELEASE-3.1.md), r7 | DictaLM desktop preset, smaller mobile preset, added voice path and dialogue tests. Baseline for the overlap experiments. |
| `18cb443` | Intermediate build, r8 | Mobile DictaLM adapter, local knowledge routing, expanded echo handling and interruption tests. |
| `7ea8868` | [3.2](../web/tools/RELEASE-3.2.md), r9 | Spoken exam and fallback runs, trial UI, reference controls and timed synthetic replay. |
| `0d804bb` | 3.2 follow-up, r9 | Scoped Hebrew capital-question repair, explicit playback state at interruption and post-exposure regression records. Source of this web export. |

Cache names can repeat across changes. Record the public Git commit, model digests and test conditions for every run. [Quality protocol](QUALITY.md) distinguishes the original evaluation from later tuning on known examples.

## Reconstruct browser 3.1

Use a clean checkout of this release with LF line endings, Node 24 and Git. Run from the public repository root. The destination must be new, and its parent must exist.

```sh
node scripts/unpack.mjs
node docs/web-3.1/restore.mjs ../genie31
node ../genie31/scripts/serve.mjs
```

Open `http://127.0.0.1:8787/` and stop the server with Ctrl+C. Use a separate browser profile for each build to avoid reusing service workers, downloads and microphone settings. If 3.2 is already running on port 8787, select another port for 3.1 with the `PORT` environment variable.

The [restorer](web-3.1/restore.mjs) reads the [allowlist](web-3.1/files.sha256) and copies only those 489 web files into the new directory. It applies a [text patch](web-3.1/restore.patch) to 17 of them and verifies every resulting SHA-256 digest. All 472 remaining files come from the shared export, including one test with a revised public usage comment. The current loopback server is copied alongside the verified tree. No model weights, hosted infrastructure, credentials or private history are required for reconstruction. First use of a neural model can still require a network download. Provider calls stay disabled on the local server.

### Verify the restored tree

```sh
cd ../genie31/web
node tools/test_gateway.mjs
node tools/test_call_controller.cjs
node tools/test-dicta-cache.mjs
node tools/device/test-model.mjs public
(cd public && node ../tools/test_cache.cjs && node ../tools/test_duet.cjs)
```

These six checks passed on the reconstructed tree with Node 24.24.0. The loopback server returned the studio, r7 service worker and conversation script. The gateway uses a fake provider and generation checks include simulation. These checks leave physical microphones, real model quality, acoustic latency and hosted comparisons open.

For the [duplex experiments](../web/tools/duplex/README.md), keep the newer test harness and the same private fixture bank. Point `CONTROLLER` at the absolute path to the restored `genie31/web/public` for the baseline and the current `web/public` for the candidate. Preserve both results. Full reproduction of some trials depends on optional external fixtures.

## Earlier workbench milestones

The following labels belong to the separate workbench line. The public [legacy integration guide](../legacy/INTEGRATION.md) describes the exported 2.1 components and their dependencies. Intermediate labels are provenance markers. Only the combined kit is provided here.

| Historical tag | Source ID | Scope |
| --- | --- | --- |
| `before-hebrew-voices` | `f0682c5` | Earlier Hebrew context and sampling work, before the voice expansion. |
| `before-live` | `2411785` | Hebrew dialogue and pronunciation examples before live conversation work. |
| `Genie-Hebrew-21` | `cd4437d` | Addressee and speaker handling, pronunciation cases. |
| `Genie-API-22` | `9f20f6b` | Loopback API, streaming CLI and contract checks. |
| `Genie-Native-23` | `9d73145` | Client sources for iPhone, macOS, Android, Windows and Linux. Device certification remains open. |
| `Genie-Matcher-24` | `946fe8b` | Recognition for seven guided Hebrew lines. |
| `Genie-Portable-25` | `05eaf1c` | Portable Node CLI and sample API. |
| `Genie-Stream-26` | `9f3f71a` | WebAssembly acceleration and streaming turn checks for guided practice. |
| `Genie-Live-2.1` | `6519679` | Combined engineering preview and smoke checks. |

For future releases, keep the last verified public commit, the exact model and fixture digests, and the evidence that justified promotion. Archive authorized inputs privately. Recheck rollback in a clean directory before replacing a release.
