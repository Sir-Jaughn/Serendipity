import {crewState,crewPose} from './artillery.mjs';
import {PowderLine} from './powder.mjs';
import {isFoot,isIndividual,bearerId,roster,location,worldPoint as worldPosition,frontRank,members,soldierPose} from './infantry.mjs';
import {createCrowd,modelDiagnostics,clipFor as clipState} from './crowd.mjs';
import {disposeGraph} from './resources.mjs';
import {makeEnvironment} from './environment.mjs';
import {PRESETS,readGraphics,writeGraphics,sanitizeGraphics,adaptiveResolution} from './graphics.mjs';
import {createPostFX} from './postfx.mjs';
import {ABILITIES} from './abilities.mjs';
import {uniform,nationId,NATIONS} from './nations.mjs';
import * as T from './vendor/three.mjs';
import {CLASSES,TERRAINS,FIELD,terrainAt,deploymentBounds,establishment,strength,setMapTerrain,mapDefinition,buildingsFor,mapFeatures,riverX} from './data.mjs';
import {groundHeight,displayCount,formationLayout,formationRadius,shortestAngle} from './fieldmath.mjs';
import {fireArc,animationState,cameraPan,formationFootprint,matchFormation,formationFromDrag,formationFromPath,distributeFrontage} from './tactics.mjs';
import {allUnits,commandersOf} from './engine.mjs';
import {EffectTracker,text} from './presentation.mjs';

