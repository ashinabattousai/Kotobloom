"""Pre-render bundled speech. Runtime app does not need the model or a connection."""
import os,json,time,concurrent.futures,argparse
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
MODEL=Path('H:/CodexData/models/kokoro-v1.0-onnx')
def init():
 global engine,g2p
 import onnxruntime as ort,unidic,unidic_lite
 unidic.DICDIR=unidic_lite.DICDIR
 from kokoro_onnx import Kokoro
 from misaki.ja import JAG2P
 opts=ort.SessionOptions();opts.intra_op_num_threads=2;opts.inter_op_num_threads=1
 engine=Kokoro.from_session(ort.InferenceSession(str(MODEL/'model_quantized.onnx'),sess_options=opts,providers=['CPUExecutionProvider']),str(MODEL/'voices-selected.npz'))
 g2p=JAG2P()
def run(job):
 import soundfile as sf,numpy as np
 target=ROOT/'assets'/job['path']
 if target.exists():return 'cached'
 try:
  jp=job['lang']=='ja';text=g2p(job['text'])[0] if jp else job['text']
  samples,rate=engine.create(text,voice='jf_alpha' if jp else 'af_heart',is_phonemes=jp,lang='en-us',speed=1)
  if len(samples)<rate*.15 or not np.isfinite(samples).all() or np.max(np.abs(samples))<.001:raise ValueError('empty/silent audio')
  sf.write(str(target)+'.part',samples,rate,format='OGG',subtype='VORBIS');Path(str(target)+'.part').replace(target)
  return 'ok'
 except Exception as e:return {'id':job['id'],'error':str(e)}
if __name__=='__main__':
 parser=argparse.ArgumentParser();parser.add_argument('--limit',type=int,default=0);parser.add_argument('--workers',type=int,default=4);args=parser.parse_args()
 jobs=json.loads((ROOT/'resources/daily-audio-jobs.json').read_text(encoding='utf-8'))+json.loads((ROOT/'resources/audio-jobs.json').read_text(encoding='utf-8'))
 if args.limit:jobs=jobs[:args.limit]
 errors=[];start=time.time()
 with concurrent.futures.ProcessPoolExecutor(max_workers=args.workers,initializer=init) as pool:
  for i,res in enumerate(pool.map(run,jobs,chunksize=1),1):
   if isinstance(res,dict):errors.append(res);print(res,flush=True)
   if i%100==0 or i==len(jobs):print(f'{i}/{len(jobs)} {time.time()-start:.0f}s errors={len(errors)}',flush=True)
 (ROOT/'resources/audio-build-errors.json').write_text(json.dumps(errors,ensure_ascii=False,indent=2),encoding='utf-8')
 if errors:raise SystemExit(1)
