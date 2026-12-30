/* Pure, allocation-free shape intersection. Segment parameters are [0,1]. */
(function(root){
'use strict';
const INF=Infinity;
function ball(x,y,z,dx,dy,dz,cx,cy,cz,rx,ry,rz){
 x=(x-cx)/rx;y=(y-cy)/ry;z=(z-cz)/rz;dx/=rx;dy/=ry;dz/=rz;
 const c=x*x+y*y+z*z-1;if(c<=0)return 0;
 const a=dx*dx+dy*dy+dz*dz,b=x*dx+y*dy+z*dz,d=b*b-a*c;
 if(a<=1e-12||d<0||b>=0)return INF;
 const t=(-b-Math.sqrt(d))/a;return t>=0&&t<=1?t:INF;
}
function box(x,y,z,dx,dy,dz,cx,cy,cz,rx,ry,rz){
 let lo=0,hi=1,a,b;
 x-=cx;y-=cy;z-=cz;
 if(Math.abs(dx)<1e-10){if(Math.abs(x)>rx)return INF;}else{a=(-rx-x)/dx;b=(rx-x)/dx;lo=Math.max(lo,Math.min(a,b));hi=Math.min(hi,Math.max(a,b));}
 if(Math.abs(dy)<1e-10){if(Math.abs(y)>ry)return INF;}else{a=(-ry-y)/dy;b=(ry-y)/dy;lo=Math.max(lo,Math.min(a,b));hi=Math.min(hi,Math.max(a,b));}
 if(Math.abs(dz)<1e-10){if(Math.abs(z)>rz)return INF;}else{a=(-rz-z)/dz;b=(rz-z)/dz;lo=Math.max(lo,Math.min(a,b));hi=Math.min(hi,Math.max(a,b));}
 return lo<=hi?lo:INF;
}
function cylinder(x,y,z,dx,dy,dz,cx,cy,cz,r,h){
 x-=cx;y-=cy;z-=cz;let lo=0,hi=1;
 if(Math.abs(dy)<1e-10){if(Math.abs(y)>h)return INF;}else{const a=(-h-y)/dy,b=(h-y)/dy;lo=Math.max(lo,Math.min(a,b));hi=Math.min(hi,Math.max(a,b));}
 const c=x*x+z*z-r*r,a=dx*dx+dz*dz,b=x*dx+z*dz,d=b*b-a*c;
 if(a<1e-12){if(c>0)return INF;}else{if(d<0)return INF;const k=Math.sqrt(d);lo=Math.max(lo,(-b-k)/a);hi=Math.min(hi,(-b+k)/a);}
 return lo<=hi?lo:INF;
}
function cap(x,y,z,dx,dy,dz,ax,ay,az,bx,by,bz,r){
 const ux=bx-ax,uy=by-ay,uz=bz-az,l=ux*ux+uy*uy+uz*uz;
 if(l<1e-10)return ball(x,y,z,dx,dy,dz,ax,ay,az,r,r,r);
 const px=x-ax,py=y-ay,pz=z-az,m=(px*ux+py*uy+pz*uz)/l,n=(dx*ux+dy*uy+dz*uz)/l;
 const qx=px-m*ux,qy=py-m*uy,qz=pz-m*uz,vx=dx-n*ux,vy=dy-n*uy,vz=dz-n*uz;
 const c=qx*qx+qy*qy+qz*qz-r*r,a=vx*vx+vy*vy+vz*vz,b=qx*vx+qy*vy+qz*vz,disc=b*b-a*c;
 let t=INF;
 if(c<=0&&m>=0&&m<=1)t=0;
 else if(a>1e-12&&disc>=0){const u=(-b-Math.sqrt(disc))/a;if(u>=0&&u<=1&&m+n*u>=0&&m+n*u<=1)t=u;}
 return Math.min(t,ball(x,y,z,dx,dy,dz,ax,ay,az,r,r,r),ball(x,y,z,dx,dy,dz,bx,by,bz,r,r,r));
}
const shapes={
 screamer:[[0,0,.43,-.12,.49,.42,1.08],[0,0,.78,1.01,.29,.35,.30],[0,0,.53,.69,.36,.32,.40]],
 tough:[[1,0,1.5,0,1.33,1.5,.46]],
 still:[[2,0,.72,0,0,1.79,0,.28],[0,-.16,1.99,.02,.25,.22,.24],[2,-.12,.72,0,-.18,.17,.05,.095],[2,.12,.72,0,.18,.23,.05,.095]],
 swift:[[0,0,.71,.79,.32,.43,.30],[2,0,.93,-.78,0,1.48,-.35,.26],[2,0,1.48,-.35,0,1.48,.36,.28],[2,0,1.48,.36,0,.93,.78,.25]],
 normal:[[2,0,.32,0,0,2.19,0,.35],[0,0,2.504,.186,.28,.34,.27]],
 brute:[[2,0,.43,0,0,2.27,0,.53],[0,-.21,2.504,.186,.32,.35,.31],[0,.254,2.425,.215,.3,.34,.29]]
};
for(const side of [-1,1])for(const end of [-1,1]){
 shapes.swift.push([2,side*.30,.96,end*.66,side*.54,.48,end*.94,.15],[2,side*.54,.48,end*.94,side*.68,.12,end*1.10,.12]);
}
const aim={normal:1.58,brute:1.65,tough:1.48,still:1.28,swift:.71,screamer:.65};
function intersect(g,x,y,z,dx,dy,dz){
 const s=g._hitShape;if(!s)return INF;
 x-=g.x;z-=g.z;y-=g._hitFloor;
 const c=g._hitCos,n=g._hitSin,ix=g._hitIX,iy=g._hitIY;
 const lx=(x*c-z*n)*ix,lz=(x*n+z*c)*ix,ldx=(dx*c-dz*n)*ix,ldz=(dx*n+dz*c)*ix;
 y*=iy;dy*=iy;
 const inv=g._hitInvert;if(inv){y=2.33-y;dy=-dy;}
 const pad=.06*Math.max(ix,iy);let best=INF;
 for(let i=0;i<s.length;i++){const q=s[i];
  const t=q[0]===0?ball(lx,y,lz,ldx,dy,ldz,q[1],q[2],q[3],q[4]+pad,q[5]+pad,q[6]+pad):
   q[0]===1?box(lx,y,lz,ldx,dy,ldz,q[1],q[2],q[3],q[4]+pad,q[5]+pad,q[6]+pad):
   cap(lx,y,lz,ldx,dy,ldz,q[1],q[2],q[3],q[4],q[5],q[6],q[7]+pad);
  if(t<best)best=t;
 }
 return best;
}
root.ToukokuCombat={ball,box,cylinder,cap,shapes,aim,intersect};
})(typeof window==='undefined'?globalThis:window);
