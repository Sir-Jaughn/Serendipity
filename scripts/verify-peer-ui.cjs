const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const assert=require('node:assert/strict'),fs=require('node:fs/promises');
(async()=>{
 const {startServer}=await import('../server.mjs'),app=await startServer({host:'127.0.0.1',port:0});let browser;
 const origin=process.env.PEER_TEST_ORIGIN||'http://127.0.0.1:'+app.port,output='docs/verification/peer';
 try{
  await fs.mkdir(output,{recursive:true});
  browser=await chromium.launch({executablePath:process.env.BROWSER_BINARY,headless:true,args:['--disable-background-timer-throttling','--disable-renderer-backgrounding']});
  const errors=[],sockets=[],pages=[];
  for(let i=0;i<2;i++){
   const page=await browser.newPage({viewport:{width:1200,height:850}});pages.push(page);
   page.on('pageerror',e=>errors.push(e.message));page.on('websocket',ws=>sockets.push(ws.url()));
   await page.addInitScript(()=>localStorage.setItem('serendipity-graphics-v1',JSON.stringify({preset:'low',options:{detail:0,shadow:0,vegetation:.25,particles:50,resolution:.65,aa:false,post:false,distance:350}})));
   await page.goto(origin);await page.click('#musterOnline');await page.fill('#playerName','Commander '+i);if(!process.env.PEER_USE_STUN)await page.check('#peerLanOnly');
  }
  const [host,guest]=pages;
  await host.click('#peerCreateRoom');await host.waitForFunction(()=>document.querySelector('#currentRoomCode').textContent.length===6);
  await host.click('#makePeerInvite');await host.waitForFunction(()=>document.querySelector('#peerInviteOutput').value.startsWith('SCOW1:'));
  const offer=await host.inputValue('#peerInviteOutput');
  await guest.goto(origin+'#peer='+encodeURIComponent(offer));await guest.fill('#playerName','Commander 1');if(!process.env.PEER_USE_STUN)await guest.check('#peerLanOnly');
  await guest.waitForFunction(()=>document.querySelector('#peerOfferInput').value.startsWith('SCOW1:'));
  assert.ok(await guest.inputValue('#peerOfferInput')===offer,'Invitation link was not populated');
  await guest.reload();await guest.waitForFunction(()=>document.querySelector('#online').open&&!document.querySelector('#muster').open&&document.querySelector('#peerOfferInput').value.startsWith('SCOW1:'));
  await guest.fill('#playerName','Commander 1');if(!process.env.PEER_USE_STUN)await guest.check('#peerLanOnly');
  await guest.click('#peerJoinRoom');await guest.waitForFunction(()=>document.querySelector('#peerReplyOutput').value.startsWith('SCOW1:'));
  await host.fill('#peerAnswerInput',await guest.inputValue('#peerReplyOutput'));await host.click('#acceptPeerReply');
  for(const page of pages)await page.waitForFunction(()=>document.querySelectorAll('.player-seat:not(.empty)').length===2,null,{timeout:60000});
  await host.screenshot({path:output+'/host-lobby.png',mask:[host.locator('textarea:visible')],maskColor:'#20392c'});await guest.screenshot({path:output+'/guest-lobby.png',mask:[guest.locator('textarea:visible')],maskColor:'#20392c'});
  for(const page of pages)await page.click('#readyRoom');
  await host.click('#startRoom');
  for(const page of pages){await page.waitForFunction(()=>serendipity.snapshot().units.length===20,null,{timeout:90000});if(await page.locator('#online').evaluate(e=>e.open))await page.click('#closeOnline');await page.click('#beginButton');}
  for(const page of pages)await page.waitForFunction(()=>serendipity.snapshot().phase==='battle',null,{timeout:60000});
  const before=await guest.evaluate(()=>serendipity.snapshot());
  await guest.locator('.unit-card[data-unit]').first().click();
  const selected=await guest.evaluate(()=>{const b=serendipity.snapshot();return b.units.find(u=>u.id===b.selected[0]);});
  await guest.click('[data-order="move"]');const box=await guest.locator('#map').boundingBox();await guest.locator('#map').click({position:{x:box.width*.62,y:box.height*.55}});
  await guest.waitForFunction(old=>{const u=serendipity.snapshot().units.find(u=>u.id===old.id);return Math.hypot(u.x-old.x,u.y-old.y)>.05;},selected,{timeout:15000});
  await guest.screenshot({path:output+'/guest-battle.png'});
  const framesBefore=await Promise.all(pages.map(p=>p.evaluate(()=>({frames:serendipity.renderer().renderedFrames,time:performance.now()}))));
  await host.waitForTimeout(3000);
  const performanceSamples=await Promise.all(pages.map((p,i)=>p.evaluate(start=>({fps:(serendipity.renderer().renderedFrames-start.frames)/((performance.now()-start.time)/1000),renderer:serendipity.renderer()}),framesBefore[i])));
  const result={origin,defaultStun:!!process.env.PEER_USE_STUN,invitationLink:true,ownedMovement:true,performanceSamples,players:2,units:before.units.length,owners:new Set(before.units.map(u=>u.owner)).size,phase:before.phase,webSockets:sockets,nodeRooms:app.manager.rooms.size,host:await host.evaluate(()=>serendipity.network()),errors};
  assert.equal(result.owners,2);assert.deepEqual(sockets,[]);assert.equal(result.nodeRooms,0);assert.deepEqual(errors,[]);
  await host.click('#onlineButton');await host.click('#leaveRoom');
  await guest.waitForFunction(()=>document.querySelector('#roomConnection').textContent.includes('Reconnecting'),null,{timeout:10000});
  result.hostEndDisconnectsGuest=true;
  await fs.writeFile(output+(process.env.PEER_TEST_ORIGIN?'/live-ui.json':'/ui.json'),JSON.stringify(result,null,2));console.log(JSON.stringify(result));
 }finally{await browser?.close();await app.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
