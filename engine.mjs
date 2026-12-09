import {isFoot,roster,discharge,injure,location,worldPoint,matchOpponents,pack,unpack,pacing,replenish,treat,trackFormation,soldierStamina,isParrying,mask,isIndividual,vitality} from './infantry.mjs';
import {staffedGuns,readyGuns,crewLosses,crewState} from './artillery.mjs';
import {engaged,moralePressure,shareRout,separateFronts} from './cohesion.mjs';
import {ABILITIES,STOCK} from './abilities.mjs';
import {nationId,validNation} from './nations.mjs';
import {CLASSES,DEFAULT_ARMY,terrainAt,FIELD,MAPS,terrainOnMap,establishment,buildingsFor,heightOnMap} from './data.mjs';
import {inFireArc,turnToward,formationFootprint,contactDistance,contactPadding} from './tactics.mjs';
export const commandersOf=b=>b.playerCommanders??b.commanders;
export const allUnits=b=>[...b.units,...commandersOf(b)];
export const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
// Preserve roster order on ties without sorting a whole enemy list for one target.
function nearestUnit(u,units,accept=null,range=Infinity){
 let nearest=null,best=range;
 for(const v of units){const d=distance(u,v);if(d>range||(nearest&&d>=best))continue;if(accept&&!accept(v,d))continue;nearest=v;best=d;}
 return nearest;
}
export const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export const isGun=u=>['field','heavy','howitzer'].includes(u.kind);
export const isWagon=u=>['ammo','medical'].includes(u.kind);
export const active=u=>u.hp>0&&!u.routed&&!u.escaped&&(!isGun(u)||staffedGuns(u)>0);
export const inCommand=(b,u)=>(b.playerCommanders??b.commanders.map((c,team)=>({...c,team}))).some(c=>c.hp>0&&!c.routed&&c.team===u.team&&distance(u,c)<=9);
export function createBattle(army=DEFAULT_ARMY,enemy=DEFAULT_ARMY,seed=42,mapId='hills',nations=['france','britain']){
 let id=0;const units=[];
 for(const [team,list] of [[0,army],[1,enemy]])list.forEach((kind,i)=>{
  const s=CLASSES[kind],rear=s.category==='support',cav=s.category==='cavalry';
  units.push({id:id++,kind,team,nation:nationId(nations[team]),x:team?FIELD.width-(rear?12:cav?27:31):(rear?12:cav?27:31),y:16+(i%5)*(FIELD.height-32)/4,angle:team?Math.PI:0,hp:s.hp,morale:s.morale,stamina:100,ammo:s.ammo,stock:STOCK[kind]??0,grenades:kind==='grenadier'?3:0,combatMode:s.ranged?'ranged':'melee',running:false,skirmish:false,formation:kind==='light'?'open':'line',order:'hold',destination:null,target:null,fireAtWill:true,reload:1+i*.27,meleeTimer:0,chargeCooldown:0,abilityCooldown:0,deploy:0,moving:false,marked:null,harassed:{},lastHeal:-20,lastSupply:-20,supportTimer:0,volley:false,chargeReady:false,deployRequired:isGun({kind})?{field:4,heavy:8,howitzer:6}[kind]:0});
 });
 for(const u of units){u.routed=false;u.escaped=false;u.fireMode='volley';u.width=1;u.spacing=1;u.ai=u.team===1;u.lastShot=-99;u.lastMelee=-99;u.facing=null;}
 return {units,pace:'historical',mapId:Object.hasOwn(MAPS,mapId)?mapId:'hills',projectiles:[],corpses:[],misses:0,buildings:buildingsFor(mapId),time:0,phase:'deployment',speed:1,paused:false,result:null,seed,generation:seed,effectSerial:0,field:FIELD,commanders:[Object.assign(createCommander(0,22,FIELD.height/2),{nation:nationId(nations[0])}),Object.assign(createCommander(1,FIELD.width-22,FIELD.height/2),{nation:nationId(nations[1])})],effects:[],events:[{time:0,text:'Arrange your corps, then begin the battle.'}],kills:[0,0],shots:0};
}
function random(b){b.seed=(1664525*b.seed+1013904223)>>>0;return b.seed/4294967296;}
export function log(b,text){b.events.unshift({time:b.time,text});b.events.length=Math.min(35,b.events.length);}
export function issue(b,ids,order,point=null,target=null,team=0,owner=null){
 const list=allUnits(b).filter(u=>ids.includes(u.id)&&u.team===team&&(owner===null||u.owner===owner)&&active(u));
 const spacing=Math.min(Math.max(20,...list.map(v=>formationFootprint(v).halfWidth*2+3)),(FIELD.height-4)/Math.max(1,list.length-1)),centerY=clamp(point?.y??FIELD.height/2,2+(list.length-1)*spacing/2,FIELD.height-2-(list.length-1)*spacing/2);list.forEach((u,i)=>{u.order=order;u.target=target;u.destination=point?{x:clamp(point.x,2,FIELD.width-2),y:clamp(centerY+(i-(list.length-1)/2)*spacing,2,FIELD.height-2)}:null;if(order==='retreat'){u.routed=true;u.morale=0;log(b,CLASSES[u.kind].name+' withdraws.');}if(order==='hold'){u.moving=false;u.destination=null;}});
}
export function abilityStatus(b,u){
 const a=ABILITIES[u.kind];if(!a)return {disabled:true,reason:'No active ability'};
 let reason=b.phase!=='battle'?'Available during battle':!active(u)?'Unit cannot fight':u.abilityCooldown>0?Math.ceil(u.abilityCooldown)+'s cooldown':null;
 const enemies=allUnits(b).filter(v=>v.team!==u.team&&v.hp>0&&!v.escaped&&distance(u,v)<=(a.range??0)&&inFireArc(u,v)).sort((v,w)=>distance(u,v)-distance(u,w));
 const allies=allUnits(b).filter(v=>v!==u&&v.team===u.team&&active(v)&&distance(u,v)<=(a.range??0));
 let eligible=allies;
 if(u.kind==='medical')eligible=allies.filter(v=>!isWagon(v)&&!isGun(v)&&treatable(v)>0&&b.time-(v.lastHeal??-20)>=20).sort((v,w)=>v.hp/CLASSES[v.kind].hp-w.hp/CLASSES[w.kind].hp);
 if(u.kind==='ammo')eligible=allies.filter(v=>CLASSES[v.kind].ranged&&v.ammo<CLASSES[v.kind].ammo&&b.time-(v.lastSupply??-20)>=20).sort((v,w)=>v.ammo/CLASSES[v.kind].ammo-w.ammo/CLASSES[w.kind].ammo);
 if(!reason){if(['line','heavy','howitzer'].includes(u.kind)&&u.combatMode==='melee')reason='Switch to ranged mode';else if(u.kind==='line'&&u.volley||['heavy','howitzer'].includes(u.kind)&&u.powerShot)reason='Next shot armed';
 else if(u.kind==='grenadier'&&u.grenades<=0)reason='No grenades left';else if(['grenadier','field'].includes(u.kind)&&!enemies.length)reason='No enemy in ability cone';
 else if(u.kind==='guard'&&!allies.some(v=>v.morale<CLASSES[v.kind].morale))reason='Nearby allies have full morale';
 else if(isWagon(u)&&(u.stock<=0||!eligible.length))reason=u.stock<=0?'Wagon stock exhausted':'No eligible ally within 12';
 else if(isGun(u)&&(u.moving||u.deploy<u.deployRequired||u.reload>0||u.ammo<=0||staffedGuns(u)<=0))reason='Load and deploy battery first';
 else if(isGun(u)&&readyGuns(u,b.time)<=0)reason='Wait for gun crews to reach their stations';
 else if(['hussar','cuirassier','lancer'].includes(u.kind)&&u.stamina<15)reason='Needs 15 stamina';
 else if(u.kind==='carabiner'&&(u.ammo<=0||u.combatMode==='melee'))reason='Needs ammo and ranged mode';}
 return {disabled:!!reason,reason,enemy:enemies[0],enemies,allies,eligible};
}
export function ability(b,u){
 const state=abilityStatus(b,u),a=ABILITIES[u.kind];if(state.disabled)return false;
 if(u.kind==='light'){u.skirmish=!u.skirmish;if(u.skirmish){u.formation='open';u.combatMode='ranged';u.fireAtWill=true;}log(b,'Skirmish '+(u.skirmish?'enabled.':'disabled.'));return true;}
 if(u.kind==='line'){u.volley=true;return true;}
 if(u.kind==='grenadier'){const v=state.enemy,duration=.9;u.grenades--;b.projectiles.push({id:(b.projectileSerial=(b.projectileSerial??0)+1),source:u.id,target:v.id,x:u.x,y:u.y,x2:v.x,y2:v.y,remaining:duration,duration,power:22,morale:16,hit:true,kind:'grenade'});b.effects.push({id:++b.effectSerial,type:'grenade',source:u.id,x:u.x,y:u.y,x2:v.x,y2:v.y,ttl:duration});}
 else if(u.kind==='guard')state.allies.filter(v=>v.morale<CLASSES[v.kind].morale).sort((v,w)=>v.morale/CLASSES[v.kind].morale-w.morale/CLASSES[w.kind].morale).slice(0,2).forEach(v=>v.morale=Math.min(CLASSES[v.kind].morale,v.morale+10));
 else if(['hussar','cuirassier','lancer'].includes(u.kind)){u.specialUntil=b.time+10;u.stamina-=15;}
 else if(u.kind==='carabiner')u.specialUntil=b.time+12;
 else if(u.kind==='field'){const guns=readyGuns(u,b.time);state.enemies.slice(0,3).forEach(v=>damage(b,u,v,20*guns/6,12*guns/6,'canister'));u.ammo--;u.reload=CLASSES[u.kind].reload;b.effects.push({id:++b.effectSerial,type:'cannon',count:guns,source:u.id,x:u.x,y:u.y,x2:state.enemy.x,y2:state.enemy.y,ttl:.6});}
 else if(['heavy','howitzer'].includes(u.kind))u.powerShot=true;
 else if(isWagon(u)){const v=state.eligible[0],amount=restoreSupply(u,v,b.time,u.kind==='ammo'?75:24);u.stock-=amount;u.supportTimer=20;log(b,a.name+' restores '+amount+(u.kind==='ammo'?' ammunition.':' HP.'));b.effects.push({id:++b.effectSerial,type:'rally',x:v.x,y:v.y,ttl:1});}
 u.abilityCooldown=a.cooldown;u.lastAbility=b.time;b.effects.push({id:++b.effectSerial,type:'rally',x:u.x,y:u.y,ttl:1});return true;
}
function treatable(v){return v.manpower===undefined?CLASSES[v.kind].hp-v.hp:roster(v).trauma.reduce((sum,n)=>sum+n,0)/4;}
function restoreSupply(w,v,time,limit){
 const available=Math.min(limit,w.stock);
 if(w.kind==='medical'){v.lastHeal=time;return treat(v,available);}
 v.lastSupply=time;return replenish(v,available);
}
export function damage(b,a,v,hp,morale,type='melee',named=null){
 if(v.hp<=0)return;
 v.underFireUntil=b.time+20;
 const s=CLASSES[v.kind];let m=1;
 if(type==='shot'&&terrainOnMap(v.x,v.y,b.mapId)==='forest')m*=.75;
 if(type==='shot'&&terrainOnMap(v.x,v.y,b.mapId)==='fort')m*=.8;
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
 const budget=Math.max(0,Math.round(hp*m*(1-s.armor)));
 const prior=v.hp;
 if(isIndividual(v)){
  // A legacy scenario may explicitly reset a regiment to full strength.
  if(v.hp===s.hp&&v.manpower!==undefined&&v.manpower<establishment(v.kind)){
   for(const key of ['manpower','files','wounds','trauma','reforms','bearer'])delete v[key];
  }
  const r=roster(v),impacts=named?(s.armor>0?named.filter(()=>random(b)>=s.armor):named):[];
  if(!named&&budget){
   const pool=r.ids.slice();let points=budget*4;
   while(points>0&&pool.length){const index=Math.floor(random(b)*pool.length),id=pool[index];
    const tail=pool.pop();if(index<pool.length)pool[index]=tail;
    const severity=Math.min(points,vitality(v)-r.trauma[id]);
    impacts.push([id,severity]);points-=severity;
   }
  }
  if(impacts.length)v.reaction={at:b.time,bits:mask(impacts.map(([id])=>id))};
  for(const c of injure(v,impacts,b.time))b.corpses.push({id:(b.corpseSerial=(b.corpseSerial??0)+1),source:v.id,soldier:c.id,kind:v.kind,team:v.team,nation:v.nation,x:c.x,y:c.y,angle:-v.angle,born:b.time});
 }else{
  const lost=isGun(v)?0:Math.min(12,Math.ceil(establishment(v.kind)*Math.min(v.hp,budget)/s.hp));
  for(let i=0;i<lost;i++){const n=(b.effectSerial+i)*2.399,radius=formationFootprint(v).halfWidth*.8;b.corpses.push({id:(b.corpseSerial=(b.corpseSerial??0)+1),kind:v.kind,team:v.team,nation:v.nation,x:v.x-Math.sin(v.angle)*Math.cos(n)*radius+Math.cos(v.angle)*Math.sin(n),y:v.y+Math.cos(v.angle)*Math.cos(n)*radius+Math.sin(v.angle)*Math.sin(n),angle:n,born:b.time});}
  if(isGun(v))crewState(v);
  v.hp=Math.max(0,v.hp-budget);
  if(isGun(v))for(const c of crewLosses(v,budget,b.time))b.corpses.push({id:(b.corpseSerial=(b.corpseSerial??0)+1),source:v.id,soldier:c.id,role:'crew',kind:'line',team:v.team,nation:v.nation,x:c.x,y:c.y,angle:-v.angle,born:b.time});
 }
 if(b.corpses.length>500)b.corpses.splice(0,b.corpses.length-500);
 const dealt=prior-v.hp;
 if(isFoot(v)&&named){const bearing=Math.atan2(a.y-v.y,a.x-v.x)-v.angle;mm*=(Math.cos(bearing)<.25?1.25:1)*(1+Math.min(.3,(v.reforms?.length??0)/160))*(v.ammo<5?1.15:1);}
 v.morale=Math.max(0,v.morale-(morale+dealt*.22)*mm);
 b.effects.push({id:++b.effectSerial,type:'hit',x:v.x,y:v.y,value:dealt,ttl:.85});
 if(v.routed){v.shaken=(v.shaken??0)+dealt;if(v.shaken>25){v.shattered=true;v.escaped=true;log(b,s.name+' has shattered.');}}
 if(v.hp<=0){b.kills[a.team]++;log(b,s.name+' '+(v.team?'enemy':'friendly')+' destroyed.');b.units.filter(n=>n.team===v.team&&active(n)&&distance(n,v)<7).forEach(n=>n.morale=Math.max(0,n.morale-5));}
 else if(v.morale<=0&&!v.routed){v.routed=true;v.routTime=b.time;v.order='retreat';log(b,s.name+' '+(v.team?'enemy':'friendly')+' is routing.');}
 // Prototype: ordinary charges break under heavy incoming fire; armored Momentum persists to 25 HP.
 if(type==='shot'&&v.order==='charge'&&v.hp<(v.kind==='cuirassier'?25:s.hp*.4)){v.order='attack';v.chargeReady=false;}
}
export function canShoot(b,u,v){
 const s=CLASSES[u.kind];
 if(u.combatMode==='melee'||!s.ranged||u.ammo<=0||u.reload>0)return false;
 const d=distance(u,v);
 if(d>s.range||(u.kind==='howitzer'&&d<5)||!inFireArc(u,v))return false;
 if(u.moving&&!['light','cuirassier','carabiner'].includes(u.kind))return false;
 if(isGun(u)&&(u.moving||u.deploy<u.deployRequired||readyGuns(u,b.time)<=0))return false;
 if(u.kind!=='howitzer'){const sourceHeight=heightOnMap(u.x,u.y,b.mapId),targetHeight=heightOnMap(v.x,v.y,b.mapId);for(let t=.15;t<.9;t+=.15)if(heightOnMap(u.x+(v.x-u.x)*t,u.y+(v.y-u.y)*t,b.mapId)>sourceHeight*(1-t)+targetHeight*t+1.6)return false;}
 // Infantry and direct-fire guns cannot fire through friendly formations.
 if(u.kind!=='howitzer'){
  const dx=v.x-u.x,dy=v.y-u.y,len=dx*dx+dy*dy;
  if(b.units.some(n=>n!==u&&n.team===u.team&&active(n)&&(()=>{const t=((n.x-u.x)*dx+(n.y-u.y)*dy)/len;return t>.08&&t<.92&&Math.hypot(n.x-u.x-t*dx,n.y-u.y-t*dy)<Math.min(4,formationFootprint(n).halfWidth*.45);})()))return false;
 }
 return true;
}
function fireMuskets(b,u,v){
 const pace=pacing(b),baseCycle=isFoot(u)?pace.reload*(CLASSES[u.kind].reload/18):CLASSES[u.kind].reload*pace.reload/28;
 const cycle=baseCycle*(u.stamina<25?1.2:1)*(u.kind==='carabiner'&&u.specialUntil>b.time?.65:1);
 const event=discharge(u,v,b.time,cycle);if(!event)return;
 v.underFireUntil=b.time+cycle;
 if(u.volley){u.disciplinedUntil=b.time+.4;u.volley=false;u.abilityCooldown=20;}
 const own=roster(u);const chance=shotAccuracy(u,v)*pace.attrition*(u.disciplinedUntil>b.time?1.25:1)*(u.stamina<25?.75:1);
 const targets=isIndividual(v)?roster(v).ids:null,impacts=[];let hits=0;
 const terrain=terrainOnMap(v.x,v.y,b.mapId);
 const cover=(terrain==='forest'?.75:terrain==='fort'?.8:terrain==='ridge'?.9:1)*(b.buildings?.some(h=>distance(h,v)<5)?.8:1);
 for(const id of event.ids)if(random(b)<chance*cover*(soldierStamina(u,own,id,b.time)<25?.8:1)){
  hits++;if(targets?.length)impacts.push([targets[Math.floor(random(b)*targets.length)],random(b)<.72?2:1]);
 }
 let harassment=0;if(u.kind==='carabiner'&&b.time-(u.harassed[v.id]??-8)>=8){harassment=4;u.harassed[v.id]=b.time;}
 const flight=Math.max(.18,distance(u,v)/85);
 b.projectiles.push({id:(b.projectileSerial=(b.projectileSerial??0)+1),kind:u.kind,muskets:true,source:u.id,target:v.id,x:u.x,y:u.y,x2:v.x,y2:v.y,remaining:flight,duration:flight,hit:hits>0,power:hits*.55,morale:hits*.12+harassment,impacts});
 b.effects.push({id:++b.effectSerial,type:'shot',source:u.id,x:u.x,y:u.y,x2:v.x,y2:v.y,at:b.time,bits:event.bits,count:event.ids.length,ttl:.8});
 b.misses+=event.ids.length-hits;b.shots++;u.stamina=Math.max(0,u.stamina-event.ids.length*.004);
}
function shoot(b,u,v){if(isIndividual(u))return fireMuskets(b,u,v);u.lastShot=b.time;
 const s=CLASSES[u.kind],guns=isGun(u)?readyGuns(u,b.time):0;let power=s.ranged*(isGun(u)?guns/6:1)*(u.fireMode==='section'?.5:1)*(u.moving?.75:1)*(u.stamina<25?.75:1),extra=0;
 if(u.volley&&!u.moving){power*=1.25;u.volley=false;u.abilityCooldown=20;}
 if(u.kind==='heavy'){extra=15;if(isGun(v)&&v.deploy>=v.deployRequired)power*=1.25;}
 if(u.kind==='howitzer')extra=10;
 if(u.kind==='carabiner'&&b.time-(u.harassed[v.id]??-8)>=8){extra+=4;u.harassed[v.id]=b.time;}
 const empowered=!!u.powerShot;if(empowered){power*=1.5;u.powerShot=false;}const chance=shotAccuracy(u,v),hit=random(b)<chance;
 const ex=v.x+(hit?0:(random(b)-.5)*10),ey=v.y+(hit?0:(random(b)-.5)*10);
 const flight=Math.max(.18,Math.min(2.5,distance(u,v)/(isGun(u)?32:85)));
 b.projectiles??=[];b.projectiles.push({id:(b.projectileSerial=(b.projectileSerial??0)+1),source:u.id,target:v.id,x:u.x,y:u.y,x2:ex,y2:ey,remaining:flight,duration:flight,power,morale:(5+extra)*(isGun(u)?guns/6:1),hit,kind:u.kind,empowered});
 if(!hit)b.misses=(b.misses??0)+1;u.ammo--;u.reload=s.reload*(isGun(u)?18/Math.max(2,u.crew?.manpower??18):1)*(u.fireMode==='section'?.5:1)*(u.kind==='carabiner'&&u.specialUntil>b.time?.65:1);b.shots++;
 b.effects.push({id:++b.effectSerial,source:u.id,type:isGun(u)?'cannon':'shot',...(isGun(u)?{count:guns}:{}),x:u.x,y:u.y,x2:ex,y2:ey,hit,duration:flight,ttl:Math.max(.5,flight),indirect:u.kind==='howitzer'});

}
function support(b,u,dt){
 u.supportTimer=Math.max(0,u.supportTimer-dt);if(u.stock<=0||u.supportTimer>0)return;
 const allies=b.units.filter(v=>v!==u&&v.team===u.team&&active(v)&&distance(u,v)<=8);
 let v,amount;
 if(u.kind==='ammo'){v=allies.filter(v=>!isWagon(v)&&CLASSES[v.kind].ammo>v.ammo&&b.time-v.lastSupply>=20).sort((a,c)=>a.ammo-c.ammo)[0];if(v){amount=restoreSupply(u,v,b.time,50);}}
 else{v=allies.filter(v=>CLASSES[v.kind].category!=='support'&&treatable(v)>0&&b.time-v.lastHeal>=20).sort((a,c)=>a.hp-c.hp)[0];if(v){amount=restoreSupply(u,v,b.time,12);}}
 if(v){u.stock-=amount;u.supportTimer=20;b.effects.push({id:++b.effectSerial,type:'rally',x:v.x,y:v.y,ttl:1});log(b,CLASSES[u.kind].name+' restores '+amount+(u.kind==='ammo'?' shots.':' HP.'));}
}
function move(u,p,dt,speed=1,mapId='hills'){
 const d=distance(u,p);if(d<.18){u.moving=false;return true;}
 const s=CLASSES[u.kind],terrain=terrainOnMap(u.x,u.y,mapId),terrainMod=terrain==='forest'?.65:terrain==='mud'?.5:terrain==='water'?.3:terrain==='farm'?.8:terrain==='road'?1.15:1;
 let pace=s.speed*.2*terrainMod*speed*(u.running&&u.stamina>10?1.5:1)*(u.kind==='hussar'&&u.specialUntil>0?1.3:1)*(u.stamina<10?.55:u.stamina<25?.75:1)*(u.formation==='column'?1.2:u.formation==='square'?.55:u.formation==='open'?1.1:1);
 if(u.kind==='light'&&u.order==='attack'&&!u.skirmish)pace*=.5;
 const obstacle=buildingsFor(mapId).find(h=>{const dx=p.x-u.x,dy=p.y-u.y,len=dx*dx+dy*dy,t=clamp(((h.x-u.x)*dx+(h.y-u.y)*dy)/Math.max(.001,len),0,1);return t>0&&t<1&&Math.abs(u.x+t*dx-h.x)<h.rx+1&&Math.abs(u.y+t*dy-h.y)<h.ry+1;});
 if(obstacle&&distance(u,obstacle)<10){p={x:obstacle.x+(u.x<obstacle.x?-1:1)*(obstacle.rx+2.5),y:obstacle.y+(p.y<obstacle.y?-1:1)*(obstacle.ry+2.5)};}
 const step=Math.min(d,pace*dt);const travel=Math.atan2(p.y-u.y,p.x-u.x);if(!u.keepFacing)turnToward(u,travel,dt);u.actualSpeed=step/Math.max(.001,dt);u.distanceTravelled=(u.distanceTravelled??0)+step;u.x+=Math.cos(travel)*step;u.y+=Math.sin(travel)*step;u.moving=true;return false;
}
function settleBouts(b){
 for(const a of allUnits(b)){
  const bout=a.bout;if(!bout||bout.resolved||b.time<bout.at+.34)continue;
  bout.resolved=true;const v=allUnits(b).find(u=>u.id===bout.target);
  if(!active(a)||a.order==='move'||!v||!active(v))continue;
  const own=roster(a),enemy=roster(v),pairs=unpack(bout.pairs),impacts=[];
  for(let i=0;i<pairs.length;i+=2){
   const id=pairs[i],other=pairs[i+1];
   if(own.slot[id]<0||enemy.slot[other]<0)continue;
   if(distance(worldPoint(a,location(own,id,b.time)),worldPoint(v,location(enemy,other,b.time)))>(isFoot(a)?isFoot(v)?1.12:1.5:1.8))continue;
   if(isParrying(other,bout.at)&&soldierStamina(v,enemy,other,b.time)>18)continue;
   if(random(b)<Math.sqrt(pacing(b).attrition)*.8*(bout.charge?3.2:1.8)*(bout.power??1)*(soldierStamina(a,own,id,b.time)<25?.6:1))
    impacts.push([other,random(b)<.55?2:1]);
  }
  if(impacts.length){damage(b,a,v,0,impacts.length*.14,bout.charge?'charge':'melee',impacts);if(bout.charge)a.morale=Math.min(CLASSES[a.kind].morale,a.morale+1);}
 }
}
function ai(b,u,enemies){
 if(!enemies.length)return;
 if(isWagon(u)){
  const allies=b.units.filter(v=>v.team===u.team&&active(v)&&!isWagon(v));
  const v=allies.sort((a,c)=>(u.kind==='medical'?a.hp/CLASSES[a.kind].hp:a.ammo/Math.max(1,CLASSES[a.kind].ammo))-(u.kind==='medical'?c.hp/CLASSES[c.kind].hp:c.ammo/Math.max(1,CLASSES[c.kind].ammo)))[0];
  if(v){u.destination={x:clamp(v.x+(u.team?3:-3),3,FIELD.width-3),y:v.y};u.order='move';}return;
 }
 let target=nearestUnit(u,enemies);
 if(CLASSES[u.kind].category==='cavalry')target=nearestUnit(u,enemies,(v,d)=>isGun(v)&&d<18,18)??target;
 u.target=target.id;u.order=CLASSES[u.kind].category==='cavalry'&&distance(u,target)<(u.kind==='cuirassier'?20:12)&&u.chargeCooldown<=0?'charge':'attack';
 if(u.kind==='guard')ability(b,u);
 if(u.kind==='line'&&!u.moving&&u.abilityCooldown<=0)u.volley=true;
 if(u.kind==='field')ability(b,u);
}
export function stepBattle(b,dt){
 if(b.phase!=='battle'||b.paused||b.result)return;
 dt=clamp(dt,0,.1)*b.speed;b.time+=dt;
 for(const u of allUnits(b))if(isIndividual(u)&&u.hp>0)trackFormation(u,b.time);
 settleBouts(b);
 b.projectiles??=[];
 for(const p of b.projectiles){p.remaining-=dt;if(p.remaining<=0){const a=allUnits(b).find(u=>u.id===p.source),v=allUnits(b).find(u=>u.id===p.target);if(p.kind==='grenade'){if(a)allUnits(b).filter(n=>n.team!==a.team&&n.hp>0&&!n.escaped&&distance(n,{x:p.x2,y:p.y2})<=4).slice(0,8).forEach(n=>damage(b,a,n,p.power,p.morale,'splash'));b.effects.push({id:++b.effectSerial,type:'explosion',x:p.x2,y:p.y2,ttl:1.4});}else if(a&&v&&p.hit&&distance(v,{x:p.x2,y:p.y2})<4){const scale=isFoot(v)&&isGun(a)?Math.min(.85,pacing(b).attrition*14):1;damage(b,a,v,p.power*scale,p.morale*scale,'shot',p.muskets&&isIndividual(v)?p.impacts:null);if(p.kind==='howitzer'||p.kind==='field')b.units.filter(n=>n!==v&&n.team!==a.team&&n.hp>0&&distance(n,v)<(p.kind==='howitzer'?(p.empowered?6:3):2)).slice(0,p.kind==='howitzer'?2:1).forEach(n=>damage(b,a,n,p.power*(p.kind==='howitzer'?.5:.25)*(isFoot(n)?Math.min(.85,pacing(b).attrition*14):1),5,'splash'));}b.effects.push({id:++b.effectSerial,type:'impact',x:p.x2,y:p.y2,x2:p.x2,y2:p.y2,ttl:.4});}}
 b.projectiles=b.projectiles.filter(p=>p.remaining>0);
 b.effects.forEach(e=>e.ttl-=dt);b.effects=b.effects.filter(e=>e.ttl>0);
 const currentUnits=allUnits(b);
 for(const u of currentUnits){
  if(u.hp<=0||u.escaped)continue;
  if(u.specialUntil<=b.time)u.specialUntil=0;const s=CLASSES[u.kind];u.reload=Math.max(0,u.reload-dt);u.meleeTimer=Math.max(0,u.meleeTimer-dt);u.chargeCooldown=Math.max(0,u.chargeCooldown-dt);u.abilityCooldown=Math.max(0,u.abilityCooldown-dt);
  if(u.routed&&u.routTime==null)u.routTime=b.time;if(u.morale<=0&&!u.routed){u.routed=true;u.routTime=b.time;}u.wavering=u.morale<s.morale*.35;
  if(u.routed&&!u.shattered&&u.order!=='retreat-manual'&&b.time-(u.routTime??b.time)>8&&inCommand(b,u)&&!allUnits(b).some(e=>e.team!==u.team&&active(e)&&distance(e,u)<18)){u.morale=Math.min(s.morale*.4,u.morale+dt*5);if(u.morale>=s.morale*.35){u.routed=false;u.order='hold';log(b,s.name+' rallies under its commander.');}}
  shareRout(b,u,currentUnits);
  if(isGun(u)&&staffedGuns(u)<=0){u.moving=false;u.destination=null;u.order='hold';continue;}
  if(u.routed){move(u,{x:u.team?FIELD.width+3:-3,y:u.y},dt,1.3);if(u.x<-2||u.x>FIELD.width+2)u.escaped=true;continue;}
  const enemies=allUnits(b).filter(v=>v.team!==u.team&&v.hp>0&&!v.escaped);
  const fighting=enemies.filter(active);
  if(u.ai||(u.team===1&&!b.multiplayer&&u.ai!==false))ai(b,u,fighting);
  let target=allUnits(b).find(v=>v.id===u.target&&v.hp>0&&!v.escaped);
  if(!target&&u.target!==null){u.target=null;u.order='hold';}
  u.moving=false;
  u.aimTarget=nearestUnit(u,enemies,v=>inFireArc(u,v),s.range)?.id??null;
  const nearest=nearestUnit(u,enemies);
  const evading=u.skirmish&&u.kind==='light'&&nearest&&distance(u,nearest)<16&&u.order!=='charge'&&u.order!=='move';if(evading){const d=Math.max(.1,distance(u,nearest));move(u,{x:clamp(u.x+(u.x-nearest.x)/d*8,2,FIELD.width-2),y:clamp(u.y+(u.y-nearest.y)/d*8,2,FIELD.height-2)},dt,1.15,b.mapId);u.angle=Math.atan2(nearest.y-u.y,nearest.x-u.x);}
  if((u.order==='attack'||u.order==='charge')&&!target){target=nearest;u.target=target?.id??null;}
  if(u.order==='move'&&u.destination){if(move(u,u.destination,dt,1,b.mapId)){u.destination=null;u.order='hold';}}if(!u.moving&&u.order==='hold'&&Number.isFinite(u.facing))turnToward(u,u.facing,dt);
  if(!evading&&target&&(u.order==='attack'||u.order==='charge')){
   const d=distance(u,target),stop=u.order==='charge'||u.combatMode==='melee'||!s.ranged||u.ammo<=0?(isIndividual(u)&&isIndividual(target)?Math.max(.35,contactDistance(u,target)+(u.seekingContact?-.15:contactPadding(u,target)+.16)):1.5):Math.max(2,s.range*.85);
   if(u.order==='charge'&&d>3&&u.chargeCooldown<=0)u.chargeReady=true;
   if(d<=stop&&!u.keepFacing)turnToward(u,Math.atan2(target.y-u.y,target.x-u.x),dt);
   if(d>stop){move(u,target,dt,u.order==='charge'?1.6:1,b.mapId);if(u.order==='charge')u.stamina=Math.max(0,u.stamina-dt*1.5);}
   else u.aimTarget=target.id;
  }
  if(u.moving){u.deploy=0;u.stamina=Math.max(0,u.stamina-dt*(u.running?2:.35));}
  else{u.deploy=Math.min(u.deployRequired,u.deploy+dt);const combat=engaged(u,b.time);u.stamina=clamp(u.stamina+dt*(combat?(b.time-(u.lastMelee??-99)<3.2?-.18:-.025):.5),0,100);}
  if(isWagon(u)){support(b,u,dt);continue;}
  const contacts=enemies.filter(v=>distance(u,v)<55&&distance(u,v)<=(isIndividual(u)&&isIndividual(v)?contactDistance(u,v)+.75:Math.max(1.85,Math.min(5,formationFootprint(u).halfDepth+formationFootprint(v).halfDepth+1)))).sort((a,c)=>distance(u,a)-distance(u,c));
  let meleeTarget=contacts[0]??null,contactPairs=null;
  if(isIndividual(u)&&u.meleeTimer<=0){
   for(const candidate of contacts){
    if(!isIndividual(candidate)){meleeTarget=candidate;break;}
    const pairs=matchOpponents(u,candidate,b.time);
    if(pairs.length){meleeTarget=candidate;contactPairs=pairs;break;}
   }
  }
  if(meleeTarget&&s.melee&&u.meleeTimer<=0){
   const charge=u.order==='charge'&&u.chargeReady&&u.chargeCooldown<=0;
   let power=charge?s.charge:s.melee,extra=0;
   const incoming=Math.atan2(u.y-meleeTarget.y,u.x-meleeTarget.x),angle=Math.abs(Math.atan2(Math.sin(incoming-meleeTarget.angle),Math.cos(incoming-meleeTarget.angle)));
   const flank=angle>Math.PI/3;
   if(charge){if(['hussar','cuirassier','lancer'].includes(u.kind)&&u.specialUntil>b.time)power*=u.kind==='hussar'?1.25:1.35;power*=angle>2*Math.PI/3?2:flank?1.5:1;u.stamina=Math.max(0,u.stamina-10);u.chargeCooldown=10;u.chargeReady=false;if(u.kind==='cuirassier')extra+=12;if(u.kind==='grenadier'&&u.abilityCooldown<=0){extra+=12;u.abilityCooldown=15;u.chargeCooldown=15;}if(u.kind==='lancer'&&u.abilityCooldown<=0){power*=1.25;u.abilityCooldown=15;u.chargeCooldown=15;}}
   if(u.kind==='hussar'&&flank){extra+=15;u.marked=meleeTarget.id;}
   if(u.stamina<25)power*=.75;
   u.target=meleeTarget.id;turnToward(u,Math.atan2(meleeTarget.y-u.y,meleeTarget.x-u.x),dt);
   if(isIndividual(u)&&isIndividual(meleeTarget)){
    const pairs=contactPairs??matchOpponents(u,meleeTarget,b.time);
    if(pairs.length){u.bout={at:b.time,target:meleeTarget.id,pairs:pack(pairs),charge,power:power/Math.max(1,s.melee)};meleeTarget.parry={at:b.time,source:u.id,pairs:u.bout.pairs};u.lastMelee=b.time;}
    u.seekingContact=!pairs.length;u.meleeTimer=pairs.length?2.6:.3;
   }else{u.lastMelee=b.time;const scale=isFoot(meleeTarget)?Math.min(1,.25+pacing(b).attrition*6):1;
    damage(b,u,meleeTarget,power*scale,(5+extra)*scale,charge?'charge':'melee');u.meleeTimer=2;}
   u.stamina=Math.max(0,u.stamina-.5);
  }
  else if(!meleeTarget&&u.fireAtWill&&u.order!=='charge'&&u.reload<=0){
   const candidate=target&&canShoot(b,u,target)?target:nearestUnit(u,enemies,v=>canShoot(b,u,v));
   if(candidate){shoot(b,u,candidate);}
  }
  moralePressure(b,u,dt,currentUnits);
  // Command presence supports recovery after withdrawal.
  if(isFoot(u)&&u.reforms?.length&&!u.reforms.some(m=>m[4]>b.time))delete u.reforms;
  if(u.morale>0&&!u.routed&&u.morale<s.morale&&inCommand(b,u)&&(!nearest||distance(u,nearest)>Math.max(18,CLASSES[u.kind].range)))u.morale=Math.min(s.morale,u.morale+dt*.2);
 }
 separateFronts(currentUnits,dt);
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
 const s=CLASSES.commander;return {id:team?-2:-1,kind:'commander',team,x,y,owner,ownerName:name,angle:team?Math.PI:0,hp:s.hp,morale:s.morale,stamina:100,ammo:s.ammo,combatMode:'melee',running:false,formation:'line',columns:5,width:1,spacing:1,order:'hold',destination:null,target:null,fireAtWill:false,reload:0,deploy:0,deployRequired:0,meleeTimer:0,chargeCooldown:0,abilityCooldown:0,moving:false,routed:false,escaped:false,ai:false,lastShot:-99,lastMelee:-99,facing:null,harassed:{}};
}
