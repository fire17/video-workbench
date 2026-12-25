"""Check the structure and comparable inputs of the saved independent language model screen."""
from pathlib import Path
import json
data=json.loads(Path(__file__).with_name('results.json').read_text())
answers=[run['answers'] for run in data['tests'].values()]
queries=[(row['id'],row['input'])for row in answers[0]]
assert len(queries)==7
assert all([(row['id'],row['input'])for row in rs]==queries for rs in answers)
for key,m in data['models'].items():
 runs=[v for v in data['tests'].values()if v['model']==key]
 assert {r['prompt']for r in runs}=={0,1,2}
 assert len(m['sha256'])==64 and int(m['sha256'],16)>0
 assert m['bytes']<1_800_000_000
 japan=[a for r in runs for a in r['answers'] if a['id'].startswith('jp')]
 opens=[a for r in runs for a in r['answers'] if a['id'].startswith('c')]
 assert len(japan)==6 and len(opens)==15
 for a in japan+opens:assert a['answer'] and 0<=a['firstMs']<=a['totalMs']
 print(m['model'],sum('טוקיו' in a['answer']for a in japan),'Tokyo mentions / 6,',sum(a['finish']=='length'for a in opens),'length stops / 15')
