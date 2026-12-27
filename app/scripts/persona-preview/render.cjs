'use strict';
// Local preview only. Render procedural backgrounds under two bundled speech
// lessons. Nothing is fetched and no sample enters a user's song library.
const fs=require('node:fs'),path=require('node:path');
const {spawn}=require('node:child_process');
const {once}=require('node:events');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'../../..'),out=path.join(root,'inputs/preview-media');
const fps=24;
function setup(){
 const canvas=document.createElement('canvas'),g=canvas.getContext('2d',{alpha:false});
 canvas.width=800;canvas.height=450;
 let seed=27;
 const rnd=()=>(seed=seed*16807%2147483647)/2147483647;
 const stars=Array.from({length:62},()=>[rnd()*800,rnd()*233,.4+rnd()]);
 const blocks=Array.from({length:80},()=>[rnd()*110+50,rnd()*55+30,rnd()]);
 const ripples=Array.from({length:225},()=>[rnd()*820,rnd()*165,rnd()*16+4,rnd()*5]);
 const rect=(x,y,w,h,col)=>{g.fillStyle=col;g.fillRect(x,y,w,h)};
 const dot=(x,y,r,col)=>{g.beginPath();g.arc(x,y,r,0,Math.PI*2);g.fillStyle=col;g.fill()};
 const line=(x,y,u,v,c,w=1)=>{g.strokeStyle=c;g.lineWidth=w;g.beginPath();g.moveTo(x,y);g.lineTo(u,v);g.stroke()};
 function fade(top,bottom,colors){
  const sky=g.createLinearGradient(0,top,0,bottom);
  colors.forEach((c,i)=>sky.addColorStop(i/(colors.length-1),c));rect(0,top,800,bottom-top,sky);
 }
 function skyline(t,base,speed,color,h){
  const move=t*speed;
  const first=Math.floor(move/52);
  for(let j=-2;j<18;j++){
   const i=(first+j+80)%80,[size,width,salt]=blocks[i],x=Math.round((first+j)*52-move),y=Math.round(base-size*h);
   rect(x,y,width,520,color);
   rect(x+3,y-6,width/3,8,color);
   if(salt>.56)rect(x+width*.3,y-25,2,25,color);
   for(let k=0;k<4;k++)for(let l=0;l<5;l++){
    if((salt*120+k*4+l*7)%13>8)rect(x+6+k*6,y+10+l*9,3,3,'#ffeca390');
   }
  }
 }
 function dusk(t){
  fade(0,450,['#33285b','#e65773','#ffac64','#ffdd97','#542139']);
  dot(601-t*1.7,207+t,74,'#fff3ad');
  for(let i=0;i<8;i++){
   const x=620-i*61-t*(2+i);
   rect(x,72+i*16,185-i*7,1+i%4,'#fff3c865');
  }
  skyline(t,319,8,'#8e3752',.7);skyline(t,371,26,'#492346',.9);
  skyline(t,407,58,'#251738',.7);
  rect(0,373,800,4,'#120d22');
  for(let i=0;i<20;i++)rect(i*50-(t*180)%50,373,4,77,'#140f28');
  for(let i=0;i<4;i++){
   const x=i*430-(t*270)%430;
   rect(x,0,11,450,'#0e1125');rect(x-20,45,100,7,'#0e1125');
   line(x+6,115,x+61,45,'#0e1125',6);
   g.beginPath();g.moveTo(x+55,48);g.quadraticCurveTo(x+270,94,x+485,48);g.strokeStyle='#120e23';g.lineWidth=2;g.stroke();
  }
  rect(0,405,800,45,'#121026');
  for(const x of [245,261,630])line(x,0,x-185,450,'#fff8df15',x===245?22:5);
 }
 function bay(t){
  fade(0,291,['#041754','#1055a1','#14bedc','#bbf8ff']);
  for(const [x,y,r] of stars)dot(x,y,r,'#dcfdffb8');
  dot(217,115-t*.4,48,'#aeffff28');dot(217,115-t*.4,37,'#ddffff');
  for(let i=0;i<3;i++){
   g.fillStyle=['#1c7aaa','#105087','#072d69'][i];g.beginPath();g.moveTo(0,310);
   for(let x=0;x<825;x+=16){const a=x+100*i+t*(i+1);g.lineTo(x,261+8*i+15*Math.cos(a/90)+6*Math.sin(a/24)-Math.abs(x-370)*.08)}
   g.lineTo(810,322);g.fill();
  }
  fade(286,450,['#1bbada','#0873ad','#003364','#001b43']);
  for(const [x,y,w,ph] of ripples){
   const a=x+Math.sin(t+ph)*7;
   rect(a,286+y+Math.sin(t*1.6+ph)*2,w,.7+y/142,Math.abs(a-218)<22+y*.44?'#e8ffffbd':'#52eaff77');
  }
  for(let k=0;k<34;k++){
   const y=k*3.4;rect(209+Math.sin(y+2*t)*y*.29,286+y,17+Math.sin(t*3+y)*11,1.5,'#8affffb9');
  }
  g.beginPath();g.moveTo(447,312);g.lineTo(561,276);g.lineTo(648,263);g.lineTo(800,232);g.lineTo(800,319);g.fillStyle='#071b49';g.fill();
  rect(595,190,23,93,'#e0ffff');rect(608,194,13,84,'#168fbc');rect(595,212,26,12,'#09507d');
  rect(591,182,34,9,'#071637');rect(597,166,21,16,'#e9ffff');rect(592,161,32,6,'#081b4a');rect(605,145,3,16,'#09234b');
  g.save();g.translate(607,174);g.rotate(Math.sin(t*1.2)*.21);
  const glow=g.createLinearGradient(0,0,-500,0);glow.addColorStop(0,'#caffffba');glow.addColorStop(1,'#c5f4ff00');
  g.beginPath();g.moveTo(0,0);g.lineTo(-500,-24);g.lineTo(-500,40);g.fillStyle=glow;g.fill();g.restore();
  for(let i=0;i<4;i++){const x=(t*29+100+25*i)%820,y=148+i*9-Math.sin(t)*7;const dy=Math.cos(t*5+i)*4;line(x,y,x-8,y+dy,'#0b3679',2);line(x,y,x+8,y+dy,'#0b3679',2)}
 }
 window.drawSample=(id,t)=>{
  (id==='en-travel'?dusk:bay)(t);
  return canvas.toDataURL('image/png').split(',')[1];
 };
}
(async()=>{
 fs.mkdirSync(out,{recursive:true});
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined});
 try{
  const page=await browser.newPage();
  await page.evaluate(setup);
  for(const [id,ms] of [['en-travel',9643],['ja-culture',12715]]){
   const file=path.join(out,id+'.mp4');
   const encoder=spawn('ffmpeg',['-nostdin','-loglevel','error','-y','-f','image2pipe','-framerate',String(fps),'-i','pipe:0',
    '-i',path.join(root,'app/assets/lesson-audio',id+'.ogg'),'-c:v','libx264','-crf','19','-preset','fast','-pix_fmt','yuv420p',
    '-c:a','aac','-b:a','96k','-movflags','+faststart','-shortest',file],{stdio:['pipe','ignore','inherit'],windowsHide:true});
   const done=once(encoder,'exit');
   for(let f=0;f<Math.ceil(ms*fps/1000);f++){
    const png=Buffer.from(await page.evaluate(([id,t])=>window.drawSample(id,t),[id,f/fps]),'base64');
    if(f===8)fs.writeFileSync(path.join(out,id+'.png'),png);
    if(!encoder.stdin.write(png))await once(encoder.stdin,'drain');
   }
   encoder.stdin.end();
   const [code]=await done;
   if(code)throw Error('FFmpeg failed for '+id);
   console.log(file,fs.statSync(file).size);
  }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
