import {nationId,validNation} from './nations.mjs';
import {CLASSES,DEFAULT_ARMY,terrainAt,FIELD,MAPS,terrainOnMap,establishment,buildingsFor,heightOnMap} from './data.mjs';
import {inFireArc,turnToward,formationFootprint} from './tactics.mjs';
export const commandersOf=b=>b.playerCommanders??b.commanders;
export const allUnits=b=>[...b.units,...commandersOf(b)];
export const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
export const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export const isGun=u=>['field','heavy','howitzer'].includes(u.kind);
export const isWagon=u=>['ammo','medical'].includes(u.kind);
export const active=u=>u.hp>0&&!u.routed;
export const inCommand=(b,u)=>(b.playerCommanders??b.commanders.map((c,team)=>({...c,team}))).some(c=>c.hp>0&&!c.routed&&c.team===u.team&&distance(u,c)<=9);
export function createBattle(army=DEFAULT_ARMY,enemy=DEFAULT_ARMY,seed=42,mapId='hills',nations=['france','britain']){
 let id=0;const units=[];
 for(const [team,list] of [[0,army],[1,enemy]])list.forEach((kind,i)=>{
  const s=CLASSES[kind],rear=s.category==='support',cav=s.category==='cavalry';
  units.push({id:id++,kind,team,nation:nationId(nations[team]),x:team?FIELD.width-(rear?12:cav?27:31):(rear?12:cav?27:31),y:16+(i%5)*(FIELD.height-32)/4,angle:team?Math.PI:0,hp:s.hp,morale:s.morale,stamina:100,ammo:s.ammo,stock:kind==='ammo'?30:kind==='medical'?60:0,formation:kind==='light'?'open':'line',order:'hold',destination:null,target:null,fireAtWill:true,reload:1+i*.27,meleeTimer:0,chargeCooldown:0,abilityCooldown:0,deploy:0,moving:false,marked:null,harassed:{},lastHeal:-20,lastSupply:-20,supportTimer:0,volley:false,chargeReady:false,deployRequired:isGun({kind})?{field:4,heavy:8,howitzer:6}[kind]:0});
 });
 for(const u of units){u.routed=false;u.escaped=false;u.fireMode='volley';u.width=1;u.spacing=1;u.ai=u.team===1;u.lastShot=-99;u.lastMelee=-99;u.facing=null;}
 return {units,mapId:Object.hasOwn(MAPS,mapId)?mapId:'hills',projectiles:[],corpses:[],misses:0,buildings:buildingsFor(mapId),time:0,phase:'deployment',speed:1,paused:false,result:null,seed,generation:seed,effectSerial:0,field:FIELD,commanders:[Object.assign(createCommander(0,22,FIELD.height/2),{nation:nationId(nations[0])}),Object.assign(createCommander(1,FIELD.width-22,FIELD.height/2),{nation:nationId(nations[1])})],effects:[],events:[{time:0,text:'Arrange your corps, then begin the battle.'}],kills:[0,0],shots:0};
}
function random(b){b.seed=(1664525*b.seed+1013904223)>>>0;return b.seed/4294967296;}
export function log(b,text){b.events.unshift({time:b.time,text});b.events.length=Math.min(35,b.events.length);}
export function issue(b,ids,order,point=null,target=null,team=0,owner=null){
 const list=allUnits(b).filter(u=>ids.includes(u.id)&&u.team===team&&(owner===null||u.owner===owner)&&active(u));
 const spacing=Math.min(Math.max(20,...list.map(v=>formationFootprint(v).halfWidth*2+3)),(FIELD.height-4)/Math.max(1,list.length-1)),centerY=clamp(point?.y??FIELD.height/2,2+(list.length-1)*spacing/2,FIELD.height-2-(list.length-1)*spacing/2);list.forEach((u,i)=>{u.order=order;u.target=target;u.destination=point?{x:clamp(point.x,2,FIELD.width-2),y:clamp(centerY+(i-(list.length-1)/2)*spacing,2,FIELD.height-2)}:null;if(order==='retreat'){u.routed=true;u.morale=0;log(b,CLASSES[u.kind].name+' withdraws.');}if(order==='hold'){u.moving=false;u.destination=null;}});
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
  const enemies=allUnits(b).filter(v=>v.team!==u.team&&v.hp>0&&distance(u,v)<=4).sort((a,c)=>distance(u,a)-distance(u,c)).slice(0,3);
  if(!enemies.length)return false;enemies.forEach(v=>damage(b,u,v,20,12,'canister'));u.ammo--;u.reload=CLASSES[u.kind].reload;u.abilityCooldown=20;return true;
 }
 return false;
}
export function damage(b,a,v,hp,morale,type='melee'){
 if(v.hp<=0)return;
 const s=CLASSES[v.kind];let m=1;
 if(type==='shot'&&terrainOnMap(v.x,v.y,b.mapId)==='forest')m*=.75;
 if(type==='shot'&&terrainOnMap(v.x,v.y,b.mapId)==='ridge')m*=.9;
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
 if(type==='shot'&&b.buildings?.some(h=>distance(h,v)<5))m*=.8;mm*=1+(1-v.hp/s.hp)*.8+(v.stamina<25?.7:0);if(type==='shot')mm*=2.4;if(type==='charge'&&v.formation==='square')mm*=.6;if(type==='charge')mm*=1.8;
 const dealt=Math.max(0,Math.round(hp*m*(1-s.armor)));const lost=Math.min(12,Math.ceil(establishment(v.kind)*Math.min(v.hp,dealt)/s.hp));for(let i=0;i<lost;i++){const n=(b.effectSerial+i)*2.399;const radius=formationFootprint(v).halfWidth*.8;b.corpses??=[];b.corpses.push({kind:v.kind,team:v.team,nation:v.nation,x:v.x-Math.sin(v.angle)*Math.cos(n)*radius+Math.cos(v.angle)*Math.sin(n),y:v.y+Math.cos(v.angle)*Math.cos(n)*radius+Math.sin(v.angle)*Math.sin(n),angle:n,born:b.time});}if(b.corpses.length>500)b.corpses.splice(0,b.corpses.length-500);
 v.hp=Math.max(0,v.hp-dealt);v.morale=Math.max(0,v.morale-(morale+dealt*.22)*mm);
 b.effects.push({id:++b.effectSerial,type:'hit',x:v.x,y:v.y,value:dealt,ttl:.85});
 if(v.routed){v.shaken=(v.shaken??0)+dealt;if(v.shaken>25){v.shattered=true;v.escaped=true;log(b,s.name+' has shattered.');}}
 if(v.hp<=0){b.kills[a.team]++;log(b,s.name+' '+(v.team?'enemy':'friendly')+' destroyed.');b.units.filter(n=>n.team===v.team&&active(n)&&distance(n,v)<7).forEach(n=>n.morale=Math.max(0,n.morale-5));}
 else if(v.morale<=0&&!v.routed){v.routed=true;v.routTime=b.time;v.order='retreat';log(b,s.name+' '+(v.team?'enemy':'friendly')+' is routing.');}
 // Prototype: ordinary charges break under heavy incoming fire; armored Momentum persists to 25 HP.
 if(type==='shot'&&v.order==='charge'&&v.hp<(v.kind==='cuirassier'?25:s.hp*.4)){v.order='attack';v.chargeReady=false;}
}
export function canShoot(b,u,v){
 const s=CLASSES[u.kind],d=distance(u,v);
 if(!inFireArc(u,v))return false;
 if(!s.ranged||u.ammo<=0||u.reload>0||d>s.range||(u.kind==='howitzer'&&d<5))return false;
 if(u.moving&&!['light','cuirassier','carabiner'].includes(u.kind))return false;
 if(isGun(u)&&(u.moving||u.deploy<u.deployRequired))return false;
 if(u.kind!=='howitzer'){const d=distance(u,v);for(let t=.15;t<.9;t+=.15)if(heightOnMap(u.x+(v.x-u.x)*t,u.y+(v.y-u.y)*t,b.mapId)>heightOnMap(u.x,u.y,b.mapId)*(1-t)+heightOnMap(v.x,v.y,b.mapId)*t+1.6)return false;}
 // Infantry and direct-fire guns cannot fire through friendly formations.
 if(u.kind!=='howitzer'){
  const dx=v.x-u.x,dy=v.y-u.y,len=dx*dx+dy*dy;
  if(b.units.some(n=>n!==u&&n.team===u.team&&active(n)&&(()=>{const t=((n.x-u.x)*dx+(n.y-u.y)*dy)/len;return t>.08&&t<.92&&Math.hypot(n.x-u.x-t*dx,n.y-u.y-t*dy)<Math.min(4,formationFootprint(n).halfWidth*.45);})()))return false;
 }
 return true;
}
function shoot(b,u,v){u.lastShot=b.time;
 const s=CLASSES[u.kind];let power=s.ranged*(u.fireMode==='section'?.5:1)*(u.moving?.75:1)*(u.stamina<25?.75:1),extra=0;
 if(u.volley&&!u.moving){power*=1.25;u.volley=false;u.abilityCooldown=20;}
 if(u.kind==='heavy'){extra=15;if(isGun(v)&&v.deploy>=v.deployRequired)power*=1.25;}
 if(u.kind==='howitzer')extra=10;
 if(u.kind==='carabiner'&&b.time-(u.harassed[v.id]??-8)>=8){extra+=4;u.harassed[v.id]=b.time;}
 const chance=shotAccuracy(u,v),hit=random(b)<chance;
 const ex=v.x+(hit?0:(random(b)-.5)*10),ey=v.y+(hit?0:(random(b)-.5)*10);
 const flight=Math.max(.18,Math.min(2.5,distance(u,v)/(isGun(u)?32:85)));
 b.projectiles??=[];b.projectiles.push({source:u.id,target:v.id,x:u.x,y:u.y,x2:ex,y2:ey,remaining:flight,duration:flight,power,morale:5+extra,hit,kind:u.kind});
 if(!hit)b.misses=(b.misses??0)+1;u.ammo--;u.reload=s.reload*(u.fireMode==='section'?.5:1);b.shots++;
 b.effects.push({id:++b.effectSerial,source:u.id,type:isGun(u)?'cannon':'shot',x:u.x,y:u.y,x2:ex,y2:ey,hit,duration:flight,ttl:Math.max(.5,flight),indirect:u.kind==='howitzer'});

}
function support(b,u,dt){
 u.supportTimer=Math.max(0,u.supportTimer-dt);if(u.stock<=0||u.supportTimer>0)return;
 const allies=b.units.filter(v=>v!==u&&v.team===u.team&&active(v)&&distance(u,v)<=4);
 let v,amount;
 if(u.kind==='ammo'){v=allies.filter(v=>!isWagon(v)&&CLASSES[v.kind].ammo>v.ammo&&b.time-v.lastSupply>=20).sort((a,c)=>a.ammo-c.ammo)[0];if(v){amount=Math.min(5,u.stock,CLASSES[v.kind].ammo-v.ammo);v.ammo+=amount;v.lastSupply=b.time;}}
 else{v=allies.filter(v=>CLASSES[v.kind].category!=='support'&&v.hp<CLASSES[v.kind].hp&&b.time-v.lastHeal>=20).sort((a,c)=>a.hp-c.hp)[0];if(v){amount=Math.min(12,u.stock,CLASSES[v.kind].hp-v.hp);v.hp+=amount;v.lastHeal=b.time;}}
 if(v){u.stock-=amount;u.supportTimer=20;b.effects.push({id:++b.effectSerial,type:'rally',x:v.x,y:v.y,ttl:1});log(b,CLASSES[u.kind].name+' restores '+amount+(u.kind==='ammo'?' shots.':' HP.'));}
}
function move(u,p,dt,speed=1,mapId='hills'){
 const d=distance(u,p);if(d<.18){u.moving=false;return true;}
 const s=CLASSES[u.kind],terrain=terrainOnMap(u.x,u.y,mapId),terrainMod=terrain==='forest'?.65:terrain==='mud'?.5:1;
 let pace=s.speed*.2*terrainMod*speed*(u.stamina<10?.55:u.stamina<25?.75:1)*(u.formation==='column'?1.2:u.formation==='square'?.55:u.formation==='open'?1.1:1);
 if(u.kind==='light'&&u.order==='attack')pace*=.5;
 const obstacle=buildingsFor(mapId).find(h=>{const dx=p.x-u.x,dy=p.y-u.y,len=dx*dx+dy*dy,t=clamp(((h.x-u.x)*dx+(h.y-u.y)*dy)/Math.max(.001,len),0,1);return t>0&&t<1&&Math.abs(u.x+t*dx-h.x)<h.rx+1&&Math.abs(u.y+t*dy-h.y)<h.ry+1;});
 if(obstacle&&distance(u,obstacle)<10){p={x:obstacle.x+(u.x<obstacle.x?-1:1)*(obstacle.rx+2.5),y:obstacle.y+(p.y<obstacle.y?-1:1)*(obstacle.ry+2.5)};}
 const step=Math.min(d,pace*dt);const travel=Math.atan2(p.y-u.y,p.x-u.x);if(!u.keepFacing)u.angle=travel;u.x+=Math.cos(travel)*step;u.y+=Math.sin(travel)*step;u.moving=true;return false;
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
 b.projectiles??=[];
 for(const p of b.projectiles){p.remaining-=dt;if(p.remaining<=0){const a=allUnits(b).find(u=>u.id===p.source),v=allUnits(b).find(u=>u.id===p.target);if(a&&v&&p.hit&&distance(v,{x:p.x2,y:p.y2})<4){damage(b,a,v,p.power,p.morale,'shot');if(p.kind==='howitzer'||p.kind==='field')b.units.filter(n=>n!==v&&n.team!==a.team&&n.hp>0&&distance(n,v)<(p.kind==='howitzer'?3:2)).slice(0,p.kind==='howitzer'?2:1).forEach(n=>damage(b,a,n,p.power*(p.kind==='howitzer'?.5:.25),5,'splash'));}b.effects.push({id:++b.effectSerial,type:'impact',x:p.x2,y:p.y2,x2:p.x2,y2:p.y2,ttl:.4});}}
 b.projectiles=b.projectiles.filter(p=>p.remaining>0);
 b.effects.forEach(e=>e.ttl-=dt);b.effects=b.effects.filter(e=>e.ttl>0);
 for(const u of allUnits(b)){
  if(u.hp<=0||u.escaped)continue;
  const s=CLASSES[u.kind];u.reload=Math.max(0,u.reload-dt);u.meleeTimer=Math.max(0,u.meleeTimer-dt);u.chargeCooldown=Math.max(0,u.chargeCooldown-dt);u.abilityCooldown=Math.max(0,u.abilityCooldown-dt);
  if(u.routed&&u.routTime==null)u.routTime=b.time;if(u.morale<=0&&!u.routed){u.routed=true;u.routTime=b.time;}u.wavering=u.morale<s.morale*.35;
  if(u.routed&&!u.shattered&&u.order!=='retreat-manual'&&b.time-(u.routTime??b.time)>8&&inCommand(b,u)&&!allUnits(b).some(e=>e.team!==u.team&&active(e)&&distance(e,u)<18)){u.morale=Math.min(s.morale*.4,u.morale+dt*5);if(u.morale>=s.morale*.35){u.routed=false;u.order='hold';log(b,s.name+' rallies under its commander.');}}
  if(u.routed){move(u,{x:u.team?FIELD.width+3:-3,y:u.y},dt,1.3);if(u.x<-2||u.x>FIELD.width+2)u.escaped=true;continue;}
  const enemies=allUnits(b).filter(v=>v.team!==u.team&&v.hp>0&&!v.escaped);
  const fighting=enemies.filter(active);
  if(u.ai||(u.team===1&&!b.multiplayer&&u.ai!==false))ai(b,u,fighting);
  let target=allUnits(b).find(v=>v.id===u.target&&v.hp>0&&!v.escaped);
  if(!target&&u.target!==null){u.target=null;u.order='hold';}
  u.moving=false;
  u.aimTarget=enemies.filter(v=>inFireArc(u,v)&&distance(u,v)<=s.range).sort((a,c)=>distance(u,a)-distance(u,c))[0]?.id??null;
  const nearest=[...enemies].sort((a,c)=>distance(u,a)-distance(u,c))[0];
  if((u.order==='attack'||u.order==='charge')&&!target){target=nearest;u.target=target?.id??null;}
  if(u.order==='move'&&u.destination){if(move(u,u.destination,dt,1,b.mapId)){u.destination=null;u.order='hold';}}if(!u.moving&&u.order==='hold'&&Number.isFinite(u.facing))turnToward(u,u.facing,dt);
  if(target&&(u.order==='attack'||u.order==='charge')){
   const d=distance(u,target),stop=u.order==='charge'||!s.ranged||u.ammo<=0?1.5:Math.max(2,s.range*.85);
   if(u.order==='charge'&&d>3&&u.chargeCooldown<=0)u.chargeReady=true;
   if(d>stop){move(u,target,dt,u.order==='charge'?1.6:1,b.mapId);if(u.order==='charge')u.stamina=Math.max(0,u.stamina-dt*1.5);}
   else u.aimTarget=target.id;
  }
  if(u.moving){u.deploy=0;u.stamina=Math.max(0,u.stamina-dt*.35);}
  else{u.deploy=Math.min(u.deployRequired,u.deploy+dt);u.stamina=Math.min(100,u.stamina+dt*.5);}
  if(isWagon(u)){support(b,u,dt);continue;}
  const meleeTarget=nearest&&distance(u,nearest)<=Math.max(1.85,Math.min(5,formationFootprint(u).halfDepth+formationFootprint(nearest).halfDepth+1))?nearest:null;
  if(meleeTarget&&s.melee&&u.meleeTimer<=0){
   const charge=u.order==='charge'&&u.chargeReady&&u.chargeCooldown<=0;
   let power=charge?s.charge:s.melee,extra=0;
   const incoming=Math.atan2(u.y-meleeTarget.y,u.x-meleeTarget.x),angle=Math.abs(Math.atan2(Math.sin(incoming-meleeTarget.angle),Math.cos(incoming-meleeTarget.angle)));
   const flank=angle>Math.PI/3;
   if(charge){power*=angle>2*Math.PI/3?2:flank?1.5:1;u.stamina=Math.max(0,u.stamina-10);u.chargeCooldown=10;u.chargeReady=false;if(u.kind==='cuirassier')extra+=12;if(u.kind==='grenadier'&&u.abilityCooldown<=0){extra+=12;u.abilityCooldown=15;u.chargeCooldown=15;}if(u.kind==='lancer'&&u.abilityCooldown<=0){power*=1.25;u.abilityCooldown=15;u.chargeCooldown=15;}}
   if(u.kind==='hussar'&&flank){extra+=15;u.marked=meleeTarget.id;}
   if(u.stamina<25)power*=.75;
   u.target=meleeTarget.id;u.lastMelee=b.time;turnToward(u,Math.atan2(meleeTarget.y-u.y,meleeTarget.x-u.x),dt);damage(b,u,meleeTarget,power,5+extra,charge?'charge':'melee');u.meleeTimer=2;u.stamina=Math.max(0,u.stamina-.5);
  }
  else if(!meleeTarget&&u.fireAtWill&&u.order!=='charge'){
   const candidate=target&&canShoot(b,u,target)?target:enemies.filter(v=>canShoot(b,u,v)).sort((a,c)=>distance(u,a)-distance(u,c))[0];
   if(candidate){shoot(b,u,candidate);}
  }
  // Prototype command aura: slow morale recovery while clear of immediate enemies.
  if(inCommand(b,u)&&(!nearest||distance(u,nearest)>8))u.morale=Math.min(s.morale,u.morale+dt*.2);
 }
 const alive=[0,1].map(team=>b.units.some(u=>u.team===team&&active(u)&&!isWagon(u)));
 if(!alive[0]||!alive[1]){b.result=!alive[0]&&!alive[1]?'draw':alive[0]?'victory':'defeat';b.phase='result';log(b,b.result==='victory'?'The enemy corps has broken.':b.result==='defeat'?'Your corps can no longer fight.':'Both corps have broken.');}
}

