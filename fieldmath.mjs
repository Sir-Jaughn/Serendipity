import {formationFootprint,sampleFrontage} from './tactics.mjs';
import {CLASSES,activeMapId,heightOnMap,establishment,strength} from './data.mjs';
export function groundHeight(x,z){return heightOnMap(x,z,activeMapId);}
export function displayCount(u){return strength(u);}
export function formationLayout(u,count=displayCount(u)){
 if(u.crewAssignment){
  return Array.from({length:count},(_,i)=>{
   const gun=i%u.crewAssignment,role=Math.floor(i/u.crewAssignment),z=(gun-2.5)*2.3;
   return {x:role===0?1.25:role===1?-.2:-1.05,z:z+(role===0?-.6:role===1?.55:-.4),facing:role===0?Math.PI:0};
  });
 }
 const s=CLASSES[u.kind],cavalry=s.category==='cavalry',gap=cavalry?.63:.31;
 let cols=u.formation==='column'?3:u.formation==='square'?8:u.columns??(cavalry?25:Math.round(60*(u.width??1)));const orderedCols=Math.max(3,cols);cols=Math.max(1,Math.min(count,orderedCols));
 const rows=s.category==='infantry'?Math.ceil(establishment(u.kind)/orderedCols):Math.ceil(count/cols),loose=(u.formation==='open'?1.6:1)*(u.spacing??1);
 return Array.from({length:count},(_,i)=>{
  if(u.formation==='custom'&&u.frontage?.length>1){const p=sampleFrontage(u.frontage,(i%cols)/Math.max(1,cols-1));return {x:p.x-Math.floor(i/cols)*.4*loose,z:p.z};}
  if(u.formation==='square'){const per=20,ring=Math.floor(i/(4*per)),side=Math.floor(i/per)%4,t=((i%per)+.5)/per-.5,r=3.55-ring*.42;return side===0?{x:r,z:t*r*2,facing:0}:side===1?{x:-r,z:t*r*2,facing:Math.PI}:side===2?{x:t*r*2,z:r,facing:-Math.PI/2}:{x:t*r*2,z:-r,facing:Math.PI/2};}
  if(u.formation==='wedge'){const rank=Math.floor(Math.sqrt(i)),inRank=i-rank*rank;return {x:-rank*.45*loose,z:(inRank-rank)*gap*loose};}if(u.formation==='crescent'){const t=(i%cols)/Math.max(1,cols-1)-.5;return {x:Math.abs(t)*3-Math.floor(i/cols)*.4,z:t*cols*gap*loose};}
  return {x:-(Math.floor(i/cols)-(rows-1)/2)*(cavalry?.8:.36)*loose,z:(i%cols-(cols-1)/2)*gap*loose};
 });
}
export function formationRadius(u){const f=formationFootprint(u);return Math.max(1.5,Math.hypot(f.halfWidth,f.halfDepth));}
export function shortestAngle(a,b){return Math.atan2(Math.sin(b-a),Math.cos(b-a));}
