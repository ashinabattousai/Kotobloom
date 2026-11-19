"""Validate packaged datasets and decode every bundled Ogg; no Android-runtime claim."""
from pathlib import Path
import json,subprocess,re,hashlib
import soundfile as sf
import numpy as np
root=Path(__file__).resolve().parents[1]
jobs=json.loads((root/'resources/audio-jobs.json').read_text(encoding='utf-8'))+json.loads((root/'resources/daily-audio-jobs.json').read_text(encoding='utf-8'))
assert len(jobs)==len({j['path'] for j in jobs})==7604
errors=[];seconds=0
for job in jobs:
 try:
  assert re.fullmatch(r'audio/[a-zA-Z0-9_-]+\.ogg',job['path'])
  samples,rate=sf.read(root/'assets'/job['path'])
  assert rate==24000 and samples.ndim==1 and len(samples)>rate*.15
  assert np.isfinite(samples).all() and np.abs(samples).max()>.001
  seconds+=len(samples)/rate
 except Exception as e:errors.append({'id':job['id'],'error':str(e)})
data=json.loads(subprocess.check_output(['node','-e',"const fs=require('fs'),vm=require('vm'),s={window:{}};for(const f of ['data.js','daily.js','lexicon.js'])vm.runInNewContext(fs.readFileSync(process.argv[1]+'/'+f,'utf8'),s);console.log(JSON.stringify(s.window))",str(root/'assets')],encoding='utf-8'))
assert len(data['DAILY_SCENES'])==12 and len(data['DAILY_PHRASES'])==120 and len(data['DAILY_CARDS'])==240
assert len(data['LEXICON'])==5593
cards=data['DAILY_CARDS']+data['WORDS']+data['LEXICON'];assert len(cards)==len({c['id'] for c in cards})
for scene in data['DAILY_SCENES']:assert len([p for p in data['DAILY_PHRASES'] if p['scene']==scene['id']])==10
for p in data['DAILY_PHRASES']:assert all(p.get(k) for k in ['zh','en','ja','reading','note'])
for w in cards:
 if w.get('audio'):assert (root/'assets'/w['audio']).is_file()
 if w.get('exampleAudio'):assert (root/'assets'/w['exampleAudio']).is_file()
result={'status':'PASS' if not errors else 'FAIL','audioFiles':len(jobs),'audioHours':round(seconds/3600,2),'audioBytes':sum((root/'assets'/j['path']).stat().st_size for j in jobs if (root/'assets'/j['path']).is_file()),'phrasePairs':120,'cards':len(cards),'errors':errors,'scope':'Complete Ogg decode / non-silence checks and dataset integrity; not pronunciation or Android runtime acceptance.'}
(root/'resources/verification.json').write_text(json.dumps(result,ensure_ascii=False,indent=2),encoding='utf-8');print(json.dumps(result,ensure_ascii=False,indent=2))
assert not errors
