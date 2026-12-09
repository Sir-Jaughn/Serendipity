import {roomDelta} from './dist/wire.mjs';
import {saveCheckpoint,loadCheckpoint} from './checkpoints.mjs';
import http from 'node:http';
import {assetData,acceptsGzip} from './static-assets.mjs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {WebSocketServer,WebSocket} from 'ws';
import {RoomManager} from './rooms.mjs';
import {FIELD} from './dist/data.mjs';
import {RELEASE_VERSION} from './dist/release.mjs';

export function byteRange(header,length){if(!header)return null;const m=/^bytes=(\d*)-(\d*)$/.exec(header);if(!m||(!m[1]&&!m[2])||length<1)return false;let start,end;if(!m[1]){const n=Number(m[2]);if(!Number.isSafeInteger(n)||n<1)return false;start=Math.max(0,length-n);end=length-1;}else{start=Number(m[1]);end=m[2]?Number(m[2]):length-1;}if(!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start<0||start>=length||end<start)return false;return {start,end:Math.min(end,length-1)};}

export async function startServer({port=Number(process.env.PORT)||4173,host=process.env.HOST||'0.0.0.0',tickMs=50,broadcastMs=100,checkpointPath=process.env.ROOM_STATE_PATH,graceMs}={}){
 const root=fileURLToPath(new URL('./dist/',import.meta.url));const manager=new RoomManager({graceMs});if(checkpointPath)await loadCheckpoint(manager,checkpointPath);
 const mime={'.html':'text/html; charset=utf-8','.css':'text/css','.mjs':'text/javascript','.png':'image/png','.svg':'image/svg+xml','.webp':'image/webp','.txt':'text/plain; charset=utf-8','.mp3':'audio/mpeg','.glb':'model/gltf-binary','.gltf':'model/gltf+json','.bin':'application/octet-stream','.ktx2':'image/ktx2','.wasm':'application/wasm','.js':'text/javascript','.json':'application/json'};
 const server=http.createServer(async(req,res)=>{
  let pathname;try{pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname);}catch{res.writeHead(400);res.end();return;}
  if(pathname==='/health'){res.writeHead(200,{'Content-Type':'application/json'});res.end(JSON.stringify({ok:true,version:RELEASE_VERSION,commit:/^[a-f0-9]{40}$/i.test(process.env.RENDER_GIT_COMMIT??'')?process.env.RENDER_GIT_COMMIT:null,multiplayer:true,maxPlayers:8,maxTeam:4,rooms:manager.rooms.size,field:FIELD}));return;}
  const file=path.resolve(root,'.'+(pathname==='/'?'/index.html':pathname));
  if(!file.startsWith(path.resolve(root)+path.sep)||!Object.hasOwn(mime,path.extname(file))){res.writeHead(404);res.end('Not found');return;}
  try{const asset=await assetData(file),data=asset.data,range=byteRange(req.headers.range,data.length);if(range===false){res.writeHead(416,{'Content-Range':`bytes */${data.length}`});res.end();return;}const headers={'Content-Type':mime[path.extname(file)],'X-Content-Type-Options':'nosniff','Referrer-Policy':'same-origin','Cache-Control':'no-cache','Accept-Ranges':'bytes','Content-Length':range?range.end-range.start+1:data.length};if(range)headers['Content-Range']=`bytes ${range.start}-${range.end}/${data.length}`;headers.Vary='Accept-Encoding';const zipped=!range&&asset.gzip&&acceptsGzip(req.headers['accept-encoding']);headers.ETag=zipped?asset.etag.slice(0,-1)+'-gz\"':asset.etag;if(!range&&req.headers['if-none-match']===headers.ETag){delete headers['Content-Length'];res.writeHead(304,headers);res.end();return;}if(zipped){headers['Content-Encoding']='gzip';headers['Content-Length']=asset.gzip.length;}res.writeHead(range?206:200,headers);res.end(req.method==='HEAD'?undefined:range?data.subarray(range.start,range.end+1):zipped?asset.gzip:data);}catch{res.writeHead(404);res.end('Not found');}
 });
 const wss=new WebSocketServer({noServer:true,maxPayload:32768,perMessageDeflate:false});
 const counts=new Map();
 server.on('upgrade',(req,socket,head)=>{
  if(req.url!=='/ws'){socket.destroy();return;}
  // Same-origin by default; explicitly allow another frontend with ALLOWED_ORIGINS.
  if(req.headers.origin){let origin;try{origin=new URL(req.headers.origin);}catch{socket.destroy();return;}const allowed=(process.env.ALLOWED_ORIGINS||'').split(',').map(s=>s.trim());if(origin.host!==req.headers.host&&!allowed.includes(origin.origin)){socket.destroy();return;}}
  const ip=req.socket.remoteAddress,count=counts.get(ip)||0;if(count>=32){socket.destroy();return;}
  counts.set(ip,count+1);wss.handleUpgrade(req,socket,head,ws=>{ws.ip=ip;wss.emit('connection',ws,req);});
 });
 const metrics={sentBytes:0,receivedBytes:0,fullSnapshots:0,deltaSnapshots:0,backpressureSkips:0,simulationSteps:0,simulationDebtSeconds:0,maximumSimulationDebtSeconds:0,droppedSimulationSeconds:0};
 const send=(ws,data)=>{if(ws.readyState!==WebSocket.OPEN)return false;if(ws.bufferedAmount>=256*1024){metrics.backpressureSkips++;ws.needsFull=true;return false;}const payload=typeof data==='string'?data:JSON.stringify(data);metrics.sentBytes+=Buffer.byteLength(payload);ws.send(payload);return true;};
 const roomcast=(r,force=false,recipient=null)=>{
  // Public state differs only by fog visibility. Reuse immutable snapshots and encoded patches
  // for peers sharing that view; keep each socket's sequence/backpressure independent.
  const views=new Map();for(const ws of wss.clients)if(ws.room===r&&ws.player&&!ws.player.departed&&(recipient===null||ws===recipient)){
   const key=!r.battle?.fogOfWar?'all':ws.player.id===r.gmId?'gm':String(ws.player.team);
   let view=views.get(key);if(!view){const room=structuredClone(manager.snapshot(r,ws.player));view={room,encoded:null,patches:new Map()};views.set(key,view);}const room=view.room;
   const full=force||ws.needsFull||!ws.previous||Date.now()-(ws.lastFull??0)>3000||ws.previous.phase!==room.phase,seq=(ws.seq??0)+1;let payload;
   if(full){view.encoded??=JSON.stringify(room);payload='{"type":"state","seq":'+seq+',"room":'+view.encoded+'}';}
   else{let encoded=view.patches.get(ws.previous);if(encoded===undefined){encoded=JSON.stringify(roomDelta(ws.previous,room));view.patches.set(ws.previous,encoded);}payload='{"type":"delta","base":'+ws.seq+',"seq":'+seq+',"patch":'+encoded+'}';}
   if(send(ws,payload)){ws.seq=seq;ws.previous=room;ws.needsFull=false;if(full){ws.lastFull=Date.now();metrics.fullSnapshots++;}else metrics.deltaSnapshots++;}
  }
 };
 const evict=()=>{for(const ws of wss.clients)if(ws.player?.departed){send(ws,{type:'left'});ws.room=null;ws.player=null;}};
 wss.on('connection',ws=>{
  ws.alive=true;ws.window=Date.now();ws.messages=0;ws.needsFull=true;
  ws.on('pong',()=>{ws.alive=true;});
  ws.on('error',()=>{});
  ws.on('message',raw=>{
   metrics.receivedBytes+=raw.length;if(Date.now()-ws.window>1000){ws.window=Date.now();ws.messages=0;}if(++ws.messages>40){send(ws,{type:'error',message:'Too many commands. Slow down.'});return;}
   try{
    const msg=JSON.parse(raw.toString());if(!msg||typeof msg!=='object'||Array.isArray(msg))throw new Error('Invalid message.');
    if(['create','join','resume'].includes(msg.type)){
     if(msg.protocol!==FIELD.protocol)throw new Error('The game has been updated. Reload this page with Ctrl+F5 before joining.');
     if(ws.room)throw new Error('Leave your current room first.');let result;
     if(msg.type==='create')result=manager.create(msg.name);
     if(msg.type==='join'){const room=manager.get(msg.code);result={room,player:manager.join(room.code,msg.name)};}
     if(msg.type==='resume'){
      result=manager.resume(msg.code,msg.token);
      for(const other of wss.clients)if(other!==ws&&other.player===result.player){other.room=null;other.player=null;other.close(4001,'Seat resumed in another tab.');}
     }
     ws.room=result.room;ws.player=result.player;send(ws,{type:'welcome',id:ws.player.id,token:ws.player.token,code:ws.room.code});roomcast(ws.room,true);return;
    }
    if(!ws.room||!ws.player)throw new Error('Join a room first.');
    if(msg.type==='leave'){const room=ws.room;manager.leave(room,ws.player);ws.room=null;ws.player=null;send(ws,{type:'left'});roomcast(room);return;}
    if(msg.type==='ping'){send(ws,{type:'pong',sent:msg.sent});return;}if(msg.type==='resync'){ws.needsFull=true;roomcast(ws.room,false,ws);return;}manager.handle(ws.room,ws.player,msg);evict();if(ws.room)roomcast(ws.room);
   }catch(e){send(ws,{type:'error',message:e.message||'The command could not be processed.'});}
  });
  ws.on('close',()=>{counts.set(ws.ip,Math.max(0,(counts.get(ws.ip)||1)-1));if(ws.room&&ws.player){manager.disconnect(ws.room,ws.player);roomcast(ws.room);}});
 });
 let lastSimulation=performance.now(),simulationLag=0;
 const fixedStep=tickMs/1000;
 const simulation=setInterval(()=>{
  const now=performance.now();
  // Retain short overload bursts, including several seconds of scheduling debt.
  // Five fixed steps per callback bound catch-up work; a ten-second horizon
  // prevents an indefinitely suspended machine accumulating unlimited recovery.
  const elapsed=(now-lastSimulation)/1000,total=simulationLag+elapsed;
  const recoveryHorizon=Math.max(10,fixedStep);
  metrics.droppedSimulationSeconds+=Math.max(0,total-recoveryHorizon);
  simulationLag=Math.min(recoveryHorizon,total);lastSimulation=now;
  metrics.maximumSimulationDebtSeconds=Math.max(metrics.maximumSimulationDebtSeconds,simulationLag);
  let steps=0;
  while(simulationLag>=fixedStep&&steps<5){manager.tick(fixedStep);simulationLag-=fixedStep;steps++;metrics.simulationSteps++;}
  metrics.simulationDebtSeconds=simulationLag;
  evict();
 },tickMs);
 const broadcast=setInterval(()=>{for(const r of manager.rooms.values())if(r.battle||r.players.some(p=>!p.connected))roomcast(r);},broadcastMs);
 let checkpointWork=Promise.resolve();const checkpoint=checkpointPath?setInterval(()=>{checkpointWork=checkpointWork.catch(()=>{}).then(()=>saveCheckpoint(manager,checkpointPath)).catch(e=>console.error('Checkpoint:',e.message));},5000):null;
 const heartbeat=setInterval(()=>{for(const ws of wss.clients){if(!ws.alive){ws.terminate();continue;}ws.alive=false;ws.ping();}},15000);
 await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(port,host,resolve);});
 const address=server.address();
 return {server,wss,manager,metrics,port:address.port,close:async()=>{clearInterval(simulation);clearInterval(broadcast);clearInterval(heartbeat);clearInterval(checkpoint);if(checkpointPath){await checkpointWork;await saveCheckpoint(manager,checkpointPath);}for(const ws of wss.clients)ws.terminate();await new Promise(resolve=>wss.close(resolve));await new Promise(resolve=>server.close(resolve));}};
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const app=await startServer();console.log(`Serendipity: http://localhost:${app.port} | Multiplayer rooms: 1v1 to 4v4`);
 for(const signal of ['SIGINT','SIGTERM'])process.once(signal,()=>app.close().then(()=>process.exit(0)));
}
