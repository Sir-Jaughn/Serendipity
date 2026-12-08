import {allUnits,active,log} from './dist/engine.mjs';
export const DISCONNECT_GRACE_MS=90000;
export function authority(r){
 const connected=r.players.filter(p=>p.connected&&!p.departed);
 if(!connected.some(p=>p.id===r.host))r.host=connected[0]?.id??null;
 if(r.gmEnabled&&!connected.some(p=>p.id===r.gmId)){
  const next=connected.find(p=>p.team===null)??connected.find(p=>p.id===r.host);
  const previous=r.gmId;r.gmId=next?.id??null;
  if(r.battle&&next&&previous!==next.id){allUnits(r.battle).filter(u=>u.owner===previous).forEach(u=>{u.owner=next.id;u.ownerName=next.name;});log(r.battle,next.name+' is acting Game Master. Their combat seat is preserved.');}
 }
}
export function abandon(r,p,{ai=false,revoke=false}={}){
 p.connected=false;p.ready=false;p.deployed=true;p.abandoned=true;
 if(revoke){p.token=null;p.departed=true;}
 if(r.battle)for(const u of allUnits(r.battle).filter(u=>u.owner===p.id)){
  if(ai){u.ai=true;u.abandonedAI=true;}else{u.routed=true;u.escaped=true;u.morale=0;u.order='retreat-manual';}
 }
 authority(r);
}
export function deploymentReady(r){
 if(r.phase!=='deployment')return false;
 const players=r.players.filter(p=>p.team!==null&&!p.departed&&!p.abandoned);
 if(![0,1].every(t=>r.players.some(p=>p.team===t&&!p.departed&&(!p.abandoned||r.aiTakeover)))){lobby(r);return false;}
 if(players.every(p=>p.connected&&p.deployed)){r.phase='battle';r.battle.phase='battle';log(r.battle,'All active corps deployed. The battle begins.');r.revision++;return true;}return false;
}
export function lobby(r){
 for(const p of r.players.filter(p=>!p.connected||p.departed))p.token=null;
 r.players=r.players.filter(p=>p.connected&&!p.departed);r.phase='lobby';r.battle=null;r.players.forEach(p=>{p.ready=false;p.deployed=false;p.abandoned=false;});authority(r);r.revision++;
}
export function expire(r,now,grace=DISCONNECT_GRACE_MS){
 let changed=false;
 for(const p of [...r.players])if(!p.connected&&!p.departed&&!p.abandoned&&now-p.lastSeen>=grace){
  if(r.phase==='lobby'){p.token=null;p.departed=true;r.players=r.players.filter(v=>v!==p);}else{abandon(r,p,{ai:r.aiTakeover===true});if(r.battle)log(r.battle,p.name+(r.aiTakeover?' transferred to AI after the disconnect grace period.':' forfeited after the disconnect grace period.'));}changed=true;
 }
 if(changed){authority(r);r.revision++;deploymentReady(r);}return changed;
}
