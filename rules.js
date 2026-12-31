'use strict';
// The reference is fixed at spawn. A stronger player always keeps the advantage.
const HuntRules=(()=>{
 // Body family, name, first stage, HP, attack, metres/sec, signature, technique, pattern, unlock.
 const enemies=[
 ['normal','白装束',1,40,12,3.2,'kanashibari','金縛り','single',2],
 ['swift','焚児',1,20,8.4,4.8,'boost','疾走','speed',2],
 ['brute','混漢',1,60,48,2.2,'wave','二連震','repeat',3],
 ['tough','肉壁',1,200,8.4,1.8,'boost','硬化','armor',3],
 ['screamer','忌蟲',1,32,8.4,2.6,'gather','呼び声','single',5],
 ['still','嫻死',1,120,72,3.8,'gravehand','引きずり込み','single',7],
 ['normal','縫い女',2,49,15,3.1,'kanashibari','縫い止め','pair',2],
 ['swift','這い影',2,24,11,4.9,'wave','二股走り','fork',2],
 ['screamer','呼子',2,38,13,3.1,'gather','群れの号令','single',3],
 ['brute','骨砕き',3,86,40,2.4,'wave','砕骨扇','fan',3],
 ['tough','錆鎧',3,176,16,2.1,'spikes','錆の棘','repeat',3],
 ['still','逆さ姫',3,68,34,3.7,'gravehand','逆さの手','pair',3],
 ['normal','釘打ち',4,64,21,3.4,'kanashibari','釘縛り','repeat',4],
 ['brute','墓掘り',4,110,46,2.35,'spikes','墓列','row',4],
 ['swift','針鼠',4,41,16,4.7,'spikes','足縫い','repeat',4],
 ['screamer','産声',5,57,16,3.3,'gather','産声の号令','single',5],
 ['tough','骨塔',5,230,18,2,'spikes','骨の十字','cross',5],
 ['normal','喪主',5,81,22,3.1,'kanashibari','葬縛','ring',5],
 ['still','花嫁',6,108,44,3.6,'gravehand','彼岸の手','ring',6],
 ['brute','背負い鬼',6,150,56,2.6,'call','肉壁招き','tough',6],
 ['swift','糸引き',6,50,19,5.1,'bind','双糸','pair',7],
 ['screamer','空洞',7,76,20,3.3,'gather','空洞の号令','single',7],
 ['normal','鳥居守',7,95,28,3.55,'kanashibari','十文字縛り','cross',7],
 ['tough','石棺',7,275,22,2.1,'call','嫻死招き','still',7],
 ['still','星喰い',8,135,59,3.9,'gravehand','死出の手','single',8],
 ['swift','火車',8,63,25,5.2,'meteor','流星列','row',8],
 ['brute','首狩り',9,186,62,2.8,'meteor','双星','pair',9],
 ['screamer','絞首花',9,86,29,3.55,'gather','絞首の号令','single',9],
 ['tough','炉心',10,315,35,2.3,'meteor','鉄雨','repeat',10],
 ['still','日蝕',10,175,85,4.1,'gravehand','黄泉の手','giant',10]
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
  ['名もなき神',1,300,180,3.9,'bind','神縛','single',7,8],
  ['ティタン',3,340,200,4.0,'wave','神威','fan',3,10],
  ['オリンポスの神々',6,400,230,4.1,'spikes','禍津','ring',6,13],
  ['創造神',8,470,260,4.2,'meteor','天罰','row',8,17],
  ['始源神',10,550,300,4.3,'meteor','原初の光','giant',10,22]
 ];
 for(const [name,stage,hp,atk,speed,art,skill,pattern,unlock,xp] of godRows)
   enemies.push({id:enemies.length,family:'god',name,stage,
     hp:Math.round(hp*GOD_SCALE/2.5),atk:Math.round(atk*GOD_SCALE/2.5),
     speed,art,skill,pattern,unlock,arenaOnly:true,givenXp:xp});
 // Species rank 1-5 within each family: the order species
 // appear in the table above (god rows likewise). The loop
 // (周回) decides which rank appears: loop1 rank1, loop2
 // rank2, ... loop5 and beyond rank5, in story and arena
 // alike. Family is random; rank is not.
 {
   const seen={};
   for(const e of enemies)e.rank=(seen[e.family]=(seen[e.family]||0)+1);
 }
 function cycleRank(cycle){return Math.min(5,Math.max(1,Math.floor(cycle)||1))}
 function profileForFamily(family,cycle){
   const rank=cycleRank(cycle);
   return enemies.find(e=>e.family===family&&e.rank===rank)
     ||enemies.find(e=>e.family===family);
 }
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
 // XP cost follows the player's formula: with n the
 // number of digits of the level,
 //   cost(Lv) = ceil(20 x Lv^(1+0.1n))
 // (Lv1-9: exponent 1.1, Lv10-99: 1.2, Lv100-999: 1.3,
 // and so on). The formula is used as written, so the
 // cost jumps at digit boundaries instead of being
 // smoothed: Lv99 -> 100 is 4964 -> 7963 (x1.60),
 // Lv999 -> 1000 is 158660 -> 316979 (x2.00), and
 // Lv9999 -> 10000 is 7961029 -> 20000000 (x2.51).
 // Costs are exact (ceiling of the formula) up to
 // Lv100000 via a prefix-sum table. Beyond that the
 // cumulative threshold is the exact table value plus
 // an Euler-Maclaurin integral of the same formula per
 // digit segment, evaluated in log space and returned
 // as a BigInt with about fifteen significant digits,
 // so levels far past 1e10 (exponent above 2) neither
 // overflow nor lose the shape of the curve. A single
 // level's cost beyond the table is the formula itself
 // evaluated the same way.
 const XP_EXACT_LIMIT=100000;
 let xpPrefix=null;
 function xpCostFormula(level){
   const n=level.toString().length;
   if(level<BigInt(XP_EXACT_LIMIT)){
     const l=Number(level);
     return BigInt(Math.ceil(20*l**(1+.1*n)));
   }
   return bigFromLog10(Math.log10(20)+(1+.1*n)*log10Big(level));
 }
 function xpCost(L){
   const level=BigInt(L);
   if(level<1n)return 0n;
   return xpCostFormula(level);
 }
 function log10Big(value){
   const s=value.toString(),head=s.slice(0,15);
   return Math.log10(Number(head))+(s.length-head.length);
 }
 function bigFromLog10(log){
   if(!(log>0))return 0n;
   if(log<15)return BigInt(Math.max(1,Math.round(10**log)));
   const exp=Math.floor(log),mant=10**(log-exp);
   return BigInt(String(Math.round(mant*1e14)))*10n**BigInt(exp-14);
 }
 // Approximate sum of 20*x^(1+0.1n) for x in [a,b), one
 // digit segment at a time, as a BigInt. Terms are
 // combined in log space so huge ranges stay finite.
 function xpApproxSum(a,b){
   let total=0n;
   while(a<b){
     const n=a.toString().length;
     const segEnd=10n**BigInt(n);
     const end=b<segEnd?b:segEnd;
     const p=1+.1*n,la=log10Big(a),lb=log10Big(end);
     const count=end-a;
     if(count<=10000000n){
       // Narrow range: integrate relative to f(a) so the
       // huge integral terms do not cancel away precision.
       const c=Number(count),r=c*10**(-la);
       let factor=c;
       if(r>0){
         const lr=Math.log1p(r);
         factor=c*Math.expm1((p+1)*lr)/((p+1)*r)
           -.5*Math.expm1(p*lr);
       }
       total+=bigFromLog10(Math.log10(20)+p*la+Math.log10(factor));
       a=end;continue;
     }
     const terms=[
       [1,Math.log10(20/(p+1))+(p+1)*lb],
       [-1,Math.log10(20/(p+1))+(p+1)*la],
       [-1,Math.log10(10)+p*lb],
       [1,Math.log10(10)+p*la],
       [1,Math.log10(20*p/12)+(p-1)*lb],
       [-1,Math.log10(20*p/12)+(p-1)*la]
     ];
     const peak=Math.max(...terms.map(t=>t[1]));
     const scaled=terms.reduce((s,t)=>s+t[0]*10**(t[1]-peak),0);
     if(scaled>0)total+=bigFromLog10(peak+Math.log10(scaled));
     a=end;
   }
   return total;
 }
 function xpPrefixBuild(){
   if(xpPrefix)return;
   xpPrefix=[0n,0n];
   let total=0n;
   for(let i=1;i<XP_EXACT_LIMIT;i++){
     total+=xpCostFormula(BigInt(i));
     xpPrefix.push(total);
   }
 }
 // Cumulative XP needed to reach level L from level 1:
 // sum of xpCost(i) for i=1..L-1.
 function threshold(L){
   const level=BigInt(L);
   if(level<=1n)return 0n;
   xpPrefixBuild();
   if(level<=BigInt(XP_EXACT_LIMIT))return xpPrefix[Number(level)];
   return xpPrefix[XP_EXACT_LIMIT]
     +xpApproxSum(BigInt(XP_EXACT_LIMIT),level);
 }
 function levelCost(L,n){
   const level=BigInt(L),count=BigInt(n);
   if(count<=0n)return 0;
   if(level>=BigInt(XP_EXACT_LIMIT)&&count<=1000000n)
     return Number(xpApproxSum(level,level+count));
   return Number(threshold(level+count)-threshold(level));
 }
 function awardXp(L,amount){
   const start=BigInt(L),progress=BigInt(amount);
   if(progress<xpCost(start))return {level:start,xp:progress};
   const total=threshold(start)+progress;
   let lo=start,step=1n,hi=start+1n;
   while(threshold(hi)<=total){
     lo=hi;step*=2n;hi=start+step;
   }
   while(lo+1n<hi){
     const mid=(lo+hi)/2n;
     if(threshold(mid)<=total)lo=mid;else hi=mid;
   }
   return {level:lo,xp:total-threshold(lo)};
 }
 function levelAt(xp){return Number(awardXp(1,Math.floor(xp)).level)}
 // Training uses one visible enemy level. Only the training
 // rank scales its stats and XP: enemy level is 2^rank with
 // twenty percent compound interest per rank on top, so
 // level = 2^rank x 1.20^rank (rank0=1, rank3=14, rank4=33,
 // rank10=6340, rank20=40199887, rank100 is about 8.28e7x
 // 2^100, roughly 1.05e38).
 // Enemy strength is that level times the species base
 // values, gods included. Capped at 1e308 so very high
 // ranks stay finite instead of Infinity.
 function arenaFactor(rank=0){
   const r=Math.max(0,Math.floor(rank||0));
   // Rounded so the displayed level is the real level.
   return Math.min(1e308,Math.round(2**r*1.20**r));
 }
 function trainingProfile(index,cycle=1){
   // Arena species rank follows the story loop (周回), not
   // the arena rank: loop1 rank1 species only, loop2 rank2,
   // ... loop5 and beyond rank5 only. Which family appears
   // is a random draw. Gods appear only after clearing loop1:
   // loop1 draws from the six ghost families, loop2 and
   // beyond from all seven families at equal odds (1/7 god).
   // Arena rank still scales enemy level via arenaFactor.
   const rank=cycleRank(cycle);
   const pool=enemies.filter(e=>e.rank===rank&&
     (cycle>=2||!e.arenaOnly));
   return pool[Math.floor(Math.random()*pool.length)];
 }
 // Arena enemy level starts at 1 whenever you enter and
 // grows with each arena rank via arenaFactor above.
 function arenaLevel(_stage,rank){return arenaFactor(rank)}
 function enemyLevel(n,rank,arena){
   if(arena)return arenaLevel(n,rank);
   // One formula for the whole story: enemy level doubles
   // every stage, and a new loop starts at ten times the
   // previous finale. n is zero-based across loops, so
   //   level = 2^(stage-1) x 5120^(loop-1)
   // (loop1: 1,2,4,...,512; loop2: 5120,...,2621440).
   // Capped at 1e308 so unbounded loops stay finite numbers
   // instead of Infinity (fmtNum would show infinity, but
   // HP/XP arithmetic must not turn into NaN).
   const stage=n%10,loop=Math.floor(n/10),e2=stage+9*loop,e10=loop*(loop+1)/2;
   const log=e2*Math.LOG10E*Math.LN2+e10;
   if(log>=308)return 1e308;
   return Math.min(1e308,2**e2*10**e10);
 }
 // One rule for every enemy, story and arena, gods and
 // bosses included: strength is enemy level times the
 // species base values in the table above. The boss is
 // ten times its species. There is no hidden internal
 // level, no assumed player level, and no damage
 // reduction for being under-levelled: a level gap shows
 // up as the HP and attack gap itself.
 function stats(profile,level,boss=false){
   const mul=level*(boss?10:1);
   return {hp:Math.max(1,Math.min(Number.MAX_VALUE,Math.round(profile.hp*mul))),
     atk:Math.max(1,Math.min(Number.MAX_VALUE,Math.round(profile.atk*mul)))};
 }
 // XP is species weight times enemy level squared over
 // four, one rule for story and arena, gods and bosses
 // included (boss weight 50). The square matches the
 // level-up cost growing faster than the level itself
 // (see xpCost: 20 x Lv^(1+0.1n) by digit count), so
 // same-level enemies keep paying for progress while
 // far stronger enemies pay much more. Strictness sits
 // on the cost side, not here: an earlier experiment
 // divided XP by eight and then by four hundred, and
 // both were reverted to the original four.
 function yieldXp(n,rank,arena,boss,weight,levelOverride){
   const level=levelOverride??(arena?arenaFactor(rank):enemyLevel(n,rank,false));
   const value=boss?50:weight;
   if(level<1e150)return Math.max(1,Math.round(value*level*level/4));
   const e=BigInt(Math.round(level)),w=BigInt(Math.round(value*1000000));
   return (e*e*w+2000000n)/4000000n;
 }
 // Companion counts grow by +1 per 100 levels, capped at 999.
 // Dimension-slash counts retain the separate 9999 ceiling. Hit damage is
 // coefficient x level with no ceiling; reach is linear
 // with its existing cap; interval is fixed.
 const ALLY_CAP=999;
 const jobs={
   samurai:{summon:'武者',far:{name:'破魔弓',power:16,t:.50,range:55,extra:.5,cap:2,style:'arrow'},near:{name:'居合・次元斬',power:88,t:1,range:5,angle:160,extra:1,cap:5,style:'wave'}},
   gun:{summon:'空挺支援隊',far:{name:'小銃',power:5,t:.10,range:60,extra:0,cap:0,style:'bullet'},near:{name:'散弾銃',power:84,t:1.2,range:6,angle:70,extra:.8,cap:4,style:'bullet'}},
   ninja:{summon:'影分身',far:{name:'手裏剣',power:8,t:.20,range:36,extra:.3,cap:2,style:'shuriken'},near:{name:'鎖鎌',power:48,t:.60,range:4,angle:360,extra:1,cap:6,style:'kama'}},
   onmyo:{summon:'式神',far:{name:'追尾御札',power:20,t:.50,range:44,extra:.5,cap:5,style:'ofuda'},near:{name:'呪印掌',power:120,t:1.5,range:2.5,angle:100,extra:.9,cap:6,style:'ofuda'}}
 };
 const allyStats={knight:[160,96],dog:[85,86.4],dragon:[100,268.8],fox:[65,115.2],crow:[55,162.4],tiger:[85,67.2],snake:[120,179.2],oni:[140,232]};
 const samuraiArmy={attack:{name:'騎兵',hp:90,hit:180,interval:1.5,range:3,speed:4.8,stand:1.6,role:'front',extra:1.2,cap:3,dashR:12,dashSpeed:7,dashTime:12/7},guard:{name:'盾兵',hp:150,hit:60,interval:1,range:3,speed:4.8,stand:2,role:'front',tauntR:8},normal:{name:'刀兵',hp:100,hit:96,interval:.8,range:4,speed:4.8,stand:2,role:'front',extra:.8,cap:3},wander:{name:'弓兵',hp:70,hit:105,interval:1,range:40,speed:4.8,stand:32,role:'rear',minStand:20}};
 const supportTiers=[[1,'榴弾支援',4,3],[10,'支援ドローン',6,6],[50,'装甲車支援',8,10],[100,'攻撃ヘリ支援',10,16],[300,'航空隊支援',13,24],[999,'大規模航空支援',16,32]];
 function support(n){return supportTiers.slice().reverse().find(t=>n>=t[0])||null}
 function weaponPower(job,slot){const w=jobs[job][slot];return w.power*(slot==='near'?.8+.2*w.t/.6:1)}
 function summonCount(lv){return Math.min(ALLY_CAP,1+Math.floor(Math.max(1,lv)/100))}
 function technique(job,lv){
   // Legacy reach/interval fields remain for dormant visual helpers.
   return {name:jobs[job].summon,unit:'体',count:summonCount(lv),reach:jobs[job].near.range,interval:jobs[job].near.t,hit:weaponPower(job,'near')*lv};
 }
 function road(chapter){return [0,1,2,3,4,1,3,4,2,5][chapter]}
 function predict(x,z,vx,vz,time){
   return {x:x+vx*time,z:z+vz*time}
 }
 function damage(raw,chain,ferocity){return Math.min(Number.MAX_VALUE,raw*1.03**ferocity*(1+.035*Math.min(6,Math.max(0,chain-1))))}
 function duel(g,player,ghosts){
   const close=e=>(e.x-player.x)**2+(e.z-player.z)**2<=100;
   return close(g)&&!ghosts.some(e=>e!==g&&!e.dead&&close(e));
 }
 return {jobs,allyStats,samuraiArmy,support,weaponPower,summonCount,duel,arenaMax,awardXp,xpCost,trainingProfile,cycleRank,profileForFamily,technique,arenaFactor,levelCost,xpWeight,enemies,speedScale,castChance,arenaLevel,road,enemyLevel,yieldXp,stats,predict,levelAt,damage,GOD_SCALE,ALLY_CAP}
})();
if(typeof module!=='undefined')module.exports=HuntRules;

