const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const assert=require('node:assert/strict'),fs=require('node:fs/promises');
(async()=>{
 const {startServer}=await import('../server.mjs'),app=await startServer({host:'127.0.0.1',port:0}),output='docs/verification/release-0.11';
 await fs.mkdir(output,{recursive:true});let browser;
 try{
  browser=await chromium.launch({executablePath:process.env.BROWSER_BINARY,headless:true});
  const page=await browser.newPage({viewport:{width:1100,height:680}}),errors=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  await page.route('**/release-test',r=>r.fulfill({contentType:'text/html',body:'<style>*{margin:0}#map{width:100vw;height:100vh}#overlay,#mini{display:none}#inspector{position:absolute;left:12px;top:12px;width:290px;padding:15px;background:#e0d3ad;color:#182a2c;font:15px Georgia}#inspector img{width:65px;float:left;margin-right:12px}#inspector .unit-controls,#inspector details{display:none}#inspector .stat-row,#inspector .unit-stats{display:flex;justify-content:space-between;margin:8px 0}.unit-perk{clear:both;padding:8px 0}</style><canvas id="map"></canvas><div id="overlay"></div><canvas id="mini"></canvas><div id="inspector"></div>'}));
  await page.goto('http://127.0.0.1:'+app.port+'/release-test');
  await page.evaluate(async()=>{
   window.engine=await import('/engine.mjs');window.artillery=await import('/artillery.mjs');window.infantry=await import('/infantry.mjs');
   const {Battlefield3D}=await import('/battlefield.mjs'),{UnitPanel}=await import('/hud.mjs');
   window.field=new Battlefield3D(map,overlay,mini);field.qualityMode('medium');
   window.panel=new UnitPanel(inspector);window.battle=engine.createBattle(['field'],['line'],12345);battle.phase='battle';battle.commanders=[];
   const [gun,enemy]=battle.units;
   Object.assign(gun,{x:30,y:140,ai:false,reload:0,deploy:99,fireAtWill:true});Object.assign(enemy,{x:42,y:140,ai:false,fireAtWill:false});
   Object.assign(field.view,{x:30,z:140,distance:18,yaw:1.1,pitch:.35});
   window.draw=()=>{field.render(battle,{now:performance.now()});panel.update([battle.units[0]],{battle});};
   draw();
  });
  await page.waitForFunction(()=>{draw();return [...field.units.values()].every(v=>v.crowd&&!v.pendingCrowd);},null,{timeout:90000});
  const waiting=await page.evaluate(()=>{
   const [gun,enemy]=battle.units;engine.damage(battle,enemy,gun,5,0,'shot');const ammo=gun.ammo;
   for(let i=0;i<20;i++){engine.stepBattle(battle,.05);draw();}
   return {time:battle.time,ready:artillery.readyGuns(gun,battle.time),crew:gun.crew.manpower,ammoUnspent:gun.ammo===ammo,shots:battle.effects.filter(e=>e.type==='cannon').length,status:inspector.querySelector('[data-status]').textContent};
  });
  assert.equal(waiting.crew,15);assert.equal(waiting.ready,0);assert.equal(waiting.ammoUnspent,true);assert.equal(waiting.shots,0);assert.match(waiting.status,/Crews reforming/);
  await page.screenshot({path:output+'/crew-waiting.png'});
  const fired=await page.evaluate(async()=>{
   const gun=battle.units[0];let shot;
   for(let i=0;i<500;i++){engine.stepBattle(battle,.05);draw();shot=battle.effects.find(e=>e.type==='cannon'&&e.source===gun.id);if(shot)break;}
   if(!shot)throw Error('Crews never became ready');gun.fireAtWill=false;
   const {volleyPlan}=await import('/soundscape.mjs');
   return {time:battle.time,ready:artillery.readyGuns(gun,battle.time),discharged:shot.count,audioReports:volleyPlan(shot,gun).length,drawnCrew:field.units.get(gun.id).crew.count};
  });
  assert.ok(fired.discharged>0&&fired.discharged<5);assert.equal(fired.discharged,fired.ready);assert.equal(fired.audioReports,fired.discharged);assert.equal(fired.drawnCrew,15);
  await page.screenshot({path:output+'/crew-firing.png'});
  const settled=await page.evaluate(()=>{
   for(let i=0;i<600;i++){engine.stepBattle(battle,.05);draw();}
   return {ready:artillery.readyGuns(battle.units[0],battle.time),status:inspector.querySelector('[data-strength]').textContent};
  });
  assert.equal(settled.ready,5);assert.match(settled.status,/5 ready/);
  const casualty=await page.evaluate(()=>{
   battle=engine.createBattle(['line'],[],987);battle.phase='battle';battle.commanders=[];
   const unit=battle.units[0];Object.assign(unit,{x:30,y:140,ai:false,fireAtWill:false});infantry.injure(unit,[[0,2]],battle.time);draw();
   return {strength:inspector.querySelector('[data-strength]').textContent,health:inspector.querySelector('[data-value="health"]').textContent};
  });
  assert.match(casualty.strength,/239 \/ 240/);assert.equal(casualty.health,'119.5 / 120');assert.deepEqual(errors,[]);
  await page.waitForFunction(()=>{draw();return [...field.units.values()].every(v=>v.crowd&&!v.pendingCrowd);},null,{timeout:90000});
  await page.screenshot({path:output+'/casualty-inspector.png'});
  const result={version:(await(await fetch('http://127.0.0.1:'+app.port+'/health')).json()).version,waiting,fired,settled,casualty,errors};
  await fs.writeFile(output+'/browser.json',JSON.stringify(result,null,2));console.log(JSON.stringify(result));
 }finally{await browser?.close();await app.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
