"""Fetch source dictionaries and notices over HTTPS; reuse existing snapshots."""
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor, as_completed
import urllib.request, json, time

ROOT=Path(__file__).resolve().parents[1]
SOURCE=ROOT/'resources/upstream'
FILES={
 'cet4.json':('https://raw.githubusercontent.com/grhliu/wordtyper-vocabularies/main/vocabularies/cet4.json',SOURCE),
 'n2.json':('https://raw.githubusercontent.com/evanclan/OpenJLPT/main/data/json/vocab/n2.json',SOURCE),
 'wordtyper-notice.md':('https://raw.githubusercontent.com/grhliu/wordtyper-vocabularies/main/NOTICE.md',SOURCE),
 'openjlpt-notice.md':('https://raw.githubusercontent.com/evanclan/OpenJLPT/main/NOTICE.md',SOURCE),
 'chinese-ja.json':('https://raw.githubusercontent.com/lxl66566/Japanese-Chinese-thesaurus/main/final.json',SOURCE),
 'chinese-ja-license.txt':('https://raw.githubusercontent.com/lxl66566/Japanese-Chinese-thesaurus/main/LICENSE',SOURCE),
 'wordtyper-license.txt':('https://raw.githubusercontent.com/grhliu/wordtyper-vocabularies/main/LICENSE',SOURCE),
 'ecdict-license.txt':('https://raw.githubusercontent.com/skywind3000/ECDICT/master/LICENSE',SOURCE),
 'openjlpt-license.txt':('https://raw.githubusercontent.com/evanclan/OpenJLPT/main/LICENSE',SOURCE),
}
def fetch(item):
 name,(url,directory)=item;directory.mkdir(parents=True,exist_ok=True);dest=directory/name
 if dest.exists():return {'name':name,'bytes':dest.stat().st_size,'url':url,'status':'reused'}
 last=None
 for attempt in range(3):
  try:
   request=urllib.request.Request(url,headers={'User-Agent':'Kotobloom/0.2 resource builder'})
   with urllib.request.urlopen(request,timeout=60) as response, open(str(dest)+'.part','wb') as f:
    while chunk:=response.read(1024*1024):f.write(chunk)
   Path(str(dest)+'.part').replace(dest)
   return {'name':name,'bytes':dest.stat().st_size,'url':url,'status':'downloaded'}
  except Exception as e:last=str(e);time.sleep(2)
 return {'name':name,'url':url,'status':'failed','error':last}
if __name__=='__main__':
 records=[]
 with ThreadPoolExecutor(max_workers=6) as pool:
  for task in as_completed([pool.submit(fetch,item) for item in FILES.items()]):
   r=task.result();records.append(r);print(json.dumps(r,ensure_ascii=False),flush=True)
 (SOURCE/'downloads.json').write_text(json.dumps(records,ensure_ascii=False,indent=2),encoding='utf-8')
 if any(r['status']=='failed' for r in records):raise SystemExit(1)
