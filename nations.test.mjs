import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {parseHTML} from 'linkedom';
import {NATIONS,uniform,PORTRAIT_KINDS} from './dist/nations.mjs';
import {CLASSES,portraitPath} from './dist/data.mjs';
import {buildUnitGeometry} from './dist/battlefield.mjs';
import {RoomManager} from './rooms.mjs';
import {createBattle,damage} from './dist/engine.mjs';
import {UnitPanel} from './dist/hud.mjs';

test('Five national identities have distinct models, finite geometry and complete generated portraits',async()=>{
 assert.equal(Object.keys(NATIONS).length,5);const colors=new Set();
 for(const n of Object.keys(NATIONS)){
  colors.add(uniform(n).coat);
  for(const kind of Object.keys(CLASSES)){const g=buildUnitGeometry(kind,0,n);assert.ok([...g.attributes.position.array].every(Number.isFinite));assert.ok(g.attributes.color.count>0);const file=await readFile(new URL('./dist/'+portraitPath(kind,n),import.meta.url));assert.equal(file.toString('ascii',0,4),'RIFF');assert.equal(file.toString('ascii',8,12),'WEBP');}
 }
 assert.equal(colors.size,5);assert.equal(PORTRAIT_KINDS.length,12);
});
test('Nation choice survives mixed allied corps, commanders and reconnect; readiness locks changes',()=>{
 const m=new RoomManager(),{room:r,player:a}=m.create('French'),b=m.join(r.code,'British'),c=m.join(r.code,'Russian');
 const config=(p,nation)=>m.handle(r,p,{type:'configure',team:p.team,blocks:p.blocks,army:p.army,nation});
 config(a,'france');config(b,'britain');config(c,'russia');assert.throws(()=>config(a,'unknown'));assert.equal(a.nation,'france');
 for(const p of [a,b,c])m.handle(r,p,{type:'ready',ready:true});assert.throws(()=>config(a,'austria'));
 m.handle(r,a,{type:'start'});for(const p of [a,b,c]){assert.ok(r.battle.units.filter(u=>u.owner===p.id).every(u=>u.nation===p.nation));assert.equal(r.battle.playerCommanders.find(u=>u.owner===p.id).nation,p.nation);}
 m.disconnect(r,c);assert.equal(m.resume(r.code,c.token).player.nation,'russia');
});
test('GM reinforcements carry selected nation and invalid identities are rejected',()=>{
 const m=new RoomManager(),{room:r,player:g}=m.create('GM');m.handle(r,g,{type:'scenario',mapId:'hills',gmEnabled:true});for(let i=0;i<2;i++){const p=m.join(r.code,'Fighter');m.handle(r,p,{type:'ready',ready:true});}m.handle(r,g,{type:'start'});
 const spawn=nation=>m.handle(r,g,{type:'gm',action:'spawn',kind:'line',team:0,point:{x:30,y:30},nation});spawn('austria');assert.equal(r.battle.units.at(-1).nation,'austria');assert.throws(()=>spawn('invalid'));
});
test('Solo national armies, casualties and inspector portraits keep their identity',()=>{
 const b=createBattle(['line'],['line'],42,'hills',['prussia','austria']);assert.equal(b.commanders[0].nation,'prussia');damage(b,b.units[1],b.units[0],20,4,'shot');assert.equal(b.corpses[0].nation,'prussia');
 const {document}=parseHTML('<div id="panel"></div>'),el=document.getElementById('panel'),hud=new UnitPanel(el);hud.update([b.units[0]],{phase:'battle'});assert.match(el.querySelector('img').getAttribute('src'),/prussia/);hud.update([],{commander:true,commanderUnit:b.commanders[0]});assert.ok(el.querySelector('[data-bar="health"]'));assert.match(el.querySelector('img').getAttribute('src'),/prussia/);
});
