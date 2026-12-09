// Original Serendipity authored mesh surfaces and skeletal clips. No game assets or external models.
import * as T from 'three';
export const CLIPS=['idle','attention','march','run','turn_left','turn_right','reform','present','aim','fire','reload','kneel','charge','melee','retreat','rout','hit','death','throw','walk','trot','canter','gallop','mounted_sword','mounted_lance','mounted_fire','crew_load','crew_ram','crew_push','crew_fire','abandon'];
export const FOOT_CLIPS=['kneel_fire','crouch_fire','crouch_aim','butt_strike','parry','bayonet_ready'];
export const DURATIONS={idle:3,attention:2,march:1,run:.65,turn_left:1,turn_right:1,reform:1,present:1.2,aim:2,fire:.6,reload:6,kneel:2,charge:.65,melee:1.2,retreat:.8,rout:.65,hit:.65,death:1.4,throw:1.1,walk:1.4,trot:.8,canter:.65,gallop:.55,mounted_sword:1,mounted_lance:1,mounted_fire:1,crew_load:2.5,crew_ram:2.5,crew_push:1,crew_fire:.8,abandon:.7,kneel_fire:.52,crouch_fire:.52,crouch_aim:2,butt_strike:1.2,parry:.85,bayonet_ready:1.5};
const COLORS=['#263e64','#d9d6c5','#c59a76','#e9e4ce','#252825','#c4a45a','#a93838','#423327','#68503a','#765139','#a9aaa1','#c64132','#161e1b'];
export function authorModel(mounted=false,segments=10){
 const bones=[],names={},rest=new Map(),scene=new T.Scene(),vertices=[],indices=[],weights=[],joints=[],colors=[],palettes=[],parts=[];
 function bone(name,parent,position){const b=new T.Bone();b.name=name;b.position.fromArray(position);(parent?names[parent]:scene).add(b);names[name]=b;bones.push(b);rest.set(name,b.position.clone());return b;}
 bone('root',null,[0,0,0]);bone('pelvis','root',[0,mounted?1.1:.45,0]);bone('spine','pelvis',[0,.14,0]);bone('neck','spine',[0,.12,0]);bone('head','neck',[0,.08,0]);
 for(const side of ['L','R']){const sign=side==='L'?-1:1;bone('arm'+side,'spine',[0,.08,sign*.17]);bone('elbow'+side,'arm'+side,[0,-.17,0]);bone('hand'+side,'elbow'+side,[0,-.16,0]);bone('hip'+side,'pelvis',[0,0,sign*(mounted?.23:.078)]);bone('knee'+side,'hip'+side,[0,mounted?-.352:-.22,0]);bone('ankle'+side,'knee'+side,[0,mounted?-.32:-.20,0]);}
 bone('weapon','handR',[.035,0,0]);bone('offhand','handL',[.02,0,0]);
 if(mounted){bone('horse','root',[0,.55,0]);bone('horseNeck','horse',[.28,.15,0]);bone('horseHead','horseNeck',[.2,.25,0]);bone('tail','horse',[-.48,.02,0]);for(const [leg,x,z]of [['FL',.3,-.14],['FR',.3,.14],['BL',-.32,-.14],['BR',-.32,.14]]){bone(leg,'horse',[x,-.02,z]);bone(leg+'K',leg,[0,-.24,0]);bone(leg+'H',leg+'K',[0,-.23,0]);}}
 scene.updateMatrixWorld(true);const index=n=>bones.indexOf(names[n]);
 function addVertex(x,y,z,palette,part,skin){const id=vertices.length/3;vertices.push(x,y,z);const c=new T.Color(COLORS[palette]);colors.push(c.r,c.g,c.b);palettes.push(palette);parts.push(part);const influence=Array.isArray(skin)?skin:[[skin,1]];let total=influence.reduce((a,v)=>a+v[1],0);for(let i=0;i<4;i++){joints.push(i<influence.length?index(influence[i][0]):0);weights.push(i<influence.length?influence[i][1]/total:0);}return id;}
 function loft(rings,palette,part,skin,n=segments,axis='y'){const start=vertices.length/3;for(const [i,r]of rings.entries())for(let j=0;j<n;j++){const t=j/n*Math.PI*2,rx=r[3],rz=r[4],wave=part===2||part===4?1+.025*Math.sin(j*7+i*13):1;let x=r[0]+Math.cos(t)*rx*wave,y=r[1],z=r[2]+Math.sin(t)*rz*wave;if(axis==='x'){x=r[0];y=r[1]+Math.cos(t)*rx;z=r[2]+Math.sin(t)*rz;}addVertex(x,y,z,palette,part,typeof skin==='function'?skin(r,i):skin);}for(let i=0;i<rings.length-1;i++)for(let j=0;j<n;j++){const a=start+i*n+j,b=start+(i+1)*n+j,c=start+i*n+(j+1)%n,d=start+(i+1)*n+(j+1)%n;indices.push(a,b,c,b,d,c);}for(const [row,flip]of [[0,true],[rings.length-1,false]])for(let j=1;j<n-1;j++)indices.push(start+row*n, start+row*n+(flip?j+1:j),start+row*n+(flip?j:j+1));}
 function oval(cx,cy,cz,rx,ry,rz,palette,part,skin,n=segments){loft(Array.from({length:7},(_,i)=>{const t=-Math.PI/2+i*Math.PI/6,s=Math.max(.015,Math.cos(t));return [cx,cy+Math.sin(t)*ry,cz,rx*s,rz*s];}),palette,part,skin,n);}
 const off=mounted?.65:0,Y=y=>y+off,legY=y=>mounted?1.1+(y-.45)*1.6:y;
 loft([[0,Y(.35),0,.085,.125],[0,Y(.44),0,.072,.115],[0,Y(.51),0,.072,.115],[0,Y(.60),0,.091,.14],[0,Y(.66),0,.087,.155],[0,Y(.69),0,.066,.12]],0,0,r=>r[1]-off<.48?'pelvis':'spine');
 loft([[-.045,Y(.32),0,.055,.105],[-.035,Y(.38),0,.07,.13],[-.025,Y(.46),0,.065,.12]],0,0,'pelvis');
 for(const side of ['L','R']){const sign=side==='L'?-1:1,z=sign*(mounted?.23:.078);loft([.045,.09,.18,.22,.25,.32,.42,.45].map(y=>[y<.09?.025:0,legY(y),z,y>.25?.05:.035,y>.25?.055:.04]),1,0,r=>{const y=mounted?.45+(r[1]-1.1)/1.6:r[1];if(y<.07)return 'ankle'+side;if(y<.20)return 'knee'+side;if(y>.28)return 'hip'+side;const t=(y-.2)/.08;return [['hip'+side,t],['knee'+side,1-t]];});
  loft([[.025,legY(.025),z,.065,.048],[.025,legY(.07),z,.065,.047],[0,legY(.16),z,.045,.047]],4,0,'ankle'+side,8);
  const az=sign*.17;loft([.34,.38,.44,.49,.52,.58,.64,.67].map(y=>[0,Y(y),az,y<.4?.031:y>.60?.044:.035,.037]),0,0,r=>{const y=r[1]-off;return y<.38?'hand'+side:y<.49?'elbow'+side:y>.54?'arm'+side:[['arm'+side,(y-.49)/.05],['elbow'+side,1-(y-.49)/.05]];});
  oval(.015,Y(.325),az,.037,.05,.03,2,0,'hand'+side,8);loft([[0,Y(.365),az,.034,.039],[0,Y(.39),az,.034,.04]],6,0,'hand'+side,8);
 }
 loft([[0,Y(.68),0,.035,.04],[0,Y(.735),0,.035,.04]],2,0,'neck');
 loft([[.005,Y(.728),0,.036,.041],[.02,Y(.75),0,.058,.058],[.018,Y(.80),0,.070,.063],[0,Y(.855),0,.065,.062],[-.009,Y(.88),0,.037,.043]],2,0,'head',segments+2);
 loft([[.057,Y(.782),0,.007,.012],[.078,Y(.793),0,.012,.010],[.069,Y(.822),0,.006,.007]],2,0,'head',8);oval(.062,Y(.765),0,.004,.003,.018,7,0,'head',6);for(const side of [-1,1])oval(.062,Y(.829),side*.028,.008,.004,.017,7,0,'head',6);oval(.071,Y(.819),-.029,.005,.004,.011,12,0,'head',6);oval(.071,Y(.819),.029,.005,.004,.011,12,0,'head',6);for(const side of [-1,1])oval(-.005,Y(.79),side*.063,.018,.027,.013,2,0,'head',6);
 loft([[-.012,Y(.833),0,.059,.062],[-.012,Y(.871),0,.051,.058],[-.012,Y(.885),0,.02,.03]],7,0,'head');
 loft([[0,Y(.675),0,.043,.051],[0,Y(.728),0,.044,.051]],6,0,'neck',12);
 // Crossbelts are fitted surface ribbons, not floating cubes.
 for(const side of [-1,1]){const base=vertices.length/3;for(let i=0;i<=6;i++){const t=i/6,y=.43+t*.24,z=side*(-.1+t*.23);for(const w of [-.013,.013])addVertex(.086+(y<.52?-.006:0),Y(y),z+w,3,0,y<.49?'pelvis':'spine');}for(let i=0;i<6;i++){const k=base+i*2;indices.push(k,k+2,k+1,k+1,k+2,k+3);}}
 for(const y of [.47,.52,.57,.62])oval(.094,Y(y),0,.007,.009,.009,5,0,y<.5?'pelvis':'spine',6);
 loft([[-.108,Y(.43),0,.035,.08],[-.108,Y(.58),0,.04,.095],[-.108,Y(.64),0,.025,.07]],8,14,'spine',8);
 // Complete modular headgear. Runtime removes unused parts from the index buffer.
 loft([[0,Y(.885),0,.11,.11],[0,Y(.901),0,.12,.115],[0,Y(.925),0,.084,.085],[0,Y(1.085),0,.105,.105]],4,1,'head');
 loft([[0,Y(.885),0,.105,.11],[0,Y(.94),0,.11,.11],[0,Y(1.15),0,.09,.10],[0,Y(1.18),0,.05,.06]],4,2,'head');
 oval(0,Y(.93),0,.105,.09,.105,5,3,'head');loft([[-.025,Y(.96),0,.03,.10],[-.025,Y(1.08),0,.02,.085]],4,3,'head',8);
 loft([[0,Y(.89),0,.105,.105],[0,Y(1.065),0,.1,.1],[0,Y(1.09),0,.06,.07]],4,4,'head');
 loft([[0,Y(.89),0,.10,.10],[0,Y(1.025),0,.085,.085]],4,5,'head');loft([[0,Y(1.02),0,.145,.145],[0,Y(1.05),0,.145,.145]],6,5,'head',4);
 loft([[0,Y(.89),0,.09,.20],[0,Y(.96),0,.055,.20],[0,Y(1.06),0,.025,.075]],4,6,'head',8);
 for(const part of [1,2,3,4,5,6]){oval(.108,Y(part===2?1.0:.98),0,.008,.034,.025,5,part,'head',6);oval(0,Y(part===2?1.2:1.11),0,.019,.06,.019,6,part,'head',6);}
 // Weapons are bound to named hand attachment bones.
 const handY=Y(.34),handZ=.17;loft([[.035,handY-.02,handZ,.024,.022],[.035,handY+.20,handZ,.022,.018],[.035,handY+.50,handZ,.012,.012]],8,7,'weapon',8);loft([[.035,handY+.16,handZ-.015,.012,.012],[.035,handY+.70,handZ-.015,.012,.012]],10,7,'weapon',8);loft([[.035,handY+.69,handZ-.015,.008,.008],[.035,handY+.88,handZ-.015,.001,.001]],10,7,'weapon',4);
 loft([[.035,handY-.06,handZ,.018,.018],[.035,handY+.07,handZ,.018,.018]],8,8,'weapon',6);loft([[.035,handY+.07,handZ,.016,.009],[.10,handY+.62,handZ,.008,.004],[.12,handY+.7,handZ,.001,.001]],10,8,'weapon',6);
 loft([[.035,handY-.35,handZ,.012,.012],[.035,handY+1.45,handZ,.012,.012]],8,9,'weapon',6);loft([[.035,handY+1.45,handZ,.022,.022],[.035,handY+1.65,handZ,.001,.001]],10,9,'weapon',6);
 oval(.02,Y(.34),.17,.034,.034,.034,12,15,'handR',8);
 loft([[.035,Y(.34),.17,.012,.012],[.035,Y(1.25),.17,.012,.012]],8,13,'weapon',6);
 loft([[.02,Y(.45),0,.085,.123],[.02,Y(.58),0,.102,.148],[.02,Y(.66),0,.09,.14]],10,10,'spine');
 loft([[.04,Y(.32),-.17,.11,.11],[.04,Y(.48),-.17,.11,.11]],5,11,'offhand',12);
 loft([[0,Y(.32),-.17,.012,.012],[0,Y(1.85),-.17,.012,.012]],8,12,'offhand',6);
 if(mounted){
  loft([[-.5,.57,0,.04,.06],[-.39,.58,0,.22,.17],[-.1,.57,0,.26,.2],[.18,.59,0,.25,.18],[.35,.66,0,.17,.14]],9,16,'horse',segments,'x');
  loft([[.25,.65,0,.15,.13],[.32,.81,0,.13,.11],[.44,.99,0,.10,.09],[.48,1.10,0,.075,.07]],9,16,'horseNeck');
  loft([[.45,1.05,0,.1,.085],[.57,1.04,0,.11,.08],[.75,.96,0,.07,.055],[.81,.95,0,.05,.045]],9,16,'horseHead',segments,'x');
  for(const side of [-1,1]){oval(.57,1.1,side*.078,.017,.019,.009,12,16,'horseHead',6);oval(.77,.98,side*.047,.022,.016,.008,12,16,'horseHead',6);loft([[.48,1.1,side*.05,.026,.022],[.46,1.25,side*.06,.004,.006]],9,16,'horseHead',6);}
  for(const [leg,x,z]of [['FL',.3,-.14],['FR',.3,.14],['BL',-.32,-.14],['BR',-.32,.14]]){loft([[x,.035,z,.045,.04],[x,.13,z,.025,.025],[x,.29,z,.032,.03],[x,.47,z,.056,.048],[x,.59,z,.07,.07]],9,16,r=>r[1]<.08?leg+'H':r[1]<.3?leg+'K':leg,8);loft([[x,.015,z,.055,.047],[x,.07,z,.05,.043]],4,16,leg+'H',8);}
  loft([[-.48,.59,0,.045,.05],[-.62,.39,0,.055,.05],[-.66,.14,0,.025,.025]],7,16,'tail',8);
  loft([[-.15,.77,0,.09,.23],[0,.84,0,.12,.23],[.16,.78,0,.08,.22]],4,16,'horse',8,'x');
 }
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(vertices,3));g.setAttribute('color',new T.Float32BufferAttribute(colors,3));g.setAttribute('skinIndex',new T.Uint16BufferAttribute(joints,4));g.setAttribute('skinWeight',new T.Float32BufferAttribute(weights,4));g.setAttribute('_palette',new T.Float32BufferAttribute(palettes,1));g.setAttribute('_part',new T.Float32BufferAttribute(parts,1));g.setIndex(indices);g.computeVertexNormals();
 const mesh=new T.SkinnedMesh(g,new T.MeshStandardMaterial({vertexColors:true,roughness:.85,metalness:.06}));mesh.name=mounted?'SerendipityMountedRig':'SerendipityInfantryRig';scene.add(mesh);scene.updateMatrixWorld(true);mesh.bind(new T.Skeleton(bones));mesh.userData={author:'Original Serendipity authored surface mesh',forward:'+X',nativeMarchSpeed:.48,attachments:['weapon','offhand'],modularParts:true};
 const clips=(mounted?CLIPS:[...CLIPS,...FOOT_CLIPS]).map(name=>{const duration=DURATIONS[name],tracks=[],frames=32,samples=new Map(bones.map(b=>[b.name,{q:[],p:[]}]));for(let f=0;f<=frames;f++){const t=f/frames;for(const b of bones){b.quaternion.identity();b.position.copy(rest.get(b.name));}const q=(n,x=0,y=0,z=0)=>names[n]?.quaternion.setFromEuler(new T.Euler(x,y,z));const moving=['march','run','charge','retreat','rout','reform','walk','trot','canter','gallop','crew_push','abandon'].includes(name),fast=['run','charge','rout','gallop','abandon'].includes(name),phase=t*Math.PI*2;
  if(moving&&!mounted){names.pelvis.position.y=.415+(fast?-.02:0)+Math.cos(phase*2)*.008;for(const [side,offset]of [['L',0],['R',.5]]){const p=(t+offset)%1,stance=p<.6,x=stance?.14-p/.6*.28:-.14+(p-.6)/.4*.28,lift=stance?0:Math.sin((p-.6)/.4*Math.PI)*(fast?.11:.065),down=.385-lift,d=Math.min(.419,Math.hypot(x,down)),theta=Math.atan2(x,down)+Math.acos(T.MathUtils.clamp((.22**2+d*d-.2**2)/(2*.22*d),-1,1)),knee=-Math.acos(T.MathUtils.clamp((d*d-.22**2-.2**2)/(2*.22*.2),-1,1));q('hip'+side,0,0,theta);q('knee'+side,0,0,knee);q('ankle'+side,0,0,-theta-knee);q('arm'+side,0,0,Math.sin(phase+offset*Math.PI*2)*.27);}q('spine',0,0,fast?-.15:-.035);}
  if(mounted){q('hipL',-.18,0,.28);q('hipR',.18,0,.28);q('kneeL',0,0,-.55);q('kneeR',0,0,-.55);if(moving)for(const [leg,offset]of [['FL',0],['FR',.5],['BL',.5],['BR',0]]){const p=phase+offset*Math.PI*2;q(leg,0,0,Math.sin(p)*(fast?.65:.38));q(leg+'K',0,0,-Math.max(0,Math.cos(p))*.8);q(leg+'H',0,0,.2*Math.sin(p));}names.pelvis.position.y+=moving?Math.cos(phase*2)*.018:0;q('horseNeck',0,0,Math.sin(phase)*.025);q('tail',Math.sin(phase)*.1,0,.05);}
  const aiming=['present','aim','fire','reload','kneel','kneel_fire','crouch_fire','crouch_aim','mounted_fire','crew_fire'].includes(name);if(aiming){const raise=name==='present'?Math.min(1,t*1.4):1;q('armR',0,0,.45*raise);q('elbowR',0,0,1.55*raise);q('armL',-.9*raise,0,.65*raise);q('elbowL',-.25*raise,0,1.1*raise);q('weapon',0,0,(-Math.PI/2-2)*raise);q('head',0,0,.05);}
  const solve=(side,target)=>{const shoulder=new T.Vector3(0,Y(.67),side==='L'?-.17:.17),dir=target.clone().sub(shoulder),d=Math.min(.329,dir.length());dir.normalize();const pole=new T.Vector3(0,-1,0).addScaledVector(dir,dir.y).normalize(),along=(.17*.17-.16*.16+d*d)/(2*d),h=Math.sqrt(Math.max(0,.17*.17-along*along)),elbow=shoulder.clone().addScaledVector(dir,along).addScaledVector(pole,h),upper=new T.Quaternion().setFromUnitVectors(new T.Vector3(0,-1,0),elbow.clone().sub(shoulder).normalize()),lowerWorld=new T.Quaternion().setFromUnitVectors(new T.Vector3(0,-1,0),target.clone().sub(elbow).normalize());names['arm'+side].quaternion.copy(upper);names['elbow'+side].quaternion.copy(upper.clone().invert().multiply(lowerWorld));return lowerWorld;};
  if(aiming&&name!=='reload'){const right=solve('R',new T.Vector3(.12,Y(.61),0));solve('L',new T.Vector3(.26,Y(.62),0));names.weapon.position.set(0,0,0);names.weapon.quaternion.copy(right.clone().invert().multiply(new T.Quaternion().setFromEuler(new T.Euler(0,0,-Math.PI/2))));
  }
  if(['fire','kneel_fire','crouch_fire','mounted_fire','crew_fire'].includes(name)){const kick=Math.max(0,1-t*6);q('spine',0,0,.10*kick);names.weapon.position.x-=kick*.025;}
  if(name==='reload'){
   // Cartridge to mouth, prime, load/ram, replace ramrod, then present. Smooth IK keeps the supporting hand on the stock.
   const keyframes=[[0,.12,.61,0,-Math.PI/2],[.12,.11,.77,.08,0],[.28,.19,.49,.06,0],[.44,.21,.84,.02,0],[.54,.21,.60,.02,0],[.65,.21,.84,.02,0],[.75,.21,.60,.02,0],[.85,.20,.46,.02,-.25],[1,.12,.61,0,-Math.PI/2]];
   const i=Math.max(0,keyframes.findIndex((k,j)=>j<keyframes.length-1&&t>=k[0]&&t<=keyframes[j+1][0])),a=keyframes[i],b=keyframes[i+1],f=T.MathUtils.smoothstep(t,a[0],b[0]),end=t>.85?T.MathUtils.smoothstep(t,.85,1):t<.12?1-T.MathUtils.smoothstep(t,0,.12):0;
   solve('R',new T.Vector3(T.MathUtils.lerp(a[1],b[1],f),Y(T.MathUtils.lerp(a[2],b[2],f)),T.MathUtils.lerp(a[3],b[3],f)));
   solve('L',new T.Vector3(T.MathUtils.lerp(.18,.26,end),Y(T.MathUtils.lerp(.48,.62,end)),0));
   scene.updateMatrixWorld(true);const desired=new T.Vector3(T.MathUtils.lerp(.18,.12,end),Y(T.MathUtils.lerp(.12,.61,end)),0);names.weapon.position.copy(names.handR.worldToLocal(desired));names.weapon.quaternion.copy(names.handR.getWorldQuaternion(new T.Quaternion()).invert().multiply(new T.Quaternion().setFromEuler(new T.Euler(0,0,T.MathUtils.lerp(a[4],b[4],f)))));
  }
  if(['melee','mounted_sword','mounted_lance','charge'].includes(name)){q('armR',0,0,1.2+Math.sin(phase)*.55);q('elbowR',0,0,.4+Math.max(0,Math.sin(phase))*.6);q('weapon',0,0,name==='mounted_lance'?-.4:-1.4+Math.sin(phase)*.5);q('spine',0,Math.sin(phase)*.12,-.08);}
  if(mounted&&name==='mounted_lance'){
   const extension=Math.sin(t*Math.PI)**2;
   const right=solve('R',new T.Vector3(.12+extension*.10,Y(.59),.035));
   names.weapon.position.set(0,0,0);
   names.weapon.quaternion.copy(right.invert().multiply(new T.Quaternion().setFromEuler(new T.Euler(0,0,-Math.PI/2))));
   solve('L',new T.Vector3(-.09,Y(.55),-.1));
  }
  if(name==='throw'){q('armR',0,0,t<.4?-1.1:1.7);q('elbowR',0,0,t<.4?1.4:.2);q('spine',0,0,t<.4?.1:-.15);q('weapon',0,0,.2);}
  if(!mounted&&['melee','charge','butt_strike','parry','bayonet_ready'].includes(name)){
   // Keep both grips on the same shaft through extension, rotation and recovery.
   const strike=Math.sin(Math.PI*Math.min(1,t/.68))**2;
   const block=name==='parry',butt=name==='butt_strike',thrust=name==='melee';
   const roll=block?-.48:butt?-1.7-strike*1.35:-1.34-(thrust?.22*strike:0);
   const grip=new T.Vector3((butt?.10:thrust?.04:.08)+(thrust?.095*strike:butt?.035*strike:0),Y(block?.63:.52),.035);
   const rotation=new T.Quaternion().setFromEuler(new T.Euler(0,block?.32:0,roll));
   const left=grip.clone().add(new T.Vector3(0,.16,0).applyQuaternion(rotation));
   solve('L',left);const right=solve('R',grip);
   names.weapon.position.set(0,0,0);names.weapon.quaternion.copy(right.invert().multiply(rotation));
   if(thrust||butt)names.pelvis.position.x+=strike*.09;
   if(!['charge'].includes(name)){q('hipL',0,0,.23);q('kneeL',0,0,-.4);q('hipR',0,0,-.15);}
  }
  if(['crouch_fire','crouch_aim'].includes(name)){names.pelvis.position.y-=.09;q('hipL',0,0,.63);q('kneeL',0,0,-1.12);q('hipR',0,0,.5);q('kneeR',0,0,-1.05);}
  if(name==='kneel'||name==='kneel_fire'){names.pelvis.position.y-=.18;q('hipL',0,0,1.1);q('kneeL',0,0,-1.8);q('hipR',0,0,-.6);q('kneeR',0,0,-1.7);}
  if(name==='turn_left'||name==='turn_right')q('spine',0,(name==='turn_left'?1:-1)*.2*Math.sin(Math.PI*t),0);
  if(name==='hit')q('spine',0,0,.3*Math.sin(t*Math.PI));
  if(name==='death'){q('root',0,0,Math.min(1,t*1.5)*1.45);names.root.position.y+=Math.min(1,t*1.5)*.09;q('hipL',0,0,-.6*t);q('kneeL',0,0,.9*t);q('armR',0,0,.6*t);}
  if(name==='crew_load'||name==='crew_ram'){const reach=name==='crew_ram'?.035*Math.sin(phase):0,right=solve('R',new T.Vector3(.16+reach,Y(.52),.07));solve('L',new T.Vector3(.28+reach,Y(.52),.02));names.weapon.position.set(0,0,0);names.weapon.quaternion.copy(right.clone().invert().multiply(new T.Quaternion().setFromEuler(new T.Euler(0,0,-Math.PI/2))));}
  if(name==='idle'){q('spine',0,0,Math.sin(phase)*.012);q('head',0,Math.sin(phase)*.035,0);}
  for(const b of bones){samples.get(b.name).q.push(...b.quaternion.toArray());samples.get(b.name).p.push(...b.position.toArray());}
 }
 const times=Array.from({length:frames+1},(_,i)=>i/frames*duration);for(const b of bones){const data=samples.get(b.name);tracks.push(new T.QuaternionKeyframeTrack(b.name+'.quaternion',times,data.q),new T.VectorKeyframeTrack(b.name+'.position',times,data.p));}const clip=new T.AnimationClip(name,duration,tracks);clip.optimize();return clip;});
 for(const b of bones){b.quaternion.identity();b.position.copy(rest.get(b.name));}scene.updateMatrixWorld(true);return {scene,mesh,clips,bones};
}
