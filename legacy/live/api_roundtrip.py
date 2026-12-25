"""Opt-in local model test. Run against a started Genie Live server, with its browser tab closed."""
import argparse
import io
import json
from pathlib import Path
import subprocess
import sys
import tempfile
from time import perf_counter
import wave

def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('--port', type=int, default=8765)
    args=p.parse_args()
    cli=[sys.executable,'-B',str(Path(__file__).with_name('genie.py')),'--port',str(args.port)]
    def run(*command, stdin=None):
        return subprocess.run(cli+list(command),input=stdin,stdout=subprocess.PIPE,
                              check=True,timeout=170).stdout
    health=json.loads(run('status'))
    if not health['ready'] or health['busy']:
        raise SystemExit('Engine offline or busy')
    voices=json.loads(run('voices'))['voices']
    assert len(voices)>=15
    start=perf_counter()
    wav=run('say','שלום, איזה יום יפה היום.','--voice','noa','--style','chat','-o','-')
    render_s=perf_counter()-start
    with wave.open(io.BytesIO(wav),'rb') as stream:
        duration=stream.getnframes()/stream.getframerate()
        assert .25<duration<24
    start=perf_counter()
    events=[json.loads(line) for line in run('transcribe','-','--stream',stdin=wav).splitlines()]
    transcribe_s=perf_counter()-start
    assert events[-1]['type']=='final' and events[-1]['text'].strip()
    answer=[json.loads(line) for line in run('ask','מה שלומך?','--stream').splitlines()]
    assert answer[-1]['type']=='final' and answer[-1]['text'].strip()
    assert answer[-1]['text']==''.join(e['text'] for e in answer[:-1])
    with tempfile.TemporaryDirectory() as tmp:
        output=Path(tmp)/'answer.wav'
        log=[json.loads(line) for line in run('talk','איך עבר עליך היום?','--events','-o',str(output)).splitlines()]
        assert log[-1]['type']=='generated' and log[-1]['count']>0
        with wave.open(str(output),'rb') as w:
            spoken=w.getnframes()/w.getframerate()
    print(json.dumps(dict(voices=len(voices),render_s=round(render_s,3),audio_s=round(duration,3),
                          recognition_s=round(transcribe_s,3),partial_events=len(events)-1,
                          transcript=events[-1]['text'],answer_s=round(spoken,3)),ensure_ascii=False))


if __name__=='__main__':
    main()
