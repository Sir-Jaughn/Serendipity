const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const assert=require('node:assert/strict'),fs=require('node:fs/promises');
(async()=>{
 const {startServer}=await import('../server.mjs'),app=await startServer({host:'127.0.0.1',port:0});
 const output='docs/verification/combined';await fs.mkdir(output,{recursive:true});
 let browser;
 try{
  browser=await chromium.launch({executablePath:process.env.BROWSER_BINARY,headless:true});
  const page=await browser.newPage({viewport:{width:1100,height:680}}),errors=[],scenes=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  await page.route('**/combined-test',r=>r.fulfill({contentType:'text/html',body:'<style>*{margin:0}#map{width:100vw;height:100vh}#overlay,#mini{display:none}</style><canvas id="map"></canvas><div id="overlay"></div><canvas id="mini"></canvas>'}));
  await page.goto('http://127.0.0.1:'+app.port+'/combined-test');
  await page.evaluate(async()=>{
   const {Battlefield3D}=await import('/battlefield.mjs');window.engine=await import('/engine.mjs');
   window.field=new Battlefield3D(map,overlay,mini);field.qualityMode('medium');
   window.setup=kind=>{
    window.battle=engine.createBattle([kind],['line'],Date.now()%100000);battle.phase='battle';battle.commanders=[];
    for(const u of battle.units)Object.assign(u,{x:u.team?42:30,y:140,angle:u.team?Math.PI:0,ai:false,reload:0,deploy:99,fireAtWill:false});
    Object.assign(field.view,{x:30,z:140,distance:17,yaw:1.1,pitch:.34});
    window.draw=()=>field.render(battle,{now:performance.now()});draw();
   };
   setup('carabiner');
  });
  await page.waitForFunction(()=>{draw();return [...field.units.values()].every(v=>v.crowd&&!v.pendingCrowd);},null,{timeout:90000});
  await page.evaluate(()=>{battle.units[0].fireAtWill=true;for(let i=0;i<5;i++){engine.stepBattle(battle,.05);draw();}});
  await page.screenshot({path:output+'/mounted-fire.png'});
  const mounted=await page.evaluate(()=>({spent:battle.units[0].spent,flashes:field.powder.total,figures:field.units.get(0).model.count}));
  assert.equal(mounted.spent,75);assert.equal(mounted.flashes,75);assert.equal(mounted.figures,100);scenes.push({name:'mounted',...mounted});
  await page.evaluate(()=>setup('lancer'));
  await page.waitForFunction(()=>{draw();return [...field.units.values()].every(v=>v.crowd&&!v.pendingCrowd);});
  await page.evaluate(()=>{const [a,v]=battle.units;v.x=36;a.order='charge';a.target=v.id;a.combatMode='melee';for(let i=0;i<80;i++){engine.stepBattle(battle,.1);draw();}Object.assign(field.view,{x:(a.x+v.x)/2,z:140,distance:9,yaw:.05,pitch:.5});draw();});
  await page.screenshot({path:output+'/cavalry-contact.png'});
  const contact=await page.evaluate(()=>({pairs:battle.units[0].bout?atob(battle.units[0].bout.pairs).length/2:0,corpses:battle.corpses.length}));
  assert.ok(contact.pairs>0);scenes.push({name:'contact',...contact});
  await page.evaluate(()=>setup('field'));
  await page.waitForFunction(()=>{draw();return field.units.get(0)?.crewCrowd&&!field.units.get(0)?.pendingCrowd;});
  await page.evaluate(()=>{const [gun,enemy]=battle.units;gun.reload=9;gun.lastShot=-1;engine.damage(battle,enemy,gun,5,1,'melee');for(let i=0;i<10;i++){engine.stepBattle(battle,.05);draw();}});
  await page.screenshot({path:output+'/crew-casualties.png'});
  const crew=await page.evaluate(()=>({survivors:battle.units[0].crew.manpower,drawn:field.units.get(0).crew.count,corpses:battle.corpses.length}));
  assert.equal(crew.survivors,15);assert.equal(crew.drawn,15);assert.equal(crew.corpses,3);scenes.push({name:'crew',...crew});
  const report={browser:browser.version(),scenes,errors};console.log(JSON.stringify(report));
  await fs.writeFile(output+'/browser.json',JSON.stringify(report,null,2));assert.deepEqual(errors,[]);
 }finally{await browser?.close();await app.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
