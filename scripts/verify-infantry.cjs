const fs=require('node:fs/promises');
const path=require('node:path');
const assert=require('node:assert/strict');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
(async()=>{
 const {startServer}=await import('../server.mjs');
 const app=await startServer({host:'127.0.0.1',port:0}),base='http://127.0.0.1:'+app.port;
 const out=process.argv[2]||'docs/verification/infantry',baseline=process.argv.includes('--baseline');
 await fs.mkdir(out,{recursive:true});
 let browser;
 try{
  browser=await chromium.launch({executablePath:process.env.BROWSER_BINARY,headless:true,
   args:['--disable-background-timer-throttling','--disable-renderer-backgrounding']});
  const page=await browser.newPage({viewport:{width:1100,height:680}});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  await page.addInitScript(()=>localStorage.setItem('serendipity-graphics-v1',JSON.stringify({preset:'low',options:{detail:0,shadow:0,vegetation:.25,particles:50,resolution:.65,aa:false,post:false,distance:350}})));
  await page.goto(base);await page.waitForSelector('#muster[open]');assert.equal(await page.locator('#soloPace').inputValue(),'historical');await page.selectOption('#soloPace','custom');await page.fill('#soloReload','30');await page.fill('#soloAttrition','1.25');await page.click('#deployButton');
  await page.waitForFunction(()=>window.serendipity.snapshot().phase==='deployment');assert.equal(await page.evaluate(()=>serendipity.snapshot().pace),'custom');
  await page.locator('.unit-card[data-unit]').first().click();await page.selectOption('#fireMode','rank');await page.selectOption('#fireMode','volley');
  await page.click('#beginButton');await page.waitForFunction(()=>window.serendipity.snapshot().phase==='battle');
  await page.route('**/infantry-test',route=>route.fulfill({contentType:'text/html',body:'<style>*{margin:0}#map{width:100vw;height:100vh;display:block}#overlay,#mini{display:none}</style><canvas id="map"></canvas><div id="overlay"></div><canvas id="mini"></canvas>'}));
  await page.goto(base+'/infantry-test');
  await page.evaluate(async()=>{
   const {Battlefield3D}=await import('/battlefield.mjs'),engine=await import('/engine.mjs');
   const f=window.field=new Battlefield3D(map,overlay,mini),b=window.battle=engine.createBattle(['line'],['line'],12345);
   b.phase='battle';b.commanders=[];for(const u of b.units)Object.assign(u,{x:u.team?50:30,y:140,ai:false,reload:0,fireAtWill:false,aimTarget:1-u.id});
   Object.assign(f.view,{x:30,z:140,distance:18,yaw:1.10,pitch:.32});
   window.step=()=>engine.stepBattle(window.battle,.05);
   window.draw=(now=performance.now())=>f.render(window.battle,{now});
   draw();
  });
  await page.waitForFunction(()=>{draw();return field.diagnostics().skinnedRegiments===2 && ![...field.units.values()].some(v=>v.pendingCrowd);},null,{timeout:90000});
  await page.evaluate(()=>{battle.units[0].fireAtWill=true;const start=Math.max(field.lastTime,performance.now());for(let i=0;i<5;i++){step();draw(start+i*50);}});
  await page.screenshot({path:path.join(out,'volley.png')});
  const barrelError=await page.evaluate(async()=>{
   const {members}=await import('/infantry.mjs'),T=await import('/vendor/three.mjs'),{groundHeight}=await import('/fieldmath.mjs');
   const unit=battle.units[0],v=field.units.get(unit.id),{base}=v.crowd,g=base.skin.geometry;
   const pos=g.attributes.position,part=g.getAttribute('_part'),vertices=[];
   for(let i=0;i<pos.count;i++)if(part.getX(i)===7&&Math.abs(pos.getY(i)-1.04)<.0001)vertices.push(new T.Vector3().fromBufferAttribute(pos,i));
   if(!vertices.length)throw Error('Barrel end ring missing');const rim=new T.Vector3();vertices.forEach(p=>rim.add(p));rim.multiplyScalar(1/vertices.length);
   const clips=(await import('/crowd.mjs')).ANIMATION_NAMES;
   let i=0,max=0;const bone=base.skin.skeleton.bones.findIndex(b=>b.name==='weapon');
   for(const e of battle.effects.filter(e=>e.bits))for(const id of members(e.bits)){
    const rank=Math.floor(id/60),clip=clips.indexOf(['kneel_fire','crouch_fire','fire'][rank]);
    const end=rim.clone().applyMatrix4(new T.Matrix4().fromArray(base.texture.image.data,(clip*17*base.bones+bone)*16));
    const p=v.byId[id],x=v.x+p.x,z=v.z+p.z;end.add(new T.Vector3(x,groundHeight(x,z),z));
    max=Math.max(max,end.distanceTo(new T.Vector3().fromBufferAttribute(field.powder.xyz,i++)));
   }return max;
  });
  assert.ok(barrelError<.035,'flash origin diverged from barrel mesh: '+barrelError);
  const volley=await page.evaluate(()=>({spent:battle.units[0].spent,particles:field.diagnostics().activeParticles,powder:field.powder?.total??0,modelError:field.diagnostics().modelError,triangles:field.diagnostics().triangles}));
  await page.evaluate(()=>{const start=field.lastTime;for(let i=1;i<=14;i++){step();draw(start+i*50);}});
  await page.screenshot({path:path.join(out,'smoke.png')});
  const frames=await page.evaluate(async()=>{
   const frames=[];let prev=await new Promise(requestAnimationFrame);
   for(let i=0;i<65;i++){const now=await new Promise(requestAnimationFrame);step();draw();if(i>=5)frames.push(now-prev);prev=now;}
   const sorted=[...frames].sort((a,b)=>a-b);return {frames:frames.length,fps:1000*frames.length/frames.reduce((a,b)=>a+b),medianMs:sorted[30],p95Ms:sorted[57],drawCalls:field.diagnostics().drawCalls};
  });
  await page.evaluate(()=>{const [a,v]=battle.units;v.x=a.x+1.75;Object.assign(a,{order:'attack',combatMode:'melee',target:v.id});Object.assign(v,{combatMode:'melee',target:a.id});Object.assign(field.view,{x:a.x+.85,z:a.y+8,distance:3.6,yaw:.04,pitch:.48});const start=Math.max(performance.now(),field.lastTime);for(let i=1;i<=10;i++){step();draw(start+i*50);}});
  await page.screenshot({path:path.join(out,'bayonets.png')});
  const melee=await page.evaluate(()=>({time:battle.time,pairs:battle.units[0].bout?atob(battle.units[0].bout.pairs).length/2:0,modelError:field.diagnostics().modelError}));
  const gpu=await page.evaluate(()=>{const gl=field.renderer.getContext(),ext=gl.getExtension('WEBGL_debug_renderer_info');return ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER);});
  const replacement=await page.evaluate(async()=>{
   const {createBattle}=await import('/engine.mjs'),{roster,injure}=await import('/infantry.mjs'),T=await import('/vendor/three.mjs');
   const b=createBattle(['line'],[],891);b.commanders=[];b.phase='battle';const u=b.units[0];Object.assign(u,{x:30,y:140});
   const times=[0,.15,.35,1.5],positions=[];const start=Math.max(performance.now(),field.lastTime);
   for(const t of times){
    b.time=t;field.render(b,{now:start+t*1000});
    const r=roster(u),matrix=new T.Matrix4();field.units.get(0).model.getMatrixAt(r.slot[60],matrix);positions.push(matrix.elements[12]);
    if(!t)injure(u,[[0,2],[1,2],[2,2],[3,2],[4,2]],0);
   }
   return {id:60,positions,survivors:u.manpower,drawn:field.units.get(0).model.count};
  });
  assert.equal(replacement.drawn,235);assert.ok(replacement.positions[1]>replacement.positions[0]&&replacement.positions[1]<replacement.positions.at(-1));
  const levels=await page.evaluate(async()=>{
   const {battlefieldMix}=await import('/audio.mjs'),{SampleBattlefield}=await import('/soundscape.mjs');
   const samples={};
   for(const [name,count,distance] of [['single',1,8],['volley',60,8],['distant',60,140]]){
    const ctx=new OfflineAudioContext(2,88200,44100),{master}=battlefieldMix(ctx);master.gain.value=.5;
    const bank=new SampleBattlefield(ctx,master);await bank.load();
    assertLoaded(bank.buffers.size);
    bank.shot({type:'shot',source:0,id:9,bits:'mask',count,x:0,y:0},{x:distance,z:0,yaw:0},{kind:'line'});
    const pcm=(await ctx.startRendering()).getChannelData(0);let peak=0,squares=0;
    for(const value of pcm){peak=Math.max(peak,Math.abs(value));squares+=value*value;}
    samples[name]={peak,rms:Math.sqrt(squares/pcm.length)};
   }return samples;
   function assertLoaded(size){if(size!==6)throw Error('Incomplete sample bank');}
  });
  assert.ok(levels.volley.rms>levels.single.rms&&levels.volley.rms>levels.distant.rms&&levels.volley.peak<1);
  const presets=[];
  for(const name of ['low','medium','high','ultra','cinematic']){
   await page.evaluate(async name=>{
    const {createBattle,stepBattle}=await import('/engine.mjs');
    field.qualityMode(name);window.battle=createBattle(['line'],['line'],987+['low','medium','high','ultra','cinematic'].indexOf(name));
    battle.phase='battle';battle.commanders=[];
    for(const u of battle.units)Object.assign(u,{x:u.team?50:30,y:140,ai:false,reload:0,fireAtWill:u.team===0});
    Object.assign(field.view,{x:30,z:140,distance:18,yaw:1.1,pitch:.32});
    const start=Math.max(performance.now(),field.lastTime);
    for(let i=1;i<=5;i++){stepBattle(battle,.05);draw(start+i*50);}
   },name);
   const result=await page.evaluate(()=>({count:field.powder.total,error:field.diagnostics().modelError}));
   presets.push({name,...result});assert.equal(result.count,180);assert.equal(result.error,null);
  }
  await page.screenshot({path:path.join(out,'volley-cinematic.png')});
  const result={presets,replacement,barrelError,levels,browser:browser.version(),gpu,viewport:'1100x680',preset:'low',volley,frames,melee,errors};
  console.log(JSON.stringify(result));await fs.writeFile(path.join(out,'browser.json'),JSON.stringify(result,null,2));
  assert.deepEqual(errors,[]);if(!baseline){assert.equal(volley.spent,180);assert.equal(volley.powder,180);assert.ok(melee.pairs>0);}
 }finally{await browser?.close();await app.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
