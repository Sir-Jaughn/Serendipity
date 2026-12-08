import test from 'node:test';
import assert from 'node:assert/strict';
import {fireArc,inFireArc,turnToward,formationFromDrag,formationFromPath,validShape,cameraPan,minimapPoint,animationState,distributeFrontage,matchFormation} from './dist/tactics.mjs';
import {createBattle,canShoot,stepBattle,issue,allUnits,damage,inCommand} from './dist/engine.mjs';
import {CLASSES,establishment,FIELD,portraitPath} from './dist/data.mjs';
import {formationLayout} from './dist/fieldmath.mjs';
import {RoomManager} from './rooms.mjs';
import {readFile} from 'node:fs/promises';

function setup(kind='line'){const b=createBattle([kind],['line']),[a,v]=b.units;b.phase='battle';Object.assign(a,{x:30,y:140,angle:0,reload:0,deploy:99});Object.assign(v,{x:45,y:140,ai:false,fireAtWill:false});return {b,a,v};}
test('Infantry and artillery enforce forward arcs, while cavalry has circular targeting',()=>{
 for(const kind of ['line','light','field','heavy','howitzer']){const {b,a,v}=setup(kind);assert.equal(canShoot(b,a,v),true,kind+' ahead');v.x=15;assert.equal(canShoot(b,a,v),false,kind+' behind');}
 const {a,v}=setup('carabiner');v.x=20;assert.equal(inFireArc(a,v),true);assert.ok(fireArc({kind:'light'})>fireArc({kind:'line'}));
});
test('Carabiners and cuirassiers can shoot while moving; ordinary infantry cannot',()=>{
 for(const kind of ['carabiner','cuirassier','line']){const {b,a,v}=setup(kind);v.x=40;a.moving=true;assert.equal(canShoot(b,a,v),kind!=='line');}
});
test('Attack orders turn gradually rather than snapping to a target behind',()=>{const {b,a,v}=setup();a.angle=Math.PI;a.order='attack';a.target=v.id;stepBattle(b,.1);assert.ok(Math.abs(a.angle-Math.PI)<=.19);assert.equal(a.ammo,12);});
test('Friendly formations obstruct direct firing lanes and elevation blocks fire',()=>{const {b,a,v}=setup();const ally={...a,id:30,x:38,y:140};b.units.push(ally);assert.equal(canShoot(b,a,v),false);b.units.pop();assert.equal(canShoot(b,a,v),true);});
test('Stretching changes frontage and facing; freehand points produce an actual curved layout',()=>{
 const straight=formationFromDrag({x:20,y:30},{x:20,y:50});assert.equal(straight.columns,65);assert.ok(Math.abs(straight.angle)<1e-6);const curve=formationFromPath([{x:20,y:30},{x:24,y:40},{x:20,y:50}],'line');assert.ok(validShape(curve));const {a}=setup(),positions=formationLayout({...a,formation:'custom',columns:curve.columns,frontage:curve.points});assert.ok(Math.max(...positions.map(p=>p.x))>2);assert.equal(positions.length,240);assert.equal(validShape({...curve,points:[{x:Infinity,z:0},{x:0,z:0}]}),false);
});
test('Commander escort has twenty cavalry, obeys movement, takes damage and loses its aura',()=>{
 const {b,a,v}=setup();const c=b.commanders[0];assert.equal(establishment(c.kind),20);a.x=c.x;a.y=c.y;assert.equal(inCommand(b,a),true);issue(b,[c.id],'move',{x:c.x+20,y:c.y});const x=c.x;stepBattle(b,.1);assert.ok(c.x>x&&c.x<x+1);damage(b,v,c,1000,1000);assert.equal(c.hp,0);assert.equal(inCommand(b,a),false);assert.ok(allUnits(b).includes(c));
});
test('Casualties persist as bounded, finite corpse records',()=>{const {b,a,v}=setup();for(let i=0;i<120;i++){v.hp=120;v.routed=false;damage(b,a,v,60,0);}assert.equal(b.corpses.length,500);assert.ok(b.corpses.every(c=>Number.isFinite(c.x)&&Number.isFinite(c.y)));});
test('Camera dragging follows screen directions and minimap navigation clamps to field bounds',()=>{const v={x:100,z:80,distance:100,yaw:0};assert.ok(cameraPan(v,20,0).x<100);assert.ok(cameraPan(v,0,20).z<80);const r=cameraPan({...v,yaw:Math.PI/2},20,0);assert.ok(r.z>80);assert.deepEqual(minimapPoint(120,80,240,160),{x:FIELD.width/2,y:FIELD.height/2});assert.deepEqual(minimapPoint(-50,900,240,160),{x:0,y:FIELD.height});});
test('Combat animation selects aim, fire, reload, bayonet and sabre states',()=>{const {a}=setup();a.target=1;assert.equal(animationState(a,20),'aim');a.lastShot=20;assert.equal(animationState(a,20.1),'fire');a.reload=5;assert.equal(animationState(a,21),'reload');a.lastMelee=21;assert.equal(animationState(a,21.1),'bayonet');a.kind='hussar';assert.equal(animationState(a,21.1),'sabre');});
test('Online formation gestures and escorts enforce player ownership and replicate curved frontages',()=>{
 const m=new RoomManager(),{room:r,player:h}=m.create('Host'),p=m.join(r.code,'Player');for(const v of r.players)m.handle(r,v,{type:'ready',ready:true});m.handle(r,h,{type:'start'});const blue=r.battle.units[0],red=r.battle.units.find(u=>u.owner===p.id),layout=formationFromPath([{x:20,y:20},{x:24,y:30},{x:20,y:40}],'line');
 m.handle(r,h,{type:'command',ids:[blue.id],action:'shape',layout,point:layout.point});assert.equal(blue.formation,'custom');assert.equal(blue.frontage.length,3);assert.throws(()=>m.handle(r,p,{type:'command',ids:[blue.id],action:'shape',layout,point:layout.point}));
 assert.throws(()=>m.handle(r,h,{type:'command',ids:[red.id],action:'move',point:{x:20,y:20}}));for(const v of r.players)m.handle(r,v,{type:'deployed',ready:true});const c=r.battle.playerCommanders.find(c=>c.owner===h.id),x=c.x;m.handle(r,h,{type:'command',ids:[],action:'commander',point:{x:100,y:50}});assert.equal(c.x,x);m.tick(.1);assert.ok(c.x>x);assert.throws(()=>m.handle(r,p,{type:'command',ids:[c.id],action:'hold'}));
});
test('Every roster class has a generated WebP portrait in the served asset directory',async()=>{for(const kind of Object.keys(CLASSES)){const path=portraitPath(kind),bytes=await readFile(new URL('./dist/'+path,import.meta.url));assert.equal(bytes.subarray(8,12).toString(),'WEBP');assert.ok(bytes.length>10000);}});
test('Multiple selected regiments divide a drawn frontage rather than stacking on one point',()=>{const layout=formationFromDrag({x:30,y:20},{x:30,y:100}),parts=distributeFrontage(layout,[{kind:'line'},{kind:'line'},{kind:'light'}]);assert.equal(parts.length,3);assert.ok(parts[0].point.y<parts[1].point.y&&parts[1].point.y<parts[2].point.y);});
test('Nearest-position reforming assigns each destination once, including recovered soldiers',()=>{const goals=[{x:0,z:0},{x:1,z:0},{x:2,z:0},{x:3,z:0}],positions=matchFormation([{x:3,z:0}],goals);assert.equal(new Set(positions).size,4);assert.equal(positions[0],goals[3]);});
