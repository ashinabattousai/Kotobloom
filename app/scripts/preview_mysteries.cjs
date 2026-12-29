'use strict';
// Generate a local preview next to the project using the real app and its relative resources.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const assets=path.resolve(__dirname,'../assets');
const out=path.resolve(process.argv[2]||'outputs/灰雾之上-本机体验.html');
const dir=path.relative(path.dirname(out),assets);
if(path.isAbsolute(dir)||out.startsWith(assets+path.sep))throw Error('Choose a location outside app/assets on the project drive');
const base=dir.split(path.sep).map(encodeURIComponent).join('/')+'/';
const init=`state.tapeTheme='lotm';
state.theme=location.search==='?theme=light'?'light':'dark';
nav('home');`;
const hash=crypto.createHash('sha256').update(init).digest('base64');
const html=fs.readFileSync(path.join(assets,'index.html'),'utf8')
 .replace('<head>','<head><base href="'+base+'">')
 .replace("script-src 'self';","script-src 'self' 'sha256-"+hash+"';")
 .replace('<title>放課後テープ</title>','<title>Kotobloom · 诡秘之主 · 灰雾之上</title>')
 .replace('</body>','<script>'+init+'</script></body>');
fs.mkdirSync(path.dirname(out),{recursive:true});
fs.writeFileSync(out,html);
