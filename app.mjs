import {graphicsUI} from './graphics-ui.mjs';
import {validDeployment,formationExtents,deploymentRect} from './deployment.mjs';
import {NATIONS,nationId} from './nations.mjs';
import {CLASSES,TYPES,PRESETS,DEFAULT_ARMY,composition,TERRAINS,terrainAt,FIELD,insideField,deploymentBounds,MAPS,mapDefinition,strength,portraitPath} from './data.mjs';
import {createBattle,stepBattle,issue,ability,active,isGun,isWagon,distance,clamp,log,reinforce,allUnits,commandersOf} from './engine.mjs';
import {Multiplayer} from './multiplayer.mjs';
import {Battlefield3D} from './battlefield.mjs';
import {UnitPanel,refreshUnitCard} from './hud.mjs';
import {stableHTML,text} from './presentation.mjs';
import {BattleAudio} from './audio.mjs';
import {formationFromDrag,formationFromPath,minimapPoint,distributeFrontage} from './tactics.mjs';
const $=id=>document.getElementById(id),canvas=$('map');
const nationOptions=Object.entries(NATIONS).map(([id,n])=>`<option value="${id}">${n.name}</option>`).join('');for(const id of ['nationSelect','enemyNation','chooseNation','gmNation'])$(id).innerHTML=nationOptions;$('nationSelect').value='france';$('enemyNation').value='britain';$('gmNation').value='france';
let field;try{field=new Battlefield3D(canvas,$('fieldOverlay'),$('tacticalMap'));}catch(error){$('fieldOverlay').innerHTML='<div class=render-error><strong>3D rendering could not start.</strong><p>Enable hardware acceleration in your browser and reload. This battlefield needs WebGL 2.</p></div>';throw error;}
let battle=createBattle(),selected=new Set(),commanderSelected=false,orderMode=null,blocks=[...PRESETS.mixed.blocks],army=[...DEFAULT_ARMY],enemyKey='mixed',camera={x:0,y:0,s:1,w:0,h:0},drag=null,pointer={x:0,y:0},lastFrame=0,lastUI=0,musterOpen=false;
const unitPanel=new UnitPanel($('selectionPanel'));
const sound=new BattleAudio();
const net=new Multiplayer(handleNetwork,message=>{$('onlineError').textContent=message;$('mapHint').textContent=message;});
const myTeam=()=>net.inMatch?(net.player?.team??0):0;
let selectedCommanderId=null;let soloGM=false;const isGM=()=>net.inMatch?net.room.gmEnabled&&net.room.gmId===net.id:soloGM;const mine=u=>isGM()|| (net.inMatch?u.owner===net.id:u.team===0);
const myCommander=()=>commandersOf(battle).find(c=>c.id===selectedCommanderId)??(net.inMatch?battle.playerCommanders?.find(c=>c.owner===net.id):battle.commanders?.[0]);
const onlineOrder=(action,extra={})=>net.command(action,[...selected],extra);
const useAbility=u=>{if(net.inMatch){net.command('ability',[u.id]);return true;}return ability(battle,u);};
function combatSelection(){return commanderSelected?[myCommander()].filter(Boolean):battle.units.filter(u=>selected.has(u.id));}
function setCombatMode(mode){const units=combatSelection();if(net.inMatch)net.command('mode',units.map(u=>u.id),{mode});else units.forEach(u=>{u.combatMode=!CLASSES[u.kind].ranged?'melee':!CLASSES[u.kind].melee?'ranged':mode;if(u.combatMode==='melee')u.skirmish=false;});updateUI();}
function toggleRun(){const units=combatSelection(),enabled=!units.every(u=>u.running);if(net.inMatch)net.command('run',units.map(u=>u.id),{enabled});else units.forEach(u=>u.running=enabled);updateUI();}
function cinematic(){document.body.classList.toggle('cinematic');resize();}
function setFormation(u,value){if(net.inMatch)net.command('formation',[u.id],{formation:value});else{const next={...u,formation:value,frontage:null};if(battle.phase==='deployment'&&!validDeployment(next,next,next.team,battle,{gm:isGM()})){text($('mapHint'),'Keep the entire formation inside its deployment zone.');return;}u.formation=value;u.frontage=null;} }
const fmt=t=>`${Math.floor(t/60).toString().padStart(2,'0')}:${Math.floor(t%60).toString().padStart(2,'0')}`;
const ally='#91c8da',enemy='#e39480',gold='#e1bf75';
function screen(x,y){return field.project(x,y);}
function world(e){return field.world(e);}
function resize(){field.resize();}
new ResizeObserver(resize).observe(canvas);
function pixels(e){const r=canvas.getBoundingClientRect();return {x:e.clientX-r.left,y:e.clientY-r.top};}
function clearOrder(){orderMode=null;document.querySelectorAll('[data-order]').forEach(b=>b.classList.remove('active'));$('orderStatus').textContent='';}
function select(ids,add=false){if(!add)selected.clear();ids.forEach(id=>selected.add(id));commanderSelected=false;updateUI();}
function setOrder(mode){
 if(commanderSelected){orderMode=mode;$('orderStatus').textContent='Click ground or an enemy for the escort.';return;}
 if(!selected.size){$('orderStatus').textContent='Select a regiment first.';return;}
 if(mode==='hold'||mode==='retreat'){
  if(battle.phase==='deployment'){if(mode==='retreat')return;}
  if(net.inMatch)onlineOrder(mode);else issue(battle,[...selected],mode);clearOrder();updateUI();return;
 }
 orderMode=mode;document.querySelectorAll('[data-order]').forEach(b=>b.classList.toggle('active',b.dataset.order===mode));$('orderStatus').textContent=mode==='move'?'Click a destination.':'Click an enemy or ground.';
}
document.querySelectorAll('[data-order]').forEach(b=>b.onclick=()=>setOrder(b.dataset.order));
function command(p,clicked){
 if(orderMode==='deploymentZone'){net.send({type:'gm',action:'zone',team:Number($('gmSide').value),point:p,width:Number($('zoneWidth').value),height:Number($('zoneHeight').value)});clearOrder();return;}
 if(orderMode==='reinforcement'){const payload={kind:$('gmKind').value,team:Number($('gmSide').value),point:p,owner:$('gmOwner').value||null,ai:$('gmAI').checked,nation:$('gmNation').value};try{if(net.inMatch)net.send({type:'gm',action:'spawn',...payload});else reinforce(battle,payload);buildTray();$('mapHint').textContent='Reinforcements placed.';}catch(e){$('mapHint').textContent=e.message;}clearOrder();return;}
 sound.acknowledge?.(orderMode??'move');
 if(battle.phase==='result'||!insideField(p))return;
 if(net.inMatch){
  if(!net.connected){$('mapHint').textContent='Reconnecting. Orders are disabled until connected.';return;}
  if(commanderSelected&&myCommander())net.command('commander',[myCommander().id],{point:p,order:orderMode??(clicked&&clicked.team!==myTeam()?'attack':'move'),target:clicked&&clicked.team!==myTeam()?clicked.id:null});
  else if(selected.size){const action=battle.phase==='deployment'?'move':orderMode??(clicked&&clicked.team!==(battle.units.find(u=>selected.has(u.id))?.team??myTeam())?'attack':'move');onlineOrder(action,{point:p,target:clicked&&clicked.team!==(battle.units.find(u=>selected.has(u.id))?.team??myTeam())?clicked.id:null});}
  clearOrder();return;
 }
 if(commanderSelected){const c=myCommander();if(!c)return;if(battle.phase==='deployment'){if(!validDeployment(c,p,c.team,battle,{gm:isGM()})){text($('mapHint'),'Keep the entire escort inside its deployment zone.');return;}Object.assign(c,p);}else issue(battle,[c.id],orderMode??(clicked&&clicked.team!==c.team?'attack':'move'),p,clicked&&clicked.team!==c.team?clicked.id:null,c.team);clearOrder();return;}
 if(!selected.size)return;
 if(battle.phase==='deployment'){
  if(!isGM()&&(p.x>FIELD.deployment||!insideField(p))){$('mapHint').textContent='Deploy within the blue western zone.';return;}
  const list=battle.units.filter(u=>selected.has(u.id)),gap=Math.min(24,(FIELD.height-6)/Math.max(1,list.length-1)),center=clamp(p.y,3+(list.length-1)*gap/2,FIELD.height-3-(list.length-1)*gap/2);const points=list.map((u,i)=>({x:p.x,y:center+(i-(list.length-1)/2)*gap}));if(points.some((point,i)=>!validDeployment(list[i],point,list[i].team,battle,{gm:isGM()}))){text($('mapHint'),'Keep the entire formation inside its deployment zone.');return;}list.forEach((u,i)=>{Object.assign(u,points[i]);u.deploy=0;});return;
 }
 const side=battle.units.find(u=>selected.has(u.id))?.team??0;const enemy=clicked&&clicked.team!==side;const mode=orderMode??(enemy?'attack':'move');
 for(const team of [0,1]){const ids=battle.units.filter(u=>selected.has(u.id)&&u.team===team).map(u=>u.id);ids.forEach(id=>{if(isGM())battle.units.find(u=>u.id===id).ai=false;});issue(battle,ids,mode,p,enemy?clicked.id:null,team);} clearOrder();updateUI();
}
let groupDrag=null;let shapeDrag=null;function applyLayout(input){const chosen=battle.units.filter(u=>selected.has(u.id)&&CLASSES[u.kind].category!=='support');if(!chosen.length)return;if(net.inMatch){net.command('shape',chosen.map(u=>u.id),{layout:input,point:input.point});clearOrder();return;}const layouts=distributeFrontage(input,chosen),plans=chosen.map((u,i)=>({u,l:layouts[i],next:{...u,columns:layouts[i].columns,formation:layouts[i].shape,spacing:layouts[i].spacing,angle:layouts[i].angle,frontage:layouts[i].points??null}}));if(battle.phase==='deployment'&&plans.some(({next,l})=>!validDeployment(next,l.point,next.team,battle,{gm:isGM()}))){text($('mapHint'),'Keep the entire formation inside its deployment zone.');return;}for(const {u,l,next}of plans){Object.assign(u,{columns:next.columns,formation:next.formation,spacing:next.spacing,facing:next.angle,frontage:next.frontage});if(battle.phase==='deployment')Object.assign(u,l.point,{angle:l.angle});else issue(battle,[u.id],'move',l.point,null,u.team);}clearOrder();updateUI();}

 function hit(p){return field.pick(p,battle);}
