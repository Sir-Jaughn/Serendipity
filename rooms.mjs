import {validPace,isFoot} from './dist/infantry.mjs';
import {authority,abandon,deploymentReady,lobby,expire,DISCONNECT_GRACE_MS} from './lifecycle.mjs';
import {validDeployment} from './dist/deployment.mjs';
import {validNation,nationId} from './dist/nations.mjs';
import {randomBytes} from 'node:crypto';
import {CLASSES,DEFAULT_ARMY,composition,TYPES,FIELD,insideField,deploymentBounds,MAPS} from './dist/data.mjs';
import {validShape,distributeFrontage} from './dist/tactics.mjs';
import {createBattle,stepBattle,issue,ability,active,isWagon,clamp,log,reinforce,allUnits,commandersOf,createCommander} from './dist/engine.mjs';

const fail=message=>{throw new Error(message);};
const finitePoint=insideField;
export function validateCorps(blocks,army){
 if(!Array.isArray(blocks)||blocks.length!==3||blocks.some(k=>!Object.hasOwn(TYPES,k)))return false;
 const slots=composition(blocks);
 return Array.isArray(army)&&army.length===slots.length&&army.every((k,i)=>Object.hasOwn(CLASSES,k)&&k!=='commander'&&CLASSES[k].category===slots[i].destination)&&army.some(k=>!isWagon({kind:k}));
}
export function createMatch(players,mapId='hills'){
 const teams=[0,1].map(t=>players.filter(p=>p.team===t));
 const b=createBattle(teams[0].flatMap(p=>p.army),teams[1].flatMap(p=>p.army),42,mapId);b.multiplayer=true;b.playerCommanders=[];
 for(const team of [0,1]){
  const teamUnits=b.units.filter(u=>u.team===team);let index=0;
  teams[team].forEach((p,lane)=>{
   const laneHeight=(FIELD.height-12)/teams[team].length,top=6+lane*laneHeight;
   p.army.forEach((kind,i)=>{const u=teamUnits[index++];u.ai=false;u.nation=nationId(p.nation);u.owner=p.id;u.ownerName=p.name;u.corpsNumber=i+1;u.y=top+laneHeight*((i%2)+.5)/2;const west=isGunKind(kind)?14:isWagon({kind})?10:FIELD.deployment-6-Math.floor(i/2)*7;u.x=team?FIELD.width-west:west;});
   const c=createCommander(team,team?FIELD.width-20:20,top+laneHeight/2,p.id,p.name);c.nation=nationId(p.nation);c.id=-10-b.playerCommanders.length;b.playerCommanders.push(c);
  });
 }
 b.events=[{time:0,text:'All commanders: deploy in your team zone, then mark deployment ready.'}];return b;
}
const isGunKind=k=>['field','heavy','howitzer'].includes(k);

