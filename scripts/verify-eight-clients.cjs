const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const {WebSocket,WebSocketServer}=require('ws'),http=require('node:http');
const assert=require('node:assert/strict'),fs=require('node:fs/promises');
const {monitorEventLoopDelay}=require('node:perf_hooks');
(async()=>{
 const {startServer}=await import('../server.mjs'),{applyRoomDelta}=await import('../dist/wire.mjs');
 const app=await startServer({host:'127.0.0.1',port:0}),upstream='http://127.0.0.1:'+app.port;
 const proxy=http.createServer((_request,response)=>{response.writeHead(404);response.end();});
 const gate=new WebSocketServer({server:proxy,path:'/ws'}),connections=new Set();
 let serial=0,delivered=0,resyncRequests=0;const browsers=[];
 gate.on('connection',client=>{
  const backend=new WebSocket(upstream.replace('http:','ws:')+'/ws'),pair={client,backend};connections.add(pair);
  const queued=[],channels={in:{queue:[],timer:null},out:{queue:[],timer:null}};
  function deliver(destination,data,direction){
   const channel=channels[direction],lag=60+(serial++%7)*10;
   const at=Math.max(Date.now()+lag,(channel.queue.at(-1)?.at??0)+1);
   channel.queue.push({at,data});
   function drain(){
    channel.timer=null;
    while(channel.queue.length&&channel.queue[0].at<=Date.now()){
     const packet=channel.queue.shift();
     if(destination.readyState===WebSocket.OPEN){destination.send(packet.data.toString());delivered++;}
    }
    if(channel.queue.length)channel.timer=setTimeout(drain,Math.max(1,channel.queue[0].at-Date.now()));
   }
   if(!channel.timer)channel.timer=setTimeout(drain,lag);
  }
  client.on('message',data=>{if(JSON.parse(data).type==='resync')resyncRequests++;if(backend.readyState===WebSocket.OPEN)deliver(backend,data,'in');else queued.push(data);});
  backend.on('open',()=>queued.forEach(data=>deliver(backend,data,'in')));
  backend.on('message',data=>deliver(client,data,'out'));
  client.on('error',()=>{});backend.on('error',()=>{});
  client.on('close',()=>{backend.terminate();connections.delete(pair);});
  backend.on('close',()=>{if(client.readyState===WebSocket.OPEN)client.close();});
 });
 await new Promise(resolve=>proxy.listen(0,'127.0.0.1',resolve));
 const origin='http://127.0.0.1:'+proxy.address().port;
 const {room,player:host}=app.manager.create('Commander 0');
 for(let i=1;i<8;i++)app.manager.join(room.code,'Commander '+i);
 const errors=[],pages=[],ticks=[],memory=[],failedRequests=[];
 const originalTick=app.manager.tick.bind(app.manager);
 app.manager.tick=dt=>{const start=performance.now();originalTick(dt);if(room.phase==='battle'&&!room.battle.paused)ticks.push(performance.now()-start);};
 const seconds=Number(process.argv[2]??120),shared=process.argv.includes('--shared'),output=process.argv.find(v=>v.startsWith('--output='))?.slice(9)??'docs/verification/combined';
 const rendering=!process.argv.includes('--no-render');
 const loop=monitorEventLoopDelay({resolution:20});loop.enable();let cpuProbe=null;
 await fs.mkdir(output,{recursive:true});
 try{
  for(const player of room.players){
   let browser=shared?browsers[0]:null;
   if(!browser){browser=await chromium.launch({executablePath:process.env.BROWSER_BINARY,headless:true,args:['--disable-background-timer-throttling','--disable-renderer-backgrounding','--disable-backgrounding-occluded-windows','--disable-features=CalculateNativeWinOcclusion']});browsers.push(browser);}
   const page=await browser.newPage({viewport:{width:800,height:600}});pages.push(page);
   page.on('pageerror',e=>errors.push(player.name+': '+e.message));
   page.on('console',m=>{if(m.type()==='error')errors.push(player.name+': '+m.text());});
   page.on('requestfailed',request=>failedRequests.push({player:player.name,url:request.url(),error:request.failure()?.errorText}));
   await page.addInitScript(seat=>{
    sessionStorage.setItem('serendipity-seat',JSON.stringify(seat));
    localStorage.setItem('serendipity-graphics-v1',JSON.stringify({preset:'low',options:{detail:0,shadow:0,vegetation:.25,particles:50,resolution:.65,aa:false,post:false,distance:350}}));
    window.auditMessages=[];
    const Native=WebSocket;window.WebSocket=class extends Native{
     constructor(...args){super(...args);this.addEventListener('message',e=>{
      const m=JSON.parse(e.data);if(m.type==='welcome')window.qaSeat=m.id;if(m.type==='state'||m.type==='delta'){
       auditMessages.push(m);if(auditMessages.length>128)auditMessages.shift();
      }
     });}
    };
   },{base:origin,code:room.code,token:player.token,id:player.id});
   await page.goto(upstream);await page.click('#musterOnline');await page.click('#resumeRoom');
   await page.waitForFunction(()=>document.querySelector('#currentRoomCode').textContent.length===6,null,{polling:100});
   console.log('Connected '+(rendering?'rendered':'network-only')+' browser '+pages.length+'/8');
  }
  // Diagnostic control: keep the same browser networking, UI, audio and relay,
  // but omit battlefield updates/draws. Never report this as a rendered test.
  if(!rendering)for(const page of pages)await page.evaluate(async()=>{const {Battlefield3D}=await import('/battlefield.mjs');Battlefield3D.prototype.render=function(){};});
  for(const p of room.players)app.manager.handle(room,p,{type:'ready',ready:true});
  app.manager.handle(room,host,{type:'start'});room.battle.paused=true;
  for(const p of pages)await p.waitForFunction(()=>serendipity.snapshot().units.length===80,null,{timeout:90000,polling:100});
  for(const p of room.players)app.manager.handle(room,p,{type:'deployed',ready:true});
  room.battle.paused=true;
  for(const [index,u] of room.battle.units.entries()){
   const lane=Math.floor((index%40)/10),slot=(index%40)%10,base=12+lane*76;
   Object.assign(u,{x:u.team?251:229,y:base+slot*14,ai:false,reload:0,deploy:20});
   if(slot<5)u.columns=42;
   else if(slot<8)Object.assign(u,{x:u.team?268:212,y:base+8+(slot-5)*24});
   else Object.assign(u,{x:u.team?282:198,y:base+35});
  }
  for(const page of pages){
   await page.waitForFunction(()=>serendipity.snapshot().phase==='battle',null,{polling:100});
   const client=await page.evaluate(()=>({id:qaSeat,cards:document.querySelectorAll('.unit-card[data-unit]').length,owned:serendipity.snapshot().units.filter(u=>u.owner===qaSeat).length}));
   assert.equal(client.id,room.players[pages.indexOf(page)].id);assert.equal(client.owned,10);
   await page.locator('.unit-card[data-unit]').first().click({timeout:90000});await page.click('#focusCamera');
  }
  room.battle.paused=false;
  await new Promise(resolve=>setTimeout(resolve,3000));
  room.battle.paused=true;
  if(process.argv.includes('--profile')){cpuProbe=await pages[0].context().newCDPSession(pages[0]);await cpuProbe.send('Profiler.enable');await cpuProbe.send('Profiler.setSamplingInterval',{interval:2000});await cpuProbe.send('Profiler.start');}
  await Promise.all(pages.map(page=>page.evaluate(()=>{
   window.frameSamples=[];window.probing=true;let previous,lastFrame=-1;
   function sample(now){const frame=serendipity.renderer().renderedFrames;if(frame!==lastFrame){if(previous!==undefined)frameSamples.push(now-previous);previous=now;lastFrame=frame;}if(probing)requestAnimationFrame(sample);}
   requestAnimationFrame(sample);
  })));
  // Startup/model compilation can leave fixed-step debt. Drain it while paused
  // so old catch-up work cannot inflate the active simulation-rate measurement.
  const drainUntil=performance.now()+30000;
  while(app.metrics.simulationDebtSeconds>.1){if(performance.now()>drainUntil)throw Error('Clock debt did not drain before measurement');await new Promise(resolve=>setTimeout(resolve,50));}
  await Promise.all(pages.map(page=>page.evaluate(()=>{frameSamples=[];})));
  const start=performance.now(),time=room.battle.time,bytes=app.metrics.sentBytes,cpu=process.cpuUsage(),clockStart={...app.metrics};ticks.length=0;loop.reset();
  room.battle.paused=false;
  let reconnected=false,charged=false;
  while(performance.now()-start<seconds*1000){
   const elapsed=(performance.now()-start)/1000;
   if(!reconnected&&elapsed>seconds*.4){
    [...connections][3].client.terminate();reconnected=true;console.log('Forced a connection loss and automatic resume');
   }
   if(!charged&&elapsed>seconds*.65){
    for(const u of room.battle.units.filter(u=>u.kind==='hussar')){
     u.order='charge';u.target=room.battle.units.find(v=>v.team!==u.team&&v.kind==='line'&&Math.abs(v.y-u.y)<15)?.id??null;
    }charged=true;
   }
   if(memory.length===0||elapsed>memory.at(-1).seconds+20){
    memory.push({seconds:elapsed,heapMB:process.memoryUsage().heapUsed/1048576,rssMB:process.memoryUsage().rss/1048576});
    console.log('Eight browsers at '+Math.round(elapsed)+'s, simulation '+(room.battle.time-time).toFixed(1)+'s');
   }
   await new Promise(resolve=>setTimeout(resolve,1000));
  }
  const elapsed=(performance.now()-start)/1000,cost=process.cpuUsage(cpu),clockAtPause={...app.metrics},loopP95Ms=loop.percentile(95)/1e6;room.battle.paused=true;
  await Promise.all(pages.map(page=>page.evaluate(()=>{probing=false;})));
  let clientCpu=null;
  if(cpuProbe){
   const {profile}=await cpuProbe.send('Profiler.stop');await fs.writeFile(output+'/client-1.cpuprofile',JSON.stringify(profile));
   const samples=new Map();for(let i=0;i<(profile.samples?.length??0);i++)samples.set(profile.samples[i],(samples.get(profile.samples[i])??0)+(profile.timeDeltas[i]??0));
   const rows=new Map();for(const node of profile.nodes){const frame=node.callFrame,key=JSON.stringify(frame),row=rows.get(key)??{name:frame.functionName||'(anonymous)',file:frame.url.replace(upstream,''),line:frame.lineNumber+1,selfMs:0};row.selfMs+=(samples.get(node.id)??0)/1000;rows.set(key,row);}
   clientCpu={durationMs:(profile.endTime-profile.startTime)/1000,hotspots:[...rows.values()].sort((a,b)=>b.selfMs-a.selfMs).slice(0,20)};
   await fs.writeFile(output+'/client-profile.json',JSON.stringify(clientCpu,null,2));
  }
  const states=[],frames=[];
  for(const page of pages){
   await page.waitForFunction(t=>serendipity.snapshot().paused&&serendipity.snapshot().time===t,room.battle.time,{timeout:30000,polling:100});
   const data=await page.evaluate(()=>{
    probing=false;const sorted=[...frameSamples].sort((a,b)=>a-b);
    return {messages:auditMessages.slice(auditMessages.findLastIndex(m=>m.type==='state')),frames:{count:sorted.length,fps:sorted.length?1000*sorted.length/sorted.reduce((n,v)=>n+v,0):0,p95Ms:sorted[Math.floor(sorted.length*.95)],renderer:serendipity.renderer()},network:serendipity.network()};
   });
   const full=data.messages.findLastIndex(m=>m.type==='state');assert.ok(full>=0);
   let view=data.messages[full].room,sequence=data.messages[full].seq;
   for(const message of data.messages.slice(full+1)){assert.equal(message.base,sequence);view=applyRoomDelta(view,message.patch);sequence=message.seq;}
   assert.deepEqual(view.battle,JSON.parse(JSON.stringify(room.battle)));states.push(view.battle.time);
   if(rendering)assert.ok(data.frames.count>0);assert.equal(data.frames.renderer.contextLost,false);await page.screenshot({path:output+'/client-'+(pages.indexOf(page)+1)+'.png'});frames.push({...data.frames,network:data.network});
  }
  await pages[0].screenshot({path:output+'/eight-browsers.png'});ticks.sort((a,b)=>a-b);
  const report={clients:8,renderedClients:rendering?8:0,measurementMode:rendering?'rendered':'network-and-ui-only',browserProcesses:browsers.length,seconds:elapsed,simulatedSeconds:room.battle.time-time,
   simulationHz:ticks.length/elapsed,oneWayDelayMs:[60,120],orderedDelivery:true,resyncRequests,forcedReconnect:reconnected,
   charged,regiments:80,synchronizedClients:states.length,perClientKiBps:(clockAtPause.sentBytes-bytes)/8/1024/elapsed,
   serverMeanTickMs:ticks.reduce((n,v)=>n+v,0)/ticks.length,serverP95TickMs:ticks[Math.floor(ticks.length*.95)],
   simulationDebtSeconds:clockAtPause.simulationDebtSeconds,maximumSimulationDebtSeconds:clockAtPause.maximumSimulationDebtSeconds,droppedSimulationSeconds:clockAtPause.droppedSimulationSeconds-clockStart.droppedSimulationSeconds,nodeCorePercent:(cost.user+cost.system)/10000/elapsed,backpressureSkips:clockAtPause.backpressureSkips,eventLoopP95Ms:loopP95Ms,clockStart,clockAtPause,clientCpu,
   memory,frames,deliveredMessages:delivered,failedRequests,errors};
  await fs.writeFile(output+'/eight-clients.json',JSON.stringify(report,null,2));
  console.log(JSON.stringify({...report,frames:frames.map(f=>({fps:f.fps,p95Ms:f.p95Ms,latency:f.network.latency})),memory}));
  assert.equal(resyncRequests,0,'ordered relay caused an unexpected delta gap');assert.deepEqual(errors,[]);assert.ok(report.simulatedSeconds/elapsed>.9,'simulation lagged under shared-machine load');
 }catch(error){
  const diagnostics=await Promise.allSettled(pages.map(page=>page.evaluate(()=>({phase:window.serendipity?.snapshot().phase,units:window.serendipity?.snapshot().units.length,id:window.qaSeat,cards:document.querySelectorAll('.unit-card[data-unit]').length,network:window.serendipity?.network(),latest:window.auditMessages?.at(-1)?.type}))));
  console.log(JSON.stringify({error:error.message,serverPhase:room.phase,serverUnits:room.battle?.units.length,errors,diagnostics}));
  throw error;
 }finally{
  loop.disable();
  await Promise.allSettled(browsers.map(browser=>browser.close()));for(const c of connections){c.client.terminate();c.backend.terminate();}
  await new Promise(resolve=>gate.close(resolve));await new Promise(resolve=>proxy.close(resolve));await app.close();
 }
})().catch(e=>{console.error(e);process.exitCode=1;});
