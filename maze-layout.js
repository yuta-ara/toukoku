(function(root){
'use strict';
const R=typeof module!=='undefined'&&module.exports?require('./maze-rules'):root.MazeRules;
const H=.5;
const lerp=(a,b,t)=>a+(b-a)*t;
const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
function curve(points){const out=[];for(let i=0;i<points.length-1;i++){const a=points[Math.max(0,i-1)],b=points[i],c=points[i+1],d=points[Math.min(points.length-1,i+2)];const n=Math.ceil(dist(b,c)/1.4);
 for(let j=0;j<n;j++){const t=j/n,t2=t*t,t3=t2*t;const v=k=>.5*((2*b[k])+(-a[k]+c[k])*t+(2*a[k]-5*b[k]+4*c[k]-d[k])*t2+(-a[k]+3*b[k]-3*c[k]+d[k])*t3);out.push({x:v('x'),z:v('z'),r:lerp(b.r,c.r,t)})}}
 return out.concat(points.at(-1))}
function generate(seed,layer){
 const rnd=k=>R.draw(seed,layer+'/'+k),n=6+Math.floor(rnd('n')*3),target=layer===1?115+rnd('length')*20:140+rnd('length')*35,points=[];
 for(let i=0;i<n;i++){let t=i/(n-1),off=i===0||i===n-1?0:(rnd('o'+i)-.5)*35;points.push({x:t*target*.65+off,z:-t*target*.65+off,r:2.8+rnd('w'+i)*1.7})}
 let main=curve(points),len=main.slice(1).reduce((a,p,i)=>a+dist(p,main[i]),0),scale=target/len;
 for(const p of points){p.x=p.x*scale+10;p.z=p.z*scale-10}main=curve(points);
 const paths=[main],rooms=[{...points[0],rx:10,rz:9},{...points.at(-1),rx:8,rz:8}];
 for(let j=0;j<2;j++){const a=points[1+j*2],b=points[Math.min(n-1,3+j*2)],sign=j%2?1:-1,off=sign*(17+rnd('branch'+j)*12);paths.push(curve([a,{x:(a.x+b.x)/2+off,z:(a.z+b.z)/2+off,r:3.7},b]));rooms.push({x:(a.x+b.x)/2+off,z:(a.z+b.z)/2+off,rx:7+rnd('rx'+j)*6,rz:7+rnd('rz'+j)*5})}
 for(let j=1;j<n-1;j+=2){const a=points[j],off=(j%4===1?1:-1)*(12+rnd('dead'+j)*12),b={x:a.x+off,z:a.z+off*.8,r:3};paths.push(curve([a,{x:a.x+off*.55,z:a.z+off*.2,r:3},b]));rooms.push({...b,rx:5+rnd('room'+j)*5,rz:6+rnd('roomz'+j)*5})}
 const all=paths.flat(),minX=Math.floor(Math.min(...all.map(p=>p.x),...rooms.map(p=>p.x-p.rx))-8),maxX=Math.ceil(Math.max(...all.map(p=>p.x),...rooms.map(p=>p.x+p.rx))+8),minZ=Math.floor(Math.min(...all.map(p=>p.z),...rooms.map(p=>p.z-p.rz))-8),maxZ=Math.ceil(Math.max(...all.map(p=>p.z),...rooms.map(p=>p.z+p.rz))+8);
 const nx=Math.round((maxX-minX)/H)+1,nz=Math.round((maxZ-minZ)/H)+1,field=new Float32Array(nx*nz).fill(-10);
 function stamp(x,z,rx,rz){const a=Math.max(0,Math.floor((x-rx-2-minX)/H)),b=Math.min(nx-1,Math.ceil((x+rx+2-minX)/H)),c=Math.max(0,Math.floor((z-rz-2-minZ)/H)),d=Math.min(nz-1,Math.ceil((z+rz+2-minZ)/H));
  for(let j=c;j<=d;j++)for(let i=a;i<=b;i++){const dx=(minX+i*H-x)/rx,dz=(minZ+j*H-z)/rz,sd=(1-Math.hypot(dx,dz))*Math.min(rx,rz),k=j*nx+i;if(sd>field[k])field[k]=sd}}
 for(const p of all)stamp(p.x,p.z,p.r,p.r);for(const p of rooms)stamp(p.x,p.z,p.rx,p.rz);
 // Continuous piecewise-linear field, using the same triangle split as rendering.
 function value(x,z){const u=(x-minX)/H,v=(z-minZ)/H,i=Math.floor(u),j=Math.floor(v);if(i<0||i>=nx-1||j<0||j>=nz-1)return -10;const a=u-i,b=v-j,k=j*nx+i,f=field[k],g=field[k+1],h=field[k+nx],l=field[k+nx+1];return a+b<=1?f+(g-f)*a+(h-f)*b:l+(h-l)*(1-a)+(g-l)*(1-b)}
 const contains=(x,z,r=0)=>value(x,z)>=r+.08;
 function line(x,z,a,b,r=0){const n=Math.max(1,Math.ceil(Math.hypot(a-x,b-z)/.45));for(let i=0;i<=n;i++)if(!contains(lerp(x,a,i/n),lerp(z,b,i/n),r))return false;return true}
 const start=points[0],exit=points.at(-1),themes=[0,1,2,3,4,5].sort((a,b)=>rnd('theme'+a)-rnd('theme'+b)).slice(0,target>150?4:3);
 const theme=(x,z)=>themes[Math.min(themes.length-1,Math.max(0,Math.floor(((x-start.x)-(z-start.z)+3*Math.sin(x*.23+z*.19))/((exit.x-start.x)-(exit.z-start.z))*themes.length)))];
 const slots=[];function slot(x,z){if(!contains(x,z,1.65)||dist({x,z},start)<12||slots.some(p=>dist(p,{x,z})<3.2))return;slots.push({id:layer+'/'+slots.length,x,z,status:'new'})}
 for(const path of paths){let prev=path[0],walk=0;for(let i=1;i<path.length;i++){const p=path[i];walk+=dist(p,prev);prev=p;if(walk<5.6)continue;walk=0;slot(p.x,p.z);const q=path[i-1],a=Math.atan2(p.z-q.z,p.x-q.x)+Math.PI/2;slot(p.x+Math.cos(a)*2.0,p.z+Math.sin(a)*2.0)}}
 for(const p of rooms)for(let j=0;j<8;j++){const a=j*Math.PI/4+rnd('slot'+p.x);slot(p.x+Math.cos(a)*p.rx*.62,p.z+Math.sin(a)*p.rz*.62)}
 slots.sort((a,b)=>dist(a,start)-dist(b,start));
 return {seed,layer,points,main,paths,rooms,start,exit,field,nx,nz,minX,minZ,maxX,maxZ,H,contains,value,line,theme,themes,slots,target};
}
function meshCells(p,visit){const {H,nx,nz,field,minX,minZ}=p;for(let j=0;j<nz-1;j++)for(let i=0;i<nx-1;i++){const k=j*nx+i;if(Math.max(field[k],field[k+1],field[k+nx],field[k+nx+1])<=0)continue;const x=minX+i*H,z=minZ+j*H,a=[x,z,field[k]],b=[x+H,z,field[k+1]],c=[x,z+H,field[k+nx]],d=[x+H,z+H,field[k+nx+1]];for(const tri of [[a,c,b],[d,b,c]]){const poly=[],edges=[];for(let t=0;t<3;t++){const u=tri[t],v=tri[(t+1)%3];if(u[2]>=0)poly.push(u);if((u[2]>=0)!==(v[2]>=0)){const f=u[2]/(u[2]-v[2]),q=[lerp(u[0],v[0],f),lerp(u[1],v[1],f),0];poly.push(q);edges.push(q)}}if(poly.length>=3)visit(poly,edges,x,z)}}}
const api={generate,meshCells,dist};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.MazeLayout=api;
})(globalThis);
