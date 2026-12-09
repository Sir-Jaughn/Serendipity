import test from 'node:test';
import assert from 'node:assert/strict';
import {startServer} from './server.mjs';
import {setTimeout as delay} from 'node:timers/promises';

for(const stallMs of [400,3200])test(`fixed-step clock recovers a ${stallMs}ms scheduling stall without discarding battle time`,async()=>{
 const app=await startServer({host:'127.0.0.1',port:0});
 let simulated=0;app.manager.tick=dt=>{assert.equal(dt,.05);simulated+=dt;};
 try{
  await delay(80);const before=simulated,start=performance.now();
  while(performance.now()-start<stallMs){}
  const recoveryMs=stallMs>1000?1100:180;await delay(recoveryMs);
  assert.ok(simulated-before>=(stallMs+recoveryMs)/1000-.15,'short stalls must remain queued for catch-up');
  assert.ok(app.metrics.maximumSimulationDebtSeconds>=stallMs/1000-.06);
  assert.equal(app.metrics.droppedSimulationSeconds,0);
  assert.ok(app.metrics.simulationDebtSeconds<.1);
 }finally{await app.close();}
});
