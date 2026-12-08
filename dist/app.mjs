import {CLASSES,TYPES,PRESETS,DEFAULT_ARMY,composition,TERRAINS,terrainAt} from './data.mjs';
import {createBattle,stepBattle,issue,ability,active,isGun,isWagon,distance,clamp,log} from './engine.mjs';
import {Multiplayer} from './multiplayer.mjs';
const $=id=>document.getElementById(id),canvas=$('map'),ctx=canvas.getContext('2d');
let battle=createBattle(),selected=new Set(),commanderSelected=false,orderMode=null,blocks=[...PRESETS.mixed.blocks],army=[...DEFAULT_ARMY],enemyKey='mixed',camera={x:0,y:0,s:1,w:0,h:0},drag=null,pointer={x:0,y:0},lastFrame=0,lastUI=0,musterOpen=false;
const net=new Multiplayer(handleNetwork,message=>{$('onlineError').textContent=message;$('mapHint').textContent=message;});
const myTeam=()=>net.inMatch?(net.player?.team??0):0;
const mine=u=>net.inMatch?u.owner===net.id:u.team===0;
const myCommander=()=>battle.playerCommanders?.find(c=>c.owner===net.id)??battle.commanders[0];
const onlineOrder=(action,extra={})=>net.command(action,[...selected],extra);
const useAbility=u=>net.inMatch?net.command('ability',[u.id]):ability(battle,u);
function setFormation(u,value){if(net.inMatch)net.command('formation',[u.id],{formation:value});else u.formation=value;}
const fmt=t=>`${Math.floor(t/60).toString().padStart(2,'0')}:${Math.floor(t%60).toString().padStart(2,'0')}`;
const ally='#91c8da',enemy='#e39480',gold='#e1bf75';
const portraits={};Object.values(CLASSES).forEach(s=>{if(!portraits[s.portrait]){const img=new Image();img.src=`assets/${s.portrait}.png`;portraits[s.portrait]=img;}});
const token=k=>CLASSES[k].category==='infantry'?'INF':CLASSES[k].category==='cavalry'?'CAV':isWagon({kind:k})?'SUP':'ART';
function screen(x,y){return {x:camera.x+x*camera.s,y:camera.y+y*camera.s};}
function world(e){const r=canvas.getBoundingClientRect();return {x:(e.clientX-r.left-camera.x)/camera.s,y:(e.clientY-r.top-camera.y)/camera.s};}
function resize(){const r=canvas.getBoundingClientRect(),dpr=Math.min(devicePixelRatio||1,2);canvas.width=r.width*dpr;canvas.height=r.height*dpr;ctx.setTransform(dpr,0,0,dpr,0,0);camera={w:r.width,h:r.height,s:Math.min(r.width/104,r.height/64),x:0,y:0};camera.x=(r.width-100*camera.s)/2;camera.y=(r.height-60*camera.s)/2;}
new ResizeObserver(resize).observe(canvas);
function clearOrder(){orderMode=null;document.querySelectorAll('[data-order]').forEach(b=>b.classList.remove('active'));$('orderStatus').textContent='';}
function select(ids,add=false){if(!add)selected.clear();ids.forEach(id=>selected.add(id));commanderSelected=false;updateUI();}
function setOrder(mode){
 if(commanderSelected){if(mode==='move'){orderMode='move';$('orderStatus').textContent='Click a command position.';}return;}
 if(!selected.size){$('orderStatus').textContent='Select a regiment first.';return;}
 if(mode==='hold'||mode==='retreat'){
  if(battle.phase==='deployment'){if(mode==='retreat')return;}
  if(net.inMatch)onlineOrder(mode);else issue(battle,[...selected],mode);clearOrder();updateUI();return;
 }
 orderMode=mode;document.querySelectorAll('[data-order]').forEach(b=>b.classList.toggle('active',b.dataset.order===mode));$('orderStatus').textContent=mode==='move'?'Click a destination.':'Click an enemy or ground.';
}
document.querySelectorAll('[data-order]').forEach(b=>b.onclick=()=>setOrder(b.dataset.order));
function command(p,clicked){
 if(battle.phase==='result')return;
 if(net.inMatch){
  if(!net.connected){$('mapHint').textContent='Reconnecting. Orders are disabled until connected.';return;}
  if(commanderSelected)net.command('commander',[],{point:p});
  else if(selected.size){const action=battle.phase==='deployment'?'move':orderMode??(clicked&&clicked.team!==myTeam()?'attack':'move');onlineOrder(action,{point:p,target:clicked&&clicked.team!==myTeam()?clicked.id:null});}
  clearOrder();return;
 }
 if(commanderSelected){battle.commanders[0]={x:clamp(p.x,2,battle.phase==='deployment'?29:98),y:clamp(p.y,3,57)};clearOrder();return;}
 if(!selected.size)return;
 if(battle.phase==='deployment'){
  if(p.x>30||p.x<0||p.y<0||p.y>60){$('mapHint').textContent='Deploy within the blue western zone.';return;}
  const list=battle.units.filter(u=>selected.has(u.id));list.forEach((u,i)=>{u.x=clamp(p.x,2,29);u.y=clamp(p.y+(i-(list.length-1)/2)*2.5,3,57);u.deploy=0;});return;
 }
 const mode=orderMode??(clicked?.team===1?'attack':'move');
 issue(battle,[...selected],mode,p,clicked?.team===1?clicked.id:null);clearOrder();updateUI();
}
function hit(p){return battle.units.filter(u=>u.hp>0&&!u.escaped&&distance(u,p)<2).sort((a,b)=>distance(a,p)-distance(b,p))[0];}
canvas.addEventListener('contextmenu',e=>e.preventDefault());
canvas.addEventListener('pointerdown',e=>{
 if(e.button!==0&&e.button!==2)return;canvas.focus();const p=world(e),u=hit(p);pointer=p;
 if(e.button===2){e.preventDefault();command(p,u);return;}
 if(orderMode){command(p,u);return;}
 if(u&&mine(u)){select([u.id],e.shiftKey);return;}
 if(distance(p,myCommander())<2){selected.clear();commanderSelected=true;updateUI();return;}
 if(u&&u.team!==myTeam()&&selected.size){command(p,u);return;}
 if(battle.phase==='deployment'&&(selected.size||commanderSelected)){command(p,u);return;}
 drag={start:p,end:p,shift:e.shiftKey};canvas.setPointerCapture(e.pointerId);
});
canvas.addEventListener('pointermove',e=>{pointer=world(e);if(drag)drag.end=pointer;});
canvas.addEventListener('pointerup',()=>{if(!drag)return;const {start,end,shift}=drag;const minX=Math.min(start.x,end.x),maxX=Math.max(start.x,end.x),minY=Math.min(start.y,end.y),maxY=Math.max(start.y,end.y);if(distance(start,end)>1)select(battle.units.filter(u=>mine(u)&&active(u)&&u.x>=minX&&u.x<=maxX&&u.y>=minY&&u.y<=maxY).map(u=>u.id),shift);else if(!shift){selected.clear();commanderSelected=false;updateUI();}drag=null;});
$('selectAll').onclick=()=>select(battle.units.filter(u=>mine(u)&&active(u)).map(u=>u.id));
$('beginButton').onclick=()=>{if(net.inMatch){net.send({type:'deployed',ready:!net.player?.deployed});return;}battle.phase='battle';battle.paused=false;log(battle,'The battle begins. Enemy forces are advancing.');updateUI();};
function pause(){if(net.inMatch)return;if(battle.phase==='battle'){battle.paused=!battle.paused;updateUI();}}
$('pauseButton').onclick=pause;$('speedButton').onclick=()=>{battle.speed=battle.speed===1?2:battle.speed===2?3:1;updateUI();};
$('helpButton').onclick=()=>{if(!net.inMatch)battle.paused=true;$('manual').showModal();};$('closeManual').onclick=()=>{$('manual').close();updateUI();};
function openMuster(){if(net.inMatch){$('online').showModal();renderOnline();return;}if(!net.room)battle.paused=true;renderMuster();$('muster').showModal();musterOpen=true;}
$('musterButton').onclick=openMuster;$('brand').onclick=e=>{e.preventDefault();openMuster();};
$('closeMuster').onclick=()=>{$('muster').close();musterOpen=false;updateUI();};
$('deployButton').onclick=()=>{if(!army.some(k=>!isWagon({kind:k})))return;if(net.room){net.send({type:'configure',team:net.player.team,blocks,army});$('muster').close();musterOpen=false;$('online').showModal();return;}enemyKey=$('enemyPreset').value;battle=createBattle(army,PRESETS[enemyKey].army,Date.now()>>>0);selected.clear();commanderSelected=false;clearOrder();$('muster').close();musterOpen=false;buildTray();updateUI();};
document.addEventListener('keydown',e=>{
 if(['SELECT','INPUT','TEXTAREA'].includes(document.activeElement.tagName))return;
 if($('manual').open||$('muster').open||$('online').open)return;
 const k=e.key.toLowerCase();if(k===' '){e.preventDefault();pause();}else if(k==='escape'){clearOrder();selected.clear();commanderSelected=false;updateUI();}else if(['1','2','3'].includes(k)&&!net.inMatch){battle.speed=Number(k);updateUI();}else if(k==='?'){$('helpButton').click();}else if(k==='v'){selected.forEach(id=>{const u=battle.units.find(v=>v.id===id);if(u)useAbility(u);});updateUI();}else if(k==='f'){const forms=['line','column','open','square'];selected.forEach(id=>{const u=battle.units.find(v=>v.id===id);if(u&&CLASSES[u.kind].category==='infantry')setFormation(u,forms[(forms.indexOf(u.formation)+1)%4]);});updateUI();}else if({m:'move',a:'attack',c:'charge',h:'hold',r:'retreat'}[k]){e.preventDefault();setOrder({m:'move',a:'attack',c:'charge',h:'hold',r:'retreat'}[k]);}
});
function renderMuster(){
 $('deployButton').textContent=net.room?'Save corps to lobby':'Deploy corps';
 $('musterOnline').classList.toggle('hidden',!!net.room);
 $('enemyPreset').closest('label').classList.toggle('hidden',!!net.room);
 $('presets').innerHTML=Object.entries(PRESETS).map(([k,p])=>`<button data-preset="${k}" class="${JSON.stringify(blocks)===JSON.stringify(p.blocks)?'active':''}">${p.name}</button>`).join('');
 $('presets').querySelectorAll('button').forEach(b=>b.onclick=()=>{const p=PRESETS[b.dataset.preset];blocks=[...p.blocks];army=[...p.army];renderMuster();});
 $('blocks').innerHTML=blocks.map((dest,i)=>`<div class="allocation-block"><label for="block-${i}">${[5,3,2][i]} ${['Infantry','Cavalry','Artillery'][i]} origin slots</label><select id="block-${i}" data-block="${i}">${Object.entries(TYPES).map(([k,t])=>`<option value="${k}" ${k===dest?'selected':''}>${t.label}</option>`).join('')}</select><small>${Math.min([5,3,2][i],TYPES[dest].capacity)} retained military slots</small></div>`).join('');
 $('blocks').querySelectorAll('select').forEach(el=>el.onchange=()=>{const old=composition(blocks),previous=[...army];blocks[Number(el.dataset.block)]=el.value;const slots=composition(blocks);army=slots.map(slot=>{const i=old.findIndex(o=>o.origin===slot.origin&&o.slot===slot.slot&&o.destination===slot.destination);return i>=0?previous[i]:Object.keys(CLASSES).find(k=>CLASSES[k].category===slot.destination);});renderMuster();});
 const slots=composition(blocks);$('slotCount').textContent=`${slots.length} / 10 military units + commander`;
 $('rosterBuilder').innerHTML=slots.map((slot,i)=>{const s=CLASSES[army[i]];return `<div class="builder-slot"><img src="assets/${s.portrait}.png" alt="${s.name}"><div class="slot-info"><div class="slot-category">${String(i+1).padStart(2,'0')} / ${TYPES[slot.destination].label}</div><select data-slot="${i}" aria-label="Unit ${i+1} class">${Object.entries(CLASSES).filter(([,s])=>s.category===slot.destination).map(([k,s])=>`<option value="${k}" ${army[i]===k?'selected':''}>${s.name}</option>`).join('')}</select><small>${s.hp} HP · ${s.morale} morale · ${s.speed} speed</small></div></div>`;}).join('');
 $('rosterBuilder').querySelectorAll('select').forEach(el=>el.onchange=()=>{army[Number(el.dataset.slot)]=el.value;renderMuster();});
 const noCombat=!army.some(k=>!isWagon({kind:k}));$('deployButton').disabled=noCombat;$('musterNote').textContent=noCombat?'Add at least one fighting unit to deploy.':'Composition is locked in battle. New deployment resets the battle.';
}
function buildTray(){
 $('unitTray').innerHTML=`<button class="unit-card commander" data-commander="true" title="Commander: move the command aura"><span class="flag-icon">⚑</span><span class="card-name">Commander</span><span class="card-number">HQ</span></button>`+battle.units.filter(mine).map((u,i)=>`<button class="unit-card" data-unit="${u.id}" title="${CLASSES[u.kind].name}"><img src="assets/${CLASSES[u.kind].portrait}.png" alt=""><span class="card-number">${String(i+1).padStart(2,'0')}</span><span class="card-name">${CLASSES[u.kind].name}</span><span class="card-hp"><i></i></span></button>`).join('');
 $('unitTray').querySelector('[data-commander]').onclick=()=>{selected.clear();commanderSelected=true;clearOrder();updateUI();};
 $('unitTray').querySelectorAll('[data-unit]').forEach(el=>el.onclick=e=>select([Number(el.dataset.unit)],e.shiftKey));
}
function bar(name,value,max,kind=''){return `<div><div class="stat-row"><span>${name}</span><span>${Math.ceil(value)} / ${max}</span></div><div class="bar ${kind}"><i style="width:${clamp(value/max*100,0,100)}%"></i></div></div>`;}
function updateUI(){
 $('clock').textContent=fmt(battle.time);$('pauseButton').textContent=battle.paused?'▶':'Ⅱ';$('pauseButton').disabled=net.inMatch||battle.phase!=='battle';$('speedButton').disabled=net.inMatch;$('speedButton').textContent=battle.speed+'×';
 $('phaseLabel').textContent=battle.phase==='deployment'?'DEPLOYMENT':battle.phase==='result'?'BATTLE CONCLUDED':battle.paused?'BATTLE PAUSED':'BATTLE IN PROGRESS';
 $('deployBanner').classList.toggle('hidden',battle.phase!=='deployment');
 if(net.inMatch){
  $('beginButton').textContent=net.player?.deployed?'Unready deployment':'Deployment ready';
  $('beginButton').disabled=!net.connected;
  $('deployBanner').querySelector('span').innerHTML=`<strong>Deploy your corps on the ${myTeam()?'eastern':'western'} field.</strong>${net.room.players.filter(p=>p.deployed).length} / ${net.room.players.length} commanders ready. The battle starts when everyone is ready.`;
  $('phaseLabel').textContent=!net.connected?'RECONNECTING':battle.phase==='deployment'?'ONLINE DEPLOYMENT':battle.phase==='result'?'BATTLE CONCLUDED':'ONLINE · '+(net.room.players.length/2)+'V'+(net.room.players.length/2);
 }else{
  $('beginButton').textContent='Begin battle';$('beginButton').disabled=false;
  $('deployBanner').querySelector('span').innerHTML='<strong>Take your positions.</strong> Select a regiment and click within the blue deployment area.';
 }
 const friend=battle.units.filter(u=>u.team===myTeam()&&active(u)).length,enemies=battle.units.filter(u=>u.team!==myTeam()&&active(u)).length;
 $('friendlyCount').textContent=friend+' regiments';$('enemyCount').textContent=enemies;$('armyStrength').textContent=battle.units.filter(u=>mine(u)&&active(u)).length+' / '+battle.units.filter(mine).length;
 $('unitTray').querySelectorAll('[data-unit]').forEach(el=>{const u=battle.units.find(v=>v.id===Number(el.dataset.unit));el.classList.toggle('selected',selected.has(u.id));el.classList.toggle('routed',u.routed);el.classList.toggle('dead',u.hp<=0);el.querySelector('.card-hp i').style.width=u.hp/CLASSES[u.kind].hp*100+'%';});
 $('unitTray').querySelector('[data-commander]')?.classList.toggle('selected',commanderSelected);
 if(document.activeElement?.id==='formationSelect')return;
 const chosen=battle.units.filter(u=>selected.has(u.id));
 const panel=$('selectionPanel');
 if(commanderSelected)panel.innerHTML=`<div class="unit-heading"><span class="crest">⚑</span><div><span class="role">CORPS COMMAND</span><h2>Commander</h2></div></div><p class="unit-perk">The command aura reaches 9 distance units. Allies inside take 15% less morale damage and recover morale when clear of nearby enemies.</p><p class="unit-perk">Select Move, then click a position, or right-click the field. This abstract marker cannot be attacked.</p>`;
 else if(!chosen.length)panel.innerHTML=`<div class="selection-empty"><span class="sigil">✦</span><p>Select a regiment<br>to inspect and issue orders.</p></div>`;
 else if(chosen.length>1)panel.innerHTML=`<span class="role">FORMATION GROUP</span><h2>${chosen.length} regiments selected</h2>${bar('Combined HP',chosen.reduce((n,u)=>n+u.hp,0),chosen.reduce((n,u)=>n+CLASSES[u.kind].hp,0))}<p class="unit-perk">Issue a move, attack, or charge order to the group. Shift-click to add individual regiments.</p>`;
 else{
  const u=chosen[0],s=CLASSES[u.kind],manual=['line','guard','field'].includes(u.kind),status=u.hp<=0?'Destroyed':u.routed?'Routing':u.moving?'Moving':isGun(u)&&u.deploy<u.deployRequired?`Deploying ${Math.ceil(u.deployRequired-u.deploy)}s`:u.order==='charge'?'Charging':u.order==='attack'?'Engaging':'Holding';
  // Preserve focus and selection during the periodic stats refresh.
  const focused=document.activeElement?.id,focusedValue=document.activeElement?.value;
  panel.innerHTML=`<div class="unit-heading"><img src="assets/${s.portrait}.png" alt="${s.name}"><div><span class="role">${s.role}</span><h2>${s.name}</h2><span class="unit-status">${status} · ${terrainAt(u.x,u.y)}</span></div></div><div class="stat-bars">${bar('Health',u.hp,s.hp)}${bar('Morale',u.morale,s.morale,'morale')}${bar('Stamina',u.stamina,100,'stamina')}</div><div class="unit-stats"><span>Ammo <b>${s.ammo?u.ammo+'/'+s.ammo:'—'}</b></span><span>Range <b>${s.range||'—'}</b></span><span>Armor <b>${s.armor*100}%</b></span><span>${isWagon(u)?'Stock':'Reload'} <b>${isWagon(u)?u.stock:u.reload>0?Math.ceil(u.reload)+'s':'Ready'}</b></span></div><div class="unit-controls">${s.category==='infantry'?`<label>Formation<select id="formationSelect">${['line','column','open','square'].map(f=>`<option value="${f}" ${u.formation===f?'selected':''}>${{line:'Line',column:'Column',open:'Open order',square:'Square'}[f]}</option>`).join('')}</select></label>`:''}${s.ranged?`<button id="fireToggle">Fire at will: ${u.fireAtWill?'On':'Off'}</button>`:''}${manual?`<button id="abilityButton" ${!active(u)||u.abilityCooldown>0||u.volley||battle.phase!=='battle'?'disabled':''}>${u.volley?'Volley armed':u.abilityCooldown>0?s.ability+' · '+Math.ceil(u.abilityCooldown)+'s':s.ability+' [V]'}</button>`:''}</div><div class="unit-perk"><strong>${s.ability}${manual?'':' · automatic'}</strong>${s.description}</div>`;
  if($('formationSelect'))$('formationSelect').onchange=e=>{setFormation(u,e.target.value);};
  if($('fireToggle'))$('fireToggle').onclick=()=>{if(net.inMatch)net.command('fire',[u.id],{enabled:!u.fireAtWill});else u.fireAtWill=!u.fireAtWill;updateUI();};
  if($('abilityButton'))$('abilityButton').onclick=()=>{if(!useAbility(u))$('mapHint').textContent='No eligible target, or the cannon is reloading / deploying.';updateUI();};
  if(focused==='formationSelect'&&$('formationSelect')){$('formationSelect').focus();if(focusedValue)$('formationSelect').value=focusedValue;}
 }
 $('eventLog').innerHTML=battle.events.slice(0,4).map(e=>`<li><time>${fmt(e.time)}</time>${esc(e.text)}</li>`).join('');
 $('resultPanel').classList.toggle('hidden',!battle.result);
 const outcome=battle.result&&myTeam()===1&&battle.result!=='draw'?(battle.result==='victory'?'defeat':'victory'):battle.result;
 if(battle.result&&!$('resultPanel').dataset.result){$('resultPanel').dataset.result=battle.result;$('resultPanel').innerHTML=`<span class="eyebrow">THE VERDANT CROSSING</span><h1>${outcome==='victory'?'Victory is yours.':outcome==='defeat'?'The corps has fallen.':'A field of silence.'}</h1><p>${outcome==='victory'?'The opposing corps has broken. Your team holds the field.':outcome==='defeat'?'Your team has no fighting regiments remaining. Regroup and try a different formation.':'Neither team has fighting regiments remaining.'}</p><div class="result-stats"><div><b>${fmt(battle.time)}</b><span>Battle time</span></div><div><b>${friend}</b><span>Allied units standing</span></div><div><b>${battle.kills[myTeam()]}</b><span>Enemies destroyed</span></div></div><button class="gold" id="remuster">${net.inMatch?'Return to room':'Muster a new corps'}</button>`;$('remuster').onclick=openMuster;}
 if(!battle.result)delete $('resultPanel').dataset.result;
}
// Seeded decorative terrain, independent of combat simulation.
let seed=926;function rng(){seed=(1664525*seed+1013904223)>>>0;return seed/4294967296;}
const grass=Array.from({length:650},()=>({x:rng()*100,y:rng()*60,r:rng(),a:rng()}));
const trees=TERRAINS.filter(t=>t.type==='forest').flatMap(t=>Array.from({length:65},()=>{const a=rng()*Math.PI*2,r=Math.sqrt(rng());return {x:t.x+Math.cos(a)*t.rx*r,y:t.y+Math.sin(a)*t.ry*r,size:.55+rng()*.55,t:rng()};})).sort((a,b)=>a.y-b.y);
let terrainCanvas=null,terrainSize='';
function terrain(){
 const key=`${camera.w}-${camera.h}`;if(terrainCanvas&&terrainSize===key){ctx.drawImage(terrainCanvas,0,0,camera.w,camera.h);return;}
 terrainSize=key;const dpr=Math.min(devicePixelRatio||1,2);terrainCanvas=document.createElement('canvas');terrainCanvas.width=camera.w*dpr;terrainCanvas.height=camera.h*dpr;const c=terrainCanvas.getContext('2d');c.scale(dpr,dpr);c.fillStyle='#294636';c.fillRect(0,0,camera.w,camera.h);c.save();c.translate(camera.x,camera.y);c.scale(camera.s,camera.s);
 const bg=c.createLinearGradient(0,0,100,60);bg.addColorStop(0,'#3b5541');bg.addColorStop(.5,'#536347');bg.addColorStop(1,'#344e3d');c.fillStyle=bg;c.fillRect(0,0,100,60);
 grass.forEach(g=>{c.fillStyle=`rgba(${g.r>.5?'200,192,133':'21,44,29'},${.04+g.a*.08})`;c.beginPath();c.ellipse(g.x,g.y,.1+g.r*.8,.05+g.r*.2,g.a,0,Math.PI*2);c.fill();});
 // Ancient track, gently winding through the ridge.
 c.strokeStyle='#a59c6c2a';c.lineWidth=2.4;c.beginPath();c.moveTo(-2,35);c.bezierCurveTo(20,27,35,39,53,30);c.bezierCurveTo(73,22,85,31,102,24);c.stroke();c.strokeStyle='#c7b98518';c.lineWidth=.7;c.stroke();
 TERRAINS.forEach(t=>{if(t.type==='ridge'){for(let i=0;i<7;i++){c.strokeStyle=`rgba(202,195,136,${.1+i*.013})`;c.lineWidth=.12;c.beginPath();c.ellipse(t.x,t.y,t.rx-i*.85,t.ry-i*.7,-.18,0,Math.PI*2);c.stroke();}}if(t.type==='mud'){c.fillStyle='#3d40345c';c.beginPath();c.ellipse(t.x,t.y,t.rx,t.ry,-.1,0,Math.PI*2);c.fill();for(let i=0;i<10;i++){c.strokeStyle='#9b96702c';c.lineWidth=.15;c.beginPath();c.ellipse(t.x-6+i*1.3,t.y+Math.sin(i)*1.3,.8,.15,-.1,0,7);c.stroke();}}});
 // Small trees with cast shadows and layered canopies.
 trees.forEach(t=>{c.fillStyle='#122e2766';c.beginPath();c.ellipse(t.x+.45,t.y+.45,t.size*.9,t.size*.5,.4,0,7);c.fill();c.fillStyle='#263d2c';c.beginPath();c.arc(t.x,t.y,t.size,0,7);c.fill();c.fillStyle=t.t>.5?'#426143':'#3a5839';c.beginPath();c.arc(t.x-.12,t.y-.18,t.size*.73,0,7);c.fill();c.fillStyle='#9bac6426';c.beginPath();c.arc(t.x-.23,t.y-.3,t.size*.35,0,7);c.fill();});
 c.strokeStyle='#c4c39524';c.lineWidth=.15;c.strokeRect(0,0,100,60);
 c.fillStyle='#dde1b16b';c.textAlign='center';c.font='1.1px Georgia';c.fillText('A L D E R W O O D',35,7);c.fillText('C R O W N   R I D G E',53,21);c.fillText('S O U T H   M A R S H',48,55);c.fillText('E A S T   C O P S E',67,53);
 c.fillStyle='#d9dfbf';c.font='1.1px Georgia';c.fillText('N',95,7);c.strokeStyle='#d9dfbf88';c.lineWidth=.12;c.beginPath();c.moveTo(95,8);c.lineTo(95,11);c.moveTo(94,9);c.lineTo(95,8);c.lineTo(96,9);c.stroke();
 c.restore();ctx.drawImage(terrainCanvas,0,0,camera.w,camera.h);
}
function circle(x,y,r,color,dash=[]){ctx.strokeStyle=color;ctx.lineWidth=1;ctx.setLineDash(dash);ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.stroke();ctx.setLineDash([]);}
function drawUnit(u){
 if(u.escaped)return;const s=CLASSES[u.kind],p=screen(u.x,u.y),color=u.hp<=0?'#b4b4a0':u.routed?'#aaa795':u.team!==myTeam()?enemy:mine(u)?ally:'#b1d498',scale=clamp(camera.s/9,.65,1.3);
 ctx.save();ctx.translate(p.x,p.y);
 if(u.hp<=0){ctx.globalAlpha=.35;ctx.strokeStyle=color;ctx.lineWidth=1.5;ctx.beginPath();ctx.moveTo(-4,-4);ctx.lineTo(4,4);ctx.moveTo(4,-4);ctx.lineTo(-4,4);ctx.stroke();ctx.restore();return;}
 if(selected.has(u.id)){circle(0,0,12*scale,gold);ctx.fillStyle='#f6d48e10';ctx.beginPath();ctx.arc(0,0,12*scale,0,7);ctx.fill();}
 ctx.scale(scale,scale);ctx.save();ctx.rotate(u.angle);ctx.globalAlpha=u.routed?.55:1;
 ctx.shadowColor='#07170f';ctx.shadowBlur=4;ctx.shadowOffsetY=2;
 if(s.category==='infantry'){
  const rows=u.formation==='column'?6:u.formation==='square'?4:3,cols=u.formation==='column'?3:u.formation==='square'?4:6,gap=u.formation==='open'?4.5:3;
  for(let r=0;r<rows;r++)for(let c=0;c<cols;c++){if(u.formation==='square'&&r>0&&r<3&&c>0&&c<3)continue;ctx.fillStyle=(r+c)%3===0?'#d9d9b5':color;ctx.fillRect((r-(rows-1)/2)*3-1,(c-(cols-1)/2)*gap-1,2.2,2.2);}
 }else if(s.category==='cavalry'){
  for(let r=0;r<2;r++)for(let c=0;c<4;c++){ctx.fillStyle='#1c2c23';ctx.fillRect(r*5-5,c*5-9,6,3);ctx.fillStyle=color;ctx.fillRect(r*5-3,c*5-10,3,3);}
 }else if(isGun(u)){
  ctx.fillStyle=color;for(let c=-1;c<=1;c++){ctx.fillRect(-4,c*7-1,10,2);ctx.fillStyle='#0f211b';ctx.fillRect(-3,c*7-3,2,6);ctx.fillStyle=color;}
 }else{ctx.fillStyle=color;ctx.fillRect(-7,-5,12,10);ctx.fillStyle='#bbc3a3';ctx.fillRect(-5,-3,8,6);ctx.fillStyle='#12271f';for(const x of [-5,2]){ctx.fillRect(x,-7,3,3);ctx.fillRect(x,4,3,3);}ctx.fillStyle=u.kind==='medical'?'#b45041':'#735c32';ctx.fillRect(-2,-3,2,6);if(u.kind==='medical')ctx.fillRect(-4,-1,6,2);}
 ctx.shadowBlur=0;ctx.restore();
 // Direction indicator and flag.
 ctx.fillStyle=color;ctx.beginPath();ctx.moveTo(Math.cos(u.angle)*15,Math.sin(u.angle)*15);ctx.lineTo(Math.cos(u.angle+.3)*11,Math.sin(u.angle+.3)*11);ctx.lineTo(Math.cos(u.angle-.3)*11,Math.sin(u.angle-.3)*11);ctx.fill();
 ctx.fillStyle='#10251ef0';ctx.fillRect(-16,13,32,9);ctx.fillStyle=color;ctx.font='bold 6px Arial';ctx.textAlign='center';ctx.fillText(u.routed?'ROUT':token(u.kind)+' '+(u.corpsNumber??u.id%10+1),0,20);
 ctx.fillStyle='#0c211b';ctx.fillRect(-15,-17,30,3);ctx.fillRect(-15,-12,30,2);ctx.fillStyle=color;ctx.fillRect(-15,-17,30*u.hp/s.hp,3);ctx.fillStyle=gold;ctx.fillRect(-15,-12,30*u.morale/s.morale,2);
 if(u.ammo===0&&s.ammo){ctx.fillStyle='#edb58a';ctx.font='bold 9px Arial';ctx.fillText('!',21,0);}
 ctx.restore();
}
function draw(){
 ctx.clearRect(0,0,camera.w,camera.h);terrain();
 if(battle.phase==='deployment'){const a=screen(myTeam()?70:0,0),z=screen(myTeam()?100:30,60);ctx.fillStyle='#77b2c41b';ctx.fillRect(a.x,a.y,z.x-a.x,z.y-a.y);ctx.strokeStyle='#acd1d26b';ctx.setLineDash([5,5]);ctx.beginPath();ctx.moveTo(z.x,a.y);ctx.lineTo(z.x,z.y);ctx.stroke();ctx.setLineDash([]);}
 const hovered=hit(pointer);
 const chosen=battle.units.filter(u=>selected.has(u.id)&&u.hp>0);
 for(const u of chosen){
  const p=screen(u.x,u.y),s=CLASSES[u.kind];
  if(s.range)circle(p.x,p.y,s.range*camera.s,'#c6daba43',[3,7]);
  if(isWagon(u))circle(p.x,p.y,4*camera.s,'#e1bf7570',[4,5]);
  const t=battle.units.find(v=>v.id===u.target&&v.hp>0),dest=u.destination??(['attack','charge'].includes(u.order)&&t?t:null);
  if(dest){const q=screen(dest.x,dest.y);ctx.strokeStyle=u.order==='charge'?'#e4c08099':'#a9d5dd88';ctx.setLineDash([4,4]);ctx.beginPath();ctx.moveTo(p.x,p.y);ctx.lineTo(q.x,q.y);ctx.stroke();ctx.setLineDash([]);circle(q.x,q.y,4,gold);}
 }
 if(commanderSelected){const c=myCommander(),p=screen(c.x,c.y);circle(p.x,p.y,9*camera.s,'#dfbf7699',[6,5]);}
 battle.units.filter(u=>u.hp<=0).forEach(drawUnit);battle.units.filter(u=>u.hp>0).sort((a,b)=>a.y-b.y).forEach(drawUnit);
 (battle.playerCommanders??battle.commanders.map((c,team)=>({...c,team}))).forEach((c,i)=>{const p=screen(c.x,c.y);ctx.save();ctx.translate(p.x,p.y);ctx.strokeStyle=c.team!==myTeam()?enemy:c.owner&&c.owner!==net.id?'#b1d498':gold;ctx.lineWidth=1.4;ctx.beginPath();ctx.moveTo(0,12);ctx.lineTo(0,-9);ctx.stroke();ctx.fillStyle=c.team!==myTeam()?'#773e36':'#d5b36d';ctx.beginPath();ctx.moveTo(0,-9);ctx.lineTo(13,-6);ctx.lineTo(0,-1);ctx.fill();ctx.fillStyle='#152a21';ctx.font='bold 7px Georgia';ctx.fillText('S',3,-3);if(commanderSelected&&(c.owner?c.owner===net.id:!i))circle(0,0,16,gold);ctx.restore();});
 for(const e of battle.effects){const a=screen(e.x,e.y);ctx.save();ctx.globalAlpha=Math.min(1,e.ttl*2);if(e.type==='shot'||e.type==='cannon'){const z=screen(e.x2,e.y2);ctx.strokeStyle=e.type==='cannon'?'#f2cd8e':'#f7eac3';ctx.lineWidth=e.type==='cannon'?2:1;ctx.beginPath();ctx.moveTo(a.x,a.y);if(e.indirect)ctx.quadraticCurveTo((a.x+z.x)/2,(a.y+z.y)/2-35,z.x,z.y);else ctx.lineTo(z.x,z.y);ctx.stroke();ctx.fillStyle='#eed7a988';ctx.beginPath();ctx.arc(a.x,a.y,e.type==='cannon'?8:4,0,7);ctx.fill();}else if(e.type==='hit'){ctx.fillStyle='#ffe3bf';ctx.textAlign='center';ctx.font='bold 11px Arial';ctx.fillText('-'+e.value,a.x,a.y-17-(.85-e.ttl)*18);}else circle(a.x,a.y,(1-e.ttl)*30+6,'#e7d894');ctx.restore();}
 if(drag&&distance(drag.start,drag.end)>1){const a=screen(drag.start.x,drag.start.y),z=screen(drag.end.x,drag.end.y);ctx.fillStyle='#e1bf751a';ctx.strokeStyle=gold;ctx.fillRect(a.x,a.y,z.x-a.x,z.y-a.y);ctx.strokeRect(a.x,a.y,z.x-a.x,z.y-a.y);}
 if(orderMode){const p=screen(pointer.x,pointer.y);circle(p.x,p.y,8,orderMode==='charge'?gold:ally,[3,3]);}
 if(hovered){const p=screen(hovered.x,hovered.y);ctx.font='12px Arial';const label=CLASSES[hovered.kind].name+(hovered.team!==myTeam()?' • Enemy':net.inMatch?' • '+hovered.ownerName:'');const w=ctx.measureText(label).width+18;const tx=clamp(p.x-w/2,4,camera.w-w-4),ty=Math.max(55,p.y-43);ctx.fillStyle='#10241fef';ctx.fillRect(tx,ty,w,24);ctx.fillStyle=hovered.team!==myTeam()?enemy:ally;ctx.textAlign='left';ctx.fillText(label,tx+9,ty+16);}
}
function frame(now){const dt=Math.min(.05,(now-(lastFrame||now))/1000);lastFrame=now;if(!net.inMatch&&!$('muster').open&&!$('manual').open&&!$('online').open)stepBattle(battle,dt);draw();if(now-lastUI>250){updateUI();lastUI=now;}requestAnimationFrame(frame);}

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
   if(room.phase==='deployment'){selected.clear();commanderSelected=false;clearOrder();buildTray();delete $('resultPanel').dataset.result;if($('online').open)$('online').close();if($('muster').open)$('muster').close();}
   if(room.phase==='battle'&&$('online').open)$('online').close();
  }
 }else if(roomPhase&&roomPhase!=='lobby'){
  battle=createBattle();selected.clear();commanderSelected=false;buildTray();delete $('resultPanel').dataset.result;if(!$('online').open)$('online').showModal();
 }
 roomPhase=room.phase;renderOnline();
}
function renderOnline(){
 $('onlineConnect').classList.toggle('hidden',!!net.room);$('onlineLobby').classList.toggle('hidden',!net.room);
 $('resumeRoom').classList.toggle('hidden',!net.saved()||!!net.room);
 $('onlineButton').textContent=net.room?'Room '+net.room.code:'Online · up to 4v4';
 if(!net.room)return;const r=net.room,p=net.player;if(!p)return;
 $('currentRoomCode').textContent=r.code;$('roomConnection').textContent=net.connected?'Connected':'Reconnecting…';
 $('teamRoster').innerHTML=[0,1].map(team=>{const players=r.players.filter(p=>p.team===team);return `<div class="team-column ${team?'red':''}"><h2>${team?'Red':'Blue'} team · ${players.length}/4</h2>${Array.from({length:4},(_,i)=>{const v=players[i];return v?`<div class="player-seat"><div>${esc(v.name)}${v.id===net.id?' (you)':''}${v.id===r.host?' · Host':''}<small>${v.army.length} regiments${!v.connected?' · Disconnected':''}</small></div><span class="seat-ready">${r.phase==='lobby'?(v.ready?'Ready':'Choosing'):r.phase==='deployment'?(v.deployed?'Deployed':'Deploying'):r.phase==='result'?'Finished':'In battle'}</span></div>`:'<div class="player-seat empty">Open seat</div>';}).join('')}</div>`;}).join('');
 $('chooseTeam').value=String(p.team);$('chooseTeam').disabled=r.phase!=='lobby'||!net.connected;$('editOnlineCorps').disabled=r.phase!=='lobby';
 $('readyRoom').textContent=p.ready?'Not ready':'Ready';$('readyRoom').classList.toggle('hidden',r.phase!=='lobby');$('readyRoom').disabled=!net.connected;
 $('startRoom').classList.toggle('hidden',r.host!==net.id||!['lobby','result'].includes(r.phase));$('startRoom').textContent=r.phase==='result'?'Open rematch':'Start deployment';
 const n=r.players.filter(p=>p.team===0).length;
 $('startRoom').disabled=!net.connected||(r.phase==='lobby'&&(!n||n!==r.players.length-n||r.players.some(p=>!p.connected||!p.ready)));
 $('leaveRoom').textContent=r.phase==='battle'?'Leave room & withdraw your corps':'Leave room';
 $('lobbyHint').textContent=r.phase==='lobby'?'Equal teams of 1–4 players are required. Every commander must be connected and ready.':r.phase==='deployment'?'Close this room panel to place your regiments. Mark deployment ready on the battlefield.':r.phase==='battle'?'The battle continues while this panel is open. A disconnected corps holds its last orders; reconnect to resume.':r.host===net.id?'Open a rematch to return everyone to the lobby.':'Waiting for the host to open a rematch.';
}
function showOnline(){if(!net.inMatch)battle.paused=true;if($('muster').open)$('muster').close();renderOnline();$('onlineError').textContent='';$('online').showModal();}
$('onlineButton').onclick=showOnline;$('closeOnline').onclick=()=>$('online').close();
$('musterOnline').onclick=showOnline;
$('serverOrigin').value=location.origin;
async function connectRoom(type){
 $('onlineError').textContent='Connecting…';const name=$('playerName').value.trim();
 if(!name){$('onlineError').textContent='Enter your commander name.';return;}
 const code=$('roomCode').value.trim().toUpperCase();if(type==='join'&&!/^[A-F0-9]{6}$/.test(code)){$('onlineError').textContent='Enter the six-character room code.';return;}
 try{await net.connect($('serverOrigin').value,{type,name,code});}catch(e){$('onlineError').textContent=e.message;}
}
$('createRoom').onclick=()=>connectRoom('create');$('joinRoom').onclick=()=>connectRoom('join');
$('resumeRoom').onclick=()=>net.resume().catch(e=>{$('onlineError').textContent=e.message;});
$('chooseTeam').onchange=()=>net.send({type:'configure',team:Number($('chooseTeam').value),blocks:net.player.blocks,army:net.player.army});
$('editOnlineCorps').onclick=()=>{blocks=[...net.player.blocks];army=[...net.player.army];$('online').close();openMuster();};
$('readyRoom').onclick=()=>{if(!net.player.ready)net.send({type:'configure',team:net.player.team,blocks:net.player.blocks,army:net.player.army});net.send({type:'ready',ready:!net.player.ready});};
$('startRoom').onclick=()=>net.send({type:net.room.phase==='result'?'rematch':'start'});
$('leaveRoom').onclick=()=>net.leave();
$('copyRoomLink').onclick=async()=>{const url=new URL(net.base);url.searchParams.set('room',net.room.code);try{await navigator.clipboard.writeText(url.href);$('onlineError').textContent='Invitation copied: '+url.href;}catch{$('onlineError').textContent='Invitation: '+url.href;}};
buildTray();updateUI();resize();requestAnimationFrame(frame);
const invite=new URL(location.href).searchParams.get('room');if(invite){$('roomCode').value=invite.toUpperCase();showOnline();}else openMuster();
// Public, read-only diagnostics for browser QA.
window.serendipity={snapshot:()=>({phase:battle.phase,time:battle.time,result:battle.result,selected:[...selected],units:battle.units.map(u=>({id:u.id,kind:u.kind,team:u.team,hp:u.hp,morale:u.morale,x:u.x,y:u.y,routed:u.routed}))})};
