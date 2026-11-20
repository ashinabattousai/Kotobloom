'use strict';

// Individually checked against the local OpenJLPT N2 snapshot. IDs are stable
// learning keys. Changed example text deliberately has no bundled audio path.
const n2Reviewed = {
 'n2-b286c3e278':{meaning:'空隙；空位；空闲时间',contextMeaning:'例句写作「空き」，指字与字之间的空隙。'},
 'n2-a542a76c28':{meaning:'坚持到底；说到底也只是；仅仅',contextMeaning:'这里指一直坚持反对。另一个「席があくまで」是「等到有空位」，不能当作这个副词的例句。',excludedExamples:['席があくまでしばらく待つしかない。']},
 'n2-8c256fc677':{meaning:'举起；列举；取得（成果）；举办',contextMeaning:'「右手を挙げる」是举起右手。'},
 'n2-e62d8e80cc':{meaning:'品尝；体会；亲身感受',contextMeaning:'「スリルを味わう」是体验惊险刺激。'},
 'n2-4d006aea23':{meaning:'变暖；暖和起来（自动词）',contextMeaning:'这里是请对方坐下来暖和一下。'},
 'n2-a7a7a09d5d':{
  meaning:'使室内或身体暖和（他动词）',contextMeaning:'使房间或身体暖和常写作「暖める」；热牛奶通常写作「温める」。',
  example:'寒かったので、ストーブで部屋を暖めた。',translation:'因为天气冷，就用暖炉把房间暖起来了。',
  exampleSource:'本项目编写',tatoebaId:null,excludedExamples:['ミルクを温めてくれませんか。']
 },
 'n2-ac69e2e6fa':{meaning:'理所当然；普通、寻常（名词、ナ形容词）',contextMeaning:'「あたりまえのやり方」指通常的办法。'},
 'n2-18818a506e':{meaning:'各处；到处（可作副词）',contextMeaning:'指在欧洲四处旅行。'},
 'n2-cab6203141':{meaning:'脂肪；油脂',contextMeaning:'「肌が脂っぽい」指皮肤容易出油。'},
 'n2-956a0a55ec':{
  meaning:'在火上烤；用火烘',contextMeaning:'这里指把湿衣服放在火边烘干。',
  example:'彼は濡れた服を火にあぶってかわかした。',translation:'他把湿衣服放在火边烘干了。',
  exampleSource:'OpenJLPT / Tatoeba 101399',tatoebaId:101399,excludedExamples:['それは油であぶられた。']
 },
 'n2-89251f222d':{meaning:'剩余；有余；超出',contextMeaning:'例句中的米和葡萄酒都是供过于求，有剩余。'},
 'n2-796332c2c7':{meaning:'编织；织物（也写作「編み物」）',contextMeaning:'「編み物に精を出す」指专心做编织活。'},
 'n2-488070d93a':{meaning:'危险；险些发生不好的事',contextMeaning:'「危うい所を助かった」指险中获救、逃过一劫。'},
 'n2-3741d0a778':{
  meaning:'梗概；故事大意',contextMeaning:'「小説のあらすじ」是小说的梗概。',
  example:'小説のあらすじを三行でまとめた。',translation:'我用三行概括了小说的大意。',exampleSource:'本项目编写',tatoebaId:null
 },
 'n2-ba30b2fc1e':{meaning:'再次；重新；另外正式地',contextMeaning:'「改めて言う事はない」指没有必要再说一遍。'},
 'n2-89034be6d9':{meaning:'令人感激；让人觉得有帮助',contextMeaning:'「いただければありがたいです」是委婉地说「如果能提供……，我会很感激」。'},
 'n2-8c1e168b75':{
  meaning:'这个那个；各种各样的事（可作副词）',contextMeaning:'「あれこれと話す」指聊各种事情。「かれこれ」是另一个词。',
  example:'彼らはあれこれと話をしています。',translation:'他们在聊各种事情。',exampleSource:'OpenJLPT / Tatoeba 98212',tatoebaId:98212,
  excludedExamples:['もうかれこれ１０時です。']
 },
 'n2-9b0fdc64d8':{
  meaning:'简单、容易；轻率、欠考虑（ナ形容词）',contextMeaning:'「安易に結論を出す」指没充分考虑就下结论。',
  englishMeaning:'easy; simple / simplistic; careless; hasty',
  example:'安易に結論を出すと、大切な点を見落としかねない。',translation:'轻易下结论，可能会漏掉重要的地方。',
  exampleSource:'本项目编写',tatoebaId:null,excludedExamples:['彼は彼女を安易な餌で誘き寄せた。']
 }
};
