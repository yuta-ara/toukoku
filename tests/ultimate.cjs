const assert=require('node:assert/strict'),R=require('../rules.js'),S=require('../run-save.js');
const U=R.ultimate;
assert.equal(U.seconds,120);assert.equal(U.slashPower*100,500000);assert.equal(U.blastPower*100,100000);
for(const [r,w] of [[1,1],[4,1],[5,2],[9,2],[10,3],[14,3],[15,4],[19,4],[20,5],[999,5]])assert.equal(U.godRank(true,r),w);
for(let rank=1;rank<=5;rank++){
 const p=R.enemies.find(e=>e.family==='god'&&e.rank===rank);assert(p);
 const base=R.stats(p,1000),friend=R.stats(p,1000,true);assert.equal(friend.hp,base.hp*10);assert.equal(friend.atk,base.atk*10);
}
const base={v:2,mode:'story',area:'road',back:null,phase:'entry',job:'onmyo',density:'normal',level:'1',xp:'0',life:100,chapter:0,cycle:1,rank:0,rankBest:0,rankHold:false,revives:3,deaths:0,kills:0,seconds:0,boons:Object.fromEntries(S.boons.map(k=>[k,0])),kindKills:{}};
assert.deepEqual(S.validate(base).ultimate,{chargeMs:0,godHpRatio:null});
assert.deepEqual(S.validate({...base,ultimate:{chargeMs:90000,godHpRatio:.5}}).ultimate,{chargeMs:90000,godHpRatio:.5});
assert.deepEqual(S.validate({...base,ultimate:{chargeMs:120001,godHpRatio:2}}).ultimate,{chargeMs:0,godHpRatio:null});
console.log('ultimate rank, power, legacy save, validation PASS');
const vm=require('node:vm'),fs=require('node:fs'),ctx=vm.createContext({HuntRules:R,selectedHero:'gun',challenge:{active:true,life:100},game:{mode:'playing',frameNo:1},hunt:{pending:[],backCleared:false},booting:false,document:{hidden:false,getElementById:()=>null},playSfx:()=>{},console});
vm.runInContext(fs.readFileSync(require('node:path').join(__dirname,'../ultimate.js'),'utf8'),ctx);
const run=s=>vm.runInContext(s,ctx);
for(const hits of [1,100]){
 run('Ultimate.u.charge=0;Ultimate.u.activeLeft=0');
 run('for(let i=0;i<120;i++){for(let j=0;j<'+hits+';j++)Ultimate.hit("melee");for(let j=0;j<20;j++)Ultimate.step(.05)}');
 assert.equal(run('Ultimate.u.charge'),120);
}
run('Ultimate.u.charge=0;Ultimate.u.activeLeft=0;for(let i=0;i<20;i++){Ultimate.hit("ultGod");Ultimate.step(.05)}');
assert.equal(run('Ultimate.u.charge'),0);
run('Ultimate.hit("shiki");game.mode="paused";Ultimate.step(1)');
assert.equal(run('Ultimate.u.charge'),0);
console.log('ultimate gauge and pause PASS');