canvas.addEventListener('contextmenu',e=>e.preventDefault());
canvas.addEventListener('pointerdown',e=>{
 if(field.isCameraGesture()||e.button===1||(e.button!==0&&e.button!==2))return;canvas.focus();const p=world(e),u=hit(p);pointer=p;
 if(e.altKey&&e.button===0&&selected.size){groupDrag={start:p,origins:battle.units.filter(u=>selected.has(u.id)).map(u=>({id:u.id,x:u.x,y:u.y}))};canvas.setPointerCapture(e.pointerId);return;}
 if((e.button===2&&selected.size)||orderMode==='drawFormation'){e.preventDefault();shapeDrag={start:p,end:p,path:[p],free:orderMode==='drawFormation'};canvas.setPointerCapture(e.pointerId);return;}
 if(e.button===2){e.preventDefault();command(p,u);return;}
 if(orderMode){command(p,u);return;}
 if(u?.kind==='commander'&&mine(u)){selectedCommanderId=u.id;selected.clear();commanderSelected=true;updateUI();return;}
 if(u&&mine(u)){select([u.id],e.shiftKey);return;}
 if(myCommander()&&distance(p,myCommander())<1.3){selected.clear();commanderSelected=true;updateUI();return;}
 if(u&&!mine(u)&&u.team!==myTeam()&&selected.size){command(p,u);return;}
 if(battle.phase==='deployment'&&(selected.size||commanderSelected)){command(p,u);return;}
 drag={start:p,end:p,shift:e.shiftKey,pixels:{start:pixels(e),end:pixels(e)}};canvas.setPointerCapture(e.pointerId);
});
canvas.addEventListener('pointermove',e=>{pointer=world(e);if(shapeDrag){shapeDrag.end=pointer;if(shapeDrag.free&&shapeDrag.path.length<32&&distance(pointer,shapeDrag.path.at(-1))>.8)shapeDrag.path.push(pointer);}
 if(drag){drag.end=pointer;drag.pixels.end=pixels(e);}});
