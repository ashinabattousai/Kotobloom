"""Fetch openly licensed vocabulary/grammar snapshots, reusing project sources."""
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
import json,requests,hashlib,os
ROOT=Path(__file__).resolve().parents[1]
DEST=ROOT/'resources/upstream'
SOURCES={}
for deck in ['cet6','kaoyan','ielts_core','toefl','gre']:
 SOURCES[deck+'.json']=f'https://raw.githubusercontent.com/grhliu/wordtyper-vocabularies/main/vocabularies/{deck}.json'
for level in ['n1','n3','n4','n5']:
 SOURCES[level+'.json']=f'https://raw.githubusercontent.com/evanclan/OpenJLPT/main/data/json/vocab/{level}.json'
for level in ['n1','n2','n3','n4','n5']:
 SOURCES['grammar-'+level+'.json']=f'https://raw.githubusercontent.com/evanclan/OpenJLPT/main/data/json/grammar/{level}.json'
def fetch(item):
 name,url=item;p=DEST/name
 if not p.exists():
  session=requests.Session();session.trust_env=False
  if os.environ.get('HTTPS_PROXY'):session.proxies={'https':os.environ['HTTPS_PROXY']}
  response=session.get(url,timeout=30);response.raise_for_status();data=response.content
  json.loads(data);p.write_bytes(data)
 return {'file':name,'url':url,'bytes':p.stat().st_size,'sha256':hashlib.sha256(p.read_bytes()).hexdigest()}
if __name__=='__main__':
 with ThreadPoolExecutor(max_workers=5) as pool:records=list(pool.map(fetch,SOURCES.items()))
 (ROOT/'resources/expansion-sources.json').write_text(json.dumps(records,ensure_ascii=False,indent=2),encoding='utf-8')
 print(json.dumps(records,ensure_ascii=False,indent=2))
