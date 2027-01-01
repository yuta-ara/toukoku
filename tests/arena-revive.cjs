const assert=require('node:assert/strict'),vm=require('node:vm');
const source=require('node:fs').readFileSync(require.resolve('../game.js'),'utf8');
const handler=source.slice(source.indexOf('function heroRespawn(){'),source.indexOf('function finishFall(){'));
for(const rank of [1,2,5,10,11]){
 const nodes={},noop=()=>{},boss={hp:123},saved=[];
 const challenge={areaIndex:6,arenaRank:rank-1,life:0,revivesLeft:3,boss};
 const ctx={challenge,game:{mode:'playing'},hunt:{pending:[]},FieldTools:{clearEffects:noop},
   resetJump:noop,resetSpecialInput:noop,clearTemporary:noop,updateLifeUI:noop,
   pauseGame(){ctx.game.mode='paused'},resumeGame(){ctx.game.mode='playing'},
   $:id=>nodes[id]??={classList:{remove:noop}},jobNames:{samurai:'侍'},selectedHero:'samurai',
   lastDamageSummary:()=>'',heroLifeMax:()=>100,atEntry:i=>assert.equal(i,6),
   saveRun:()=>saved.push(challenge.arenaRank),finishFall:()=>{ctx.over=true}};
 vm.runInNewContext(handler,ctx);
 for(let i=1;i<=3;i++){
   ctx.heroRespawn();
   nodes.fall.onclick({target:{closest:()=>({id:'again',dataset:{}})}});
   assert.equal(challenge.arenaRank,rank-1);
   assert.equal(challenge.revivesLeft,3-i);
   assert.equal(challenge.invulnT,3);
   assert.equal(challenge.life,100);
   assert.equal(challenge.boss,boss);
   assert.equal(ctx.game.mode,'playing');
   assert.equal(ctx.runSavePhase,'entry');
 }
 assert.deepEqual(saved,Array(3).fill(rank-1));
 ctx.heroRespawn();assert(ctx.over);
}
console.log('Arena revive ranks 1,2,5,10,11 PASS');
