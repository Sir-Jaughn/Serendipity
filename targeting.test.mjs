import test from 'node:test';
import assert from 'node:assert/strict';
import {createBattle,stepBattle,canShoot} from './dist/engine.mjs';
import {CLASSES} from './dist/data.mjs';
function setup(army,enemies){
 const b=createBattle(army,enemies,12345);b.phase='battle';b.commanders=[];
 for(const u of b.units)Object.assign(u,{x:u.team?120:100,y:100,ai:false,fireAtWill:false,reload:0,meleeTimer:100,deploy:99});
 return b;
}
test('automatic aim rejects closer enemies outside the arc and preserves roster order on ties',()=>{
 const b=setup(['line'],['line','line','line']),[u,behind,first,second]=b.units;
 behind.x=98;first.x=second.x=110;
 stepBattle(b,.05);assert.equal(u.aimTarget,first.id);
});
test('automatic aim includes the exact maximum range and excludes units beyond it',()=>{
 const b=setup(['line'],['line']),[u,v]=b.units;
 v.x=u.x+CLASSES.line.range;stepBattle(b,.05);assert.equal(u.aimTarget,v.id);
 v.x+=.0001;stepBattle(b,.05);assert.equal(u.aimTarget,null);
});
test('cavalry prefer a gun strictly inside 18 units while retaining the closer ordinary target otherwise',()=>{
 for(const range of [17.999,18,18.001]){
  const b=setup(['hussar'],['line','field']),[u,line,gun]=b.units;
  u.ai=true;line.x=105;gun.x=100+range;
  stepBattle(b,.05);assert.equal(u.target,range<18?gun.id:line.id);
 }
});
test('automatic fire skips a blocked nearer target and cannot discharge during reload',()=>{
 const b=setup(['line','line'],['line','line']),[u,friend,blocked,clear]=b.units;
 Object.assign(friend,{x:106,columns:3});blocked.x=112;Object.assign(clear,{x:115,y:110});
 u.fireAtWill=true;assert.equal(canShoot(b,u,blocked),false);assert.equal(canShoot(b,u,clear),true);
 stepBattle(b,.05);assert.equal(b.projectiles.find(p=>p.source===u.id)?.target,clear.id);
 const spent=u.spent;u.reload=10;stepBattle(b,.05);assert.equal(u.spent,spent);
});
