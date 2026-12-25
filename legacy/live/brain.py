"""A local CPU dialogue worker for Qwen3.5-2B. One owner and one iterator at a time.
Create in a fresh child process; the inference thread cannot create network sockets.
"""
from pathlib import Path
import os
from threading import Lock

DEFAULT='You are Genie, a friendly Israeli voice assistant. Always answer in natural spoken Hebrew in one short sentence. No Markdown, symbols, emoji or stage directions.'

class Brain:
    def __init__(self,path,*,threads=None,context=2048,max_tokens=112,seed=31):
        from offline import restrict
        restrict(onnx=False)
        from llama_cpp import Llama
        n=threads or int(os.getenv('BRAIN_THREADS','4'))
        if not (1<=n<=64 and 1<=max_tokens<context):
            raise ValueError('Invalid inference limits.')
        self.model=Llama(model_path=str(Path(path)),n_threads=n,n_threads_batch=n,
                         n_batch=128,n_ubatch=128,flash_attn=True,n_ctx=context,n_gpu_layers=0,
                         use_mmap=True,verbose=False)
        self.cap=max_tokens
        self.seed=seed
        self.lock=Lock()

    def _encode(self,text):
        return self.model.tokenize(text.encode('utf-8'),add_bos=False,special=True)

    def _prompt(self,messages):
        """Use Qwen3.5 ChatML with reasoning disabled. Keep complete recent turns."""
        if not messages or messages[-1].get('role')!='user':
            raise ValueError('Last message must be from the user.')
        def clean(text):
            if not isinstance(text,str):
                raise TypeError('Expected text content.')
            return text.strip().replace('<','＜').replace('>','＞')
        def frame(role,content):
            return f'<|im_start|>{role}\n{clean(content)}<|im_end|>\n'
        head=messages[0]['content'] if messages[0].get('role')=='system' else DEFAULT
        prev=messages[1:] if messages[0].get('role')=='system' else messages
        system=self._encode(frame('system',head))
        suffix=self._encode('<|im_start|>assistant\n<think>\n\n</think>\n\n')
        budget=self.model.n_ctx()-self.cap-len(system)-len(suffix)-2
        parts=[]
        for m in reversed(prev[-24:]):
            if m['role'] not in ('assistant','user'):
                raise ValueError('Unexpected role.')
            item=self._encode(frame(m['role'],m['content']))
            if len(item)>budget:
                if not parts:
                    raise ValueError('Latest utterance exceeds the model context.')
                break
            parts.append((m['role'],item))
            budget-=len(item)
        while parts and parts[-1][0]=='assistant':
            parts.pop()
        return system+[x for _,seq in reversed(parts) for x in seq]+suffix

    def stream(self,messages,cancel=None):
        """Yield Unicode text deltas. Close the generator when the user interrupts."""
        with self.lock:
            if cancel is not None and cancel.is_set():
                return
            it=self.model.create_completion(prompt=self._prompt(messages),stream=True,
                max_tokens=self.cap,temperature=.45,top_k=20,top_p=.8,min_p=0.,
                repeat_penalty=1.04,seed=self.seed,
                stop=['<|im_end|>','<|im_start|>','<think>','</think>','\n\n'])
            try:
                for chunk in it:
                    if cancel is not None and cancel.is_set():
                        return
                    delta=chunk['choices'][0]['text']
                    if delta:
                        yield delta
            finally:
                it.close()

    def close(self):
        with self.lock:
            self.model.close()
