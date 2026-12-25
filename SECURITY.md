# Publication and security boundaries

This repository contains the shareable project snapshot. The session record includes the user's requests, selected reply excerpts and clearly marked summaries where verbatim replies were unavailable. The standalone ZIP contains the same readable sources plus approved synthetic samples and runtime assets. It excludes Git metadata, host-specific authentication, deployment configuration, private addresses, source footage, human audio, private logs, model caches, weights and secrets. Some historical experiments require separately licensed inputs. The source video is intentionally absent.

Keep the server on loopback. It exposes only the studio page, public assets and an inactive cloud capability response. The optional [gateway source](web/worker/voice.mjs) is supplied for inspection and mock testing. Only use it behind a trusted identity boundary that removes and replaces inbound identity headers. Never trust a client-supplied identity header. Require authorization, secret management, budget controls and consent to send audio to a provider. Do not put keys in JavaScript or Git.

Review download origins and model terms before activation. A browser or operating system speech service may process audio remotely. The local neural path downloads model files and performs inference locally. Keep real microphone captures, echo references, datasets, logs and issue reproductions with personal information in private storage. Use synthetic prompts for public reports. Validate a clean export and separately test restoring authorized private backups before replacing a release.

## Credits

- [Streaming Hebrew Zipformer, Sherpaw, sherpa-onnx and ONNX Runtime](web/public/asr/CREDITS.txt)
- [Piper Noa, ReNikud and ONNX Runtime Web](web/public/tts/CREDITS.txt)
- [BlueV3, RenikudPlus and derived decoder](web/public/vendor/blue/CREDITS.txt), [OpenRAIL-M conditions](web/public/vendor/blue/OpenRAIL-M.txt), [speaker style attribution](legacy/clients/CREDITS.txt)
- [DictaLM and wllama](web/public/dicta/CREDITS.txt), [CPU fallback](web/public/cpu/CREDITS.txt), [WebLLM and Qwen](web/public/vendor/webllm/CREDITS.txt)

Voice samples are synthetic. Their timing, phrasing or conditioning may have been modified. They do not represent endorsements by real speakers. Retain the accompanying licenses, attribution and notices with redistributions. Third-party terms remain in force. This snapshot does not assign a new license to the original project.
