"""Extract the first N published test recordings locally. Do not commit the WAVs or transcripts.
Data: FLEURS, Conneau et al., 2022, Google. Hebrew subset. CC BY 4.0.
https://huggingface.co/datasets/google/fleurs/tree/70bb2e84b976b7e960aa89f1c648e09c59f894dd/parquet-data/he_il
https://creativecommons.org/licenses/by/4.0/
Relative to the official test-00000-of-00001.parquet, resample to 24 kHz mono float.
No credential or network access. Requires Python 3.11+, pyarrow and FFmpeg.
python tools/fleurs_cases.py /path/to/test-00000-of-00001.parquet /tmp/he-private 24
"""
import pathlib,sys,hashlib,subprocess,json
import pyarrow.parquet as pq
source=pathlib.Path(sys.argv[1])
out=pathlib.Path(sys.argv[2])
n=int(sys.argv[3])
out.mkdir(parents=True,exist_ok=True)
with source.open('rb') as f:
    assert hashlib.file_digest(f,'sha256').hexdigest()=='a02a744c016aa48289cfc50368e88ed3762df12ccfb330a3b53668db718fdace'
dataset=pq.ParquetFile(source)
assert 1<=n<=dataset.metadata.num_rows
cases=[]
for batch in dataset.iter_batches(batch_size=8,columns=['transcription','audio']):
    for row in batch.to_pylist():
        key=f'he-{len(cases):04d}'
        data=subprocess.run(['ffmpeg','-nostdin','-v','error','-i','pipe:0','-ac','1','-ar','24000','-f','f32le','pipe:1'],check=True,input=row['audio']['bytes'],stdout=subprocess.PIPE).stdout
        (out/f'{key}.f32').write_bytes(data)
        cases.append([key,'human',row['transcription'],'',None])
        if len(cases)==n:break
    if len(cases)==n:break
(out/'corpus.json').write_text(json.dumps(cases,ensure_ascii=False))
print('Extracted',len(cases),'recordings; local only')