canvas.addEventListener('pointerup',()=>{
 if(groupDrag){const g=groupDrag;groupDrag=null;const units=g.origins.map(o=>battle.units.find(u=>u.id===o.id));let dx=pointer.x-g.start.x,dy=pointer.y-g.start.y;const bounds=battle.phase==='deployment'&&!isGM()?deploymentRect(myTeam(),battle):{minX:0,maxX:FIELD.width,minY:0,maxY:FIELD.height};const f=units.map(formationExtents);dx=clamp(dx,Math.max(...g.origins.map((o,i)=>bounds.minX-o.x-f[i].minX)),Math.min(...g.origins.map((o,i)=>bounds.maxX-o.x-f[i].maxX)));dy=clamp(dy,Math.max(...g.origins.map((o,i)=>bounds.minY-o.y-f[i].minY)),Math.min(...g.origins.map((o,i)=>bounds.maxY-o.y-f[i].maxY)));const commands=g.origins.map(o=>({action:'move',ids:[o.id],point:{x:o.x+dx,y:o.y+dy},keepFacing:true}));if(net.inMatch)net.command('batch',[],{commands});else for(const [i,c]of commands.entries()){const u=units[i];if(battle.phase==='deployment')Object.assign(u,c.point);else{u.keepFacing=true;issue(battle,[u.id],'move',c.point,null,u.team);}}return;}

 if(shapeDrag){const u=battle.units.find(u=>selected.has(u.id)),d=shapeDrag;shapeDrag=null;if(distance(d.start,d.end)<=.5){command(d.end,hit(d.end));return;}if(u)applyLayout(d.free?formationFromPath([...d.path,d.end].slice(0,32),u.kind):formationFromDrag(d.start,d.end,u.kind));return;}
 if(field.isCameraGesture()){drag=null;return;}if(!drag)return;const {start,end}=drag.pixels,{shift}=drag;
 const x=Math.min(start.x,end.x),y=Math.min(start.y,end.y),r=Math.max(start.x,end.x),b=Math.max(start.y,end.y);
 if(Math.hypot(start.x-end.x,start.y-end.y)>5)select(battle.units.filter(u=>{const p=screen(u.x,u.y);return mine(u)&&active(u)&&p.visible&&p.x>=x&&p.x<=r&&p.y>=y&&p.y<=b;}).map(u=>u.id),shift);
 else if(!shift){selected.clear();commanderSelected=false;updateUI();}drag=null;
});
const cancelGestures=()=>{drag=null;shapeDrag=null;groupDrag=null;clearOrder();};canvas.addEventListener('pointercancel',cancelGestures);canvas.addEventListener('lostpointercapture',()=>{drag=null;shapeDrag=null;groupDrag=null;});window.addEventListener('blur',cancelGestures);
canvas.addEventListener('dblclick',e=>{const u=hit(world(e));if(u)field.focus(u);});
$('fieldOverlay').addEventListener('click',e=>{const label=e.target.closest('[data-unit]');if(!label)return;const u=allUnits(battle).find(u=>u.id===Number(label.dataset.unit));if(!u)return;if(orderMode&&commanderSelected)command({x:u.x,y:u.y},u);else if(u.kind==='commander'&&mine(u)){selectedCommanderId=u.id;selected.clear();commanderSelected=true;updateUI();}else if(!mine(u)&&u.team!==myTeam()&&selected.size)command({x:u.x,y:u.y},u);else if(mine(u))select([u.id],e.shiftKey);});
$('fieldOverlay').addEventListener('dblclick',e=>{const label=e.target.closest('[data-unit]'),u=label&&allUnits(battle).find(u=>u.id===Number(label.dataset.unit));if(u)field.focus(u);});
$('selectAll').onclick=()=>select(battle.units.filter(u=>mine(u)&&active(u)).map(u=>u.id));
$('beginButton').onclick=()=>{if(net.inMatch){net.send({type:'deployed',ready:!net.player?.deployed});return;}if(!isGM()&&allUnits(battle).some(u=>u.team===0&&!validDeployment(u,u,u.team,battle))){text($('mapHint'),'Place every regiment and escort fully inside your deployment zone.');return;}battle.phase='battle';battle.paused=false;log(battle,'The battle begins. Enemy forces are advancing.');updateUI();};
function pause(){if(net.inMatch)return;if(battle.phase==='battle'){battle.paused=!battle.paused;updateUI();}}
$('pauseButton').onclick=pause;$('speedButton').onclick=()=>{if(net.inMatch)return;battle.speed=battle.speed===1?2:battle.speed===2?3:1;updateUI();};
$('helpButton').onclick=()=>{if(!net.inMatch)battle.paused=true;$('manual').showModal();};$('closeManual').onclick=()=>{$('manual').close();updateUI();};
function openMuster(){if(net.inMatch){$('online').showModal();renderOnline();return;}if(!net.room)battle.paused=true;renderMuster();$('muster').showModal();musterOpen=true;}
$('musterButton').onclick=openMuster;$('brand').onclick=e=>{e.preventDefault();openMuster();};
$('closeMuster').onclick=()=>{$('muster').close();musterOpen=false;updateUI();};
$('deployButton').onclick=()=>{if(!army.some(k=>!isWagon({kind:k})))return;if(net.room){net.send({type:'configure',team:net.player.team,nation:$('nationSelect').value,blocks,army});$('muster').close();musterOpen=false;$('online').showModal();return;}enemyKey=$('enemyPreset').value;battle=createBattle(army,PRESETS[enemyKey].army,Date.now()>>>0,$('scenarioSelect').value,[$('nationSelect').value,$('enemyNation').value]);Object.assign(battle,paceOptions('solo'));soloGM=$('sandboxGM').checked;selected.clear();commanderSelected=false;clearOrder();$('muster').close();musterOpen=false;field.reset(0);buildTray();updateUI();};
document.addEventListener('keydown',e=>{
 if(e.repeat||['SELECT','INPUT','TEXTAREA'].includes(document.activeElement.tagName))return;
 if(document.querySelector('dialog[open]'))return;
 const k=e.key.toLowerCase();if(e.shiftKey&&k==='f'){e.preventDefault();cinematic();return;}if(k==='r'){e.preventDefault();toggleRun();return;}if(k==='b'){e.preventDefault();setCombatMode(combatSelection().every(u=>u.combatMode==='melee')?'ranged':'melee');return;}if(['NumpadAdd','NumpadSubtract'].includes(e.code)){e.preventDefault();if(!net.inMatch){battle.speed=clamp(battle.speed+(e.code==='NumpadAdd'?1:-1),1,3);updateUI();}return;}if(k===' '){e.preventDefault();pause();}else if(k==='escape'){clearOrder();selected.clear();commanderSelected=false;updateUI();}else if(['1','2','3'].includes(k)&&!net.inMatch){battle.speed=Number(k);updateUI();}else if(k==='?'){$('helpButton').click();}else if(k==='v'){selected.forEach(id=>{const u=battle.units.find(v=>v.id===id);if(u)useAbility(u);});updateUI();}else if(k==='f'){const forms=['line','column','open','square'];selected.forEach(id=>{const u=battle.units.find(v=>v.id===id);if(u&&CLASSES[u.kind].category==='infantry')setFormation(u,forms[(forms.indexOf(u.formation)+1)%4]);});updateUI();}else if({m:'move',t:'attack',c:'charge',h:'hold',x:'retreat'}[k]){e.preventDefault();setOrder({m:'move',t:'attack',c:'charge',h:'hold',x:'retreat'}[k]);}
});
function renderMuster(){
 $('deployButton').textContent=net.room?'Save corps to lobby':'Deploy corps';
 $('musterOnline').classList.toggle('hidden',!!net.room);
 $('nationSelect').disabled=!!net.player?.ready;$('enemyNation').closest('label').classList.toggle('hidden',!!net.room);$('enemyPreset').closest('label').classList.toggle('hidden',!!net.room);
 $('presets').innerHTML=Object.entries(PRESETS).map(([k,p])=>`<button data-preset="${k}" class="${JSON.stringify(blocks)===JSON.stringify(p.blocks)?'active':''}">${p.name}</button>`).join('');
 $('presets').querySelectorAll('button').forEach(b=>b.onclick=()=>{const p=PRESETS[b.dataset.preset];blocks=[...p.blocks];army=[...p.army];renderMuster();});
 $('blocks').innerHTML=blocks.map((dest,i)=>`<div class="allocation-block"><label for="block-${i}">${[5,3,2][i]} ${['Infantry','Cavalry','Artillery'][i]} origin slots</label><select id="block-${i}" data-block="${i}">${Object.entries(TYPES).map(([k,t])=>`<option value="${k}" ${k===dest?'selected':''}>${t.label}</option>`).join('')}</select><small>${Math.min([5,3,2][i],TYPES[dest].capacity)} retained military slots</small></div>`).join('');
 $('blocks').querySelectorAll('select').forEach(el=>el.onchange=()=>{const old=composition(blocks),previous=[...army];blocks[Number(el.dataset.block)]=el.value;const slots=composition(blocks);army=slots.map(slot=>{const i=old.findIndex(o=>o.origin===slot.origin&&o.slot===slot.slot&&o.destination===slot.destination);return i>=0?previous[i]:Object.keys(CLASSES).find(k=>CLASSES[k].category===slot.destination);});renderMuster();});
 const slots=composition(blocks);$('slotCount').textContent=`${slots.length} / 10 military units + commander`;
 $('rosterBuilder').innerHTML=slots.map((slot,i)=>{const s=CLASSES[army[i]];return `<div class="builder-slot"><img src="${portraitPath(army[i],$('nationSelect').value)}" alt="${s.name}"><div class="slot-info"><div class="slot-category">${String(i+1).padStart(2,'0')} / ${TYPES[slot.destination].label}</div><select data-slot="${i}" aria-label="Unit ${i+1} class">${Object.entries(CLASSES).filter(([k,s])=>k!=='commander'&&s.category===slot.destination).map(([k,s])=>`<option value="${k}" ${army[i]===k?'selected':''}>${s.name}</option>`).join('')}</select><small>${s.hp} HP · ${s.morale} morale · ${s.speed} speed</small></div></div>`;}).join('');
 $('rosterBuilder').querySelectorAll('select').forEach(el=>el.onchange=()=>{army[Number(el.dataset.slot)]=el.value;renderMuster();});
 const noCombat=!army.some(k=>!isWagon({kind:k}));$('deployButton').disabled=noCombat;$('musterNote').textContent=noCombat?'Add at least one fighting unit to deploy.':'Composition is locked in battle. New deployment resets the battle.';
}
let lastTray='';function buildTray(){
 $('unitTray').innerHTML=`<button class="unit-card commander" data-commander="true" title="Commander: move the command aura"><img src="${portraitPath('commander',myCommander()?.nation)}" alt="Commander escort"><span class="card-name">Commander</span><span class="card-number">HQ</span></button>`+battle.units.filter(mine).map((u,i)=>`<button class="unit-card" data-unit="${u.id}" title="${CLASSES[u.kind].name}"><img src="${portraitPath(u.kind,u.nation)}" alt=""><span class="card-number">${String(i+1).padStart(2,'0')}</span><span class="card-name">${CLASSES[u.kind].name}</span><span class="card-count"></span><span class="card-warning"></span><span class="card-hp"><i></i></span><span class="card-morale"><i></i></span><span class="card-ammo"><i></i></span></button>`).join('');
 $('unitTray').querySelector('[data-commander]').onclick=()=>{if(net.inMatch&&net.player.team===null){$('gmButton').click();return;}selectedCommanderId=null;selected.clear();commanderSelected=true;clearOrder();updateUI();};
 $('unitTray').querySelectorAll('[data-unit]').forEach(el=>el.onclick=e=>select([Number(el.dataset.unit)],e.shiftKey));
}
function bar(name,value,max,kind=''){return `<div><div class="stat-row"><span>${name}</span><span>${Math.ceil(value)} / ${max}</span></div><div class="bar ${kind}"><i style="width:${clamp(value/max*100,0,100)}%"></i></div></div>`;}
function updateUI(){
 text(document.querySelector('.operation strong'),mapDefinition(battle.mapId).name);$('gmButton').hidden=!isGM();text(document.querySelector('.minimap-panel span'),mapDefinition(battle.mapId).name+' · N');const signature=battle.units.filter(mine).map(u=>u.id+':'+u.owner).join(',');if(lastTray!==signature){lastTray=signature;buildTray();}
 const inspect=String(selected.size>0||commanderSelected);if($('game').dataset.inspect!==inspect)$('game').dataset.inspect=inspect;
 $('clock').textContent=fmt(battle.time);$('pauseButton').textContent=battle.paused?'▶':'Ⅱ';$('pauseButton').disabled=net.inMatch||battle.phase!=='battle';$('speedButton').disabled=net.inMatch;$('speedButton').textContent=battle.speed+'×';
 $('beginButton').hidden=net.inMatch&&net.player?.team===null;$('phaseLabel').textContent=battle.phase==='deployment'?'DEPLOYMENT':battle.phase==='result'?'BATTLE CONCLUDED':battle.paused?'BATTLE PAUSED':'BATTLE IN PROGRESS';
 $('deployBanner').classList.toggle('hidden',battle.phase!=='deployment');
 if(net.inMatch){
  $('beginButton').textContent=net.player?.deployed?'Unready deployment':'Deployment ready';
  $('beginButton').disabled=!net.connected;
  stableHTML($('deployBanner').querySelector('span'),'online:'+myTeam()+':'+net.room.players.filter(p=>p.deployed).length,`<strong>Deploy your corps on the ${myTeam()?'eastern':'western'} field.</strong>${net.room.players.filter(p=>p.deployed).length} / ${net.room.players.length} commanders ready. The battle starts when everyone is ready.`);
  $('beginButton').hidden=net.inMatch&&net.player?.team===null;$('phaseLabel').textContent=!net.connected?'RECONNECTING':battle.phase==='deployment'?'ONLINE DEPLOYMENT':battle.phase==='result'?'BATTLE CONCLUDED':'ONLINE - '+net.room.players.filter(p=>p.team===0).length+'V'+net.room.players.filter(p=>p.team===1).length;
 }else{
  $('beginButton').textContent='Begin battle';$('beginButton').disabled=false;
  stableHTML($('deployBanner').querySelector('span'),'solo','<strong>Take your positions.</strong> Select a regiment and click within the blue deployment area.');
 }
 const living=allUnits(battle).filter(u=>u.hp>0&&!u.escaped),totals=[0,1].map(t=>living.filter(u=>u.team===t&&!isWagon(u)).reduce((n,u)=>n+strength(u),0)),sum=Math.max(1,totals[0]+totals[1]);text($('blueStrength'),totals[myTeam()].toLocaleString());text($('redStrength'),totals[1-myTeam()].toLocaleString());$('balanceFill').style.width=totals[myTeam()]/sum*100+'%';
 const inspected=combatSelection()[0];text($('battleAlert'),inspected?.shattered?'SHATTERED':inspected?.routed?'RETREAT!':inspected?.wavering?'MORALE WAVERING':'');
 const friend=battle.units.filter(u=>u.team===myTeam()&&active(u)).length,enemies=battle.units.filter(u=>u.team!==myTeam()&&active(u)).length;
 $('friendlyCount').textContent=friend+' regiments';$('enemyCount').textContent=enemies;$('armyStrength').textContent=battle.units.filter(u=>mine(u)&&active(u)).length+' / '+battle.units.filter(mine).length;
 $('unitTray').querySelectorAll('[data-unit]').forEach(el=>{const u=battle.units.find(v=>v.id===Number(el.dataset.unit));if(u)refreshUnitCard(el,u,selected.has(u.id));});
 $('unitTray').querySelector('[data-commander]')?.classList.toggle('selected',commanderSelected);
 const chosen=battle.units.filter(u=>selected.has(u.id));for(const [id,yes]of [['meleeMode',chosen.length&&chosen.every(u=>u.combatMode==='melee')],['rangedMode',chosen.length&&chosen.every(u=>u.combatMode!=='melee')],['runOrder',chosen.length&&chosen.every(u=>u.running)]]){$(id).classList.toggle('active',!!yes);$(id).setAttribute('aria-pressed',String(!!yes));} $('useAbilityOrder').disabled=!chosen.length||battle.phase!=='battle';
 unitPanel.update(chosen,{commander:commanderSelected,commanderUnit:myCommander(),phase:battle.phase,battle,onMode:(u,mode)=>{if(net.inMatch)net.command('mode',[u.id],{mode});else{u.combatMode=mode;if(mode==='melee')u.skirmish=false;}updateUI();},onRun:u=>{if(net.inMatch)net.command('run',[u.id],{enabled:!u.running});else u.running=!u.running;updateUI();},resolveUnit:id=>battle.units.find(u=>u.id===id),onFormation:setFormation,onFireMode:(u,mode)=>{if(net.inMatch)net.command('firemode',[u.id],{mode});else u.fireMode=mode;},onWidth:(u,value)=>{if(net.inMatch)net.command('width',[u.id],{width:value});else{const next={...u,width:value,columns:undefined,frontage:null};if(battle.phase==='deployment'&&!validDeployment(next,next,next.team,battle,{gm:isGM()})){text($('mapHint'),'Keep the entire formation inside its deployment zone.');return;}u.width=value;u.columns=undefined;u.frontage=null;}},onFire:u=>{if(net.inMatch)net.command('fire',[u.id],{enabled:!u.fireAtWill});else u.fireAtWill=!u.fireAtWill;updateUI();},onAbility:u=>{if(!useAbility(u))text($('mapHint'),'Ability unavailable: check target range, ammo, stock and cooldown.');updateUI();}});
 const dispatch=battle.events.slice(0,4).map(e=>`<li><time>${fmt(e.time)}</time>${esc(e.text)}</li>`).join('');stableHTML($('eventLog'),dispatch,dispatch);
 $('resultPanel').classList.toggle('hidden',!battle.result);
 const outcome=battle.result&&myTeam()===1&&battle.result!=='draw'?(battle.result==='victory'?'defeat':'victory'):battle.result;
 if(battle.result&&!$('resultPanel').dataset.result){$('resultPanel').dataset.result=battle.result;$('resultPanel').innerHTML=`<span class="eyebrow">${mapDefinition(battle.mapId).name}</span><h1>${outcome==='victory'?'Victory is yours.':outcome==='defeat'?'The corps has fallen.':'A field of silence.'}</h1><p>${outcome==='victory'?'The opposing corps has broken. Your team holds the field.':outcome==='defeat'?'Your team has no fighting regiments remaining. Regroup and try a different formation.':'Neither team has fighting regiments remaining.'}</p><div class="result-stats"><div><b>${fmt(battle.time)}</b><span>Battle time</span></div><div><b>${friend}</b><span>Allied units standing</span></div><div><b>${battle.kills[myTeam()]}</b><span>Enemies destroyed</span></div></div><button class="gold" id="remuster">${net.inMatch?'Return to room':'Muster a new corps'}</button>`;$('remuster').onclick=openMuster;}
 if(!battle.result)delete $('resultPanel').dataset.result;
}
function draw(now){field.render(battle,{selected,myTeam:myTeam(),owner:net.inMatch?net.id:null,commanderSelected,spectator:isGM(),pointer,orderMode,drag,shapeDrag,now,paused:battle.phase!=='battle'||(!net.inMatch&&battle.paused)});}
let lastPing=0,lastDraw=0;
function frame(now){
 if(net.connected&&now-lastPing>5000){lastPing=now;net.send({type:'ping',sent:Date.now()});}
 const dt=Math.min(.05,(now-(lastFrame||now))/1000);lastFrame=now;
 if(!net.inMatch&&!$('muster').open&&!$('manual').open&&!$('online').open)stepBattle(battle,dt);
 const renderInterval=field.quality==='low'?1000/30:0;
 if(now-lastDraw>=renderInterval){draw(now);lastDraw=now;}
 sound.update(battle,{x:field.camera.position.x,z:field.camera.position.z,elevation:Math.sin(field.view.pitch)*field.view.distance,yaw:field.view.yaw},battle.phase!=='battle'||(!net.inMatch&&battle.paused));
 if(now-lastUI>250){updateUI();lastUI=now;}
 requestAnimationFrame(frame);
}

