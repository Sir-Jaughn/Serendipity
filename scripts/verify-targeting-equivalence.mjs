import {RoomManager} from '../rooms.mjs';
import {stepBattle} from '../dist/engine.mjs';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import {writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
if(!process.argv[2])throw Error('Pass a saved pre-optimization engine module.');
const prior=await import(pathToFileURL(resolve(process.argv[2])).href),results=[];
for(const seed of [42,12345])for(const mode of ['hold','ai','formations']){
 const manager=new RoomManager(),{room,player:host}=manager.create('Commander 0');
 for(let i=1;i<8;i++)manager.join(room.code,'Commander '+i);
 for(const p of room.players)manager.handle(room,p,{type:'ready',ready:true});
 manager.handle(room,host,{type:'start'});for(const p of room.players)manager.handle(room,p,{type:'deployed',ready:true});
 const before=room.battle;before.seed=seed;
 for(const [index,u]of before.units.entries()){
  const lane=Math.floor((index%40)/10),slot=(index%40)%10,base=12+lane*76;
  Object.assign(u,{x:u.team?251:229,y:base+slot*14,ai:mode==='ai',reload:0,deploy:20});
  if(slot<5)u.columns=42;
  else if(slot<8)Object.assign(u,{x:u.team?268:212,y:base+8+(slot-5)*24});
  else Object.assign(u,{x:u.team?282:198,y:base+35});
 }
 const after=structuredClone(before);let comparisons=0;
 for(let tick=0;tick<600;tick++){
  for(const b of [before,after]){
   if(mode==='formations'&&tick===100)for(const [i,u]of b.units.entries())if(['line','light','guard','grenadier'].includes(u.kind)){
    u.formation=['line','column','open','square','wedge','crescent'][i%6];u.columns=[3,30,42,60,90][i%5];u.fireMode=['volley','section','rank','independent'][i%4];
   }
   if(tick===390)for(const u of b.units.filter(u=>u.kind==='hussar')){u.order='charge';u.target=b.units.find(v=>v.team!==u.team&&v.kind==='line'&&Math.abs(v.y-u.y)<15)?.id??null;}
  }
  prior.stepBattle(before,.05);stepBattle(after,.05);
  if(tick%20===0||tick===599){assert.deepEqual(after,before,seed+' '+mode+' tick '+tick);comparisons++;}
 }
 results.push({seed,mode,regiments:after.units.length,simulatedSeconds:after.time,comparisons,shots:after.shots,retainedBodies:after.corpses.length});
 console.log(JSON.stringify(results.at(-1)));
}
await writeFile(process.argv[3]??'docs/verification/performance/equivalence.json',JSON.stringify({note:'Exact whole-battle equality against the saved pre-optimization engine, every 20 fixed steps and at the end. No numeric rounding or casualty tolerances.',results},null,2));
