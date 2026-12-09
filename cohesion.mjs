import {CLASSES,FIELD} from './data.mjs';
import {formationFootprint,contactDistance,contactPadding} from './tactics.mjs';

const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const living=u=>u.hp>0&&!u.escaped;
export function engaged(u,time){
 return time<(u.underFireUntil??0)||time-(u.lastMelee??-99)<3.2||time-(u.lastShot??-99)<Math.max(4,u.reload+1);
}
export function formationIntegrity(u,time){
 const moving=(u.reforms??[]).filter(slot=>slot[4]>time).length;
 return Math.max(.35,1-moving/Math.max(1,u.manpower??240)*.65);
}
export function moralePressure(b,u,dt,units){
 if(u.routed||!living(u))return;
 const close=units.filter(v=>v!==u&&living(v)&&distance(u,v)<24);
 const support=close.some(v=>v.team===u.team&&!v.routed&&CLASSES[v.kind].category!=='support');
 const commander=close.some(v=>v.team===u.team&&v.kind==='commander'&&!v.routed&&distance(u,v)<9);
 const contact=engaged(u,b.time);
 const flank=contact&&close.some(v=>v.team!==u.team&&!v.routed&&
  Math.cos(Math.atan2(v.y-u.y,v.x-u.x)-u.angle)<.25);
 const pressure=(contact?.0025:0)+(contact&&u.stamina<25?.018:0)+
  (contact&&u.ammo<1&&CLASSES[u.kind].ranged?.008:0)+(flank?.008:0)+
  (contact?(1-formationIntegrity(u,b.time))*.012:0);
 u.morale=Math.max(0,u.morale-dt*pressure*(support?.7:1)*(commander?.6:1));
}
export function shareRout(b,u,units){
 if(!u.routed){u.routNotified=false;return;}
 if(u.routNotified)return;
 u.routNotified=true;
 for(const ally of units){
  if(ally!==u&&ally.team===u.team&&living(ally)&&!ally.routed&&distance(u,ally)<24)
   ally.morale=Math.max(0,ally.morale-3);
 }
}
// Regiment hulls stop the advance at the opposing frontage. Individuals retain
// their own slots and nearby melee opponents, without separate physics bodies.
export function separateFronts(units,dt){
 const combatants=units.filter(u=>living(u)&&CLASSES[u.kind].category!=='support');
 const radii=new Map(combatants.map(u=>{const f=formationFootprint(u);return [u,Math.hypot(f.halfWidth,f.halfDepth)];}));
 for(let i=0;i<combatants.length;i++)for(let j=i+1;j<combatants.length;j++){
  const a=combatants[i],b=combatants[j];
  if(a.team===b.team||a.routed||b.routed)continue;
  const d=distance(a,b);
  if(d>radii.get(a)+radii.get(b)+contactPadding(a,b))continue;
  const overlap=contactDistance(a,b)+contactPadding(a,b)-d;
  if(overlap<=0)continue;
  const bearing=d>.001?Math.atan2(b.y-a.y,b.x-a.x):a.angle;
  const correction=Math.min(overlap,dt*5),pushA=b.moving&&!a.moving?0:a.moving&&!b.moving?1:.5;
  const dx=Math.cos(bearing)*correction,dy=Math.sin(bearing)*correction;
  a.x=Math.max(2,Math.min(FIELD.width-2,a.x-dx*pushA));a.y=Math.max(2,Math.min(FIELD.height-2,a.y-dy*pushA));
  b.x=Math.max(2,Math.min(FIELD.width-2,b.x+dx*(1-pushA)));b.y=Math.max(2,Math.min(FIELD.height-2,b.y+dy*(1-pushA)));
 }
}
