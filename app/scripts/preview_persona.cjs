'use strict';
// node app/scripts/preview_persona.cjs path/to/preview.html
// Generate a local switcher around the real web UI. The APK does not load this file.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const assets=path.resolve(__dirname,'../assets');
const out=path.resolve(process.argv[2]||'outputs/Kotobloom-Themes.html');
const folder=path.relative(path.dirname(out),assets).replaceAll('\\','/');
if(path.isAbsolute(folder)||out.startsWith(assets+path.sep))throw Error('Choose a location outside app/assets on the project drive');
const samples=process.argv.includes('--media-examples');
if(samples)for(const name of ['en-travel','ja-culture'])for(const ext of ['mp4','png']){
 if(!fs.existsSync(path.resolve(assets,'../../inputs/preview-media',name+'.'+ext)))throw Error('Run node app/scripts/persona-preview/render.cjs first');
}
const glue=`window.previewTheme=(tape,mode,index)=>{
 if(!PersonaUI.enabled(tape)||!['light','dark'].includes(mode))return;
 const changeArt=Number.isInteger(index)&&Boolean(PersonaUI.wallpaperOptions(tape)[index]);
 if(changeArt)state.personaCovers={...state.personaCovers,[tape]:index};
 const routeName=changeArt?'home':document.body.dataset.route;
 state.tapeTheme=tape;
 state.theme=mode;
 if(document.querySelector('dialog[open]'))window.appBack();
 const next=['books','food-diary','music','theater','games'].includes(routeName)?routeName:'home';
 nav(next);
 if(next==='home')window.AppMotion?.navigate(null,'home',false);
 return PersonaUI.wallpaperOptions(tape);
};`;
const hash=crypto.createHash('sha256').update(glue).digest('base64');
const personal=process.argv.includes('--personal-wallpapers');
if(personal&&!fs.existsSync(path.resolve(assets,'../../inputs/personal-wallpapers')))throw Error('Local wallpaper folder is missing');
const html=fs.readFileSync(path.join(assets,'index.html'),'utf8')
 .replace('<html ',personal?'<html data-persona-wallpapers="../../inputs/personal-wallpapers/" ':'<html ')
 .replace('<html ',samples?'<html data-media-examples="../../inputs/preview-media/" ':'<html ')
 .replace('<head>','<head><base href="'+encodeURI(folder).replaceAll('"','%22')+'/">')
 .replace("script-src 'self';","script-src 'self' 'sha256-"+hash+"';")
 .replace('</head>',(samples?'<link rel="stylesheet" href="../scripts/persona-preview/media.css">':'')+'</head>')
 .replace('</body>',(samples?'<script src="../scripts/persona-preview/media.js"></script>':'')+'<script>'+glue+'</script></body>');
const content=html.replaceAll('&','&amp;').replaceAll('"','&quot;');
fs.mkdirSync(path.dirname(out),{recursive:true});
fs.writeFileSync(out,`<!doctype html>
<html lang="zh-CN"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Kotobloom · 主题体验</title>
<style>
*{box-sizing:border-box}body{margin:0;font:14px system-ui,sans-serif;background:#17191e;color:#fff;display:flex;flex-direction:column;align-items:center;height:100dvh}
header{display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:center;width:100%;padding:8px;background:#101115}
button,select{border:none;background:#272930;color:white;padding:8px 14px;border-radius:6px;font:inherit;cursor:pointer}
#samples{border:1px solid #6a7287;background:#1b1f2b;padding:7px 15px}
button[aria-pressed=true]{background:#e9eef9;color:#141820}
[data-tape=p5r][aria-pressed=true]{color:#fff;background:#e60012}
[data-tape=p3r][aria-pressed=true]{color:#04245e;background:#60f5ff}
header strong{margin-right:12px}iframe{visibility:hidden;flex:1;width:100%;min-height:0;border:0}iframe.phone{width:min(390px,100%)}
@media(max-width:610px){header strong,#size{display:none}header{gap:6px}button,select{font-size:12px;padding:8px}select{max-width:100%}}
</style></head><body><header><strong>Kotobloom</strong><button data-tape="p5r" aria-pressed="true">P5 Royal</button><button data-tape="p3r" aria-pressed="false">P3 Reload</button>
<select id="wall" hidden aria-label="切换主题壁纸"></select>${samples?'<button id="samples">影音示例</button>':''}<button id="mode">切到深色</button><button id="size">手机尺寸</button></header>
<iframe title="Kotobloom 应用预览" srcdoc="${content}"></iframe>
<script>
const frame=document.querySelector('iframe');
let tape='p5r',mode='light';
const wall=document.querySelector('#wall');
function show(index){
 const items=frame.contentWindow.previewTheme(tape,mode,index);
 wall.hidden=!items.length;
 wall.replaceChildren(...items.map((item,i)=>new Option(item.label,i,false,item.selected)));
 frame.style.visibility='visible';
}
wall.onchange=()=>show(wall.selectedIndex);
frame.addEventListener('load',()=>show());
document.querySelector('#samples')?.addEventListener('click',()=>{
 const app=frame.contentWindow;
 if(app.document.querySelector('dialog[open]'))app.appBack();
 app.nav(app.document.body.dataset.route==='music'?'theater':'music');
});
const themes=document.querySelectorAll('[data-tape]');
for(const button of themes)button.onclick=()=>{
 tape=button.dataset.tape;
 for(const b of themes)b.setAttribute('aria-pressed',b===button);
 show();
};
document.querySelector('#mode').onclick=function(){
 mode=mode==='light'?'dark':'light';this.textContent=mode==='light'?'切到深色':'切到浅色';show();
};
document.querySelector('#size').onclick=function(){this.textContent=frame.classList.toggle('phone')?'全宽显示':'手机尺寸'};
</script></body></html>`);
console.log(out);
