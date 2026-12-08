import http from 'node:http';
import {readFile} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {WebSocketServer,WebSocket} from 'ws';
import {RoomManager} from './rooms.mjs';
import {FIELD} from './dist/data.mjs';

export function byteRange(header,length){if(!header)return null;const m=/^bytes=(\d*)-(\d*)$/.exec(header);if(!m||(!m[1]&&!m[2])||length<1)return false;let start,end;if(!m[1]){const n=Number(m[2]);if(!Number.isSafeInteger(n)||n<1)return false;start=Math.max(0,length-n);end=length-1;}else{start=Number(m[1]);end=m[2]?Number(m[2]):length-1;}if(!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start<0||start>=length||end<start)return false;return {start,end:Math.min(end,length-1)};}

export async function startServer({port=Number(process.env.PORT)||4173,host=process.env.HOST||'0.0.0.0',tickMs=50,broadcastMs=100}={}){
 const root=fileURLToPath(new URL('./dist/',import.meta.url));const manager=new RoomManager();
 const mime={'.html':'text/html; charset=utf-8','.css':'text/css','.mjs':'text/javascript','.png':'image/png','.svg':'image/svg+xml','.webp':'image/webp','.txt':'text/plain; charset=utf-8','.mp3':'audio/mpeg'};
 const server=http.createServer(async(req,res)=>{
  let pathname;try{pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname);}catch{res.writeHead(400);res.end();return;}
  if(pathname==='/health'){res.writeHead(200,{'Content-Type':'application/json'});res.end(JSON.stringify({ok:true,multiplayer:true,maxPlayers:8,maxTeam:4,rooms:manager.rooms.size,field:FIELD}));return;}
  const file=path.resolve(root,'.'+(pathname==='/'?'/index.html':pathname));
  if(!file.startsWith(path.resolve(root)+path.sep)||!Object.hasOwn(mime,path.extname(file))){res.writeHead(404);res.end('Not found');return;}
  try{const data=await readFile(file),range=byteRange(req.headers.range,data.length);if(range===false){res.writeHead(416,{'Content-Range':`bytes */${data.length}`});res.end();return;}const headers={'Content-Type':mime[path.extname(file)],'X-Content-Type-Options':'nosniff','Referrer-Policy':'same-origin','Cache-Control':'no-cache','Accept-Ranges':'bytes','Content-Length':range?range.end-range.start+1:data.length};if(range)headers['Content-Range']=`bytes ${range.start}-${range.end}/${data.length}`;res.writeHead(range?206:200,headers);res.end(req.method==='HEAD'?undefined:range?data.subarray(range.start,range.end+1):data);}catch{res.writeHead(404);res.end('Not found');}
 });
 const wss=new WebSocketServer({noServer:true,maxPayload:8192,perMessageDeflate:false});
 const counts=new Map();
 server.on('upgrade',(req,socket,head)=>{
  if(req.url!=='/ws'){socket.destroy();return;}
  // Same-origin by default; explicitly allow another frontend with ALLOWED_ORIGINS.
  if(req.headers.origin){let origin;try{origin=new URL(req.headers.origin);}catch{socket.destroy();return;}const allowed=(process.env.ALLOWED_ORIGINS||'').split(',').map(s=>s.trim());if(origin.host!==req.headers.host&&!allowed.includes(origin.origin)){socket.destroy();return;}}
  const ip=req.socket.remoteAddress,count=counts.get(ip)||0;if(count>=32){socket.destroy();return;}
  counts.set(ip,count+1);wss.handleUpgrade(req,socket,head,ws=>{ws.ip=ip;wss.emit('connection',ws,req);});
 });
 const send=(ws,data)=>{if(ws.readyState===WebSocket.OPEN&&ws.bufferedAmount<1024*1024)ws.send(JSON.stringify(data));};
 const roomcast=r=>{const snapshot=manager.snapshot(r);for(const ws of wss.clients)if(ws.room===r)send(ws,{type:'state',room:snapshot});};
 wss.on('connection',ws=>{
  ws.alive=true;ws.window=Date.now();ws.messages=0;
  ws.on('pong',()=>{ws.alive=true;});
  ws.on('error',()=>{});
  ws.on('message',raw=>{
   if(Date.now()-ws.window>1000){ws.window=Date.now();ws.messages=0;}if(++ws.messages>40){send(ws,{type:'error',message:'Too many commands. Slow down.'});return;}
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
     ws.room=result.room;ws.player=result.player;send(ws,{type:'welcome',id:ws.player.id,token:ws.player.token,code:ws.room.code});roomcast(ws.room);return;
    }
    if(!ws.room||!ws.player)throw new Error('Join a room first.');
    if(msg.type==='leave'){const room=ws.room;manager.leave(room,ws.player);ws.room=null;ws.player=null;send(ws,{type:'left'});roomcast(room);return;}
    manager.handle(ws.room,ws.player,msg);roomcast(ws.room);
   }catch(e){send(ws,{type:'error',message:e.message||'The command could not be processed.'});}
  });
  ws.on('close',()=>{counts.set(ws.ip,Math.max(0,(counts.get(ws.ip)||1)-1));if(ws.room&&ws.player){manager.disconnect(ws.room,ws.player);roomcast(ws.room);}});
 });
 const simulation=setInterval(()=>manager.tick(tickMs/1000),tickMs);
 const broadcast=setInterval(()=>{for(const r of manager.rooms.values())if(r.battle)roomcast(r);},broadcastMs);
 const heartbeat=setInterval(()=>{for(const ws of wss.clients){if(!ws.alive){ws.terminate();continue;}ws.alive=false;ws.ping();}},15000);
 await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(port,host,resolve);});
 const address=server.address();
 return {server,wss,manager,port:address.port,close:async()=>{clearInterval(simulation);clearInterval(broadcast);clearInterval(heartbeat);for(const ws of wss.clients)ws.terminate();await new Promise(resolve=>wss.close(resolve));await new Promise(resolve=>server.close(resolve));}};
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const app=await startServer();console.log(`Serendipity: http://localhost:${app.port} | Multiplayer rooms: 1v1 to 4v4`);
 for(const signal of ['SIGINT','SIGTERM'])process.once(signal,()=>app.close().then(()=>process.exit(0)));
}
