import {CLASSES,FIELD,strength} from './data.mjs';
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export const angleDelta=(a,b)=>Math.atan2(Math.sin(b-a),Math.cos(b-a));
export function fireArc(u){return u.formation==='square'?Math.PI*2:CLASSES[u.kind].category==='cavalry'?Math.PI*2:['field','heavy'].includes(u.kind)?Math.PI/3:u.kind==='howitzer'?Math.PI*.75:u.kind==='light'?Math.PI*.72:Math.PI*.5;}
export function inFireArc(u,target){return fireArc(u)>6||Math.abs(angleDelta(u.angle??0,Math.atan2(target.y-u.y,target.x-u.x)))<=fireArc(u)/2;}
export function turnToward(u,angle,dt){u.angle+=clamp(angleDelta(u.angle??0,angle),-dt*1.8,dt*1.8);}
export function formationFromDrag(a,b,kind='line'){
 const length=Math.hypot(b.x-a.x,b.y-a.y),spacing=CLASSES[kind].category==='cavalry'?.63:.31,max=CLASSES[kind].category==='cavalry'?100:240;
 return {point:{x:clamp((a.x+b.x)/2,2,FIELD.width-2),y:clamp((a.y+b.y)/2,2,FIELD.height-2)},angle:Math.atan2(b.y-a.y,b.x-a.x)-Math.PI/2,columns:clamp(Math.round(length/spacing),3,max),shape:'line',spacing:1};
}
export function validShape(v){return !!v&&Number.isFinite(v.angle)&&Number.isInteger(v.columns)&&v.columns>=3&&v.columns<=240&&['line','column','open','square','wedge','crescent','custom'].includes(v.shape)&&(v.shape!=='custom'||Array.isArray(v.points)&&v.points.length>=2&&v.points.length<=32&&v.points.every(p=>Number.isFinite(p.x)&&Number.isFinite(p.z)&&Math.abs(p.x)<=75&&Math.abs(p.z)<=75))&&Number.isFinite(v.spacing)&&v.spacing>=.75&&v.spacing<=2;}
export function formationFootprint(u){
 if(CLASSES[u.kind].category==='infantry'&&u.formation!=='custom'){
  const n=Number.isFinite(u.hp)?strength(u):240,gap=(u.formation==='open'?1.6:1)*(u.spacing??1);
  const cols=u.formation==='column'?3:u.columns??Math.round(60*(u.width??1));
  if(u.formation==='square')return {halfWidth:3.55,halfDepth:3.55};
  if(u.formation==='wedge')return {halfWidth:Math.ceil(Math.sqrt(n))*.31*gap,halfDepth:Math.ceil(Math.sqrt(n))*.45*gap};
  return {halfWidth:Math.min(n,cols)*.155*gap,halfDepth:Math.max(.18,Math.ceil(240/cols)*.18*gap)+(u.formation==='crescent'?1.5:0)};
 }
 const s=CLASSES[u.kind],n=s.category==='infantry'?240:s.category==='cavalry'?(Number.isFinite(u.hp)?Math.max(1,strength(u)):(u.kind==='commander'?20:100)):6,cols=Math.min(n,u.formation==='column'?3:u.columns??(s.category==='cavalry'?25:Math.round(60*(u.width??1)))),gap=(s.category==='cavalry'?.63:.31)*(u.spacing??1);if(u.formation==='custom'&&u.frontage?.length)return {halfWidth:Math.max(...u.frontage.map(p=>Math.abs(p.z)),1),halfDepth:Math.max(...u.frontage.map(p=>Math.abs(p.x)),1)};return {halfWidth:cols*gap/2,halfDepth:Math.ceil(n/cols)*(s.category==='cavalry'?.8:.36)/2};}
