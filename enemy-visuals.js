/* Toukoku — creature atelier. Visual-only rigs; no game or collision state.
 * Coordinates are in the original apparition rig's local space. +Z faces the player.
 * A separate rank silhouette is built once per pool slot; meshes/materials are shared.
 */
(function(global){
'use strict';
const T=global.THREE;if(!T)return;
const TAU=Math.PI*2, sin=Math.sin,cos=Math.cos,abs=Math.abs,clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v)),g=(x,s)=>Math.exp(-x*x/(s*s)),mix=(a,b,t)=>a+(b-a)*t;
const keys=['tough','screamer','still'], cache=new Map();
const once=(k,fn)=>{if(!cache.has(k))cache.set(k,fn());return cache.get(k)};
const material=(k,color,opts={})=>once('mat:'+k,()=>new T.MeshPhongMaterial({color,shininess:24,specular:0x6a5e57,side:T.DoubleSide,...opts}));
function tex(name,custom=true){return once('tex:'+name,()=>{
 const m=new T.TextureLoader().load(custom?'assets/creature-visuals/'+name+'.webp':'assets/textures/'+name+'_diff.webp');
 if(T.SRGBColorSpace)m.colorSpace=T.SRGBColorSpace;else if(T.sRGBEncoding)m.encoding=T.sRGBEncoding;
 m.anisotropy=2;return m;
})}
const skin=()=>material('skin',0xbaa38a,{map:tex('larva-skin'),shininess:38,emissive:0x282016,emissiveIntensity:.22});
const dark=()=>material('black',0x160c0e,{shininess:12});
const flesh=()=>material('flesh',0x89645d,{map:tex('enemy_tough_skin',false),shininess:42,emissive:0x281211,emissiveIntensity:.25});
const bone=()=>material('bone',0xc3bba1,{map:tex('enemy_still_skin',false),shininess:13});
const hair=()=>material('hair',0x38312d,{map:tex('enemy_still_hair',false),shininess:22});
const amber=()=>material('amber',0xd29048,{shininess:65,emissive:0x75431c,emissiveIntensity:.26});
const rootGroup=(p,x=0,y=0,z=0)=>{const o=new T.Group();o.position.set(x,y,z);if(p)p.add(o);return o};
function mesh(p,geo,mat,x=0,y=0,z=0){const o=new T.Mesh(geo,mat);o.position.set(x,y,z);p.add(o);return o}
function grid(n,m,point,morphs=[]){
 const pos=[],uv=[],colors=[],idx=[],alt=morphs.map(()=>[]);
 for(let j=0;j<=m;j++)for(let i=0;i<=n;i++){
  const u=i/n,v=j/m,q=point(u,v);pos.push(...q.slice(0,3));uv.push(q[3]??u,q[4]??v);
  const c=q[5]??1;colors.push(c,c,c);
  morphs.forEach((fn,k)=>alt[k].push(...fn(u,v,q)));
  const a=j*(n+1)+i,b=a+n+1;if(i<n&&j<m)idx.push(a,a+1,b,b,a+1,b+1);
 }
 const geo=new T.BufferGeometry(),attr=(a,n=3)=>new T.Float32BufferAttribute(a,n);
 geo.setAttribute('position',attr(pos));geo.setAttribute('uv',attr(uv,2));geo.setAttribute('color',attr(colors));geo.setIndex(idx);geo.computeVertexNormals();
 if(alt.length)geo.morphAttributes.position=alt.map(a=>attr(a));
 geo.computeBoundingSphere();return geo;
}
const ball=q=>once('ball'+q,()=>new T.SphereGeometry(1,[9,16,24][q],[6,10,16][q]));
function oval(p,m,q,x,y,z,a,b,c,rz=0){const o=mesh(p,ball(q),m,x,y,z);o.scale.set(a,b,c);o.rotation.z=rz;return o}
function tube(p,key,mat,q,rows,fold=.08){
 const geo=once('tube:'+key+q,()=>{
  const curve=new T.CatmullRomCurve3(rows.map(a=>new T.Vector3(...a.slice(0,3))));
  return grid([8,13,22][q],(rows.length-1)*[2,3,5][q],(u,v)=>{
   const t=v*(rows.length-1),i=Math.min(rows.length-2,Math.floor(t)),w=t-i,p=curve.getPoint(v),axis=curve.getTangent(v);
   const right=new T.Vector3(1,0,0).addScaledVector(axis,-axis.x);
   if(right.lengthSq()<.001)right.set(0,0,1).addScaledVector(axis,-axis.z);
   right.normalize();const front=new T.Vector3().crossVectors(right,axis).normalize(),a=TAU*u;
   const rr=1+fold*(sin(7*a+v*8)*.7+cos(13*a-v*6)*.3);
   p.addScaledVector(right,cos(a)*mix(rows[i][3],rows[i+1][3],w)*rr).addScaledVector(front,sin(a)*mix(rows[i][4],rows[i+1][4],w)*rr);
   return [p.x,p.y,p.z,u,v,.82+.18*sin(7*a+v*8)];
  });
 });return mesh(p,geo,mat);
}
function face(p,kind,q){
 const f=rootGroup(p);
 const mat=material('face-'+kind,0xffffff,{map:tex(kind==='larva'?'larva-face':'still-face'),vertexColors:true,shininess:33,emissive:0x2a241b,emissiveIntensity:.22});
 const geo=once('head:'+kind+q,()=>grid([14,26,44][q],[12,24,38][q],(u,v)=>{
  let a=TAU*(u-.5),y=2*v-1,r=Math.sqrt(Math.max(.0001,1-y*y)),x=sin(a)*r,front=Math.max(0,cos(a));
  let z=.23*r*cos(a);
  let eye=g(abs(x)-.39,.19)*g(y-.19,.10), brow=g(abs(x)-.38,.29)*g(y-.34,.1),nose=g(x,.14)*g(y-.03,.28),tip=g(x,.17)*g(y+.08,.105),cheek=g(abs(x)-.58,.22)*g(y+.09,.24),mouth=g(x,.34)*g(y+.5,.15),lip=g(Math.hypot(x/.38,(y+.49)/.17)-1,.2);
  z+=front*(.029*brow-.044*eye+.043*nose+.072*tip+.035*cheek-.065*mouth+.015*lip);
  return [.238*x*(1-.18*Math.max(0,-y)),.33*y,z,clamp(.5+x*.46,.01,.99),clamp(.5+y*.48,.01,.99),(.25+.75*clamp(front*2.0))*(1-.40*mouth-.22*eye)];
 },[(u,v,a)=>[a[0],a[1]-.045*g(v-.19,.14),a[2]-.018*g(v-.25,.12)]]));
 const skull=mesh(f,geo,mat);
 for(const s of [-1,1]){
  oval(f,skin(),q,s*.225,-.015,.004,.049,.079,.043,s*.14);
  if(q>0)oval(f,dark(),q,s*.090,.065,.202,.037,.015,.014,s*.14);
 }
 return {head:f,open:w=>{skull.morphTargetInfluences[0]=clamp(w)}};
}
function batch(p,geo,mat,count){
 const inst=new T.InstancedMesh(geo,mat,count),o=new T.Object3D();inst.frustumCulled=false;p.add(inst);
 return {inst,set(i,x,y,z,sx,sy,sz,rx=0,ry=0,rz=0){o.position.set(x,y,z);o.scale.set(sx,sy,sz);o.rotation.set(rx,ry,rz);o.updateMatrix();inst.setMatrixAt(i,o.matrix)},done(){inst.instanceMatrix.needsUpdate=true}};
}
function shadow(root,x,z){
 const mat=once('shadow',()=>{const n=32,arr=new Uint8Array(n*n*4);for(let y=0;y<n;y++)for(let x=0;x<n;x++){let i=(y*n+x)*4;arr[i+3]=Math.round(135*Math.pow(clamp(1-Math.hypot(x-15.5,y-15.5)/16),1.5))}const t=new T.DataTexture(arr,n,n);t.needsUpdate=true;t.magFilter=T.LinearFilter;return new T.MeshBasicMaterial({map:t,transparent:true,depthWrite:false})});
 let s=mesh(root,once('plane',()=>new T.PlaneGeometry(1,1)),mat,0,.024,0);s.rotation.x=-Math.PI/2;s.scale.set(x,z,1);
}
function larva(q,rank){
 const root=rootGroup(),body=rootGroup(root),motions=[];
 const bodyMat=material('larva-body',0xd7c2a4,{map:tex('larva-skin'),vertexColors:true,shininess:45,emissive:0x3a281a,emissiveIntensity:.25});
 const len=2.33;
 // Horizontal, continuous cross-section. The last 18% becomes a neck and collarbone.
 function sample(u,v){const a=TAU*u;
  let swell=.84+.16*cos(TAU*(v*6-.35)), taper=Math.pow(Math.max(.0001,sin(Math.PI*clamp(v,.001,.999))),.42);
  const neck=clamp((v-.78)/.22),neckR=mix(1,.46,neck),r=.47*taper*swell*neckR;
  const cy=.075+r*.83+neck*.42,wr=1+.025*sin(17*a+v*21)+.018*cos(31*a-v*13);
  return [r*sin(a)*wr,cy+r*.83*cos(a)*wr,(v-.5)*len,u,v,.76+.24*cos(a*.5)*cos(a*.5)-.13*(1-swell)];
 }
 const wave=(v,phase)=>sin(TAU*(v*1.12)-phase);
 const deform=(p,v,phase)=>[p[0]*(1+.12*wave(v,phase)),.075+(p[1]-.075)*(1+.095*wave(v,phase)),p[2]+.065*wave(v,phase)];
 const geo=once('larva'+q,()=>grid([12,22,36][q],[25,48,82][q],sample,[
  (u,v,p)=>deform(p,v,0),(u,v,p)=>deform(p,v,Math.PI/2),
  (u,v,p)=>deform(p,v,Math.PI),(u,v,p)=>deform(p,v,Math.PI*1.5)]));
 let worm;
 if(rank!==4)worm=mesh(body,geo,bodyMat);
 else {
  // A true opening in the central section, readable in profile even at low LOD.
  for(const [i,lo,hi] of [[0,0,.39],[1,.64,1]])mesh(body,once('larva-hole-end'+q+i,()=>grid([12,22,36][q],24,(u,v)=>{
    let s=sample(u,mix(lo,hi,v));let a=TAU*u,cap=i===0?clamp((1-v)*8):clamp(v*8);s[0]*=cap;s[1]=mix(.43,s[1],cap);return s;
  })),bodyMat);
  const hole=mesh(body,once('hole-ring'+q,()=>new T.TorusGeometry(.34,.15,[7,10,15][q],[15,26,40][q])),bodyMat,0,.47,.03);hole.rotation.y=Math.PI/2;hole.scale.set(1.05,1.12,1);
  const film=mesh(body,once('film',()=>new T.CircleGeometry(.18,20)),material('film',0x382426,{opacity:.34,transparent:true,depthWrite:false}),0,.47,.03);film.rotation.y=Math.PI/2;
  motions.push((t,w)=>{hole.scale.y=1.12*(1-.13*w);hole.scale.z=1+.05*sin(t*4);film.scale.y=1-.2*w});
 }
 const f=face(body,'larva',q),head=f.head;head.scale.set(.92,.92,.92);
 // Neck joins the head to the first body fold; no limb sockets.
 const neck=tube(body,'larva-neck',skin(),q,[[0,.34,.73,.30,.23],[0,.52,.94,.23,.22],[0,.68,1.03,.15,.15],[0,.82,1.04,.13,.13]],.12);
 for(const s of [-1,1])tube(body,'collar'+s,skin(),q,[[s*.02,.55,1.06,.035,.038],[s*.19,.53,1.03,.044,.036],[s*.29,.44,.94,.055,.026]]);
 const num=[12,36,120][q];
 // One shared morphable mesh replaces two instanced spheres per protrusion.
 const papGeo=once('papilla:'+q+':'+(rank===4),()=>{
  const pos=[],colors=[],idx=[],alt=[[],[],[],[]];
  for(let i=0;i<num;i++){
   const j=i%6,index=Math.floor(i/6);let v=.13+j*.127+sin(i*17.1)*.03,a=(index*2.399+j*.66)%TAU;
   if(cos(a)<-.25)a*=.41;if(rank===4&&v>.35&&v<.68)v=v<.5?.30:.73;
   const r=.026+.023*(.5+.5*sin(i*9.7)),p=sample(a/TAU,v),start=pos.length/3;
   for(let ring=0;ring<3;ring++)for(let k=0;k<5;k++){
    const t=k*TAU/5,rr=r*[.73,1,.32][ring],h=r*[0, .75,1.45][ring];
    const off=[sin(a)*h+cos(a)*cos(t)*rr,cos(a)*h-sin(a)*cos(t)*rr,sin(t)*rr];
    pos.push(p[0]+off[0],p[1]+off[1],p[2]+off[2]);
    const shade=[.92,.70,.26][ring];colors.push(shade,shade*.89,shade*.81);
    for(let m=0;m<4;m++){const d=rank===4?p:deform(p,v,m*Math.PI/2);alt[m].push(d[0]+off[0],d[1]+off[1],d[2]+off[2]);}
    if(ring<2){let n=start+ring*5+k,next=start+ring*5+(k+1)%5;idx.push(n,next,n+5,next,next+5,n+5);}
   }
   const off=[sin(a)*r*1.9,cos(a)*r*1.9,0];pos.push(p[0]+off[0],p[1]+off[1],p[2]);colors.push(.12,.085,.06);
   for(let m=0;m<4;m++){const d=rank===4?p:deform(p,v,m*Math.PI/2);alt[m].push(d[0]+off[0],d[1]+off[1],d[2]);}
   for(let k=0;k<5;k++)idx.push(start+10+k,start+10+(k+1)%5,start+15);
  }
  const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));geo.setIndex(idx);geo.computeVertexNormals();
  geo.morphAttributes.position=alt.map(a=>new T.Float32BufferAttribute(a,3));geo.computeBoundingSphere();return geo;
 });
 const pap=mesh(body,papGeo,material('papilla',0xc6ab87,{vertexColors:true,shininess:32}));
 const extras=[];
 if(rank===2)for(let i=0;i<3;i++){
  const o=rootGroup(body,i%2?-.39:.39,.43,.58-i*.53);o.rotation.y=i%2?-Math.PI/2:Math.PI/2;
  const mouth=oval(o,dark(),q,0,0,0,.10,.19,.033);
  oval(o,flesh(),q,0,.18,-.02,.12,.065,.06);
  extras.push((t,w)=>mouth.scale.y=.11+.10*clamp(w*1.3-i*.12+.15*sin(t*4-i)));
 }
 if(rank===3)for(let i=0;i<9;i++){
  const v=.18+i*.066,a=(i%3-1)*.88,p=sample((a/TAU+1)%1,v);
  const sac=oval(body,amber(),q,p[0],p[1]+.09,p[2],.16+(i%3)*.018,.20,.14);
  const vein=oval(sac,dark(),0,0,.1,.91,.055,.73,.055,.35);vein.visible=q>0;
  extras.push((t,w)=>{sac.scale.y=.20*(1+.14*sin(t*2-i*.6)-.17*w);sac.scale.x=.16+(i%3)*.018+.022*w});
 }
 if(rank===5)for(let i=0;i<7;i++){
  const a=i*TAU/7,p=rootGroup(head,0,-.015,-.12);p.rotation.z=a;
  const petal=tube(p,'petal',flesh(),q,[[0,.15,0,.10,.075],[0,.31,.06,.15,.08],[0,.46,.10,.12,.075],[0,.56,-.015,.012,.017]],.14);
  extras.push((t,w)=>{p.rotation.x=.10+.27*clamp(w*1.6-i*.085)+.04*sin(t*3-i);petal.scale.y=1+.05*sin(t*3-i)});
 }
 shadow(root,1.6,3.1);
 return {root,head,height:rank===5?1.55:1.15,animate(t,w,yaw,step,walk){
  const phase=t*TAU/1.15,amp=.36+.64*walk;
  if(worm){const inf=worm.morphTargetInfluences;for(let i=0;i<4;i++)inf[i]=0;const a=(phase/TAU*4)%4,k=Math.floor(a);inf[k]=amp*(1-a+k);inf[(k+1)%4]=amp*(a-k)}
  head.position.set(.028*sin(phase),.81+.035*sin(phase)-.018*w,1.055+.035*sin(phase-.7));
  head.rotation.set(-.1-.18*w,yaw*.22,.06*sin(phase*.5));f.open(w*.88+.12*sin(t*3)**2);
  neck.scale.x=1+.09*w;neck.scale.z=1+.035*sin(phase);
  if(worm)for(let i=0;i<4;i++)pap.morphTargetInfluences[i]=worm.morphTargetInfluences[i];
  for(const fn of motions)fn(t,w);
  for(const fn of extras)fn(t,w);
 }};
}
function wall(q,rank){
 const root=rootGroup(),body=rootGroup(root),motions=[];
 const base=material('wall-front',0xffffff,{map:tex('wall'),vertexColors:true,shininess:44,emissive:0x3a2120,emissiveIntensity:.28});
 const fm=base.clone(),bm=base.clone();bm.map=tex('enemy_tough_skin',false);bm.color.setHex(0xbda398); // Only the wall's own sheen changes during hardening.
 const faces=[
  [.245,.82,.13,.15,-.29], [.515,.67,.085,.10,.3], [.745,.77,.079,.083,-.25],
  [.80,.55,.077,.09,-.32], [.225,.47,.056,.07,.25], [.46,.43,.078,.09,.01],
  [.405,.23,.075,.086,-.20], [.58,.15,.054,.069,.2], [.205,.115,.048,.057,.14]
 ],backFaces=[[.31,.65,.14,.16,.13],[.72,.47,.11,.13,-.4],[.45,.19,.09,.13,.25]];
 const palms=[[.79,.25,.14,.15,-.22],[.59,.87,.07,.10,.12],[.12,.61,.073,.08,-.2],[.92,.78,.054,.077,.30]];
 function outline(u,v){
  const y=3.0*v+.035*sin(u*TAU*3)*cos(v*Math.PI);
  const width=1.36*(.96+.043*sin(v*21)+.038*cos(v*34)-.045*g(v-.75,.17));
  return [(u*2-1)*width+.045*sin(v*17),y];
 }
 function relief(u,v,back){
  let d=.042*sin(21*u+10*v)*cos(11*v)+.027*sin(41*u+36*v)+.022*sin(68*u-26*v),shade=1;
  const weights=[0,0,0,0],list=back?backFaces:faces;
  list.forEach(([cx,cy,sx,sy,a],i)=>{
   const dx=(u-cx)/sx,dy=(v-cy)/sy,x=dx*cos(a)-dy*sin(a),y=dx*sin(a)+dy*cos(a);
   const mask=g(x,.93)*g(y,1.1),socket=g(abs(x)-.36,.16)*g(y-.22,.14),brow=g(abs(x)-.35,.23)*g(y-.39,.14),nose=g(x,.17)*g(y-.04,.37),tip=g(x,.21)*g(y+.11,.12),jaw=g(x,.51)*g(y+.51,.40),mouth=g(x,.31)*g(y+.42,.28);
   const lips=g(Math.hypot(x/.37,(y+.42)/.32)-1,.22);
   d+=.15*mask+.06*brow-.051*socket+.068*nose+.115*tip+.046*jaw+.035*lips-.112*mouth;
   shade*=1-.46*mouth-.23*socket;weights[i<2?0:i<5?1:2]+=.095*mask-.035*mouth;
  });
  if(!back)palms.forEach(([cx,cy,sx,sy,a])=>{
   const dx=(u-cx)/sx,dy=(v-cy)/sy,x=dx*cos(a)-dy*sin(a),y=dx*sin(a)+dy*cos(a);
   let push=.105*g(x,.54)*g(y+.26,.59)+.05*g(x-.06,.28)*g(y+.85,.55);
   for(let i=0;i<5;i++){
    let fx=(i-2)*.29,fy=.43+(.22-.07*abs(i-2)),lean=(i-2)*.11;
    push+=.091*g(x-fx-lean*(y-.1),.115)*g(y-fy,i===0?.36:.53)+.025*g(x-fx-lean*(y-.1),.13)*g(y-fy-.34,.15);
   }
   d+=push;weights[3]+=push*.9;
  });
  const edge=sin(Math.PI*u)*sin(Math.PI*v);return [d*Math.pow(Math.max(0,edge),.2),shade,weights.map(x=>x*edge)];
 }
 for(const back of [false,true]){
  const side=back?-1:1;
  const surface=(u,v)=>{const [x,y]=outline(u,v),[d,shade,weights]=relief(u,v,back);return [x,y,side*(.29+.035*sin(u*12+v*9)+d),back?1-u:u,v,shade,weights]};
  const n=[22,48,84][q],m=[25,56,94][q];
  const geo=once('wall:'+q+back,()=>grid(n,m,surface,Array.from({length:4},(_,i)=>(u,v,p)=>[p[0],p[1],p[2]+side*p[6][i]])));
  const panel=mesh(body,geo,back?bm:fm);
  // Signed winding on the rear panel is corrected by the double-sided material.
  motions.push((t,w,hard)=>{for(let i=0;i<4;i++)panel.morphTargetInfluences[i]=.14+.67*(.5+.5*sin(t*TAU/[2.8,2.3,3.7,1.9][i]+i*1.8))});
 }
 const rim=mesh(body,once('wall-rim'+q,()=>grid([48,90,144][q],6,(u,v)=>{
  const i=Math.min(3,Math.floor(u*4)),k=u*4-i,xy=[[k,0],[1,k],[1-k,1],[0,1-k]][i],s=outline(...xy);
  return [s[0]+.035*sin(v*Math.PI)*sin(u*TAU*17),s[1],mix(.29+.035*sin(xy[0]*12+xy[1]*9),-.29-.035*sin(xy[0]*12+xy[1]*9),v),u,v,.78];
 })),flesh());
 const head=rootGroup(body,-.70,2.45,.45);
 if(rank===2){
  const rust=material('rust',0x95766a,{map:tex('rusty_metal_02',false),shininess:12});
  for(let i=0;i<7;i++){
   const s=i%2?1:-1,p=rootGroup(body,s*(.99+.06*sin(i)),.3+i*.39,.38);
   const plate=mesh(p,once('plate'+q,()=>grid(5,6,(u,v)=>[(u-.5)*.58,(v-.5)*.54,.09*cos(u*Math.PI)+.05*sin(v*8),u,v])),rust);
   p.rotation.z=s*(.18+.12*sin(i));p.rotation.y=s*.23;
   motions.push((t,w)=>{p.rotation.x=.12*sin(t*2+i)+.23*w*(i%2?1:-1)});
   if(q>0)oval(p,bone(),0,0,.20,.07,.045,.045,.035);
  }
 }else if(rank===3){
  const spine=batch(body,ball(0),bone(),q===0?15:30),n=q===0?5:10;
  for(let i=0;i<n*3;i++){const s=Math.floor(i/n)-1,j=i%n;spine.set(i,s*.79,.34+j*(s===0?2.88:2.38)/n,-.35,.14,.16,.17,0,0,.12*sin(j))}
  spine.done();
  for(const s of [-1,1])for(let i=0;i<(q===0?2:4);i++){
   const r=tube(body,'rib'+s+i,bone(),q,[[s*.18,2.65-i*.56,.26,.06,.053],[s*.61,2.51-i*.56,.48,.075,.056],[s*1.02,2.25-i*.56,.29,.055,.055],[s*1.17,2.08-i*.56,.0,.022,.03]]);
   motions.push((t,w)=>r.rotation.y=s*.12*w);
  }
 }else if(rank===4){
  const stone=material('stone',0x817d73,{map:tex('mossy_stone_wall',false),shininess:3,specular:0x282723});
  for(const s of [-1,1]){
   const p=mesh(body,once('crypt'+s+q,()=>grid(18,26,(u,v)=>{
    const a=mix(.28+.06*sin(v*17),1.38-.18*g(v-.94,.17),u);
    return [s*a,v*3.15,.42+.09*sin(Math.PI*u)+.04*sin(v*24+u*9),u,v,.78+.2*sin(u*8+v*9)]
   })),stone);
   p.rotation.z=s*.015;
   // Side shoulders and rear shell make the split read as a sarcophagus in profile.
   tube(body,'crypt-edge'+s,stone,q,[[s*1.19,.03,0,.17,.48],[s*1.24,1.2,0,.17,.48],[s*1.19,2.68,0,.16,.43],[s*.83,3.11,0,.16,.30]],.06);
   for(let j=0;j<(q===0?2:4);j++){
    const knuckle=oval(body,flesh(),q,s*.22,.55+j*.58,.54,.10,.20,.085,s*.31);
    motions.push((t,w)=>knuckle.position.y=.55+j*.58+s*.11*w+.04*sin(t*2+j));
   }
  }
 }else if(rank===5){
  const coreMat=material('core',0xc4491c,{emissive:0xe45d0d,emissiveIntensity:1.0,shininess:70}).clone();
  const core=oval(body,coreMat,q,0,1.58,.47,.48,.66,.19);
  const frame=mesh(body,once('core-ring'+q,()=>new T.TorusGeometry(.55,.09,[6,10,14][q],[18,28,40][q])),flesh(),0,1.58,.49);frame.scale.y=1.36;
  for(let j=0;j<5;j++){
   const x=(j-2)*.145;
   tube(body,'core-finger'+j,dark(),q,[[0,1.21,.67,.13,.055],[x*.68,1.64,.68,.065,.052],[x,1.91+.1*(2-abs(j-2)),.66,.045,.041],[x+.025,2.04+.1*(2-abs(j-2)),.64,.019,.021]],.06);
  }
  motions.push((t,w)=>{coreMat.emissiveIntensity=.36+1.15*w+.12*sin(t*2);core.scale.x=.48+.055*w});
 }
 shadow(root,3.7,1.7);
 return {root,head,height:3.0,animate(t,w,yaw,step,walk,r,boss,ctx){
  const hard=rank===1&&!!ctx?.hard;
  fm.shininess=bm.shininess=hard?5:44-25*w;fm.specular.setHex(hard?0x302c2b:0x6a5e57);bm.specular.copy(fm.specular);
  for(const fn of motions)fn(hard?(ctx?.hardTime??t):t,w,hard);
  body.rotation.z=hard?0:.011*sin(t*2.4)*walk;
 }};
}
function still(q,rank){
 const root=rootGroup(),pivot=rootGroup(root,0,1.99,0),body=rootGroup(pivot,0,-1.99,0);
 const cloth=material(rank===3?'bridal':'worn',rank===3?0xccc5ad:0x767364,{map:tex('enemy_still_cloth',false),vertexColors:true,shininess:8,emissive:0x25271e,emissiveIntensity:.27});
 const skinMat=material('still-skin',0xb4af97,{map:tex('enemy_still_skin',false),shininess:20,emissive:0x343329,emissiveIntensity:.22});
 const rag=(p,id,rows,fold=.20)=>tube(p,id,cloth,q,rows,fold);
 const torso=rootGroup(body,0,1.68,0),lower=rootGroup(torso,0,-1.68,0),headBranch=rootGroup(body,-.16,1.99,.02);
 const neck=tube(torso,'still-neck',skinMat,q,[[0,.01,0,.16,.11],[-.13,.18,0,.087,.08],[-.23,.27,.01,.08,.07]]);
 rag(torso,'upper'+rank,[[0,-.45,0,.22,.12],[.02,-.26,0,.29,.15],[.01,-.08,0,.37,.15],[0,.09,0,.25,.13],[0,.14,0,.13,.09]],.14);
 // Ragged open hem, irregular edge and length. UV folds use the old fabric texture.
 const skirt=mesh(lower,once('skirt'+q+rank,()=>grid([12,24,40][q],[10,22,34][q],(u,v)=>{
  const a=TAU*u,ragged=.11*sin(a*7+.8)+.073*sin(a*13-1.4)+.043*cos(a*19);
  let rad=mix(.44,.235,v)*(1+.17*sin(a*9+v*3)+.09*cos(a*15-v));
  const y=mix(.59+ragged,1.30,v);
  return [sin(a)*rad+.055*sin(v*3),y,cos(a)*rad*.53,a/TAU,v,.64+.36*v];
 })),cloth);
 const limbs=[];
 for(let s of [-1,1]){
  const arm=rootGroup(torso,s*.27,-.01,0);const bent=s===1;
  const sleeve=rag(arm,'sleeve'+rank+s,[[0,0,0,.18,.13],[s*(bent?.38:.12),-.22,.015,.14,.10],[s*(bent?.46:.16),-.41,.025,.22,.12],[s*(bent?.43:.19),-.58,.04,.13,.09]],.21);
  const elbow=rootGroup(arm,s*(bent?.42:.14),-.43,.04);
  tube(elbow,'arm'+s,skinMat,q,[[0,0,0,.084,.065],[s*.035,-.18,.05,.073,.055],[s*.02,-(bent?.34:.50),.08,.047,.038]],.13);
  const hand=rootGroup(elbow,s*.015,-(bent?.34:.50),.08);
  oval(hand,skinMat,q,0,-.045,0,.073,.085,.035,.12*s);
  if(q>0)for(let i=0;i<5;i++){
   let x=(i-2)*.032,len=.145-.019*abs(i-2);
   tube(hand,'finger'+i,skinMat,q,[[x,-.07,0,.014,.014],[x*1.2,-.07-len*.63,.009,.012,.012],[x*1.35,-.07-len,-.004,.004,.006]],.03);
  }
  const leg=rootGroup(lower,s*.12,.78,0);
  tube(leg,'leg'+s,skinMat,q,[[0,0,0,.10,.08],[s*.05,-.23,.025,.075,.055],[s*.06,-(bent?.43:.52),.01,.052,.040],[s*.06,-(bent?.54:.61),.055,.039,.032]],.11);
  limbs.push({arm,elbow,hand,leg,s});
 }
 const f=rank===4?null:face(headBranch,'still',q),head=f?f.head:rootGroup(headBranch);
 if(f)head.scale.set(.90,.62,.90);
 if(rank===4){
  oval(head,dark(),q,0,0,.045,.22,.23,.14);
  mesh(head,once('voidrim'+q,()=>new T.TorusGeometry(.22,.035,[6,10,14][q],[16,24,36][q])),skinMat,0,0,.13);
 }
 oval(head,hair(),q,0,.015,-.12,.244,.22,.17);
 const hairRoot=rootGroup(headBranch,-.04,0,-.11),locks=[];
 for(let i=0;i<[5,9,15][q];i++){
  let a=TAU*i/[5,9,15][q],x=.205*sin(a),z=.12*cos(a),l=.74+.25*sin(i*12.21)**2;
  const lock=tube(hairRoot,'still-lock'+i,hair(),q,[[x,.09,z,.048,.035],[x*1.2,-.13,z+.023,.051,.029],[x*1.36,-l*.57,z+.06,.037,.022],[x*1.41,-l,z+.03,.008,.005]],.15);locks.push(lock);
 }
 if(rank===3){
  const hood=mesh(headBranch,once('hood'+q,()=>grid([12,24,38][q],[8,16,24][q],(u,v)=>{
   let a=mix(.62,TAU-.62,u),r=.30+.12*sin(v*Math.PI);return [sin(a)*r,mix(-.29,.27,v),cos(a)*r*.74-.055,u,v,.8+.2*v];
  })),cloth);hood.rotation.z=.37;
 }
 const halo=rank===5?rootGroup(body,0,1.85,-.35):null;
 if(halo){
  mesh(halo,once('eclipse',()=>new T.CircleGeometry(.91,44)),material('eclipse',0x0a0b0e,{shininess:0}));
  mesh(halo,once('eclipse-rim'+q,()=>new T.TorusGeometry(.91,.018,6,[24,38,56][q])),material('eclipse-edge',0x8f4936,{emissive:0x7d3e2c,emissiveIntensity:.35}));
 }
 // The suspended outline ends in a dark spectral trace rather than a physical rope.
 const traceMat=material('trace',0x564e41,{transparent:true,opacity:.56,depthWrite:false});
 const trace=mesh(root,once('trace-geo',()=>grid(7,10,(u,v)=>[.022*sin(TAU*u),v*.56,.022*cos(TAU*u),u,v,1-v])),traceMat,0,2.08,-.04);
 trace.material.vertexColors=true;
 const motes=rank===4?batch(head,ball(0),material('void-mote',0x8c8188,{emissive:0x73636e,emissiveIntensity:.4}),6):null;
 if(rank===2){ // Invert around the lower torso, with hair counter-rotation.
  body.rotation.z=Math.PI;body.position.y=.34;body.position.x=.08;
  trace.position.y=2.12;
 }
 shadow(root,1.85,1.1);
 return {root,head,height:2.32,animate(t,w,yaw,step,walk){
  const phase=t*TAU/2.6,hold=1-w;
  pivot.rotation.z=.10*sin(phase)*hold;
  torso.rotation.z=.055*sin(phase-.29)*hold;
  torso.rotation.x=.038*cos(phase-.29)*hold;
  headBranch.rotation.z=(rank===2?-.17:1.17)*hold+.12*w+.075*sin(phase);
  headBranch.rotation.y=.20*yaw;headBranch.rotation.x=.15+.13*w;
  hairRoot.rotation.z=-headBranch.rotation.z-pivot.rotation.z-(rank===2?Math.PI:0)+.035*sin(phase-.63);
  for(let i=0;i<locks.length;i++)locks[i].rotation.x=.027*sin(phase-.63+i*.53)+.08*w;
  for(const {arm,elbow,hand,leg,s} of limbs){
   arm.rotation.z=s*(rank===5?.77:.11)+.09*sin(phase-.63+s)*hold;
   elbow.rotation.z=s*(s===1?.38:-.09)+.065*sin(phase-.63+s)*hold;
   hand.rotation.x=.24+.16*sin(phase-.63+s)*hold;leg.rotation.z=.05*sin(phase-.63+s)*hold;
  }
  if(f)f.open(.10+.52*w);
  if(halo)halo.rotation.z=.1*sin(t*.8);
  if(motes){for(let i=0;i<6;i++){const a=i*TAU/6+t*.9,r=.20*(1-(t*.31+i/6)%1);motes.set(i,r*cos(a),r*sin(a),.19,.023,.023,.023)}motes.done()}
 }};
}
global.ToukokuEnemyVisuals={
 supports:k=>keys.includes(k),
 create(k,q,rank){rank=clamp(Math.floor(rank||1),1,5);q=clamp(q|0,0,2);return k==='screamer'?larva(q,rank):k==='tough'?wall(q,rank):still(q,rank)},
 height:(k,rank)=>k==='tough'?3:k==='screamer'?(rank===5?1.55:1.15):2.32
};
})(window);
