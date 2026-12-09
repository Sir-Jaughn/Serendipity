import {BrowserRoomHost} from './vendor/peer-host.mjs';
const pending=new Set();
const host=new BrowserRoomHost({onClose:(id,reason)=>postMessage({type:'close',id,reason})});
let last=performance.now(),debt=0,steps=0,dropped=0,lastMetrics=0;
const attach=id=>host.attach(id,text=>{
 if(pending.has(id))return false;
 pending.add(id);postMessage({type:'outbound',id,text});return true;
});
onmessage=event=>{
 const message=event.data;
 try{
  if(message.type==='attach')attach(message.id);
  else if(message.type==='input')host.receive(message.id,message.text);
  else if(message.type==='detach'){pending.delete(message.id);host.detach(message.id);}
  else if(message.type==='ack'){pending.delete(message.id);if(!message.ok)host.blocked(message.id);}
 }catch(error){postMessage({type:'host-error',message:error.message});}
};
setInterval(()=>{
 const now=performance.now(),total=debt+(now-last)/1000;last=now;dropped+=Math.max(0,total-10);debt=Math.min(10,total);
 let recovered=0;while(debt>=.05&&recovered<5){host.tick(.05);debt-=.05;recovered++;steps++;}
 if(now-lastMetrics>=1000){lastMetrics=now;postMessage({type:'metrics',metrics:{...host.metrics,simulationSteps:steps,simulationDebtSeconds:debt,droppedSimulationSeconds:dropped}});}
},50);
setInterval(()=>host.cast(),100);