let roomPhase=null,wasOnline=false;
const esc=text=>String(text).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function handleNetwork(){
 const room=net.room;
 if(!room){if(wasOnline){battle=createBattle();selected.clear();commanderSelected=false;clearOrder();buildTray();$('resultPanel').classList.add('hidden');delete $('resultPanel').dataset.result;}roomPhase=null;wasOnline=false;renderOnline();return;}
 if(net.connected&&$('onlineError').textContent==='Connecting…')$('onlineError').textContent='';
 wasOnline=true;
 if(room.battle){
  battle=room.battle;
  if(roomPhase!==room.phase){
   if(room.phase==='deployment'){field.reset(net.player?.team??0);selected.clear();commanderSelected=false;clearOrder();buildTray();delete $('resultPanel').dataset.result;if($('online').open)$('online').close();if($('muster').open)$('muster').close();}
   if(room.phase==='battle'&&$('online').open)$('online').close();
  }
 }else if(roomPhase&&roomPhase!=='lobby'){
  battle=createBattle();selected.clear();commanderSelected=false;buildTray();delete $('resultPanel').dataset.result;if(!$('online').open)$('online').showModal();
 }
 roomPhase=room.phase;renderOnline();
}
function renderOnline(){
 renderPeerControls();
 if($('onlineScenario')){$('onlineScenario').disabled=!!net.room&&(net.room.host!==net.id||net.room.phase!=='lobby');$('onlineGM').disabled=$('onlineScenario').disabled;if(net.room){$('onlineScenario').value=net.room.mapId;$('onlinePace').value=net.room.pace??'historical';$('onlineTuning').hidden=net.room.pace!=='custom';
 for(const key of ['onlinePace','onlineReload','onlineAttrition'])$(key).disabled=$('onlineScenario').disabled;
 if(net.room.customPace){$('onlineReload').value=net.room.customPace.reload;$('onlineAttrition').value=net.room.customPace.attrition/.016;}$('onlineGM').checked=net.room.gmEnabled;}}
 $('onlineConnect').classList.toggle('hidden',!!net.room);$('onlineLobby').classList.toggle('hidden',!net.room);
 $('resumeRoom').classList.toggle('hidden',!net.saved()||!!net.room);
 $('onlineButton').textContent=net.room?'Room '+net.room.code:'Online · up to 4v4';
 $('game').inert=!!net.room&&(!net.inMatch||(!net.player?.ready&&net.player?.team!==null));if(!net.room)return;const r=net.room,p=net.player;if(!p)return;
 $('currentRoomCode').textContent=r.code;$('roomConnection').textContent=net.connected?(p.team===null?'Game Master · separate seat':'Connected'):'Reconnecting…';
 const rosterHTML=(r.gmId?'<div class="gm-seat">Game Master · '+esc(r.players.find(v=>v.id===r.gmId)?.name??'')+'</div>':'')+[0,1].map(team=>{const players=r.players.filter(p=>p.team===team);return `<div class="team-column ${team?'red':''}"><h2>${team?'Red':'Blue'} team · ${players.length}/4</h2>${Array.from({length:4},(_,i)=>{const v=players[i];return v?`<div class="player-seat"><div>${esc(v.name)}${v.id===net.id?' (you)':''}${v.id===r.host?' · Host':''}<small>${NATIONS[nationId(v.nation)].name} \u00b7 ${v.army.length} regiments${!v.connected?' - Disconnected ('+Math.ceil(v.graceRemaining/1000)+'s grace)':''}</small>${!v.connected&&r.host===net.id?'<button class="quiet" data-kick="'+v.id+'">Remove / AI takeover</button>':''}</div><span class="seat-ready">${r.phase==='lobby'?(v.ready?'Ready':'Choosing'):r.phase==='deployment'?(v.deployed?'Deployed':'Deploying'):r.phase==='result'?'Finished':'In battle'}</span></div>`:'<div class="player-seat empty">Open seat</div>';}).join('')}</div>`;}).join('');
 stableHTML($('teamRoster'),rosterHTML,rosterHTML);$('teamRoster').querySelectorAll('[data-kick]').forEach(b=>b.onclick=()=>net.send({type:'kick',id:b.dataset.kick}));$('returnLobby').hidden=r.host!==net.id||r.phase==='lobby';$('aiTakeover').checked=!!r.aiTakeover;$('aiTakeover').disabled=r.host!==net.id;const handoffKey=r.players.filter(v=>v.connected).map(v=>v.id+':'+v.name).join();if($('authoritySeat').dataset.key!==handoffKey){$('authoritySeat').innerHTML=r.players.filter(v=>v.connected).map(v=>`<option value="${v.id}">${esc(v.name)}</option>`).join('');$('authoritySeat').dataset.key=handoffKey;}$('handoffHost').disabled=r.host!==net.id;$('handoffGM').disabled=r.host!==net.id||!r.gmEnabled;
 $('chooseNation').value=p.nation??'france';$('chooseNation').disabled=p.team===null||p.ready||r.phase!=='lobby'||!net.connected;$('chooseTeam').value=String(p.team);$('chooseTeam').disabled=p.team===null||p.ready||r.phase!=='lobby'||!net.connected;$('editOnlineCorps').disabled=p.team===null||p.ready||r.phase!=='lobby';
 $('readyRoom').textContent=p.team===null?'Game Master seat':p.ready?'Not ready':'Ready';$('readyRoom').disabled=p.team===null;$('readyRoom').classList.toggle('hidden',r.phase!=='lobby');$('readyRoom').disabled=!net.connected||p.team===null;
 $('startRoom').classList.toggle('hidden',r.host!==net.id||!['lobby','result'].includes(r.phase));$('startRoom').textContent=r.phase==='result'?'Open rematch':'Start deployment';
 const n=r.players.filter(p=>p.team===0).length;
 $('startRoom').disabled=!net.connected||(r.phase==='lobby'&&(!n||!r.players.some(p=>p.team===1)||r.players.some(p=>p.team!==null&&(!p.connected||!p.ready))));
 $('leaveRoom').textContent=net.peer?.hosting?'End hosted room':r.phase==='battle'?'Leave room & withdraw your corps':'Leave room';
 $('lobbyHint').textContent=r.phase==='lobby'?'Each side supports 1–4 players; unequal teams are allowed. Ready locks your corps and team. Every commander must be connected and ready.':r.phase==='deployment'?'Close this room panel to place your regiments. Mark deployment ready on the battlefield.':r.phase==='battle'?'The battle continues while this panel is open. A disconnected corps holds its last orders; reconnect to resume.':r.host===net.id?'Open a rematch to return everyone to the lobby.':'Waiting for the host to open a rematch.';
}
function showOnline(){if(!net.inMatch)battle.paused=true;if($('muster').open)$('muster').close();renderOnline();$('onlineError').textContent='';$('online').showModal();}
$('onlineButton').onclick=showOnline;$('closeOnline').onclick=()=>$('online').close();
$('musterOnline').onclick=showOnline;
$('serverOrigin').value=location.origin;
if(net.saved()?.base&&net.saved().base!=='peer')$('onlineTransport').value='server';
function renderPeerControls(){
 const peer=net.room?net.base==='peer':$('onlineTransport').value==='peer';
 $('serverConnection').hidden=peer;$('peerConnection').hidden=!peer||!!net.room&&net.connected;
 $('peerHostControls').hidden=!net.peer?.hosting||!net.room;
 if(net.room)$('onlineTransport').value=peer?'peer':'server';
 $('copyRoomLink').disabled=peer&&!net.peer?.hosting;
 $('copyRoomLink').textContent=peer?'Create browser invitation':'Copy invitation link';
 $('leaveRoom').textContent=net.peer?.hosting?'End hosted room':'Leave room';
}
$('onlineTransport').onchange=renderOnline;
function peerName(){const name=$('playerName').value.trim();if(!name)throw Error('Enter your commander name.');return name;}
async function peerAction(button,operation){
 button.disabled=true;text($('onlineError'),'Preparing direct connection…');
 try{await operation();}catch(error){text($('onlineError'),error.message);}finally{button.disabled=false;renderOnline();}
}
function peerLink(offer){const url=new URL(location.href);url.search='';url.hash='peer='+encodeURIComponent(offer);return url.href;}
$('peerCreateRoom').onclick=()=>peerAction($('peerCreateRoom'),async()=>{await net.connect('peer',{type:'create',name:peerName(),lanOnly:$('peerLanOnly').checked});text($('onlineError'),'Keep this hosting tab open for the match.');});
$('peerJoinRoom').onclick=()=>peerAction($('peerJoinRoom'),async()=>{const answer=await net.connect('peer',{type:'join',name:peerName(),offer:$('peerOfferInput').value.trim(),lanOnly:$('peerLanOnly').checked});$('peerReplyOutput').value=answer;text($('onlineError'),'Copy your reply and send it to the host.');});
$('makePeerInvite').onclick=()=>peerAction($('makePeerInvite'),async()=>{$('peerHostControls').open=true;$('peerInviteOutput').value=await net.peer.invitation();$('peerAnswerInput').value='';text($('onlineError'),'Send this invitation to one player, then paste their reply below.');});
$('acceptPeerReply').onclick=()=>peerAction($('acceptPeerReply'),async()=>{await net.peer.accept($('peerAnswerInput').value.trim());$('peerHostControls').open=false;text($('onlineError'),'Reply accepted. Waiting for the direct connection.');});
async function copyPeer(value,message){if(!value)throw Error('Create the invitation or reply first.');try{await navigator.clipboard.writeText(value);text($('onlineError'),message);}catch{text($('onlineError'),'Clipboard unavailable. Select the text and copy it manually.');}}
$('copyPeerInvite').onclick=()=>copyPeer($('peerInviteOutput').value?peerLink($('peerInviteOutput').value):'','Invitation link copied.').catch(e=>text($('onlineError'),e.message));
$('copyPeerReply').onclick=()=>copyPeer($('peerReplyOutput').value,'Reply copied. Send it to the host.').catch(e=>text($('onlineError'),e.message));
async function connectRoom(type){
 $('onlineError').textContent='Connecting…';const name=$('playerName').value.trim();
 if(!name){$('onlineError').textContent='Enter your commander name.';return;}
 const code=$('roomCode').value.trim().toUpperCase();if(type==='join'&&!/^[A-F0-9]{6}$/.test(code)){$('onlineError').textContent='Enter the six-character room code.';return;}
 try{await net.connect($('serverOrigin').value,{type,name,code});}catch(e){$('onlineError').textContent=e.message;}
}
$('createRoom').onclick=()=>connectRoom('create');$('joinRoom').onclick=()=>connectRoom('join');
$('resumeRoom').onclick=async()=>{try{await net.resume($('peerOfferInput').value.trim()||undefined);}catch(e){$('onlineError').textContent=e.message;}};
$('chooseTeam').onchange=()=>net.send({type:'configure',nation:net.player.nation,team:Number($('chooseTeam').value),blocks:net.player.blocks,army:net.player.army});
$('chooseNation').onchange=()=>net.send({type:'configure',nation:$('chooseNation').value,team:net.player.team,blocks:net.player.blocks,army:net.player.army});
$('nationSelect').onchange=renderMuster;
$('editOnlineCorps').onclick=()=>{$('nationSelect').value=net.player.nation;blocks=[...net.player.blocks];army=[...net.player.army];$('online').close();openMuster();};
$('readyRoom').onclick=()=>{net.send({type:'ready',ready:!net.player.ready});};
$('startRoom').onclick=()=>net.send({type:net.room.phase==='result'?'rematch':'start'});
$('leaveRoom').onclick=()=>net.leave();
$('copyRoomLink').onclick=async()=>{if(net.peer){$('makePeerInvite').click();return;}const url=new URL(net.base);url.searchParams.set('room',net.room.code);try{await navigator.clipboard.writeText(url.href);$('onlineError').textContent='Invitation copied: '+url.href;}catch{$('onlineError').textContent='Invitation: '+url.href;}};
$('zoomIn').onclick=()=>field.view.distance=Math.max(10,field.view.distance*.8);
$('zoomOut').onclick=()=>field.view.distance=Math.min(650,field.view.distance*1.25);
$('resetCamera').onclick=()=>field.reset(myTeam());
$('overviewCamera').onclick=()=>{field.trackId=null;Object.assign(field.view,{x:FIELD.width/2,z:FIELD.height/2,distance:540,pitch:1.05,yaw:0});};
$('focusCamera').onclick=()=>{const u=battle.units.find(u=>selected.has(u.id));if(u)field.focus(u);else if(myCommander())field.focus(myCommander());};
$('labelsToggle').onclick=()=>{field.showNames=!field.showNames;$('labelsToggle').classList.toggle('active',field.showNames);};
graphicsUI(field);$('trackCamera').onclick=()=>{const unit=combatSelection()[0];field.trackId=field.trackId==null?unit?.id??null:null;};
let miniDrag=false;const moveMini=e=>{const r=$('tacticalMap').getBoundingClientRect(),p=minimapPoint(e.clientX-r.left,e.clientY-r.top,r.width,r.height);field.trackId=null;field.view.x=p.x;field.view.z=p.y;};$('tacticalMap').onpointerdown=e=>{miniDrag=true;e.currentTarget.setPointerCapture(e.pointerId);moveMini(e);};$('tacticalMap').onpointermove=e=>{if(miniDrag)moveMini(e);};$('tacticalMap').onpointerup=()=>miniDrag=false;$('tacticalMap').onpointercancel=()=>miniDrag=false;
document.addEventListener('pointerdown',e=>{if(!e.target.closest('#soundToggle'))sound.unlock().then(updateSoundControls).catch(()=>{});},{once:true});
document.addEventListener('keydown',e=>{if(!e.target.closest('#soundToggle')&&!sound.unlocked)sound.unlock().then(updateSoundControls).catch(()=>{});},{once:true});
function updateSoundControls(){
 if($('sampleStatus'))text($('sampleStatus'),!sound.unlocked?'Click Sound or a preview to load battle audio.':sound.samples?.failed.length?'Some samples failed; reload to retry.':sound.samples?.ready?'Sampled musket volleys, six-gun batteries and impacts ready.':'Loading battle sounds…');text($('soundToggle'),!sound.unlocked?'Enable sound':sound.muted?'Sound off':'Sound on');$('soundToggle').setAttribute('aria-pressed',String(!sound.muted&&sound.unlocked));text($('soundStatus'),sound.musicFailed?'Music file could not load.':sound.musicBlocked?'Click Enable sound to start music.':"Malbrough s’en va-t-en guerre");}
