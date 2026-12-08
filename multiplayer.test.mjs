import {applyRoomDelta} from './dist/wire.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {WebSocket} from 'ws';
import {RoomManager,validateCorps} from './rooms.mjs';
import {DEFAULT_ARMY,PRESETS,FIELD} from './dist/data.mjs';
import {startServer} from './server.mjs';
import {Multiplayer} from './dist/multiplayer.mjs';

const readyRoom=(count=8)=>{const m=new RoomManager(),{room,player}=m.create('Commander 1');for(let i=1;i<count;i++)m.join(room.code,'Commander '+(i+1));room.players.forEach(p=>m.handle(room,p,{type:'ready',ready:true}));m.handle(room,player,{type:'start'});return {m,room};};
test('Corps validation enforces origin capacity and rejects unarmed or unknown armies',()=>{
 for(const p of Object.values(PRESETS))assert.equal(validateCorps(p.blocks,p.army),true);
 assert.equal(validateCorps(['cavalry','cavalry','cavalry'],Array(10).fill('hussar')),false);
 assert.equal(validateCorps(['support','support','support'],Array(6).fill('ammo')),false);
 assert.equal(validateCorps(['infantry','cavalry','support'],Array(10).fill('not-real')),false);
 assert.equal(validateCorps(['__proto__','cavalry','support'],DEFAULT_ARMY),false);
});
test('Lobby caps teams at four and the room at eight; all must ready and teams must be equal',()=>{
 const m=new RoomManager(),{room,player}=m.create('Host');for(let i=0;i<7;i++)m.join(room.code,'P'+i);
 assert.deepEqual([0,1].map(t=>room.players.filter(p=>p.team===t).length),[4,4]);
 assert.throws(()=>m.join(room.code,'Ninth'),/full/);
 assert.throws(()=>m.handle(room,player,{type:'start'}),/ready/);
 assert.throws(()=>m.handle(room,room.players[1],{type:'configure',team:0,blocks:['infantry','cavalry','support'],army:DEFAULT_ARMY}),/four/);
 room.players.forEach(p=>m.handle(room,p,{type:'ready',ready:true}));
 assert.throws(()=>m.handle(room,room.players[1],{type:'start'}),/host/);
 m.handle(room,player,{type:'start'});assert.equal(room.battle.units.length,80);assert.equal(room.battle.playerCommanders.length,8);
 assert.equal(new Set(room.battle.units.map(u=>u.owner)).size,8);
});
test('Unequal teams can start',()=>{const m=new RoomManager(),{room,player}=m.create('Host');m.join(room.code,'Red');m.join(room.code,'Extra blue');room.players.forEach(p=>m.handle(room,p,{type:'ready',ready:true}));assert.doesNotThrow(()=>m.handle(room,player,{type:'start'}));});
test('Deployment and commands protect ownership on both teams',()=>{
 const {m,room}=readyRoom();const p=room.players[1],own=room.battle.units.find(u=>u.owner===p.id),other=room.battle.units.find(u=>u.owner!==p.id);
 assert.equal(p.team,1);
 assert.throws(()=>m.handle(room,p,{type:'command',action:'move',ids:[other.id],point:{x:90,y:20}}),/own corps/);
 assert.throws(()=>m.handle(room,p,{type:'command',action:'move',ids:[own.id],point:{x:10,y:20}}),/team zone/);
 m.handle(room,p,{type:'command',action:'move',ids:[own.id],point:{x:FIELD.width-15,y:20}});assert.equal(own.x,FIELD.width-15);
 room.players.forEach(p=>m.handle(room,p,{type:'deployed',ready:true}));assert.equal(room.phase,'battle');
 m.handle(room,p,{type:'command',action:'move',ids:[own.id],point:{x:55,y:25}});assert.equal(own.order,'move');
 const old=own.x;m.tick(.05);assert.ok(own.x<old,'red human order must run without enemy AI overwriting it');
 assert.throws(()=>m.handle(room,p,{type:'command',action:'move',ids:[own.id],point:{x:null,y:1}}),/destination/);
 assert.throws(()=>m.handle(room,p,{type:'command',action:'attack',ids:[own.id],point:{x:50,y:30},target:own.id}),/enemy target/);
 assert.throws(()=>m.handle(room,p,{type:'configure',team:1,blocks:p.blocks,army:p.army}),/locked/);
});
test('All eight deployments must be ready and cannot move after marking ready',()=>{
 const {m,room}=readyRoom();room.players.slice(0,7).forEach(p=>m.handle(room,p,{type:'deployed',ready:true}));assert.equal(room.phase,'deployment');
 const p=room.players[0],u=room.battle.units.find(u=>u.owner===p.id);
 assert.throws(()=>m.handle(room,p,{type:'command',action:'move',ids:[u.id],point:{x:20,y:20}}),/Unready/);
 m.handle(room,room.players[7],{type:'deployed',ready:true});assert.equal(room.phase,'battle');
});
test('Reconnect preserves seat and corps; public snapshots never include resume secrets',()=>{
 const {m,room}=readyRoom(),p=room.players[0],token=p.token,ids=room.battle.units.filter(u=>u.owner===p.id).map(u=>u.id);
 m.disconnect(room,p);assert.equal(p.connected,false);assert.notEqual(room.host,p.id);
 const resumed=m.resume(room.code,token);assert.equal(resumed.player,p);assert.equal(p.connected,true);
 assert.deepEqual(room.battle.units.filter(u=>u.owner===p.id).map(u=>u.id),ids);
 assert.equal(JSON.stringify(m.snapshot(room)).includes(token),false);
 assert.throws(()=>m.resume(room.code,'wrong-token'),/restored/);
});
test('Leaving a battle withdraws only the leaver corps and supports team victory / rematch',()=>{
 const {m,room}=readyRoom(2);room.players.forEach(p=>m.handle(room,p,{type:'deployed',ready:true}));const red=room.players[1];m.leave(room,red);m.tick(.05);assert.equal(room.phase,'result');assert.equal(room.battle.result,'victory');assert.equal(room.battle.units.filter(u=>u.team===0&&u.routed).length,0);
 m.handle(room,room.players[0],{type:'rematch'});assert.equal(room.phase,'lobby');assert.equal(room.battle,null);assert.equal(room.players.length,1);
});
test('Abandoned rooms expire without deleting a connected match',()=>{let now=0;const m=new RoomManager({now:()=>now}),{room,player}=m.create('Host');m.disconnect(room,player);now=601000;m.tick(.05);assert.equal(m.rooms.size,0);const a=m.create('Active');now+=700000;m.tick(.05);assert.ok(m.rooms.has(a.room.code));});
test('Four corps per side exchange fire under human-issued orders with valid combat state',()=>{
 const {m,room}=readyRoom();room.players.forEach(p=>m.handle(room,p,{type:'deployed',ready:true}));
 room.battle.units.forEach(u=>u.x=FIELD.width*(u.team?.55:.45));for(const p of room.players)m.handle(room,p,{type:'command',action:'attack',ids:room.battle.units.filter(u=>u.owner===p.id).map(u=>u.id),point:{x:p.team?25:75,y:30}});
 for(let i=0;i<2000&&room.phase==='battle';i++)m.tick(.05);
 assert.ok(room.battle.shots>0);assert.ok(room.battle.time>0);
 for(const u of room.battle.units){assert.ok(Number.isFinite(u.x)&&Number.isFinite(u.y));assert.ok(u.hp>=0);assert.ok(u.ammo>=0);assert.ok(u.stock>=0);}
});

