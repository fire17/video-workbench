# Genie Live · Native clients

## בחירת יישום

בכל יישום אפשר לבחור קול, להזיז את מחוון ההבעה ולהאזין ללא רשת לאותו משפט ב־15 קולות ובשלוש דרגות הבעה. לחצו שוב על הדוגמה אחרי שינוי ההגדרה. כפתור ההקראה של Genie מעביר את הטקסט לשרת במכשיר עצמו. בכפתור פתיחת האתר לא נשלח הטקסט.

ב־Apple, ב־Android וב־Windows אפשר גם להכתיב ולהקריא טקסט בעזרת מערכת ההפעלה. בחרו בשפת המכשיר עברית או אנגלית. אם אי אפשר להכתיב בעברית, בדקו אם מערכת ההפעלה מספקת מנוע זיהוי מתאים. הכתבה ושירותי קול של המערכת עשויים להשתמש ברשת. ב־Linux ההכתבה, ההקראה והמענה הטקסטואלי פועלים מול שרת Genie המקומי. ביישום זה אפשר להקליט עד 24 שניות וללחוץ על ״סיום ותמלול״. ״עצירה וביטול״ מבטל את הפעולה הנוכחית.

אלה יישומי מקור לבדיקות. הם מיועדים להכתבה, האזנה והקראה לפי פעולה. לשיחה רציפה בדיבור ובהאזנה במקביל הפעילו את יישום הדפדפן של השרת המקומי. לא בוצעו בדיקות התקנה במכשירים פיזיים.

## Common build preparation

These projects use native controls. The 15 Genie voices have three complete sample performances each. Slider bands are 0–27, 28–73 and 74–100. The OS reader uses the device's selected language, changing rate and where available pitch. Full Genie reads use the local engine's per-phrase dynamic direction with the selected voice and level. Each native client exposes stop and clipboard controls.

If NativeAssets is missing, run the following command in the clients folder after importing the samples as described in [INTEGRATION.md](../INTEGRATION.md).

```bash
python3 prepare.py
```

To use a separate source tree run `python3 prepare.py --live /path/to/genie/live`. Keep the generated NativeAssets folder outside Git. It contains the licensed voice preview files and credits. Use the repository root's live launch instructions for the optional CPU service. The per-action API accepts a single active job, so close any running duplex sessions before submitting jobs.

The dedicated Genie read button posts the current text, voice, intensity and dynamic switch only to the loopback endpoint at `http://127.0.0.1:8765/v1/audio/speech`. Linux also posts microphone capture for transcription and text for chat to that server. A phone cannot reach a computer through its own loopback address. On a phone, the extra Genie read button needs an existing trusted local port forward. There is no automatic discovery, remote server, embedded 3 GB model, or paid account dependency. Keep the model server on loopback. Do not expose it to the LAN. Use only a trusted single-user computer.

### iPhone and Mac

Open Apple/Genie.xcodeproj in Xcode. Choose a team and unique bundle identifier for a device build. Select My Mac or a connected iPhone and Run. Deployment targets are iOS 16 and macOS 13. The SwiftUI app uses AVFoundation, Speech and a sandboxed macOS target. It requests microphone and speech permissions on the dictation action. Dictation opts into on-device recognition when supported. An Apple developer profile and device testing are needed for distribution.

### Android

Open Android in Android Studio with JDK 17, Gradle 8.11.1 and SDK 35 installed. The project targets Android API 35 with minimum API 26. Build with `gradle :app:assembleDebug` or select Run. Grant microphone permission for dictation. The default Android speech services must support the selected language. For a development phone connected to a trusted computer already running Genie, `adb reverse tcp:8765 tcp:8765` maps phone loopback to that computer. Remove it after testing with `adb reverse --remove tcp:8765`. The player uses a temporary WAV file in app cache during local Genie playback, deleting it on stop or completion. A force quit may leave a cache file.

### Windows

Use Windows with Visual Studio 2022, the .NET desktop workload and .NET Framework 4.8 targeting pack. Open Windows/Genie.csproj and run, or build from a Developer Command Prompt with `msbuild Windows\Genie.csproj /restore /p:Configuration=Release`. The WPF client uses System.Speech, which can only see compatible installed recognizers and voices. Unsupported locales show a message. Windows voice typing via Win + H can also input text when installed. For the optional API, the Linux engine may run in WSL2 if localhost forwarding is enabled. This route needs a device test.

### Linux

Use a graphical Linux session with Python 3, PyGObject, GTK 3, FFmpeg, ffplay and PulseAudio or PipeWire's Pulse compatibility service. On Debian the relevant packages are python3-gi, gir1.2-gtk-3.0 and ffmpeg. From clients run `/usr/bin/python3 Linux/studio.py`. The GTK application uses the loopback API to stream text deltas and transcription revisions once the microphone segment is submitted. It handles one question at a time and replaces the written prompt with the answer. Browser and desktop clients keep independent sessions.

## Verification boundaries

From clients run `/usr/bin/python3 -B tests/check.py` with the Linux prerequisites and a Java 21 runtime including the jdk.compiler module. Tests parse both Java syntax trees and compile the isolated Android delivery helper, check all 101 intensity settings plus two Hebrew transcript joins, inspect XML, XAML, plist and PBX references, import GTK, exercise PCM conversion and NDJSON response handling against a local stub, and decode 45 audio files with FFmpeg. These checks cannot establish native SDK compatibility, dynamic permissions, audible playback, recognizer quality, or successful installation. No binaries are signed.

For each release, test permission denial and recovery, device language availability, RTL editing, other audio playing, unplugging headphones, stopping during HTTP playback and repeated background/resume. Exercise each endpoint with and without the engine running. Measure actual microphone latency separately from synthetic checks. Credits are in CREDITS.txt and included in each prepared sampler.

After preparing the sampler files, run `/usr/bin/python3 -B tests/headless.py` on Linux with FFplay, PyGObject, GTK 3, python3-cairo and python3-gi-cairo. This checks Hebrew text shaping with Pango, programmatic play and stop and subprocess cleanup using a dummy SDL audio driver. The window controls are stand-ins. Three real clips are decoded and a fourth is stopped. The test does not validate a physical output device or a window manager.
