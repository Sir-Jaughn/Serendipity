import {CLASSES,strength} from './data.mjs';
import {roster,injure,beginReform} from './infantry.mjs';

const views=new WeakMap();
export function crewState(unit,previous=null){
 let crew=views.get(unit)??previous;
 const records=unit.crew;
 if(!crew||crew.records!==records){
  crew={...records,records,kind:'line',hp:records?.hp??9,manpower:records?.manpower??18,
   ammo:0,formation:'line',width:1,spacing:1,columns:6,crewAssignment:records?.crewAssignment??6};
  views.set(unit,crew);
 }
 Object.assign(crew,{id:unit.id,x:unit.x,y:unit.y,angle:unit.angle,team:unit.team,nation:unit.nation,
  stamina:unit.stamina,moving:unit.moving,routed:unit.routed});
 return crew;
}
export function staffedGuns(unit){
 return Math.min(strength(unit),Math.floor((unit.crew?.manpower??18)/2));
}
// A gun needs two living crew at its assigned station, not merely in the roster.
export function readyGuns(unit,time){
 const staffed=staffedGuns(unit);if(!staffed||unit.moving||unit.routed||unit.hp<=0)return 0;
 const crew=crewState(unit),r=roster(crew),counts=new Uint8Array(crew.crewAssignment);
 for(const id of r.ids)if((r.walk.get(id)?.[4]??-Infinity)<=time)counts[r.slot[id]%crew.crewAssignment]++;
 let ready=0;for(let gun=0;gun<Math.min(staffed,counts.length);gun++)if(counts[gun]>=2)ready++;
 return ready;
}
export function crewLosses(unit,damage,time){
 const crew=crewState(unit),r=roster(crew),ids=r.ids;
 const count=unit.hp<=0?ids.length:Math.min(ids.length,Math.max(1,Math.ceil(damage/CLASSES[unit.kind].hp*18)));
 if(damage<=0&&unit.hp>0)return [];
 const victims=ids.slice(-count).map(id=>[id,2]);
 const dead=injure(crew,victims,time);
 const state=roster(crew),before={goals:state.goals,slot:state.slot,walk:state.walk},guns=Math.max(1,Math.min(strength(unit),Math.floor(crew.manpower/2)));
 if(crew.crewAssignment!==guns){crew.crewAssignment=guns;beginReform(crew,before,time);}
 const {manpower,hp,files,wounds,reforms,crewAssignment}=crew;
 unit.crew={manpower,hp,files,wounds,reforms,crewAssignment};
 return dead;
}
export function crewPose(unit,crew,id,time){
 if(unit.routed)return ['abandon',(time+id*.031)%.7/.7];
 const r=roster(crew);
 if((r.walk.get(id)?.[4]??0)>time||unit.moving)return ['crew_push',(time+id*.031)%1];
 const elapsed=time-(unit.lastShot??-99),role=Math.floor(r.slot[id]/crew.crewAssignment);
 if(elapsed<.8)return ['crew_fire',elapsed/.8];
 if(unit.reload>0){
  const name=role===0||unit.reload<CLASSES[unit.kind].reload*.4?'crew_ram':'crew_load';
  return [name,(time/2.5+id*.031)%1];
 }
 return ['idle',(time/3+id*.037)%1];
}
