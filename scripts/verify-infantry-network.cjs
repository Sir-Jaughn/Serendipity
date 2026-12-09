const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const {WebSocket}=require('ws'),assert=require('node:assert/strict'),fs=require('node:fs/promises');
(async()=>{
 const {startServer}=await import('../server.mjs'),{FIELD,strength}=await import('../dist/data.mjs'),{applyRoomDelta}=await import('../dist/wire.mjs');
 const app=await startServer({host:'127.0.0.1',port:0}),url='http://127.0.0.1:'+app.port;
 const {room:r,player:host}=app.manager.create('Browser commander'),peers=[],ticks=[],errors=[];
 const tick=app.manager.tick.bind(app.manager);app.manager.tick=dt=>{const t=performance.now();tick(dt);if(r.phase==='battle'&&!r.battle.paused)ticks.push(performance.now()-t);};
 const wait=async fn=>{const end=Date.now()+20000;while(!fn()){if(Date.now()>end)throw Error('Timed out waiting for peers');await new Promise(r=>setTimeout(r,20));}};
 let browser;
 try{
  for(let i=1;i<8;i++){
   const ws=new WebSocket(url.replace('http:','ws:')+'/ws'),p={ws,bytes:0};peers.push(p);
   ws.on('message',raw=>{p.bytes+=raw.length;const m=JSON.parse(raw);
    if(m.type==='welcome')p.seat=m;if(m.type==='error')errors.push(m.message);
    if(m.type==='state')p.room=m.room;
    if(m.type==='delta'){assert.equal(m.base,p.seq);p.room=applyRoomDelta(p.room,m.patch);}
    if(m.seq)p.seq=m.seq;
   });await new Promise(resolve=>ws.once('open',resolve));ws.send(JSON.stringify({protocol:FIELD.protocol,type:'join',code:r.code,name:'Commander '+i}));await wait(()=>p.seat);
  }
  browser=await chromium.launch({executablePath:process.env.BROWSER_BINARY,headless:true,args:['--disable-background-timer-throttling','--disable-renderer-backgrounding']});
  const page=await browser.newPage({viewport:{width:1100,height:680}});page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  await page.addInitScript(seat=>{
   sessionStorage.setItem('serendipity-seat',JSON.stringify(seat));
   localStorage.setItem('serendipity-graphics-v1',JSON.stringify({preset:'low',options:{detail:0,shadow:0,vegetation:.25,particles:50,resolution:.65,aa:false,post:false,distance:650}}));
  },{base:url,code:r.code,token:host.token,id:host.id});
  await page.goto(url);await page.click('#musterOnline');await page.click('#resumeRoom');await page.waitForFunction(()=>document.querySelector('#currentRoomCode').textContent.length===6);
  for(const p of r.players)app.manager.handle(r,p,{type:'ready',ready:true});app.manager.handle(r,host,{type:'start'});
  await page.waitForFunction(()=>serendipity.snapshot().units.length===80);
  for(const p of r.players)app.manager.handle(r,p,{type:'deployed',ready:true});
  for(const [i,u] of r.battle.units.entries()){
   const lane=Math.floor((i%40)/10);u.x=(u.team?251:229)+(u.corpsNumber%2)*.8;
   u.y=22+lane*73+(u.corpsNumber-1)*5;u.ai=false;u.reload=0;u.deploy=20;
  }
  await page.click('#overviewCamera');await page.waitForFunction(()=>serendipity.snapshot().units.some(u=>u.spent>0));
  await page.waitForTimeout(2000);
  const start=performance.now(),initialTime=r.battle.time,bytes=app.metrics.sentBytes,cpu=process.cpuUsage();ticks.length=0;
  const frames=await page.evaluate(async()=>{
   const out=[];let last=await new Promise(requestAnimationFrame),end=last+40000,previous,lastFrame=-1;
   while(last<end){const now=await new Promise(requestAnimationFrame),frame=serendipity.renderer().renderedFrames;if(frame!==lastFrame){if(previous!==undefined)out.push(now-previous);previous=now;lastFrame=frame;}last=now;}
   out.sort((a,b)=>a-b);return {n:out.length,fps:out.length*1000/out.reduce((s,v)=>s+v),p95Ms:out[Math.floor(out.length*.95)],...Object.fromEntries(Object.entries(serendipity.renderer()).filter(([k])=>['drawCalls','troops','triangles','modelError','powderShots'].includes(k)))};
  });
  const elapsed=(performance.now()-start)/1000,cost=process.cpuUsage(cpu),kib=(app.metrics.sentBytes-bytes)/8/1024/elapsed;
  r.battle.paused=true;await wait(()=>peers.every(p=>p.room?.battle?.paused===true&&p.room.battle.time===r.battle.time));
  for(const p of peers)assert.deepEqual(p.room.battle,JSON.parse(JSON.stringify(r.battle)));
  await page.waitForFunction(t=>serendipity.snapshot().paused&&serendipity.snapshot().time===t,r.battle.time);
  const snap=await page.evaluate(()=>serendipity.snapshot());
  for(const unit of snap.units){const u=r.battle.units.find(v=>v.id===unit.id);assert.equal(unit.rounds,u.rounds);assert.equal(unit.owner,u.owner);assert.equal(unit.morale,u.morale);assert.equal(unit.hp,u.hp);assert.equal(unit.strength,strength(u)); }
  const out=process.argv[2]||'docs/verification/infantry';await fs.mkdir(out,{recursive:true});
  await page.screenshot({path:out+'/4v4.png'});ticks.sort((a,b)=>a-b);
  const result={clients:8,browserClients:1,socketClients:7,regiments:80,sampleSeconds:elapsed,simulatedSeconds:r.battle.time-initialTime,achievedSimulationHz:ticks.length/elapsed,frames,serverTickMeanMs:ticks.reduce((s,v)=>s+v,0)/ticks.length,serverTickP95Ms:ticks[Math.floor(ticks.length*.95)],ticks:ticks.length,nodeProcessCorePercent:(cost.user+cost.system)/10000/elapsed,perClientKiBps:kib,spent:r.battle.units.reduce((n,u)=>n+(u.spent??0),0),casualties:r.battle.corpses.length,reconstructedClients:8,backpressureSkips:app.metrics.backpressureSkips,errors};
  console.log(JSON.stringify(result));await fs.writeFile(out+'/network.json',JSON.stringify(result,null,2));
  assert.ok(result.simulatedSeconds/elapsed>.95,'server clock fell behind wall time');assert.deepEqual(errors,[]);assert.ok(result.casualties>0&&result.spent>0);assert.equal(frames.modelError,null);
 }finally{await browser?.close();for(const p of peers)p.ws.terminate();await app.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
