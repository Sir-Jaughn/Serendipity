import {Session} from 'node:inspector';
import {mkdir,writeFile} from 'node:fs/promises';
import {RoomManager} from '../rooms.mjs';
import {roomDelta,applyRoomDelta} from '../dist/wire.mjs';
import assert from 'node:assert/strict';
import path from 'node:path';
const output=process.argv[2]??'docs/verification/performance/before';
const seconds=Number(process.argv[3]??120);
assert.ok(Number.isFinite(seconds)&&seconds>=10&&seconds<=600);
await mkdir(output,{recursive:true});
function fixture(){
 const manager=new RoomManager(),{room,player:host}=manager.create('Commander 0');
 for(let i=1;i<8;i++)manager.join(room.code,'Commander '+i);
 for(const p of room.players)manager.handle(room,p,{type:'ready',ready:true});
 manager.handle(room,host,{type:'start'});
 for(const p of room.players)manager.handle(room,p,{type:'deployed',ready:true});
 room.battle.seed=12345;
 for(const [index,u]of room.battle.units.entries()){
  const lane=Math.floor((index%40)/10),slot=(index%40)%10,base=12+lane*76;
  Object.assign(u,{x:u.team?251:229,y:base+slot*14,ai:false,reload:0,deploy:20});
  if(slot<5)u.columns=42;
  else if(slot<8)Object.assign(u,{x:u.team?268:212,y:base+8+(slot-5)*24});
  else Object.assign(u,{x:u.team?282:198,y:base+35});
 }
 return {manager,room};
}
const session=new Session();session.connect();
const post=(method,params={})=>new Promise((resolve,reject)=>session.post(method,params,(error,result)=>error?reject(error):resolve(result)));
const results=[];
try{
 await post('Profiler.enable');await post('Profiler.setSamplingInterval',{interval:1000});
 for(const snapshots of [false,true]){
  const {manager,room}=fixture(),samples=[],wire=[],ticks=Math.round(seconds/.05);
  let previous=null,view=null,bytes=0;
  await post('Profiler.start');const start=performance.now(),cpu=process.cpuUsage();
  for(let tick=0;tick<ticks;tick++){
   if(tick===Math.floor(ticks*.65))for(const u of room.battle.units.filter(u=>u.kind==='hussar')){
    u.order='charge';u.target=room.battle.units.find(v=>v.team!==u.team&&v.kind==='line'&&Math.abs(v.y-u.y)<15)?.id??null;
   }
   const before=performance.now();manager.tick(.05);samples.push(performance.now()-before);
   if(snapshots&&tick%2===0){
    const beforeWire=performance.now(),next=structuredClone(manager.snapshot(room,room.players[0]));
    const full=!previous||tick%60===0;
    const payload=JSON.stringify(full?{type:'state',room:next}:{type:'delta',patch:roomDelta(previous,next)});
    const decoded=JSON.parse(payload);view=full?decoded.room:applyRoomDelta(view,decoded.patch);
    bytes+=Buffer.byteLength(payload)*8;previous=next;wire.push(performance.now()-beforeWire);
   }
  }
  const elapsed=performance.now()-start,cost=process.cpuUsage(cpu),{profile}=await post('Profiler.stop');
  if(snapshots)assert.deepEqual(view,JSON.parse(JSON.stringify(previous)));
  const sampleTime=new Map();
  for(let i=0;i<(profile.samples?.length??0);i++)sampleTime.set(profile.samples[i],(sampleTime.get(profile.samples[i])??0)+(profile.timeDeltas[i]??0));
  const totals=new Map();
  for(const n of profile.nodes){const key=JSON.stringify(n.callFrame),row=totals.get(key)??{name:n.callFrame.functionName||'(anonymous)',file:n.callFrame.url.replace(/^file:\/\//,''),line:n.callFrame.lineNumber+1,selfMs:0};row.selfMs+=(sampleTime.get(n.id)??0)/1000;totals.set(key,row);}
  const hotspots=[...totals.values()].sort((a,b)=>b.selfMs-a.selfMs).slice(0,20);
  samples.sort((a,b)=>a-b);const result={mode:snapshots?'simulation-and-wire':'simulation-only',regiments:room.battle.units.length,commanders:room.battle.playerCommanders.length,simulatedSeconds:room.battle.time,ticks,elapsedMs:elapsed,cpuMs:(cost.user+cost.system)/1000,tickMeanMs:samples.reduce((a,b)=>a+b)/samples.length,tickP95Ms:samples[Math.floor(samples.length*.95)],broadcastMeanMs:wire.length?wire.reduce((a,b)=>a+b)/wire.length:0,outboundBytes:bytes,hotspots};
  results.push(result);
  await writeFile(path.join(output,result.mode+'.cpuprofile'),JSON.stringify(profile));
  console.log(JSON.stringify(result));
 }
 await writeFile(path.join(output,'server.json'),JSON.stringify({node:process.version,seed:12345,seconds,note:'Accelerated fixed-step CPU profile; no browser, sockets, relay, drawing or wall-clock scheduling. Shared non-fog snapshot encoded once, reconstructed once; outbound bytes multiplied for eight clients. Inspector overhead is included.',results},null,2));
}finally{session.disconnect();}
