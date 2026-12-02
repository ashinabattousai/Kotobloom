from pathlib import Path
import json
root=Path(__file__).resolve().parents[1]
scenes=[];phrases=[];jobs=[]
for line in (root/'resources/daily.tsv').read_text(encoding='utf-8').splitlines():
 if not line or line.startswith('#'):continue
 scene,zh,en,ja,kana,note=line.split('|')
 if scene not in scenes:scenes.append(scene)
 i=len(phrases);sid='scene-'+str(scenes.index(scene))
 p={'id':'daily-'+str(i),'scene':sid,'zh':zh,'en':en,'ja':ja,'reading':kana,'note':note};phrases.append(p)
 for lang in ['en','ja']:
  identifier=p['id']+'-'+lang;audio='audio/'+identifier+'.ogg'
  jobs.append({'id':identifier,'text':p[lang],'lang':lang,'path':audio,'kind':'daily'})
data={'DAILY_SCENES':[{'id':'scene-'+str(i),'name':s} for i,s in enumerate(scenes)],'DAILY_PHRASES':phrases}
card_builder = """
window.DAILY_CARDS=window.DAILY_PHRASES.flatMap(phrase=>['en','ja'].map(lang=>{
 const id=phrase.id+'-'+lang, audio='audio/'+id+'.ogg';
 return {id,lang,deck:'daily',scene:phrase.scene,word:phrase[lang],reading:lang==='ja'?phrase.reading:'',
  meaning:phrase.zh,example:phrase[lang],translation:phrase.note,audio,exampleAudio:audio};
}));
"""
assignments=['window.'+key+'='+json.dumps(rows,ensure_ascii=False,separators=(',',':'))+';' for key,rows in data.items()]
(root/'assets/daily.js').write_text('\n'.join(assignments)+card_builder,encoding='utf-8')
(root/'resources/daily-audio-jobs.json').write_text(json.dumps(jobs,ensure_ascii=False,indent=2),encoding='utf-8')
print(len(scenes),'scenes;',len(phrases),'bilingual phrase pairs')
