const assert=require('node:assert/strict');
const F=require('../tools-items.js');
assert.equal(F.cap,99);
for(const god of [false,true])for(const depth of [0,1,3,20])for(const mallet of [false,true]){
 const q=F.odds(god,depth,mallet);
 assert.ok(Math.abs(q.p+q.heal+q.each*2-1)<1e-12);
 assert.equal(F.roll(god,depth,mallet,0),'permanent');
 if(q.p<1){
   assert.equal(F.roll(god,depth,mallet,q.p),'heal');
   assert.equal(F.roll(god,depth,mallet,q.p+q.heal),'temporary');
   assert.equal(F.roll(god,depth,mallet,.999999999),'tool');
 }
}
assert.equal(F.odds(false,3,true).p,.08);
assert.equal(F.odds(true,1,true).p,1);
assert.equal(F.validate().selected,null);
const state=F.validate({counts:{sake:99,warp:100,horde:2.5,mallet:20,hourglass:-1,unknown:3},selected:'warp',malletMs:30000,freezeMs:5000});
assert.deepEqual(state.counts,{mallet:20,sake:99,warp:0,hourglass:0,horde:0});
assert.equal(state.selected,'mallet');
assert.equal(state.malletMs,30000);
assert.equal(state.freezeMs,5000);
F.restore(state);F.tick(1);assert.equal(F.snapshot().freezeMs,4000);F.tick(4);assert.equal(F.active(),false);
F.clearEffects();assert.equal(F.mallet(),false);
console.log('field tools odds, 99 cap, legacy validation and timers PASS');

// A completed summon can leave a negative fractional frame on both timers.
Object.assign(globalThis,{
 game:{mode:'playing',elapsed:1},challenge:{active:true,life:100},booting:false,
 player:{castT:1},_shikiCastT:1,hunt:{pending:[]},jumping:()=>false,
 notifyHunt:()=>{},saveRun:()=>{},$:()=>({}),Ultimate:{refill:()=>false}
});
F.restore({counts:{mallet:2,sake:1},selected:'mallet'});
assert.equal(F.use(),false);
assert.equal(F.snapshot().counts.mallet,2);
while(player.castT>0){player.castT-=1/60;globalThis._shikiCastT-=1/60}
assert.ok(player.castT<0);
assert.equal(F.use(),true);
assert.equal(F.use(),false);
assert.equal(F.snapshot().counts.mallet,1);
assert.equal(F.use('sake'),false);
assert.equal(F.snapshot().counts.sake,1);
console.log('Item use after summon and non-consuming rejection PASS');
