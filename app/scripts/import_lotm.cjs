'use strict';
// Import inert WebP resources from the author's deck. No embedded JavaScript runs.
const fs=require('node:fs'),path=require('node:path');
const assets=path.resolve(__dirname,'../assets');
const source=fs.readFileSync(process.argv[2],'utf8');
const rows=JSON.parse(source.match(/const DECK = (\[.*?\]);/)[1]);
const back=JSON.parse(source.match(/const CARD_BACK_URI = (".*?");/)[1]);
function webp(url){
  if(!/^data:image\/webp;base64,[a-zA-Z0-9+/=]+$/.test(url))throw Error('Expected WebP');
  const bytes=Buffer.from(url.split(',')[1],'base64');
  if(bytes.toString('ascii',8,12)!=='WEBP')throw Error('Missing WebP header');
  return bytes;
}
if(rows.length!==22)throw Error('Expected 22 arcana');
const dir=path.join(assets,'media/lotm');
fs.mkdirSync(dir,{recursive:true});
// Keep one lossless copy of the supplied bytes for each face. Both
// the scene and the enlarged view use that file, never the entire deck.
const faces=rows.map(({idx,img},i)=>{
  if(idx!==i)throw Error('Unexpected deck order');
  return webp(img);
});
webp(back);
faces.forEach((face,i)=>fs.writeFileSync(path.join(dir,i+'.webp'),face));
fs.writeFileSync(path.join(dir,'back.webp'),webp(back));
