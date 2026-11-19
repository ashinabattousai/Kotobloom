"""Fetch pinned Wordset sources with bounded resumable HTTP ranges."""
from pathlib import Path
import concurrent.futures, gzip, hashlib, json, os, subprocess, urllib.request
ROOT=Path(__file__).resolve().parents[1]
DEST=ROOT/'resources/upstream/wordset';DEST.mkdir(exist_ok=True)
TEMP=Path(os.environ['TEMP'])/'kotobloom-wordset-download';TEMP.mkdir(exist_ok=True)
def get(url):
    return urllib.request.urlopen(urllib.request.Request(url,headers={'User-Agent':'Kotobloom-data-build'}),timeout=20).read()
record=DEST/'source.json'
revision=json.loads(record.read_text())['revision'] if record.exists() else json.loads(get('https://api.github.com/repos/wordset/wordset-dictionary/commits/master'))['sha']
tree=json.loads(get(f'https://api.github.com/repos/wordset/wordset-dictionary/git/trees/{revision}?recursive=1'))
entry=next(e for e in tree['tree'] if e['path']=='allwords_wordset.json.gz')
source=DEST/'allwords_wordset.json.gz';size=entry['size'];chunk=262144
def fetch(index):
    start=index*chunk;end=min(size,start+chunk)-1;part=TEMP/f'{revision}-{index:03}.part'
    if not part.exists() or part.stat().st_size!=end-start+1:
        prefix=Path(os.environ['TEMP'])/'wordset-allwords.json.gz.download'
        if prefix.exists() and prefix.stat().st_size>=end+1:
            with prefix.open('rb') as f:f.seek(start);part.write_bytes(f.read(end-start+1))
        else:
            for attempt in range(5):
                result=subprocess.run(['curl.exe','-4','-f','-sS','-L','-r',f'{start}-{end}','--connect-timeout','8','--max-time','40','-o',str(part),f'https://raw.githubusercontent.com/wordset/wordset-dictionary/{revision}/allwords_wordset.json.gz'])
                if result.returncode==0 and part.stat().st_size==end-start+1:break
            else:raise RuntimeError(f'Download chunk {index} failed')
    return part
if not source.exists():
    with concurrent.futures.ThreadPoolExecutor(max_workers=5) as executor:parts=list(executor.map(fetch,range((size+chunk-1)//chunk)))
    body=b''.join(p.read_bytes() for p in parts)
    if hashlib.sha1(f'blob {len(body)}\0'.encode()+body).hexdigest()!=entry['sha']:raise ValueError('Git source hash mismatch')
    json.loads(gzip.decompress(body));source.write_bytes(body)
for name in ['LICENSE','Readme.md']:
    if not (DEST/name).exists():(DEST/name).write_bytes(get(f'https://raw.githubusercontent.com/wordset/wordset-dictionary/{revision}/{name}'))
record.write_text(json.dumps({'repository':'https://github.com/wordset/wordset-dictionary','revision':revision,'license':'CC BY-SA 4.0; includes Princeton WordNet 3.0 notice','gitBlob':entry['sha'],'sha256':{p.name:hashlib.sha256(p.read_bytes()).hexdigest() for p in [source,DEST/'LICENSE',DEST/'Readme.md']}},indent=2),encoding='utf-8')
print('Wordset source verified:',revision,source.stat().st_size,flush=True)
