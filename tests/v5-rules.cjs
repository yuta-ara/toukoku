const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.join(__dirname,'..'), arena=require('../arena-rules.js'),rules=require('../rules.js'),save=require('../run-save.js');
for(const rank of [0,3,4,5,9,10,18,19,20,39,440,441,999]){
 const p=arena.plan(rank,42),slots=Array.from({length:p.count+1},(_,i)=>arena.slot(p,i));
 assert.equal(p.special,(rank+1)%5===0);assert.equal(p.allBoss,(rank+1)%20===0);
 assert.equal(rules.arenaFactor(rank),rank>=441?1e308:5**rank);
 assert(arena.valid({plan:p,slots,best:0,cleared:false,gate:null},rank));
 assert(slots.every(s=>s[0]<(rank>=5?7:6)&&s[1]>=1&&s[1]<=5));
}
let lo=Infinity,hi=0,seen=new Set();
for(let seed=0;seed<5000;seed++){const p=arena.plan(5,seed);lo=Math.min(lo,p.count);hi=Math.max(hi,p.count);for(let i=0;i<5;i++)seen.add(arena.slot(p,i).slice(0,2).join(':'))}
assert.equal(lo,50);assert.equal(hi,150);assert.equal(seen.size,35);
assert.equal(rules.xpCost(10000),200000000n);assert.equal(rules.enemyLevel(20,0,false),262144000);
const p=arena.plan(19,123),slots=Array.from({length:p.count+1},(_,i)=>arena.slot(p,i));slots[p.count][2]=-2;
const state={v:3,mode:'arena',area:'arena',back:null,phase:'entry',job:'samurai',density:'normal',level:'1',xp:'0',life:100,chapter:0,cycle:1,rank:19,rankBest:19,rankHold:false,revives:3,deaths:0,kills:1,seconds:0,boons:Object.fromEntries(save.boons.map(k=>[k,0])),kindKills:{},arena:{plan:p,slots,best:20,cleared:true,gate:{x:0,z:0}}};
assert(save.validate(state));const invalid=structuredClone(state);invalid.arena.slots.pop();assert.equal(save.validate(invalid),null);
const stored=new Map(),storage={getItem:k=>stored.get(k)??null,setItem:(k,v)=>stored.set(k,v),removeItem:k=>stored.delete(k)};
assert(save.write(storage,state,'arena'));assert.equal(save.read(storage,'arena').value.arena.best,20);save.clear(storage,'arena');assert.equal(save.read(storage,'arena').status,'empty');
const c=vm.createContext({console});for(const f of ['map-core.js',...fs.readdirSync(root).filter(f=>/^map-(?!core).*\.js$/.test(f))])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),c);
const maps=vm.runInContext('ToukokuMaps',c);
for(const id of arena.ids)assert.equal(maps.create(id).surface.half,75);assert.equal(maps.create('shurakai').surface.half,125);
const paths={inunaki:[[[57,87],[66,85],[78,81],[84,54],[78,24],[66,21],[57,21]],[[84,54],[64,54],[60,54]]],iwojima:[[[20,79],[20,71],[20,60]],[[57,83],[57,75],[57,61]],[[49,27],[49,35]],[[20,60],[36,60],[48,54],[57,54],[73,54]]],jukai:[[[75,25],[81,48],[71,76]]],chernobyl:[[[27,76],[43,76],[69,76],[78,63]],[[48,76],[48,91]]],'railway-memory':[[[26,40],[41,40],[53,40],[68,40]]]};
for(const [id,ls]of Object.entries(paths)){const surf=maps.create(id).surface;for(const l of ls){const points=l.map(([x,z])=>[(x-50)*1.5,(z-50)*1.5]);for(let i=1;i<points.length;i++){const a=points[i-1],b=points[i];assert(surf.canWalk(...a,...b)&&surf.canWalk(...b,...a),id+' '+a+' -> '+b)}}}
console.log('v5 rules, save, terrain PASS');

// All story maps: authored uphill/downhill centerlines and a steep cliff guard.
const ramps={inunaki:[[57,87],[66,85],[78,81]],stalingrad:[[22,64],[22,50],[22,42]],iwojima:[[20,79],[20,71]],jukai:[[22,34],[22,45]],sekigahara:[[79,88],[79,77],[79,63]],chernobyl:[[27,76],[43,76]],tiananmen:[[28,50],[20,50],[14,50]],'railway-memory':[[77,17],[77,23],[77,40]],hill203:[[48,84],[48,30]],yomi:[[79,83],[79,65],[79,35],[79,17]]};
for(const [id,points] of Object.entries(ramps)){
  const f=maps.create(id).surface,pts=points.map(([x,z])=>[(x-50)*1.5,(z-50)*1.5]);
  for(let i=1;i<pts.length;i++)assert(f.canWalk(...pts[i-1],...pts[i],.34)&&f.canWalk(...pts[i],...pts[i-1],.34),id+' ramp');
}
const incline=new maps.Surface(10,x=>x*.8,{rampAt:()=>true});
const bank=new maps.Surface(10,x=>x*.8);
assert(incline.canWalk(0,0,2,0));assert(!bank.canWalk(0,0,2,0));
const cliff=new maps.Surface(10,x=>2*x,{rampAt:()=>true});
assert(!cliff.canWalk(0,0,2,0));assert(!incline.canWalk(0,0,5.2,0,.34));
console.log('All ten story ramp centerlines and cliff protection PASS');

// Wall geometry and forbidden ground come from the same triangle mask.
const bankWall=new maps.Surface(10,x=>x<0?0:x<1?x*2:2);
const boundary=bankWall.enableTerrainWalls();
assert(boundary.length>0);
assert(bankWall.wallBlocked(.5,0));
assert(!bankWall.wallBlocked(-2,0));
assert(!bankWall.canWalk(-2,0,2,0));
assert(bankWall.canWalk(-2,-2,-2,2));
assert(boundary.every(w=>Number.isFinite(w.low)&&w.high>=w.low&&Math.hypot(w.a.x-w.b.x,w.a.z-w.b.z)>0));
const noWall=new maps.Surface(10,x=>.8*x,{rampAt:()=>true});
assert.equal(noWall.enableTerrainWalls().length,0);
assert(noWall.canWalk(-2,0,2,0));
for(const d of maps.catalog){
 const rt=maps.create(d.id),f=rt.surface;
 assert.equal(f.wallFaces.length,f.n*f.n*2);
 assert(!f.wallBlocked(rt.player.x,rt.player.z),d.id+' start');
 assert(!f.wallBlocked(rt.boss.x,rt.boss.z),d.id+' boss');
 for(const w of f.terrainWalls)assert(f.contains(w.a.x,w.a.z)&&f.contains(w.b.x,w.b.z),d.id+' wall outside map');
}
console.log('Terrain wall mask, open ramp, spawn points and geometry PASS');
const waiting={...state,phase:'blessing'};
assert(save.write(storage,waiting,'arena'));
assert.equal(save.read(storage,'arena').value.phase,'blessing');
const unfinished=structuredClone(waiting);
unfinished.arena.cleared=false;unfinished.arena.gate=null;unfinished.arena.slots[p.count][2]=-1;
assert.equal(save.validate(unfinished),null);
assert.equal(save.validate({...waiting,phase:'crossroads'}),null);
const claimed={...waiting,phase:'entry',boons:{...state.boons,haste:1}};
assert(save.write(storage,claimed,'arena'));
assert.equal(save.read(storage,'arena').value.phase,'entry');
assert.equal(save.read(storage,'arena').value.boons.haste,1);
console.log('Arena blessing checkpoints PASS');
