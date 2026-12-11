'use strict';
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const assets = path.resolve(__dirname, '../../assets');
const types = {'.html':'text/html','.css':'text/css','.js':'text/javascript','.json':'application/json','.jpg':'image/jpeg','.svg':'image/svg+xml','.woff2':'font/woff2','.woff':'font/woff','.ttf':'font/ttf','.webp':'image/webp','.png':'image/png'};
const photo = fs.readFileSync(path.join(assets,'media/sakura-sky.jpg')).toString('base64');
function cover(alt) {
 const title = alt ? '夕焼けの坂道' : '放課後のラジオ';
 return `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="600" viewBox="0 0 600 600"><rect width="600" height="600" fill="#efead9"/><svg x="22" y="22" width="556" height="418" viewBox="0 0 556 418"><image width="556" height="418" preserveAspectRatio="xMidYMid slice" href="data:image/jpeg;base64,${photo}"/><rect width="556" height="418" fill="${alt?'#dd8748':'#344e83'}" opacity=".20"/><circle cx="477" cy="98" r="42" fill="#f6d2a2" opacity=".8"/></svg><g fill="#353c47"><text x="26" y="473" font-family="monospace" font-size="14" letter-spacing="3">YUGURE RECORDS   /   SIDE ${alt?'B':'A'}</text><text x="22" y="537" font-family="serif" font-weight="bold" font-size="54">${title}</text><path d="M26 556h548" stroke="#353c47"/><text x="26" y="580" font-family="monospace" font-size="13" letter-spacing="2">AFTER SCHOOL SESSIONS</text></g></svg>`;
}
function printedCover(id){
 const night=['night','sky'].includes(id);
 const base=night?'#192c49':'#ed9b72',ink=night?'#ebdda5':'#402f46';
 const title=night?'夜間飛行':'帰り道';
 const motif=night?'<circle cx="402" cy="196" r="88" fill="#e8bd72"/><path d="M0 410 190 240 320 360 470 215 600 320V490H0Z" fill="#536879"/><path d="m0 460 280-180 320 132v100H0z" fill="#31435e"/>':'<circle cx="390" cy="219" r="113" fill="#f3d499"/><path d="M0 425 600 235v58L0 515Z" fill="#826a79"/><path d="m0 533 600-206v25L0 568Z" fill="#67556b"/>';
 return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 600"><rect width="600" height="600" fill="${base}"/>${motif}<g fill="${ink}" font-family="serif"><text x="32" y="78" font-size="48">${title}</text><text x="34" y="110" font-family="monospace" letter-spacing="3" font-size="15">${night?'NIGHT FLIGHT':'THE WAY HOME'}</text></g></svg>`;
}
const server = http.createServer((req,res)=>{
 let name;
 try { name=decodeURIComponent(new URL(req.url,'http://localhost').pathname); } catch { res.writeHead(400).end();return; }
 if(name.startsWith('/record-cover/')){
  const id=name.slice('/record-cover/'.length,-4);
  if(!['radio','letter','hill','window','night','sky'].includes(id)){res.writeHead(404).end();return;}
  res.writeHead(200,{'content-type':'image/svg+xml'}).end(['radio','letter'].includes(id)?cover(false):printedCover(id));return;
 }
 if(name==='/review'){res.writeHead(200,{'content-type':'text/html; charset=utf-8'}).end(fs.readFileSync(path.join(__dirname,'review.html')));return;}
 if(name==='/preview-bridge.js'){res.writeHead(200,{'content-type':types['.js']}).end(fs.readFileSync(path.join(__dirname,'bridge.js')));return;}
 const file=path.resolve(assets,'.'+(name==='/'?'/index.html':name));
 if(!file.startsWith(assets+path.sep)||!fs.statSync(file,{throwIfNoEntry:false})?.isFile()){res.writeHead(404).end();return;}
 res.setHeader('content-type',(types[path.extname(file)]||'application/octet-stream')+(['.js','.html','.css','.json'].includes(path.extname(file))?'; charset=utf-8':''));
 if(file===path.join(assets,'index.html'))res.end(fs.readFileSync(file,'utf8').replace('</head>','<script src="/preview-bridge.js"></script></head>'));
 else fs.createReadStream(file).pipe(res);
});
server.listen(Number(process.argv[2]||48731),'127.0.0.1',()=>console.log('Kotobloom preview http://127.0.0.1:'+server.address().port+'/'));
