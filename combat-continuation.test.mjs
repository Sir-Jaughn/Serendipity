import test from 'node:test';
import assert from 'node:assert/strict';
import {createBattle,stepBattle,damage} from './dist/engine.mjs';
import {roster,injure,discharge,treat,vitality,soldierPose,matchOpponents,pack,passAmmunition} from './dist/infantry.mjs';
import {engaged,moralePressure,separateFronts} from './dist/cohesion.mjs';
import {contactDistance} from './dist/tactics.mjs';

test('mounted wounds and deaths preserve rider identity and class health',()=>{
 for(const kind of ['hussar','cuirassier','lancer','carabiner','commander']){
  const u=createBattle([kind],[]).units[0],r=roster(u),id=r.ids[0];
  const maximum=vitality(u),before=u.hp;
  injure(u,[[id,1]],0);assert.equal(u.hp,before-.25);
  assert.equal(roster(u).ids.length,r.ids.length);assert.equal(treat(u,1),.25);
  const dead=injure(u,[[id,maximum]],1);assert.equal(dead.length,1);assert.equal(roster(u).slot[id],-1);
  assert.equal(u.hp,before-maximum/4);assert.equal(treat(u,100),0);
 }
});
test('individual musket impacts respect cavalry armour',()=>{
 const b=createBattle(['line'],['cuirassier']),[a,v]=b.units;
 damage(b,a,v,0,0,'shot',Array.from({length:100},(_,id)=>[id,2]));
 assert.ok(v.hp>50&&v.hp<100);assert.equal(v.manpower,100);
});
test('mounted discharges consume actual rider cartridges and use firearm poses',()=>{
 const [u,v]=createBattle(['carabiner'],['line']).units;
 const fired=[];for(const time of [1,1.1,1.2]){const e=discharge(u,v,time,8);fired.push(...e.ids);}
 assert.equal(fired.length,75);assert.equal(u.rounds,100*200-75);
 const pose=soldierPose(u,roster(u),fired[0],1.25,0,'idle');
 assert.equal(pose[0],'mounted_fire');
});
test('close formation hulls separate and sustained combat drains stamina',()=>{
 const b=createBattle(['line'],['line']),[a,v]=b.units;b.phase='battle';b.commanders=[];
 for(const u of b.units)Object.assign(u,{ai:false,fireAtWill:false,x:30+u.team*.4,y:140,stamina:100,underFireUntil:100});
 for(let i=0;i<30;i++)stepBattle(b,.1);
 assert.ok(Math.hypot(a.x-v.x,a.y-v.y)>=contactDistance(a,v));
 assert.ok(a.stamina<100);assert.ok(a.morale<100);
 a.underFireUntil=0;const before=a.stamina;v.x=400;
 for(let i=0;i<80;i++)stepBattle(b,.1);
 assert.ok(a.stamina>before);
});
test('rear cartridges reach empty firing ranks without creating ammunition',()=>{
 const [u,v]=createBattle(['carabiner'],['line']).units;
 const ammo=roster(u).ammo.slice();for(let i=0;i<75;i++)ammo[i]=0;
 u.pouches=pack(ammo);u.rounds=25*200;u.ammo=50;
 assert.equal(passAmmunition(u,v,1),75);assert.equal(u.rounds,5000);
 assert.equal(discharge(u,v,1.1,8),null);
 const e=discharge(u,v,2,8);assert.ok(e.ids.length>0);assert.equal(u.rounds,5000-e.ids.length);
});
test('depleted cavalry can reach melee across their contracted collision bounds',()=>{
 const b=createBattle(['hussar'],['hussar']),[a,v]=b.units;
 Object.assign(a,{hp:50,x:30,y:140,angle:0});Object.assign(v,{hp:50,x:30.5,y:140,angle:Math.PI});
 for(let i=0;i<20;i++)separateFronts(b.units,.1);
 assert.ok(matchOpponents(a,v,0).length>0,'collision bounds must permit surviving riders to reach one another');
});
test('flanking and exhaustion increase pressure while friendly support reduces it',()=>{
 const [a,v]=createBattle(['line'],['line']).units;
 Object.assign(a,{x:30,y:140,underFireUntil:50,stamina:10});
 Object.assign(v,{x:20,y:140});const b={time:10};
 const sample=units=>{a.morale=100;moralePressure(b,a,10,units);return a.morale;};
 const alone=sample([a,v]);const supporter={...a,id:8,x:31,stamina:100};
 assert.ok(sample([a,v,supporter])>alone);
 v.x=40;assert.ok(sample([a,v])>alone);
});