$('soundToggle').onclick=async()=>{if(!sound.unlocked)await sound.unlock();else sound.setMuted(!sound.muted);updateSoundControls();};
$('musicVolume').oninput=e=>{sound.setMusic(Number(e.target.value));};
$('effectsVolume').oninput=e=>{sound.setEffects(Number(e.target.value));};
for(const id of ['musketVolume','artilleryVolume','ambientVolume'])$(id).oninput=e=>sound[id]=Number(e.target.value);
$('bodyLimit').onchange=e=>field.bodyLimit=Number(e.target.value);
function paceOptions(prefix){
 const pace=$(prefix+'Pace').value;
 return {pace,customPace:pace==='custom'?{reload:clamp(Number($(prefix+'Reload').value)||28,6,60),attrition:.016*clamp(Number($(prefix+'Attrition').value)||1,.25,6)}:null};
}
$('soloPace').onchange=()=>$('soloTuning').hidden=$('soloPace').value!=='custom';
sound.music?.addEventListener('error',updateSoundControls);
sound.music?.addEventListener('playing',updateSoundControls);
for(const [id,dx,dy]of [['panLeft',80,0],['panRight',-80,0],['panUp',0,80],['panDown',0,-80]])$(id).onclick=()=>field.pan(dx,dy);
updateSoundControls();
$('hideInspector').onclick=()=>{selected.clear();commanderSelected=false;updateUI();};
buildTray();updateUI();resize();requestAnimationFrame(frame);
function openPeerInvitation(){const offer=new URLSearchParams(location.hash.slice(1)).get('peer');if(!offer)return false;$('onlineTransport').value='peer';$('peerOfferInput').value=offer;if(!$('online').open)showOnline();return true;}
window.addEventListener('hashchange',openPeerInvitation);
const invite=new URL(location.href).searchParams.get('room');if(openPeerInvitation()){}else if(invite){$('roomCode').value=invite.toUpperCase();$('onlineTransport').value='server';showOnline();}else openMuster();
// Public, read-only diagnostics for browser QA.
window.serendipity={camera:()=>({...field.view}),renderer:()=>field.diagnostics(),network:()=>({...net.stats}),audio:()=>({unlocked:sound.unlocked,muted:sound.muted,musicPlaying:sound.music?!sound.music.paused:false,samples:sound.samples?.diagnostics()??null}),snapshot:()=>({phase:battle.phase,paused:battle.paused,pace:battle.pace,time:battle.time,result:battle.result,selected:[...selected],corpses:battle.corpses?.length??0,commanders:commandersOf(battle).map(c=>({id:c.id,hp:c.hp,x:c.x,y:c.y,routed:c.routed})),units:battle.units.map(u=>({id:u.id,kind:u.kind,nation:u.nation,owner:u.owner,strength:strength(u),rounds:u.rounds,spent:u.spent,ammo:u.ammo,stock:u.stock,crew:u.crew?.manpower,combatMode:u.combatMode,skirmish:u.skirmish,running:u.running,grenades:u.grenades,abilityCooldown:u.abilityCooldown,team:u.team,hp:u.hp,morale:u.morale,x:u.x,y:u.y,routed:u.routed,angle:u.angle,formation:u.formation,columns:u.columns,frontage:u.frontage,lastShot:u.lastShot,lastMelee:u.lastMelee}))})};