// Distance between regiment centres at first contact along their line of approach.
export function contactPadding(a,b){
 return CLASSES[a.kind].category==='cavalry'||CLASSES[b.kind].category==='cavalry'?.55:.16;
}
export function contactDistance(a,b){
 const bearing=Math.atan2(b.y-a.y,b.x-a.x),fa=formationFootprint(a),fb=formationFootprint(b);
 let separation=Infinity;
 for(const axis of [a.angle,a.angle+Math.PI/2,b.angle,b.angle+Math.PI/2]){
  const projection=Math.abs(Math.cos(bearing-axis));if(projection<.001)continue;
  const span=(u,f)=>Math.abs(Math.cos(u.angle-axis))*f.halfDepth+Math.abs(Math.sin(u.angle-axis))*f.halfWidth;
  separation=Math.min(separation,(span(a,fa)+span(b,fb))/projection);
 }
 return separation;
}
export function animationState(u,time){
 if(u.hp<=0)return 'fallen';if(u.kind==='grenadier'&&(u.lastAbility??-99)>time-.9)return 'throw';if(u.routed)return 'flee';if((u.lastMelee??-99)>time-1.7)return CLASSES[u.kind].category==='cavalry'?'sabre':'bayonet';if(u.order==='charge')return 'charge';
 const since=time-(u.lastShot??-99),s=CLASSES[u.kind];if(since<.35)return 'fire';if(u.reload>1&&since<s.reload)return 'reload';if((u.target??u.aimTarget)!=null&&s.ranged&&u.reload<=1)return 'aim';return u.moving?'march':'idle';
}
export function cameraPan(view,dx,dy){const s=view.distance*.0013,c=Math.cos(view.yaw),n=Math.sin(view.yaw);return {x:clamp(view.x-dx*c*s-dy*n*s,0,FIELD.width),z:clamp(view.z+dx*n*s-dy*c*s,0,FIELD.height)};}
export function minimapPoint(x,y,width,height){return {x:clamp(x/width,0,1)*FIELD.width,y:clamp(y/height,0,1)*FIELD.height};}
// Reassignment runs only when the formation changes, not every frame.
export function matchFormation(previous,goals){if(!previous?.length)return goals;const remaining=new Set(goals.map((_,i)=>i));return goals.map((fallback,i)=>{const p=previous[i]??fallback;let best=null,cost=Infinity;for(const j of remaining){const q=goals[j],d=(p.x-q.x)**2+(p.z-q.z)**2;if(d<cost){best=j;cost=d;}}if(best===null)return fallback;remaining.delete(best);return goals[best];});}
export function distributeFrontage(layout,units){if(units.length<=1)return [layout];const a=layout.angle,gap=CLASSES[units[0].kind].category==='cavalry'?.63:.31,points=layout.points??[{x:0,z:-layout.columns*gap/2},{x:0,z:layout.columns*gap/2}];return units.map((u,i)=>{const world=Array.from({length:5},(_,j)=>{const p=sampleFrontage(points,(i+j/4)/units.length);return {x:layout.point.x+Math.cos(a)*p.x-Math.sin(a)*p.z,y:layout.point.y+Math.sin(a)*p.x+Math.cos(a)*p.z};});return layout.shape==='custom'?formationFromPath(world,u.kind):formationFromDrag(world[0],world.at(-1),u.kind);});}

export function formationFromPath(points,kind){const sample=points.filter((p,i)=>i===0||Math.hypot(p.x-points[i-1].x,p.y-points[i-1].y)>.2).slice(0,32);if(sample.length<2)return formationFromDrag(points[0],points.at(-1),kind);const layout=formationFromDrag(sample[0],sample.at(-1),kind),c=layout.point,a=layout.angle;let length=0;for(let i=1;i<sample.length;i++)length+=Math.hypot(sample[i].x-sample[i-1].x,sample[i].y-sample[i-1].y);return {...layout,shape:'custom',columns:clamp(Math.round(length/(CLASSES[kind].category==='cavalry'?.63:.31)),3,240),points:sample.map(p=>({x:clamp(Math.cos(a)*(p.x-c.x)+Math.sin(a)*(p.y-c.y),-75,75),z:clamp(-Math.sin(a)*(p.x-c.x)+Math.cos(a)*(p.y-c.y),-75,75)}))};}
export function sampleFrontage(points,t){const lengths=points.slice(1).map((p,i)=>Math.hypot(p.x-points[i].x,p.z-points[i].z)),total=lengths.reduce((a,b)=>a+b,0);let d=clamp(t,0,1)*total;for(let i=0;i<lengths.length;i++){if(d<=lengths[i]||i===lengths.length-1){const k=lengths[i]?d/lengths[i]:0;return {x:points[i].x+(points[i+1].x-points[i].x)*k,z:points[i].z+(points[i+1].z-points[i].z)*k};}d-=lengths[i];}return points[0];}
