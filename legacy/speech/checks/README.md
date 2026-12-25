# Hebrew and English listening checks

These 30 original paired prompts include 18 development cases and 12 reserved cases. Each row has raw input, a written spoken target and a listener cue in both languages. The targets capture intended meaning and expansions. They are neither phonetic transcriptions nor the only acceptable spoken forms. Capital letters highlight stressed syllables in selected Hebrew cues. Modern Israeli Hebrew admits regional and conversational variants. Have native listeners review the targets before treating any as hard acceptance criteria.

## Quick cycle

1. Run `python3 bench.py check` to check text integrity. Select one development failure and change one thing. Log model revision, configuration, seed, voice, input mode, CPU time, first audio latency, peak memory and real-time factor (elapsed synthesis seconds divided by output seconds).
2. Render the raw inputs into two folders, one for the baseline and one for the candidate. Each folder should contain `he-01.wav` through `he-18.wav` and matching English files named `en-01.wav` through `en-18.wav`. Use a supported voice in each language, keeping it fixed across systems. Use matched playback loudness, channels, sample rate and integer PCM format. Keep original levels separately for clipping checks. Use the spoken targets as a second diagnostic run to isolate number and abbreviation handling. Do not feed the cues into synthesis.
3. Run `python3 bench.py blind baseline candidate round1 --seed 703`. Add `--lang he` for Hebrew alone. Give each listener only a copy of the panel folder. Hide the key and source folders. Make listeners hear the clips first, then show prompts and pronunciation cues for a second pass. For independent orders, repeat the command with new output directories and seeds, and score each panel with its own key.
4. Listeners fill every numeric cell in ratings.tsv, preserving file names and tab separators. For multiple copies of one panel run `python3 bench.py score round1/private-key.tsv alice.tsv ben.tsv`. The script averages listener ratings within each prompt and then computes paired differences. Different randomizations must be scored separately. Never pool repeated ballots from the same listener as independent raters.
5. Inspect every new critical failure. Retain a change only when it improves the target dimension without meaningful regression in other dimensions, latency or English controls. Repeat on new development prompts when gains stall. Use `--split reserve` only after freezing the candidate and use fresh held-out cases if you subsequently tune to failures there.

## Rating sheet

Use 1 for unusable, 3 for intelligible with distracting flaws, and 5 for excellent. Use 2 and 4 between anchors.

| Field | Listen for |
| --- | --- |
| pronunciation | Intended words, vowels, lexical stress, gender, numeric values and names |
| naturalness | Would a native speaker actually sound like this? |
| prosody | Phrase breaks, contrast, questions, emotion and rhythm |
| cleanliness | Clicks, buzzing, distortion, clipped endings and breath noise |
| consistency | Stable vocal identity and energy across the utterance |
| critical | Enter 1 for a wrong value, meaning change, missing phrase, unintelligibility or severe artifact. Otherwise enter 0 |
| notes | Record the exact word or timestamp and likely cause |

Higher scores are better except for the critical flag, reported as a fraction. The English pairs match intent and are controls for regressions. They do not always share the same linguistic challenge. This small diagnostic set cannot establish language superiority or full coverage. A broader claim requires independent, previously unseen material, a calibrated bilingual panel, balanced genres and voices, and uncertainty estimates across speakers, listeners and prompts.
