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