for(const id of ['scenarioSelect','onlineScenario'])$(id).innerHTML=Object.entries(MAPS).map(([key,m])=>`<option value="${key}">${m.name}</option>`).join('');
$('scenarioSelect').onchange=()=>text($('scenarioDescription'),mapDefinition($('scenarioSelect').value).description);
const scenarioChange=()=>net.send({type:'scenario',mapId:$('onlineScenario').value,gmEnabled:$('onlineGM').checked,...paceOptions('online')});for(const id of ['onlinePace','onlineReload','onlineAttrition'])$(id).onchange=scenarioChange;$('onlineScenario').onchange=scenarioChange;$('onlineGM').onchange=scenarioChange;
$('gmKind').innerHTML=Object.entries(CLASSES).filter(([k])=>k!=='commander').map(([k,s])=>`<option value="${k}">${s.name}</option>`).join('');
$('gmButton').onclick=()=>{const side=Number($('gmSide').value);$('gmOwner').innerHTML='<option value="">Game Master</option>'+(net.room?.players??[]).filter(p=>p.team===side&&p.connected).map(p=>`<option value="${p.id}">${esc(p.name)}</option>`).join('');$('gmPanel').showModal();};
$('gmSide').onchange=()=>{const side=Number($('gmSide').value);$('gmOwner').innerHTML='<option value="">Game Master</option>'+(net.room?.players??[]).filter(p=>p.team===side&&p.connected).map(p=>`<option value="${p.id}">${esc(p.name)}</option>`).join('');};
$('closeGM').onclick=()=>$('gmPanel').close();
$('placeReinforcement').onclick=()=>{orderMode='reinforcement';$('gmPanel').close();$('mapHint').textContent='Click the battlefield to place reinforcements (maximum 120 regiments).';};
$('assignReinforcement').onclick=()=>{if(!selected.size){$('gmStatus').textContent='Select regiments on the field first.';return;}const owner=$('gmOwner').value||null,ai=$('gmAI').checked;if(net.inMatch)net.send({type:'gm',action:'assign',ids:[...selected],owner,ai});else battle.units.filter(u=>selected.has(u.id)).forEach(u=>u.ai=ai);$('gmPanel').close();};

