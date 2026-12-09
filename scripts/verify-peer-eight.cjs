const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const assert=require('node:assert/strict'),fs=require('node:fs/promises');
(async()=>{
 const {startServer}=await import('../server.mjs'),app=await startServer({host:'127.0.0.1',port:0});let browser;
 try{
  browser=await chromium.launch({executablePath:process.env.BROWSER_BINARY,headless:true,args:['--disable-background-timer-throttling','--disable-renderer-backgrounding','--disable-backgrounding-occluded-windows']});
  const pages=[],errors=[],sockets=[];
  for(let i=0;i<8;i++){
   const page=await browser.newPage();pages.push(page);page.on('pageerror',e=>errors.push(e.message));page.on('websocket',ws=>sockets.push(ws.url()));
   await page.route('**/peer-test',r=>r.fulfill({contentType:'text/html',body:'<h1>Eight native WebRTC clients — transport isolation</h1>'}));
   await page.goto('http://127.0.0.1:'+app.port+'/peer-test');
   await page.evaluate(async()=>{const {Multiplayer}=await import('/multiplayer.mjs');window.historyStates=new Map();window.net=new Multiplayer(n=>{if(n.room?.phase==='battle'){historyStates.set(n.room.battle.time,JSON.stringify(n.room.battle));if(historyStates.size>200)historyStates.delete(historyStates.keys().next().value);}},message=>window.lastError=message);});
  }
  const host=pages[0];await host.evaluate(()=>net.connect('peer',{type:'create',name:'Host',lanOnly:true}));await host.waitForFunction(()=>net.room);
  async function join(index){
   const offer=await host.evaluate(()=>net.peer.invitation());
   const answer=await pages[index].evaluate(offer=>net.connect('peer',{type:'join',name:'Commander',offer,lanOnly:true}),offer);
   await host.evaluate(answer=>net.peer.accept(answer),answer);
   await pages[index].waitForFunction(()=>net.connected&&net.room,null,{timeout:30000});
  }
  for(let i=1;i<8;i++){await join(i);console.log('Connected WebRTC player '+(i+1)+'/8');}
  await host.waitForFunction(()=>net.room.players.length===8);
  for(const p of pages)await p.evaluate(()=>net.send({type:'ready',ready:true}));
  await host.waitForFunction(()=>net.room.players.every(p=>p.ready));await host.evaluate(()=>net.send({type:'start'}));
  for(const p of pages){await p.waitForFunction(()=>net.room?.phase==='deployment');await p.evaluate(()=>net.send({type:'deployed',ready:true}));}
  await Promise.all(pages.map(p=>p.waitForFunction(()=>net.room?.phase==='battle')));
  const ids=await Promise.all(pages.map(p=>p.evaluate(()=>net.id)));assert.equal(new Set(ids).size,8);
  assert.equal(await host.evaluate(()=>net.room.battle.units.length),80);
  const start=await host.evaluate(()=>({time:net.room.battle.time,metrics:{...net.stats.host}}));
  await pages[1].evaluate(()=>{window.lastError=null;net.command('move',[net.room.battle.units.find(u=>u.owner!==net.id).id],{point:{x:60,y:60}});});
  await pages[1].waitForFunction(()=>!!lastError);
  const ownershipError=await pages[1].evaluate(()=>lastError);
  await pages[7].evaluate(()=>net.peer.closeLink(net.peer.links.keys().next().value));await join(7);
  assert.equal(await pages[7].evaluate(()=>net.id),ids[7]);
  const seconds=Number(process.argv[2]||30);await host.waitForTimeout(seconds*1000);
  // Freeze receipt histories locally: compare an identical simulation timestamp,
  // rather than incorrectly comparing independently arriving latest snapshots.
  const histories=await Promise.all(pages.map(p=>p.evaluate(()=>[...historyStates])));
  const common=histories[0].map(([t])=>t).reverse().find(t=>histories.every(h=>h.some(([time])=>time===t)));
  assert.ok(common>start.time);const states=histories.map(h=>h.find(([t])=>t===common)[1]);for(const state of states)assert.equal(state,states[0]);
  const end=await host.evaluate(()=>({time:net.room.battle.time,metrics:{...net.stats.host},owners:net.room.players.map(p=>({id:p.id,units:net.room.battle.units.filter(u=>u.owner===p.id).length}))}));
  const result={test:'eight native WebRTC clients; renderer intentionally excluded',players:8,units:80,seconds,simulationSeconds:end.time-start.time,metricsStart:start.metrics,metricsEnd:end.metrics,identicalBattleAt:common,resumedId:ids[7],ownershipError,owners:end.owners,webSockets:sockets.length,nodeRooms:app.manager.rooms.size,errors};
  assert.ok(end.owners.every(p=>p.units===10));assert.equal(sockets.length,0);assert.equal(app.manager.rooms.size,0);assert.deepEqual(errors,[]);
  await fs.mkdir('docs/verification/peer',{recursive:true});await fs.writeFile('docs/verification/peer/eight.json',JSON.stringify(result,null,2));console.log(JSON.stringify(result));
 }finally{await browser?.close();await app.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
