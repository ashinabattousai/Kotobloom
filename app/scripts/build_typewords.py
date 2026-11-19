"""Build a separately licensed Type Words selection, reusing Kotobloom definitions."""
from pathlib import Path
import json,unicodedata
ROOT=Path(__file__).resolve().parents[1]
def norm(s):return unicodedata.normalize('NFKC',s).strip().lower()
def build():
 source=json.loads((ROOT/'resources/typewords-cet4-headwords.json').read_text(encoding='utf-8-sig'))
 existing=json.loads((ROOT/'resources/lexicon-derived.json').read_text(encoding='utf-8'))+json.loads((ROOT/'resources/library-derived-cc-by-sa.json').read_text(encoding='utf-8'))['EXT_WORDS']
 words={norm(w['word']):w['id'] for w in existing if w['lang']=='en'}
 supplement={}
 for line in (ROOT/'resources/typewords-supplement.tsv').read_text(encoding='utf-8-sig').splitlines():
  if line.strip():word,meaning=line.split('\t',1);supplement[norm(word)]=meaning.strip()
 additions=[];ids=[];missing=[]
 for word in source['headwords']:
  if norm(word) in words:
   if words[norm(word)] not in ids:ids.append(words[norm(word)])
  else:
   assert norm(word) in supplement,word
   item={'id':'tw-cet4-'+norm(word),'lang':'en','word':word,'reading':'','meaning':supplement[norm(word)],'example':'','translation':'','source':'Type Words 四级选词；中文释义为言芽编写','sourceUrl':source['sourceUrl']}
   additions.append(item);ids.append(item['id'])
 deck={'id':'typewords-cet4','name':'Type Words 四级选词','lang':'en','ids':ids,'source':source['sourceUrl'],'selectionLicense':'GPL-3.0','selectionCommit':source['commit']}
 (ROOT/'assets/typewords-data.js').write_text('// Type Words CET4 selection (GPL-3.0); definitions remain independently sourced.\nconst TYPEWORDS_WORDS='+json.dumps(additions,ensure_ascii=False,separators=(',',':'))+';\nBOOKS.push('+json.dumps(deck,ensure_ascii=False,separators=(',',':'))+');\n',encoding='utf-8')
 report={'status':'PASS','sourceCount':source['count'],'matchedCount':len(ids),'unmatchedCount':len(missing),'unmatchedHeadwords':missing,'newUniqueWords':len(additions),'reusedWords':len(ids)-len(additions),'bookId':deck['id'],'upstreamCommit':source['commit'],'sourceSha256':source['sourceSha256'],'policy':'Headword selection only. Existing licensed definitions reused; no Type Words audio, definitions or NCE articles copied.'}
 (ROOT/'resources/typewords-verification.json').write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf-8');print(json.dumps(report,ensure_ascii=False,indent=2))
if __name__=='__main__':build()
