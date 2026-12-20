"""Verify all chapters of featured novels. Store metadata only, never prose or cookies."""
import json
import re
import sys
import time
from pathlib import Path
from urllib.request import urlopen, Request

PICKS = ['1015724947','1025729016','1021934171','1045015408','1050697638','1046493763',
         '1040120786','1040873087','1032732189','1032741188','1026313287','1026582594']
DOMAIN = 'https://m.qidian.com'
AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36'

def read(url):
    time.sleep(0.8)
    with urlopen(Request(url, headers={'User-Agent':AGENT}), timeout=8) as r:
        if r.url != url:
            raise ValueError('redirect')
        return r.read(3000000).decode('utf8')

def check(key):
    s=read(f'{DOMAIN}/book/{key}/catalog/')
    data=json.JSONDecoder().raw_decode(s[s.index('{"pageContext"'):])[0]['pageContext']['pageProps']['pageData']
    chapters=[c for v in data['vs'] for c in v['cs']]
    if (str(data['bookId'])!=key or data['bookStatus']!='完本' or data['salesMode']!=0
            or not chapters or len(chapters)!=data['chapterTotalCnt'] or '_unPay_' in s
            or any(v['vS']!=0 or v['cCnt']!=len(v['cs']) for v in data['vs'])
            or any(c['sS']!=1 or not c['cnt'] for c in chapters)):
        raise ValueError('incomplete or restricted')
    for chapter in chapters:
        cid=chapter['id']
        html=read(f'{DOMAIN}/chapter/{key}/{cid}/')
        part=re.search(f'<main id="c-{cid}"[^>]*>(.*?)</main>',html,re.S)
        if not part or not re.search(r'<p>\s*[^<\s]',part[1]) or re.search(r'登录后|订阅后|[\ue000-\uf8ff]',part[1]):
            raise ValueError(f'unreadable chapter {cid}')
    return [data['bookName'],data['authorInfo']['authorName'],len(chapters)]

if __name__=='__main__':
    result={}
    for key in PICKS:
        try:
            result[key]=check(key)
            print(key,*result[key],flush=True)
        except Exception as error:
            print('omit',key,str(error)[:100],flush=True)
    if not result:
        raise RuntimeError('No verified recommendations')
    Path(sys.argv[1]).write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
