// The same scene geometry drives the offline MP4 render and the browser player.
export function studio(canvas,id){
const W=1280,H=720,ctx=canvas.getContext('2d',{willReadFrequently:true}),pi=Math.PI;
ctx.scale(canvas.width/W,canvas.height/H);
let c=ctx;
const palettes=[['#a991ff','#6044c8','#30216f'],['#85ffe4','#16bdb9','#095877'],['#ffe7a1','#ffa33a','#b64a25']];
const ink='#111634',ice='#f1f5ff',sea='#73f8dd',sun='#ffca60';
const ease=v=>{v=Math.max(0,Math.min(1,v));return v*v*(3-2*v)};
function gradient(x,y,X,Y,...cols){let g=c.createLinearGradient(x,y,X,Y);cols.forEach((v,i)=>g.addColorStop(i/(cols.length-1),v));return g}
function glow(x,y,r,col){let g=c.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,col);g.addColorStop(1,col.slice(0,7)+'00');c.fillStyle=g;c.fillRect(x-r,y-r,2*r,2*r)}
function finish(fill,stroke,w){if(fill){c.fillStyle=fill;c.fill()}if(stroke){c.strokeStyle=stroke;c.lineWidth=w;c.stroke()}}
function rect(x,y,w,h,r,fill,stroke,sw=2){c.beginPath();c.roundRect(x,y,w,h,r);finish(fill,stroke,sw)}
function ell(x,y,w,h,fill,stroke,sw=2){c.beginPath();c.ellipse(x,y,w,h,0,0,pi*2);finish(fill,stroke,sw)}
function line(x,y,X,Y,col,w=3){c.beginPath();c.moveTo(x,y);c.lineTo(X,Y);finish(null,col,w)}
function txt(str,x,y,s,col=ice,align='center'){c.fillStyle=col;c.font='bold '+s+'px system-ui';c.textBaseline='middle';c.textAlign=align;c.fillText(String(str),x,y)}
function local(x,y,f,scale=1,angle=0){c.save();c.translate(x,y);c.scale(scale,scale);c.rotate(angle);f();c.restore()}
function path(pts,fill,stroke,w=2,r=0){
 c.beginPath();const n=pts.length;
 if(r){c.moveTo((pts[0][0]+pts[n-1][0])/2,(pts[0][1]+pts[n-1][1])/2);
 pts.forEach(([x,y],i)=>c.arcTo(x,y,...pts[(i+1)%n],r))}
 else {c.moveTo(...pts[0]);pts.slice(1).forEach(p=>c.lineTo(...p))}
 c.closePath();finish(fill,stroke,w);
}
function deck(x,y,w,h,d,p){
 let [a,b,z]=p;
 const cap=dy=>[[x-w,y+dy],[x,y-h+dy],[x+w,y+dy],[x,y+h+dy]];
 path([cap(0)[0],cap(0)[1],cap(0)[2],cap(d)[2],cap(d)[3],cap(d)[0]],gradient(x-w,y,x+w,y,b,z,b,z),ink,2,9);
 path(cap(0),gradient(x-w*.4,y-h,x+w*.5,y+h,a,b),'#ffffff65',2,10);
}
function coin(x,y,size=1){
 local(x,y,()=>{
 rect(-48,-1,96,15,3,gradient(-48,0,48,0,'#bb5425','#ffd463','#df7536','#ffcc50','#ad4820'));
 ell(0,12,48,19,gradient(-48,0,48,0,'#b95324','#ffc055','#d26e22','#ffb547','#b95324'));
 for(let j=-42;j<=42;j+=7){let dy=18*Math.sqrt(1-(j/48)**2);line(j,dy,j,dy+10,'#a4522170',2)}
 ell(0,0,48,19,gradient(-30,-20,28,22,'#fff4ab','#ffaf29','#fff4a6'),'#ffdf70',2);
 ell(0,0,36,13,'#ffbd43','#c78232',2);path([[-14,-7],[0,7],[14,-7]],'#a65222');
 },size)
}
function pile(x,y,n,t){for(let i=0;i<n;i++){const f=ease(t*2-i*.105);if(f){c.save();c.globalAlpha*=f;coin(x,y-i*14-55*(1-f));c.restore()}}}
function tablet(x,y,w,h,p,face,fn){
 local(x,y,()=>{
 rect(-w/2+7,-h+9,w,h,17,p[2],ink,3);
 rect(-w/2,-h,w,h,17,gradient(-w/2,-h,w/2,0,p[0],p[1]),'#ffffffa0');
 rect(-w/2+9,-h+9,w-18,h-18,11,face);local(0,-h/2,fn);
 },1,-.045)
}
function check(x,y,ok,f){
 local(x,y,()=>{
 const col=ok?sea:'#ff8785';
 ell(0,0,45,45,ok?'#103c4e':'#501f3d',col,4);
 if(ok){line(-21,0,-6,14,col,9);line(-6,14,23,-15,col,9)}
 else{line(-15,-15,15,15,col,9);line(-15,15,15,-15,col,9)}
 },.5+.5*ease(f*2))
}
const grid=()=>{c.fillStyle=gradient(0,0,W,H,'#211854','#10152f','#09243a');c.fillRect(0,0,W,H);
glow(320,180,510,'#643ee34a');glow(1010,410,540,'#008b913a');
for(let i=-11;i<12;i++)for(let j of [-1,1])line(0,330+i*70-j*320,W,330+i*70+j*320,'#aab5ff10',1);
for(let i=0;i<38;i++)ell((i*241)%W,(i*139)%H,2,2,'#cee2ff40');
};
const data={
 ledger:['pile','incoming','sum','10','+5','15'],
 address:['mail','key','accept','A → B','B','✓'],
 payment:['mail','clock','accept','#42','…','#42 ✓'],
 blocks:['cube','hash','cube','#7','ABC','#8'],
 validators:['peers','offline','accept','4','−1','3 ✓'],
 finality:['paper','accept','hash','A + B','✓','#'],
 fees:['pile','incoming','single','6','5','1'],
 rpc:['node','terminal','single','?','0xA','10'],
 escrow:['pile','lock','deny','10','10','0'],
 document:['paper','hash','hash','A','A…','B…'],
 networks:['peers','mail','peers','A','+5 → A','B +0'],
 mission:['lock','accept','pile','10','✓','+10'],
 identity:['peers','cube','lens','ID 7','#20','ID 7'],
 parent:['cube','lens','cube','#15','−1','#14'],
 traffic:['bars','bars','terminal','8','5','−3'],
 dashboard:['cube','bars','gauge','100','50','50%'],
 contract:['mail','terminal','lens','0x…','0x1234','2 B'],
 scale:['single','parts','terminal','1','100','10²'],
 holder:['pile','parts','terminal','2','×100','200'],
 viewer:['terminal','parts','pile','125','÷100','1.25'],
 lookup:['mail','lens','accept','#42','?','1 ✓'],
 logs:['mail','paper','terminal','1','A B C','3'],
 cost:['bars','single','terminal','3','×4 wei','12 wei'],
 support:['cube','cube','tower','#7','#8','#9']
};
function prop(kind,id,i,t,v){
 const p=palettes[i===1?1:0],b=palettes[1],f=ease(t),current=data[id][i+3];
 if(kind==='pile'||kind==='sum'||kind==='incoming'){
 const n=({ledger:[10,5,15],mission:[0,0,10],escrow:[10],fees:[6,5],holder:[2],viewer:[0,0,1]})[id][i];
 if(n>5)pile(-45,-35,Math.min(5,n-5),t);
 if(n>10)pile(44,-35,5,t-.15);
 pile(0,-2,Math.min(n,5),t-.32);return
 }
 if(kind==='single'||kind==='parts'){
 local(0,-80,()=>{
 const w=64*(.84+.16*Math.cos(t*2.1));
 ell(7,6,w,65,'#af5924');ell(0,0,w,65,gradient(-60,-60,56,52,'#fffbc5','#ffae26','#ffe891'),'#ffca5e',3);
 ell(0,0,w*.78,50,'#ffbf47','#d98132',3);
 if(kind==='single')txt('V',0,-1,62,'#ab4c20');else for(let j=0;j<10;j++)line(0,0,w*Math.cos(j*pi/5),64*Math.sin(j*pi/5),'#ae5c20',2);
 },1,Math.sin(t)*.15);return
 }
 if(kind==='cube'||kind==='tower'){
 let count=kind==='tower'?3:1;
 for(let k=0;k<count;k++){
 const y=-116-k*44-65*(1-ease(t-k*.22));let h=count===1?100:34;
 deck(0,y+100-h,104,49,h,p);
 for(let j=0;j<(count===1?3:1);j++){
 let yy=y+100-h+37+j*22;
 line(-77,yy-9,-27,yy+14,'#211956',9);line(-77,yy-9,-27,yy+14,j===1?sea:ice,4);
 ell(39,yy+9,4,5,sea);
 }
 }
 return
 }
 if(kind==='peers'||kind==='offline'){
 const pts=[[0,-152],[85,-98],[0,-42],[-85,-98]];
 pts.forEach(([x,y],j)=>{let [X,Y]=pts[(j+1)%4];line(x,y,X,Y,'#a8a4ff',5);if(j===1||j===3)line(x,y,-x,y,'#69ede9',3)});
 for(const [j,[x,y]]of pts.entries()){
 const bad=kind==='offline'&&j===0;
 deck(x,y-8,38,19,19,bad?['#ffb08f','#e9485b','#86233e']:p);
 ell(x,y-7,12,6,bad?'#702330':sea);if(bad)check(x,y-28,false,f);
 }
 return
 }
 if(kind==='letter'||kind==='mail'||kind==='paper'){
 if(kind==='paper'){
 tablet(0,1,146,177,p,'#efeefe',()=>{
 for(let j=0;j<4;j++)line(-45,-54+j*29,-44+(j===3?42:86)*ease(t*2-j*.2),-54+j*29,'#7868bf',8);
 line(-40,55,9,55,'#13a698',8);if(id==='document')txt('A',40,47,37,'#583cab')
 });return}
 tablet(0,-32,188,125,p,'#c8c9ff',()=>{
 path([[-88,-46],[0,17],[88,-46]],'#fff');line(-84,44,-23,-3,'#776ad9',4);line(84,44,23,-3,'#776ad9',4);
 ell(0,6,24,24,sea,ink,2);txt('V',0,6,22,ink)
 });return
 }
 if(kind==='lock'||kind==='key'){
 if(kind==='key')local(0,-82,()=>{rect(-14,-11,101,23,6,sun);rect(46,5,16,27,4,sun);rect(72,7,15,20,4,sun);ell(-44,0,39,39,gradient(-75,-36,-18,40,'#fff39b','#e57c18'));ell(-44,0,18,18,ink)},1,-.68+.1*Math.sin(t*2));
 else{
 rect(-48,-177,96,116,44,null,'#928ae0',22);rect(-48,-183,96,116,44,null,'#eeeaff',13);
 tablet(0,-6,157,113,p,'#ffbf56',()=>{ell(0,-10,15,15,ink);rect(-6,0,12,28,3,ink)})
 }return
 }
 if(kind==='lens'){
 tablet(-12,-12,144,145,p,'#e5e8ff',()=>{for(let j=-1;j<2;j++)line(-44,j*27,39,j*27,'#796dcc',8)});
 local(15+18*Math.sin(t*2),-99+10*Math.cos(t*2),()=>{line(31,33,75,78,ink,29);line(31,33,75,78,sun,20);ell(0,0,56,56,'#a4f7f580',ink,15);ell(0,0,56,56,null,sea,9);line(-27,-21,-10,-33,'white',6)});return
 }
 if(kind==='bars'){
 const n=Number(current);let total=id==='traffic'?n:id==='cost'?3:5;
 for(let j=0;j<total;j++){let h=(24+92*(j+1)/total)*ease(t*1.5-j*.1);const x=(j-(total-1)/2)*23;rect(x-9,-h-15,18,h+2,5,gradient(x,-h-15,x,-12,sea,p[1]),'#e0fcff75')}
 return
 }
 if(kind==='gauge'||kind==='clock'){
 ell(0,-85,77,77,'#6151ba');ell(0,-91,75,75,'#1a2147',ice,6);
 for(let j=0;j<12;j++)local(0,-91,()=>line(0,-64,0,-54,j%3?ice:sea,4),1,j*pi/6);
 local(0,-91,()=>line(0,0,0,-49,sun,8),1,kind==='clock'?t*1.85:-pi/2*(1-f));
 if(kind==='clock')line(0,-91,30,-75,ice,8);ell(0,-91,10,10,sea);return
 }
 if(kind==='accept'||kind==='deny'){
 tablet(0,0,139,172,p,ice,()=>{for(let j=0;j<3;j++)line(-45,-59+j*21,39,-59+j*21,'#9482df',7)});
 local(36,-52,()=>check(0,0,kind==='accept',t),1.28);return
 }
 rect(-16,-43,32,34,6,'#9187de');rect(-55,-16,110,14,6,'#cdc5fd');
 tablet(0,-34,202,141,p,'#111931',()=>{
 for(let j=0;j<3;j++)ell(-72+j*13,-45,4,4,[sun,sea,'#ff8990'][j]);
 const text=kind==='hash'?current:kind==='node'?'>_':current;
 txt(text,0,3,text.length>4?32:48,sea);
 line(-72,41,72,41,'#3a4265',6);line(-72,41,-71+141*f,41,sea,6)
 })
}
const bg=document.createElement('canvas');bg.width=W;bg.height=H;c=bg.getContext('2d');grid();c=ctx;
const xx=[240,640,1040];
function frame(id,time){
 const rec=data[id],stage=Math.floor(time/6);
 c.drawImage(bg,0,0);c.lineCap='round';c.lineJoin='round';
 for(let j=0;j<2;j++){
  const x=xx[j],y=367;
  for(let k=-1;k<=1;k++){
   line(x,y+k*12,x+400,y+k*12,'#080e25',10);
   line(x,y+k*12,x+400,y+k*12,time<(j+1)*6-1?'#494278':sea,4)
  }
 }
 for(let i=0;i<3;i++){
  const t=time-i*6,active=i===stage,alpha=ease((t+.4)*1.6),x=xx[i];
  local(x,360,()=>{
   ell(0,45,171,74,'#06091b88');
   if(active)glow(0,-40,216,'#37dfdc32');
   deck(0,20,174,82,30,['#545499','#3a347b','#171132']);
   deck(0,10,172,82,14,active?['#d1fff2',sea,'#3384c2']:['#9683fc','#7866c4','#30255e']);
   deck(0,0,173,82,16,['#8980c7','#454485','#232956']);
   path([[-152,0],[0,-71],[152,0],[0,71]],'#292d60','#9999dd',2,12);
   if(alpha>0){
    c.save();c.globalAlpha=alpha;
    ell(0,-6,84,32,'#080e2c77');
    local(0,-5-42*(1-alpha)-(active?5*Math.sin(Math.max(t,0)*2.7):0),()=>prop(rec[i],id,i,Math.max(.01,t),0));c.restore();
   }else{for(let j=-1;j<2;j++)ell(j*21,0,5,4,'#928bd4')}
   rect(-112,151,224,83,21,active?'#acffed':'#1f2146',active?'#d6fff5':'#57548f',2);
   txt(alpha>.4?rec[i+3]:'···',0,192,rec[i+3].length>=6?41:51,active?'#092640':alpha>.4?ice:'#9791bb');
  })
 }
 for(let j=0;j<2;j++){
  const t=(time-(j*6+4.15))/1.85;
  if(t>0&&t<1){
   const stop=j===1&&['escrow','networks'].includes(id),f=stop?.36*Math.sin(t*pi):ease(t);
   const x=xx[j]+400*f,y=264-139*Math.sin(pi*t);glow(x,y,63,'#ffc36b7d');
   if(['fees','escrow','mission','ledger','holder','scale','viewer','cost'].includes(id))coin(x,y,.63);
   else deck(x,y,26,13,19,palettes[1]);
  }
 }
 for(let j=0;j<3;j++){
  const x=72+386*j;
  line(x,655,x+364,655,'#ffffff2d',8);
  if(time>6*j)line(x,655,x+364*Math.min(1,(time-6*j)/6),655,sea,8);
 }
 txt('VERAQIS   /   ACADEMY',70,68,22,'#c5bef4','left');
 for(let j=0;j<3;j++)ell(1086+44*j,68,9,9,j===stage?sea:'#514b8c');
}

return time=>frame(id,Math.min(17.999,Math.max(0,time)));
}