export class RoomManager{
 constructor({now=()=>Date.now(),maxRooms=100,graceMs=DISCONNECT_GRACE_MS}={}){this.rooms=new Map();this.now=now;this.maxRooms=maxRooms;this.graceMs=graceMs;}
 create(name){if(this.rooms.size>=this.maxRooms)fail('Server is full. Try again later.');let code;do{code=randomBytes(4).toString('hex').slice(0,6).toUpperCase();}while(this.rooms.has(code));const room={code,players:[],host:null,phase:'lobby',mapId:'hills',pace:'historical',gmEnabled:false,gmId:null,aiTakeover:true,battle:null,updated:this.now(),revision:0};this.rooms.set(code,room);const player=this.join(code,name);return {room,player};}
 join(code,name){const r=this.get(code);if(r.phase!=='lobby')fail('This match has already started.');if(r.players.filter(v=>v.team!==null).length>=8||r.players.length>=9)fail('Room is full (8 players).');const count=t=>r.players.filter(p=>p.team===t).length;const team=count(0)<=count(1)?0:1;const p={id:randomBytes(12).toString('hex'),token:randomBytes(24).toString('hex'),name:this.cleanName(name),team,nation:team?'britain':'france',blocks:['infantry','cavalry','support'],army:[...DEFAULT_ARMY],ready:false,deployed:false,connected:true,lastSeen:this.now()};r.players.push(p);r.host??=p.id;r.updated=this.now();r.revision++;return p;}
 cleanName(name){const n=typeof name==='string'?name.trim().slice(0,24):'';return n||'Commander';}
 get(code){if(typeof code!=='string'||!/^[A-F0-9]{6}$/i.test(code))fail('Enter a six-character room code.');const r=this.rooms.get(code.toUpperCase());if(!r)fail('Room not found.');return r;}
 resume(code,token){if(typeof token!=='string'||!(/^[a-f0-9]{48}$/).test(token))fail('This seat could not be restored: invalid or revoked token.');const r=this.get(code),p=r.players.find(p=>!p.departed&&p.token===token);if(!p)fail('This seat could not be restored.');p.connected=true;p.lastSeen=this.now();if(p.abandoned){p.abandoned=false;if(r.battle)allUnits(r.battle).filter(u=>u.owner===p.id&&u.abandonedAI).forEach(u=>{u.ai=false;u.abandonedAI=false;});}authority(r);r.updated=this.now();r.revision++;return {room:r,player:p};}
 disconnect(r,p){if(p.departed)return;p.connected=false;p.lastSeen=this.now();if(r.phase==='lobby')p.ready=false;authority(r);r.updated=this.now();r.revision++;}
 leave(r,p){abandon(r,p,{revoke:true});if(r.phase==='lobby')r.players=r.players.filter(v=>v!==p);if(r.phase==='deployment'){if(![0,1].every(t=>r.players.some(v=>v.team===t&&!v.departed)))lobby(r);else deploymentReady(r);}r.updated=this.now();r.revision++;}
 handle(r,p,msg){
  if(!p.connected||p.departed||!r.players.includes(p))fail('Not connected to this room.');
  r.updated=this.now();p.lastSeen=this.now();
  switch(msg.type){
   case 'policy':if(r.host!==p.id)fail('Only the host can set disconnect policy.');if(typeof msg.aiTakeover!=='boolean')fail('Invalid policy.');r.aiTakeover=msg.aiTakeover;break;
   case 'kick':{if(r.host!==p.id)fail('Only the host can remove a disconnected seat.');const target=r.players.find(v=>v.id===msg.id&&v!==p&&!v.connected&&!v.departed);if(!target)fail('Choose a disconnected player.');abandon(r,target,{ai:r.phase!=='lobby'&&r.aiTakeover,revoke:true});if(r.phase==='lobby')r.players=r.players.filter(v=>v!==target);deploymentReady(r);break;}
   case 'returnLobby':if(r.host!==p.id)fail('Only the host can return the room to the lobby.');lobby(r);break;
   case 'handoff':{if(r.host!==p.id)fail('Only the host can hand over authority.');const next=r.players.find(v=>v.id===msg.id&&v.connected&&!v.departed);if(!next)fail('Choose a connected player.');if(msg.role==='gm'){if(!r.gmEnabled)fail('Game Master is disabled.');r.gmId=next.id;}else if(msg.role==='host')r.host=next.id;else fail('Invalid role.');break;}
   case 'scenario':{
    if(r.host!==p.id||r.phase!=='lobby')fail('Only the host can choose a scenario in the lobby.');
    if(!Object.hasOwn(MAPS,msg.mapId))fail('Unknown battlefield.');const enabled=msg.gmEnabled===true;
    if(msg.pace!==undefined&&!validPace(msg.pace,msg.customPace))fail('Invalid battle pacing.');
    if(enabled!==r.gmEnabled){if(enabled){p.previousTeam=p.team;p.team=null;r.gmId=p.id;}else{const gm=r.players.find(v=>v.id===r.gmId);if(gm?.team===null){const preferred=gm.previousTeam??0,team=r.players.filter(v=>v!==gm&&v.team===preferred).length<4?preferred:1-preferred;if(r.players.filter(v=>v!==gm&&v.team===team).length>=4)fail('A fighter must leave before the GM can take a combat seat.');gm.team=team;}r.gmId=null;}}
    if(msg.pace!==undefined){r.pace=msg.pace;r.customPace=r.pace==='custom'?{reload:msg.customPace.reload,attrition:msg.customPace.attrition}:null;}
    r.mapId=msg.mapId;r.gmEnabled=enabled;r.players.forEach(v=>v.ready=false);break;
   }
   case 'gm':{
    if(!r.gmEnabled||r.gmId!==p.id||!r.battle||!['deployment','battle'].includes(r.phase))fail('Only the enabled Game Master can use these controls.');
    if(msg.action==='fog'){r.battle.fogOfWar=msg.enabled===true;}else if(msg.action==='zone'){if(r.phase!=='deployment')fail('Deployment zones are locked in battle.');if(![0,1].includes(msg.team)||!finitePoint(msg.point)||!Number.isFinite(msg.width)||!Number.isFinite(msg.height)||msg.width<10||msg.height<10||msg.width>200||msg.height>200)fail('Invalid deployment zone.');r.battle.deploymentZones??=[];r.battle.deploymentZones=r.battle.deploymentZones.filter(z=>z.team!==msg.team);r.players.filter(v=>v.team===msg.team).forEach(v=>v.deployed=false);r.battle.deploymentZones.push({team:msg.team,x:msg.point.x,y:msg.point.y,width:msg.width,height:msg.height});}else if(msg.action==='spawn'){
     const recipient=msg.owner?r.players.find(v=>v.id===msg.owner&&v.team===msg.team&&v.connected):null;
     if(msg.owner&&!recipient)fail('Choose a connected player on that side.');
     reinforce(r.battle,{kind:msg.kind,team:msg.team,point:msg.point,owner:recipient?.id??p.id,ownerName:recipient?.name??'Game Master',ai:msg.ai===true,nation:msg.nation??recipient?.nation??'france'});
    }else if(msg.action==='assign'){
     if(!Array.isArray(msg.ids)||!msg.ids.length||msg.ids.length>120)fail('Select regiments.');const units=msg.ids.map(id=>r.battle.units.find(u=>u.id===id));if(units.some(u=>!u))fail('Unknown regiment.');
     const recipient=msg.owner?r.players.find(v=>v.id===msg.owner&&v.connected):null;if(msg.owner&&!recipient)fail('Unknown player.');if(recipient&&units.some(u=>u.team!==recipient.team))fail('Player must be on the same side.');
     units.forEach(u=>{u.owner=recipient?.id??p.id;u.ownerName=recipient?.name??'Game Master';u.ai=msg.ai===true;});
    }else fail('Unknown Game Master action.');break;
   }
   case 'configure':{
    if(r.gmId===p.id)fail('Game Master has a separate seat.');
    if(r.phase!=='lobby')fail('Corps are locked once deployment begins.');
    if(p.ready)fail('Unready before changing your corps or team.');if(msg.team!==0&&msg.team!==1)fail('Choose a valid team.');
    if(r.players.some(v=>v!==p&&v.team===msg.team)&&r.players.filter(v=>v!==p&&v.team===msg.team).length>=4)fail('That team already has four commanders.');
    if(!validateCorps(msg.blocks,msg.army))fail('Invalid corps composition.');
    if(msg.nation!==undefined&&!validNation(msg.nation))fail('Choose a valid nation.');p.nation=msg.nation??p.nation;p.team=msg.team;p.blocks=[...msg.blocks];p.army=[...msg.army];p.ready=false;break;
   }
   case 'ready':if(r.phase!=='lobby')fail('Lobby is closed.');p.ready=msg.ready===true;break;
   case 'start':{
    if(r.host!==p.id)fail('Only the host can start deployment.');if(r.phase!=='lobby')fail('Deployment already started.');
    if(r.players.some(v=>v.team!==null&&(!v.connected||!v.ready)))fail('Every commander must be connected and ready.');
    const sizes=[0,1].map(t=>r.players.filter(v=>v.team===t).length);
    if(!sizes[0]||!sizes[1]||sizes.some(n=>n>4))fail('Each side needs 1–4 players; unequal teams are allowed.');
    r.battle=createMatch(r.players.filter(v=>v.team!==null),r.mapId);r.battle.pace=r.pace??'historical';r.battle.customPace=r.customPace??null;r.phase='deployment';r.players.forEach(v=>v.deployed=false);break;
   }
   case 'deployed':{
    if(r.phase!=='deployment')fail('Not deploying.');if(p.team!==null&&msg.ready===true&&allUnits(r.battle).some(u=>u.owner===p.id&&!validDeployment(u,u,p.team,r.battle)))fail('Place every regiment inside its deployment zone first.');p.deployed=msg.ready===true;
    deploymentReady(r);break;
   }
   case 'command':this.command(r,p,msg);break;
   case 'rematch':{
    if(r.host!==p.id||r.phase!=='result')fail('Only the host can open a rematch after the battle.');
    lobby(r);break;
   }
   default:fail('Unknown room action.');
  }
  r.revision++;
 }
 command(r,p,msg){
  const b=r.battle;if(!b||!['deployment','battle'].includes(r.phase))fail('No active battlefield.');
  if(!Array.isArray(msg.ids)||msg.ids.length>120||msg.ids.some(id=>!Number.isInteger(id))||new Set(msg.ids).size!==msg.ids.length)fail('Invalid unit selection.');
  const units=msg.ids.map(id=>allUnits(b).find(u=>u.id===id));
  const gm=r.gmEnabled&&r.gmId===p.id;if(units.some(u=>!u||(!gm&&(u.owner!==p.id||u.team!==p.team))))fail('You can only command your own corps.');
  if(msg.action==='batch'){if(!Array.isArray(msg.commands)||!msg.commands.length||msg.commands.length>120||msg.commands.some(c=>!['move','shape'].includes(c.action)))fail('Invalid command batch.');const saved=structuredClone(b);try{for(const c of msg.commands)this.command(r,p,{...c,type:'command'});}catch(e){r.battle=saved;throw e;}return;}
  if(msg.action==='shape'){if(!validShape(msg.layout))fail('Invalid formation shape.');if(!finitePoint(msg.point))fail('Invalid formation position.');if(r.phase==='deployment'&&p.deployed)fail('Unready deployment first.');if(r.phase==='deployment'&&!gm&&!this.inDeployment(p,msg.point,b))fail('Use your deployment zone.');if(units.some(u=>CLASSES[u.kind].category==='support'))fail('Only infantry or cavalry can reshape.');const layouts=distributeFrontage({...msg.layout,point:msg.point},units);const plans=units.map((u,i)=>({u,l:layouts[i],next:{...u,columns:layouts[i].columns,formation:layouts[i].shape,spacing:layouts[i].spacing,angle:layouts[i].angle,frontage:layouts[i].points??null}}));if(r.phase==='deployment'&&plans.some(({next,l})=>!validDeployment(next,l.point,p.team,b,{gm})))fail('Keep the entire formation inside its deployment zone.');for(const {u,l,next}of plans){Object.assign(u,{columns:next.columns,formation:next.formation,spacing:next.spacing,facing:next.angle,frontage:next.frontage});if(r.phase==='deployment'){u.x=l.point.x;u.y=l.point.y;u.angle=l.angle;}else issue(b,[u.id],'move',l.point,null,u.team);}return;}
  if(msg.action==='width'){if(r.phase==='deployment'&&p.deployed)fail('Unready deployment first.');if(typeof msg.width!=='number'||!Number.isFinite(msg.width)||msg.width<.5||msg.width>1.5)fail('Invalid line width.');if(r.phase==='deployment'&&units.some(u=>!validDeployment({...u,width:msg.width,columns:undefined,frontage:null},u,u.team,b,{gm})))fail('Keep the entire formation inside its deployment zone.');units.forEach(u=>{u.width=msg.width;u.columns=undefined;u.frontage=null;});return;}
  if(msg.action==='commander'){
   if(r.phase==='deployment'&&p.deployed)fail('Unready deployment before moving your commander.');
   if(!finitePoint(msg.point))fail('Invalid command position.');
   const c=b.playerCommanders.find(c=>gm&&msg.ids.length?c.id===msg.ids[0]:c.owner===p.id);if(!c||!active(c))fail('Commander escort cannot fight.');if(r.phase==='deployment'&&!validDeployment(c,msg.point,p.team,b,{gm}))fail('Use your team deployment zone.');
   if(r.phase==='deployment'){c.x=msg.point.x;c.y=msg.point.y;}else{const order=msg.order??'move';if(!['move','attack','charge','hold','retreat'].includes(order))fail('Invalid commander order.');const target=msg.target==null?null:allUnits(b).find(u=>u.id===msg.target&&u.team!==p.team&&active(u));if(msg.target!=null&&!target)fail('Invalid commander target.');issue(b,[c.id],order,msg.point,target?.id??null,c.team);}return;
  }
  if(msg.action==='mode'||msg.action==='run'){
   if(r.phase==='deployment'&&p.deployed)fail('Unready deployment first.');
   if(msg.action==='mode'){if(!['ranged','melee'].includes(msg.mode))fail('Invalid combat mode.');units.forEach(u=>{u.combatMode=!CLASSES[u.kind].ranged?'melee':!CLASSES[u.kind].melee?'ranged':msg.mode;if(u.combatMode==='melee')u.skirmish=false;});}
   else {if(typeof msg.enabled!=='boolean')fail('Invalid run setting.');units.forEach(u=>{u.running=msg.enabled;});}return;
  }
  if(r.phase==='deployment'){
   if(p.deployed)fail('Unready deployment before moving units.');
   if(msg.action==='formation'){if(r.phase==='deployment'&&units.some(u=>!validDeployment({...u,formation:msg.formation},u,u.team,b,{gm})))fail('Keep the entire formation inside its deployment zone.');this.formation(units,msg.formation);return;}
   if(msg.action!=='move'||!finitePoint(msg.point)||(!gm&&!this.inDeployment(p,msg.point,b)))fail('Deploy within your team zone.');
   const gap=Math.min(24,(FIELD.height-4)/Math.max(1,units.length-1)),center=clamp(msg.point.y,2+(units.length-1)*gap/2,FIELD.height-2-(units.length-1)*gap/2);const points=units.map((u,i)=>({x:msg.point.x,y:center+(i-(units.length-1)/2)*gap}));if(points.some((point,i)=>!validDeployment(units[i],point,p.team,b,{gm})))fail('Keep the entire formation inside its deployment zone.');units.forEach((u,i)=>{Object.assign(u,points[i]);u.deploy=0;});return;
  }
  if(msg.action==='ability'){const applied=units.map(u=>ability(b,u));if(!applied.some(Boolean))fail('Ability unavailable: check target range, ammunition, stock or cooldown.');return;}
  if(msg.action==='formation'){if(r.phase==='deployment'&&units.some(u=>!validDeployment({...u,formation:msg.formation},u,u.team,b,{gm})))fail('Keep the entire formation inside its deployment zone.');this.formation(units,msg.formation);return;}
  if(msg.action==='firemode'){if(!['volley','section',...(units.every(isFoot)?['rank','independent']:[])].includes(msg.mode))fail('Invalid fire mode.');units.forEach(u=>u.fireMode=msg.mode);return;}
  if(msg.action==='fire'){if(typeof msg.enabled!=='boolean')fail('Invalid fire setting.');units.forEach(u=>{u.fireAtWill=msg.enabled;});return;}
  if(!['move','attack','charge','hold','retreat'].includes(msg.action))fail('Invalid order.');
  if(['move','attack','charge'].includes(msg.action)&&!finitePoint(msg.point))fail('Invalid destination.');
  const target=msg.target==null?null:allUnits(b).find(u=>u.id===msg.target);
  if(msg.target!=null&&(!target||units.some(u=>target.team===u.team)||target.hp<=0||target.escaped))fail('Invalid enemy target.');
  if(target&&!gm&&b.fogOfWar&&!this.snapshot(r,p).battle.units.concat(this.snapshot(r,p).battle.playerCommanders).some(u=>u.id===target.id))fail('Enemy is not visible.');units.forEach(u=>u.keepFacing=msg.keepFacing===true);if(gm){units.forEach(u=>u.ai=false);for(const side of [0,1])issue(b,units.filter(u=>u.team===side).map(u=>u.id),msg.action,msg.point??null,target?.id??null,side);}else issue(b,msg.ids,msg.action,msg.point??null,target?.id??null,p.team,p.id);
 }
 inDeployment(p,point,battle){const z=battle?.deploymentZones?.find(z=>z.team===p.team);if(z)return Math.abs(point.x-z.x)<=z.width/2&&Math.abs(point.y-z.y)<=z.height/2;const b=deploymentBounds(p.team);return point.x>=b.minX&&point.x<=b.maxX;}
 formation(units,value){if(!['line','column','open','square','wedge','crescent'].includes(value))fail('Invalid formation.');if(units.some(u=>!['infantry','cavalry'].includes(CLASSES[u.kind].category)))fail('Only infantry can use these formations.');units.forEach(u=>{u.formation=value;});}
 tick(dt){for(const [code,r]of this.rooms){expire(r,this.now(),this.graceMs);if(r.phase==='battle'){stepBattle(r.battle,dt);if(r.battle.result){r.phase='result';r.revision++;}}const noConnections=r.players.every(p=>!p.connected);if(noConnections&&this.now()-r.updated>10*60*1000)this.rooms.delete(code);}}
 snapshot(r,viewer=null){let battle=r.battle;if(battle?.fogOfWar&&viewer&&viewer.id!==r.gmId){const friends=allUnits(battle).filter(u=>u.team===viewer.team&&active(u));const seen=p=>friends.some(u=>Math.hypot(u.x-p.x,u.y-p.y)<=Math.max(55,CLASSES[u.kind].range+15));battle={...battle,units:battle.units.filter(u=>u.team===viewer.team||seen(u)),playerCommanders:battle.playerCommanders.filter(u=>u.team===viewer.team||seen(u)),commanders:[],projectiles:battle.projectiles.filter(p=>seen(p)),effects:battle.effects.filter(p=>seen(p)),corpses:battle.corpses.filter(p=>seen(p))};}return {code:r.code,mapId:r.mapId,pace:r.pace??'historical',customPace:r.customPace??null,gmEnabled:r.gmEnabled,gmId:r.gmId,host:r.host,phase:r.phase,revision:r.revision,aiTakeover:r.aiTakeover,graceMs:this.graceMs,players:r.players.filter(p=>!p.departed).map(({token,lastSeen,...p})=>({...p,graceRemaining:p.connected?0:Math.max(0,this.graceMs-(this.now()-lastSeen))})),battle};}
}
