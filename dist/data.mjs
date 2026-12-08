export const TYPES={infantry:{label:'Infantry',capacity:5},cavalry:{label:'Cavalry',capacity:3},support:{label:'Artillery / Support',capacity:2}};
export const FIELD=Object.freeze({width:160,height:100,deployment:36,protocol:2});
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
export function composition(blocks=['infantry','cavalry','support']){return blocks.flatMap((destination,origin)=>Array.from({length:Math.min([5,3,2][origin],TYPES[destination].capacity)},(_,i)=>({origin,destination,slot:i})));}
export const DEFAULT_ARMY=['line','line','light','grenadier','guard','hussar','cuirassier','lancer','field','medical'];
export const PRESETS={mixed:{name:'Mixed corps',blocks:['infantry','cavalry','support'],army:DEFAULT_ARMY},foot:{name:'Infantry corps',blocks:['infantry','infantry','infantry'],army:['line','line','light','grenadier','guard','line','line','guard','light','grenadier']},horse:{name:'Cavalry corps',blocks:['cavalry','cavalry','cavalry'],army:['hussar','cuirassier','lancer','carabiner','cuirassier','lancer','hussar','carabiner']},guns:{name:'Artillery corps',blocks:['support','support','support'],army:['field','heavy','howitzer','field','ammo','medical']}};
// v0.4 balance requested for the expanded battlefield. The source roster remains above.
export const RANGE_BALANCE={line:14,light:22,grenadier:12,guard:14,cuirassier:8,carabiner:12,field:36,heavy:48,howitzer:40};
for(const [kind,range]of Object.entries(RANGE_BALANCE))CLASSES[kind].range=range;
export const TERRAINS=[{type:'forest',x:47,y:25,rx:11,ry:13},{type:'forest',x:105,y:74,rx:15,ry:12},{type:'forest',x:130,y:25,rx:9,ry:11},{type:'ridge',x:80,y:50,rx:17,ry:13,height:4.2},{type:'ridge',x:120,y:60,rx:16,ry:11,height:2.6},{type:'ridge',x:37,y:73,rx:17,ry:10,height:2.2},{type:'mud',x:82,y:83,rx:14,ry:5}];
export function terrainAt(x,y){return TERRAINS.find(t=>((x-t.x)/t.rx)**2+((y-t.y)/t.ry)**2<1)?.type??'grass';}
