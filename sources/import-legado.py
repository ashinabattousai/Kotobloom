"""Import the validated search, catalog and text rules, without scripts or account data."""
import argparse
import hashlib
import io
import json
import sys
import zipfile
from pathlib import Path
from urllib.parse import urlsplit

# The adapter accepts just this declarative subset of Legado 3.25.
RULES = {
    'ruleSearch': {'bookList':'.tui_1_item','name':'.title a@text','author':'.author@text',
                   'bookUrl':'a@href','intro':'p@text'},
    'ruleBookInfo': {'name':'[property="og:novel:book_name"]@content',
                     'author':'[property="og:novel:author"]@content'},
    'ruleToc': {'chapterList':'.list ul li a','chapterName':'text','chapterUrl':'href'},
    'ruleContent': {'content':'.text@html','nextContentUrl':'text.下一页@href'},
}

def extract(rows):
    found = {}
    for row in rows:
        raw = row.get('bookSourceUrl','')
        name = row.get('bookSourceName','')
        if '番茄' in name or not ('起点' in name or '笔趣阁' in name):
            continue
        url = row.get('searchUrl') or ''
        key = hashlib.sha256(raw.encode()).hexdigest()[:20]
        if ('起点' in name and urlsplit(raw.split('#')[0]).hostname=='www.qidian.com'
                and '/soushu/{{key}}.html' in url):
            found.setdefault('qd',dict(id=key,name='起点中文网',group='起点',
                                        base='https://m.qidian.com/',mobileQidian=True))
        elif ('笔趣阁' in name and raw=='https://www.biquge7.xyz/'
              and url=='/search?keyword={{key}}&page={{page}}'):
            if not all((row.get(section) or {}).get(k)==v for section,fields in RULES.items()
                       for k,v in fields.items()):
                continue
            fields={section:{k:row[section][k] for k in rule} for section,rule in RULES.items()}
            found['b7']=dict(id=key,name='笔趣阁7',group='笔趣阁',base=raw,
                             adapter='legado-b7',searchUrl=url,**fields)
    return [found[k] for k in ('qd','b7') if k in found]

def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('backup',help='backup.zip, bookSource.json or - for stdin')
    parser.add_argument('output',type=Path)
    args=parser.parse_args()
    data=io.BytesIO(sys.stdin.buffer.read() if args.backup=='-' else Path(args.backup).read_bytes())
    if zipfile.is_zipfile(data):
        with zipfile.ZipFile(data) as z:
            rows=json.loads(z.read('bookSource.json'))
    else:
        rows=json.loads(data.getvalue())
    sources=extract(rows)
    if not sources:
        raise ValueError('No supported whole-book search rule found')
    args.output.write_text(json.dumps(sources,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
    print('Imported', [s['name'] for s in sources])

if __name__=='__main__':
    main()
