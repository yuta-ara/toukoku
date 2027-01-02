const assert=require('node:assert/strict'),R=require('../maze-rules'),L=require('../maze-layout'),RunSave=require('../run-save');
for(const [steps,lv] of [[0,99999],[1,100999],[2,102009],[10,110461],[100,270479],[232,1005899],[500,14477132],[1000,2095894605]])assert.equal(R.levelFor(steps).value,lv);
assert.equal(R.stepsFor(.79),0);assert.equal(R.stepsFor(.8),1);assert.equal(R.stepsFor(2.4),3);
// Both ordinary modes and the maze use the same level-squared XP and cost curve.
const H=require('../rules'),lv=R.levelFor(0).value,profile=H.enemies.find(e=>e.name==='白装束');
const weight=H.xpWeight(profile,10,true,false),xp=H.yieldXp(0,0,false,false,weight,lv);
assert.equal(xp,Math.round(weight*lv*lv/4));
assert.equal(H.yieldXp(0,0,false,false,weight,BigInt(lv)),BigInt(xp));
const first=H.awardXp(lv,BigInt(xp));assert(first.level>=BigInt(lv));assert(first.xp<H.xpCost(first.level));
assert.equal(H.yieldXp(0,0,false,true,50,10n**300n),50n*10n**600n/4n);
const game=require('node:fs').readFileSync(require.resolve('../game.js'),'utf8'),world=require('node:fs').readFileSync(require.resolve('../maze-world.js'),'utf8');
assert(!game.includes('if(MazeWorld.active())return;\n  if(!(amount>0)'));
assert(game.includes('const paid=temporaryXp(g.xpValue)'));
assert(game.includes('gainXp(paid);'));
assert(!world.includes('R.heroLevel(')&&!world.includes('R.xpFor('));
console.log('Maze shared XP:',lv,'->',String(first.level),'remaining XP',String(first.xp));
assert(Number.isFinite(R.levelFor(99999).value));assert(Math.abs(R.blessingChance(.12,.001)-.0012)<1e-12);assert.equal(R.blessingChance(1,.05),.5);
const seen=new Set();let bosses=0;for(let i=0;i<10000;i++){const e=R.enemy(123,i);seen.add(e.profile);bosses+=e.boss;if(i%100===99)assert.equal(bosses,(i+1)/100)}assert.equal(seen.size,35);
for(let seed=0;seed<100;seed++)for(let layer=1;layer<=10;layer++){
 const p=L.generate(seed,layer);assert(p.exit.x>p.start.x&&p.exit.z<p.start.z);assert(p.paths.length>=5);assert(p.themes.length>=3);assert(p.slots.length>=18);
 for(const path of p.paths)for(let i=1;i<path.length;i++)assert(p.line(path[i-1].x,path[i-1].z,path[i].x,path[i].z,1.4));
 assert(p.slots.every(s=>p.contains(s.x,s.z,1.4)&&L.dist(s,p.start)>=12));
 assert(p.contains(p.start.x,p.start.z,1.4)&&p.contains(p.exit.x,p.exit.z,1.4));
}
const store={getItem(){throw Error('maze touched seed')},setItem(){throw Error('maze touched save')},removeItem(){throw Error('maze deleted save')}};
assert.equal(RunSave.read(store,'maze').status,'empty');assert.equal(RunSave.write(store,{mode:'maze'},'maze'),false);assert.equal(RunSave.clear(store,'maze'),false);
const kit=require('../assets/maze/kit-v2.json');assert.equal(Object.keys(kit.parts).length,28);for(const p of Object.values(kit.parts)){assert(p.positions.length>0&&p.indices.length>0);assert(p.indices.every(i=>i>=0&&i<p.positions.length/3))}
console.log('Maze V2: 1000 reachable curved layers, 100 bosses/10000 spawns, all 35 species, growth, blessing odds, save isolation, Sculta kit PASS');

// The generic culler must measure distance from each actual maze chunk, not
// the origin of its world-coordinate geometry. Exercise its real implementation.
const vm=require('node:vm');
const cull=game.slice(game.indexOf('function updateLampBudget(force,nowMs)'),game.indexOf('function applyAutoQuality(stage)'));
assert(world.includes('Object.assign(c.group.userData,{_cullX:c.x,_cullZ:c.z,_cullR:Math.hypot(16,16)+8})'));
const makeChunk=(x,z)=>({position:{x:0,z:0},userData:{_cullX:x,_cullZ:z,_cullR:Math.hypot(16,16)+8},visible:true});
const near=makeChunk(144,-144),far=makeChunk(16,-16);
const ctx={W:{lampLights:[],mapRuntime:{},group:{children:[near,far]}},player:{x:145,z:-145},camera:{position:{x:145,z:-145}},game:{mode:'playing',mapKey:'maze'},MAPS:{maze:{fog:[0,0,54]}},scene:{fog:{far:54}},qualityProfile:()=>({cullPad:5,fog:1}),lampBudgetCount:()=>2,lampBudgetAt:0,perfCounters:{lampCullCalls:0,lampCullChildren:0},perfStats:{lastFrameMs:0},Math};
vm.runInNewContext(cull+'\nupdateLampBudget(true,1000)',ctx);
assert.equal(near.visible,true);assert.equal(far.visible,false);
ctx.player={x:16,z:-16};vm.runInNewContext('updateLampBudget(true,2000)',ctx);
assert.equal(near.visible,false);assert.equal(far.visible,true);
console.log('Maze far-chunk visibility regression PASS');
