// Infantry serials are local to a regiment. Slots are ordered from the front left.
// Only changed columns of this roster enter snapshots. Positions and poses are derived.
import {CLASSES,establishment,strength} from './data.mjs';
import {formationLayout} from './fieldmath.mjs';

export const isFoot = u => CLASSES[u.kind]?.category === 'infantry';
export const isIndividual = u => ['infantry','cavalry'].includes(CLASSES[u.kind]?.category);
export const vitality = u => 4*CLASSES[u.kind].hp/establishment(u.kind);
export const bearerId = u => u.bearer ?? establishment(u.kind)-1;
export const pack = values => btoa(String.fromCharCode(...values));
export const unpack = value => Uint8Array.from(atob(value), c => c.charCodeAt(0));
const cache = new WeakMap();
const maxMen = 240;
export function mask(ids) {
 const bits = new Uint8Array(maxMen / 8);
 for (const id of ids) bits[id >> 3] |= 1 << (id & 7);
 return pack(bits);
}
export function members(bits) {
 const bytes = unpack(bits), ids = [];
 for (let i=0;i<maxMen;i++) if (bytes[i>>3] & (1 << (i&7))) ids.push(i);
 return ids;
}
export function fileCount(u,n) {
 if(u.crewAssignment)return u.crewAssignment;
 if (u.formation==='column') return Math.min(n,3);
 if (u.formation==='wedge') return Math.min(n,5);
 return Math.min(n,u.columns ?? (CLASSES[u.kind].category==='cavalry'?25:Math.round(60*(u.width??1))));
}
export function roster(u,previous=null) {
 let r=cache.get(u)??previous;
 const count=strength(u);
 if (!r || r.order!==u.files || r.count!==count) {
  const ids=u.files===undefined ? Array.from({length:count},(_,i)=>i) : Array.from(unpack(u.files));
  const slot=new Int16Array(maxMen).fill(-1);
  ids.forEach((id,i)=>slot[id]=i);
  r={ids,slot,count,order:u.files};
  cache.set(u,r);
 }
 r.unit=u;if(previous)cache.set(u,r);
 if(r.reaction!==u.reaction||!r.stagger){r.reaction=u.reaction;r.stagger=new Set(u.reaction?members(u.reaction.bits):[]);}
 if(!r.opponents || r.bout!==u.bout || r.parry!==u.parry){
  r.opponents=new Map();r.guards=new Map();r.bout=u.bout;r.parry=u.parry;
  for(const [event,map,offset] of [[u.bout,r.opponents,0],[u.parry,r.guards,1]])if(event){
   const pairs=unpack(event.pairs);
   for(let i=0;i<pairs.length;i+=2)map.set(pairs[i+offset],pairs[i+1-offset]);
  }
 }
 if(!r.ammo || r.bags!==u.pouches || (!u.pouches && r.initialAmmo!==u.ammo)){
  r.ammo=u.pouches ? unpack(u.pouches) : new Uint8Array(maxMen).fill(Math.floor(u.ammo));
  r.bags=u.pouches;r.initialAmmo=u.ammo;
 }
 if(!r.wounded || r.bandages!==u.wounds || r.injuries!==u.trauma){
  r.wounded=new Set(u.wounds?members(u.wounds):[]);r.bandages=u.wounds;r.injuries=u.trauma;
  r.trauma=u.trauma?unpack(u.trauma):new Uint8Array(maxMen);
  if(!u.trauma)for(const id of r.wounded)r.trauma[id]=1;
 }
 if(!r.last || r.history!==u.drills || r.pass!==u.ammoPass){
  r.last=new Float64Array(maxMen).fill(-1000);r.ready=new Float64Array(maxMen);
  for(const event of u.drills??[]) for(const id of members(event.bits)){
   r.last[id]=event.at;r.ready[id]=event.at+event.cycle;
  }
  r.history=u.drills;r.pass=u.ammoPass;r.receiving=new Set(u.ammoPass?members(u.ammoPass.bits):[]);
  for(const id of r.receiving)r.ready[id]=Math.max(r.ready[id],u.ammoPass.at+.9);
 }
 const key=[u.formation,u.columns,u.width,u.spacing,u.crewAssignment].join('/');
 if(!r.goals||r.shape!==key||r.front!==u.frontage){
  r.goals=formationLayout(u,count);r.shape=key;r.front=u.frontage;
 }
 if(!r.walk || r.moves!==u.reforms){
  r.walk=new Map((u.reforms??[]).map(move=>[move[0],move]));r.moves=u.reforms;
 }
 return r;
}
export function location(r,id,time) {
 const goal=r.goals[r.slot[id]];
 if(!goal)return null;
 const move=r.walk.get(id);
 if(!move||time>=move[4]){
  const u=r.unit;
  if(!u?.moving)return goal;
  const phase=(u.distanceTravelled??0)*9+id*2.39996,step=(u.running||u.routed) ? .055 : .035;
  return {x:goal.x+Math.sin(phase)*step,z:goal.z+Math.cos(phase*.5)*.017,facing:goal.facing};
 }
 const t=Math.max(0,Math.min(1,(time-move[3])/Math.max(.001,move[4]-move[3])));
 return {x:move[1]+(goal.x-move[1])*t,z:move[2]+(goal.z-move[2])*t,facing:goal.facing};
}
export const isParrying=(id,epoch)=>(id+Math.floor(epoch*10))%4===0;
const formationState=new WeakMap();
export function trackFormation(u,time){
 const previous=formationState.get(u);
 if(previous && previous.form===u.formation && previous.cols===u.columns && previous.width===u.width && previous.spacing===u.spacing && previous.front===u.frontage && previous.files===u.files && previous.moves===u.reforms)return;
 // Capture the prior slots before rebuilding the cached formation.
 const old=previous?.records,changed=previous&&(previous.form!==u.formation||previous.cols!==u.columns||previous.width!==u.width||previous.spacing!==u.spacing||previous.front!==u.frontage);
 if(changed)beginReform(u,old,time);
 const r=roster(u);
 formationState.set(u,{form:u.formation,cols:u.columns,width:u.width,spacing:u.spacing,front:u.frontage,files:u.files,moves:u.reforms,records:{goals:r.goals,slot:r.slot,walk:r.walk}});
}
export function worldPoint(u,p) {
 const c=Math.cos(u.angle),s=Math.sin(u.angle);
 return {x:u.x+c*p.x-s*p.z,y:u.y+s*p.x+c*p.z};
}
export function beginReform(u,before,time){
 const r=roster(u),moves=[];
 for(const id of r.ids){
  const old=location(before,id,time),goal=r.goals[r.slot[id]];
  if(!old)continue;
  const d=Math.hypot(old.x-goal.x,old.z-goal.z);
  if(d>.025)moves.push([id,+old.x.toFixed(3),+old.z.toFixed(3),time,+(time+d/(.9+(id%9)*.035)).toFixed(3)]);
 }
 u.reforms=moves;
}
function updateAmmunition(u,ids,ammo) {
 u.pouches=pack(ammo);u.rounds=ids.reduce((sum,id)=>sum+ammo[id],0);
 u.ammo=ids.length?u.rounds/ids.length:0;
}
export function replenish(u,allowance) {
 if(!u.pouches){const amount=Math.min(allowance,CLASSES[u.kind].ammo-u.ammo);u.ammo+=amount;return amount;}
 const r=roster(u),ammo=r.ammo.slice(),limit=CLASSES[u.kind].ammo;
 const before=u.rounds;
 const cartridges=Math.floor(allowance*r.ids.length+.000001),perMan=Math.floor(cartridges/Math.max(1,r.ids.length)),remaining=cartridges-perMan*r.ids.length;
 for(const [index,id] of r.ids.entries())ammo[id]=Math.min(limit,ammo[id]+perMan+(index<remaining?1:0));
 updateAmmunition(u,r.ids,ammo);
 return (u.rounds-before)/Math.max(1,r.ids.length);
}
export function treat(u,allowance) {
 if(u.manpower===undefined){const healed=Math.min(allowance,CLASSES[u.kind].hp-u.hp);u.hp+=healed;return healed;}
 const r=roster(u),injuries=r.trauma.slice(),wounds=new Set(r.wounded);
 let points=Math.floor(allowance*4),healed=0;
 for(const id of wounds){
  const amount=Math.min(points,injuries[id]);injuries[id]-=amount;points-=amount;healed+=amount;
  if(!injuries[id])wounds.delete(id);
  if(!points)break;
 }
 u.wounds=mask(wounds);if(!isFoot(u))u.trauma=pack(injuries);
 u.hp+=healed/4;return healed/4;
}
// Each unwounded man has two vitality points. Four points equal one legacy HUD HP.
// Each impact names a victim and its severity. Already fallen targets absorb no further hits.
export function injure(u,impacts,time) {
 const r=roster(u),ids=r.ids.slice(),slots=r.slot.slice(),wounds=new Set(r.wounded),injuries=r.trauma.slice(),dead=[];
 const maximum=vitality(u);
 const cols=Math.max(1,fileCount(u,ids.length));
 for(const [id,severity] of impacts){
  let slot=slots[id];if(slot<0)continue;
  injuries[id]+=severity;
  if(injuries[id]<maximum){wounds.add(id);continue;}
  injuries[id]=0;wounds.delete(id);
  dead.push({id,...worldPoint(u,location(r,id,time))});
  // Promote the next rank in the same file. Only the last rank closes sideways.
  while(slot+cols<ids.length){const next=ids[slot+cols];ids[slot]=next;slots[next]=slot;slot+=cols;}
  const tail=ids.pop();if(slot<ids.length){ids[slot]=tail;slots[tail]=slot;}
  slots[id]=-1;
 }
 if(!impacts.length)return dead;
 u.manpower=ids.length;u.hp=(ids.length*maximum-injuries.reduce((sum,n)=>sum+n,0))/4;u.wounds=mask(wounds);
 if(!isFoot(u))u.trauma=pack(injuries);
 if(dead.length){
  u.files=pack(ids);updateAmmunition(u,ids,r.ammo);beginReform(u,r,time);
  if(!ids.includes(bearerId(u)))u.bearer=ids.at(-1)??-1;
 }
 return dead;
}
export function frontRank(u,r,slot,target) {
 if(u.formation==='square'){
  const p=r.goals[slot],direction=u.angle-(p.facing??0);
  const a=Math.atan2(target.y-u.y,target.x-u.x)-direction;
  return Math.cos(a)>.7?Math.floor(slot/80):3;
 }
 if(u.formation==='wedge')return Math.floor(Math.sqrt(slot));
 return Math.floor(slot/Math.max(1,fileCount(u,r.ids.length)));
}
export function passAmmunition(u,target,time){
 const r=roster(u),ammo=r.ammo.slice(),receivers=[],donors=[];
 for(const [slot,id] of r.ids.entries()){
  const eligible=frontRank(u,r,slot,target)<3&&id!==bearerId(u);
  if(eligible&&ammo[id]===0)receivers.push(id);
  if(!eligible&&ammo[id]>0)donors.push(id);
 }
 const supplied=[];
 for(const id of receivers){
  const donor=donors.find(other=>ammo[other]>0);
  if(donor===undefined)break;
  const cartridges=Math.min(5,ammo[donor]);ammo[donor]-=cartridges;ammo[id]+=cartridges;supplied.push(id);
 }
 if(supplied.length){updateAmmunition(u,r.ids,ammo);u.ammoPass={at:time,bits:mask(supplied)};}
 return supplied.length;
}
export function discharge(u,target,time,cycle) {
 let r=roster(u);const mode=u.skirmish?'independent':u.fireMode??'volley';
 const groups=mode==='rank'?3:mode==='section'?2:mode==='independent'?12:3;
 const phase=(u.fireStep??0)%groups,ids=[];
 if(phase===0&&passAmmunition(u,target,time))r=roster(u);
 for(const [slot,id] of r.ids.entries()){
  const rank=frontRank(u,r,slot,target);
  if(rank>=3||id===bearerId(u)||!r.ammo[id]||r.ready[id]>time+.0001||(r.walk.get(id)?.[4]??0)>time)continue;
  const group=mode==='rank'?rank:mode==='independent'?(id*7)%groups:mode==='section'?slot%2:(id*7+rank)%3;
  if(group===phase)ids.push(id);
 }
 u.fireStep=(phase+1)%groups;
 u.reload=mode==='volley'?(phase===groups-1?cycle:.075):cycle/groups;
 if(!ids.length)return null;
 const ammo=r.ammo.slice();for(const id of ids)ammo[id]--;
 updateAmmunition(u,r.ids,ammo);
 const event={at:time,bits:mask(ids),cycle};
 u.drills=[...(u.drills??[]).filter(e=>e.at+e.cycle>time),event];u.lastShot=time;
 u.spent=(u.spent??0)+ids.length;
 return {...event,ids};
}
export function matchOpponents(a,v,time){
 const own=roster(a),enemy=roster(v),grid=new Map(),pairs=[],used=new Set();
 const reach=CLASSES[a.kind].category==='cavalry'?1.65:CLASSES[v.kind].category==='cavalry'?1.35:1.0,key=(x,y)=>Math.floor(x)*1024+Math.floor(y);
 for(const id of enemy.ids){
  const p=worldPoint(v,location(enemy,id,time)),k=key(p.x,p.y);
  if(!grid.has(k))grid.set(k,[]);grid.get(k).push({id,...p});
 }
 for(const id of own.ids){
  if(id===bearerId(a))continue;
  const p=worldPoint(a,location(own,id,time));let nearest=null,best=reach*reach;
  for(let x=-Math.ceil(reach);x<=Math.ceil(reach);x++)for(let y=-Math.ceil(reach);y<=Math.ceil(reach);y++){
   for(const q of grid.get(key(p.x+x,p.y+y))??[]){
    const d=(q.x-p.x)**2+(q.y-p.y)**2;
    if(d<=best&&!used.has(q.id)){best=d;nearest=q;}
   }
  }
  if(nearest){pairs.push(id,nearest.id);used.add(nearest.id);}
 }
 return pairs;
}
export function soldierStamina(u,r,id,time){
 const last=r.last[id],exertion=Math.max(0,1-(time-last)/8)*5;
 return Math.max(0,u.stamina-exertion-(r.wounded.has(id)?12:0)-(r.opponents.has(id)&&time-(u.bout?.at??-99)<2?6:0));
}
export function soldierPose(u,r,id,time,rank,base,turn=0){
 if(CLASSES[u.kind].category==='cavalry'){
  if(r.receiving.has(id)&&time-(u.ammoPass?.at??-99)<.9)return ['reload',(time-u.ammoPass.at)/.9];
  const shot=time-r.last[id],attack=time-(u.bout?.at??-99);
  if(u.routed)return ['gallop',(time/.55+id*.037)%1];
  if(attack<1.2&&r.opponents.has(id))return [u.kind==='lancer'?'mounted_lance':'mounted_sword',attack/1.2];
  if(shot<.6)return ['mounted_fire',shot];
  if(r.ready[id]>time)return ['reload',Math.min(1,shot/Math.max(1,r.ready[id]-r.last[id]))];
  if(u.moving||((r.walk.get(id)?.[4]??0)>time))return [u.running||u.order==='charge'?'gallop':'trot',((u.distanceTravelled??time)/1.4+id*.037)%1];
  if(u.order==='charge'||u.combatMode==='melee')return [u.kind==='lancer'?'mounted_lance':'mounted_sword',0];
  return ['idle',(time/3+id*.037)%1];
 }
 if(u.routed)return ['rout',(time+id*.037)%.65/.65];
 if(id===(u.bearer??239))return [u.moving?'march':'attention',(time+id*.037)%1];
 if(r.stagger.has(id)&&time-(u.reaction?.at??-99)<.65)return ['hit',(time-u.reaction.at)/.65];
 const attack=time-(u.bout?.at??-99),guard=time-(u.parry?.at??-99);
 if(guard<.85&&r.guards.has(id)&&(!r.opponents.has(id)||isParrying(id,u.parry.at)))
  return ['parry',guard/.85];
 if(attack<1.2&&r.opponents.has(id))return [id%4===0?'butt_strike':'melee',attack/1.2];
 if((r.walk.get(id)?.[4]??0)>time)return ['reform',(time+id*.037)%1];
 if(base==='throw')return ['throw',Math.min(1,(time-u.lastAbility)/1.1)];
 if(u.order==='charge')return ['charge',(time/.65+id*.037)%1];
 if(r.receiving.has(id)&&time-(u.ammoPass?.at??-99)<.9)return ['reload',(time-u.ammoPass.at)/.9];
 const elapsed=time-r.last[id],cycle=r.ready[id]-r.last[id];
 if(elapsed<.52)return [rank===0?'kneel_fire':rank===1?'crouch_fire':'fire',elapsed/.52];
 if(r.ready[id]>time)return ['reload',Math.max(0,(elapsed-.52)/(cycle-.52))];
 if(u.moving)return [u.running?'run':'march',((u.distanceTravelled??time)/(u.running?.8:.4667)+id*.037)%1];
 if((u.combatMode==='melee'||attack<2.6||guard<2.6))return ['bayonet_ready',(time/1.5+id*.013)%1];
 if((u.aimTarget??u.target)!=null&&u.fireAtWill&&rank<3&&r.ammo[id])return [rank===0?'kneel':rank===1?'crouch_aim':'aim',(time*.5+id*.013)%1];
 if(Math.abs(turn)>.05)return [turn>0?'turn_left':'turn_right',(time+id*.02)%1];
 return [base==='idle'?'idle':'attention',(time/3+id*.037)%1];
}
export const pacingPresets={
 fast:{reload:14,attrition:.052},standard:{reload:23,attrition:.029},
 historical:{reload:28,attrition:.016},grand:{reload:36,attrition:.012}
};
export function validPace(mode,custom){
 if(mode!=='custom')return Object.hasOwn(pacingPresets,mode);
 return custom&&Number.isFinite(custom.reload)&&custom.reload>=6&&custom.reload<=60&&Number.isFinite(custom.attrition)&&custom.attrition>=.004&&custom.attrition<=.096;
}
export function pacing(b){return b.pace==='custom'?b.customPace:pacingPresets[b.pace]??pacingPresets.historical;}
export function moraleStage(u){
 if(u.shattered)return 'Shattered';if(u.routed)return 'Routing';
 const m=u.morale/CLASSES[u.kind].morale;
 return m>.85?'Confident':m>.65?'Steady':m>.45?'Shaken':m>.25?'Wavering':'Breaking';
}
