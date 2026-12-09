const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const assert=require('node:assert/strict'),fs=require('node:fs/promises');
(async()=>{
 const {startServer}=await import('../server.mjs'),app=await startServer({host:'127.0.0.1',port:0});let browser;
 try{
  browser=await chromium.launch({executablePath:process.env.BROWSER_BINARY,headless:true});
  const errors=[],pages=[],sockets=[];
  for(let i=0;i<2;i++){
   const page=await browser.newPage();pages.push(page);page.on('pageerror',e=>errors.push(e.message));page.on('websocket',ws=>sockets.push(ws.url()));
   await page.route('**/peer-test',r=>r.fulfill({contentType:'text/html',body:'<h1>Browser-host transport test</h1>'}));
   await page.goto('http://127.0.0.1:'+app.port+'/peer-test');
   await page.evaluate(async()=>{const {Multiplayer}=await import('/multiplayer.mjs');window.net=new Multiplayer(()=>{},message=>(window.lastError=message));});
  }
  await pages[0].evaluate(()=>net.connect('peer',{type:'create',name:'Browser host',lanOnly:true}));
  await pages[0].waitForFunction(()=>net.room?.players.length===1);
  const offer=await pages[0].evaluate(()=>net.peer.invitation());
  const answer=await pages[1].evaluate(offer=>net.connect('peer',{type:'join',name:'Browser guest',offer,lanOnly:true}),offer);
  await pages[0].evaluate(answer=>net.peer.accept(answer),answer);
  await Promise.all(pages.map(page=>page.waitForFunction(()=>net.room?.players.length===2,null,{timeout:30000})));
  const joined=await Promise.all(pages.map(page=>page.evaluate(()=>({id:net.id,code:net.code,players:net.room.players.map(p=>p.id),lastError:window.lastError,connected:net.connected}))));
  assert.equal(joined[0].code,joined[1].code);assert.notEqual(joined[0].id,joined[1].id);assert.ok(joined.every(c=>c.connected));assert.equal(app.manager.rooms.size,0);assert.deepEqual(sockets,[]);
  for(const page of pages)await page.evaluate(()=>net.send({type:'ready',ready:true}));
  await pages[0].waitForFunction(()=>net.room.players.every(p=>p.ready));
  await pages[0].evaluate(()=>net.send({type:'start'}));
  await Promise.all(pages.map(page=>page.waitForFunction(()=>net.room.phase==='deployment')));
  const before=await pages[1].evaluate(()=>net.room.battle.units.filter(u=>u.owner!==net.id).map(u=>({id:u.id,x:u.x,y:u.y})));
  await pages[1].evaluate(()=>net.command('move',[net.room.battle.units.find(u=>u.owner!==net.id).id],{point:{x:70,y:70}}));
  await pages[1].waitForFunction(()=>!!window.lastError);
  const after=await pages[1].evaluate(()=>net.room.battle.units.filter(u=>u.owner!==net.id).map(u=>({id:u.id,x:u.x,y:u.y})));assert.deepEqual(after,before);
  const output='docs/verification/peer';await fs.mkdir(output,{recursive:true});const result={transport:'native WebRTC data channels',players:2,webSockets:sockets.length,nodeRooms:app.manager.rooms.size,ownershipRejected:true,joined,errors};await fs.writeFile(output+'/transport.json',JSON.stringify(result,null,2));console.log(JSON.stringify(result));assert.deepEqual(errors,[]);
 }finally{await browser?.close();await app.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
