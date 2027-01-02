(function(root){
'use strict';
const SIZE=32, STRIDE=.8, LEVEL=99999, MAX_ACTIVE=24;
const key=(i,j)=>i+','+j;
const validCell=(i,j)=>Number.isSafeInteger(i)&&Number.isSafeInteger(j)&&i>=0&&j>=0&&Math.abs(i-j)<=2;
const stepsFor=m=>Math.max(0,Math.floor((m+1e-9)/STRIDE));
const levelFor=s=>{const log=Math.log10(LEVEL)+s*Math.log10(1.01);return {value:log<240?Math.round(LEVEL*Math.pow(1.01,s)):10**(200+log%1),log,shift:log<240?0:Math.floor(log)-200}};
function draw(seed,label){let h=(2166136261^seed)>>>0;for(const c of String(label))h=Math.imul(h^c.charCodeAt(0),16777619);h=Math.imul(h^(h>>>16),0x85ebca6b);h=Math.imul(h^(h>>>13),0xc2b2ae35);return ((h^(h>>>16))>>>0)/4294967296}
function windowFor(m){const cells=[];for(let k=Math.max(0,m-8);k<=m+6;k++)for(let d=-2;d<=2;d++){if((k+d)%2)continue;const i=(k+d)/2,j=k-i;if(validCell(i,j))cells.push({i,j,key:key(i,j)})}return cells}
const edgeKey=(v,x,n)=>v+':'+x+':'+n;
function planChunk(seed,i,j){
 const id=key(i,j), edges=[],inner=[],parent=Array.from({length:16},(_,i)=>i);
 const find=a=>{while(parent[a]!==a)a=parent[a];return a};
 for(let b=0;b<4;b++)for(let a=0;a<4;a++){
  const e=i*32+a*8,n=j*32+b*8,p=b*4+a;
  if(a<3)inner.push({v:'V',x:e+8,n:n+4,a:p,b:p+1});
  if(b<3)inner.push({v:'H',x:e+4,n:n+8,a:p,b:p+4});
 }
 for(const e of inner)e.id=edgeKey(e.v,e.x,e.n);
 inner.sort((a,b)=>((i===0&&j===0&&a.a===0&&a.b===1)?-1:draw(seed,a.id))-((i===0&&j===0&&b.a===0&&b.b===1)?-1:draw(seed,b.id)));
 let extra=2+Math.floor(draw(seed,id+'loops')*3);
 for(const e of inner){const a=find(e.a),b=find(e.b);e.open=a!==b;if(e.open)parent[a]=b;}
 for(const e of inner)if(!e.open&&extra>0){e.open=true;extra--}
 edges.push(...inner);
 for(const side of ['W','E','S','N']){
  const v=side==='W'||side==='E'?'V':'H',bi=i+(side==='E'?1:0),bj=j+(side==='N'?1:0);
  const ni=i+(side==='E'?1:side==='W'?-1:0),nj=j+(side==='N'?1:side==='S'?-1:0);
  const door=1+Math.floor(draw(seed,v+':'+bi+':'+bj)*2);
  for(let k=0;k<4;k++){
   const x=v==='V'?bi*32:i*32+k*8+4,n=v==='H'?bj*32:j*32+k*8+4;
   edges.push({v,x,n,id:edgeKey(v,x,n),open:validCell(ni,nj)&&k===door,neighbor:key(ni,nj),neighborK:ni+nj});
  }
 }
 const rooms=Array.from({length:16},(_,p)=>p).filter(p=>i||j||p===1||(p!==0&&Math.hypot((p%4)*8,Math.floor(p/4)*8)>=12)).sort((a,b)=>draw(seed,id+'room'+a)-draw(seed,id+'room'+b));
 if(!i&&!j){rooms.splice(rooms.indexOf(1),1);rooms.unshift(1)}
 const kinds=['normal','normal','normal','normal','swift','swift','brute','tough','screamer','still'];
 const slots=rooms.slice(0,6).map((p,s)=>({id:id+'/'+s,x:i*32+(p%4)*8+4,z:-(j*32+Math.floor(p/4)*8+4),kind:!i&&!j&&s===0?'normal':kinds[Math.floor(draw(seed,id+'kind'+s)*kinds.length)],status:'new'}));
 return {i,j,id,k:i+j,edges,slots};
}
const api={SIZE,LEVEL,MAX_ACTIVE,key,validCell,stepsFor,levelFor,draw,windowFor,planChunk};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.MazeRules=api;
})(globalThis);
