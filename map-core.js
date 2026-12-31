'use strict';
// Map IDs are permanent. Chapter progression and monster scaling stay in HuntRules.
const ToukokuMaps=(()=>{
  const definitions=[
    ['inunaki','犬鳴村'],['stalingrad','スターリングラード'],['iwojima','硫黄島'],
    ['jukai','富士の樹海'],['sekigahara','関ヶ原'],['chernobyl','チェルノブイリ'],
    ['tiananmen','天安門'],['railway-memory','アウシュビッツ収容所'],['hill203','二〇三高地'],
    ['yomi','黄泉'],['shurakai','修羅界']
  // Story chapters are authored on a 100m design grid and stretched
  // horizontally to 150m in create(); heights stay as authored.
  // The arena is authored and played at 250m.
  ].map(([id,name],i)=>Object.freeze({id,name,chapter:i===10?null:i,
    size:i===10?250:150,designSize:i===10?250:100}));
  const catalog=Object.freeze(definitions);
  const builders=new Map();
  const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
  function definition(id){return catalog.find(d=>d.id===id);}
  function forChapter(chapter){return catalog[chapter]||catalog[0];}
  function register(id,builder){
    if(!definition(id)||typeof builder!=='function'||builders.has(id))throw new Error('Invalid or duplicate map builder: '+id);
    builders.set(id,builder);
  }
  function create(id){
    const d=definition(id);
    if(!d||!builders.has(id))return null;
    const designSize=d.designSize||d.size,scale=d.size/designSize;
    const result=builders.get(id)(scale===1?d:
      Object.freeze({...d,size:designSize}));
    // Optional overlapping floors: layers:[{id,surface,groundTexture}],
    // links:[{a:{layer,x,z},b:{layer,x,z}}]. A plain surface is the
    // 'ground' layer, so older builders keep working unchanged.
    const layers=result&&result.layers?result.layers:
      (result&&result.surface?[{id:'ground',surface:result.surface}]:[]);
    if(!result||!layers.length||layers.some(l=>!l.id||!(l.surface instanceof Surface)||l.surface.half*2!==designSize)||
      new Set(layers.map(l=>l.id)).size!==layers.length||
      typeof result.dress!=='function'||!Array.isArray(result.enemies)||!result.enemies.length)
      throw new Error('Invalid map definition: '+id);
    const surface=(layers.find(l=>l.id==='ground')||layers[0]).surface;
    const layerOf=p=>layers.find(l=>l.id===(p.layer||'ground'))||layers[0];
    if(![result.player,result.boss,...result.enemies,...(result.returns||[])].every(p=>p&&
        Number.isFinite(p.x)&&Number.isFinite(p.z)&&layerOf(p).surface.contains(p.x,p.z,1)))
      throw new Error('Invalid map definition: '+id);
    if(scale===1){
      for(const l of layers)l.surface.enableTerrainWalls();
      let network=null;
      if(layers.length>1||(result.links&&result.links.length)){
        network=new FloorNetwork(d.size,2);
        for(const l of layers)network.addLayer(l.id,l.surface,l.blocked);
        for(const link of result.links||[])network.connect(link.a,link.b);
      }
      return {...result,surface,layers,links:result.links||[],network,definition:d};
    }
    // Stretch the authored map horizontally by `scale`: terrain,
    // footprints, spawn points and fog distances grow, while heights,
    // actor sizes and every combat distance stay as authored.
    const S=scale;
    // Only visually walkable terrain gets the more generous grade. The
    // sides of decks, trenches, tunnels and platforms keep the old grade.
    const rampAt=(x,z)=>{
      const X=x/S+50,Z=z/S+50,box=(a,b,c,e)=>X>=a&&X<=b&&Z>=c&&Z<=e;
      const corridor=(ax,az,bx,bz,r)=>{const dx=bx-ax,dz=bz-az,t=clamp(((X-ax)*dx+(Z-az)*dz)/(dx*dx+dz*dz),0,1);return Math.hypot(X-ax-t*dx,Z-az-t*dz)<=r;};
      switch(id){
        case 'inunaki': return box(55,70,0,100)&&!box(60,84,51,57)||corridor(66,86,74,59,2)||corridor(74,59,74,41,2)||corridor(74,41,63,21,2); // ridge shoulder
        case 'stalingrad': return box(19,25,42,65)||box(78.5,83.5,30,49)||box(58,63,30,42)||box(40,45,12,24);
        case 'iwojima': return corridor(20,71,20,79,1.3)||corridor(57,75,57,83,1.3)||corridor(49,35,49,27,1.3)||corridor(20,60,36,60,1)||corridor(36,60,48,54,1)||corridor(48,54,73,54,1); // trench sides remain hard banks
        case 'jukai': return box(8,36,32,58); // natural basin, not cave walls
        case 'sekigahara': return box(12,29,43,59)||box(71,90,43,59)||box(44,56,43,59)||box(77,85,60,88);
        case 'chernobyl': return corridor(27,76,43,76,2)||corridor(69,76,78,63,2)||corridor(48,76,48,91,2); // steep trench sides
        case 'tiananmen': return [22,50,78].some(c=>Math.abs(Z-c)<=3.5)&&(box(18,28,0,100)||box(72,82,0,100));
        case 'railway-memory': return box(71,83,17,23)||box(71,83,57,63)||box(26,68,19,21);
        case 'hill203': return true; // broad mountain slope
        case 'yomi': return box(76,82,17,83)||box(53,79,47,53)||corridor(22,69,14,55,2)||corridor(14,55,29,43,2)||corridor(29,43,21,31,2); // crossings already have gentle ramps
        default: return false;
      }
    };
    const scaleSurface=orig=>new Surface(d.size,
      (x,z)=>orig.heightAt(x/S,z/S),
      {step:orig.step*S,mask:(x,z,pad)=>orig.mask(x/S,z/S,pad/S),rampAt});
    const scalePoint=p=>({...p,x:p.x*S,z:p.z*S,
      ...(p.r?{r:p.r*S}:{})});
    const scaledLayers=layers.map(l=>({...l,surface:scaleSurface(l.surface),
      ...(l.blocked?{blocked:(x,z,r)=>l.blocked(x/S,z/S,r/S)}:{})}));
    const scaledSurface=(scaledLayers.find(l=>l.id==='ground')||
      scaledLayers[0]).surface;
    for(const l of scaledLayers)l.surface.enableTerrainWalls();
    const scaledLinks=(result.links||[]).map(link=>
      ({a:scalePoint(link.a),b:scalePoint(link.b)}));
    let network=null;
    if(scaledLayers.length>1||scaledLinks.length){
      network=new FloorNetwork(d.size,2*S);
      for(const l of scaledLayers)network.addLayer(l.id,l.surface,l.blocked);
      for(const link of scaledLinks)network.connect(link.a,link.b);
    }
    const env=result.env&&Array.isArray(result.env.fog)?
      {...result.env,fog:[result.env.fog[0],
        result.env.fog[1]*S,result.env.fog[2]*S]}:result.env;
    const authoredDress=result.dress;
    const dress=api=>authoredDress({
      box:(w,h,dep,x,z,mat,o)=>api.box(w*S,h,dep*S,x*S,z*S,mat,o),
      cylinder:(rt,rb,h,x,z,mat,o)=>
        api.cylinder(rt*S,rb*S,h,x*S,z*S,mat,o),
      sphere:(r,x,y,z,mat,o={})=>api.sphere(r,x*S,y,z*S,mat,
        {...o,sx:(o.sx||1)*S,sz:(o.sz||1)*S}),
      plane:(w,dep,x,z,mat,o)=>api.plane(w*S,dep*S,x*S,z*S,mat,o),
      material:(name,color,rx=1,ry=1)=>api.material(name,color,rx*S,ry),
      floor:(x,z)=>api.floor(x*S,z*S),
      collider:(x,z,w,dep,o)=>api.collider(x*S,z*S,w*S,dep*S,
        o&&o.circleR?{...o,circleR:o.circleR*S}:o),
      world:api.world});
    return {...result,surface:scaledSurface,layers:scaledLayers,
      links:scaledLinks,network,definition:d,env,dress,
      player:scalePoint(result.player),boss:scalePoint(result.boss),
      enemies:result.enemies.map(scalePoint),
      ...(result.returns?{returns:result.returns.map(scalePoint)}:{})};
  }

  // Coordinates used by the design document are measured from the north-west.
  // Coordinates used by the game are centred, with positive z toward the south.
  function local(d,x,z){return {x:x-d.size/2,z:z-d.size/2};}

  // A regular, triangulated heightfield. The same interpolation supplies the
  // ground mesh, actors' feet, projectiles, slopes and navigation.
  class Surface {
    constructor(size,height=()=>0,{step=1,mask=()=>true,rampAt=()=>false}={}){
      if(!(size>0&&step>0))throw new Error('Invalid surface dimensions');
      this.half=size/2;this.n=Math.ceil(size/step);this.step=size/this.n;
      this.heights=new Float32Array((this.n+1)**2);
      this.mask=mask;this.rampAt=rampAt;
      for(let z=0;z<=this.n;z++)for(let x=0;x<=this.n;x++){
        const h=height(x*this.step-this.half,z*this.step-this.half);
        if(!Number.isFinite(h))throw new Error('Invalid terrain height');
        this.heights[z*(this.n+1)+x]=h;
      }
    }
    contains(x,z,pad=0){
      return Math.abs(x)<=this.half-pad&&Math.abs(z)<=this.half-pad&&this.mask(x,z,pad);
    }
    heightAt(x,z){
      const gx=clamp((x+this.half)/this.step,0,this.n),gz=clamp((z+this.half)/this.step,0,this.n),
        i=Math.min(this.n-1,Math.floor(gx)),j=Math.min(this.n-1,Math.floor(gz)),u=gx-i,v=gz-j,
        k=j*(this.n+1)+i,a=this.heights[k],b=this.heights[k+1],c=this.heights[k+this.n+1],d=this.heights[k+this.n+2];
      // PlaneGeometry's diagonal is between b and c.
      return u+v<=1?a+(b-a)*u+(c-a)*v:d+(c-d)*(1-u)+(b-d)*(1-v);
    }
    // One authoritative mask for the visible walls and traversability.
    // Each face is one triangle of the actual rendered heightfield. Its
    // steepest grade is the magnitude of the planar gradient, not an
    // arbitrary probe direction. Ramp areas retain their higher limit.
    enableTerrainWalls(){
      if(this.wallFaces)return this.terrainWalls;
      const n=this.n,s=this.step,H=this.heights,stride=n+1;
      const faces=new Uint8Array(n*n*2),edges=new Map();
      const xy=k=>({x:k%stride*s-this.half,z:Math.floor(k/stride)*s-this.half,y:H[k]});
      const addFace=(i,a,b,c,gx,gz)=>{
        const grade=Math.hypot(gx,gz)/s;
        if(grade<=.625+1e-6)return;
        const p=xy(a),q=xy(b),r=xy(c);
        const ramp=this.rampAt((p.x+q.x+r.x)/3,(p.z+q.z+r.z)/3)||
          this.rampAt(p.x,p.z)||this.rampAt(q.x,q.z)||this.rampAt(r.x,r.z);
        if(ramp&&grade<=.975+1e-6)return;
        faces[i]=1;
        for(const [j,k] of [[a,b],[b,c],[c,a]]){
          const key=Math.min(j,k)+','+Math.max(j,k);
          if(edges.has(key))edges.delete(key);else edges.set(key,[j,k]);
        }
      };
      for(let z=0;z<n;z++)for(let x=0;x<n;x++){
        const a=z*stride+x,b=a+1,c=a+stride,d=c+1,i=(z*n+x)*2;
        addFace(i,a,b,c,H[b]-H[a],H[c]-H[a]);
        addFace(i+1,d,c,b,H[d]-H[c],H[d]-H[b]);
      }
      // Shared edges between two forbidden faces are internal and do not
      // need walls. Only the boundary of the forbidden region is rendered.
      // Merge straight adjacent segments when the top height stays even.
      const lines=new Map();
      for(const [j,k] of edges.values()){
        const a=xy(j),b=xy(k);
        if(!this.contains((a.x+b.x)/2,(a.z+b.z)/2))continue;
        const dx=b.x-a.x,dz=b.z-a.z,len=Math.hypot(dx,dz);
        let ux=dx/len,uz=dz/len;if(ux<-.001||(Math.abs(ux)<.001&&uz<0)){ux=-ux;uz=-uz;}
        const offset=a.x*(-uz)+a.z*ux;
        const key=[Math.round(ux*1000),Math.round(uz*1000),Math.round(offset*1000)].join(':');
        const u=a.x*ux+a.z*uz,v=b.x*ux+b.z*uz;
        const seg=u<v?{a,b,u,v}:{a:b,b:a,u:v,v:u};
        if(!lines.has(key))lines.set(key,[]);lines.get(key).push(seg);
      }
      const walls=[];
      for(const list of lines.values()){
        list.sort((a,b)=>a.u-b.u);
        let prev=null;
        for(const q of list){
          if(prev&&Math.abs(q.u-prev.v)<1e-5&&q.v-prev.u<=12&&
            Math.max(prev.high,q.a.y,q.b.y)-Math.min(prev.low,q.a.y,q.b.y)<=.55){
            prev.b=q.b;prev.v=q.v;prev.high=Math.max(prev.high,q.a.y,q.b.y);prev.low=Math.min(prev.low,q.a.y,q.b.y);
          }else{prev={...q,low:Math.min(q.a.y,q.b.y),high:Math.max(q.a.y,q.b.y)};walls.push(prev);}
        }
      }
      this.wallFaces=faces;
      this.terrainWalls=walls.map(({a,b,low,high})=>({a,b,low,high}));
      return this.terrainWalls;
    }
    wallBlocked(x,z){
      if(!this.wallFaces)return false;
      const gx=clamp((x+this.half)/this.step,0,this.n),gz=clamp((z+this.half)/this.step,0,this.n);
      const i=Math.min(this.n-1,Math.floor(gx)),j=Math.min(this.n-1,Math.floor(gz));
      return !!this.wallFaces[(j*this.n+i)*2+(gx-i+gz-j>1?1:0)];
    }
    // A steep terrain edge is a wall to the navigation and movement system.
    canWalk(x1,z1,x2,z2,pad=0,maxSlope=.60){
      const distance=Math.hypot(x2-x1,z2-z1);
      const n=Math.max(1,Math.ceil(distance/(this.step*.45)));
      if(this.wallFaces){
        // Walk on the same mask used to construct the wall geometry.
        // No independent invisible slope restriction remains.
        if(this.wallBlocked(x1,z1))return false;
        const steps=this.terrainWalls.length?Math.max(1,Math.ceil(distance/Math.min(.25,this.step*.25))):n;
        for(let i=1;i<=steps;i++){
          const x=x1+(x2-x1)*i/steps,z=z1+(z2-z1)*i/steps;
          if(!this.contains(x,z,pad)||this.wallBlocked(x,z))return false;
        }
        return true;
      }
      let previous=this.heightAt(x1,z1);
      for(let i=1;i<=n;i++){
        const x=x1+(x2-x1)*i/n,z=z1+(z2-z1)*i/n;
        if(!this.contains(x,z,pad))return false;
        const h=this.heightAt(x,z);
        const rise=Math.abs(h-previous),run=distance/n;
        if(rise>(maxSlope+.025)*run+1e-6){
          const px=x1+(x2-x1)*(i-1)/n,pz=z1+(z2-z1)*(i-1)/n;
          if(rise>(Math.max(maxSlope,.95)+.025)*run+1e-6||!this.rampAt(x,z)||!this.rampAt(px,pz))return false;
        }
        previous=h;
      }
      return true;
    }
    slopeMultiplier(x,z,dx,dz){
      const grade=this.heightAt(x+dx,z+dz)-this.heightAt(x,z);
      return clamp(1-grade*.45,.68,1.12);
    }
    // Ray from eye to eye. A crest of terrain can interrupt line of sight.
    canSee(x1,z1,x2,z2,h1=1.6,h2=1.6){
      const y1=this.heightAt(x1,z1)+h1,y2=this.heightAt(x2,z2)+h2;
      const n=Math.max(1,Math.ceil(Math.hypot(x2-x1,z2-z1)/this.step));
      for(let i=1;i<n;i++){
        const t=i/n;
        if(this.contains(x1+(x2-x1)*t,z1+(z2-z1)*t)&&
          this.heightAt(x1+(x2-x1)*t,z1+(z2-z1)*t)>y1+(y2-y1)*t-.1)return false;
      }
      return true;
    }
    tiles(THREE,cells=40){
      const tiles=[];
      for(let z0=0;z0<this.n;z0+=cells)for(let x0=0;x0<this.n;x0+=cells){
        const xEnd=Math.min(x0+cells,this.n),zEnd=Math.min(z0+cells,this.n),
          w=xEnd-x0,d=zEnd-z0,cx=(x0+xEnd)*.5*this.step-this.half,
          cz=(z0+zEnd)*.5*this.step-this.half;
        const positions=[],uv=[],indices=[];
        for(let z=z0;z<=zEnd;z++)for(let x=x0;x<=xEnd;x++){
          positions.push(x*this.step-this.half-cx,this.heights[z*(this.n+1)+x],z*this.step-this.half-cz);
          uv.push(x/this.n,1-z/this.n);
        }
        for(let z=0;z<d;z++)for(let x=0;x<w;x++){
          const px=(x0+x+.5)*this.step-this.half,pz=(z0+z+.5)*this.step-this.half;
          if(!this.mask(px,pz,0))continue;
          const i=z*(w+1)+x;
          indices.push(i,i+w+1,i+1,i+w+1,i+w+2,i+1);
        }
        if(!indices.length)continue;
        const g=new THREE.BufferGeometry();
        g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
        g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
        // Use gradients of the full surface; tile edges retain the same normals.
        const normals=[];
        for(let z=z0;z<=zEnd;z++)for(let x=x0;x<=xEnd;x++){
          const X=x*this.step-this.half,Z=z*this.step-this.half;
          const dx=(this.heightAt(X+this.step,Z)-this.heightAt(X-this.step,Z))/(2*this.step),
            dz=(this.heightAt(X,Z+this.step)-this.heightAt(X,Z-this.step))/(2*this.step),
            len=Math.hypot(dx,1,dz);
          normals.push(-dx/len,1/len,-dz/len);
        }
        g.setAttribute('normal',new THREE.Float32BufferAttribute(normals,3));
        g.setIndex(indices);g.computeBoundingBox();g.computeBoundingSphere();
        tiles.push({geometry:g,x:cx,z:cz});
      }
      return tiles;
    }
    geometry(THREE){
      const g=new THREE.PlaneGeometry(this.half*2,this.half*2,this.n,this.n);
      g.rotateX(-Math.PI/2);
      const pos=g.attributes.position;
      for(let i=0;i<pos.count;i++)pos.setY(i,this.heights[i]);
      pos.needsUpdate=true;
      g.computeVertexNormals();g.computeBoundingBox();g.computeBoundingSphere();
      return g;
    }
  }

  // A floor network for overlapping surfaces. A floor has a mask, its own
  // heightfield and collision callback. Links are bidirectional walkable
  // ramps/stairs, never inferred from two floors sharing x,z.
  // Returns floor-tagged routes; use the single-floor adapter in game.js
  // until all combat queries accept a floor ID.
  class FloorNetwork {
    constructor(size,step=2){this.size=size;this.step=step;this.layers=new Map();this.links=[];}
    addLayer(id,surface,blocked=()=>false){
      if(this.layers.has(id)||!(surface instanceof Surface)||surface.half*2!==this.size)throw new Error('Invalid floor: '+id);
      this.layers.set(id,{surface,blocked});return this;
    }
    sample(p){const layer=this.layers.get(p.layer);return layer&&layer.surface.contains(p.x,p.z)?layer.surface.heightAt(p.x,p.z):null;}
    free(p,r=.38){
      const l=this.layers.get(p.layer);
      return !!l&&l.surface.contains(p.x,p.z,r)&&!l.blocked(p.x,p.z,r);
    }
    connect(a,b){
      if(a.layer===b.layer||!this.free(a)||!this.free(b))throw new Error('Invalid floor link');
      if(Math.hypot(a.x-b.x,a.z-b.z)>this.step||
         Math.abs(this.sample(a)-this.sample(b))>.35)throw new Error('Link endpoints must meet on a continuous ramp');
      this.links.push([{...a},{...b}]);return this;
    }
    walk(a,b,r=.38){
      if(a.layer!==b.layer)return false;
      const l=this.layers.get(a.layer);
      if(!l||!l.surface.canWalk(a.x,a.z,b.x,b.z,r))return false;
      const n=Math.max(1,Math.ceil(Math.hypot(a.x-b.x,a.z-b.z)/.5));
      for(let i=0;i<=n;i++)if(!this.free({layer:a.layer,x:a.x+(b.x-a.x)*i/n,z:a.z+(b.z-a.z)*i/n},r))return false;
      return true;
    }
    // Grid A* with explicit link endpoints as extra nodes. No diagonals
    // that cross blocked corners. Unreachable goals return null.
    path(start,end,r=.38,limit=24000){
      if(!this.free(start,r)||!this.free(end,r))return null;
      const half=this.size/2,s=this.step,n=Math.floor(this.size/s)+1;
      const labels=[...this.layers.keys()],layerId=new Map(labels.map((k,i)=>[k,i]));
      const count=n*n,gridCount=count*labels.length;
      const extras=[start,end,...this.links.flat()];
      const point=k=>{
        if(k>=gridCount)return extras[k-gridCount];
        const q=k%count;return {layer:labels[Math.floor(k/count)],x:q%n*s-half,z:Math.floor(q/n)*s-half};
      };
      const idx=(layer,i,j)=>layerId.get(layer)*count+j*n+i;
      const around=p=>{
        const i=Math.round((p.x+half)/s),j=Math.round((p.z+half)/s),out=[];
        for(let dz=-1;dz<=1;dz++)for(let dx=-1;dx<=1;dx++){
          const x=i+dx,z=j+dz;
          if(x>=0&&x<n&&z>=0&&z<n)out.push(idx(p.layer,x,z));
        }
        return out;
      };
      const bridges=new Map();
      extras.forEach((p,i)=>{
        for(const k of around(p)){
          if(!bridges.has(k))bridges.set(k,[]);
          bridges.get(k).push(gridCount+i);
        }
      });
      const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z,(this.sample(a)??0)-(this.sample(b)??0));
      const startId=gridCount,endId=gridCount+1,heap=[],cost=new Map([[startId,0]]),parent=new Map(),closed=new Set();
      const push=(id,f)=>{let k=heap.length;heap.push({id,f});while(k){const p=(k-1)>>1;if(heap[p].f<=f)break;heap[k]=heap[p];k=p;heap[k]={id,f};}};
      const pop=()=>{const head=heap[0],last=heap.pop();if(heap.length){let k=0;while(k*2+1<heap.length){let c=k*2+1;if(c+1<heap.length&&heap[c+1].f<heap[c].f)c++;if(heap[c].f>=last.f)break;heap[k]=heap[c];k=c;}heap[k]=last;}return head.id;};
      push(startId,distance(start,end));
      while(heap.length&&limit-->0){
        const k=pop();if(closed.has(k))continue;closed.add(k);
        if(k===endId){const out=[];for(let p=k;p!=null;p=parent.get(p))out.push({...point(p),y:this.sample(point(p))});return out.reverse();}
        const p=point(k);let next=[];
        if(k>=gridCount){
          next=around(p);
          if(k===startId&&start.layer===end.layer)next.push(endId);
          if(k>=gridCount+2)next.push(gridCount+2+((k-gridCount-2)^1));
        }else{
          const q=k%count,i=q%n,j=Math.floor(q/n);
          for(const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]]){
            if(i+dx>=0&&i+dx<n&&j+dz>=0&&j+dz<n)next.push(idx(p.layer,i+dx,j+dz));
          }
          next.push(...(bridges.get(k)||[]));
        }
        for(const l of next){
          if(closed.has(l))continue;
          const q=point(l);
          const linked=k>=gridCount+2&&l===gridCount+2+((k-gridCount-2)^1);
          if(linked?!this.free(q,r):!this.walk(p,q,r))continue;
          const g=cost.get(k)+Math.max(.001,distance(p,q));
          if(g>=(cost.get(l)??Infinity))continue;
          cost.set(l,g);parent.set(l,k);push(l,g+distance(q,end));
        }
      }
      return null;
    }
  }

  // Small shared helpers for chapter builders. Coordinates here are
  // design coordinates (north-west origin) unless noted.
  const util=Object.freeze({
    clamp,
    smooth:(v,a,b)=>{const t=clamp((v-a)/(b-a),0,1);return t*t*(3-2*t);},
    segDist(x,z,x1,z1,x2,z2){
      const dx=x2-x1,dz=z2-z1,len2=dx*dx+dz*dz||1;
      const t=clamp(((x-x1)*dx+(z-z1)*dz)/len2,0,1);
      return Math.hypot(x-(x1+dx*t),z-(z1+dz*t));
    },
    pathDist(x,z,points){
      let best=Infinity;
      for(let i=0;i<points.length-1;i++)
        best=Math.min(best,util.segDist(x,z,points[i][0],points[i][1],points[i+1][0],points[i+1][1]));
      return best;
    },
    // Carve a channel of half-width w along a polyline: full depth
    // inside, smooth bank between w and w+bank.
    channel(x,z,points,w,bank=2){
      const dist=util.pathDist(x,z,points);
      return 1-util.smooth(dist,w,w+bank);
    },
    rect(x,z,cx,cz,w,d,soft=0){
      const dx=Math.abs(x-cx)-w/2,dz=Math.abs(z-cz)-d/2;
      if(soft<=0)return dx<=0&&dz<=0?1:0;
      return 1-util.smooth(Math.max(dx,dz),0,soft);
    }
  });
  return Object.freeze({catalog,definition,forChapter,register,create,local,Surface,FloorNetwork,util,
    has:id=>builders.has(id)});
})();
