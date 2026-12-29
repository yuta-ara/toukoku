'use strict';
// The reference is fixed at spawn. A stronger player always keeps the advantage.
const HuntRules=(()=>{
 // Body family, name, first stage, HP, attack, metres/sec, signature, technique, pattern, unlock.
 const enemies=[
 ['normal','白装束',1,40,12,3.2,'wave','地走り','single',2],
 ['swift','焚児',1,20,8.4,4.8,'boost','疾走','speed',2],
 ['brute','混漢',1,60,48,2.2,'wave','二連震','repeat',3],
 ['tough','肉壁',1,200,8.4,1.8,'boost','硬化','armor',3],
 ['screamer','忌蟲',1,32,8.4,2.6,'call','白装束招き','normal',5],
 ['still','嫻死',1,120,72,3.8,'bind','金縛り','single',7],
 ['normal','縫い女',2,49,15,3.1,'boost','縫合','heal',2],
 ['swift','這い影',2,24,11,4.9,'wave','二股走り','fork',2],
 ['screamer','呼子',2,38,13,3.1,'boost','群れの号令','rally',3],
 ['brute','骨砕き',3,86,40,2.4,'wave','砕骨扇','fan',3],
 ['tough','錆鎧',3,176,16,2.1,'boost','血の分配','mend',3],
 ['still','逆さ姫',3,68,34,3.7,'wave','鋏波','pair',3],
 ['normal','釘打ち',4,64,21,3.4,'spikes','釘の陣','single',4],
 ['brute','墓掘り',4,110,46,2.35,'spikes','墓列','row',4],
 ['swift','針鼠',4,41,16,4.7,'spikes','足縫い','repeat',4],
 ['screamer','産声',5,57,16,3.3,'call','焚児招き','swift',5],
 ['tough','骨塔',5,230,18,2,'spikes','骨の十字','cross',5],
 ['normal','喪主',5,81,22,3.1,'call','混漢招き','brute',5],
 ['still','花嫁',6,108,44,3.6,'spikes','彼岸花','ring',6],
 ['brute','背負い鬼',6,150,56,2.6,'call','肉壁招き','tough',6],
 ['swift','糸引き',6,50,19,5.1,'bind','双糸','pair',7],
 ['screamer','空洞',7,76,20,3.3,'bind','沈黙の扇','fan',7],
 ['normal','鳥居守',7,95,28,3.55,'bind','十文字','cross',7],
 ['tough','石棺',7,275,22,2.1,'call','嫻死招き','still',7],
 ['still','星喰い',8,135,59,3.9,'meteor','墜星','single',8],
 ['swift','火車',8,63,25,5.2,'meteor','流星列','row',8],
 ['brute','首狩り',9,186,62,2.8,'meteor','双星','pair',9],
 ['screamer','絞首花',9,86,29,3.55,'bind','遅縛','repeat',9],
 ['tough','炉心',10,315,35,2.3,'meteor','鉄雨','repeat',10],
 ['still','日蝕',10,175,85,4.1,'meteor','黒い太陽','giant',10]
 ].map(([family,name,stage,hp,atk,speed,art,skill,pattern,unlock],id)=>{
   return {id,family,name,stage,hp,atk,speed,art,skill,pattern,unlock}
 });
 // God family: arena-only, five ranks mirroring the still
 // family's stage/unlock progression. Base stats run about
 // GOD_SCALE times the strongest ordinary family (still:
 // avg HP121 atk59); tune the whole family with GOD_SCALE.
 const GOD_SCALE=2.5;
 const godRows=[
  // name, stage, hp, atk, speed, art, skill, pattern, unlock, xp
  // xp is explicit: extrapolating the deviation formula to
  // god stats would give 30-421 (ordinary max is 5.17).
  ['神使',1,300,180,3.9,'bind','神縛','single',7,8],
  ['荒神',3,340,200,4.0,'wave','神威','fan',3,10],
  ['禍津神',6,400,230,4.1,'spikes','禍津','ring',6,13],
  ['大御神',8,470,260,4.2,'meteor','天罰','row',8,17],
  ['始源神',10,550,300,4.3,'meteor','原初の光','giant',10,22]
 ];
 for(const [name,stage,hp,atk,speed,art,skill,pattern,unlock,xp] of godRows)
   enemies.push({id:enemies.length,family:'god',name,stage,
     hp:Math.round(hp*GOD_SCALE/2.5),atk:Math.round(atk*GOD_SCALE/2.5),
     speed,art,skill,pattern,unlock,arenaOnly:true,givenXp:xp});
 // Fixed population, not just the monsters currently unlocked or alive.
 // Gods are excluded from the population statistics so the
 // original thirty keep their exact deviation/xp values; a
 // god's own deviation is extrapolated from the same mean/sigma.
 const weights={hp:.4,atk:.4,speed:.2};
 const population=enemies.filter(e=>!e.arenaOnly);
 for(const e of enemies)e.deviation={};
 for(const field of Object.keys(weights)){
   const mean=population.reduce((sum,e)=>sum+e[field],0)/population.length;
   const sigma=Math.sqrt(population.reduce((sum,e)=>sum+(e[field]-mean)**2,0)/population.length);
   for(const e of enemies)e.deviation[field]=50+(sigma?10*(e[field]-mean)/sigma:0);
 }
 const score=e=>Object.keys(weights).reduce((s,k)=>s+weights[k]*e.deviation[k],0);
 const baseline=score(enemies.find(e=>e.name==='白装束'));
 for(const e of enemies)e.xp=e.givenXp??2**((score(e)-baseline)/10);
 function xpWeight(profile,stage,arena=false,reinforcement=false){
   const enabled=profile.skill&&(arena||profile.unlock<=stage)&&!reinforcement&&!(arena&&profile.art==='call');
   return profile.xp*(enabled?1.25:1);
 }
 function speedScale(level){return 1+.22*(1-1/Math.sqrt(Math.max(1,level)))}
 function castChance(n,boss){return boss?Math.min(.74,.52+n*.022):Math.min(.44,.2+n*.024)}
 const arenaMax=999;
 // XP cost is piecewise linear by digit segment: levels
 // 1-9, 10-99, 100-999, 1000-9999, ... each segment's
 // slope (the per-level increase of the cost) doubles,
 // and the cost itself is continuous at every boundary.
 //   Lv1-9:     cost = 20 x Lv
 //   Lv10-99:   cost = 200 + 40 x (Lv-10)
 //   Lv100-999: cost = 3800 + 80 x (Lv-100)
 //   Lv1000-:   cost = 75800 + 160 x (Lv-1000), and so on.
 // All arithmetic is BigInt, so huge levels stay exact.
 // Segment d covers [10^d, 10^(d+1)) for d>=1, and [1,10)
 // for d=0; slope(d)=20*2^d; cost at the segment start is
 // built up segment by segment to keep continuity.
 function xpSegment(d){
   let start=1n,cost=20n,slope=20n;
   for(let j=1;j<=d;j++){
     const next=10n**BigInt(j);
     cost+=slope*(next-start);
     start=next;slope*=2n;
   }
   return {start,cost,slope};
 }
 function xpCost(L){
   const level=BigInt(L);
   if(level<1n)return 0n;
   const d=level.toString().length-1;
   const seg=xpSegment(d);
   return seg.cost+seg.slope*(level-seg.start);
 }
 // Cumulative XP needed to reach level L from level 1:
 // sum of xpCost(i) for i=1..L-1, exact in BigInt.
 function threshold(L){
   const level=BigInt(L);
   if(level<=1n)return 0n;
   const d=level.toString().length-1;
   let total=0n;
   for(let j=0;j<d;j++){
     const seg=xpSegment(j),next=xpSegment(j+1).start;
     const n=next-seg.start;
     total+=n*seg.cost+seg.slope*n*(n-1n)/2n;
   }
   const seg=xpSegment(d),n=level-seg.start;
   total+=n*seg.cost+seg.slope*n*(n-1n)/2n;
   return total;
 }
 function isqrt(value){
   if(value<2n)return value;
   let x=1n<<BigInt(Math.ceil(value.toString(2).length/2));
   for(;;){
     const next=(x+value/x)/2n;
     if(next>=x)return x;
     x=next;
   }
 }
 function levelCost(L,n){
   const level=BigInt(L);
   return Number(threshold(level+BigInt(n))-threshold(level));
 }
 function awardXp(L,amount){
   const start=BigInt(L),total=threshold(start)+BigInt(amount);
   // Find the digit segment whose cumulative range holds
   // total, then solve the segment's quadratic exactly.
   let d=0;
   while(threshold(xpSegment(d+1).start)<=total)d++;
   const seg=xpSegment(d);
   let base=0n;
   for(let j=0;j<d;j++){
     const s=xpSegment(j),n=xpSegment(j+1).start-s.start;
     base+=n*s.cost+s.slope*n*(n-1n)/2n;
   }
   const rem=total-base;
   // Largest n with n*cost + slope*n*(n-1)/2 <= rem.
   const b=2n*seg.cost-seg.slope;
   let n=(isqrt(b*b+8n*seg.slope*rem)-b)/(2n*seg.slope);
   const sumTo=k=>k*seg.cost+seg.slope*k*(k-1n)/2n;
   while(sumTo(n+1n)<=rem)n++;
   while(n>0n&&sumTo(n)>rem)n--;
   const level=seg.start+n;
   return {level,xp:total-threshold(level)};
 }
 function levelAt(xp){return Number(awardXp(1,Math.floor(xp)).level)}
 // n is zero-based and never resets at a cycle boundary.
 const goals=[4,13,28,52,90,145,220,320,460,650];
 const wages=[4,9,20,44,95,200,410,810,1570,3100];
 // One full crossing multiplies combat stats by ten over the previous finale.
 function scale(n,step){return 10**Math.floor(n/10)*step**(n-9-Math.floor(n/10))}
 function target(n){
   return n<10?goals[n]:Math.round(650*Math.sqrt(scale(n,1.58)))
 }
 function reward(n){
   return n<10?wages[n]:Math.round(3100*scale(n,1.99))
 }
 // Training uses one visible enemy level. Only the training rank scales its stats and XP.
 // Count decades before the bonus so crossing a boundary cannot feed back on itself.
 const arenaFactors=Array.from({length:arenaMax+1},(_,rank)=>{
   const base=2**rank,decades=Math.floor(Math.log10(12*base))-1;
   return base*(1+decades*.25);
 });
 function arenaFactor(rank=0){return arenaFactors[Math.min(arenaMax,Math.max(0,Math.floor(rank)))]}
 function trainingProfile(index,rank=0){
   // Only the top two stage bands for the rank: as the arena
   // rank rises, low species drop out instead of diluting the
   // pool. rank0: stage1, rank1: stage1-2, rank5: stage5-6,
   // rank9 and beyond: stage9-10. Gods follow the same rule.
   const top=Math.min(10,1+Math.max(0,rank||0));
   const pool=enemies.filter(e=>e.stage<=top&&e.stage>=top-1);
   // Random draw from the band, not a fixed rotation: the top
   // band appears twice as often as the band below it, and gods
   // at half weight so a god is an event, not the wallpaper.
   // Rank itself is unbounded; from rank9 the band stays at
   // stage9-10 and only the level keeps rising.
   let total=0;
   const weights=pool.map(e=>{
     const w=(e.stage===top?2:1)*(e.arenaOnly?.5:1);
     total+=w;return w;
   });
   let roll=Math.random()*total;
   for(let i=0;i<pool.length;i++){roll-=weights[i];if(roll<0)return pool[i]}
   return pool[pool.length-1];
 }
 function arenaLevel(_stage,rank){return 12*arenaFactor(rank)}
 function enemyLevel(n,rank,arena){
   if(arena)return arenaLevel(n,rank);
   if(n<10)return n?Math.ceil(target(n)*.74):1;
   if(n%10===0)return enemyLevel(n-1,0,false)*10;
   return Math.round(481*scale(n,1.99))
 }
 function yieldXp(n,rank,arena,boss,weight){
   return Math.max(1,Math.round(enemyLevel(n,0,arena)*(boss?50:weight)))*(arena?arenaFactor(rank):1)
 }
 function curve(area,rank,cycle,chapter=area){
   const stats=baseCurve(area,rank,cycle,chapter);
   stats.bossHp*=10;stats.bossAtk*=10;
   return stats;
 }
 function baseCurve(area,rank,cycle,chapter){
   const n=(cycle-1)*10+chapter;
   const power=L=>L; // enemy HP is coefficient x enemy level
   if(area===6){
    const base=1,mul=arenaFactor(rank);
    return {base,target:Math.ceil(base*1.15),mul,hp:mul*Math.round(27*power(base)),bossHp:mul*Math.round(108*power(base)),atk:mul*Math.max(9,Math.round(8*base)),bossAtk:mul*Math.round(13*base)}
   }
   const goal=target(n);
   if(n>=10){
    // Enemy level carries the lap jump. Within a lap retain the existing
    // HP/attack growth relative to XP so later chapters do not get harder.
    const level=enemyLevel(n,0,false),boundary=n%10===0;
    const anchor=boundary?n-1:9;
    const ref=boundary?baseCurve(5,0,cycle-1,9):baseCurve(5,0,1,9);
    const ratio=level/enemyLevel(anchor,0,false);
    const steps=boundary?0:n-9-Math.floor(n/10);
    const out={base:level,target:goal,levelRatio:boundary?ratio:1};
    for(const key of ['hp','bossHp','atk','bossAtk']){
      const step=key.toLowerCase().endsWith('atk')?1.26:1.58;
      out[key]=Math.round(ref[key]*ratio*(step/1.99)**steps);
    }
    return out
   }
   const base=n?Math.ceil(goal*.74):1;
   return {base,target:goal,hp:Math.round((38+2*n)*power(base)),bossHp:Math.round((145+18*n)*power(goal)),atk:(11+n)*base,bossAtk:(18+n)*goal}
 }
 // Keep the under-level penalty but reward rapid weapon hits near the boss target.
 // Technique counts grow on a straight line, +1 per 100
 // levels, capped at 9999 for performance. Hit damage is
 // coefficient x level with no ceiling; reach is linear
 // with its existing cap; interval is fixed.
 function technique(job,lv){
   lv=Math.max(1,Math.floor(lv)||1);
   const count=Math.min(9999,1+Math.floor(lv/100));
   if(job==='samurai')return {name:'次元斬',unit:'段',
     count:Math.min(9999,2+Math.floor(lv/100)),
     reach:Math.min(200,6+.48*(lv-1)),interval:.34};
   if(job==='ninja')return {name:'影分身',unit:'体',count,
     reach:Math.min(84,13+.11*(lv-1)),interval:.34,hit:9*lv};
   if(job==='gun')return {name:'浮遊砲台',unit:'基',count,
     reach:Math.min(145,20+.14*(lv-1)),interval:.32,hit:8*lv};
   return null;
 }
 function weaponMastery(level,goal){
   return Math.max(0,Math.min(1,(level/goal-.8)*5))
 }
 function bossFactor(level,goal,open,martial=false){
   const ratio=Math.min(1,level/goal);
   return Math.max(.025,ratio**3)*(open?1.65:.32+(martial?.68*weaponMastery(level,goal):0))
 }
 function pressure(level,goal,open,martial=false){
   return (open?.135:.019)*Math.max(.10,Math.min(1,level/goal)**3)+(martial?weaponMastery(level,goal)*(open?.32:.16):0)
 }
 function resolve(level,goal){
   const f=Math.min(1,level/(goal*.92));
   return Math.max(.075,f**6)
 }
 function road(chapter){return [0,1,2,3,4,1,3,4,2,5][chapter]}
 function predict(x,z,vx,vz,time){
   return {x:x+vx*time,z:z+vz*time}
 }
 function damage(raw,chain,ferocity){return raw*1.01**ferocity*(1+.035*Math.min(6,Math.max(0,chain-1)))}
 function duel(g,player,ghosts){
   const close=e=>(e.x-player.x)**2+(e.z-player.z)**2<=100;
   return close(g)&&!ghosts.some(e=>e!==g&&!e.dead&&close(e));
 }
 return {duel,arenaMax,awardXp,xpCost,trainingProfile,technique,arenaFactor,levelCost,xpWeight,enemies,speedScale,castChance,arenaLevel,resolve,road,pressure,enemyLevel,yieldXp,target,bossFactor,predict,reward,curve,levelAt,damage,GOD_SCALE}
})();
if(typeof module!=='undefined')module.exports=HuntRules;