export function shotAccuracy(u,v){const s=CLASSES[u.kind],range=Math.min(1,distance(u,v)/Math.max(1,s.range));return clamp((u.kind==='light'?.9:isGun(u)?.77:.81)-range*.28-(u.moving?.18:0)-(v.moving?.1:0)-(v.formation==='open'?.09:0),.2,.95);}
export function reinforce(b,{kind,team,point,owner=null,ownerName='Game Master',ai=false,nation='france'}){
 if(!validNation(nation)||!Object.hasOwn(CLASSES,kind)||kind==='commander'||![0,1].includes(team)||!point||!Number.isFinite(point.x)||!Number.isFinite(point.y)||point.x<2||point.y<2||point.x>FIELD.width-2||point.y>FIELD.height-2)throw new Error('Invalid reinforcement.');
 if(b.units.length>=120)throw new Error('Battlefield limit: 120 regiments.');
 const u=createBattle([kind],[],b.seed,b.mapId).units[0];u.id=Math.max(-1,...b.units.map(u=>u.id))+1;Object.assign(u,{team,x:point.x,y:point.y,angle:team?Math.PI:0,owner,ownerName,ai,nation,deploy:0});b.units.push(u);log(b,CLASSES[kind].name+' reinforcements arrive for '+(team?'Red':'Blue')+'.');return u;
}

export function createCommander(team,x,y,owner=null,name='Commander'){
 const s=CLASSES.commander;return {id:team?-2:-1,kind:'commander',team,x,y,owner,ownerName:name,angle:team?Math.PI:0,hp:s.hp,morale:s.morale,stamina:100,ammo:0,formation:'line',columns:5,width:1,spacing:1,order:'hold',destination:null,target:null,fireAtWill:false,reload:0,deploy:0,deployRequired:0,meleeTimer:0,chargeCooldown:0,abilityCooldown:0,moving:false,routed:false,escaped:false,ai:false,lastShot:-99,lastMelee:-99,facing:null,harassed:{}};
}
