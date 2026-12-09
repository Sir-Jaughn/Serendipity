import {RoomManager} from './rooms.mjs';
import {FIELD} from './dist/data.mjs';
import {roomDelta} from './dist/wire.mjs';

const encoder=new TextEncoder();
export class BrowserRoomHost{
 constructor({now=()=>Date.now(),graceMs,onClose=()=>{}}={}){
  this.now=now;this.manager=new RoomManager({now,graceMs,maxRooms:1});this.peers=new Map();this.room=null;this.onClose=onClose;
  this.metrics={sentBytes:0,receivedBytes:0,fullSnapshots:0,deltaSnapshots:0,backpressureSkips:0};
 }
 attach(id,send){
  if(this.peers.size>=10||this.peers.has(id))throw Error('Browser host connection limit reached.');
  this.peers.set(id,{id,send,player:null,previous:null,seq:0,needsFull:true,window:this.now(),messages:0});
 }
 blocked(id){const p=this.peers.get(id);if(p)p.needsFull=true;}
 detach(id,{disconnect=true}={}){
  const peer=this.peers.get(id);if(!peer)return;this.peers.delete(id);
  if(disconnect&&peer.player&&this.room){this.manager.disconnect(this.room,peer.player);this.cast();}
 }
 write(peer,message){
  const text=typeof message==='string'?message:JSON.stringify(message);
  if(peer.send(text)===false){this.metrics.backpressureSkips++;return false;}
  this.metrics.sentBytes+=encoder.encode(text).length;return true;
 }
 receive(id,text){
  const peer=this.peers.get(id);if(!peer)return;
  try{
   const bytes=encoder.encode(text).length;this.metrics.receivedBytes+=bytes;if(bytes>32768)throw Error('Command is too large.');
   if(this.now()-peer.window>1000){peer.window=this.now();peer.messages=0;}if(++peer.messages>40)throw Error('Too many commands. Slow down.');
   const msg=JSON.parse(text);if(!msg||typeof msg!=='object'||Array.isArray(msg))throw Error('Invalid command.');
   if(['create','join','resume'].includes(msg.type)){
    if(msg.protocol!==FIELD.protocol)throw Error('The game was updated. Reload before joining.');
    if(peer.player)throw Error('Leave the current seat first.');
    if(msg.type==='create'){
     if(id!=='host'||this.room)throw Error('Only the hosting browser can create this room.');
     const result=this.manager.create(msg.name);this.room=result.room;peer.player=result.player;
    }else{
     if(!this.room||msg.code!==this.room.code)throw Error('Invitation belongs to another room.');
     peer.player=msg.type==='join'?this.manager.join(this.room.code,msg.name):this.manager.resume(msg.code,msg.token).player;
     for(const other of this.peers.values())if(other!==peer&&other.player===peer.player){
      this.detach(other.id,{disconnect:false});this.onClose(other.id,'This seat resumed in another tab.');
     }
    }
    this.write(peer,{type:'welcome',id:peer.player.id,token:peer.player.token,code:this.room.code});this.cast(true);return;
   }
   if(!this.room||!peer.player)throw Error('Join the room first.');
   if(msg.type==='ping'){this.write(peer,{type:'pong',sent:msg.sent});return;}
   if(msg.type==='resync'){peer.needsFull=true;this.cast(false,id);return;}
   if(msg.type==='leave'){this.manager.leave(this.room,peer.player);peer.player=null;peer.previous=null;this.write(peer,{type:'left'});this.cast();return;}
   this.manager.handle(this.room,peer.player,msg);this.cast();
  }catch(error){this.write(peer,{type:'error',message:error.message||'The command could not be processed.'});}
 }
 cast(force=false,recipient=null){
  if(!this.room)return;const views=new Map();
  for(const peer of this.peers.values()){
   if(recipient!==null&&peer.id!==recipient||!peer.player)continue;
   if(peer.player.departed){peer.player=null;peer.previous=null;this.write(peer,{type:'left'});continue;}
   const key=!this.room.battle?.fogOfWar?'all':peer.player.id===this.room.gmId?'gm':String(peer.player.team);
   let view=views.get(key);
   if(!view){view={room:structuredClone(this.manager.snapshot(this.room,peer.player)),full:null,patches:new Map()};views.set(key,view);}
   const full=force||peer.needsFull||!peer.previous||this.now()-(peer.lastFull??0)>3000||peer.previous.phase!==view.room.phase,seq=peer.seq+1;
   let payload;
   if(full){view.full??=JSON.stringify(view.room);payload='{"type":"state","seq":'+seq+',"room":'+view.full+'}';}
   else{
    let patch=view.patches.get(peer.previous);if(patch===undefined){patch=JSON.stringify(roomDelta(peer.previous,view.room));view.patches.set(peer.previous,patch);}
    payload='{"type":"delta","base":'+peer.seq+',"seq":'+seq+',"patch":'+patch+'}';
   }
   if(this.write(peer,payload)){peer.seq=seq;peer.previous=view.room;peer.needsFull=false;if(full){peer.lastFull=this.now();this.metrics.fullSnapshots++;}else this.metrics.deltaSnapshots++;}
  }
 }
 tick(dt){this.manager.tick(dt);}
}
