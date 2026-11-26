"""Build deduplicated, attributed text libraries. Never fabricate translations."""
from pathlib import Path
import json,hashlib,re
ROOT=Path(__file__).resolve().parents[1];SRC=ROOT/'resources/upstream'
def read(name):return json.loads((SRC/name).read_text(encoding='utf-8'))
def uid(text):return hashlib.sha1(text.encode()).hexdigest()[:12]
def dump(path,data):path.write_text(json.dumps(data,ensure_ascii=False,separators=(',',':')),encoding='utf-8')
def main():
 old=json.loads((ROOT/'resources/lexicon-derived.json').read_text(encoding='utf-8'));by_id={w['id']:w for w in old};en_index={w['word'].casefold():w['id'] for w in old if w['lang']=='en'}
 books=[];extra=[];sentences=[];seen={};grammar=[]
 for deck,title in [('cet4','CET-4 四级'),('cet6','CET-6 六级'),('kaoyan','考研英语'),('ielts_core','IELTS 雅思'),('toefl','TOEFL 托福'),('gre','GRE 进阶')]:
  ids=[]
  for w in read(deck+'.json')['words']:
   key=w['word'].casefold();identifier=en_index.get(key)
   if not identifier:
    identifier='en-'+uid(key);en_index[key]=identifier
    card={'id':identifier,'lang':'en','deck':deck,'word':w['word'],'reading':w.get('phonetic',''),'meaning':'；'.join(w['translations']),'example':'','translation':'','source':'WordTyper / ECDICT · MIT','sourceUrl':'https://github.com/grhliu/wordtyper-vocabularies'}
    extra.append(card);by_id[identifier]=card
   if identifier not in ids:ids.append(identifier)
  books.append({'id':deck,'lang':'en','name':title,'ids':ids})
 def add_sentence(ex,level,grammar_id=None):
  en=ex.get('en','').strip();ja=ex.get('ja','').strip()
  if not en or not ja or len(en)>1200 or len(ja)>650:return
  key=en+'\n'+ja
  if key in seen:
   s=seen[key]
   if level not in s['levels']:s['levels'].append(level)
   if grammar_id:s['grammarId']=grammar_id
   return
  s={'id':'sentence-'+uid(key),'en':en,'ja':ja,'reading':re.sub(r'\{[^|}]+\|([^}]+)\}',r'\1',ex.get('furigana','')),'levels':[level],'long':len(en.split())>=20 or len(ja)>=45,'source':'OpenJLPT / Tatoeba' if ex.get('tatoeba_id') else 'OpenJLPT grammar examples','sourceUrl':'https://tatoeba.org/sentences/show/'+str(ex['tatoeba_id']) if ex.get('tatoeba_id') else 'https://github.com/evanclan/OpenJLPT','license':'CC BY-SA 4.0 dataset; Tatoeba examples CC BY 2.0 FR'}
  if grammar_id:s['grammarId']=grammar_id
  sentences.append(s);seen[key]=s
 for level in ['n5','n4','n3','n2','n1']:
  ids=[]
  for w in read(level+'.json'):
   identifier=level+'-'+w['id'];ids.append(identifier)
   if identifier not in by_id:
    ex=(w.get('examples') or [{}])[0]
    card={'id':identifier,'lang':'ja','deck':level,'word':w['word'],'reading':w['reading'],'meaning':' / '.join(w['meanings']),'meaningLang':'en','englishMeaning':' / '.join(w['meanings']),'example':ex.get('ja',''),'translation':ex.get('en',''),'source':'OpenJLPT / JMdict / Waller · CC BY-SA 4.0','sourceUrl':'https://github.com/evanclan/OpenJLPT','tatoebaId':ex.get('tatoeba_id')}
    extra.append(card);by_id[identifier]=card
   for ex in w.get('examples',[]):add_sentence(ex,level.upper())
  books.append({'id':level,'lang':'ja','name':'JLPT '+level.upper(),'ids':ids})
  for g in read('grammar-'+level+'.json'):
   g=dict(g);g['id']='grammar-'+level+'-'+g['id'];grammar.append(g)
   for ex in g.get('examples',[]):add_sentence(ex,level.upper(),g['id'])
 annotated=[]
 for i,line in enumerate((ROOT/'resources/reading-lab.tsv').read_text(encoding='utf-8').splitlines()):
  if not line or line.startswith('#'):continue
  title,en,ja,zh,en_note,ja_note=line.split('|');en_parts=en.split('¦');ja_parts=ja.split('¦')
  annotated.append({'id':'reading-'+str(len(annotated)+1),'title':title,'en':' '.join(en_parts),'ja':''.join(ja_parts),'enParts':en_parts,'jaParts':ja_parts,'zh':zh,'enNote':en_note,'jaNote':ja_note,'levels':['精读'],'long':True,'source':'言芽原创学习材料','sourceUrl':'','license':'CC BY-SA 4.0','annotated':True})
 sentences=annotated+sentences
 meta={'version':'0.4.0','englishUnique':len(en_index),'japaneseUnique':sum(len(b['ids']) for b in books if b['lang']=='ja'),'bookCount':len(books),'bookMemberships':sum(len(b['ids']) for b in books),'sentencePairs':len(sentences),'longSentencePairs':sum(s['long'] for s in sentences),'annotatedPairs':len(annotated),'grammarPoints':len(grammar),'audioPolicy':'No bundled audio in light APK; on-demand provider or system TTS','longFilter':'English >=20 whitespace-delimited words OR Japanese >=45 characters; not a proficiency rating'}
 data={'EXT_WORDS':extra,'BOOKS':books,'SENTENCES':sentences,'GRAMMAR':grammar,'LIBRARY_META':meta}
 def browser_data(key,value):
  return 'window.'+key+'='+json.dumps(value,ensure_ascii=False,separators=(',',':'))+';'
 (ROOT/'assets/library-data.js').write_text('\n'.join(browser_data(k,v) for k,v in data.items() if k not in {'GRAMMAR','SENTENCES'})+'\n',encoding='utf-8')
 (ROOT/'assets/grammar-data.js').write_text(browser_data('GRAMMAR',data['GRAMMAR'])+'\n',encoding='utf-8')
 (ROOT/'assets/sentence-data.js').write_text(browser_data('SENTENCES',data['SENTENCES'])+'\n',encoding='utf-8')
 dump(ROOT/'resources/library-derived-cc-by-sa.json',data);dump(ROOT/'resources/library-counts.json',meta)
 print(json.dumps(meta,ensure_ascii=False,indent=2))
if __name__=='__main__':main()
