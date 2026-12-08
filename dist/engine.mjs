import {CLASSES,DEFAULT_ARMY,terrainAt,FIELD} from './data.mjs';
export const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
export const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export const isGun=u=>['field','heavy','howitzer'].includes(u.kind);
export const isWagon=u=>['ammo','medical'].includes(u.kind);
export const active=u=>u.hp>0&&!u.routed;
export const inCommand=(b,u)=>(b.playerCommanders??b.commanders.map((c,team)=>({...c,team}))).some(c=>c.team===u.team&&distance(u,c)<=9);
export function createBattle(army=DEFAULT_ARMY,enemy=DEFAULT_ARMY,seed=42){
 let id=0;const units=[];
 for(const [team,list] of [[0,army],[1,enemy]])list.forEach((kind,i)=>{
  const s=CLASSES[kind],rear=s.category==='support',cav=s.category==='cavalry';
  units.push({id:id++,kind,team,x:team?FIELD.width-(rear?12:cav?27:31):(rear?12:cav?27:31),y:12+i*(FIELD.height-24)/Math.max(1,list.length-1),angle:team?Math.PI:0,hp:s.hp,morale:s.morale,stamina:100,ammo:s.ammo,stock:kind==='ammo'?30:kind==='medical'?60:0,formation:kind==='light'?'open':'line',order:'hold',destination:null,target:null,fireAtWill:true,reload:1+i*.27,meleeTimer:0,chargeCooldown:0,abilityCooldown:0,deploy:0,moving:false,marked:null,harassed:{},lastHeal:-20,lastSupply:-20,supportTimer:0,volley:false,chargeReady:false,deployRequired:isGun({kind})?{field:4,heavy:8,howitzer:6}[kind]:0});
 });
 for(const u of units){u.routed=false;u.escaped=false;}
 return {units,time:0,phase:'deployment',speed:1,paused:false,result:null,seed,generation:seed,effectSerial:0,field:FIELD,commanders:[{x:22,y:FIELD.height/2},{x:FIELD.width-22,y:FIELD.height/2}],effects:[],events:[{time:0,text:'Arrange your corps, then begin the battle.'}],kills:[0,0],shots:0};
}
function random(b){b.seed=(1664525*b.seed+1013904223)>>>0;return b.seed/4294967296;}
export function log(b,text){b.events.unshift({time:b.time,text});b.events.length=Math.min(35,b.events.length);}
export function issue(b,ids,order,point=null,target=null,team=0,owner=null){
 const list=b.units.filter(u=>ids.includes(u.id)&&u.team===team&&(owner===null||u.owner===owner)&&active(u));
 list.forEach((u,i)=>{u.order=order;u.target=target;u.destination=point?{x:clamp(point.x,2,FIELD.width-2),y:clamp(point.y+(i-(list.length-1)/2)*2.5,2,FIELD.height-2)}:null;if(order==='retreat'){u.routed=true;u.morale=0;log(b,CLASSES[u.kind].name+' withdraws.');}if(order==='hold'){u.moving=false;u.destination=null;}});
}
export function ability(b,u){
 if(b.phase!=='battle'||!active(u)||u.abilityCooldown>0)return false;
 if(u.kind==='line'){u.volley=true;return true;}
 if(u.kind==='guard'){
  const allies=b.units.filter(v=>v!==u&&v.team===u.team&&active(v)&&distance(u,v)<=4&&v.morale<CLASSES[v.kind].morale).sort((a,c)=>a.morale/CLASSES[a.kind].morale-c.morale/CLASSES[c.kind].morale).slice(0,2);
  if(!allies.length)return false;allies.forEach(v=>v.morale=Math.min(CLASSES[v.kind].morale,v.morale+10));u.abilityCooldown=30;b.effects.push({id:++b.effectSerial,type:'rally',x:u.x,y:u.y,ttl:1});return true;
 }
 if(u.kind==='field'){
  if(u.ammo<=0||u.moving||u.deploy<u.deployRequired||u.reload>0)return false;
  const enemies=b.units.filter(v=>v.team!==u.team&&v.hp>0&&distance(u,v)<=4).sort((a,c)=>distance(u,a)-distance(u,c)).slice(0,3);
  if(!enemies.length)return false;enemies.forEach(v=>damage(b,u,v,20,12,'canister'));u.ammo--;u.reload=CLASSES[u.kind].reload;u.abilityCooldown=20;return true;
 }
 return false;
}
export function damage(b,a,v,hp,morale,type='melee'){
 if(v.hp<=0)return;
 const s=CLASSES[v.kind];let m=1;
 if(type==='shot'&&terrainAt(v.x,v.y)==='forest')m*=.75;
 if(type==='shot'&&terrainAt(v.x,v.y)==='ridge')m*=.9;
 if(type==='splash'&&(v.kind==='light'||v.formation==='open'))m*=.75;
 if(type==='charge'&&(v.kind==='light'||v.formation==='open'))m*=1.25;
 if(type==='charge'&&v.formation==='square'&&CLASSES[a.kind].category==='cavalry')m*=.5;
 if(type==='melee'&&a.kind==='grenadier'&&s.category==='infantry')m*=1.2;
 if(type==='melee'&&a.kind==='lancer'&&s.category==='cavalry')m*=1.2;
 if(v.routed&&a.kind==='hussar'&&a.marked===v.id)m*=1.3;
 let mm=1;
 if(v.kind==='line'&&!v.moving&&v.formation!=='open')mm*=.75;
 if(type==='charge'&&v.kind==='guard'&&!v.moving&&CLASSES[a.kind].category==='cavalry')mm*=.65;
 if(inCommand(b,v))mm*=.85;
 const dealt=Math.max(0,Math.round(hp*m*(1-s.armor)));
 v.hp=Math.max(0,v.hp-dealt);v.morale=Math.max(0,v.morale-morale*mm);
 b.effects.push({id:++b.effectSerial,type:'hit',x:v.x,y:v.y,value:dealt,ttl:.85});
 if(v.hp<=0){b.kills[a.team]++;log(b,s.name+' '+(v.team?'enemy':'friendly')+' destroyed.');b.units.filter(n=>n.team===v.team&&active(n)&&distance(n,v)<7).forEach(n=>n.morale=Math.max(0,n.morale-5));}
 else if(v.morale<=0&&!v.routed){v.routed=true;v.order='retreat';log(b,s.name+' '+(v.team?'enemy':'friendly')+' is routing.');}
 // Prototype: ordinary charges break under heavy incoming fire; armored Momentum persists to 25 HP.
 if(type==='shot'&&v.order==='charge'&&v.hp<(v.kind==='cuirassier'?25:s.hp*.4)){v.order='attack';v.chargeReady=false;}
}
function canShoot(b,u,v){
 const s=CLASSES[u.kind],d=distance(u,v);
 if(!s.ranged||u.ammo<=0||u.reload>0||d>s.range||(u.kind==='howitzer'&&d<5)||u.formation==='square')return false;
 if(u.moving&&!['light','cuirassier','carabiner'].includes(u.kind))return false;
 if(isGun(u)&&(u.moving||u.deploy<u.deployRequired))return false;
 // Infantry and direct-fire guns cannot fire through friendly formations.
 if(u.kind!=='howitzer'){
  const dx=v.x-u.x,dy=v.y-u.y,len=dx*dx+dy*dy;
  if(b.units.some(n=>n!==u&&n.team===u.team&&active(n)&&(()=>{const t=((n.x-u.x)*dx+(n.y-u.y)*dy)/len;return t>.08&&t<.92&&Math.hypot(n.x-u.x-t*dx,n.y-u.y-t*dy)<.65;})()))return false;
 }
 return true;
}
function shoot(b,u,v){
 const s=CLASSES[u.kind];let power=s.ranged*(u.moving?.75:1)*(u.stamina<25?.75:1),extra=0;
 if(u.volley&&!u.moving){power*=1.25;u.volley=false;u.abilityCooldown=20;}
 if(u.kind==='heavy'){extra=15;if(isGun(v)&&v.deploy>=v.deployRequired)power*=1.25;}
 if(u.kind==='howitzer')extra=10;
 if(u.kind==='carabiner'&&b.time-(u.harassed[v.id]??-8)>=8){extra+=4;u.harassed[v.id]=b.time;}
 damage(b,u,v,power,5+extra,'shot');u.ammo--;u.reload=s.reload;b.shots++;
 b.effects.push({id:++b.effectSerial,source:u.id,type:isGun(u)?'cannon':'shot',x:u.x,y:u.y,x2:v.x,y2:v.y,ttl:isGun(u)?.45:.2,indirect:u.kind==='howitzer'});
 const nearby=b.units.filter(n=>n!==v&&n.team!==u.team&&n.hp>0&&distance(n,v)<(u.kind==='howitzer'?3:2)).sort((a,c)=>distance(a,v)-distance(c,v));
 if(u.kind==='field'&&nearby[0])damage(b,u,nearby[0],power*.25,0,'splash');
 if(u.kind==='howitzer')nearby.slice(0,2).forEach(n=>damage(b,u,n,power*.5,5,'splash'));
}
function support(b,u,dt){
 u.supportTimer=Math.max(0,u.supportTimer-dt);if(u.stock<=0||u.supportTimer>0)return;
 const allies=b.units.filter(v=>v!==u&&v.team===u.team&&active(v)&&distance(u,v)<=4);
 let v,amount;
 if(u.kind==='ammo'){v=allies.filter(v=>!isWagon(v)&&CLASSES[v.kind].ammo>v.ammo&&b.time-v.lastSupply>=20).sort((a,c)=>a.ammo-c.ammo)[0];if(v){amount=Math.min(5,u.stock,CLASSES[v.kind].ammo-v.ammo);v.ammo+=amount;v.lastSupply=b.time;}}
 else{v=allies.filter(v=>CLASSES[v.kind].category!=='support'&&v.hp<CLASSES[v.kind].hp&&b.time-v.lastHeal>=20).sort((a,c)=>a.hp-c.hp)[0];if(v){amount=Math.min(12,u.stock,CLASSES[v.kind].hp-v.hp);v.hp+=amount;v.lastHeal=b.time;}}
 if(v){u.stock-=amount;u.supportTimer=20;b.effects.push({id:++b.effectSerial,type:'rally',x:v.x,y:v.y,ttl:1});log(b,CLASSES[u.kind].name+' restores '+amount+(u.kind==='ammo'?' shots.':' HP.'));}
}
function move(u,p,dt,speed=1){
 const d=distance(u,p);if(d<.18){u.moving=false;return true;}
 const s=CLASSES[u.kind],terrain=terrainAt(u.x,u.y),terrainMod=terrain==='forest'?.65:terrain==='mud'?.5:1;
 let pace=s.speed*.2*terrainMod*speed*(u.stamina<10?.55:u.stamina<25?.75:1)*(u.formation==='column'?1.2:u.formation==='square'?.55:u.formation==='open'?1.1:1);
 if(u.kind==='light'&&u.order==='attack')pace*=.5;
 const step=Math.min(d,pace*dt);u.angle=Math.atan2(p.y-u.y,p.x-u.x);u.x+=Math.cos(u.angle)*step;u.y+=Math.sin(u.angle)*step;u.moving=true;return false;
}
function ai(b,u,enemies){
 if(!enemies.length)return;
 if(isWagon(u)){
  const allies=b.units.filter(v=>v.team===u.team&&active(v)&&!isWagon(v));
  const v=allies.sort((a,c)=>(u.kind==='medical'?a.hp/CLASSES[a.kind].hp:a.ammo/Math.max(1,CLASSES[a.kind].ammo))-(u.kind==='medical'?c.hp/CLASSES[c.kind].hp:c.ammo/Math.max(1,CLASSES[c.kind].ammo)))[0];
  if(v){u.destination={x:clamp(v.x+(u.team?3:-3),3,FIELD.width-3),y:v.y};u.order='move';}return;
 }
 const sorted=[...enemies].sort((a,c)=>distance(u,a)-distance(u,c));
 let target=sorted[0];
 if(CLASSES[u.kind].category==='cavalry')target=sorted.find(v=>isGun(v)&&distance(u,v)<18)??target;
 u.target=target.id;u.order=CLASSES[u.kind].category==='cavalry'&&distance(u,target)<12&&u.chargeCooldown<=0?'charge':'attack';
 if(u.kind==='guard')ability(b,u);
 if(u.kind==='line'&&!u.moving&&u.abilityCooldown<=0)u.volley=true;
 if(u.kind==='field')ability(b,u);
}
export function stepBattle(b,dt){
 if(b.phase!=='battle'||b.paused||b.result)return;
 dt=clamp(dt,0,.1)*b.speed;b.time+=dt;
 b.effects.forEach(e=>e.ttl-=dt);b.effects=b.effects.filter(e=>e.ttl>0);
 for(const u of b.units){
  if(u.hp<=0||u.escaped)continue;
  const s=CLASSES[u.kind];u.reload=Math.max(0,u.reload-dt);u.meleeTimer=Math.max(0,u.meleeTimer-dt);u.chargeCooldown=Math.max(0,u.chargeCooldown-dt);u.abilityCooldown=Math.max(0,u.abilityCooldown-dt);
  if(u.morale<=0)u.routed=true;
  if(u.routed){move(u,{x:u.team?FIELD.width+3:-3,y:u.y},dt,1.3);if(u.x<-2||u.x>FIELD.width+2)u.escaped=true;continue;}
  const enemies=b.units.filter(v=>v.team!==u.team&&v.hp>0&&!v.escaped);
  const fighting=enemies.filter(active);
  if(u.team===1&&!b.multiplayer)ai(b,u,fighting);
  let target=b.units.find(v=>v.id===u.target&&v.hp>0&&!v.escaped);
  if(!target&&u.target!==null){u.target=null;u.order='hold';}
  u.moving=false;
  const nearest=[...enemies].sort((a,c)=>distance(u,a)-distance(u,c))[0];
  if((u.order==='attack'||u.order==='charge')&&!target){target=nearest;u.target=target?.id??null;}
  if(u.order==='move'&&u.destination){if(move(u,u.destination,dt)){u.destination=null;u.order='hold';}}
  else if(target&&(u.order==='attack'||u.order==='charge')){
   const d=distance(u,target),stop=u.order==='charge'||!s.ranged||u.ammo<=0?1.5:Math.max(2,s.range*.85);
   if(u.order==='charge'&&d>3&&u.chargeCooldown<=0)u.chargeReady=true;
   if(d>stop){move(u,target,dt,u.order==='charge'?1.6:1);if(u.order==='charge')u.stamina=Math.max(0,u.stamina-dt*1.5);}
   else u.angle=Math.atan2(target.y-u.y,target.x-u.x);
  }
  if(u.moving){u.deploy=0;u.stamina=Math.max(0,u.stamina-dt*.35);}
  else{u.deploy=Math.min(u.deployRequired,u.deploy+dt);u.stamina=Math.min(100,u.stamina+dt*.5);}
  if(isWagon(u)){support(b,u,dt);continue;}
  const meleeTarget=nearest&&distance(u,nearest)<=1.85?nearest:null;
  if(meleeTarget&&s.melee&&u.meleeTimer<=0){
   const charge=u.order==='charge'&&u.chargeReady&&u.chargeCooldown<=0;
   let power=charge?s.charge:s.melee,extra=0;
   const incoming=Math.atan2(u.y-meleeTarget.y,u.x-meleeTarget.x),angle=Math.abs(Math.atan2(Math.sin(incoming-meleeTarget.angle),Math.cos(incoming-meleeTarget.angle)));
   const flank=angle>Math.PI/3;
   if(charge){power*=angle>2*Math.PI/3?2:flank?1.5:1;u.stamina=Math.max(0,u.stamina-10);u.chargeCooldown=10;u.chargeReady=false;if(u.kind==='cuirassier')extra+=12;if(u.kind==='grenadier'&&u.abilityCooldown<=0){extra+=12;u.abilityCooldown=15;u.chargeCooldown=15;}if(u.kind==='lancer'&&u.abilityCooldown<=0){power*=1.25;u.abilityCooldown=15;u.chargeCooldown=15;}}
   if(u.kind==='hussar'&&flank){extra+=15;u.marked=meleeTarget.id;}
   if(u.stamina<25)power*=.75;
   damage(b,u,meleeTarget,power,5+extra,charge?'charge':'melee');u.meleeTimer=2;u.stamina=Math.max(0,u.stamina-.5);
  }
  else if(!meleeTarget&&u.fireAtWill&&u.order!=='charge'){
   const candidate=target&&canShoot(b,u,target)?target:enemies.filter(v=>canShoot(b,u,v)).sort((a,c)=>distance(u,a)-distance(u,c))[0];
   if(candidate){if(!u.moving)u.angle=Math.atan2(candidate.y-u.y,candidate.x-u.x);shoot(b,u,candidate);}
  }
  // Prototype command aura: slow morale recovery while clear of immediate enemies.
  if(inCommand(b,u)&&(!nearest||distance(u,nearest)>8))u.morale=Math.min(s.morale,u.morale+dt*.2);
 }
 const alive=[0,1].map(team=>b.units.some(u=>u.team===team&&active(u)&&!isWagon(u)));
 if(!alive[0]||!alive[1]){b.result=!alive[0]&&!alive[1]?'draw':alive[0]?'victory':'defeat';b.phase='result';log(b,b.result==='victory'?'The enemy corps has broken.':b.result==='defeat'?'Your corps can no longer fight.':'Both corps have broken.');}
}
