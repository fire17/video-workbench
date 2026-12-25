"""Per-process ordered RPC with bounded memory and cancellation."""
import os,sys,asyncio as A,json,contextlib
from pathlib import Path
class Service:
    def __init__(self,name,root):
        self.name,self.root,self.pending,self.seq,self.ready,self.p=name,root,{},0,False,None
    async def start(self):
        env={k:v for k,v in os.environ.items() if k in ['HOME','PATH','PYTHONPATH','LANG','LD_LIBRARY_PATH','GENIE_ASR','BRAIN_THREADS','ORT_NUM_THREADS']}
        env.update(OPENBLAS_NUM_THREADS='1',OMP_NUM_THREADS='3',PYTHONUNBUFFERED='1')
        env.setdefault('ORT_NUM_THREADS','4');env.setdefault('BRAIN_THREADS','4')
        self.p=await A.create_subprocess_exec(sys.executable,'-Bu',str(Path(__file__).with_name('worker.py')),self.name,str(self.root),
            env=env,limit=5*1024**2,stdin=A.subprocess.PIPE,stdout=A.subprocess.PIPE)
        if not (await self.p.stdout.readline()):raise RuntimeError(self.name+' failed during load')
        self.ready=True
        self.reader=A.create_task(self.read())
    async def read(self):
        try:
            while line:=await self.p.stdout.readline():
                m=json.loads(line)
                q=self.pending.get(m['i'])
                if q:q.put_nowait(m)
        finally:
            self.ready=False
            for q in list(self.pending.values()):q.put_nowait({'op':'error','why':'offline'})
    def write(self,m):
        self.p.stdin.write((json.dumps(m,ensure_ascii=False)+'\n').encode())
    async def stream(self,**data):
        if not self.ready or len(self.pending)>15:raise RuntimeError('offline or busy')
        self.seq+=1;i=self.seq;q=A.Queue();self.pending[i]=q;done=False
        try:
            self.write(dict(i=i,**data));await self.p.stdin.drain()
            while True:
                m=await A.wait_for(q.get(),90)
                if m['op']=='end':done=True;break
                if m['op']=='error':raise RuntimeError(self.name+' inference failure '+m['why'])
                yield m
        finally:
            self.pending.pop(i,None)
            if not done and self.ready:self.write(dict(cancel=i))
    async def once(self,**data):
        async with contextlib.aclosing(self.stream(**data)) as s:
            result=[m async for m in s]
            return result[-1] if result else {}
    async def close(self):
        if self.p and self.p.returncode is None:
            self.p.terminate();await self.p.wait()
