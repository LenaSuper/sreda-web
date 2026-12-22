/* SREDA WEB — 8.4 s
   Подключение на главной перед </body>
   <script defer src="/sreda-motion.js"></script>
   Скрипт заменит содержимое .hero .scene после первой успешной отрисовки.
   Для удаления достаточно убрать подключение. Библиотеки не требуются.
*/
(()=>{
'use strict';
/* SREDA WEB, hero illustration. Coordinates in a 720 x 740 artboard. */
function drawSreda(g,time,px=0,py=0){
  const PI=Math.PI,TAU=2*PI,sin=Math.sin,cos=Math.cos, t=time%8.4, phase=t/8.4*TAU;
  const yellow='#ffca00',ink='#171714',paper='#f7f5ef';
  const unit=x=>Math.max(0,Math.min(1,x)), step=(a,b)=>{let x=unit((t-a)/(b-a));return x*x*(3-2*x)};
  const bump=(a,b,c)=>step(a,b)-step(b,c);
  const grad=(l,colors)=>{colors.forEach((v,i)=>Array.isArray(v)?l.addColorStop(...v):l.addColorStop(i/(colors.length-1),v));return l};
  const linear=(x,y,X,Y,...colors)=>grad(g.createLinearGradient(x,y,X,Y),colors);
  const radial=(x,y,r,...colors)=>grad(g.createRadialGradient(x,y,0,x,y,r),colors);
  const fill=c=>{g.fillStyle=c;g.fill()};
  const stroke=(c,w=1)=>{g.strokeStyle=c;g.lineWidth=w;g.stroke()};
  const box=(x,y,w,h,r,c,line,width)=>{g.beginPath();g.roundRect(x,y,w,h,r);if(c)fill(c);if(line)stroke(line,width)};
  const oval=(x,y,w,h,c,line,width)=>{g.beginPath();g.ellipse(x,y,w,h,0,0,TAU);if(c)fill(c);if(line)stroke(line,width)};
  const dot=(x,y,r,c)=>oval(x,y,r,r,c);
  const path=(p,c,w)=>{g.beginPath();g.moveTo(p[0],p[1]);for(let i=2;i<p.length;i+=2)g.lineTo(p[i],p[i+1]);stroke(c,w)};
  const type=(str,x,y,size,weight=500,c=ink,space=0,face='Arial')=>{
    g.fillStyle=c;g.font=weight+' '+size+'px '+face+', sans-serif';g.letterSpacing=space+'px';g.fillText(str,x,y);g.letterSpacing='0px'
  };
  const at=(x,y,angle=0,k=1)=>{g.save();g.translate(x,y);g.rotate(angle);g.scale(k,k)};
  const end=()=>g.restore();
  const shadow=(x,y,r,alpha=.22)=>{const d=Math.hypot(g.getTransform().a,g.getTransform().b);g.shadowOffsetX=x*d;g.shadowOffsetY=y*d;g.shadowBlur=r*d;g.shadowColor='rgba(36,24,7,'+alpha+')'};
  const clear=()=>{g.shadowColor='transparent';g.shadowBlur=g.shadowOffsetY=g.shadowOffsetX=0};
  const metal=linear(0,-300,0,310,'#353432',[.015,'#9b9997'],[.04,'#fffef9'],[.06,'#393939'],[.105,'#111'],[.19,'#777675'],[.26,'#d7d4d1'],[.47,'#777573'],[.6,'#282826'],[.84,'#636360'],[.91,'#24221c'],[.945,'#ede7d8'],[.965,'#8e8d8a'],[.985,'#161515'],'#aaa9a1');
  const press=bump(3.43,3.57,3.82),success=step(3.56,3.94)-step(6.6,7.14);
  const turn=cos(phase+.25), tilt=mobileHero.matches ? 0 : -.16-.082*turn+.032*px+.018*press;
  const cx=mobileHero.matches ? 360 : 344+14*sin(phase-.9)+px*9,cy=370+10*cos(phase+.2)+py*7+6*press;
  const pitch=.057+.036*sin(phase+.4)+.023*py, yaw=.36+.178*turn+.075*px;
  const sx=cos(yaw)*(1-.016*press),sy=cos(pitch)*(1-.016*press);
  const screenPoint=(x,y)=>[cx+x*sx*cos(tilt)-y*sy*sin(tilt),cy+x*sx*sin(tilt)+y*sy*cos(tilt)];
  g.save();g.lineCap='round';g.lineJoin='round';
  // Silk-screened yellow disc and an orbital line in two planes.
  const orbit=phase+.13;
  at(368-px*13,373-py*10,-.49+.08*sin(phase));
  dot(0,0,259+7*sin(phase)+5*press,yellow);
  oval(0,0,347,206,null,'#292822',1.45);
  function sphere(x,y,r,black){
    at(x,y,0,r);
    dot(0,0,1,black?radial(-.45,-.58,1.66,'#777778','#252524',[.51,'#0b0b0b'],[.78,'#030303'],'#57554b'):radial(-.5,-.65,1.78,'#fff5b6','#ffdb1c','#ffbe00','#b86a00','#ffe287'));
    oval(-.34,-.6,.18,.093,'#ffffff95');end()
  }
  sphere(347*cos(orbit),206*sin(orbit),16+6*sin(orbit),true);
  sphere(-347*cos(orbit),-206*sin(orbit),22-5*sin(orbit),false);
  end();
  function star(x,y,r,angle,c,n=12){
    at(x,y,angle);
    for(let i=0;i<n;i++){g.rotate(TAU/n);g.fillStyle=c;g.fillRect(-r*.103,-r,.206*r,1.02*r)}
    end()
  }
  star(569-px*15,87+12*sin(phase+.25)-py*12-18*success,42-25*success,phase+.085,ink);
  // Smartphone chassis, polished rim, switches, glass and display.
  at(cx,cy,tilt);
  g.scale(sx,sy);
  const edge=26*Math.tan(yaw);
  shadow(3,27,34,.21);box(-156-edge,-304,312,616,55,'#1c1c19');clear();
  for(let i=10;i>=0;i--){
    const u=i/10;box(-156-u*edge,-308+5*u,312,616,54,metal,i===10?'#484740':null,.8);
  }
  for(const yy of [-226,218])box(-156-edge,yy,edge,4,0,'#2c2a26aa');
  for(const [yy,h] of [[-194,25],[-139,48],[-78,48]]){
    box(-158-edge,yy,edge*.65+1,h,4,'#161614','#2e2e2d',1);
    box(-159-edge,yy+1,edge*.5+1,h-3,3,linear(-159-edge,0,-156-edge*.48,0,'#595854','#e9e9e6','#81817d','#2b2924'));
  }
  box(154,-104,5,79,2,'#282723');
  box(-156,-308,312,616,54,linear(-128,-298,98,315,'#131312','#c7c7c6','#4a4946','#161616','#9c9b96'),'#111110',1);
  box(-153,-305,306,610,52,'#080809','#d5d5d3',.9);
  box(-144,-296,288,592,44,linear(-70,-286,96,284,'#fcfbf7',paper,'#eae6de'));g.clip();
  // Product illustration, from the layout drawing to lacquer and chrome.
  function lamp(wire){
    at(0,201+11*(1-step(.57,2.4))+4*sin(phase*2+.6),0,1);
    const line='#a19f96';
    if(!wire){
      dot(4,57,182,radial(4,57,182,'#fff4b7aa','#ffe49544','#ffde7700'));
      if(success>0){g.save();g.globalAlpha=success;dot(0,42,183,radial(0,42,183,'#fffde8','#ffd344a0','#fffca400'));end()}
    }
    const finish=linear(-16,0,16,0,'#71420c','#fbb006','#fff6a3','#ffc605','#be6703','#713700','#ebb727');
    const nickel=linear(-12,-12,12,8,'#676760','#e4dfcd','#444138','#100d09','#fcf8de');
    box(-12,-115,24,29,6,wire?null:nickel,wire?line:null,1.4);
    dot(0,-116,13,wire?'#dfdcd4':radial(-6,-122,21,'#fff','#d9d4c9','#665c4d','#231e18','#e3ded4','#ffcb2b'));
    box(-13,56,26,135,6,wire?null:finish,wire?line:null,1.6);
    g.beginPath();g.moveTo(-137,29);g.bezierCurveTo(-135,-46,-76,-105,0,-105);g.bezierCurveTo(76,-105,135,-46,137,29);
    g.bezierCurveTo(77,51,-77,51,-137,29);g.closePath();
    if(wire)stroke(line,1.6);
    else{
      fill(radial(-74,-58,221,'#fff7a2',[.13,'#ffde22'],[.39,'#ffc500'],[.69,'#e89201'],[.91,'#b55d02'],'#ffb900'));
      g.save();g.clip();
      box(-140,-109,280,149,0,linear(0,-106,0,32,'#fffad1aa',[.1,'#ffffea00'],[.76,'#884e0014'],'#69410055'));
      g.beginPath();g.moveTo(-124,14);g.quadraticCurveTo(-119,-45,-65,-78);g.lineTo(-43,-69);g.quadraticCurveTo(-85,-43,-90,8);g.closePath();
      fill(linear(-117,-18,-56,-12,'#fffefae0','#fffefaef','#fffac367'));
      g.beginPath();g.moveTo(58,-84);g.quadraticCurveTo(110,-55,124,3);stroke('#fff5b34a',3);end();
    }
    oval(0,27,137,21,wire?paper:linear(0,6,0,50,'#c68600','#fff5a8','#fffef2','#fffff5'),wire?line:'#f8c137',1.6);
    g.beginPath();g.moveTo(-76,14);g.bezierCurveTo(-66,99,66,99,76,14);g.quadraticCurveTo(0,4,-76,14);
    if(wire)stroke(line,1.5);
    else{
      fill(linear(0,9,0,80,'#fffffa','#fff194','#ffc400','#c77500','#7e4500'));
      oval(0,19,136,18,radial(0,20,135,'#fffef3bb','#fffac900'));
      if(success){g.save();g.globalAlpha=success;oval(0,25,178,78,radial(0,25,90,'#fff','#fffac592','#fffbb900'));end()}
    }
    end();
  }
  function page(wire){
    const c=wire?'#a7a59f':ink;
    if(wire){
      for(const y of [-166,-128,-90,-52])box(-119,y, y===-90?226:y===-52?153:185,25,5,'#dad8d2');
      box(-119,2,236,48,25,null,c,1.7);
      box(-84,22,93,9,4,'#d3d1c9');
    }else{
      ['Больше','клиентов','для вашего','бизнеса'].forEach((line,i)=>type(line,-120,-141+i*38,40,600,ink,-1.7));
      at(-1,26,0,1-press*.072);
      box(-118,-24,236,48,24,success>.46?ink:yellow);
      if(success>.46){
        type('Отправлено',-86,7,20,600,'#fff',-.6);path([65,0,71,7,85,-8],yellow,3);
      }else{
        type('Оставить заявку',-96,7,19,500,ink,-.55);path([69,0,94,0,85,-9],ink,2.2);path([94,0,85,9],ink,2.2);
      }
      end()
    }
    lamp(wire)
  }
  const wipe=step(.24,2.14)-step(7.23,8.29), y=-200+wipe*510;
  if(wipe<1){g.save();g.beginPath();g.rect(-145,y,290,530);g.clip();page(true);end()}
  if(wipe>0){g.save();g.beginPath();g.rect(-145,-200,290,y+200);g.clip();page(false);end()}
  if(wipe>0&&wipe<1){box(-145,y-12,290,13,0,linear(0,y-12,0,y,'#ffcb0000','#ffcb0059'));path([-144,y,144,y],yellow,3)}
  type('SREDA',-119,-212,20,700,ink,-.8);
  type('Веб-студия',-46,-212,15,400,ink,-.5);
  for(let i=0;i<3;i++)path([99,-226+i*6,119,-226+i*6],ink,2.4);
  type('9:41',-107,-267,14,700,ink,-.4);
  box(-45,-288,90,25,15,'#070708');dot(31,-275.5,6,'#18191d');dot(31,-275.5,3.8,radial(32,-278,5,'#42528a','#141724','#060607'));
  for(let i=0;i<4;i++)box(68+4*i,-270-i*2,3,4+i*2,1.4,ink);
  box(90,-276,20,10,3,null,ink,1);box(91.6,-274.5,17,7,1.6,ink);box(111,-273,1.4,4,1,ink);
  box(-51,281,102,5,3,'#151512');
  let glint=-300+560*(sin(phase-.8)+1)/2;
  box(-145,-300,290,600,0,linear(glint-100,-100,glint+100,-20,'#ffffff00','#ffffff16','#ffffff00'));
  end();
  // Cursor travels on a curved path and touches the CTA in screen coordinates.
  const [tx,ty]=screenPoint(77,32), ease=step(2.07,3.42), leave=step(3.87,4.7);
  const mx=tx+173*(1-ease)+114*leave,my=ty+177*(1-ease)+136*leave-58*sin(ease*PI);
  const ring=step(3.52,4.15);
  if(ring>0&&ring<1){g.save();g.globalAlpha=1-ring;oval(tx,ty,46*ring,46*ring,null,'white',5);end()}
  const cursor=step(1.95,2.35)-step(4.24,4.68);
  if(cursor>0){
    at(mx,my,-.21+.26*(1-ease),cursor*(1-.23*press));shadow(2,7,7,.3);
    g.beginPath();g.moveTo(0,0);for(const [x,y] of [[5,60],[20,45],[31,69],[44,63],[33,40],[55,38]])g.lineTo(x,y);g.closePath();fill(ink);clear();stroke('#fff',4);end()
  }
  // Message arrives after the click. No data leaves this illustration.
  const show=step(3.8,4.38)-step(6.52,7.15);
  if(show>0){
    const pop=show+.058*bump(4.08,4.32,4.66);
    at(528-(1-show)*74-7*px,118+(1-show)*140+5*sin(phase*2)+py*6,.04+.025*cos(phase),.77+.23*pop);
    g.globalAlpha=show;shadow(1,14,26,.21);
    box(-162,-50,324,100,26,'#fff');clear();box(-162,-50,324,100,26,null,'#28251a16',1.2);
    box(-144,-31,62,62,19,yellow);
    box(-130,-12,34,25,5,null,ink,2.6);path([-129,-9,-113,2,-97,-9],ink,2.6);
    type('Новая заявка',-66,-5,23,700,ink,-.6);
    type('Хочу обсудить сайт',-66,21,20,400,'#5d5b55',-.45);
    dot(133,-18,5,yellow);end()
  }
  star(110+10*px,486+11*cos(phase*2)-8*py,35,-phase+.14,ink,10);
  end()
}

const scene=document.querySelector('.hero .scene');
if(!scene||scene.querySelector('[data-sreda-motion]'))return;
const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');
if(!ctx||!ctx.roundRect)return;
const mobileHero=matchMedia('(max-width:740px)');
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
let paused=reduced.matches,visible=true,frame=0,last=null,elapsed=paused?2.88:0,
    x=0,y=0,targetX=0,targetY=0;
canvas.setAttribute('role','img');
canvas.setAttribute('aria-label','На экране телефона из макета собирается сайт. После клика на кнопку появляется пример заявки.');
canvas.dataset.sredaMotion='';
canvas.style.cssText='display:block;width:100%;height:auto;aspect-ratio:720/740;pointer-events:none';
const control=document.createElement('button');
control.type='button';
control.style.cssText='position:absolute;bottom:2%;right:2%;width:44px;height:44px;border-radius:50%;border:1px solid #2222;display:grid;place-items:center;cursor:pointer;background:#fff;color:#20201e;padding:0';
function label(){
  control.title=paused?'Запустить анимацию':'Приостановить анимацию';
  control.setAttribute('aria-label',control.title);
  control.innerHTML='<svg aria-hidden="true" width="17" height="17" viewBox="0 0 20 20" fill="currentColor"><path d="'+(paused?'M5 2L18 10L5 18Z':'M4 3H8V17H4ZM12 3H16V17H12Z')+'"/></svg>';
}
function paint(){
  ctx.setTransform(canvas.width/720,0,0,canvas.height/740,0,0);
  ctx.clearRect(0,0,720,740);
  drawSreda(ctx,elapsed,x,y)
}
function resize(){
  const density=Math.min(2,window.devicePixelRatio||1);
  const width=Math.min(1440,Math.round((scene.clientWidth||624)*density));
  canvas.width=width;canvas.height=Math.round(width*740/720);paint()
}
function run(now){
  frame=0;
  if(paused||!visible||document.hidden||!canvas.isConnected){last=null;return}
  const dt=last===null?0:Math.min(.08,(now-last)/1000);
  if(last===null||dt>=.015){
    last=now;elapsed=(elapsed+dt)%8.4;
    const k=1-Math.exp(-dt*7);
    x+=(targetX-x)*k;y+=(targetY-y)*k;paint()
  }
  frame=requestAnimationFrame(run)
}
function sync(){
  cancelAnimationFrame(frame);frame=0;last=null;
  if(!paused&&visible&&!document.hidden)frame=requestAnimationFrame(run)
}
control.onclick=()=>{paused=!paused;label();sync()};
function changePreference(){paused=reduced.matches;if(paused){elapsed=2.88;x=y=targetX=targetY=0;paint()}label();sync()}
if(reduced.addEventListener)reduced.addEventListener('change',changePreference);
else reduced.addListener(changePreference);
scene.addEventListener('pointermove',ev=>{
  if(paused||ev.pointerType==='touch')return;
  const r=scene.getBoundingClientRect();targetX=2*(ev.clientX-r.left)/r.width-1;targetY=2*(ev.clientY-r.top)/r.height-1
},{passive:true});
scene.addEventListener('pointerleave',()=>{targetX=targetY=0});
label();resize();
scene.replaceChildren(canvas,control);
if(window.ResizeObserver)new ResizeObserver(resize).observe(scene);
else window.addEventListener('resize',resize);
if(window.IntersectionObserver)new IntersectionObserver(items=>{visible=items[0].isIntersecting;sync()}).observe(scene);
document.addEventListener('visibilitychange',sync);
sync();

})();