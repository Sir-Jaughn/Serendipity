import test from 'node:test';
import assert from 'node:assert/strict';
import {createBattle,damage,canShoot,stepBattle,ability,abilityStatus,active} from './dist/engine.mjs';
import {crewState,staffedGuns,readyGuns} from './dist/artillery.mjs';
import {roster,location} from './dist/infantry.mjs';

test('battery crew losses leave named bodies at gun positions and reduce operational guns',()=>{
 const b=createBattle(['line'],['field']),[a,v]=b.units;const before=crewState(v),r=roster(before);
 const expected=new Map(r.ids.map(id=>[id,location(r,id,0)]));
 damage(b,a,v,5,1,'melee');assert.equal(v.crew.manpower,15);
 assert.equal(staffedGuns(v),5);assert.equal(b.corpses.length,3);
 assert.equal(new Set(b.corpses.map(c=>c.soldier)).size,3);
 for(const c of b.corpses){
  const p=expected.get(c.soldier),x=v.x+Math.cos(v.angle)*p.x-Math.sin(v.angle)*p.z;
  assert.ok(Math.abs(c.x-x)<.001);assert.equal(c.role,'crew');
 }
 const restored=JSON.parse(JSON.stringify(v));assert.deepEqual(roster(crewState(restored)).ids,roster(crewState(v)).ids);
});
test('gun readiness requires two crew who have physically reached each station',()=>{
 const u=createBattle(['field'],[]).units[0];
 assert.equal(readyGuns(u,0),6);
 u.crew={...crewState(u),reforms:[]};delete u.crew.records;
 // Hold the two forward roles at gun zero and every crew member at gun one.
 const ids=[0,6,1,7,13];u.crew.reforms=ids.map(id=>[id,-3,0,0,3]);
 assert.equal(staffedGuns(u),6);assert.equal(readyGuns(u,1),4);
 assert.equal(readyGuns(u,3),6);
 const restored=JSON.parse(JSON.stringify(u));assert.equal(readyGuns(restored,1),4);
 u.moving=true;assert.equal(readyGuns(u,4),0);u.moving=false;u.routed=true;assert.equal(readyGuns(u,4),0);
});
test('uncrewed equipment cannot fire or move and dead crew stay outside the roster',()=>{
 const b=createBattle(['line'],['field']),[a,v]=b.units;b.phase='battle';b.commanders=[];
 Object.assign(a,{x:30,y:140,fireAtWill:false,ai:false});Object.assign(v,{x:42,y:140,ai:false,angle:Math.PI,reload:0,deploy:99});
 for(let i=0;i<18;i++)damage(b,a,v,1,0,'melee');
 assert.equal(v.crew.manpower,0);assert.ok(v.hp>0);assert.equal(canShoot(b,v,a),false);
 const x=v.x;v.order='move';v.destination={x:60,y:140};stepBattle(b,.1);assert.equal(v.x,x);
 assert.equal(roster(crewState(v)).ids.length,0);
});
function crewBattle(waiting){
 const b=createBattle(['field'],['line'],12345);b.phase='battle';b.commanders=[];
 const [gun,enemy]=b.units;
 Object.assign(gun,{x:30,y:140,ai:false,reload:0,deploy:99});Object.assign(enemy,{x:42,y:140,ai:false,fireAtWill:false});
 gun.crew={manpower:18,hp:9,crewAssignment:6,reforms:waiting.map(id=>[id,-3,0,0,3])};
 return b;
}
test('walking replacement crews block normal fire and canister without prematurely ending the battle',()=>{
 const b=crewBattle(Array.from({length:18},(_,i)=>i)),[gun,enemy]=b.units,ammo=gun.ammo;
 assert.equal(active(gun),true);assert.equal(canShoot(b,gun,enemy),false);
 assert.match(abilityStatus(b,gun).reason,/crews/);assert.equal(ability(b,gun),false);
 stepBattle(b,.05);assert.equal(gun.ammo,ammo);assert.equal(b.projectiles.length,0);assert.equal(b.phase,'battle');
 b.time=3;stepBattle(b,.05);assert.equal(gun.ammo,ammo-1);assert.equal(b.effects.find(e=>e.type==='cannon').count,6);
});
test('partial readiness scales actual projectile power, morale pressure and audible discharge count',()=>{
 const full=crewBattle([]),partial=crewBattle([0,6,1,7,13]);stepBattle(full,.05);stepBattle(partial,.05);
 assert.equal(readyGuns(partial.units[0],partial.time),4);
 assert.ok(Math.abs(partial.projectiles[0].power-full.projectiles[0].power*4/6)<1e-9);
 assert.ok(Math.abs(partial.projectiles[0].morale-full.projectiles[0].morale*4/6)<1e-9);
 assert.equal(partial.effects.find(e=>e.type==='cannon').count,4);
});
