"""Build bundled learning data, preserving provenance and source IDs."""
from pathlib import Path
import json,re,subprocess,unicodedata
ROOT=Path(__file__).resolve().parents[1]
SRC=ROOT/'resources/upstream'
def kana(text):
 return ''.join(chr(ord(c)-96) if 'ァ'<=c<='ヶ' else c for c in unicodedata.normalize('NFKC',text)).replace(' ','')
def main():
 english=json.loads((SRC/'cet4.json').read_text(encoding='utf-8'))['words']
 japanese=json.loads((SRC/'n2.json').read_text(encoding='utf-8'))
 chinese=json.loads((SRC/'chinese-ja.json').read_text(encoding='utf-8'))
 cards=[];chinese_count=0
 for i,w in enumerate(english):
  cards.append({'id':'cet4-'+str(i),'lang':'en','deck':'cet4','word':w['word'],'reading':w.get('phonetic',''),'meaning':'；'.join(w['translations']),'meaningLang':'zh','example':'','translation':'','source':'ECDICT / WordTyper','sourceUrl':'https://github.com/grhliu/wordtyper-vocabularies','audio':f'audio/cet4-{i}.ogg'})
 for w in japanese:
  zh=''
  for form in [w['word']]+w.get('other_forms',[]):
   candidate=chinese.get(form,'');m=re.search(r'[（(]([ぁ-ゖァ-ヶー]+)[）)]',candidate)
   if candidate and (not m or kana(m[1])==kana(w['reading'])):zh=candidate;break
  if zh:chinese_count+=1
  ex=(w.get('examples') or [{}])[0];identifier='n2-'+w['id']
  cards.append({'id':identifier,'lang':'ja','deck':'n2','word':w['word'],'reading':w['reading'],'meaning':zh or ' / '.join(w['meanings']),'meaningLang':'zh' if zh else 'en','englishMeaning':' / '.join(w['meanings']),'example':ex.get('ja',''),'translation':ex.get('en',''),'translationLang':'en','source':'OpenJLPT / JMdict / Waller'+(' / lxl66566' if zh else ''),'sourceUrl':'https://github.com/evanclan/OpenJLPT','tatoebaId':ex.get('tatoeba_id'),'jmdictId':w.get('jmdict_id'),'audio':f'audio/{identifier}.ogg','exampleAudio':f'audio/{identifier}-ex.ogg' if ex else ''})
 data=json.loads(subprocess.check_output(['node','-e',"const fs=require('fs'),vm=require('vm');const s={window:{}};vm.runInNewContext(fs.readFileSync(process.argv[1],'utf8'),s);console.log(JSON.stringify(s.window))",str(ROOT/'assets/data.js')],encoding='utf-8'))
 jobs=[]
 for w in cards+data['WORDS']:
  w.setdefault('deck','core');w.setdefault('audio',f"audio/{w['id']}.ogg")
  text=w['reading'] if w['lang']=='ja' and w.get('reading') else w['word']
  jobs.append({'id':w['id'],'text':text,'lang':w['lang'],'path':w['audio'],'kind':'word'})
  if w.get('example'):
   path=f"audio/{w['id']}-ex.ogg";w['exampleAudio']=path
   jobs.append({'id':w['id']+'-ex','text':w['example'],'lang':w['lang'],'path':path,'kind':'example'})
 for l in data['LESSONS']:
  jobs.append({'id':l['id'],'text':l['text'],'lang':l['lang'],'path':f"audio/{l['id']}.ogg",'kind':'lesson'})
 daily_jobs=json.loads((ROOT/'resources/daily-audio-jobs.json').read_text(encoding='utf-8'))
 meta={'version':'0.2.0','english':len(english),'japanese':len(japanese),'japaneseChinese':chinese_count,'japaneseEnglishOnly':len(japanese)-chinese_count,'curated':48,'dailyPhrasePairs':len(daily_jobs)//2,'dailyScenes':12,'audioExpected':len(jobs)+len(daily_jobs),'licenses':{'cet4':'MIT','n2':'CC BY-SA 4.0','chineseSupplement':'Unlicense'}}
 (ROOT/'assets/lexicon.js').write_text('window.LEXICON='+json.dumps(cards,ensure_ascii=False,separators=(',',':'))+';\nwindow.RESOURCE_META='+json.dumps(meta,ensure_ascii=False)+';\n',encoding='utf-8')
 (ROOT/'resources/lexicon-derived.json').write_text(json.dumps(cards,ensure_ascii=False,separators=(',',':')),encoding='utf-8')
 (ROOT/'resources/n2-derived-cc-by-sa.json').write_text(json.dumps([w for w in cards if w['lang']=='ja'],ensure_ascii=False,separators=(',',':')),encoding='utf-8')
 (ROOT/'resources/audio-jobs.json').write_text(json.dumps(jobs,ensure_ascii=False,indent=2),encoding='utf-8')
 (ROOT/'resources/resource-counts.json').write_text(json.dumps(meta,ensure_ascii=False,indent=2),encoding='utf-8')
 print(json.dumps(meta,ensure_ascii=False))
if __name__=='__main__':main()