for(const [id,type]of [['previewMusket','shot'],['previewCannon','cannon']])$(id).onclick=async()=>{await sound.preview(type);updateSoundControls();};

$('drawFormation').onclick=()=>{if(!selected.size){text($('mapHint'),'Select infantry or cavalry first.');return;}orderMode='drawFormation';text($('mapHint'),'Draw a frontage on the field, then release. Shift + right-drag also stretches a straight line.');};
$('rotateLeft').onclick=()=>field.view.yaw+=Math.PI/12;$('rotateRight').onclick=()=>field.view.yaw-=Math.PI/12;$('northCamera').onclick=()=>{field.view.yaw=0;field.view.pitch=.72;};

$('placeZone').onclick=()=>{if(!net.inMatch)return;orderMode='deploymentZone';$('gmPanel').close();text($('mapHint'),'Click the center of the selected side deployment zone.');};$('fogToggle').onchange=e=>{if(net.inMatch)net.send({type:'gm',action:'fog',enabled:e.target.checked});else battle.fogOfWar=e.target.checked;};

$('meleeMode').onclick=()=>setCombatMode('melee');$('rangedMode').onclick=()=>setCombatMode('ranged');$('runOrder').onclick=toggleRun;$('cinematicButton').onclick=cinematic;$('exitCinematic').onclick=cinematic;

$('useAbilityOrder').onclick=()=>{for(const u of combatSelection())useAbility(u);updateUI();};

$('returnLobby').onclick=()=>{if(confirm('End this battle and return all connected players to the lobby?'))net.send({type:'returnLobby'});};$('aiTakeover').onchange=e=>net.send({type:'policy',aiTakeover:e.target.checked});$('handoffHost').onclick=()=>net.send({type:'handoff',role:'host',id:$('authoritySeat').value});$('handoffGM').onclick=()=>net.send({type:'handoff',role:'gm',id:$('authoritySeat').value});

for(const e of document.querySelectorAll('button,select,input'))if(!e.title)e.title=e.getAttribute('aria-label')??e.closest('label')?.textContent.trim()??e.textContent.trim();
