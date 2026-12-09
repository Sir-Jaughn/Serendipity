import assert from 'node:assert/strict';
import {writeFile} from 'node:fs/promises';
import {performance} from 'node:perf_hooks';
import {createBattle,stepBattle} from '../dist/engine.mjs';
import {strength} from '../dist/data.mjs';
import {roster} from '../dist/infantry.mjs';

const results=[];
for(const pace of ['fast','standard','historical','grand']){
 const b=createBattle(['line'],['line'],12345);b.pace=pace;b.phase='battle';b.commanders=[];
 for(const u of b.units)Object.assign(u,{x:u.team?50:30,y:140,ai:false,reload:0});
 const start=performance.now();let afterFiveMinutes;
 while(!b.result&&b.time<10000){
  stepBattle(b,.1);
  if(!afterFiveMinutes&&b.time>=300)afterFiveMinutes=b.units.map(u=>({survivors:strength(u),morale:u.morale,spent:u.spent}));
 }
 assert.ok(b.result,pace+' engagement failed to resolve');
 for(const u of b.units){
  const r=roster(u);assert.equal(r.ids.length,strength(u));
  assert.equal(u.rounds,r.ids.reduce((n,id)=>n+r.ammo[id],0));
  assert.equal(new Set(r.ids).size,r.ids.length);
 }
 results.push({pace,simulatedSeconds:b.time,result:b.result,volleys:b.shots/3,afterFiveMinutes,
  final:b.units.map(u=>({survivors:strength(u),hp:u.hp,morale:u.morale,spent:u.spent,routed:u.routed})),
  runtimeMs:performance.now()-start});
}
assert.ok(results[2].simulatedSeconds>results[0].simulatedSeconds*3);
const report={seed:12345,regiments:2,initialSoldiersPerRegiment:240,range:20,commanders:false,results};
await writeFile(process.argv[2]??'docs/verification/infantry/pacing.json',JSON.stringify(report,null,2));console.log(JSON.stringify(results));
