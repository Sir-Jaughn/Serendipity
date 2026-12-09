import {FIELD} from './data.mjs';
import {randomHex} from './identity.mjs';
import {packetFrames,PeerAssembler,MAX_PEER_MESSAGE} from './peer-packets.mjs';

const PREFIX='SCOW1:';
export function encodeInvite(value){
 const bytes=new TextEncoder().encode(JSON.stringify(value));let binary='';for(const byte of bytes)binary+=String.fromCharCode(byte);
 return PREFIX+btoa(binary).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
}
export function decodeInvite(text,kind){
 if(typeof text==='string'&&/^https?:\/\//.test(text.trim())){try{text=new URLSearchParams(new URL(text.trim()).hash.slice(1)).get('peer');}catch{throw Error('Invalid invitation link.');}}
 if(typeof text!=='string'||text.length>150000||!text.trim().startsWith(PREFIX))throw Error('Paste a complete browser invitation or reply.');
 let value;
 try{const binary=atob(text.trim().slice(PREFIX.length).replaceAll('-','+').replaceAll('_','/'));value=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(Uint8Array.from(binary,c=>c.charCodeAt(0))));}catch{throw Error('This browser invitation is incomplete or invalid.');}
 if(value.kind!==kind||value.protocol!==FIELD.protocol||!/^[a-f0-9]{24}$/.test(value.id??'')||!/^[A-F0-9]{6}$/.test(value.code??'')||value.description?.type!==(kind==='offer'?'offer':'answer')||typeof value.description.sdp!=='string'||value.description.sdp.length>100000)throw Error('Invitation type or game version does not match. Reload both games.');
 return value;
}
async function gather(pc){
 if(pc.iceGatheringState==='complete')return;
 await new Promise(resolve=>{
  const done=()=>{clearTimeout(timer);pc.removeEventListener('icegatheringstatechange',changed);resolve();};
  const changed=()=>{if(pc.iceGatheringState==='complete')done();};
  const timer=setTimeout(done,7000);pc.addEventListener('icegatheringstatechange',changed);
 });
}
export class PeerSession{
 constructor(owner,{lanOnly=false}={}){this.owner=owner;this.lanOnly=lanOnly;this.links=new Map();this.worker=null;this.hosting=false;this.stopped=false;this.serial=0;this.pending=null;}
 config(){return {iceServers:this.lanOnly?[]:[{urls:'stun:stun.l.google.com:19302'}],bundlePolicy:'max-bundle'};}
 async start(intent){
  if(typeof RTCPeerConnection==='undefined'||typeof Worker==='undefined')throw Error('This browser needs WebRTC and Web Workers for browser-hosted play.');
  if(intent.type==='create'){
   this.hosting=true;this.owner.connected=true;
   this.worker=new Worker(new URL('./peer-authority-worker.mjs',import.meta.url),{type:'module'});
   this.worker.onerror=()=>this.owner.onError('The browser host could not start. Reload and try again.');
   this.worker.onmessage=event=>{
    if(this.stopped)return;const m=event.data;
    if(m.type==='metrics'){this.owner.stats.host=m.metrics;return;}
    if(m.type==='host-error'){this.owner.onError(m.message);return;}
    if(m.type==='close'){this.closeLink(m.id);return;}
    if(m.type==='outbound'){
     let ok=false;
     if(m.id==='host'){this.owner.receivePacket(m.text);ok=true;}
     else{const link=this.links.get(m.id);if(link)ok=this.transmit(link,m.text);}
     this.worker?.postMessage({type:'ack',id:m.id,ok});
    }
   };
   this.worker.postMessage({type:'attach',id:'host'});this.worker.postMessage({type:'input',id:'host',text:JSON.stringify({...intent,protocol:FIELD.protocol})});return;
  }
  if(!intent.offer)throw Error('Paste a fresh invitation from the hosting player to reconnect.');
  const invite=decodeInvite(intent.offer,'offer');this.owner.code=invite.code;
  const link=this.newLink(invite.id);link.intent=intent;
  const saved=this.owner.saved();
  if(intent.type==='join'&&saved?.base==='peer'&&!saved.hosted&&saved.code===invite.code)link.intent={type:'resume',token:saved.token,code:saved.code};
  link.pc.ondatachannel=event=>this.bind(link,event.channel);
  await link.pc.setRemoteDescription(invite.description);await link.pc.setLocalDescription(await link.pc.createAnswer());await gather(link.pc);
  return encodeInvite({kind:'answer',protocol:FIELD.protocol,id:invite.id,code:invite.code,description:link.pc.localDescription.toJSON()});
 }
 newLink(id){
  const pc=new RTCPeerConnection(this.config()),link={id,pc,channel:null,assembler:new PeerAssembler({limit:this.hosting?32768:MAX_PEER_MESSAGE}),attached:false,frames:0,window:Date.now()};
  this.links.set(id,link);
  pc.onconnectionstatechange=()=>{
   if(this.stopped)return;
   if(pc.connectionState==='failed'){
    this.owner.onError('Direct connection failed. Try the same LAN or another network. This mode does not use paid relays.');this.closeLink(id);
   }
  };
  link.timeout=setTimeout(()=>{if(pc.connectionState!=='connected'){this.owner.onError('The invitation timed out. Create a fresh invitation; restrictive networks may block direct connections.');this.closeLink(id);}},120000);
  return link;
 }
 bind(link,channel){
  link.channel=channel;channel.binaryType='arraybuffer';
  channel.onopen=()=>{
   if(this.stopped)return;clearTimeout(link.timeout);
   if(this.hosting){link.attached=true;this.worker.postMessage({type:'attach',id:link.id});if(this.pending===link.id)this.pending=null;}
   else{
    this.owner.connected=true;this.owner.handshaking=true;this.owner.onChange(this.owner);
    this.transmit(link,JSON.stringify({...link.intent,offer:undefined,code:this.owner.code,protocol:FIELD.protocol}));
   }
  };
  channel.onmessage=event=>{
   if(this.stopped)return;
   try{
    if(Date.now()-link.window>1000){link.window=Date.now();link.frames=0;}if(this.hosting&&++link.frames>200)throw Error('Peer is sending too many packets.');
    const text=link.assembler.accept(event.data);if(text===null)return;
    if(this.hosting)this.worker.postMessage({type:'input',id:link.id,text});
    else this.owner.receivePacket(text);
   }catch(error){this.owner.onError(error.message);this.closeLink(link.id);}
  };
  channel.onclose=()=>{if(!this.stopped)this.closeLink(link.id);};
  channel.onerror=()=>{if(!this.stopped)this.owner.onError('A direct player connection was interrupted.');};
 }
 transmit(link,text){
  const channel=link?.channel;if(channel?.readyState!=='open'||channel.bufferedAmount>2*MAX_PEER_MESSAGE)return false;
  try{for(const frame of packetFrames(text,++this.serial))channel.send(frame);return true;}catch{return false;}
 }
 send(message){
  if(this.stopped)return false;const text=JSON.stringify(message);
  if(new TextEncoder().encode(text).length>32768){this.owner.onError('Command is too large.');return false;}
  let sent;
  if(this.hosting){this.worker.postMessage({type:'input',id:'host',text});sent=true;}
  else sent=this.transmit(this.links.values().next().value,text);
  if(sent)this.owner.stats.sentBytes+=new TextEncoder().encode(text).length;
  else this.owner.onError('Direct connection is not ready. Reconnect with a fresh invitation.');
  return sent;
 }
 async invitation(){
  if(!this.hosting||!this.owner.room)throw Error('Only the hosting browser can create invitations.');
  if(this.pending)this.closeLink(this.pending);
  if(this.links.size>=9)throw Error('The browser room already has its maximum connections.');
  const id=randomHex(12),link=this.newLink(id);this.pending=id;this.bind(link,link.pc.createDataChannel('serendipity',{ordered:true}));
  await link.pc.setLocalDescription(await link.pc.createOffer());await gather(link.pc);
  if(this.stopped)throw Error('The room was closed.');
  return encodeInvite({kind:'offer',protocol:FIELD.protocol,id,code:this.owner.room.code,description:link.pc.localDescription.toJSON()});
 }
 async accept(text){
  if(!this.hosting)throw Error('Only the hosting browser can accept a reply.');
  const reply=decodeInvite(text,'answer'),link=this.links.get(reply.id);
  if(!link||reply.code!==this.owner.room?.code)throw Error('This reply is for an expired invitation or another room.');
  await link.pc.setRemoteDescription(reply.description);
 }
 closeLink(id){
  const link=this.links.get(id);if(!link)return;this.links.delete(id);if(this.pending===id)this.pending=null;
  clearTimeout(link.timeout);link.channel?.close();link.pc.close();link.assembler.reset();
  if(this.hosting){if(link.attached)this.worker?.postMessage({type:'detach',id});}
  else{this.owner.connected=false;this.owner.onChange(this.owner);this.owner.onError('The host connection closed. Ask for a fresh invitation to resume. If the hosting tab closed, the room has ended.');}
 }
 stop(){
  this.stopped=true;for(const link of this.links.values()){clearTimeout(link.timeout);link.channel?.close();link.pc.close();}this.links.clear();this.worker?.terminate();this.worker=null;
 }
}
