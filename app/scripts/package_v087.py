"""Package 0.8.7 from current source; never reuse prior acceptance reports."""
from pathlib import Path
import zipfile,hashlib,json
root=Path(__file__).resolve().parents[1]
project=root.parent
out=project/'outputs'
apk=out/'言芽-Kotobloom-0.8.7.apk'
with zipfile.ZipFile(apk) as z:
 assert z.testzip() is None
 for p in (root/'assets').rglob('*'):
  if p.is_file() and 'audio' not in p.relative_to(root/'assets').parts[:1]:
   assert z.read('assets/'+p.relative_to(root/'assets').as_posix())==p.read_bytes(),p
 assert not any('signing/' in n or 'keystore' in n for n in z.namelist())
archive=out/'言芽-Kotobloom-0.8.7-源码.zip'
with zipfile.ZipFile(archive,'w',zipfile.ZIP_DEFLATED,compresslevel=6) as z:
 for name in ['assets','src','res','scripts','tests','resources']:
  for p in sorted((root/name).rglob('*')):
   if p.is_file() and not any(x in {'__pycache__','.pytest_cache','audio'} for x in p.relative_to(root).parts):z.write(p,'app/'+p.relative_to(root).as_posix())
 for name in ['AndroidManifest.xml','build.ps1','README.md']:
  z.write(root/name,'app/'+name)
 for name in ['PRODUCT.md','DESIGN.md','.impeccable/design.json','.impeccable/mineradio-brief.md']:z.write(project/name,name)
 z.write(out/'言芽-0.8.7-交付说明.md','交付说明.md')
with zipfile.ZipFile(archive) as z:assert z.testzip() is None
files=[apk,archive,out/'言芽-0.8.7-交付说明.md']+sorted(out.glob('言芽-0.8.7-*.png'))
manifest=[{'file':str(p.resolve()),'bytes':p.stat().st_size,'sha256':hashlib.sha256(p.read_bytes()).hexdigest()} for p in files]
(out/'言芽-0.8.7-文件清单.json').write_text(json.dumps(manifest,ensure_ascii=False,indent=2),encoding='utf-8')
print('PASS APK asset/source identity and archive integrity; packaged',len(files),'deliverables')
