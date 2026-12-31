const assert=require('node:assert/strict'),vm=require('node:vm');
const code=require('node:fs').readFileSync(require('node:path').join(__dirname,'../game.js'),'utf8');
const noop=()=>{},ctx={challenge:{active:true,lifeMax:1000},hunt:{armor:0,pending:[]},game:{elapsed:0,mode:'playing'},player:{},ghost:{},temporaryActive:()=>false,playerProtected:()=>false,kindOf:()=>({}),bossEnraged:()=>false,selectedHero:'gun',DEBUG_MODE:false,CHALLENGE_HIT_INTERVAL:1,updateLifeUI:noop,playSfx:noop,$:()=>({style:{}}),heroRespawn:noop,storyCue:noop};
vm.runInNewContext(code.slice(code.indexOf('function challengeDamagePlayer('),code.indexOf('\n}',code.indexOf('function challengeDamagePlayer('))+2),ctx);
function hit(atk,reason='attack',boss=false){return ctx.challengeDamagePlayer({atkValue:atk,isBoss:boss},reason,1)}
for(const [atk,armor,reason,dmg] of [[100,0,'attack',10],[1000,0,'orb',100],[1e100,0,'attack',250],[1e100,10,'attack',184],[1e100,10,'meteor',250],[1e100,10,'gravehand',250]]){
 ctx.hunt.armor=armor;ctx.challenge.life=1000;ctx.game.elapsed+=1;assert(hit(atk,reason,true));assert.equal(ctx.challenge.life,1000-dmg);
}
ctx.game.elapsed+=.49;assert.equal(hit(1e100),false);
ctx.game.elapsed=ctx.hunt.damageReadyAt;assert(hit(1e100));assert.equal(ctx.challenge.life,566);
console.log('Hero damage and shared immunity PASS');
