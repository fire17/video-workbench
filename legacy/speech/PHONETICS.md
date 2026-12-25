# Hebrew address and pronunciation checks

The local speech engine can steer 64 ambiguous spellings across two addressee choices. The 53 second-person forms include pronouns, prepositional suffixes and past verbs. Eleven present forms need a second-person subject in the same phrase. The speaker's gender and the listener's gender are separate controls.

The device adapter adds vowel points to a copy of the text sent to a speech synthesizer. It leaves the original script and display intact. A browser or operating system may ignore some or all of these marks. Only use the helper on plain speech text. For example, after loading hints.js as a normal script

```js
const line = 'אני רוצה להראות לך משהו.'
const speech = new SpeechSynthesisUtterance(window.hebrewHints(line, 'f'))
speech.lang = 'he-IL'
speechSynthesis.speak(speech)
```

The listener setting affects **לך**, while **אני רוצה** stays with the existing speaker. **את כבר שותה** uses a female subject plus one optional adverb. **הוא שותה** is left alone. A user-supplied vowel mark on a word prevents this layer from rewriting that word. Previously normalized or stripped marks may already be lost upstream. For mixed-language segments, missing alignment, unknown pronunciations or incompatible cues the automatic path can abstain. In the Python engine a manual m/f setting is an authoritative request for that listener, even in a contradictory script. The browser avoids changing sentences with contradictory signals.

## Test results

These tests isolate symbolic pronunciation decisions. No voice model was downloaded for this comparison and waveform quality was not measured. The old version is Git revision `40cbea7`.

| Tests | Previous | Current |
|---|---:|---:|
| Development set, injected wrong form repaired | 4/24 | 24/24 |
| Development set, correct readings preserved | 13/16 | 16/16 |
| Reserve, injected wrong form repaired | 2/16 | 12/16 |
| Reserve, correct readings preserved | 10/12 | 12/12 |

The development set was used to tune the rules. The separate reserve was written after implementation and evaluated without adapting the lexical entries. The same developer authored both corpora. These checks deliberately overrepresent difficult and newly supported words. They do not estimate pronunciation accuracy in normal conversation. Each row gives a Hebrew sentence, zero-based target position, input and expected IPA for that position and an optional object-marker position. The test inserts alignment placeholders for unrelated words. Changing any of those positions fails the test.

The four reserve failures are the two unseen verbs רקדת and השארת, the additional vav in the full spelling מקווה and the unsupported cue את ממהרת. Address is still ambiguous without context, particularly in quotations, names and dialogue. For mixed listeners provide separate utterances. The browser and Python implementations have different guards because only one sees an existing phoneme prediction.

The Node suite passed 125 directed or protected contexts. In 10,000 seeded random nine-token strings, 4,569 received new vowel marks. All 10,000 preserved the consonants and were unchanged by a second pass. This stress test does not check linguistic correctness. The browser hints exactly reproduced 56 pre-existing hand-marked scripts. The local address adapter reproduced all 56 stored phoneme plans using the archived G2P inputs. Repeated scripts in different voices are included in that 56. Neither check proves that a device speaks the marks correctly.

## Reproduce from speech/

Use Python 3.12 and Node. With a Git clone, the following also compares against the previous implementation. Set SELECTED to the extracted kit's selected folder. The second test can also run without either flag.

```sh
python3 -B test_address.py "$SELECTED"
base=$(mktemp --suffix=.py)
git show 40cbea7:speech/address.py > "$base"
python3 -B test_inflections.py --selected "$SELECTED" --baseline "$base"
rm "$base"
```

After editing inflections.py or make_hints.py, regenerate hints.js with `python3 -B make_hints.py`. The Node test checks that the deployed helper agrees with the generator and that applying hints twice returns identical text.

The design follows the [RenikudPlus distinction between speaker and target speaker](https://huggingface.co/notmax123/RenikudPlus/blob/eb2c5428d7a9bac73276e5385ff8f7c5d0c404da/README.md). The evaluation isolates ambiguous tokens in context, informed by the [Hebrew homograph challenge](https://aclanthology.org/2020.findings-emnlp.297/). Neither published benchmark was rerun. All sentences in the two new TSV files were authored for this project.
