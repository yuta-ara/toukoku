const assert=require('node:assert/strict'),R=require('../maze-rules'),L=require('../maze-layout'),RunSave=require('../run-save');
for(const [steps,lv] of [[0,99999],[1,100999],[2,102009],[10,110461],[100,270479],[232,1005899],[500,14477132],[1000,2095894605]])assert.equal(R.levelFor(steps).value,lv);
assert.equal(R.stepsFor(.79),0);assert.equal(R.stepsFor(.8),1);assert.equal(R.stepsFor(2.4),3);
assert.equal(R.heroLevel(100).value,259372);assert.equal(R.heroLevel(0).value,99999);assert.equal(R.xpFor(true,false),50);assert.equal(R.xpFor(false,true),30);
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
