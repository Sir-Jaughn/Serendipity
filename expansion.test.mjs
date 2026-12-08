import test from 'node:test';
import assert from 'node:assert/strict';
import {RoomManager} from './rooms.mjs';
import {createBattle,stepBattle,reinforce,shotAccuracy} from './dist/engine.mjs';
import {FIELD,MAPS,CLASSES,buildingsFor,establishment,heightOnMap} from './dist/data.mjs';
import {formationLayout,displayCount} from './dist/fieldmath.mjs';

function room(gm=true,mapId='capital'){
 const m=new RoomManager(),{room:r,player:h}=m.create('Host'),p=m.join(r.code,'Guest');
 m.handle(r,h,{type:'scenario',mapId,gmEnabled:gm});if(gm)m.join(r.code,'Blue commander');for(const v of r.players)m.handle(r,v,{type:'ready',ready:true});m.handle(r,h,{type:'start'});return {m,r,h,p};
}
test('Three distinct large scenarios have hills or the requested town layouts',()=>{
 assert.equal(FIELD.width*FIELD.height,153600);assert.equal(Object.keys(MAPS).length,3);
 assert.equal(MAPS.hills.towns.length,0);assert.ok(heightOnMap(280,190,'hills')>8);
 assert.equal(MAPS.twins.towns.length,2);assert.equal(MAPS.capital.towns.length,3);
 assert.ok(buildingsFor('capital').length>buildingsFor('twins').length);
 for(const id of Object.keys(MAPS))for(const h of buildingsFor(id))assert.ok(h.x>0&&h.x<FIELD.width&&h.y>0&&h.y<FIELD.height);
});
test('Regiments have 240 infantry, 100 horsemen and six guns, with scalable frontage',()=>{
 assert.equal(establishment('line'),240);assert.equal(establishment('light'),240);assert.equal(establishment('hussar'),100);assert.equal(establishment('heavy'),6);
 const u=createBattle(['line'],[]).units[0],span=w=>{const a=formationLayout({...u,width:w});return Math.max(...a.map(p=>p.z))-Math.min(...a.map(p=>p.z));};
 assert.ok(span(1.5)>span(.5)*2);u.hp=60;assert.equal(displayCount(u),120);
});
test('Host scenario choice replicates and clears every ready flag; guests cannot change it',()=>{
 const m=new RoomManager(),{room:r,player:h}=m.create('Host'),p=m.join(r.code,'Guest');m.handle(r,p,{type:'ready',ready:true});
 assert.throws(()=>m.handle(r,p,{type:'scenario',mapId:'twins',gmEnabled:true}));m.handle(r,h,{type:'scenario',mapId:'twins',gmEnabled:true});assert.equal(p.ready,false);assert.equal(m.snapshot(r).mapId,'twins');
});
test('Only enabled Game Master can spawn, choose side, assign AI and transfer to same-side players',()=>{
 const {m,r,h,p}=room();assert.equal(r.battle.mapId,'capital');
 const spawn={type:'gm',action:'spawn',kind:'light',team:1,point:{x:180,y:120},owner:p.id,ai:false};
 assert.throws(()=>m.handle(r,p,spawn));m.handle(r,h,spawn);const u=r.battle.units.at(-1);assert.equal(u.owner,p.id);assert.equal(u.team,1);assert.equal(u.ai,false);
 m.handle(r,h,{type:'gm',action:'assign',ids:[u.id],owner:null,ai:true});assert.equal(u.ai,true);assert.equal(u.owner,h.id);
 assert.throws(()=>m.handle(r,h,{...spawn,owner:h.id}));assert.throws(()=>m.handle(r,h,{...spawn,point:{x:-1,y:20}}));
 const disabled=room(false);assert.throws(()=>disabled.m.handle(disabled.r,disabled.h,{...spawn,owner:null}));
});
test('Game Master can command either side; guests cannot forge orders, widths, or ownership',()=>{
 const {m,r,h,p}=room(),red=r.battle.units.find(u=>u.team===1);m.handle(r,h,{type:'command',ids:[red.id],action:'move',point:{x:FIELD.width-60,y:30}});assert.equal(red.x,FIELD.width-60);
 assert.throws(()=>m.handle(r,p,{type:'command',ids:[r.battle.units[0].id],action:'hold'}));
 assert.throws(()=>m.handle(r,p,{type:'command',ids:[red.id],action:'width',width:NaN}));
 m.handle(r,p,{type:'command',ids:[red.id],action:'width',width:1.4});assert.equal(red.width,1.4);
 for(const v of r.players)m.handle(r,v,{type:'deployed',ready:true});m.handle(r,h,{type:'command',ids:[red.id],action:'move',point:{x:100,y:60}});assert.equal(red.destination.x,100);assert.equal(red.ai,false);
});
test('Reinforcement limits bound simulation load and all new IDs are unique',()=>{
 const b=createBattle(['line'],['line']);while(b.units.length<120)reinforce(b,{kind:'field',team:0,point:{x:20,y:20},ai:true});assert.equal(new Set(b.units.map(u=>u.id)).size,120);assert.throws(()=>reinforce(b,{kind:'field',team:0,point:{x:20,y:20}}));
});
test('Accuracy favors light infantry, close range and stationary targets',()=>{
 const b=createBattle(['line','light'],['line']),[a,l,t]=b.units;a.x=l.x=30;a.y=l.y=t.y=130;t.x=40;
 assert.ok(shotAccuracy(l,t)>shotAccuracy(a,t));const close=shotAccuracy(a,t);t.x=44;assert.ok(shotAccuracy(a,t)<close);const still=shotAccuracy(a,t);t.moving=true;t.formation='open';assert.ok(shotAccuracy(a,t)<still);
});
test('Projectiles consume ammunition immediately, arrive later, and include deterministic misses',()=>{
 let hits=0,misses=0;for(let seed=1;seed<=60;seed++){
  const b=createBattle(['line'],['line'],seed*1234567),[a,t]=b.units;b.phase='battle';a.x=30;a.y=140;t.x=42;t.y=140;t.ai=false;t.fireAtWill=false;a.reload=0;
  stepBattle(b,.1);assert.equal(a.ammo,11);assert.equal(t.hp,120);assert.equal(b.projectiles.length,1);const hit=b.projectiles[0].hit;
  for(let i=0;i<6;i++)stepBattle(b,.1);if(hit){hits++;assert.ok(t.hp<120);}else{misses++;assert.equal(t.hp,120);}
 }assert.ok(hits>0&&misses>0);
});
test('AI reinforcements pursue enemies; human-owned opponents keep issued orders online',()=>{
 const {r}=room();r.battle.phase='battle';for(const u of r.battle.units){u.ai=false;u.order='hold';}const human=r.battle.units.find(u=>u.team===1),x=human.x;
 const ai=reinforce(r.battle,{kind:'hussar',team:0,point:{x:90,y:140},ai:true});stepBattle(r.battle,.1);assert.equal(human.x,x);assert.ok(['attack','charge'].includes(ai.order));
});
