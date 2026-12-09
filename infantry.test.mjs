import test from 'node:test';
import assert from 'node:assert/strict';
import {createBattle,stepBattle,damage,ability,issue} from './dist/engine.mjs';
import {roster,discharge,location,injure,matchOpponents,members,treat,trackFormation,moraleStage,validPace,soldierPose} from './dist/infantry.mjs';

const duel=()=>{const b=createBattle(['line'],['line'],12345);b.phase='battle';for(const u of b.units)Object.assign(u,{x:u.team?50:30,y:140,ai:false,reload:0});return b;};
test('240 stable serials, 180 eligible muskets, individual cartridges and reloads',()=>{
 const [a,v]=duel().units, fired=[];
 for(const t of [1,1.1,1.2]){const e=discharge(a,v,t,28);assert.deepEqual(members(e.bits),e.ids);fired.push(...e.ids);}
 assert.equal(new Set(fired).size,180);assert.equal(fired.length,180);assert.equal(a.spent,180);
 assert.equal(a.rounds,240*250-180);assert.equal(roster(a).ammo[179],249);assert.equal(roster(a).ammo[180],250);
 assert.equal(discharge(a,v,2,28),null);
});
test('frontline casualties leave actual positions and are filled by walking survivors',()=>{
 const [a,v]=duel().units,old=roster(a),before=location(old,60,2);
 const dead=injure(a,[[0,2],[0,2],[239,2],[12,1]],2);
 assert.equal(dead.length,2);assert.equal(a.manpower,238);assert.equal(roster(a).slot[0],-1);assert.equal(roster(a).slot[60],0);
 assert.ok(Math.abs(location(roster(a),60,2).x-before.x)<.001);const halfway=location(roster(a),60,2.15);
 assert.ok(halfway.x>before.x && halfway.x<roster(a).goals[0].x);assert.notEqual(a.bearer,239);
 assert.equal(treat(a,30),.25);assert.equal(a.manpower,238);
 for(const t of [2,2.1,2.2]){const e=discharge(a,v,t,28);assert.ok(!e?.ids.includes(0));}
 const restored=JSON.parse(JSON.stringify(a));assert.deepEqual(roster(restored).ids,roster(a).ids);
 assert.deepEqual(roster(restored).ready,roster(a).ready);
});
test('rank drill and independent fire split eligible men across different discharges',()=>{
 for(const mode of ['rank','section','independent']){
  const [a,v]=duel().units;a.fireMode=mode;const participants=new Set();let t=1;
  const n=mode==='rank'?3:mode==='section'?2:12;
  for(let i=0;i<n;i++){const e=discharge(a,v,t,24);assert.equal(e.ids.length,180/n);for(const id of e.ids)participants.add(id);t+=a.reload;}
  assert.equal(participants.size,180);
 }
});
test('melee pairs require actual contact, unique nearby living opponents',()=>{
 const [a,v]=duel().units;assert.deepEqual(matchOpponents(a,v,0),[]);v.x=a.x+1.8;
 const pairs=matchOpponents(a,v,0);assert.ok(pairs.length>=100);
 assert.equal(new Set(pairs.filter((_,i)=>i%2)).size,pairs.length/2);
 injure(v,[[pairs[1],2]],0);assert.ok(!matchOpponents(a,v,0).filter((_,i)=>i%2).includes(pairs[1]));
});
