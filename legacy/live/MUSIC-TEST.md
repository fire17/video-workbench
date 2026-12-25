# Acoustic stress test with an instrumental background

Reusing the same frozen filter and speech assets, this test mixes one authorized original 18-second instrumental with generated speech, outside speakers and simulated echo paths. Audio is never embedded in the code or report. No music was used to train or modify either detector. Provide the same private recording for the same results or your own PCM WAV for a new test.

Set PACK to the Hebrew voice kit's extracted selected/ directory. Set TRACK to an authorized instrumental PCM WAV and VAD to the Silero model. The second test requires the project's offline ear module and its runtime environment. Use the app's existing Python environment with SciPy and the speech and live folders on PYTHONPATH.

```sh
python3 -B music.py "$PACK" "$TRACK" --output local.json
python3 -B music.py "$PACK" "$TRACK" --silero "$VAD" --output filtered.json
```

The first invocation measures candidate events from the embedded acoustic model. The second uses those same mixtures, with the JS filter's actual continuous PCM output resampled to 16 kHz via SciPy. Silero receives 512-sample blocks with state reset per trial. An event occurs on onset of four or more scores over 0.60 in the last six blocks. This tests a separate downstream detector. It does not require an earlier local event. Onsets are measured relative to speech insertion in the waveform, to the end of the qualifying detector block. Processing, buffering, networking and playback latencies are outside this measurement.

Each of eight near-end recordings forms a positive/negative pair at each of three speech-to-music ratios and two echo conditions. The same simulated assistant playback reference is active even when no echo reaches the mic. Music is independent of this reference. Levels are matched by RMS over the near speech interval. In each negative trial only the near-end source is absent. Eight partly overlapping music excerpts and six conditions make 48 negative and 48 positive trials of 4.5 seconds each. The samples do not constitute 96 independent rooms or musical selections.

| Condition | Local negative trials with any trigger | Local candidate within 800 ms | After filter and Silero, negative triggers | After filter and Silero, onsets in 800 ms | Median detected Silero onset |
|---|---:|---:|---:|---:|---:|
| Music, +12 dB speech | 5/8 | 7/8 | 0/8 | 8/8 | 192 ms |
| Music, equal RMS | 7/8 | 7/8 | 0/8 | 8/8 | 188 ms |
| Music, −6 dB speech | 7/8 | 4/8 | 0/8 | 8/8 | 306 ms |
| Music and echo, +12 dB speech | 2/8 | 7/8 | 0/8 | 8/8 | 246 ms |
| Music and echo, equal RMS | 3/8 | 8/8 | 0/8 | 8/8 | 278 ms |
| Music and echo, −6 dB speech | 6/8 | 5/8 | 0/8 | 6/8 | 532 ms |

The first detector alone is unreliable under music. It fired in 30/48 negative trials and early in 20/48 positive trials. It also produced 38/48 in-window candidates, of which 35 had no overlapping negative-trial trigger in the corresponding onset window. Silero on the continuous output triggered within 800 ms on 46/48 positive trials with no early triggers and none in 48 negatives. The two late or missed onsets were both at −6 dB with echo. No inference can be made about arbitrary songs, intelligible lyrics, interruption intent, server-side language understanding, device echo cancellation or real-world safety of automatic turn cancellation.

### Shipped resampler

With the additional `--live` flag on the second command the script uses convert.py, exactly as in the server. The 48 negative trials produced no onsets. 47/48 speech insertions produced an onset within 800 ms, with median 236 ms and 95th percentile 558 ms among the 47. The missing in-window event was at −6 dB with echo. See exams/music_live.json. The same controlled conditions and limitations apply.
