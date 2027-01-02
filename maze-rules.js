(function(root){
'use strict';
const SIZE=32, STRIDE=.8, LEVEL=99999, MAX_ACTIVE=24;
const key=(i,j)=>i+','+j;
const stepsFor=m=>Math.max(0,Math.floor((m+1e-9)/STRIDE));
function level(log){return {value:log<240?Math.round(10**log):10**(200+log%1),log,shift:log<240?0:Math.floor(log)-200}}
const levelFor=s=>level(Math.log10(LEVEL)+s*Math.log10(1.01));
const heroLevel=xp=>level(Math.log10(LEVEL)+Math.floor(xp/10)*Math.log10(1.1));
const xpFor=(boss,god)=>boss?50:god?30:10;
const blessingChance=(drop,p)=>Math.min(1,Math.max(0,drop*p*10));
function draw(seed,label){let h=(2166136261^seed)>>>0;for(const c of String(label))h=Math.imul(h^c.charCodeAt(0),16777619);h=Math.imul(h^(h>>>16),0x85ebca6b);h=Math.imul(h^(h>>>13),0xc2b2ae35);return ((h^(h>>>16))>>>0)/4294967296}
function enemy(seed,n){const block=Math.floor(n/100),boss=n%100===Math.floor(draw(seed,'boss/'+block)*100),god=!boss&&draw(seed,'god/'+n)<.05;return {boss,god,profile:(god?30:0)+Math.floor(draw(seed,'species/'+n)*(god?5:30))}}
const api={SIZE,LEVEL,MAX_ACTIVE,key,stepsFor,levelFor,heroLevel,xpFor,blessingChance,draw,enemy};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.MazeRules=api;
})(globalThis);
