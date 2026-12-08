import {nationalPortrait} from './nations.mjs';
export const TYPES={infantry:{label:'Infantry',capacity:5},cavalry:{label:'Cavalry',capacity:3},support:{label:'Artillery / Support',capacity:2}};
export const FIELD=Object.freeze({width:480,height:320,deployment:80,protocol:8});
export const insideField=p=>!!p&&Number.isFinite(p.x)&&Number.isFinite(p.y)&&p.x>=0&&p.x<=FIELD.width&&p.y>=0&&p.y<=FIELD.height;
export const deploymentBounds=team=>({minX:team?FIELD.width-FIELD.deployment:0,maxX:team?FIELD.width:FIELD.deployment,minY:0,maxY:FIELD.height});
// Values transcribed from Corps_System_Expanded_Illustrated_Roster.pdf, pp. 3–9.
const make=(name,category,hp,morale,speed,armor,melee,charge,ranged,range,reload,ammo,portrait,role,ability,description)=>({name,category,hp,morale,speed,armor,melee,charge,ranged,range,reload,ammo,portrait,role,ability,description});
export const CLASSES={
 line:make('Line Infantry','infantry',120,100,4,0,14,18,18,8,6,12,'line','Mainline','Volley Fire','Next stationary shot deals +25% damage. 20s cooldown. Stationary formation reduces morale loss by 25%.'),
 light:make('Light Infantry','infantry',120,85,6,0,10,12,16,10,5,14,'light','Skirmisher','Skirmish','Shoots while moving at half speed and 75% damage. Loose order reduces area damage by 25%, but increases incoming charge damage by 25%.'),
 grenadier:make('Grenadiers','infantry',120,110,4,0,20,28,16,7,7,10,'grenadier','Shock infantry','Shock Assault','Charge adds 12 morale damage, every 15s. Melee against infantry deals +20% damage.'),
 guard:make('Guard Infantry','infantry',120,120,3,0,18,20,19,8,7,10,'guard','Morale anchor','Rally the Line','Restore 10 morale to two allies within 4 units. 30s cooldown. Stationary guard takes 35% less morale damage from cavalry charges.'),
 hussar:make('Hussars','cavalry',100,95,10,0,18,24,0,0,0,0,'hussar','Flanker','To the Flanks','Flank attacks add 15 morale damage and mark the target. Deals +30% damage to that target while it flees.'),
 cuirassier:make('Cuirassier','cavalry',100,110,7,.25,24,32,10,5,8,6,'cuirassier','Armored shock','Momentum','Charges continue under fire until below 25 HP. Charge adds 12 morale damage. Can shoot while riding at 75% damage.'),
 lancer:make('Lancers','cavalry',100,100,9,0,16,28,0,0,0,0,'lancer','Anti-cavalry','Couche Lance','Charge deals +25% damage, every 15s. Normal melee against cavalry deals +20% damage.'),
 carabiner:make('Carabiner','cavalry',100,90,8,0,13,18,14,7,5,12,'carabiner','Mounted harasser','Harassing Fire','Can shoot while riding at 75% damage. Shots add 4 morale damage per target every 8s.'),
 field:make('Field Cannon','support',30,80,3,0,0,0,34,18,10,12,'field','Direct fire','Canister Shot','Within 4 units: 20 damage and 12 morale damage to up to 3 enemies. Uses one shot. 20s cooldown. Deploys in 4s.'),
 heavy:make('Heavy Cannon','support',30,85,1,0,0,0,48,24,16,8,'heavy','Long range','Concussive Impact','Direct hits add 15 morale damage. +25% damage against deployed artillery. Deploys in 8s.'),
 howitzer:make('Howitzer','support',30,75,2,0,0,0,28,20,14,10,'howitzer','Indirect fire','Explosive Shell','Cannot shoot within 5 units. 50% splash damage to two enemies within 3 units. Adds 10 primary / 5 splash morale damage. Deploys in 6s.'),
 ammo:make('Ammunition Wagon','support',30,70,3,0,0,0,0,0,0,0,'wagon','Logistics','Resupply','Every 20s gives up to 5 shots to one ranged ally within 4 units. Finite stock: 30 shots.'),
 medical:make('Medical Wagon','support',30,70,3,0,0,0,0,0,0,0,'wagon','Recovery','Field Treatment','Every 20s restores up to 12 HP to one non-routed infantry or cavalry ally within 4 units. Finite stock: 60 HP.')
};
CLASSES.commander=make('Commander’s Escort','cavalry',100,130,8,.3,22,30,0,0,0,0,'commander','Corps command','Command aura','Twenty elite cavalry. Can fight, take casualties and withdraw. Losing the escort removes its command aura.');
export function composition(blocks=['infantry','cavalry','support']){return blocks.flatMap((destination,origin)=>Array.from({length:Math.min([5,3,2][origin],TYPES[destination].capacity)},(_,i)=>({origin,destination,slot:i})));}
export const DEFAULT_ARMY=['line','line','light','grenadier','guard','hussar','cuirassier','lancer','field','medical'];
export const PRESETS={mixed:{name:'Mixed corps',blocks:['infantry','cavalry','support'],army:DEFAULT_ARMY},foot:{name:'Infantry corps',blocks:['infantry','infantry','infantry'],army:['line','line','light','grenadier','guard','line','line','guard','light','grenadier']},horse:{name:'Cavalry corps',blocks:['cavalry','cavalry','cavalry'],army:['hussar','cuirassier','lancer','carabiner','cuirassier','lancer','hussar','carabiner']},guns:{name:'Artillery corps',blocks:['support','support','support'],army:['field','heavy','howitzer','field','ammo','medical']}};
// v0.4 balance requested for the expanded battlefield. The source roster remains above.
export const RANGE_BALANCE={line:28,light:40,grenadier:24,guard:30,cuirassier:16,carabiner:24,field:140,heavy:190,howitzer:160};
for(const [kind,range]of Object.entries(RANGE_BALANCE))CLASSES[kind].range=range;
export let TERRAINS=[{type:'forest',x:47,y:25,rx:11,ry:13},{type:'forest',x:105,y:74,rx:15,ry:12},{type:'forest',x:130,y:25,rx:9,ry:11},{type:'ridge',x:80,y:50,rx:17,ry:13,height:4.2},{type:'ridge',x:120,y:60,rx:16,ry:11,height:2.6},{type:'ridge',x:37,y:73,rx:17,ry:10,height:2.2},{type:'mud',x:82,y:83,rx:14,ry:5}];
export let activeMapId='hills';
export function terrainAt(x,y){return terrainOnMap(x,y,activeMapId);}

