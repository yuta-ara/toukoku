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
 // Fixed population, not just the monsters currently unlocked or alive.
 const weights={hp:.4,atk:.4,speed:.2};
 for(const e of enemies)e.deviation={};
 for(const field of Object.keys(weights)){
   const mean=enemies.reduce((sum,e)=>sum+e[field],0)/enemies.length;
   const sigma=Math.sqrt(enemies.reduce((sum,e)=>sum+(e[field]-mean)**2,0)/enemies.length);
   for(const e of enemies)e.deviation[field]=50+(sigma?10*(e[field]-mean)/sigma:0);
 }
 const score=e=>Object.keys(weights).reduce((s,k)=>s+weights[k]*e.deviation[k],0);
 const baseline=score(enemies.find(e=>e.name==='白装束'));
 for(const e of enemies)e.xp=2**((score(e)-baseline)/10);
 function xpWeight(profile,stage,arena=false,reinforcement=false){
   const enabled=profile.skill&&(arena||profile.unlock<=stage)&&!reinforcement&&!(arena&&profile.art==='call');
   return profile.xp*(enabled?1.25:1);
 }
 function speedScale(level){return 1+.22*(1-1/Math.sqrt(Math.max(1,level)))}
 function castChance(n,boss){return boss?Math.min(.74,.52+n*.022):Math.min(.44,.2+n*.024)}
 const arenaMax=999;
 // Exact, rounded per-level prices for ordinary levels. For huge awards use
 // one integral cumulative threshold per level, independent of payout order.
 const prefix=[0n,0n],cut=10000n;
 for(let i=1;i<Number(cut);i++)
   prefix.push(prefix[i]+BigInt(Math.round(20*i**1.2)));
 function integerRoot(value,k){
   if(value<2n)return value;
   // Start Newton above the root using the leading digits, even beyond 1e308.
   const s=value.toString(),lead=s.slice(0,15),digits=s.length-lead.length;
   const exp=Math.floor(digits/k),scale=10n**BigInt(exp);
   let x=BigInt(Math.ceil(((Number(lead)+1)*10**(digits%k))**(1/k)*(1e12+2))+2)*scale;
   x=(x+999999999999n)/1000000000000n;
   const degree=BigInt(k);
   if(x**degree<value)x*=2n;
   for(;;){
     const next=((degree-1n)*x+value/x**(degree-1n))/degree;
     if(next>=x)return x;
     x=next;
   }
 }
 // Euler–Maclaurin for sum(20*i^(6/5), i<L), omitting the constant.
 // Round cumulative totals so individual costs differ by less than 1 XP.
 function tail(L){
   const poly=100n*L*L-110n*L+22n;
   return (integerRoot(L*poly**5n,5)+5n)/11n;
 }
 const offset=prefix[Number(cut)]-tail(cut);
 const thresholds=new Map();
 function threshold(L){
   if(L<=cut)return prefix[Number(L)];
   if(thresholds.has(L))return thresholds.get(L);
   if(thresholds.size>=256)thresholds.clear();
   const cost=tail(L)+offset;
   thresholds.set(L,cost);
   return cost;
 }
 function levelCost(L,n){
   const level=BigInt(L);
   return Number(threshold(level+BigInt(n))-threshold(level));
 }
 function awardXp(L,amount){
   const start=BigInt(L),total=threshold(start)+BigInt(amount);
   let level=start;
   if(total>=threshold(start+1n)){
     if(total<prefix[Number(cut)]){
       let lo=Number(start),hi=Number(cut);
       while(hi-lo>1){
         const mid=(lo+hi)>>1;
         if(prefix[mid]<=total)lo=mid;else hi=mid;
       }
       level=BigInt(lo);
     }else{
       // Invert the leading term, then settle against the actual thresholds.
       level=integerRoot(((total-offset)*11n/100n)**5n,11);
       while(level>start&&threshold(level)>total)level--;
       while(threshold(level+1n)<=total)level++;
     }
   }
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
   const pool=enemies.filter(e=>e.stage<=1+rank);
   return pool[(index||0)%pool.length];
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
   const power=L=>L*(1+L/100);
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
 // Learn the technique at level one. After 50k each doubling adds a cohort.
 function technique(job,lv){
   const x=Math.max(0,lv-1)/49999;
   const growth=x<=1?x**.65:1+Math.log2(x)*.26;
   const power=lv*(1+lv/100),ramp=Math.min(1,Math.sqrt(x));
   if(job==='samurai')return {name:'次元斬',unit:'段',count:2+Math.floor(48*growth),
     reach:Math.min(200,6+.48*(lv-1)),interval:Math.max(.10,.34-(lv-1)*.00185)};
   if(job==='ninja')return {name:'影分身',unit:'体',count:1+Math.floor(49*growth),
     reach:Math.min(84,13+.11*(lv-1)),interval:.34-.16*ramp,hit:Math.round(power*(9+57*ramp))};
   if(job==='gun')return {name:'浮遊砲台',unit:'基',count:1+Math.floor(99*growth),
     reach:Math.min(145,20+.14*(lv-1)),interval:.32-.16*ramp,hit:Math.round(power*(8+32*ramp))};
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
 return {duel,arenaMax,awardXp,trainingProfile,technique,arenaFactor,levelCost,xpWeight,enemies,speedScale,castChance,arenaLevel,resolve,road,pressure,enemyLevel,yieldXp,target,bossFactor,predict,reward,curve,levelAt,damage}
})();
if(typeof module!=='undefined')module.exports=HuntRules;
