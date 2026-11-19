from pathlib import Path
import requests,re,zipfile,os
root=Path(__file__).resolve().parents[1]/'resources/upstream'
s=requests.Session()
if os.environ.get('HTTPS_PROXY'):s.proxies={'https':os.environ['HTTPS_PROXY']}
elif os.name=='nt':
 import winreg
 try:
  with winreg.OpenKey(winreg.HKEY_CURRENT_USER,r'Software\Microsoft\Windows\CurrentVersion\Internet Settings') as key:
   if winreg.QueryValueEx(key,'ProxyEnable')[0]:
    proxy=winreg.QueryValueEx(key,'ProxyServer')[0]
    if '=' not in proxy:s.proxies={'https':'http://'+proxy}
 except OSError:pass
url='https://potat0master.itch.io/free-character-sprite-for-visual-novels-hiyori'
r=s.get(url+'/purchase',timeout=30);r.raise_for_status()
token=re.search(r'name="csrf_token" value="([^"]+)"',r.text)[1]
r=s.post(url+'/download_url',data={'csrf_token':token},timeout=30);r.raise_for_status()
download=r.json()['url']
r=s.get(download,timeout=30);r.raise_for_status()
(root/'hiyori-download.html').write_text(r.text,encoding='utf-8')
token=re.search(r'<meta name="csrf_token" content="([^"]+)"',r.text)
if token:csrf=token[1]
else:csrf=re.search(r'name="csrf_token" value="([^"]+)"',r.text)[1]
r=s.post(url+'/file/17865505',data={'csrf_token':csrf},headers={'Referer':download},timeout=30);r.raise_for_status()
asset_url=r.json()['url']
r=s.get(asset_url,timeout=90);r.raise_for_status()
target=root/'Hiyori_1080p_WEBP.zip';target.write_bytes(r.content)
with zipfile.ZipFile(target) as z:
 for outfit in ['outing','schoolsummer','schoolwinter']:
  for expression in ['smile','happy','normal']:
   name=f'hiyori_{outfit}_{expression}.webp'
   (root.parents[1]/'assets/media'/name).write_bytes(z.read('Hiyori_1080p_WEBP/'+name))
print('Nine Hiyori sprites integrated into app assets.')
