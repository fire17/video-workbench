import json,subprocess,concurrent.futures
base='https://huggingface.co/mlc-ai/Qwen3-0.6B-q4f16_1-MLC/resolve/8c14ce481d4c692769976ad52afea453a102df19/'
links={i['dataPath']:i['nbytes'] for i in json.load(open('tensor-cache.json'))['records']}
links.update({'tokenizer.json':11422654,'mlc-chat-config.json':2075,'tensor-cache.json':129391})
def probe(it):
 name,n=it
 resp=subprocess.check_output(['curl','--retry','1','--max-time','35','--head','-fLsS','-H','Origin: https://example.com',base+name],text=True)
 statuses=[line for line in resp.splitlines() if line.upper().startswith('HTTP/')]
 origin=[line.partition(':')[2].strip() for line in resp.splitlines() if line.lower().startswith('access-control-allow-origin:')]
 sizes=[line.partition(':')[2].strip() for line in resp.splitlines() if line.lower().startswith('content-length:')]
 assert '200' in statuses[-1] and all(o in ('*','https://example.com') for o in origin) and origin
 assert int(sizes[-1])==n,(name,n,sizes)
 return [name,n,statuses[-1].strip(),origin]
with concurrent.futures.ThreadPoolExecutor(4) as p:
 print(json.dumps(list(p.map(probe,links.items())),indent=1))
