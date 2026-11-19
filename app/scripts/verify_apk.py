from pathlib import Path
import zipfile,hashlib,json,struct
root=Path(__file__).resolve().parents[1];apk=root.parent/'outputs/言芽-Kotobloom-0.8.2.apk'
with zipfile.ZipFile(apk) as z:
 assert z.testzip() is None
 names=z.namelist();audio=[n for n in names if n.startswith('assets/audio/')]
 with apk.open('rb') as raw:
  for entry in z.infolist():
   assert '\\' not in entry.filename,entry.filename
   raw.seek(entry.header_offset)
   header=struct.unpack('<4s5H3I2H',raw.read(30))
   local_name=raw.read(header[-2]).decode('utf-8' if header[2]&0x800 else 'cp437')
   assert local_name==entry.filename,(local_name,entry.filename)
 assert len(audio)==0, 'Light APK must not contain the old offline audio library'
 assert apk.stat().st_size<8*1024*1024
 assert len([n for n in names if n.startswith('assets/media/') and n.endswith('.webp')])==9
 assert not any(any(x in n.lower() for x in ['rejected','keystore','signing/','.part','.onnx']) for n in names)
 included=[p for p in (root/'assets').rglob('*') if p.is_file() and p.relative_to(root/'assets').parts[0]!='audio']
 for p in included:assert z.read('assets/'+p.relative_to(root/'assets').as_posix())==p.read_bytes(),p
 assert len([n for n in names if n.startswith('assets/') and not n.endswith('/')])==len(included)
result={'status':'PASS','version':'0.8.2','apk':str(apk),'bytes':apk.stat().st_size,'sha256':hashlib.sha256(apk.read_bytes()).hexdigest(),'bundledAudio':0,'handDrawnImages':9,'includedAssetsMatchSource':True,'localZipHeadersMatchCentralDirectory':True}
(root/'resources/apk-verification-v082.json').write_text(json.dumps(result,ensure_ascii=False,indent=2),encoding='utf-8');print(json.dumps(result,ensure_ascii=False,indent=2))
