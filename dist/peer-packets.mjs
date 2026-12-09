export const MAX_PEER_MESSAGE=2*1024*1024;
export const PEER_CHUNK=12*1024;
const HEADER=12,MAGIC=0x5343;
const encoder=new TextEncoder(),decoder=new TextDecoder('utf-8',{fatal:true});
export function packetFrames(text,id=0){
 const bytes=encoder.encode(text);if(!bytes.length||bytes.length>MAX_PEER_MESSAGE)throw Error('Peer message is too large.');
 const total=Math.ceil(bytes.length/PEER_CHUNK),frames=[];
 for(let index=0;index<total;index++){
  const part=bytes.subarray(index*PEER_CHUNK,(index+1)*PEER_CHUNK),frame=new ArrayBuffer(HEADER+part.length),view=new DataView(frame);
  view.setUint16(0,MAGIC);view.setUint16(2,index);view.setUint16(4,total);view.setUint16(6,0);view.setUint32(8,id);
  new Uint8Array(frame,HEADER).set(part);frames.push(frame);
 }
 return frames;
}
export class PeerAssembler{
 constructor({limit=MAX_PEER_MESSAGE,now=()=>performance.now()}={}){this.limit=limit;this.now=now;this.reset();}
 reset(){this.parts=[];this.index=0;this.bytes=0;this.id=null;this.started=0;}
 accept(frame){
  if(!(frame instanceof ArrayBuffer)||frame.byteLength<=HEADER||frame.byteLength>HEADER+PEER_CHUNK)throw Error('Invalid peer packet.');
  const view=new DataView(frame),index=view.getUint16(2),total=view.getUint16(4),id=view.getUint32(8);
  if(view.getUint16(0)!==MAGIC||!total||total>Math.ceil(this.limit/PEER_CHUNK)||index>=total)throw Error('Invalid peer packet header.');
  if(this.id!==null&&this.now()-this.started>10000)this.reset();
  if(this.id===null){if(index!==0)throw Error('Missing first peer packet.');this.id=id;this.total=total;this.started=this.now();}
  if(id!==this.id||index!==this.index||total!==this.total)throw Error('Out-of-order peer packet.');
  const data=new Uint8Array(frame,HEADER);this.bytes+=data.length;if(this.bytes>this.limit)throw Error('Peer message limit exceeded.');
  this.parts.push(data);this.index++;
  if(this.index!==total)return null;
  const bytes=new Uint8Array(this.bytes);let offset=0;for(const part of this.parts){bytes.set(part,offset);offset+=part.length;}
  this.reset();return decoder.decode(bytes);
 }
}
