import test from 'node:test';
import assert from 'node:assert/strict';
import {createBattle,stepBattle,damage,issue} from './dist/engine.mjs';
import {strength} from './dist/data.mjs';
import {roster,injure,discharge,trackFormation,location,validPace} from './dist/infantry.mjs';
import {RoomManager} from './rooms.mjs';
import {roomDelta,applyRoomDelta} from './dist/wire.mjs';

function field(army=['line'],enemy=['line']){
 const b=createBattle(army,enemy,154);
 b.phase='battle';for(const u of b.units)Object.assign(u,{x:u.team?50:30,y:140,ai:false,reload:0,fireAtWill:false});
 return b;
}
test('all infantry classes fire three ranks with conserved rounds and persistent serials',()=>{
 for(const kind of ['line','light','guard','grenadier']){
  const b=field([kind]),[u,v]=b.units;
  for(const t of [1,1.1,1.2])discharge(u,v,t,28);
  const before=u.rounds;injure(u,[[0,2],[12,1],[62,2]],2);
  assert.equal(u.rounds,before-498);assert.equal(strength(u),238);
  assert.equal(roster(u).ids.length,238);
  const restored=JSON.parse(JSON.stringify(u));
  assert.equal(discharge(restored,v,3,28),null);
  assert.deepEqual(roster(restored).ammo,roster(u).ammo);
 }
});
test('formation changes preserve identity and interpolate through old slots',()=>{
 const [u]=field().units;trackFormation(u,0);const before=location(roster(u),140,0);
 u.columns=30;trackFormation(u,1);const r=roster(u),start=location(r,140,1),end=location(r,140,100);
 assert.ok(Math.abs(before.x-start.x)<.001&&Math.abs(before.z-start.z)<.001);
 assert.notEqual(start.z,end.z);assert.equal(new Set(r.ids).size,240);
 const mid=location(r,140,1.1);assert.ok(Math.hypot(mid.x-start.x,mid.z-start.z)>0);
 assert.ok(Math.hypot(mid.x-end.x,mid.z-end.z)<Math.hypot(start.x-end.x,start.z-end.z));
});
test('bayonet attack order closes into individual reach and resolves delayed impacts',()=>{
 const b=field(),[a,v]=b.units;v.x=34;v.combatMode=a.combatMode='melee';
 issue(b,[a.id],'attack',null,v.id);
 for(let i=0;i<100;i++)stepBattle(b,.1);
 assert.ok(a.bout?.pairs.length>0);assert.equal(a.bout.resolved,true);
 assert.ok(a.x< v.x);assert.ok(a.spent===undefined);
});
test('bombardment and cavalry attacks name actual bounded infantry casualties',()=>{
 for(const source of ['heavy','hussar']){
  const b=field([source]),[a,v]=b.units;damage(b,a,v,8,3,source==='heavy'?'shot':'charge');
  const r=roster(v),dead=b.corpses;
  assert.equal(240-strength(v),dead.length);assert.ok(dead.length>0);
  assert.equal(new Set(dead.map(c=>c.soldier)).size,dead.length);
  assert.ok(dead.every(c=>r.slot[c.soldier]<0&&Number.isFinite(c.x)));
 }
});
test('withdrawn routed infantry recovers under a living commander with another fighting regiment',()=>{
 const b=field(['line','line']),[u,ally,v]=b.units;
 Object.assign(u,{x:30,y:40,routed:true,routTime:-12,morale:34,order:'hold'});
 Object.assign(ally,{x:30,y:130});Object.assign(v,{x:400,y:140});
 Object.assign(b.commanders[0],{x:30,y:40});
 for(let i=0;i<3;i++)stepBattle(b,.1);assert.equal(u.routed,false);assert.equal(u.order,'hold');assert.ok(u.morale>=35);
});
test('host pacing and compact soldier records survive snapshots and ownership validation',()=>{
 const m=new RoomManager(),{room:r,player:h}=m.create('Host'),guest=m.join(r.code,'Guest');
 assert.throws(()=>m.handle(r,guest,{type:'scenario',mapId:'hills',pace:'fast'}),/host/);
 m.handle(r,h,{type:'scenario',mapId:'hills',pace:'custom',customPace:{reload:30,attrition:.02}});
 for(const p of r.players)m.handle(r,p,{type:'ready',ready:true});m.handle(r,h,{type:'start'});
 assert.equal(r.battle.pace,'custom');assert.equal(r.battle.customPace.reload,30);
 const u=r.battle.units[0],v=r.battle.units.find(n=>n.team!==u.team);
 const before=structuredClone(m.snapshot(r,h));
 discharge(u,v,1,30);injure(u,[[2,2]],2);
 const after=structuredClone(m.snapshot(r,h)),patch=roomDelta(before,after);
 assert.deepEqual(applyRoomDelta(before,patch),after);
 assert.equal(typeof u.files,'string');assert.equal(typeof u.pouches,'string');
 assert.equal(u.soldiers,undefined);
 assert.throws(()=>m.handle(r,guest,{type:'command',ids:[u.id],action:'firemode',mode:'rank'}));
 assert.ok(validPace('historical'));assert.equal(validPace('custom',{reload:0,attrition:1}),false);
});