class Client{
 constructor(url){this.ws=new WebSocket(url);this.messages=[];this.waiters=[];this.ws.on('message',raw=>{let m=JSON.parse(raw);if(m.type==='state')this.room=m.room;else if(m.type==='delta'){this.room=applyRoomDelta(this.room,m.patch);m={type:'state',room:this.room};}this.messages.push(m);for(const w of [...this.waiters])if(w.predicate(m)){this.waiters.splice(this.waiters.indexOf(w),1);clearTimeout(w.timeout);w.resolve(m);}});}
 async open(){await new Promise((resolve,reject)=>{this.ws.once('open',resolve);this.ws.once('error',reject);});}
 send(m){this.ws.send(JSON.stringify({protocol:FIELD.protocol,...m}));}
 wait(predicate,from=0){const found=this.messages.slice(from).find(predicate);if(found)return Promise.resolve(found);return new Promise((resolve,reject)=>{const w={predicate,resolve,timeout:setTimeout(()=>{this.waiters=this.waiters.filter(x=>x!==w);reject(new Error('Timed out waiting for room message'));},5000)};this.waiters.push(w);});}
}
test('Eight real WebSocket clients join, deploy, receive shared state, reject forgery, and resume',async()=>{
 const app=await startServer({port:0,host:'127.0.0.1',tickMs:25,broadcastMs:50}),clients=[];
 try{
  const url=`ws://127.0.0.1:${app.port}/ws`;
  for(let i=0;i<8;i++){const c=new Client(url);clients.push(c);await c.open();c.send(i?{type:'join',code:clients[0].welcome.code,name:'Player '+i}:{type:'create',name:'Host'});c.welcome=await c.wait(m=>m.type==='welcome');}
  const code=clients[0].welcome.code;
  const ninth=new Client(url);clients.push(ninth);await ninth.open();ninth.send({type:'join',code,name:'Overflow'});assert.match((await ninth.wait(m=>m.type==='error')).message,/full/);
  const oldClient=new Client(url);clients.push(oldClient);await oldClient.open();oldClient.send({type:'create',protocol:0,name:'Old version'});assert.match((await oldClient.wait(m=>m.type==='error')).message,/updated/);
  const eight=clients.slice(0,8);eight.forEach(c=>c.send({type:'ready',ready:true}));await eight[0].wait(m=>m.type==='state'&&m.room.players.every(p=>p.ready)&&m.room.players.length===8);
  eight[0].send({type:'start'});
  const states=await Promise.all(eight.map(c=>c.wait(m=>m.type==='state'&&m.room.phase==='deployment')));
  assert.ok(states.every(s=>s.room.battle.units.length===80));
  for(const c of eight)c.send({type:'deployed',ready:true});
  await Promise.all(eight.map(c=>c.wait(m=>m.type==='state'&&m.room.phase==='battle')));
  const host=eight[0],room=app.manager.get(code),owned=room.battle.units.find(u=>u.owner===host.welcome.id),foreign=room.battle.units.find(u=>u.owner!==host.welcome.id);
  const before=host.messages.length;host.send({type:'command',action:'move',ids:[foreign.id],point:{x:50,y:30}});assert.match((await host.wait(m=>m.type==='error',before)).message,/own corps/);
  const start=host.messages.length;host.send({type:'command',action:'move',ids:[owned.id],point:{x:48,y:22}});await host.wait(m=>m.type==='state'&&m.room.battle.units.find(u=>u.id===owned.id).order==='move',start);
  const resume=eight[3].welcome;eight[3].ws.close();await new Promise(resolve=>eight[3].ws.once('close',resolve));
  const returning=new Client(url);clients.push(returning);await returning.open();returning.send({type:'resume',code,token:resume.token});const welcome=await returning.wait(m=>m.type==='welcome');assert.equal(welcome.id,resume.id);assert.equal((await returning.wait(m=>m.type==='state')).room.players.length,8);
  for(const c of eight.slice(0,3))assert.equal(JSON.stringify(c.messages.filter(m=>m.type==='state')).includes(resume.token),false);
  const response=await fetch(`http://127.0.0.1:${app.port}/health`);assert.equal(response.status,200);assert.equal((await response.json()).maxPlayers,8);
  for(const file of ['/', '/app.mjs', '/multiplayer.mjs','/assets/line.png'])assert.equal((await fetch(`http://127.0.0.1:${app.port}${file}`)).status,200);
  assert.equal((await fetch(`http://127.0.0.1:${app.port}/../package.json`)).status,404);
 }finally{clients.forEach(c=>c.ws.terminate());await app.close();}
});
test('Browser transport saves a seat, reconnects, and clears an expired room cleanly',async()=>{
 const app=await startServer({port:0,host:'127.0.0.1'}),errors=[],storage=new Map();
 const previous={WebSocket:globalThis.WebSocket,location:globalThis.location,sessionStorage:globalThis.sessionStorage};
 globalThis.WebSocket=WebSocket;globalThis.location={protocol:'http:',origin:`http://127.0.0.1:${app.port}`};globalThis.sessionStorage={getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)};
 const changes=[];const net=new Multiplayer(()=>{for(const f of [...changes])f();},m=>errors.push(m));
 const waitFor=predicate=>new Promise((resolve,reject)=>{if(predicate()){resolve();return;}const timeout=setTimeout(()=>reject(new Error('Browser transport state timeout')),3000);const check=()=>{if(predicate()){clearTimeout(timeout);changes.splice(changes.indexOf(check),1);resolve();}};changes.push(check);});
 try{
  await net.connect(location.origin,{type:'create',name:'Browser commander'});await waitFor(()=>!!net.room);const id=net.id,code=net.code;
  assert.equal(net.player.name,'Browser commander');assert.equal(net.saved().id,id);
  net.socket.terminate();await waitFor(()=>!net.connected);await waitFor(()=>net.connected&&net.room?.players.find(p=>p.id===id)?.connected);assert.equal(net.id,id);assert.equal(net.room.code,code);
  net.stop();app.manager.rooms.delete(code);await net.resume();await waitFor(()=>net.room===null&&net.token===null);assert.equal(net.saved(),null);assert.ok(errors.includes('Room not found.'));
 }finally{net.stop();await app.close();for(const [k,v]of Object.entries(previous)){if(v===undefined)delete globalThis[k];else globalThis[k]=v;}}
});
