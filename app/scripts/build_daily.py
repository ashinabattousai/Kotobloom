from pathlib import Path
import json
root=Path(__file__).resolve().parents[1]
scenes=[];phrases=[];cards=[];jobs=[]
for line in (root/'resources/daily.tsv').read_text(encoding='utf-8').splitlines():
 if not line or line.startswith('#'):continue
 scene,zh,en,ja,kana,note=line.split('|')
 if scene not in scenes:scenes.append(scene)
 i=len(phrases);sid='scene-'+str(scenes.index(scene))
 p={'id':'daily-'+str(i),'scene':sid,'zh':zh,'en':en,'ja':ja,'reading':kana,'note':note};phrases.append(p)
 for lang in ['en','ja']:
  identifier=p['id']+'-'+lang;audio='audio/'+identifier+'.ogg'
  cards.append({'id':identifier,'lang':lang,'deck':'daily','scene':sid,'word':p[lang],'reading':kana if lang=='ja' else '', 'meaning':zh,'example':p[lang],'translation':note,'audio':audio,'exampleAudio':audio})
  jobs.append({'id':identifier,'text':p[lang],'lang':lang,'path':audio,'kind':'daily'})
data={'DAILY_SCENES':[{'id':'scene-'+str(i),'name':s} for i,s in enumerate(scenes)],'DAILY_PHRASES':phrases,'DAILY_CARDS':cards}
(root/'assets/daily.js').write_text('\n'.join('window.'+k+'='+json.dumps(v,ensure_ascii=False,separators=(',',':'))+';' for k,v in data.items()),encoding='utf-8')
(root/'resources/daily-audio-jobs.json').write_text(json.dumps(jobs,ensure_ascii=False,indent=2),encoding='utf-8')
print(len(scenes),'scenes;',len(phrases),'bilingual phrase pairs')
