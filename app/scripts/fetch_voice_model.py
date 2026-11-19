"""Download the public ONNX Community export through its HF mirror.
Ranged chunks avoid the repeatedly timing-out GitHub release route.
"""
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor,as_completed
import urllib.request,time,json,numpy as np
MODEL=Path('H:/CodexData/models/kokoro-v1.0-onnx')
TEMP=Path('H:/CodexData/temp/codex-managed/kotobloom-v020/model-download')
BASE='https://hf-mirror.com/onnx-community/Kokoro-82M-v1.0-ONNX/resolve/main/'
def get(url,start=None,end=None):
 headers={'User-Agent':'Kotobloom/0.2'}
 if start is not None:headers['Range']=f'bytes={start}-{end}'
 return urllib.request.urlopen(urllib.request.Request(url,headers=headers),timeout=60)
def model():
 dest=MODEL/'model_quantized.onnx'
 if dest.exists():return
 url=BASE+'onnx/model_quantized.onnx'
 with get(url,0,0) as r:
  total=int(r.headers['Content-Range'].split('/')[-1]);r.read()
 print('Model bytes',total,flush=True)
 TEMP.mkdir(parents=True,exist_ok=True)
 def chunk(i):
  a=i*4194304;b=min(total-1,a+4194303);p=TEMP/f'{i:03d}.part'
  if p.exists() and p.stat().st_size==b-a+1:return i
  for attempt in range(4):
   try:
    with get(url+f'?part={i}',a,b) as r:
     if r.status!=206:raise RuntimeError('Range not honored')
     with p.open('wb') as f:
      while data:=r.read(65536):f.write(data)
    if p.stat().st_size!=b-a+1:raise RuntimeError('Truncated chunk')
    return i
   except Exception:
    if attempt==3:raise
    time.sleep(2)
 count=(total+4194303)//4194304
 with ThreadPoolExecutor(max_workers=4) as pool:
  for f in as_completed([pool.submit(chunk,i) for i in range(count)]):print('Model chunk',f.result()+1,'/',count,flush=True)
 with dest.open('wb') as out:
  for i in range(count):out.write((TEMP/f'{i:03d}.part').read_bytes())
 assert dest.stat().st_size==total
 print('Model ready',flush=True)
def voices():
 arrays={}
 for voice in ['af_heart','jf_alpha']:
  p=MODEL/(voice+'.bin')
  if not p.exists():
   with get(BASE+'voices/'+voice+'.bin') as r:p.write_bytes(r.read())
  arrays[voice]=np.fromfile(p,dtype=np.float32).reshape(-1,1,256)
 np.savez(MODEL/'voices-selected.npz',**arrays)
 print('Voices ready',[(k,v.shape) for k,v in arrays.items()],flush=True)
if __name__=='__main__':
 MODEL.mkdir(parents=True,exist_ok=True)
 with ThreadPoolExecutor(max_workers=2) as pool:
  tasks=[pool.submit(model),pool.submit(voices)]
  for t in tasks:t.result()
 (MODEL/'SOURCE.json').write_text(json.dumps({'upstream':'https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX','mirror':BASE,'base_model':'https://huggingface.co/hexgrad/Kokoro-82M','license':'Apache-2.0','voices':['af_heart','jf_alpha']},indent=2),encoding='utf-8')
