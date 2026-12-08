import {CLASSES} from './data.mjs';
export function groundHeight(x,z){return .16*Math.sin(x*.12)*Math.cos(z*.15)+1.6*Math.exp(-((x-53)**2/110+(z-31)**2/90))+.22*Math.sin(x*.05+z*.09);}
export function displayCount(u){const s=CLASSES[u.kind];if(u.hp<=0)return 0;const max=s.category==='infantry'?48:s.category==='cavalry'?18:['field','heavy','howitzer'].includes(u.kind)?3:1;return Math.max(1,Math.ceil(max*u.hp/s.hp));}
export function formationLayout(u,count=displayCount(u)){
 const s=CLASSES[u.kind],cavalry=s.category==='cavalry',gap=cavalry?.63:.31;
 let cols=u.formation==='column'?3:u.formation==='square'?8:cavalry?6:12;
 const rows=Math.ceil(count/cols),loose=u.formation==='open'?1.6:1;
 return Array.from({length:count},(_,i)=>{
  if(u.formation==='square'){const side=Math.floor(i/12)%4,t=(i%12)/11-.5,r=1.25;return side===0?{x:r,z:t*r*2}:side===1?{x:-r,z:t*r*2}:side===2?{x:t*r*2,z:r}:{x:t*r*2,z:-r};}
  return {x:-(Math.floor(i/cols)-(rows-1)/2)*(cavalry?.8:.36)*loose,z:(i%cols-(cols-1)/2)*gap*loose};
 });
}
export function formationRadius(u){return u.formation==='open'?3.1:u.formation==='column'?1.8:2.2;}
export function shortestAngle(a,b){return Math.atan2(Math.sin(b-a),Math.cos(b-a));}
