import {applyRoomDelta} from './wire.mjs';
import {FIELD} from './data.mjs';
import {PeerSession} from './peer-session.mjs';
// Room transport only: simulation and authorization run on the Node or browser host.
export class Multiplayer{
 constructor(onChange,onError){this.onChange=onChange;this.onError=onError;this.socket=null;this.peer=null;this.room=null;this.id=null;this.token=null;this.code=null;this.base=null;this.connected=false;this.retry=0;this.intent=null;this.stopped=true;this.timer=null;this.seq=0;this.stats={receivedBytes:0,sentBytes:0,latency:0};}
 get player(){return this.room?.players.find(p=>p.id===this.id);}
 get inMatch(){return !!this.room?.battle;}
 saved(){try{return JSON.parse(sessionStorage.getItem('serendipity-seat')||'null');}catch{return null;}}
 save(){try{sessionStorage.setItem('serendipity-seat',JSON.stringify({base:this.base,code:this.code,token:this.token,id:this.id,hosted:!!this.peer?.hosting}));}catch{}}
 forget(){try{sessionStorage.removeItem('serendipity-seat');}catch{}}
 async connect(base,intent){
  this.stop();if(intent.type!=='resume'){this.room=null;this.id=null;this.token=null;this.code=null;}this.seq=0;
  if(base==='peer'){
   this.base='peer';this.intent=intent;this.stopped=false;this.handshaking=true;this.peer=new PeerSession(this,{lanOnly:intent.lanOnly===true});
   try{return await this.peer.start(intent);}catch(error){this.stop();throw error;}
  }
  let url;try{url=new URL(base||location.origin);}catch{throw new Error('Enter a valid multiplayer server URL.');}
  if(!['http:','https:'].includes(url.protocol)||url.username||url.password||url.pathname!=='/'||url.search||url.hash)throw new Error('Use a server origin such as https://your-game.onrender.com.');
  if(location.protocol==='https:'&&url.protocol!=='https:')throw new Error('This page needs an HTTPS multiplayer server.');
  this.base=url.origin;this.intent=intent;this.stopped=false;this.open();
 }
 open(){
  if(this.stopped)return;const ws=new WebSocket(this.base.replace(/^http/,'ws')+'/ws');this.socket=ws;
  ws.onopen=()=>{if(ws!==this.socket)return;this.connected=true;this.handshaking=true;this.seq=0;ws.send(JSON.stringify({...(this.token?{type:'resume',code:this.code,token:this.token}:this.intent),protocol:FIELD.protocol}));this.onChange(this);};
  ws.onmessage=e=>{if(ws===this.socket)this.receivePacket(e.data);};
  ws.onerror=()=>{if(!this.room)this.onError('Cannot reach the multiplayer server. Open the Node server URL directly; a separate frontend must be listed in the server ALLOWED_ORIGINS setting.');};
  ws.onclose=e=>{
   if(ws!==this.socket)return;this.connected=false;this.onChange(this);
   if(e.code===4001){this.stopped=true;this.onError('This seat was opened in another tab.');return;}
   if(!this.stopped&&this.token){this.retry++;this.timer=setTimeout(()=>this.open(),Math.min(10000,1000*2**Math.min(4,this.retry)));}
   else if(!this.stopped)this.onError('Connection closed. Check the server address and try again.');
  };
 }
 receivePacket(text){
  this.stats.receivedBytes+=new TextEncoder().encode(text).length;let msg;try{msg=JSON.parse(text);}catch{return;}
  if(msg.type==='welcome'){this.handshaking=false;this.id=msg.id;this.token=msg.token;this.code=msg.code;this.save();}
  else if(msg.type==='state'){this.room=msg.room;this.seq=msg.seq??0;this.retry=0;this.lastStateAt=performance.now();}
  else if(msg.type==='delta'){if(msg.base!==this.seq||!this.room){this.send({type:'resync'});return;}this.room=applyRoomDelta(this.room,msg.patch);this.seq=msg.seq;this.lastStateAt=performance.now();}
  else if(msg.type==='pong'){this.stats.latency=Date.now()-msg.sent;return;}
  else if(msg.type==='left'){this.stop();this.forget();this.room=null;this.id=null;this.token=null;this.code=null;}
  else if(msg.type==='error'){this.onError(msg.message);if(this.handshaking){this.stop();if(this.token){this.forget();this.room=null;this.id=null;this.token=null;this.code=null;}}}
  this.onChange(this);
 }
 send(msg){if(this.peer){if(!this.connected){this.onError('Direct connection is not ready.');return false;}return this.peer.send(msg);}if(!this.connected||this.socket?.readyState!==WebSocket.OPEN){this.onError('Disconnected: waiting to reconnect. Orders have not been sent.');return false;}const payload=JSON.stringify(msg);if(this.socket.bufferedAmount>65536){this.onError('Connection is congested; retry the order shortly.');return false;}this.stats.sentBytes+=new TextEncoder().encode(payload).length;this.socket.send(payload);return true;}
 command(action,ids=[],extra={}){return this.send({type:'command',action,ids,...extra});}
 resume(offer){const saved=this.saved();if(!saved)throw new Error('No saved seat.');if(saved.hosted)throw new Error('The old hosting tab is required. Create a new room if it has closed.');this.token=saved.token;this.code=saved.code;this.id=saved.id;return this.connect(saved.base,{type:'resume',code:saved.code,token:saved.token,offer});}
 leave(){if(this.connected&&!this.peer?.hosting){this.forget();this.send({type:'leave'});}else{this.stop();this.forget();this.room=null;this.id=null;this.token=null;this.code=null;this.onChange(this);}}
 stop(){this.stopped=true;clearTimeout(this.timer);this.peer?.stop();this.peer=null;if(this.socket){this.socket.onclose=null;this.socket.close();}this.socket=null;this.connected=false;}
}
