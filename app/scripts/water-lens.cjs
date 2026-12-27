'use strict';
// Bake the optical field and eight stages of the wake of Glass Lab B once. The translucent
// centre samples the live rail. Motion, pressure and glint stay independent.
// Regenerate with Node >=20.15. No extra graphics dependencies.
const fs=require('node:fs'),path=require('node:path'),z=require('node:zlib');
// Reserve a transparent gutter even for the fastest movement. The atlas
// must have zero alpha at every cell boundary, including the outer shadow.
const w=324,h=198,rx=138,ry=80,frames=9;
let skew=0;
const band=(d,s)=>Math.exp(-(d*d)/(s*s));
const sat=x=>Math.max(0,Math.min(1,x));
function distance(x,y){
 const speed=Math.abs(skew),tail=Math.max(0,-Math.sign(skew)*x/rx);
 y=(y-.15*skew*Math.min(1,tail)*ry)*(1+.54*tail*tail*speed);
 // The compositor already scales the full drop. Compress only its trailing
 // half here so the water neck stays inside the shared texture rectangle.
 x*=1+speed*(x*skew<0 ? .12 : .18);
 const a=Math.abs(x)-rx+ry,b=Math.abs(y);
 const capsule=Math.hypot(Math.max(0,a),b)-ry;
 const d=.39*capsule+.61*(Math.hypot(x/rx,y/ry)-1)*ry;
 const lobe=Math.hypot(x+skew*.94*rx,y)-ry*(.63-.15*speed);
 const glue=.46*ry,t=Math.max(0,glue-Math.abs(lobe-d))/glue;
 return Math.min(d,lobe)-t*t*glue*.25;
}
// Achromatic surface. Only the rim, reflection and caustics have alpha.
// The scene and the rail supply all colour, even under a pressed finger.
function water(x,y,dark){
 const u=x/rx,v=y/ry,d=distance(x,y);
 const nx=distance(x+.5,y)-distance(x-.5,y),ny=distance(x,y+.5)-distance(x,y-.5);
 const n=Math.max(.6,Math.hypot(nx,ny)),bright=Math.abs((-.42*nx-.91*ny)/n)**5;
 const depth=sat(-d/(ry*n)),inside=sat(.5-d);
 const gutter=sat(Math.min(w/2-Math.abs(x)-2,h/2-Math.abs(y)-2)/10);
 const shadow=dark ? .035 : .105;
 const shade=shadow*band(d-1-y*.034,4.7)*gutter*gutter*(3-2*gutter);
 const lamp=band(v+.74,.13)*band(u+.22+skew*.33,.47);
 const pool=band(v-.76,.135)*band(u-.24-skew*.25,.48);
 const specular=band(u+.52+.22*v,.12)*band(v+.47,.20);
 const edge=band(d+1.95,1.86)*(.55+.45*bright)+.29*band(depth-.15,.083)*(.42+bright);
 const light=sat(inside*(dark ? .80 : 1)*(.58*lamp+.44*pool+.97*specular+edge));
 const alpha=light+shade*(1-light);
 const gray=alpha?Math.round(255*light/alpha):0;
 return [gray,gray,gray,Math.round(alpha*255)];
}
function uint(v){const b=Buffer.alloc(4);b.writeUInt32BE(v);return b;}
function chunk(name,data){
 const body=Buffer.concat([Buffer.from(name),data]);
 return Buffer.concat([uint(data.length),body,uint(z.crc32(body))]);
}
function render(){
const stride=4*w*frames+1,rows=Buffer.alloc(stride*h*2);
for(let y=0;y<2*h;y++)for(let x=0;x<w*frames;x++){
 skew=Math.floor(x/w)/4-1;
 const pixel=water(x%w+.5-w/2,y%h+.5-h/2,y>=h);
 if(pixel[3]&&(x%w<2||x%w>=w-2||y%h<2||y%h>=h-2))throw Error('Clipped water edge');
 rows.set(pixel,y*stride+1+4*x);
}
const png=Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),
 chunk('IHDR',Buffer.concat([uint(w*frames),uint(h*2),Buffer.from([8,6,0,0,0])])),
 chunk('IDAT',z.deflateSync(rows)),chunk('IEND',Buffer.alloc(0))]);
return png;
}
fs.writeFileSync(path.join(__dirname,'../assets/media/water-lens.png'),render());