export const MAPS={
 hills:{name:'The Crown Highlands',description:'Rolling hills, high ridgelines and wooded valleys.',terrains:[{type:'ridge',x:80,y:50,rx:23,ry:20,height:7},{type:'ridge',x:140,y:95,rx:28,ry:25,height:9},{type:'ridge',x:190,y:40,rx:22,ry:24,height:6},{type:'forest',x:65,y:115,rx:17,ry:20},{type:'forest',x:175,y:130,rx:18,ry:14}],towns:[]},
 twins:{name:'The Two Boroughs',description:'Opposing towns overlook a broad, open valley.',terrains:[{type:'ridge',x:45,y:80,rx:30,ry:50,height:3},{type:'ridge',x:195,y:80,rx:30,ry:50,height:3},{type:'forest',x:115,y:30,rx:20,ry:15},{type:'mud',x:120,y:130,rx:23,ry:12}],towns:[{x:61,y:80,size:3},{x:179,y:80,size:3}]},
 capital:{name:'The Siege of Bellhaven',description:'A large central town flanked by two smaller villages.',terrains:[{type:'ridge',x:90,y:35,rx:30,ry:20,height:4},{type:'ridge',x:160,y:125,rx:25,ry:22,height:5},{type:'forest',x:185,y:30,rx:18,ry:16}],towns:[{x:120,y:80,size:5},{x:55,y:100,size:2},{x:185,y:65,size:2}]}
};
export function mapDefinition(id='hills'){return MAPS[id]??MAPS.hills;}
export function setMapTerrain(id){activeMapId=Object.hasOwn(MAPS,id)?id:'hills';TERRAINS=mapDefinition(id).terrains;}
export function riverX(z){return FIELD.width/2+8*Math.sin(z*.025);}
export function bridgeZ(){let z=FIELD.height/2;for(let i=0;i<6;i++)z=FIELD.height/2+5*Math.sin(riverX(z)*.035);return z;}
export function mapFeatures(id){return {river:id!=='hills',farms:id==='capital'?[{x:170,y:190,rx:16,ry:10},{x:300,y:210,rx:20,ry:12}]:[{x:125,y:155,rx:15,ry:12},{x:345,y:165,rx:18,ry:10}],forts:id==='capital'?[{x:214,y:138},{x:268,y:183}]:id==='hills'?[{x:270,y:170}]:[]};}
export function terrainOnMap(x,y,id){const f=mapFeatures(id);if(f.river&&Math.abs(x-riverX(y))<4&&Math.abs(y-bridgeZ())>4)return 'water';if(f.forts.some(t=>Math.abs(x-t.x)<5&&Math.abs(y-t.y)<3))return 'fort';const patch=mapDefinition(id).terrains.find(t=>((x-t.x)/t.rx)**2+((y-t.y)/t.ry)**2<1)?.type;if(patch)return patch;if(Math.abs(y-(FIELD.height/2+5*Math.sin(x*.035)))<1.75)return 'road';if(f.farms.some(t=>Math.abs(x-t.x)<t.rx&&Math.abs(y-t.y)<t.ry))return 'farm';return 'grass';}
export function establishment(kind){return kind==='commander'?20:CLASSES[kind].category==='infantry'?240:CLASSES[kind].category==='cavalry'?100:['field','heavy','howitzer'].includes(kind)?6:1;}
export function strength(u){return Math.max(0,Math.ceil(establishment(u.kind)*u.hp/CLASSES[u.kind].hp));}