const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const matrix=new T.Object3D(),white=new T.Color('#f2ede0');
const geoCache=new class extends Map{set(k,v){v.userData.shared=true;return super.set(k,v);}}();const flagTextures=new Map();
const lit=new T.MeshStandardMaterial({vertexColors:true,roughness:.85,metalness:.05});lit.userData.shared=true;
function paint(g,color){const c=new T.Color(color),a=new Float32Array(g.attributes.position.count*3);for(let i=0;i<a.length;i+=3){a[i]=c.r;a[i+1]=c.g;a[i+2]=c.b;}g.setAttribute('color',new T.BufferAttribute(a,3));return g;}
function part(parts,g,color,x,y,z,rx=0,ry=0,rz=0){g.rotateX(rx);g.rotateY(ry);g.rotateZ(rz);g.translate(x,y,z);parts.push(paint(g,color));}
const marchClock={value:0};const marchMaterial=lit.clone();marchMaterial.userData.shared=true;marchMaterial.onBeforeCompile=shader=>{shader.uniforms.marchClock=marchClock;shader.vertexShader='uniform float marchClock;\n'+shader.vertexShader;shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nfloat side=position.z>0.0?1.0:-1.0; transformed.x+=sin(marchClock*9.0+float(gl_InstanceID)*0.7)*side*max(0.0,0.4-position.y)*0.35;');};
const box=(x,y,z)=>new T.BoxGeometry(x,y,z);
const cylinder=(a,b,h,n=7)=>new T.CylinderGeometry(a,b,h,n);
const sphere=r=>new T.SphereGeometry(r,10,7);
function merge(parts){const g=T.mergeGeometries(parts,false);parts.forEach(p=>p.dispose());g.computeBoundingSphere();return g;}
function headgear(p,d,x,y,z){
 const black='#242725',metal=d.metal;
 if(d.head==='bicorne'){part(p,box(.12,.17,.38),black,x,y,z);part(p,box(.21,.035,.46),black,x,y-.08,z);part(p,sphere(.035),metal,x+.08,y+.08,z);return;}
 if(d.head==='czapka'){part(p,cylinder(.085,.1,.16),black,x,y,z);part(p,box(.23,.045,.23),d.facing,x,y+.1,z,0,Math.PI/4);}
 else if(d.head==='helmet'){part(p,sphere(.115),metal,x,y-.015,z);part(p,box(.055,.12,.23),black,x,y+.1,z);}
 else {const fur=['bearskin','busby'].includes(d.head),h=fur?.31:d.head==='stovepipe'?.28:.24;part(p,cylinder(fur?.1:.09,fur?.115:.12,h,9),black,x,y,z);if(d.head==='kiwer')part(p,box(.19,.035,.23),black,x,y+.13,z);}
 part(p,box(.18,.025,.17),black,x+.055,y-.11,z);part(p,box(.02,.1,.075),metal,x+.115,y-.01,z);part(p,cylinder(.022,.035,.13,5),d.facing,x,y+.2,z);
}
function soldier(kind,team,legs=false,nation='france'){
 const key=`soldier-${kind}-${team}-${legs}-${nation}`;if(geoCache.has(key))return geoCache.get(key);
 const s=CLASSES[kind],p=[],dress=uniform(nation,kind),coat=dress.coat,trim=dress.facing;
 if(legs){for(const side of [-1,1]){part(p,box(.095,.21,.095),dress.trousers,0,.17,side*.065);part(p,box(.13,.095,.105),'#292a24',.025,.045,side*.065);}}
 else{
  part(p,box(.19,.25,.23),coat,0,.4,0);
  part(p,box(.2,.035,.24),trim,.002,.4,0);
  part(p,box(.015,.23,.026),'#eee8cf',.102,.42,.045,0,0,-.12);
  part(p,sphere(.095),'#c69d79',.01,.625,0);

  headgear(p,dress,0,.81,0);
  if(dress.lapel)part(p,box(.018,.19,.16),dress.lapel,.108,.44,0);
  part(p,box(.09,.1,.13),'#e4deca',-.13,.38,0);
  // Crossbelts, buttons, cuffs, facial features and musket hardware remain visible up close.
  part(p,box(.016,.27,.028),'#e9e4cd',.108,.43,-.035,Math.PI/7,0,0);
  for(const y of [.34,.4,.46])part(p,sphere(.014),'#c8af65',.112,y,0);
  for(const side of [-1,1]){part(p,box(.07,.035,.1),trim,0,.54,side*.13);part(p,sphere(.022),'#292b25',.088,.64,side*.035);}
  part(p,sphere(.029),'#cfa783',.104,.612,0);


  part(p,sphere(.027),dress.metal,.09,.77,.035);
 }
 const g=merge(p);geoCache.set(key,g);return g;
}
function horse(kind,team,legs=false,nation='france'){
 const key=`horse-${kind}-${team}-${legs}-${nation}`;if(geoCache.has(key))return geoCache.get(key);const p=[],dress=uniform(nation,kind),brown=kind==='cuirassier'?'#51423a':'#7a5137';
 if(legs){for(const x of [-.24,.24])for(const z of [-.15,.15]){part(p,box(.09,.36,.085),brown,x,.22,z);part(p,box(.12,.065,.09),'#292a25',x+.025,.04,z);}}
 else{
  part(p,new T.SphereGeometry(.3,7,5),brown,0,.56,0,0,0,0);p.at(-1).scale(1.45,1,.68);
  part(p,box(.23,.44,.2),brown,.34,.79,0,0,0,-.37);
  part(p,box(.31,.18,.18),brown,.47,.99,0);
  for(const z of [-.07,.07])part(p,box(.05,.14,.04),brown,.42,1.13,z,0,0,-.1);
  part(p,box(.07,.45,.07),'#292a24',-.4,.51,0,0,0,-.3);
  part(p,box(.35,.09,.39),dress.facing,0,.83,0);
  part(p,box(.21,.28,.22),dress.armored?'#aaa99a':dress.coat,0,1.02,0);
  part(p,sphere(.095),'#c49c79',.03,1.27,0);
  headgear(p,dress,.02,1.43,0);
  for(const side of [-1,1])part(p,box(.09,.29,.09),'#d1c9b1',.05,.8,side*.22,0,0,.15);
  if(kind==='lancer'){part(p,box(.025,1.5,.025),'#b7a583',.21,1.25,-.26,0,0,-.2);part(p,box(.018,.24,.018),'#b8bcb2',.37,2.05,-.26,0,0,-.2);part(p,box(.2,.12,.015),dress.facing,.31,1.92,-.26);}

  for(const z of [-.105,.105]){part(p,sphere(.022),'#181e1a',.54,1.025,z);part(p,box(.025,.22,.025),'#b6a279',.51,.985,z,0,0,-.2);part(p,box(.48,.02,.02),'#3d332b',.2,.96,z*1.6,0,0,.25);}
  part(p,box(.045,.37,.2),'#272a25',.27,.91,0,0,0,-.35);
  part(p,box(.28,.05,.31),'#453b2c',-.05,.9,0);part(p,cylinder(.08,.08,.36,8),'#aaa184',-.25,.93,0,Math.PI/2);
  for(const z of [-.16,.16]){part(p,box(.09,.21,.08),dress.coat,.06,1.06,z,0,0,-.35);part(p,sphere(.03),'#c8a17c',.12,.97,z);}
  for(const y of [.96,1.03,1.1])part(p,sphere(.015),'#c9ae6b',.115,y,0);
 }
 const g=merge(p);geoCache.set(key,g);return g;
}
function wholeFigure(kind,team,nation='france'){const key=`whole-${kind}-${team}-${nation}`;if(geoCache.has(key))return geoCache.get(key);const horseman=CLASSES[kind].category==='cavalry',parts=[(horseman?horse(kind,team,false,nation):soldier(kind,team,false,nation)).clone(),(horseman?horse(kind,team,true,nation):soldier(kind,team,true,nation)).clone()];const g=merge(parts);geoCache.set(key,g);return g;}
function rigGeometry(type,team,nation='france',kind='line'){const dress=uniform(nation,kind);const key=`rig-${type}-${team}-${nation}-${kind}`;if(geoCache.has(key))return geoCache.get(key);const p=[];if(type==='arm'){part(p,box(.085,.27,.085),dress.coat,0,-.135,0);part(p,sphere(.045),'#c9a382',0,-.28,0);}else if(type==='sabre'){part(p,box(.65,.026,.035),'#c6ccca',.3,0,0);part(p,box(.045,.14,.045),'#c1a664',0,0,0);part(p,box(.15,.04,.04),'#59432e',-.06,0,0);}else{part(p,box(.7,.045,.045),'#66503b',.28,0,0);part(p,cylinder(.019,.019,.68,5),'#909c9a',.4,.025,0,0,0,Math.PI/2);part(p,box(.23,.016,.02),'#d1d6cd',.83,.025,0);part(p,box(.13,.09,.045),'#8d856d',.05,-.03,0);}const g=merge(p);geoCache.set(key,g);return g;}
function wheel(parts,x,y,z,r=.27){
 part(parts,new T.TorusGeometry(r,.04,6,16),'#4c4430',x,y,z);
 for(let i=0;i<8;i++)part(parts,box(r*1.9,.027,.03),'#93805a',x,y,z,0,0,i*Math.PI/8);
 part(parts,cylinder(.055,.055,.12,6),'#3d3d32',x,y,z,Math.PI/2);
}
function artillery(kind,team){
 const key=`gun-${kind}-${team}`;if(geoCache.has(key))return geoCache.get(key);const p=[],heavy=kind==='heavy',size=heavy?1.15:1;
 part(p,box(.85*size,.14,.28),'#5d6243',-.13,.32,0);part(p,box(.62,.1,.13),'#686744',-.65,.19,0,0,0,-.2);
 part(p,cylinder(.11,.13,heavy?1.1:.8,9),kind==='howitzer'?'#89764d':'#55584d',.14,.62,0,0,0,Math.PI/2+(kind==='howitzer'?.35:.07));
 wheel(p,-.1,.31,-.33);wheel(p,-.1,.31,.33);
 for(const x of [-.18,.1,.38])part(p,new T.TorusGeometry(.13,.014,5,14),'#969b88',x,.62,0,0,Math.PI/2,0);
 part(p,cylinder(.087,.087,.02,14),'#151d19',heavy?.7:.56,.65,0,0,0,Math.PI/2);
 part(p,box(.21,.2,.3),'#6b5a3d',-.7,.29,.46);
 for(const [x,z]of [[-.4,.48],[-.56,.49],[-.47,.63]])part(p,sphere(.065),'#383c34',x,.1,z);
 return geoCache.set(key,merge(p)).get(key);
}
function wagon(kind,team){
 const key=`wagon-${kind}-${team}`;if(geoCache.has(key))return geoCache.get(key);const p=[];
 part(p,box(1.3,.42,.7),'#79704a',-.1,.5,0);part(p,box(1.15,.58,.72),'#c4baa0',-.13,.94,0);part(p,cylinder(.38,.38,1.15,8),'#d0c5aa',-.13,1.22,0,0,0,Math.PI/2);
 for(const x of [-.55,.43])for(const z of [-.43,.43])wheel(p,x,.28,z,.25);
 part(p,box(.8,.06,.06),'#87754f',1,.5,-.24);part(p,box(.8,.06,.06),'#87754f',1,.5,.24);
 if(kind==='medical')for(const z of [-.37,.37]){part(p,box(.12,.37,.025),'#a14436',-.1,.98,z);part(p,box(.37,.12,.025),'#a14436',-.1,.98,z);}
 return geoCache.set(key,merge(p)).get(key);
}
function ring(radius,color){const pts=Array.from({length:65},(_,i)=>{const a=i/64*Math.PI*2;return new T.Vector3(Math.cos(a)*radius,.06,Math.sin(a)*radius);});return new T.Line(new T.BufferGeometry().setFromPoints(pts),new T.LineBasicMaterial({color,transparent:true,opacity:.65,depthTest:false,depthWrite:false}));}
function distantModel(kind,team,nation='france'){const key=`lod-${kind}-${team}-${nation}`;if(geoCache.has(key))return geoCache.get(key);const p=[],c=uniform(nation,kind).coat;if(CLASSES[kind].category==='cavalry'){part(p,box(.7,.4,.3),'#75513b',0,.5,0);part(p,box(.2,.35,.2),c,0,.95,0);part(p,box(.25,.35,.18),'#75513b',.35,.8,0);}else part(p,box(.2,.33,.23),c,0,.4,0);part(p,box(.14,.18,.15),'#bca17e',0,CLASSES[kind].category==='cavalry'?1.25:.68,0);part(p,box(.16,.12,.19),'#242b25',0,CLASSES[kind].category==='cavalry'?1.4:.8,0);part(p,box(.025,.65,.025),'#9c9479',.1,.6,-.18);const g=merge(p);geoCache.set(key,g);return g;}
function flagTexture(nation){if(flagTextures.has(nation))return flagTextures.get(nation);
 const c=document.createElement('canvas');c.width=128;c.height=80;const x=c.getContext('2d'),id=nationId(nation);x.fillStyle=NATIONS[id].standard;x.fillRect(0,0,128,80);
 if(id==='france'){for(const [i,color]of ['#244b83','#eee9d9','#b43935'].entries()){x.fillStyle=color;x.fillRect(i*128/3,0,128/3,80);}x.fillStyle='#c8a457';x.font='bold 28px Georgia';x.textAlign='center';x.fillText('N',64,52);}
 else if(id==='britain'){x.fillStyle='#24395f';x.fillRect(0,0,128,80);const cross=(color,width,diagonal)=>{x.strokeStyle=color;x.lineWidth=width;x.beginPath();if(diagonal){x.moveTo(0,0);x.lineTo(128,80);x.moveTo(128,0);x.lineTo(0,80);}else{x.moveTo(64,0);x.lineTo(64,80);x.moveTo(0,40);x.lineTo(128,40);}x.stroke();};cross('#eee9d9',16,true);cross('#af3337',6,true);cross('#eee9d9',26,false);cross('#af3337',14,false);}
 else {if(id==='russia'){x.fillStyle='#527e54';x.fillRect(0,0,128,80);x.fillStyle='#eee8d2';x.fillRect(48,0,32,80);x.fillRect(0,28,128,24);}if(id==='prussia'){x.fillStyle='#26313c';x.fillRect(57,0,14,80);x.fillRect(0,33,128,14);}x.fillStyle=id==='russia'?'#c8ab59':'#242a29';x.beginPath();x.ellipse(64,42,9,18,0,0,7);x.fill();for(const side of [-1,1]){x.beginPath();x.moveTo(64,45);x.lineTo(64+side*30,21);x.lineTo(64+side*22,50);x.closePath();x.fill();x.beginPath();x.arc(64+side*7,22,5,0,7);x.fill();}}
 x.strokeStyle='#cbb47c';x.lineWidth=3;x.strokeRect(2,2,124,76);const texture=new T.CanvasTexture(c);texture.userData.shared=true;flagTextures.set(nation,texture);return texture;
}
function spriteTexture(){const c=document.createElement('canvas');c.width=c.height=64;const x=c.getContext('2d'),g=x.createRadialGradient(32,32,1,32,32,30);g.addColorStop(0,'rgba(242,231,199,.55)');g.addColorStop(.45,'rgba(220,215,193,.27)');g.addColorStop(1,'rgba(213,213,198,0)');x.fillStyle=g;x.fillRect(0,0,64,64);return new T.CanvasTexture(c);}
export function buildUnitGeometry(kind,team=0,nation='france'){const category=CLASSES[kind].category;return category==='infantry'?soldier(kind,team,false,nation):category==='cavalry'?horse(kind,team,false,nation):isGun({kind})?artillery(kind,team):wagon(kind,team);}

export class Battlefield3D{
 constructor(canvas,overlay,minimap){
  this.events=new AbortController();const listen=(target,type,fn,options={})=>target.addEventListener(type,fn,{...options,signal:this.events.signal});
  this.projectileLines=[];this.canvas=canvas;this.overlay=overlay;this.minimap=minimap;this.labels=new Map();this.units=new Map();this.commanderObjects=[];this.smoke=[];this.seenShots=new Set();this.effectsTracker=new EffectTracker();this.flashes=true;this.touches=new Map();this.touchLock=false;this.view={x:FIELD.deployment,z:FIELD.height/2,distance:260,yaw:0,pitch:.72};this.keys=new Set();this.panDrag=null;this.lastTime=0;this.visualClock=0;this.quality='high';this.settings={...PRESETS.high};this.frameMetrics={fps:0,frameMs:0,culled:0};this.cameraVelocity={x:0,y:0,turn:0};this.frustum=new T.Frustum();this.frustumMatrix=new T.Matrix4();
  this.renderer=new T.WebGLRenderer({canvas,antialias:false,powerPreference:'high-performance'});this.renderer.setPixelRatio(Math.min(devicePixelRatio||1,1.65));this.renderer.info.autoReset=false;this.renderer.shadowMap.enabled=true;this.renderer.shadowMap.type=T.PCFSoftShadowMap;this.renderer.outputColorSpace=T.SRGBColorSpace;this.renderer.toneMapping=T.ACESFilmicToneMapping;this.renderer.toneMappingExposure=1.02;
  this.scene=new T.Scene();this.scene.background=new T.Color('#b3b9ad');this.scene.fog=new T.FogExp2('#b3b9ad',.0007);this.camera=new T.PerspectiveCamera(45,1,.2,1600);this.ray=new T.Raycaster();this.ndc=new T.Vector2();this.plane=new T.Plane(new T.Vector3(0,1,0),0);this.temp=new T.Vector3();
  this.scene.add(new T.HemisphereLight('#d5e2e4','#697153',2.2));const sun=new T.DirectionalLight('#fff0cc',3);sun.position.set(-15,95,10);sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);Object.assign(sun.shadow.camera,{left:-110,right:110,top:95,bottom:-95,near:1,far:280});sun.shadow.bias=-.0005;sun.shadow.normalBias=.12;sun.target.position.set(FIELD.width/2,0,FIELD.height/2);this.scene.add(sun,sun.target);this.sun=sun;this.baseFog=this.scene.fog;
  this.powder=new PowderLine(this.scene);this.volleyLight=new T.PointLight(0xffad59,0,12,1.5);this.scene.add(this.volleyLight);this.smokeTexture=spriteTexture();this.smokeTexture.userData.shared=true;this.loadMap('hills');
  this.targetMarker=ring(.8,'#e2c376');this.scene.add(this.targetMarker);this.targetMarker.visible=false;
  this.abilityRing=ring(1,'#e8ac54');this.abilityRing.renderOrder=9999;this.abilityRing.material.depthTest=false;this.abilityRing.material.depthWrite=false;this.scene.add(this.abilityRing);this.abilityRing.visible=false;this.range=ring(1,'#d2cd9b');this.scene.add(this.range);this.range.visible=false;this.targetLine=new T.Line(new T.BufferGeometry().setFromPoints([new T.Vector3(),new T.Vector3()]),new T.LineBasicMaterial({color:'#e4b56b',transparent:true,opacity:.8}));this.scene.add(this.targetLine);this.targetLine.visible=false;this.shapeGuide=new T.Line(new T.BufferGeometry().setFromPoints(Array.from({length:32},()=>new T.Vector3())),new T.LineBasicMaterial({color:'#e8d18a',depthTest:false}));this.scene.add(this.shapeGuide);this.shapeGuide.visible=false;this.shapeGuide.renderOrder=10000;this.shapeGuide.material.depthWrite=false;const previewGeo=new T.BufferGeometry();previewGeo.setAttribute('position',new T.BufferAttribute(new Float32Array(2048*3),3));this.shapeSlots=new T.Points(previewGeo,new T.PointsMaterial({color:'#ffe2a0',size:4,sizeAttenuation:false,depthTest:false,depthWrite:false}));this.shapeSlots.renderOrder=10001;this.shapeSlots.frustumCulled=false;this.scene.add(this.shapeSlots);this.shapeSlots.visible=false;this.shapeCaption=document.createElement('div');this.shapeDirection=new T.LineSegments(new T.BufferGeometry().setFromPoints(Array.from({length:6},()=>new T.Vector3())),new T.LineBasicMaterial({color:'#ffe2a0',depthTest:false,depthWrite:false}));this.shapeDirection.renderOrder=10002;this.scene.add(this.shapeDirection);this.shapeDirection.visible=false;this.shapeCaption.className='formation-caption';this.overlay.append(this.shapeCaption);
  const saved=readGraphics();this.qualityMode(saved.preset,saved.options);this.selectionBox=document.createElement('div');this.selectionBox.className='selection-marquee';overlay.append(this.selectionBox);
  listen(canvas,'wheel',e=>{e.preventDefault();this.view.distance=clamp(this.view.distance*Math.exp(e.deltaY*.0012),10,650);},{passive:false});
  listen(canvas,'pointerdown',e=>{if(e.button===1||(e.button===1&&e.altKey)){this.panDrag={x:e.clientX,y:e.clientY,rotate:e.altKey};canvas.setPointerCapture(e.pointerId);e.preventDefault();}});
  listen(canvas,'pointermove',e=>{if(!this.panDrag)return;const dx=e.clientX-this.panDrag.x,dy=e.clientY-this.panDrag.y;this.panDrag.x=e.clientX;this.panDrag.y=e.clientY;if(this.panDrag.rotate){this.view.yaw-=dx*.006;this.view.pitch=clamp(this.view.pitch+dy*.002,.4,1.15);}else this.pan(dx,dy);});
  listen(canvas,'pointerup',()=>this.panDrag=null);listen(canvas,'pointercancel',()=>this.panDrag=null);
  listen(window,'keydown',e=>{if(['INPUT','SELECT','TEXTAREA'].includes(e.target.tagName)||document.querySelector('dialog[open]'))return;if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','w','a','s','d'].includes(e.key)){e.preventDefault();this.keys.add(e.key);}if(e.key.toLowerCase()==='q')this.keys.add('q');if(e.key.toLowerCase()==='e')this.keys.add('e');});listen(window,'keyup',e=>{this.keys.delete(e.key);this.keys.delete(e.key.toLowerCase());});listen(window,'blur',()=>{this.keys.clear();this.panDrag=null;this.touches.clear();this.touchLock=false;});
  const touchState=()=>{const [a,b]=[...this.touches.values()];return a&&b?{x:(a.x+b.x)/2,y:(a.y+b.y)/2,d:Math.hypot(a.x-b.x,a.y-b.y)}:null;};
  listen(canvas,'pointerdown',e=>{if(e.pointerType!=='touch')return;this.touches.set(e.pointerId,{x:e.clientX,y:e.clientY});if(this.touches.size>1){this.touchLock=true;this.lastTouch=touchState();canvas.setPointerCapture(e.pointerId);e.preventDefault();}});
  listen(canvas,'pointermove',e=>{if(!this.touches.has(e.pointerId))return;this.touches.set(e.pointerId,{x:e.clientX,y:e.clientY});const t=touchState();if(t&&this.lastTouch){this.pan(t.x-this.lastTouch.x,t.y-this.lastTouch.y);this.view.distance=clamp(this.view.distance*this.lastTouch.d/Math.max(1,t.d),10,650);this.lastTouch=t;}});
  const endTouch=e=>{this.touches.delete(e.pointerId);if(!this.touches.size)this.touchLock=false;this.lastTouch=touchState();};listen(canvas,'pointerup',endTouch);listen(canvas,'pointercancel',endTouch);
  this.resize();this.updateCamera();
 }
 loadMap(id){
  if(this.mapId===id)return;for(const o of this.landObjects??[])disposeGraph(o);
  this.mapId=id;setMapTerrain(id);const before=new Set(this.scene.children);this.makeTerrain();this.makeLandscape();this.makeTown();makeEnvironment(this.scene,id);this.makeDeployment();if(this.fogMesh){disposeGraph(this.fogMesh);this.fogMesh=null;}this.landObjects=this.scene.children.filter(o=>!before.has(o));
 }
 makeTown(){
  const parts=[];for(const h of buildingsFor(this.mapId)){const y=groundHeight(h.x,h.y);part(parts,box(h.rx*2,h.height,h.ry*2),h.roof?'#bcb39a':'#d7c9ab',h.x,y+h.height/2,h.y);const roof=new T.CylinderGeometry(0,1,1,4);roof.rotateY(Math.PI/4);roof.scale(h.rx*1.65,1.6,h.ry*1.65);part(parts,roof,h.roof?'#5c645e':'#874c36',h.x,y+h.height+.8,h.y);for(const side of [-1,1]){for(const dx of [-.9,.9]){part(parts,box(.5,.65,.06),'#303f3b',h.x+dx,y+1.7,h.y+side*(h.ry+.03));}part(parts,box(.6,1.35,.06),'#60533e',h.x,y+.675,h.y+side*(h.ry+.03));}part(parts,box(.4,1.1,.4),'#a39880',h.x+.7,y+h.height+1,h.y+.6);}
  if(parts.length){const buildings=new T.Mesh(merge(parts),lit);buildings.castShadow=buildings.receiveShadow=true;this.scene.add(buildings);}
 }
 makeTerrain(){
  const g=new T.PlaneGeometry(FIELD.width+160,FIELD.height+160,200,160);g.rotateX(-Math.PI/2);g.translate(FIELD.width/2,0,FIELD.height/2);const p=g.attributes.position,c=new Float32Array(p.count*3);
  for(let i=0;i<p.count;i++){const x=p.getX(i),z=p.getZ(i);p.setY(i,groundHeight(x,z));let color=new T.Color('#6a7850');const noise=Math.sin(x*.051+z*.073)*Math.cos(z*.045-x*.062)*.018;color.offsetHSL(0,noise*.5,noise);if(terrainAt(x,z)==='mud')color.lerp(new T.Color('#655d42'),.45);c.set([color.r,color.g,color.b],i*3);}
  const grass=document.createElement('canvas');grass.width=grass.height=this.settings.texture;const gx=grass.getContext('2d'),pixels=gx.createImageData(grass.width,grass.height);let seed=42;for(let i=0;i<pixels.data.length;i+=4){seed=(1664525*seed+1013904223)>>>0;const n=197+(seed%35);pixels.data.set([n-3,n,n-8,255],i);}gx.putImageData(pixels,0,0);const texture=new T.CanvasTexture(grass);texture.wrapS=texture.wrapT=T.RepeatWrapping;texture.repeat.set(45,38);texture.colorSpace=T.SRGBColorSpace;texture.anisotropy=Math.min(8,this.renderer.capabilities.getMaxAnisotropy());
  g.setAttribute('color',new T.BufferAttribute(c,3));g.computeVertexNormals();this.ground=new T.Mesh(g,new T.MeshStandardMaterial({vertexColors:true,map:texture,roughness:1}));this.ground.receiveShadow=true;this.scene.add(this.ground);
  // Two worn wagon tracks run across the landscape.
  for(const offset of [-.42,.42]){const pts=[];for(let i=-70;i<=FIELD.width+70;i+=2){const z=FIELD.height*.5+5*Math.sin(i*.035)+offset;pts.push(new T.Vector3(i,groundHeight(i,z)+.03,z));}const path=new T.CatmullRomCurve3(pts),track=new T.Mesh(new T.TubeGeometry(path,140,.16,4,false),new T.MeshStandardMaterial({color:'#a59b72',transparent:true,opacity:.45,roughness:1}));this.scene.add(track);}
 }
 makeLandscape(){
  let seed=19;const rand=()=>{seed=(1664525*seed+1013904223)>>>0;return seed/4294967296;};
  const trunks=new T.InstancedMesh(cylinder(.08,.16,2,5),new T.MeshStandardMaterial({color:'#68583c',roughness:1}),900),crowns=new T.InstancedMesh(new T.IcosahedronGeometry(1.15,2),new T.MeshStandardMaterial({color:'#394b31',roughness:1}),900);this.treeCrowns=crowns;let count=0;
  const places=[];for(const f of TERRAINS.filter(t=>t.type==='forest'))for(let i=0;i<110;i++){const a=rand()*Math.PI*2,r=Math.sqrt(rand());places.push({x:f.x+Math.cos(a)*f.rx*r,z:f.y+Math.sin(a)*f.ry*r,s:.8+rand()*.6});}
  for(let i=0;i<400;i++)places.push({x:-60+rand()*(FIELD.width+120),z:rand()>.5?-15-rand()*28:FIELD.height+15+rand()*35,s:1+rand()*1.6});
  for(const p of places.slice(0,Math.round(places.length*this.settings.vegetation/2))){if(count>=900)break;const y=groundHeight(p.x,p.z);matrix.position.set(p.x,y+p.s,p.z);matrix.scale.set(p.s,p.s,p.s);matrix.rotation.set(0,rand()*Math.PI,0);matrix.updateMatrix();trunks.setMatrixAt(count,matrix.matrix);matrix.position.y=y+2.4*p.s;matrix.scale.set(p.s,p.s*1.25,p.s);matrix.updateMatrix();crowns.setMatrixAt(count,matrix.matrix);crowns.setColorAt(count,new T.Color().setHSL(.22+rand()*.055,.2,.22+rand()*.1));count++;}
  this.wind={value:0};crowns.material.onBeforeCompile=shader=>{shader.uniforms.wind=this.wind;shader.vertexShader='uniform float wind;\n'+shader.vertexShader;shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\ntransformed.x+=sin(wind+float(gl_InstanceID)*1.7+position.y)*max(0.,position.y)*.035;');};trunks.count=crowns.count=count;trunks.castShadow=crowns.castShadow=true;trunks.receiveShadow=crowns.receiveShadow=true;this.scene.add(trunks,crowns);
  // Distant hills create a horizon beyond the playable field.
  for(let i=0;i<24;i++){const hill=new T.Mesh(new T.SphereGeometry(1,16,8),new T.MeshStandardMaterial({color:'#858b72',roughness:1}));hill.position.set(-80+i*25,-3,-72-rand()*20);hill.scale.set(20+rand()*20,9+rand()*9,15+rand()*20);this.scene.add(hill);}
  // Fence rails and stone piles give the battlefield a human scale.
  const fence=new T.Group(),wood=new T.MeshStandardMaterial({color:'#78694b',roughness:1});for(let x=92;x<140;x+=2.5){const z=15,y=groundHeight(x,z),post=new T.Mesh(box(.13,.9,.13),wood);post.position.set(x,y+.45,z);fence.add(post);for(const h of [.35,.7]){const rail=new T.Mesh(box(2.5,.08,.08),wood);rail.position.set(x+1.25,y+h,z);fence.add(rail);}}this.scene.add(fence);
 }
 makeDeployment(){
  this.deployment=[];for(const team of [0,1]){const bounds=deploymentBounds(team),points=[];
   const corners=[[bounds.minX,0],[bounds.maxX,0],[bounds.maxX,FIELD.height],[bounds.minX,FIELD.height],[bounds.minX,0]];
   for(let edge=0;edge<4;edge++){const [a,b]=[corners[edge],corners[edge+1]];for(let i=0;i<40;i++){const x=a[0]+(b[0]-a[0])*i/40,z=a[1]+(b[1]-a[1])*i/40;points.push(new T.Vector3(x,groundHeight(x,z)+.2,z));}}
   const outline=new T.LineLoop(new T.BufferGeometry().setFromPoints(points),new T.LineBasicMaterial({color:team?'#c58c76':'#83bacb',transparent:true,opacity:.7,depthTest:false,depthWrite:false}));outline.renderOrder=3;this.scene.add(outline);this.deployment.push(outline);
  }
 }
 isCameraGesture(){return !!this.panDrag||this.touches.size>1||this.touchLock;}
 resize(){const r=this.canvas.getBoundingClientRect();const width=Math.max(1,r.width),height=Math.max(1,r.height);if(this.width===width&&this.height===height)return;this.width=width;this.height=height;this.renderer.setSize(this.width,this.height,false);this.camera.aspect=this.width/this.height;this.camera.updateProjectionMatrix();this.postFX?.resize(width,height);}
 pan(dx,dy){this.trackId=null;Object.assign(this.view,cameraPan(this.view,dx,dy));}
 updateCamera(){const v=this.view;this.camera.position.set(v.x+Math.sin(v.yaw)*Math.cos(v.pitch)*v.distance,Math.max(groundHeight(v.x,v.z)+Math.sin(v.pitch)*v.distance,groundHeight(v.x+Math.sin(v.yaw)*Math.cos(v.pitch)*v.distance,v.z+Math.cos(v.yaw)*Math.cos(v.pitch)*v.distance)+1.2),v.z+Math.cos(v.yaw)*Math.cos(v.pitch)*v.distance);for(const h of buildingsFor(this.mapId))if(Math.abs(this.camera.position.x-h.x)<h.rx+1&&Math.abs(this.camera.position.z-h.y)<h.ry+1)this.camera.position.y=Math.max(this.camera.position.y,groundHeight(h.x,h.y)+h.height+2.5);this.camera.lookAt(v.x,groundHeight(v.x,v.z),v.z);this.camera.updateMatrixWorld();}
 reset(team=0){this.trackId=null;this.cameraVelocity={x:0,y:0,turn:0};Object.assign(this.view,{x:team?FIELD.width-FIELD.deployment:FIELD.deployment,z:FIELD.height/2,distance:260,yaw:0,pitch:.72});this.updateCamera();}
 focus(unit){this.trackId=null;this.view.x=unit.x;this.view.z=unit.y;this.view.distance=38;this.updateCamera();}
 qualityMode(value,custom){this.quality=PRESETS[value]?value:'custom';this.settings=sanitizeGraphics(custom??PRESETS[value]??this.settings);const o=this.settings;this.adaptiveScale=1;this.adaptiveFrames=0;this.renderer.shadowMap.enabled=o.shadow>0;this.sun.shadow.mapSize.set(o.shadow||256,o.shadow||256);this.sun.shadow.map?.dispose();this.sun.shadow.map=null;this.renderer.setPixelRatio(Math.min(2,(devicePixelRatio||1)*o.resolution));this.camera.far=o.distance+250;this.camera.updateProjectionMatrix();this.scene.fog=o.atmosphere?this.baseFog:null;if(!this.postFXPromise)this.postFXPromise=createPostFX(this).then(p=>{if(this.disposed){p.dispose();return;}this.postFX=p;p.apply(this.settings);p.resize(this.width,this.height);}).catch(e=>{console.warn('Post effects unavailable:',e.message);this.postFXError=e.message;});this.postFX?.apply(o);this.postFX?.resize(this.width,this.height);writeGraphics(this.quality,o);const id=this.mapId;this.mapId=null;this.loadMap(id);}

 world(e){const r=this.canvas.getBoundingClientRect();this.ndc.set((e.clientX-r.left)/r.width*2-1,-(e.clientY-r.top)/r.height*2+1);this.ray.setFromCamera(this.ndc,this.camera);const hits=this.ray.intersectObject(this.ground);if(hits.length)return {x:hits[0].point.x,y:hits[0].point.z};const hit=this.ray.ray.intersectPlane(this.plane,this.temp);return hit?{x:hit.x,y:hit.z}:{x:-999,y:-999};}
 project(x,z,height=.5){const p=new T.Vector3(x,groundHeight(x,z)+height,z).project(this.camera);return {x:(p.x+1)*this.width/2,y:(1-p.y)*this.height/2,visible:p.z>-1&&p.z<1&&p.x>-1.2&&p.x<1.2&&p.y>-1.3&&p.y<1.2};}
 pick(p,battle){return allUnits(battle).filter(u=>u.hp>0&&!u.escaped).map(u=>({u,p:this.project(u.x,u.y,1),r:formationRadius(u)})).filter(v=>v.p.visible&&Math.hypot(v.u.x-p.x,v.u.y-p.y)<v.r).sort((a,b)=>Math.hypot(a.u.x-p.x,a.u.y-p.y)-Math.hypot(b.u.x-p.x,b.u.y-p.y))[0]?.u;}
 makeRegiment(u,team){
  const nation=nationId(u.nation),root=new T.Group(),s=CLASSES[u.kind],max=establishment(u.kind);
  const model=new T.InstancedMesh(buildUnitGeometry(u.kind,team,nation),lit,max);model.instanceMatrix.setUsage(T.DynamicDrawUsage);model.castShadow=false;model.frustumCulled=false;root.add(model);
  let legs=null,crew=null,crewLegs=null;if(s.category!=='support'){legs=new T.InstancedMesh(s.category==='infantry'?soldier(u.kind,team,true,nation):horse(u.kind,team,true,nation),lit,max);legs.instanceMatrix.setUsage(T.DynamicDrawUsage);legs.frustumCulled=false;root.add(legs);legs.material=marchMaterial;}else if(isGun(u)){crew=new T.InstancedMesh(soldier('field',team,false,nation),lit,18);crew.frustumCulled=false;root.add(crew);crewLegs=new T.InstancedMesh(soldier('field',team,true,nation),lit,18);crewLegs.frustumCulled=false;root.add(crewLegs);}
  let rig=null;if(s.category!=='support'){const partMesh=type=>{const m=new T.InstancedMesh(rigGeometry(type,team,nation,u.kind),lit,max);m.frustumCulled=false;m.instanceMatrix.setUsage(T.DynamicDrawUsage);root.add(m);return m;};rig={left:partMesh('arm'),right:partMesh('arm'),weapon:partMesh(s.category==='cavalry'&&!['carabiner','cuirassier'].includes(u.kind)?'sabre':'musket')};}
  const staff=new T.Group();if(['infantry','cavalry'].includes(s.category)){for(let i=0;i<3;i++){const person=new T.Mesh(wholeFigure(s.category==='cavalry'?'commander':i===0?'guard':'line',team,nation),lit);person.position.set(-1.2,0,(i-1)*.7);staff.add(person);}const drum=new T.Mesh(cylinder(.16,.16,.23,10),new T.MeshStandardMaterial({color:'#c6a55e'}));drum.position.set(-.95,s.category==='cavalry'?.95:.43,.7);staff.add(drum);const sword=new T.Mesh(rigGeometry('sabre',team,nation,u.kind),lit);sword.position.set(-.8,s.category==='cavalry'?1.25:.6,-.7);staff.add(sword);}root.add(staff);
  const pole=new T.Mesh(cylinder(.02,.02,2.5,5),new T.MeshStandardMaterial({color:'#c3b48c'}));pole.position.set(-.6,1.25,-1);root.add(pole);
  const flag=new T.Mesh(new T.PlaneGeometry(.75,.47,6,3),new T.MeshStandardMaterial({map:flagTexture(nation),side:T.DoubleSide,roughness:1}));flag.position.set(-.23,2.22,-1);root.add(flag);
  const shadowKey='contact-shadow';if(!geoCache.has(shadowKey))geoCache.set(shadowKey,new T.CircleGeometry(1,8).rotateX(-Math.PI/2));const contacts=new T.InstancedMesh(geoCache.get(shadowKey),new T.MeshBasicMaterial({color:'#18221a',transparent:true,opacity:.22,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1}),max);contacts.frustumCulled=false;root.add(contacts);const selected=ring(2.2,'#edcf84');root.add(selected);selected.visible=false;
  const label=document.createElement('button');label.className='regiment-label';label.type='button';label.dataset.unit=u.id;label.innerHTML='<span class="regiment-banner">⚑</span><span class="regiment-name"></span><span class="regiment-health"><i></i></span><span class="regiment-morale"><i></i></span>';label.setAttribute('aria-label',CLASSES[u.kind].name);this.overlay.append(label);this.labels.set(u.id,label);
  this.scene.add(root);const v={root,model,contacts,rig,staff,legs,crew,crewLegs,pole,flag,selected,label,x:u.x,z:u.y,angle:u.angle,kind:u.kind,team,nation,lastShot:-99};this.units.set(u.id,v);this.installCrowd(v,u,1);if(isGun(u))this.installCrew(v,u);return v;
 }
 async installCrowd(v,u,lod){if(v.pendingCrowd)return;v.pendingCrowd=true;try{const crowd=await createCrowd(u.kind,u.nation,establishment(u.kind),{lod});if(this.disposed||this.units.get(u.id)!==v){crowd.dispose();return;}disposeGraph(v.model);if(v.legs){disposeGraph(v.legs);v.legs=null;}if(v.rig){for(const m of Object.values(v.rig))disposeGraph(m);v.rig=null;}v.model=crowd.mesh;v.crowd=crowd;v.root.add(crowd.mesh);if(!v.staffCrowds&&CLASSES[u.kind].category!=='support'){v.staffCrowds=[];disposeGraph(v.staff);v.staff=new T.Group();v.root.add(v.staff);for(const [i,kind]of ['standard'].entries()){const member=await createCrowd(CLASSES[u.kind].category==='cavalry'?'commander':kind,u.nation,1,{lod:1});if(this.disposed||this.units.get(u.id)!==v){member.dispose();return;}member.mesh.position.set(0,0,0);member.mesh.setMatrixAt(0,new T.Matrix4());v.staff.add(member.mesh);v.staffCrowds.push(member);}if(CLASSES[u.kind].category==='infantry'){v.pole.visible=false;v.flag.position.set(-.8,1.62,-.17);}}}catch(e){this.crowdError=e.message;console.warn('Model fallback:',e.message);}finally{v.pendingCrowd=false;}}
 async installCrew(v,u){try{const crew=await createCrowd('crew',u.nation,18,{lod:1});if(this.disposed||this.units.get(u.id)!==v){crew.dispose();return;}disposeGraph(v.crew);disposeGraph(v.crewLegs);v.crew=crew.mesh;v.crewLegs=null;v.crewCrowd=crew;v.root.add(crew.mesh);}catch(e){this.crowdError=e.message;}}
 takeParticle(color,flash=false){this.particlePool??=[];const sprite=this.particlePool.pop()??new T.Sprite(new T.SpriteMaterial({map:this.smokeTexture,transparent:true,depthWrite:false}));sprite.material.color.set(color);sprite.material.opacity=.45;sprite.material.blending=flash?T.AdditiveBlending:T.NormalBlending;return sprite;}
 releaseParticle(sprite){sprite.removeFromParent();this.particlePool??=[];if(this.particlePool.length<400)this.particlePool.push(sprite);else sprite.material.dispose();}
 emitSmoke(u,v,e,battle){
  v.lastShot=this.visualClock;
  if(e.bits){
   const r=roster(u),c=Math.cos(v.angle),s=Math.sin(v.angle);
   const yaw=Math.atan2(e.y2-e.y,e.x2-e.x)-v.angle;
   for(const id of members(e.bits)){
    const slot=r.slot[id],p=slot<0?null:(v.byId?.[id]??location(r,id,e.at));
    if(!p){const corpse=battle.corpses.find(body=>body.source===u.id&&body.soldier===id);if(corpse)this.powder.emit(corpse.x,groundHeight(corpse.x,corpse.y)+.5,corpse.y,this.visualClock);continue;}
    const rank=isFoot(u)?frontRank(u,r,slot,{x:e.x2,y:e.y2}):-1;
    const muzzle=v.crowd?.instancePoses().muzzle(rank)??{x:.81,y:rank===0?.4:.61,z:0};
    const aim=u.formation==='square'?-(p.facing??0):yaw;
    const dx=Math.cos(aim)*muzzle.x-Math.sin(aim)*muzzle.z,dz=Math.sin(aim)*muzzle.x+Math.cos(aim)*muzzle.z;
    const bx=v.x+c*p.x-s*p.z,bz=v.z+s*p.x+c*p.z;
    this.powder.emit(bx+c*dx-s*dz,groundHeight(bx,bz)+muzzle.y,bz+s*dx+c*dz,this.visualClock);
   }
   if(v.root.visible&&this.camera.position.distanceTo(v.root.position)<65){
    this.volleyLight.position.copy(v.root.position);this.volleyLight.position.y+=1;
    this.ignition=this.visualClock;this.lightPower=Math.min(2.3,.15+e.count*.032);
   }
   return;
  }
  if(this.flashes){const flash=this.takeParticle('#ffd27d',true);flash.position.set(v.x+Math.cos(v.angle),groundHeight(v.x,v.z)+.65,v.z+Math.sin(v.angle));flash.scale.setScalar(e.type==='cannon'?.7:.35);this.scene.add(flash);this.smoke.push({sprite:flash,age:0,life:.09,drift:0,flash:true});}

  const number=Math.round((e.type==='cannon'?14:18)*Math.min(1,this.settings.particles/220));for(let i=0;i<number;i++){if(this.smoke.length>=this.settings.particles){const old=this.smoke.shift();this.releaseParticle(old.sprite);}const sprite=this.takeParticle('#e4e1cb');const spread=e.type==='cannon'?.7:3.4;const off=(i/(number-1)-.5)*spread;sprite.position.set(v.x+Math.cos(v.angle)*.7-Math.sin(v.angle)*off,groundHeight(v.x,v.z)+.6,v.z+Math.sin(v.angle)*.7+Math.cos(v.angle)*off);sprite.scale.setScalar(.5);this.scene.add(sprite);this.smoke.push({sprite,age:0,life:e.type==='cannon'?9:6,drift:(i%3-.5)*.18});}
 }
 render(battle,{selected=new Set(),myTeam=0,owner=null,commanderSelected=false,spectator=false,pointer=null,orderMode=null,drag=null,shapeDrag=null,now=0,paused=false}={}){
  this.renderedFrames=(this.renderedFrames??0)+1;
  this.loadMap(battle.mapId??'hills');if(this.lastGeneration!==battle.generation||battle.time<(this.lastBattleTime??-1)-.1){for(const p of this.smoke){this.releaseParticle(p.sprite);}this.smoke=[];this.effectsTracker.reset();this.powder.reset();this.seenShots.clear();for(const u of battle.units){const v=this.units.get(u.id);if(v){v.x=u.x;v.z=u.y;v.angle=u.angle;v.positions=null;v.byId=null;v.records=null;v.layoutKey=null;}}this.lastGeneration=battle.generation;}this.lastBattleTime=battle.time;
  const rawMs=this.lastTime?now-this.lastTime:16;this.frameMetrics.frameMs=this.frameMetrics.frameMs?this.frameMetrics.frameMs*.95+rawMs*.05:rawMs;this.frameMetrics.fps=1000/Math.max(1,this.frameMetrics.frameMs);this.renderer.info.reset();const dt=Math.min(.06,Math.max(0,(now-this.lastTime)/1000));this.lastTime=now;if(this.wind)this.wind.value=now*.0007;if(this.settings.adaptive&&now>(this.nextAdaptive??0)){this.nextAdaptive=now+2000;const next=adaptiveResolution(this.adaptiveScale??1,this.frameMetrics.frameMs);if(next!==this.adaptiveScale){this.adaptiveScale=next;this.renderer.setPixelRatio(Math.min(2,(devicePixelRatio||1)*this.settings.resolution*next));this.postFX?.resize(this.width,this.height);}}if(!paused)this.visualClock+=dt;marchClock.value=this.visualClock;
  const has=k=>this.keys.has(k),velocity=this.cameraVelocity,ease=1-Math.exp(-dt*9),horizontal=(has('ArrowLeft')||has('a')?1:0)-(has('ArrowRight')||has('d')?1:0),vertical=(has('ArrowUp')||has('w')?1:0)-(has('ArrowDown')||has('s')?1:0),turn=(has('q')?1:0)-(has('e')?1:0);velocity.x+=(horizontal-velocity.x)*ease;velocity.y+=(vertical-velocity.y)*ease;velocity.turn+=(turn-velocity.turn)*ease;if(horizontal||vertical||turn)this.trackId=null;if(Math.abs(velocity.x)+Math.abs(velocity.y)>.001)this.pan(velocity.x*192*dt,velocity.y*192*dt);this.view.yaw+=velocity.turn*dt;if(this.trackId!=null){const target=allUnits(battle).find(u=>u.id===this.trackId&&u.hp>0&&!u.escaped);if(target){this.view.x+=(target.x-this.view.x)*ease;this.view.z+=(target.y-this.view.z)*ease;}else this.trackId=null;}this.updateCamera();this.sun.target.position.set(this.view.x,0,this.view.z);this.sun.position.set(this.view.x-60,130,this.view.z-40);

  this.deployment.forEach((m,i)=>{m.visible=battle.phase==='deployment'&&i===myTeam&&!battle.deploymentZones?.some(z=>z.team===i);});
  this.frustum.setFromProjectionMatrix(this.frustumMatrix.multiplyMatrices(this.camera.projectionMatrix,this.camera.matrixWorldInverse));this.frameMetrics.culled=0;const visibleUnits=allUnits(battle);const ids=new Set(visibleUnits.map(u=>u.id));for(const [id,v]of this.units)if(!ids.has(id)||visibleUnits.find(u=>u.id===id).kind!==v.kind){disposeGraph(v.root);v.label.remove();this.units.delete(id);this.labels.delete(id);}
  const movingUnits=new Set();for(const u of visibleUnits){let v=this.units.get(u.id),relative=u.team===myTeam?0:1;if(v&&(v.team!==relative||v.nation!==nationId(u.nation))){disposeGraph(v.root);v.label.remove();this.units.delete(u.id);v=null;}v??=this.makeRegiment(u,relative);const alive=u.hp>0&&!u.escaped;v.root.visible=alive;v.label.hidden=!alive;if(!alive)continue;
   const lerp=1-Math.exp(-dt*18);v.x+=(u.x-v.x)*lerp;v.z+=(u.y-v.z)*lerp;v.angle+=shortestAngle(v.angle,u.angle)*lerp;v.root.position.set(v.x,groundHeight(v.x,v.z),v.z);v.root.rotation.y=-v.angle;const bounds=new T.Sphere(new T.Vector3(v.x,v.root.position.y+1,v.z),formationRadius(u)+2),onScreen=this.frustum.intersectsSphere(bounds)&&this.camera.position.distanceTo(bounds.center)<this.settings.distance;if(!onScreen&&!selected.has(u.id)){v.root.visible=false;v.label.hidden=true;this.frameMetrics.culled++;continue;}
   const individualUnit=isIndividual(u),records=individualUnit?(v.records=roster(u,v.records)):null,count=displayCount(u);
   const layoutKey=`${u.formation}:${u.width}:${u.columns}:${u.spacing}:${JSON.stringify(u.frontage)}:${count}`;if(v.layoutKey!==layoutKey){v.reformUntil=now+1200;v.layoutKey=layoutKey;v.layout=records?records.goals:matchFormation(v.positions,formationLayout(u,count));}const layout=records?.goals??v.layout;const cameraDistance=this.camera.position.distanceTo(v.root.position);if(CLASSES[u.kind].category!=='support'&&!v.crowd)v.model.geometry=cameraDistance<45&&this.settings.detail>=2?buildUnitGeometry(u.kind,relative,u.nation):distantModel(u.kind,relative,u.nation);v.model.count=count;if(v.crowd){v.model.castShadow=this.quality==='cinematic'&&this.settings.shadow>0&&cameraDistance<45;const desired=CLASSES[u.kind].category!=='support'&&cameraDistance>(this.settings.detail>=2?95:this.settings.detail===1?52:26)?2:cameraDistance<65&&this.settings.detail>=2?0:1;if(v.crowd.lod!==desired&&!v.pendingCrowd)this.installCrowd(v,u,desired);v.crowd.update({...u,reforming:now<v.reformUntil,visualSpeed:u.actualSpeed??CLASSES[u.kind].speed*.2,distanceTravelled:(v.visualDistance=(v.visualDistance??u.distanceTravelled??0)+((u.distanceTravelled??0)-(v.visualDistance??u.distanceTravelled??0))*(1-Math.exp(-dt*18)))},battle.time,now/1000,{fps:this.settings.animation});v.previousX=u.x;v.previousY=u.y;for(const staff of v.staffCrowds??[])staff.update(u,battle.time,now/1000,{fps:this.settings.animation,...(individualUnit?{previewClip:u.routed?'rout':u.moving?'march':'attention'}:{})});}if(v.rig)for(const m of Object.values(v.rig)){m.count=count;m.visible=cameraDistance<(this.settings.detail>=2?70:35);}v.staff.visible=count>0&&(individualUnit?!!v.staffCrowds?.length:cameraDistance<100&&this.settings.detail>0);if(v.legs){v.legs.count=count;v.legs.material=u.moving&&!paused?marchMaterial:lit;}
   const poses=records&&v.crowd?.instancePoses(),base=clipState(u,battle.time);
   const updateSlots=v.crowd?.lod!==2||now>=(v.nextSlotUpdate??0)||v.lastFiles!==u.files||v.poseMesh!==v.model||v.poseShot!==u.lastShot;
   if(updateSlots){v.nextSlotUpdate=now+100;v.lastFiles=u.files;v.poseMesh=v.model;v.poseShot=u.lastShot;}
   const adversary=records&&(battle.time-(u.bout?.at??-99)<1.25||battle.time-(u.parry?.at??-99)<.85)?visibleUnits.find(t=>t.id===(battle.time-(u.bout?.at??-99)<1.25?u.bout?.target:u.parry?.source)):null;
   const opponents=adversary&&isIndividual(adversary)?roster(adversary):null;
   const aimUnit=visibleUnits.find(t=>t.id===(u.target??u.aimTarget))??{x:u.x+Math.cos(u.angle),y:u.y+Math.sin(u.angle)};
   v.positions??=[];if(records)v.byId??=[];
   for(let i=0;updateSlots&&i<count;i++){
    const id=records?.ids[i]??i,goal=records?location(records,id,battle.time):supportPosition(u,layout[i],i);
    const local=records?(v.byId[id]??={...goal}):(v.positions[i]??={...goal});
    v.positions[i]=local;
    const smooth=battle.phase==='deployment'?Math.min(1,dt*5):1-Math.exp(-dt*(records?12:2));
    local.x+=(goal.x-local.x)*smooth;local.z+=(goal.z-local.z)*smooth;
    if(poses){const rank=frontRank(u,records,i,aimUnit),[clip,phase]=soldierPose(u,records,id,battle.time,rank,base,shortestAngle(v.angle,u.angle));poses.set(i,id,clip,phase,battle.time);}
    const walk=!v.crowd&&u.moving&&!paused?Math.sin(this.visualClock*10+i*.6)*.025:0;const wx=v.x+Math.cos(v.angle)*local.x-Math.sin(v.angle)*local.z,wz=v.z+Math.sin(v.angle)*local.x+Math.cos(v.angle)*local.z,foot=groundHeight(wx,wz)-v.root.position.y;matrix.position.set(local.x-(isGun(u)?Math.max(0,.22-(this.visualClock-v.lastShot))*.5:0),foot+walk,local.z);const state=animationState(u,battle.time),melee=state==='sabre'||state==='bayonet';let facing=goal.facing??0;
    if(opponents){const other=records.opponents.get(id)??records.guards.get(id),point=location(opponents,other,battle.time);if(point){const p=worldPosition(adversary,point);facing=-shortestAngle(v.angle,Math.atan2(p.y-wz,p.x-wx));}}
    local.facing=(local.facing??facing)+shortestAngle(local.facing??facing,facing)*Math.min(1,dt*10);matrix.rotation.set(0,local.facing,v.crowd?0:melee?Math.sin(this.visualClock*9+i)*.08:u.moving&&!paused?Math.sin(this.visualClock*10+i*.6)*.025:0);const standard=individualUnit&&id===bearerId(u)&&v.staff.visible;
    if(standard){v.staff.position.set(local.x,foot,local.z);v.flag.position.set(local.x+.31,foot+(isFoot(u)?1.64:2.29),local.z-.17);if(!isFoot(u)){v.pole.position.set(local.x,foot+1.65,local.z-.17);v.pole.scale.y=.65;}}
    matrix.scale.setScalar(standard?0:1);matrix.updateMatrix();v.model.setMatrixAt(i,matrix.matrix);if(v.contacts&&this.settings.shadow>0&&cameraDistance<90){matrix.position.y=foot+.028;matrix.rotation.set(0,0,0);const mounted=CLASSES[u.kind].category==='cavalry',radius=mounted?.24:CLASSES[u.kind].category==='support'?.4:.13;matrix.scale.set(radius*(mounted?1.9:1),1,radius);matrix.updateMatrix();v.contacts.setMatrixAt(i,matrix.matrix);}if(v.legs){matrix.scale.setScalar(1);matrix.position.y=foot;matrix.rotation.z=u.moving&&!paused?Math.sin(this.visualClock*10+i*.6)*.12:0;matrix.updateMatrix();v.legs.setMatrixAt(i,matrix.matrix);}}
   if(updateSlots)poses?.flush();
   const aim=visibleUnits.find(t=>t.id===(u.target??u.aimTarget));v.aimYaw=aim?shortestAngle(u.angle,Math.atan2(aim.y-u.y,aim.x-u.x)):0;if(v.crowd&&CLASSES[u.kind].category!=='support')v.crowd.uniforms.aimYaw.value=u.formation!=='square'&&(individualUnit?(!isFoot(u)||!u.moving)&&u.combatMode!=='melee':['aim','fire','mounted_fire','reload'].includes(clipState(u,battle.time)))?-v.aimYaw:0;
   if(u.moving&&!paused&&now>(v.nextDust??0)&&this.smoke.length<this.settings.particles*.65){v.nextDust=now+(CLASSES[u.kind].category==='cavalry'?160:350);const sprite=this.takeParticle('#a49a7c');sprite.position.set(v.x,groundHeight(v.x,v.z)+.1,v.z);this.scene.add(sprite);this.smoke.push({sprite,age:0,life:1.5,drift:.02});}
   if(v.rig?.weapon.visible)this.animateRig(v,u,layout,count,battle.time,paused);
   if(updateSlots)v.model.instanceMatrix.needsUpdate=true;if(v.contacts){v.contacts.count=count;v.contacts.visible=this.settings.shadow>0&&cameraDistance<90;if(updateSlots&&v.contacts.visible)v.contacts.instanceMatrix.needsUpdate=true;}if(v.legs)v.legs.instanceMatrix.needsUpdate=true;
   if(v.crew){
    const crew=v.crewState=crewState(u,v.crewState),records=roster(crew);
    v.crew.count=records.ids.length;if(v.crewLegs)v.crewLegs.count=records.ids.length;
    const poses=v.crewCrowd?.instancePoses();v.crewCrowd?.update(u,battle.time,now/1000,{fps:this.settings.animation});
    for(const [i,id] of records.ids.entries()){
     const p=location(records,id,battle.time),wx=v.x+Math.cos(v.angle)*p.x-Math.sin(v.angle)*p.z,wz=v.z+Math.sin(v.angle)*p.x+Math.cos(v.angle)*p.z;
     matrix.position.set(p.x,groundHeight(wx,wz)-v.root.position.y,p.z);
     matrix.rotation.set(0,p.facing??0,0);matrix.scale.setScalar(1);matrix.updateMatrix();
     v.crew.setMatrixAt(i,matrix.matrix);if(v.crewLegs)v.crewLegs.setMatrixAt(i,matrix.matrix);
     if(poses){const [clip,phase]=crewPose(u,crew,id,battle.time);poses.set(i,id,clip,phase,battle.time);}
    }
    poses?.flush();v.crew.instanceMatrix.needsUpdate=true;
    if(v.crewLegs)v.crewLegs.instanceMatrix.needsUpdate=true;
   }
   const flagPositions=v.flag.geometry.attributes.position;for(let i=0;i<flagPositions.count;i++)flagPositions.setZ(i,Math.sin(this.visualClock*4+flagPositions.getX(i)*6+u.id)*.055);flagPositions.needsUpdate=true;v.selected.visible=selected.has(u.id);if(CLASSES[u.kind].category==='infantry'){v.selected.scale.setScalar(1);const f=formationFootprint(u),corners=[[-f.halfDepth-.4,-f.halfWidth-.4],[f.halfDepth+.4,-f.halfWidth-.4],[f.halfDepth+.4,f.halfWidth+.4],[-f.halfDepth-.4,f.halfWidth+.4]],a=v.selected.geometry.attributes.position;for(let j=0;j<a.count;j++){const t=j/(a.count-1)*4,edge=Math.min(3,Math.floor(t)),k=t-edge,p=corners[edge],q=corners[(edge+1)%4];a.setXYZ(j,p[0]+(q[0]-p[0])*k,.08,p[1]+(q[1]-p[1])*k);}a.needsUpdate=true;v.selected.geometry.computeBoundingSphere();}else v.selected.scale.setScalar(formationRadius(u)/2.2);
   const label=v.label,proj=this.project(v.x,v.z,3);label.hidden=!proj.visible;label.style.transform=`translate(${proj.x}px,${proj.y}px) translate(-50%,-100%)`;label.classList.toggle('condensed',!this.showNames&&this.view.distance>42);label.classList.toggle('hostile',u.team!==myTeam);label.classList.toggle('allied',owner!==null&&u.owner!==owner&&u.team===myTeam);label.classList.toggle('selected',selected.has(u.id));label.classList.toggle('routing',!!u.routed);text(label.querySelector('.regiment-name'),NATIONS[nationId(u.nation)].adjective+' '+CLASSES[u.kind].name+(u.shattered?' · SHATTERED':u.routed?' · ROUTING':u.wavering?' · WAVERING':'')+' · '+strength(u)+(isGun(u)?' guns':''));label.querySelector('.regiment-health i').style.width=`${u.hp/CLASSES[u.kind].hp*100}%`;label.querySelector('.regiment-morale i').style.width=`${u.morale/CLASSES[u.kind].morale*100}%`;label.style.opacity=selected.has(u.id)||this.view.distance<72?'1':'.6';
  }
  for(const impact of battle.effects??[])if(impact.type==='impact'&&!this.seenShots.has(impact.id)){this.seenShots.add(impact.id);this.impactSmoke(impact);}if(this.seenShots.size>1000)this.seenShots.clear();
  for(const e of this.effectsTracker.consume(battle))if(e.type==='explosion'){const v={x:e.x,z:e.y,angle:0};this.emitSmoke({id:e.id},v,{type:'cannon'},battle);}else if(e.type==='shot'||e.type==='cannon'){const u=battle.units.find(u=>u.id===e.source)??battle.units.reduce((best,u)=>!best||Math.hypot(u.x-e.x,u.y-e.y)<Math.hypot(best.x-e.x,best.y-e.y)?u:best,null),v=u&&this.units.get(u.id);if(v){this.emitSmoke(u,v,e,battle);}}

  for(const p of [...this.smoke]){if(!paused){p.age+=dt;p.sprite.position.y+=dt*.23;p.sprite.position.x+=dt*.65;p.sprite.position.z+=dt*p.drift;}p.sprite.scale.setScalar(.6+p.age*.8);p.sprite.material.opacity=Math.max(0,(1-p.age/p.life)*(p.flash?.45:.48));if(p.age>p.life){this.releaseParticle(p.sprite);this.smoke.splice(this.smoke.indexOf(p),1);}}
  this.volleyLight.intensity=(this.lightPower??0)*Math.max(0,1-(this.visualClock-(this.ignition??-1))/.105);
  this.powder.update(this.visualClock,this.renderer.domElement.height,this.settings.detail,battle.generation);this.drawProjectiles(battle,paused,dt);this.drawCorpses(battle);const commander=commandersOf(battle).find(c=>owner!==null?c.owner===owner:c.team===myTeam);if(commanderSelected&&commander)this.units.get(commander.id)?.selected&&(this.units.get(commander.id).selected.visible=true);
  const first=commanderSelected?commander:visibleUnits.find(u=>selected.has(u.id)&&u.hp>0);this.range.visible=!!first;if(first){const r=first.kind==='commander'?9:CLASSES[first.kind].range||4;this.placeRange(first.x,first.y,r,first);}
  this.abilityRing.visible=!!first&&!!ABILITIES[first.kind]?.range;if(this.abilityRing.visible)this.placeRange(first.x,first.y,ABILITIES[first.kind].range,first,this.abilityRing);const target=first&&visibleUnits.find(u=>u.id===(first.target??first.aimTarget));this.targetLine.visible=!!target&&target.hp>0;if(target){const a=this.targetLine.geometry.attributes.position;a.setXYZ(0,first.x,groundHeight(first.x,first.y)+.8,first.y);a.setXYZ(1,target.x,groundHeight(target.x,target.y)+.8,target.y);a.needsUpdate=true;this.targetLine.geometry.computeBoundingSphere();}this.shapeGuide.visible=!!shapeDrag;this.shapeSlots.visible=!!shapeDrag;this.shapeDirection.visible=!!shapeDrag;this.shapeCaption.hidden=!shapeDrag;if(shapeDrag){
   const selectedUnits=visibleUnits.filter(u=>selected.has(u.id)&&['infantry','cavalry'].includes(CLASSES[u.kind].category));const path=shapeDrag.free?[...shapeDrag.path,shapeDrag.end]:[shapeDrag.start,shapeDrag.end],a=this.shapeGuide.geometry.attributes.position;
   for(let i=0;i<32;i++){const t=i/31*(path.length-1),k=Math.min(path.length-2,Math.floor(t)),f=t-k,p={x:path[k].x+(path[k+1].x-path[k].x)*f,y:path[k].y+(path[k+1].y-path[k].y)*f};a.setXYZ(i,p.x,groundHeight(p.x,p.y)+.5,p.y);}a.needsUpdate=true;this.shapeGuide.geometry.setDrawRange(0,32);this.shapeGuide.geometry.computeBoundingSphere();
   if(selectedUnits.length){const input=shapeDrag.free?formationFromPath(path.slice(0,32),selectedUnits[0].kind):formationFromDrag(shapeDrag.start,shapeDrag.end,selectedUnits[0].kind),layouts=distributeFrontage(input,selectedUnits),points=this.shapeSlots.geometry.attributes.position;let count=0;for(const [j,u]of selectedUnits.entries()){const l=layouts[j],slots=formationLayout({...u,formation:l.shape,columns:l.columns,spacing:l.spacing,frontage:l.points});for(const slot of slots){if(count>=2048)break;const x=l.point.x+Math.cos(l.angle)*slot.x-Math.sin(l.angle)*slot.z,z=l.point.y+Math.sin(l.angle)*slot.x+Math.cos(l.angle)*slot.z;points.setXYZ(count++,x,groundHeight(x,z)+.35,z);}}const center=input.point,dx=Math.cos(input.angle),dz=Math.sin(input.angle),tip={x:center.x+dx*5,y:center.y+dz*5},arrow=[center,tip,tip,{x:tip.x-dx*1.6-dz,y:tip.y-dz*1.6+dx},tip,{x:tip.x-dx*1.6+dz,y:tip.y-dz*1.6-dx}],ap=this.shapeDirection.geometry.attributes.position;arrow.forEach((p,i)=>ap.setXYZ(i,p.x,groundHeight(p.x,p.y)+.6,p.y));ap.needsUpdate=true;this.shapeDirection.geometry.computeBoundingSphere();points.needsUpdate=true;this.shapeSlots.geometry.setDrawRange(0,count);const projected=this.project(shapeDrag.end.x,shapeDrag.end.y,2);this.shapeCaption.style.left=Math.max(20,Math.min(this.width-260,projected.x+15))+'px';this.shapeCaption.style.top=Math.max(100,Math.min(this.height-240,projected.y-45))+'px';text(this.shapeCaption,selectedUnits.length+' regiment'+(selectedUnits.length>1?'s':'')+' | '+Math.round(Math.hypot(shapeDrag.end.x-shapeDrag.start.x,shapeDrag.end.y-shapeDrag.start.y))+' wide | '+input.columns+' files x '+Math.ceil(strength(selectedUnits[0])/input.columns)+' ranks | facing arrow');}
  }

  this.targetMarker.visible=!!orderMode&&pointer&&pointer.x>=0&&pointer.x<=FIELD.width&&pointer.y>=0&&pointer.y<=FIELD.height;if(this.targetMarker.visible)this.targetMarker.position.set(pointer.x,groundHeight(pointer.x,pointer.y)+.09,pointer.y);
  if(drag?.pixels&&!this.isCameraGesture()){const a=drag.pixels.start,b=drag.pixels.end;Object.assign(this.selectionBox.style,{display:'block',left:Math.min(a.x,b.x)+'px',top:Math.min(a.y,b.y)+'px',width:Math.abs(a.x-b.x)+'px',height:Math.abs(a.y-b.y)+'px'});}else this.selectionBox.style.display='none';
  this.drawFog(battle,myTeam,spectator,now);this.drawZones(battle,myTeam,spectator);this.drawMinimap(battle,myTeam,owner);if(this.postFX&&(this.settings.aa||this.settings.post||this.settings.dof))this.postFX.render();else this.renderer.render(this.scene,this.camera);
 }
 drawProjectiles(battle,paused,dt){
  this.projectileLines??=[];const shots=(battle.projectiles??[]).flatMap(p=>{if(p.muskets)return [];const gun=['field','heavy','howitzer'].includes(p.kind),n=p.kind==='grenade'?3:gun?6:12,u=battle.units.find(u=>u.id===p.source),angle=Math.atan2(p.y2-p.y,p.x2-p.x);return Array.from({length:n},(_,i)=>{const positions=this.units.get(p.source)?.positions??[],local=gun?{x:0,z:(i-2.5)*2.3}:positions[Math.min(positions.length-1,Math.floor(i/Math.max(1,n-1)*Math.max(0,Math.min(u?.columns??60,positions.length)-1)))]??{x:0,z:(i-(n-1)/2)*1.1};const offset=local.z,a=u?.angle??angle;return {...p,x:p.x+Math.cos(a)*local.x-Math.sin(a)*local.z,y:p.y+Math.sin(a)*local.x+Math.cos(a)*local.z,x2:p.x2-Math.sin(angle)*offset*.18,y2:p.y2+Math.cos(angle)*offset*.18};});}).slice(0,320);
  while(this.projectileLines.length<shots.length){const g=new T.BufferGeometry().setFromPoints([new T.Vector3(),new T.Vector3()]);const line=new T.Line(g,new T.LineBasicMaterial({color:'#f4dca1',transparent:true,opacity:.85}));this.scene.add(line);this.projectileLines.push(line);}
  this.projectileLines.forEach((line,i)=>{const p=shots[i];line.visible=!!p;if(!p)return;const t=clamp(1-p.remaining/p.duration,0,1),cannon=['field','heavy','howitzer'].includes(p.kind),arc=p.kind==='grenade'?4:p.kind==='howitzer'?16:cannon?3:.3,a=line.geometry.attributes.position;for(let j=0;j<2;j++){const v=Math.max(0,t-(j?.035:0)),x=p.x+(p.x2-p.x)*v,z=p.y+(p.y2-p.y)*v,y=groundHeight(p.x,p.y)*(1-v)+groundHeight(p.x2,p.y2)*v+.65+4*arc*v*(1-v);a.setXYZ(j,x,y,z);}a.needsUpdate=true;line.geometry.computeBoundingSphere();});
 }
 animateRig(v,u,layout,count,time,paused){
  const state=animationState(u,time),mounted=CLASSES[u.kind].category==='cavalry',height=mounted?.65:0,t=this.visualClock,melee=state==='sabre'||state==='bayonet';v.rig.weapon.geometry=rigGeometry(mounted&&(state==='sabre'||!['carabiner','cuirassier'].includes(u.kind))?'sabre':'musket',v.team,u.nation,u.kind);
  for(let i=0;i<count;i++){const p=v.positions[i]??layout[i],wx=v.x+Math.cos(v.angle)*p.x-Math.sin(v.angle)*p.z,wz=v.z+Math.sin(v.angle)*p.x+Math.cos(v.angle)*p.z,ground=groundHeight(wx,wz)-v.root.position.y,phase=t*8+i*.41;const throwing=state==='throw',aim=['aim','fire','bayonet'].includes(state),reload=state==='reload',drill=(time-(u.lastShot??-99))/Math.max(1,CLASSES[u.kind].reload);
   for(const [side,mesh]of [[-1,v.rig.left],[1,v.rig.right]]){matrix.position.set(p.x+.015,ground+.51+height,p.z+side*.155);matrix.rotation.set(0,0,throwing?(side===1?-.7+(time-u.lastAbility)*3:.2):reload?(drill<.22?.8:drill<.45?.2:drill<.78?.1+Math.sin(t*3)*.16:1.2):melee?1.2+Math.sin(phase)*.75:aim?1.55:u.moving?Math.sin(phase)*.3:.12);matrix.scale.setScalar(1);matrix.updateMatrix();mesh.setMatrixAt(i,matrix.matrix);}
   matrix.position.set(p.x+(melee?Math.sin(phase)*.16:0)+.1,ground+height+(aim?.49:reload?.4:.52),p.z-.2);matrix.rotation.set(0,state==='sabre'?Math.sin(phase)*.9:aim?-(v.aimYaw??0):0,aim?0:reload?(drill<.22?.7:1.4):melee?.15:1.25);if(state==='fire')matrix.position.x-=.1;matrix.updateMatrix();v.rig.weapon.setMatrixAt(i,matrix.matrix);
  }for(const mesh of Object.values(v.rig))mesh.instanceMatrix.needsUpdate=true;
 }
 drawZones(battle,team,gm){this.zoneLines??=[];const zones=battle.deploymentZones??[];while(this.zoneLines.length<zones.length){const m=ring(1,'#b8caba');this.scene.add(m);this.zoneLines.push(m);}this.zoneLines.forEach((m,i)=>{const z=zones[i];m.visible=battle.phase==='deployment'&&!!z&&(gm||z.team===team);if(!z)return;const a=m.geometry.attributes.position,corners=[[z.x-z.width/2,z.y-z.height/2],[z.x+z.width/2,z.y-z.height/2],[z.x+z.width/2,z.y+z.height/2],[z.x-z.width/2,z.y+z.height/2]];for(let j=0;j<a.count;j++){const t=j/(a.count-1)*4,k=Math.min(3,Math.floor(t)),v=t-k,p=corners[k],q=corners[(k+1)%4],x=p[0]+(q[0]-p[0])*v,y=p[1]+(q[1]-p[1])*v;a.setXYZ(j,x,groundHeight(x,y)+.3,y);}a.needsUpdate=true;m.geometry.computeBoundingSphere();});}
 drawFog(battle,team,gm,now){if(!this.fogMesh){const canvas=document.createElement('canvas');canvas.width=canvas.height=512;this.fogCanvas=canvas;this.fogTexture=new T.CanvasTexture(canvas);const g=new T.PlaneGeometry(FIELD.width,FIELD.height,90,60);g.rotateX(-Math.PI/2);g.translate(FIELD.width/2,0,FIELD.height/2);const a=g.attributes.position;for(let i=0;i<a.count;i++)a.setY(i,groundHeight(a.getX(i),a.getZ(i))+.15);this.fogMesh=new T.Mesh(g,new T.MeshBasicMaterial({map:this.fogTexture,transparent:true,depthWrite:false,opacity:.85}));this.scene.add(this.fogMesh);}this.fogMesh.visible=!!battle.fogOfWar&&!gm;if(!this.fogMesh.visible||now<(this.nextFog??0))return;this.nextFog=now+250;const c=this.fogCanvas.getContext('2d');c.globalCompositeOperation='source-over';c.fillStyle='#101d22';c.fillRect(0,0,512,512);c.globalCompositeOperation='destination-out';for(const u of allUnits(battle).filter(u=>u.team===team&&u.hp>0&&!u.routed)){const x=u.x/FIELD.width*512,y=u.y/FIELD.height*512,r=Math.max(55,CLASSES[u.kind].range+15)/FIELD.width*512,g=c.createRadialGradient(x,y,r*.8,x,y,r);g.addColorStop(0,'rgba(0,0,0,1)');g.addColorStop(1,'rgba(0,0,0,0)');c.fillStyle=g;c.beginPath();c.ellipse(x,y,r,r*FIELD.width/FIELD.height,0,0,7);c.fill();}this.fogTexture.needsUpdate=true;}
 drawCorpses(battle){this.corpseCrowds??=new Map();const groups=new Map();for(const c of (battle.corpses??[]).slice(-(this.bodyLimit??500)).filter(()=>this.bodyLimit!==0)){if(Math.hypot(c.x-this.camera.position.x,c.y-this.camera.position.z)>this.settings.distance)continue;
   const bodyBounds=new T.Sphere(new T.Vector3(c.x,groundHeight(c.x,c.y)+.5,c.y),1.6);if(!this.frustum.intersectsSphere(bodyBounds))continue;
   const kind=c.role==='crew'?'crew':CLASSES[c.kind].category==='support'?'line':c.kind,lod=this.settings.detail===0?2:1,key=nationId(c.nation)+':'+kind+':'+lod;if(!groups.has(key))groups.set(key,{kind,nation:c.nation,lod,list:[]});groups.get(key).list.push(c);}for(const [key,v]of this.corpseCrowds)if(v.mesh)v.mesh.visible=groups.has(key);
  for(const [key,{kind,nation,lod,list}]of groups){let v=this.corpseCrowds.get(key);if(!v){v={loading:true};this.corpseCrowds.set(key,v);createCrowd(kind,nation,500,{lod}).then(c=>{if(this.disposed){c.dispose();return;}Object.assign(v,c,{loading:false});v.birthData=new Float32Array(500*4);v.birthTexture=new T.DataTexture(v.birthData,500,1,T.RGBAFormat,T.FloatType);v.birthTexture.minFilter=v.birthTexture.magFilter=T.NearestFilter;v.uniforms.birthTimes.value=v.birthTexture;v.uniforms.useBirth.value=1;this.scene.add(v.mesh);}).catch(e=>{v.error=e.message;});}if(v.loading||!v.mesh)continue;v.mesh.visible=true;v.mesh.count=list.length;const signature=list.map(c=>c.born+':'+c.x+':'+c.y).join();if(v.signature!==signature){v.signature=signature;list.forEach((c,i)=>{matrix.position.set(c.x,groundHeight(c.x,c.y)+.025,c.y);matrix.rotation.set(0,c.angle,0);matrix.scale.setScalar(1);matrix.updateMatrix();v.mesh.setMatrixAt(i,matrix.matrix);v.birthData[i*4]=c.born;});v.mesh.instanceMatrix.needsUpdate=true;v.birthTexture.needsUpdate=true;}v.update({id:0,hp:0,deathTime:0},battle.time,this.visualClock,{fps:this.settings.animation,previewClip:'death',previewTime:1.4});v.uniforms.deathClock.value=battle.time;}
 }

 drawMinimap(battle,team,owner){
  const c=this.minimap.getContext('2d'),w=this.minimap.width,h=this.minimap.height,point=(x,y)=>[x/FIELD.width*w,y/FIELD.height*h];c.fillStyle='#364332';c.fillRect(0,0,w,h);
  for(const f of TERRAINS){c.fillStyle=f.type==='forest'?'#182f22':f.type==='mud'?'#716347':'#7d8259';c.beginPath();c.ellipse(f.x/FIELD.width*w,f.y/FIELD.height*h,f.rx/FIELD.width*w,f.ry/FIELD.height*h,0,0,7);c.fill();}
  if(mapFeatures(battle.mapId).river){c.strokeStyle='#6b9ca6';c.lineWidth=4;c.beginPath();for(let z=0;z<=FIELD.height;z+=4){const [x,y]=point(riverX(z),z);if(z===0)c.moveTo(x,y);else c.lineTo(x,y);}c.stroke();}c.strokeStyle='#a49776';c.lineWidth=1;c.beginPath();for(let x=0;x<=FIELD.width;x+=5){const [px,py]=point(x,FIELD.height/2+5*Math.sin(x*.035));if(x===0)c.moveTo(px,py);else c.lineTo(px,py);}c.stroke();c.fillStyle='#c5af88';for(const b of buildingsFor(battle.mapId)){const [x,y]=point(b.x,b.y);c.fillRect(x-1.7,y-1.7,3.4,3.4);}
  for(const u of allUnits(battle))if(u.hp>0&&!u.escaped){const [x,y]=point(u.x,u.y);c.fillStyle=u.routed?'#8b8d7e':u.team!==team?'#e58a77':owner!==null&&u.owner!==owner?'#adca7c':'#88d0ed';if(u.kind==='commander'){c.beginPath();c.arc(x,y,3,0,7);c.fill();}else{c.save();c.translate(x,y);c.rotate(u.angle);c.fillRect(-1,-3,2,6);c.restore();}}
  c.save();c.beginPath();c.rect(0,0,w,h);c.clip();c.beginPath();for(const [i,[x,y]]of [[-1,1],[1,1],[1,-1],[-1,-1]].entries()){this.ray.setFromCamera(new T.Vector2(x,y),this.camera);const hit=this.ray.ray.intersectPlane(this.plane,new T.Vector3());if(hit){const [px,py]=point(hit.x,hit.z);if(i===0)c.moveTo(px,py);else c.lineTo(px,py);}}c.closePath();c.strokeStyle='#f0dca0';c.lineWidth=1.5;c.fillStyle='rgba(245,219,139,.09)';c.fill();c.stroke();c.restore();c.fillStyle='#eee1ad';c.font='bold 10px sans-serif';c.fillText('N ↑',6,12);
 }
 impactSmoke(e){for(let i=0;i<4;i++){if(this.smoke.length>=this.settings.particles)break;const sprite=this.takeParticle('#96876c');sprite.position.set(e.x2+(i-1.5)*.25,groundHeight(e.x2,e.y2)+.2,e.y2);sprite.scale.setScalar(.7);this.scene.add(sprite);this.smoke.push({sprite,age:0,life:3,drift:.1});}}
 placeRange(x,z,r,u,line=this.range){const a=line.geometry.attributes.position;line.position.set(x,0,z);line.scale.set(1,1,1);for(let i=0;i<a.count;i++){const arc=fireArc(u),t=i/(a.count-1);let angle,dist;if(arc>6){angle=t*Math.PI*2;dist=r;}else if(t<.08){angle=u.angle-arc/2;dist=r*t/.08;}else if(t>.92){angle=u.angle+arc/2;dist=r*(1-t)/.08;}else{angle=u.angle-arc/2+arc*(t-.08)/.84;dist=r;}const dx=Math.cos(angle)*dist,dz=Math.sin(angle)*dist;a.setXYZ(i,dx,groundHeight(x+dx,z+dz)+.2,dz);}a.needsUpdate=true;line.geometry.computeBoundingSphere();}
 dispose(){this.disposed=true;this.events.abort();for(const v of this.units.values())v.label.remove();for(const v of this.corpseCrowds?.values()??[])v.birthTexture?.dispose();disposeGraph(this.scene);this.units.clear();for(const s of this.particlePool??[])s.material.dispose();this.smokeTexture.dispose();this.postFX?.dispose();this.renderer.dispose();this.overlay.replaceChildren();}
 diagnostics(){return {...modelDiagnostics(),skinnedRegiments:[...this.units.values()].filter(v=>v.crowd).length,culledRegiments:this.frameMetrics.culled,graphics:{...this.settings},adaptiveScale:this.adaptiveScale??1,pooledParticles:this.particlePool?.length??0,activeParticles:this.smoke.length,powderShots:this.powder.total,modelError:this.crowdError??null,geometries:this.renderer.info.memory.geometries,textures:this.renderer.info.memory.textures,renderer:'WebGL 3D',contextLost:this.renderer.getContext().isContextLost(),renderedFrames:this.renderedFrames??0,fps:this.frameMetrics.fps,frameMs:this.frameMetrics.frameMs,regiments:this.units.size,troops:[...this.units.values()].reduce((n,v)=>n+(v.root.visible?v.model.count:0),0),drawCalls:this.renderer.info.render.calls,triangles:this.renderer.info.render.triangles,zoom:this.view.distance};}
}
function supportPosition(u,local,i){return isGun(u)?{x:0,z:(i-2.5)*2.3}:['ammo','medical'].includes(u.kind)?{x:0,z:0}:local;}
function isGun(u){return ['field','heavy','howitzer'].includes(u.kind);}
