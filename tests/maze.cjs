const assert=require('node:assert/strict'),R=require('../maze-rules'),RunSave=require('../run-save');
for(const [steps,lv] of [[0,99999],[1,100999],[2,102009],[10,110461],[100,270479],[232,1005899],[500,14477132],[1000,2095894605]])assert.equal(R.levelFor(steps).value,lv);
assert.equal(R.stepsFor(.79),0);assert.equal(R.stepsFor(.8),1);assert.equal(R.stepsFor(2.4),3);
assert(Number.isFinite(R.levelFor(99999).value));
for(let m=0;m<10000;m++){const cells=R.windowFor(m);assert(cells.length<=38);assert(cells.every(c=>R.validCell(c.i,c.j)));assert(cells.some(c=>c.i+c.j===m+1))}
for(let seed=0;seed<100;seed++)for(let k=0;k<200;k++){
 const i=Math.floor(k/2),j=k-i,p=R.planChunk(seed,i,j);
 const seen=new Set([0]);for(let t=0;t<16;t++)for(const e of p.edges)if(e.open&&e.a!=null){if(seen.has(e.a))seen.add(e.b);if(seen.has(e.b))seen.add(e.a)}assert.equal(seen.size,16);
 for(const [di,dj] of [[1,0],[0,1]])if(R.validCell(i+di,j+dj)){
  const q=R.planChunk(seed,i+di,j+dj),shared=p.edges.filter(e=>e.neighbor===q.id);
  assert.equal(shared.filter(e=>e.open).length,1);for(const e of shared)assert.equal(q.edges.find(f=>f.id===e.id).open,e.open)
 }
 assert.equal(new Set(p.slots.map(s=>s.id)).size,6);
}
const store={getItem(){throw Error('maze touched seed')},setItem(){throw Error('maze touched save')},removeItem(){throw Error('maze deleted save')}};
assert.equal(RunSave.read(store,'maze').status,'empty');assert.equal(RunSave.write(store,{mode:'maze'},'maze'),false);assert.equal(RunSave.clear(store,'maze'),false);
const kit=require('../assets/maze/kit-v1.json');assert.equal(Object.keys(kit.parts).length,16);for(const p of Object.values(kit.parts)){assert(p.positions.length>0&&p.indices.length>0);assert(p.indices.every(i=>i>=0&&i<p.positions.length/3))}
console.log('Maze exponential levels, 10,000 windows, 20,000 connected chunks, shared doorways, save isolation, Sculta kit PASS');
