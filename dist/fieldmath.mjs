import {formationFootprint,sampleFrontage} from './tactics.mjs';
import {CLASSES,TERRAINS,establishment} from './data.mjs';
export function groundHeight(x,z){let h=.38*Math.sin(x*.055)*Math.cos(z*.067)+.24*Math.sin(x*.037+z*.049);for(const t of TERRAINS)if(t.type==='ridge')h+=(t.height??2)*Math.exp(-((x-t.x)**2/(t.rx*t.rx)+(z-t.y)**2/(t.ry*t.ry)));return h;}
export function displayCount(u){const s=CLASSES[u.kind];if(u.hp<=0)return 0;const max=establishment(u.kind);return Math.max(1,Math.ceil(max*u.hp/s.hp));}
export function formationLayout(u,count=displayCount(u)){
 const s=CLASSES[u.kind],cavalry=s.category==='cavalry',gap=cavalry?.63:.31;
 let cols=u.formation==='column'?3:u.formation==='square'?8:u.columns??(cavalry?25:Math.round(60*(u.width??1)));cols=Math.max(3,Math.min(count,cols));
 const rows=Math.ceil(count/cols),loose=(u.formation==='open'?1.6:1)*(u.spacing??1);
 return Array.from({length:count},(_,i)=>{
  if(u.formation==='custom'&&u.frontage?.length>1){const p=sampleFrontage(u.frontage,(i%cols)/Math.max(1,cols-1));return {x:p.x-Math.floor(i/cols)*.4*loose,z:p.z};}
  if(u.formation==='square'){const per=Math.ceil(count/4),side=Math.floor(i/per)%4,t=(i%per)/Math.max(1,per-1)-.5,r=3.1;return side===0?{x:r,z:t*r*2}:side===1?{x:-r,z:t*r*2}:side===2?{x:t*r*2,z:r}:{x:t*r*2,z:-r};}
  if(u.formation==='wedge'){const rank=Math.floor(Math.sqrt(i)),inRank=i-rank*rank;return {x:-rank*.45*loose,z:(inRank-rank)*gap*loose};}if(u.formation==='crescent'){const t=(i%cols)/Math.max(1,cols-1)-.5;return {x:Math.abs(t)*3-Math.floor(i/cols)*.4,z:t*cols*gap*loose};}
  return {x:-(Math.floor(i/cols)-(rows-1)/2)*(cavalry?.8:.36)*loose,z:(i%cols-(cols-1)/2)*gap*loose};
 });
}
export function formationRadius(u){const f=formationFootprint(u);return Math.max(1.5,Math.hypot(f.halfWidth,f.halfDepth));}
export function shortestAngle(a,b){return Math.atan2(Math.sin(b-a),Math.cos(b-a));}
