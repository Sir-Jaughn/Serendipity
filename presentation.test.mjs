import test from 'node:test';
import assert from 'node:assert/strict';
import {parseHTML} from 'linkedom';
import {UnitPanel,refreshUnitCard} from './dist/hud.mjs';
import {EffectTracker,stableHTML} from './dist/presentation.mjs';
import {BattleAudio,spatialMix} from './dist/audio.mjs';
import {createBattle,stepBattle,issue} from './dist/engine.mjs';
import {FIELD,CLASSES,insideField,deploymentBounds} from './dist/data.mjs';
import {groundHeight} from './dist/fieldmath.mjs';
import {injure} from './dist/infantry.mjs';
import {byteRange,startServer} from './server.mjs';

test('Repeated HUD refreshes retain selected-unit buttons and portrait nodes',()=>{
 const {document}=parseHTML('<div id="panel"></div>'),el=document.getElementById('panel'),hud=new UnitPanel(el),b=createBattle(['field'],['line']);let u=b.units[0];
 const options={phase:'battle',resolveUnit:()=>u,onFire:current=>{current.fireAtWill=!current.fireAtWill;},onAbility:()=>{},onFormation:()=>{}};
 hud.update([u],options);const button=el.querySelector('#fireToggle'),portrait=el.querySelector('img'),bar=el.querySelector('[data-bar="health"]');
 for(let i=0;i<100;i++){u={...u,hp:30-i%10,reload:i%10};hud.update([u],options);assert.equal(el.querySelector('#fireToggle'),button);assert.equal(el.querySelector('img'),portrait);assert.equal(el.querySelector('[data-bar="health"]'),bar);}
 const old=u.fireAtWill;button.click();assert.equal(u.fireAtWill,!old,'handler must resolve the latest server snapshot');
});
test('Unchanged deployment and result HTML is never reconstructed',()=>{const {document}=parseHTML('<div id="x"></div>'),el=document.getElementById('x');assert.equal(stableHTML(el,'result','<button>Rematch</button>'),true);const button=el.firstElementChild;for(let i=0;i<100;i++)assert.equal(stableHTML(el,'result','<button>Rematch</button>'),false);assert.equal(el.firstElementChild,button);});
test('inspector shows fractional casualty health and waits for gun crews',()=>{
 const {document}=parseHTML('<div id="panel"></div>'),el=document.getElementById('panel'),hud=new UnitPanel(el),b=createBattle(['line','field'],['line']);
 injure(b.units[0],[[0,2]],0);hud.update([b.units[0]],{battle:b});
 assert.equal(el.querySelector('[data-value="health"]').textContent,'119.5 / 120');assert.match(el.querySelector('[data-strength]').textContent,/239 \/ 240/);
 const gun=b.units[1];gun.deploy=99;gun.reload=0;gun.crew={manpower:18,hp:9,crewAssignment:6,reforms:Array.from({length:18},(_,id)=>[id,-3,0,0,3])};
 hud.update([gun],{battle:b});assert.match(el.querySelector('[data-strength]').textContent,/0 ready/);assert.match(el.querySelector('[data-status]').textContent,/Crews reforming/);
 assert.equal(el.querySelector('[data-reload]').textContent,'Waiting for crew');b.time=3;hud.update([gun],{battle:b});assert.match(el.querySelector('[data-strength]').textContent,/6 ready/);
});
test('An undefined routing flag never alternates a living card between gray and normal',()=>{const {document}=parseHTML('<button class="unit-card"><span class="card-hp"><i></i></span></button>'),card=document.querySelector('button'),unit={kind:'line',hp:120};for(let i=0;i<100;i++){refreshUnitCard(card,unit,false);assert.equal(card.classList.contains('routed'),false);assert.equal(card.classList.contains('dead'),false);}unit.routed=true;refreshUnitCard(card,unit,true);assert.equal(card.classList.contains('routed'),true);refreshUnitCard(card,unit,true);assert.equal(card.classList.contains('routed'),true);});
test('One shot produces one smoke/sound event across frames and network snapshots',()=>{const tracker=new EffectTracker(),b={time:5,generation:1,effects:[{id:1,type:'cannon',x:2,y:3,ttl:.45}]};assert.equal(tracker.consume(b).length,1);for(let i=0;i<10;i++)assert.equal(tracker.consume({...b,time:5+i*.02,effects:[{...b.effects[0],ttl:.45-i*.02}]}).length,0);assert.equal(tracker.consume({...b,time:0,generation:2}).length,1);});
test('Expanded map bounds, ridges and ranged unit balance are consistent',()=>{assert.equal(FIELD.width*FIELD.height,153600);assert.equal(insideField({x:150,y:90}),true);assert.equal(insideField({x:481,y:90}),false);assert.ok(deploymentBounds(1).minX>100);assert.equal(CLASSES.light.range,40);assert.ok(CLASSES.light.range>CLASSES.line.range);assert.equal(CLASSES.field.range,140);assert.equal(CLASSES.heavy.range,190);assert.ok(groundHeight(160,100)>3);});
test('Units can move and retreat beyond the old map boundaries',()=>{const b=createBattle(['hussar'],['line']);b.phase='battle';b.units[0].x=140;b.units[0].y=85;issue(b,[b.units[0].id],'move',{x:155,y:95});for(let i=0;i<150;i++)stepBattle(b,.1);assert.ok(b.units[0].x>145);assert.ok(b.units[0].y>90);});
test('Audio settings use the supplied music file and respect mute and volume',async()=>{class AudioStub{constructor(src){this.src=src;this.paused=true;}addEventListener(){}async play(){this.paused=false;}}const a=new BattleAudio({AudioClass:AudioStub,ContextClass:null});assert.equal(a.music.src,'assets/audio/malbrough.mp3');assert.equal(a.music.loop,true);await a.unlock();assert.equal(a.music.paused,false);a.setMuted(true);assert.equal(a.music.muted,true);a.setMusic(.1);assert.equal(a.music.volume,.1);a.setEffects(.2);assert.equal(a.effectsVolume,.2);assert.ok(spatialMix({x:100,y:0},{x:0,z:0}).gain<spatialMix({x:2,y:0},{x:0,z:0}).gain);});
test('Music byte ranges support browser seeking and reject invalid offsets',()=>{assert.deepEqual(byteRange('bytes=0-127',1000),{start:0,end:127});assert.deepEqual(byteRange('bytes=-50',1000),{start:950,end:999});assert.deepEqual(byteRange('bytes=900-',1000),{start:900,end:999});assert.equal(byteRange('bytes=1000-',1000),false);assert.equal(byteRange('bytes=9-1',1000),false);assert.equal(byteRange('bytes=0-2,4-6',1000),false);});
test('The actual music asset is served as seekable MP3 audio',async()=>{const app=await startServer({port:0,host:'127.0.0.1'});try{const url=`http://127.0.0.1:${app.port}/assets/audio/malbrough.mp3`,res=await fetch(url,{headers:{Range:'bytes=0-127'}});assert.equal(res.status,206);assert.equal(res.headers.get('content-type'),'audio/mpeg');assert.equal((await res.arrayBuffer()).byteLength,128);const bad=await fetch(url,{headers:{Range:'bytes=999999999-'}});assert.equal(bad.status,416);}finally{await app.close();}});
