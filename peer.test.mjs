import test from 'node:test';
import assert from 'node:assert/strict';
import {BrowserRoomHost} from './peer-host.mjs';
import {packetFrames,PeerAssembler,MAX_PEER_MESSAGE} from './dist/peer-packets.mjs';
import {FIELD} from './dist/data.mjs';
import {applyRoomDelta} from './dist/wire.mjs';
import {encodeInvite,decodeInvite,PeerSession} from './dist/peer-session.mjs';
test('invitation links reject stale protocols and malformed payloads without relay fallback',()=>{
 const invitation={kind:'offer',protocol:FIELD.protocol,id:'a'.repeat(24),code:'ABC123',description:{type:'offer',sdp:'test'}};
 const code=encodeInvite(invitation);assert.deepEqual(decodeInvite('https://example.test/game/#peer='+encodeURIComponent(code),'offer'),invitation);
 assert.throws(()=>decodeInvite(code,'answer'),/match/);
 assert.throws(()=>decodeInvite(encodeInvite({...invitation,protocol:FIELD.protocol-1}),'offer'),/match/);
 assert.throws(()=>decodeInvite('SCOW1:invalid','offer'),/invalid/);
 assert.throws(()=>decodeInvite('x'.repeat(150001),'offer'),/complete/);
 assert.deepEqual(new PeerSession({}, {lanOnly:true}).config().iceServers,[]);
 assert.ok(new PeerSession({}).config().iceServers.every(s=>!s.urls.startsWith('turn')));
});
test('peer framing preserves large snapshots and Unicode across packet boundaries',()=>{
 const text=JSON.stringify({name:'Commander 🐉 日本'.repeat(2000),files:'A'.repeat(100000)}),assembler=new PeerAssembler();
 const frames=packetFrames(text,42);assert.ok(frames.length>1);let result;for(const frame of frames)result=assembler.accept(frame);
 assert.equal(result,text);assert.equal(assembler.parts.length,0);
 assert.throws(()=>packetFrames('A'.repeat(MAX_PEER_MESSAGE+1)),/large/);
 assert.throws(()=>new PeerAssembler().accept(frames[1]),/first/);
 const broken=new PeerAssembler();broken.accept(frames[0]);assert.throws(()=>broken.accept(frames[0]),/order/);
});
function fixture(){
 let now=1000;const host=new BrowserRoomHost({now:()=>now}),clients=[];
 for(let i=0;i<8;i++){
  const client={id:i?'guest-'+i:'host',messages:[],room:null,seq:0,blocked:false};clients.push(client);
  host.attach(client.id,text=>{if(client.blocked)return false;const message=JSON.parse(text);client.messages.push(message);if(message.type==='welcome')client.seat=message;
   if(message.type==='state'){client.room=message.room;client.seq=message.seq;}
   if(message.type==='delta'){assert.equal(message.base,client.seq);client.room=applyRoomDelta(client.room,message.patch);client.seq=message.seq;}return true;});
  host.receive(client.id,JSON.stringify({type:i?'join':'create',name:'Commander '+i,code:host.room?.code,protocol:FIELD.protocol}));
 }
 return {host,clients,advance:ms=>{now+=ms;}};
}
test('browser authority preserves eight independent owners, full state recovery and command validation',()=>{
 const {host,clients,advance}=fixture(),r=host.room;
 assert.equal(r.players.length,8);assert.equal(new Set(r.players.map(p=>p.token)).size,8);
 for(const p of r.players)host.manager.handle(r,p,{type:'ready',ready:true});host.manager.handle(r,r.players[0],{type:'start'});host.cast();
 assert.equal(r.battle.units.length,80);
 const foreign=r.battle.units.find(u=>u.owner!==clients[1].seat.id),before={x:foreign.x,y:foreign.y};
 host.receive(clients[1].id,JSON.stringify({type:'command',action:'move',ids:[foreign.id],point:{x:60,y:60}}));
 assert.equal(clients[1].messages.at(-1).type,'error');assert.deepEqual({x:foreign.x,y:foreign.y},before);
 clients[2].blocked=true;host.cast();clients[2].blocked=false;advance(100);host.cast();
 for(const client of clients)assert.deepEqual(client.room.battle,JSON.parse(JSON.stringify(r.battle)));
 const count=clients[0].messages.length;host.receive(clients[3].id,JSON.stringify({type:'resync'}));assert.equal(clients[0].messages.length,count);
 assert.equal(clients[3].messages.at(-1).type,'state');
 assert.ok(host.metrics.backpressureSkips>0);
});
test('browser authority keeps fog-private enemies and resume tokens out of guest snapshots',()=>{
 const {host,clients}=fixture(),r=host.room;
 for(const p of r.players)host.manager.handle(r,p,{type:'ready',ready:true});host.manager.handle(r,r.players[0],{type:'start'});
 r.battle.fogOfWar=true;
 for(const u of [...r.battle.units,...r.battle.playerCommanders]){u.x=u.team?470:10;u.y=100;}
 host.cast(true);
 const view=clients[0].room;assert.ok(view.battle.units.every(u=>u.team===0));
 for(const player of view.players){assert.equal(player.token,undefined);assert.equal(player.lastSeen,undefined);}
 const old=clients[1].seat;host.detach(clients[1].id);
 const resumed=[];host.attach('resumed',text=>{resumed.push(JSON.parse(text));return true;});
 host.receive('resumed',JSON.stringify({type:'resume',code:r.code,token:old.token,protocol:FIELD.protocol}));
 assert.equal(resumed.find(m=>m.type==='welcome').id,old.id);
});
