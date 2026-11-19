"""Extract supplied two-up PDF, retaining original page/side and removing ruby only."""
from pathlib import Path
import argparse, collections, hashlib, importlib.metadata, json, logging, unicodedata, re
logging.disable(logging.CRITICAL)
import pdfplumber
ROOT=Path(__file__).resolve().parents[1]
parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument('pdf',type=Path)
parser.add_argument('--title',required=True)
parser.add_argument('--author',required=True)
args=parser.parse_args()
source=args.pdf
leaves=[]
with pdfplumber.open(source) as pdf:
    for index,page in enumerate(pdf.pages):
        # Body glyphs are 10.22pt, furigana <=5.11pt. Preserve larger headings.
        for side in range(2):
            chars=[c for c in page.chars if c['size']>=8 and page.width*side/2<=c['x0']<page.width*(side+1)/2]
            lines=[]
            for c in sorted(chars,key=lambda c:(c['top'],c['x0'])):
                if not lines or abs(c['top']-lines[-1][0])>3:
                    lines.append([c['top'],[c]])
                else:lines[-1][1].append(c)
            base=min((c['x0'] for c in chars if c['text'].strip()),default=0)
            ruby=collections.defaultdict(set)
            for y,cs in lines:
                cs=sorted(cs,key=lambda c:c['x0']);run=[]
                def collect(run):
                    if not run:return
                    reading=sorted([c for c in page.chars if c['size']<8 and 2<y-c['top']<10 and run[0]['x0']-1<(c['x0']+c['x1'])/2<run[-1]['x1']+1],key=lambda c:c['x0'])
                    key=unicodedata.normalize('NFKC',''.join(c['text'] for c in run));value=''.join(c['text'] for c in reading).strip()
                    if value and re.fullmatch('[ぁ-ゖァ-ヶー]+',value):ruby[key].add(value)
                for c in cs:
                    if re.fullmatch('[一-龯々⼀-⿕]',c['text']):run.append(c)
                    else:collect(run);run=[]
                collect(run)
            paragraphs=[];current=''
            for y,cs in lines:
                cs=sorted(cs,key=lambda c:c['x0']);text=unicodedata.normalize('NFKC',''.join(c['text'] for c in cs)).rstrip()
                if not text.strip():continue
                visible=[c for c in cs if c['text'].strip()]
                indented=visible and visible[0]['x0']>base+5
                fresh=indented or text.lstrip().startswith(('「','『')) or text.strip().isdigit()
                if fresh and current:paragraphs.append(current);current=''
                current+=text.lstrip()
            if current:paragraphs.append(current)
            if paragraphs:
                leaves.append({'pdfPage':index+1,'side':'左' if side==0 else '右','paragraphs':paragraphs,'ruby':{k:next(iter(v)) for k,v in ruby.items() if len(v)==1}})
        if (index+1)%25==0:print('extracted PDF pages',index+1,flush=True)
    total=len(pdf.pages)
result={'id':'pancreas','title':args.title,'author':args.author,'pdfPages':total,'sourceSha256':hashlib.sha256(source.read_bytes()).hexdigest(),'leaves':leaves,'dependencies':{n:importlib.metadata.version(n) for n in ['pdfplumber','pdfminer.six']},'extraction':'Two-up left then right; body >=8pt; ruby excluded; NFKC normalizes compatibility radicals. Original PDF retained.'}
(ROOT/'resources/books').mkdir(parents=True,exist_ok=True)
(ROOT/'resources/books/pancreas-text.json').write_text(json.dumps(result,ensure_ascii=False,separators=(',',':')),encoding='utf-8')
print('logical pages',len(leaves),'characters',sum(len(t) for l in leaves for t in l['paragraphs']),flush=True)
