'use strict';
// Additional original short reads in the embedded Android edition.
if(typeof window.Android?.rhineControl==='function' && typeof Intl.Segmenter==='function'){
  const editions=[
    ['月の港','汐見 遥','#44758a','#f7dfad','#466176','#182f45','港に着くと、船はもう出ていた。','波が静かになるまで、二人は桟橋に座っていた。','次の船には、月も一緒に乗るらしい。'],
    ['山の手紙','森川 律','#bd804b','#ffe2aa','#aa5331','#582c27','山小屋の窓に、手紙が一通置いてあった。','差出人の名前はない。','封を開けると、去年の秋がこぼれた。'],
    ['夏の窓辺','小野 葵','#659c9c','#ffefd2','#437e7c','#174c53','窓辺に置いた水が、午後の光を集めている。','遠くで鳴る風鈴が、ふいに止まった。','夏休みが、あと一日だけ伸びた気がした。'],
    ['雪明かり','雪村 澪','#969bb8','#fff7e2','#697395','#373656','雪が降る夜は、電気を消して本を読む。','白い庭がページを照らしてくれるからだ。','朝までに、一つの物語が終わった。'],
    ['花の駅','柳 春乃','#ca8491','#ffe8cf','#bf6f76','#723c52','駅の名前を、花の名前だと思っていた。','小さな切符を一枚買って、鈍行に乗った。','降りた先には、確かに花が咲いていた。'],
    ['風の地図','杉野 景','#728c73','#f7edbe','#476e58','#203e36','風にも地図があるのだろうか。','木々の揺れを追って、小さな道に入った。','行き止まりの先に、空が広がっていた。'],
    ['遠い灯台','島田 海','#436383','#f4bd85','#67596a','#222c49','町に一つだけ残った灯台がある。','船の来ない日にも、灯りはともる。','帰る場所を忘れないように。'],
    ['金色の丘','秋野 薫','#cd934b','#ffefc4','#a06b47','#493635','坂の上で、少年が空を見上げた。','手を伸ばすと、草の穂が指をくすぐった。','あの日の丘は、今も金色だ。'],
    ['夜の水面','水野 凪','#465778','#f1ead8','#4b566e','#17263a','夜になると、池にもう一つの町が現れる。','橋の向こうで誰かが手を振った。','私も、そっと手を振り返した。']
  ];
  const tokenizer=new Intl.Segmenter('ja',{granularity:'word'});
  const samples=editions.map(([title,author,...data],i)=>{
    const tokens=[],pages=data.slice(4).map((text,j)=>{
      const paragraphs=text.split('、').map((part,k,all)=>{
        const line=part+(k<all.length-1?'、':'');
        return Array.from(tokenizer.segment(line),({segment,isWordLike})=>tokens.push([segment,segment,'','',isWordLike?'名词':'标点',''])-1);
      });
      return {heading:['序章','余白','結び'][j],ruby:{},paragraphs};
    });
    return {id:'shelf-demo-'+i,title,author,jacket:[...data.slice(0,4),i],pages,tokens,glosses:{},startPage:0,chapters:pages.map((p,page)=>({title:p.heading,page}))};
  });
  readingBooks.push(...samples);
}