const buildingCache=new Map();export function buildingsFor(id){if(buildingCache.has(id))return buildingCache.get(id);const result=mapDefinition(id).towns.flatMap(t=>Array.from({length:t.size*t.size},(_,i)=>{const col=i%t.size,row=Math.floor(i/t.size);return {x:t.x+(col-(t.size-1)/2)*7,y:t.y+(row-(t.size-1)/2)*7,rx:1.65,ry:1.9,height:2.8+(i%3)*.65,roof:i%2};}).filter((_,i)=>i%5!==2));buildingCache.set(id,result);return result;}
export function heightOnMap(x,z,id){let h=.38*Math.sin(x*.055)*Math.cos(z*.067)+.24*Math.sin(x*.037+z*.049);for(const t of mapDefinition(id).terrains)if(t.type==='ridge')h+=(t.height??2)*Math.exp(-((x-t.x)**2/(t.rx*t.rx)+(z-t.y)**2/(t.ry*t.ry)));if(mapFeatures(id).river){const d=Math.abs(x-riverX(z));if(d<7){if(Math.abs(z-bridgeZ())<=4)h=Math.max(h,.14);else{const blend=Math.max(0,Math.min(1,(7-d)/3)),bed=d<4?-.32:.14;h=h*(1-blend)+bed*blend;}}}return h;}

export const portraitPath=(kind,nation)=>nation?nationalPortrait(kind,nation):'assets/portraits/'+(kind==='ammo'?'wagon':kind==='medical'?'medical':CLASSES[kind].portrait)+'.webp';

for(const k of ['line','grenadier','guard'])CLASSES[k].reload=18;CLASSES.light.reload=20;

for(const m of Object.values(MAPS)){for(const t of m.terrains){t.x*=2;t.y*=2;t.rx*=1.6;t.ry*=1.6;}for(const t of m.towns){t.x*=2;t.y*=2;}}

// Ammunition is counted per regiment/battery discharge, not per individual bullet.
for(const s of Object.values(CLASSES))if(s.category==='infantry')s.ammo=250;else if(s.category==='cavalry')s.ammo=200;else if(s.ranged)s.ammo=300;
