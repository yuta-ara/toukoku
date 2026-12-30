/* Current-stage-only presentation state. No combat state or random calls. */
(function(root){
'use strict';
const clamp=v=>Math.max(0,Math.min(1,v));
const pathDist=(x,z,path)=>{
 let best=Infinity;
 for(let i=1;i<path.length;i++){const a=path[i-1],b=path[i],dx=b[0]-a[0],dz=b[1]-a[1],t=((x-a[0])*dx+(z-a[1])*dz)/(dx*dx+dz*dz);
  if(t>=0&&t<=1)best=Math.min(best,Math.hypot(x-a[0]-t*dx,z-a[1]-t*dz));}
 return best;
};
const paths={inunaki:[[78,81],[84,54],[78,24]],branch:[[84,54],[64,54]],iwojima:[[20,60],[36,60],[48,54],[73,54]],jukai:[[75,25],[81,48],[71,76]]};
const range=(x,z,a,b,c,d)=>x>=a&&x<=b&&z>=c&&z<=d;
function create(id){return {id,next:0,start:-Infinity,armed:true,out:0,lastZ:null,seen:0,lookAt:null,once:false,steps:0,lastStep:-Infinity,echoAt:Infinity,lastEval:-Infinity,nearest:Infinity,wind:1,amb:1,snow:0,north:0,flag:0,roof:0,yomi:-1,arena:0};}
function tick(s,p){
 const {x,z,h,t,danger,q,hidden,yaw,nearest,rank}=p;
 if(t<s.lastEval){Object.assign(s,create(s.id));}
 let inside=false,cd=0,duration=0;
 switch(s.id){
  case 'inunaki':inside=h<=.6&&(pathDist(x,z,paths.inunaki)<=3.2||pathDist(x,z,paths.branch)<=1.8);break;
  case 'stalingrad':inside=h<1&&range(x,z,46,57,60,80);cd=32;duration=3;break;
  case 'iwojima':inside=h<=-3.8&&pathDist(x,z,paths.iwojima)<=1.25;cd=24;duration=1.8;break;
  case 'jukai':inside=h<=-3.5&&pathDist(x,z,paths.jukai)<=1.5;cd=35;duration=1.5;break;
  case 'sekigahara':inside=range(x,z,10,90,35,70)&&nearest<25;cd=20;duration=1.72;break;
  case 'chernobyl':inside=nearest<24&&!hidden;cd=10;duration=4;break;
  case 'tiananmen':inside=h<.6&&range(x,z,30,70,32,68);cd=36;duration=2.68;break;
  case 'railway-memory':inside=h>=0&&range(x,z,35,84,30,51);break;
  case 'hill203':s.wind=danger?1:1+.4*clamp((h-7)/8)*(q<2&&t%4<.7?1: .75);break;
  case 'yomi':
   if(s.lastZ!==null)for(const [i,line] of (z<s.lastZ?[[0,64],[1,50],[2,36]]:[[2,36],[1,50],[0,64]])){
     if(!(s.seen&(1<<i))&&(s.lastZ-line)*(z-line)<=0&&s.lastZ!==z){s.seen|=1<<i;s.yomi=i;s.start=t;}
   }
   s.lastZ=z;break;
  case 'shurakai':s.arena=rank>=10?3:rank>=6?2:rank>=3?1:0;break;
 }
 const was=s.inside;s.inside=inside;s.lastEval=t;
 if(!inside){if(was)s.out=t;if(t-s.out>=2)s.armed=true;if(s.id!=='yomi')s.start=-Infinity;s.steps=0;s.echoAt=Infinity;}
 if(inside&&(s.armed||s.id==='chernobyl')&&t>=s.next&&duration&&!danger){s.start=t;s.next=t+cd;s.armed=false;s.played=false;}
 const age=t-s.start;
 const active=inside&&age>=0&&age<duration&&!danger;
 s.snow=s.id==='stalingrad'&&active?Math.min(1,age/.6,(3-age)/1):0;
 s.north=s.id==='jukai'&&active?Math.sin(age/1.5*Math.PI*2)*.38*(1-age/1.5):0;
 s.amb=s.id==='tiananmen'&&active?1-Math.min(1,age/.18,(2.68-age)/.9):1;
 s.flag=s.id==='sekigahara'&&active?Math.min(1,age/.32,(1.72-age)/.6):0;
 if(s.id==='railway-memory'&&!s.once&&inside){
  const north=Math.abs(Math.atan2(Math.sin(yaw),Math.cos(yaw)));
  if(north<.42){if(s.lookAt==null)s.lookAt=t;if(t-s.lookAt>=1)s.looked=true;}
  else{if(north>1.31&&s.looked){s.once=true;s.roof=1;}s.lookAt=null;}
 }
 if(s.id==='iwojima'&&active&&age>=.6&&!s.played){s.played=true;s.sound='creak';}
 if(s.id==='chernobyl'&&active&&t>=(s.clickAt||0)){
  s.clickAt=t+(nearest<7&&q<2?.32:nearest<14?.65:1.25);s.sound='click';
 }
 if(s.id==='yomi'&&age>=1.8)s.yomi=-1;
}
root.ToukokuStageCues={create,tick};
})(typeof window==='undefined'?globalThis:window);
