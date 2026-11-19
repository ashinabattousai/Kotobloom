"""Package the light release without private keys or the old audio corpus."""
from pathlib import Path
import hashlib,json,zipfile,shutil,importlib.util
ROOT=Path(__file__).resolve().parents[1];OUT=ROOT.parent/'outputs'
VERSION='0.8.2'
def digest(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def read(name):return json.loads((ROOT/'resources'/name).read_text(encoding='utf-8-sig'))
def module(name,file):
 spec=importlib.util.spec_from_file_location(name,ROOT/'scripts'/file)
 m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m);return m

def package():
 apk=OUT/f'言芽-Kotobloom-{VERSION}.apk'
 check=read('apk-verification-v082.json');library=read('library-verification.json');device=read('device-validation-v082.json')
 assert check['status']==library['status']=='PASS'
 assert check['sha256']==device['apkSha256']==digest(apk)
 original=module('original_sources','fetch_resources.py');expanded=module('expanded_sources','fetch_expansion.py')
 upstream={name:url for name,(url,_) in original.FILES.items()};upstream.update(expanded.SOURCES)
 sources=[]
 for name,url in upstream.items():
  p=ROOT/'resources/upstream'/name
  sources.append({'file':p.relative_to(ROOT).as_posix(),'url':url,'bytes':p.stat().st_size,'sha256':digest(p)})
 training=read('training-catalog.json')
 manifest={'version':VERSION,'sources':sources,'training':{'source':training['source'],'tasks':len(training['courses']),'guidedExercises':sum('guide' in c for c in training['courses']),'privateOriginalsExcluded':True,'videoBodiesIncluded':False},'artwork':{'creator':'Potat0Master','name':'Hiyori','url':'https://potat0master.itch.io/free-character-sprite-for-visual-novels-hiyori','redistribution':'Used sprites with licenses inside app project only; original archive excluded.'},'background':{'active':'CSS environment light; no photo','retainedUnusedPhotoSource':read('background-source-v074.json')},'audio':'On-demand speech; no offline audio or models included.'}
 (ROOT/'resources/source-manifest-v082.json').write_text(json.dumps(manifest,ensure_ascii=False,indent=2),encoding='utf-8')
 doc=OUT/f'言芽-{VERSION}-使用与构建说明.md';shutil.copy2(ROOT/'README.md',doc)
 archive=OUT/f'言芽-Kotobloom-{VERSION}-源码.zip'
 with zipfile.ZipFile(archive,'w',compression=zipfile.ZIP_DEFLATED,compresslevel=6) as z:
  for p in sorted(ROOT.rglob('*')):
   if not p.is_file():continue
   relative=p.relative_to(ROOT)
   if any(x in {'signing','__pycache__','.pytest_cache'} for x in relative.parts):continue
   if relative.parts[:2]==('assets','audio'):continue
   if relative.parts[:2]==('resources','upstream') and p.name not in upstream:continue
   z.write(p,'app/'+relative.as_posix())
  for name in ['PRODUCT.md','DESIGN.md','.impeccable/design.json']:
   z.write(ROOT.parent/name,name)
 with zipfile.ZipFile(archive) as z:
  assert z.testzip() is None
  assert not any('/signing/' in n or n.startswith('app/assets/audio/') for n in z.namelist())
  for name in upstream:assert f'app/resources/upstream/{name}' in z.namelist()
 names=[apk.name,archive.name,doc.name,f'言芽-{VERSION}-今日学习.png',f'言芽-{VERSION}-长句精读.png',f'言芽-{VERSION}-查词.png',f'言芽-{VERSION}-打字练习.png',f'言芽-{VERSION}-工作日语.png',f'言芽-{VERSION}-培训路线.png',f'言芽-{VERSION}-培训练习.png',f'言芽-{VERSION}-测试用例练习.png',f'言芽-{VERSION}-平板玻璃主题.png',f'言芽-{VERSION}-播放状态岛.png',f'言芽-{VERSION}-平板实机.png',f'言芽-{VERSION}-查词实机.png',f'言芽-{VERSION}-滚动实机.png',f'言芽-{VERSION}-返回位置实机.png',f'言芽-{VERSION}-大字体实机.png',f'言芽-{VERSION}-竖屏实机.png']
 artifacts=[{'file':str((OUT/n).resolve()),'bytes':(OUT/n).stat().st_size,'sha256':digest(OUT/n)} for n in names]
 report={'version':VERSION,'package':'com.kotobloom.app','artifacts':artifacts,'resources':library,'typeWords':read('typewords-verification.json'),'workCourse':read('work-verification.json'),'apkVerification':check,'validation':{'coreAndLibrary':'PASS (unchanged dataset previously verified)','lookupUi':'PASS (API mocked)','typingUi':'PASS (audio bridge mocked)','workUi':'PASS: corpus, search, reader, SRS, typing, drafts, persistence, responsive; speech mocked','browserUi':'PASS; Android and API bridge simulated','androidDevice':device,'liveSpeechApi':'NOT RUN in this release','realMicrophoneSession':'NOT RUN in this release'},'retained':['Prior releases and app/signing','Original artwork, old audio, shared models and project environment','Current build and native evidence pending remaining runtime acceptance'],'cleanup':'No project assets removed. One task-owned recovery ZIP relocated into this chat temp; recovery ZIP and current build retained pending device acceptance.','retainedEvidenceDirectory':device['retainedEvidenceDirectory']}
 report['trainingCatalog']=manifest['training']
 report['glassTheme']=read('glass-verification-v082.json')
 report['validation']['glassUi']=read('glass-verification-v082.json')
 report['validation']['trainingUi']='PASS: 68 entries / 27 course links, levels, search, notes reload, progress independence, 8 adapted guides, original link bridge (mocked), native Back (simulated), and 320–1200 layouts'
 report['retained'].append('Original XLSX/XLS and extraction/access evidence in project inputs/training; not packaged')
 report['deferredCleanup']=device.get('cleanupDeferred')
 report['cleanup']='Removed exactly three regenerable build intermediates: temp/kotobloom-v082/build/base.apk, packaged.apk and aligned.apk after signature/source verification. Recovery source ZIP and before/after/native evidence retained pending user acceptance. Prior deliverables and inputs preserved.'
 report['priorVersionInteractionPerformance']=read('interaction-performance-v075.json')
 (OUT/f'言芽-{VERSION}-交付清单.json').write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf-8')
 print(json.dumps(artifacts,ensure_ascii=False,indent=2))
if __name__=='__main__':package()
