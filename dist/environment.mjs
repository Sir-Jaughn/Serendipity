// Original, deterministic battlefield dressing. Tactical definitions live in data.mjs.
import * as T from './vendor/three.mjs';
import {FIELD,mapFeatures,riverX,bridgeZ,heightOnMap} from './data.mjs';
export function makeEnvironment(scene,id){
 const features=mapFeatures(id),ground=(x,z)=>heightOnMap(x,z,id),pieces=[];
 const material=(color,extra={})=>new T.MeshStandardMaterial({color,roughness:1,...extra});
 const addBox=(x,y,z,w,h,d,rotation=0)=>{const g=new T.BoxGeometry(w,h,d);g.rotateY(rotation);g.translate(x,y,z);pieces.push(g);};
 function ribbon(points,width,mat,level){const vertices=[],uv=[],indices=[];for(let i=0;i<points.length;i++){const p=points[i],q=points[Math.min(i+1,points.length-1)],r=points[Math.max(0,i-1)],a=Math.atan2(q.z-r.z,q.x-r.x);for(const side of [-1,1]){const x=p.x-Math.sin(a)*width*side/2,z=p.z+Math.cos(a)*width*side/2;vertices.push(x,(level??ground(x,z))+.045,z);uv.push(side===-1?0:1,i*.1);}if(i){const n=i*2;indices.push(n-2,n-1,n,n-1,n+1,n);}}const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(vertices,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(indices);g.computeVertexNormals();const mesh=new T.Mesh(g,mat);mesh.receiveShadow=true;scene.add(mesh);return mesh;}
 // Broad cart road follows the terrain and joins each settlement.
 const road=Array.from({length:161},(_,i)=>{const x=-30+i*(FIELD.width+60)/160;return {x,z:FIELD.height/2+5*Math.sin(x*.035)};});
 ribbon(road,3.5,material('#8b7a58'));
 for(const farm of features.farms){const rows=[],rowGeometries=[],rowMaterial=material('#717047');for(let i=-farm.rx;i<farm.rx;i+=.8)rows.push([{x:farm.x+i,z:farm.y-farm.ry},{x:farm.x+i,z:farm.y+farm.ry}]);for(const row of rows){const mesh=ribbon(row,.5,rowMaterial);rowGeometries.push(mesh.geometry);mesh.removeFromParent();}scene.add(new T.Mesh(T.mergeGeometries(rowGeometries),rowMaterial));rowGeometries.forEach(g=>g.dispose());for(let x=farm.x-farm.rx;x<=farm.x+farm.rx;x+=3){const y=ground(x,farm.y-farm.ry);addBox(x,y+.5,farm.y-farm.ry,.12,1,.12);addBox(x+1.5,y+.55,farm.y-farm.ry,3,.08,.08);}}
 if(features.river){const z=bridgeZ(),x=riverX(z),level=.08;const water=ribbon(Array.from({length:161},(_,i)=>({x:riverX(i*2),z:i*2})),8,material('#567d83',{transparent:true,opacity:.83,roughness:.23,metalness:.18}),level);water.userData.water=true;
  // A low timber bridge leaves a clear passage, with posts outside the carriageway.
  for(let dx=-6;dx<=6;dx+=.55){const bx=x+dx,by=ground(bx,z);addBox(bx,by+.09,z,.52,.16,7);for(const side of [-1,1]){if(Math.round(dx/.55)%3===0)addBox(bx,by+.6,z+side*3.6,.14,1.2,.14);addBox(bx,by+.9,z+side*3.6,.57,.1,.12);}}
 }
 for(const fort of features.forts){for(let i=0;i<3;i++){const x=fort.x+(i-1)*3,z=fort.y,y=ground(x,z);addBox(x,y+.55,z,3.1,1.1,1.8);addBox(x,y+.7,z+.8,3.1,.35,.35);}for(const x of [fort.x-4.5,fort.x+4.5])addBox(x,ground(x,fort.y)+.5,fort.y+2,1.5,1,5);}
 if(pieces.length){const geometry=T.mergeGeometries(pieces);pieces.forEach(g=>g.dispose());const mesh=new T.Mesh(geometry,material('#78654a'));mesh.castShadow=mesh.receiveShadow=true;scene.add(mesh);}
 // Gradient sky is rendered inside a sphere centered on the battlefield.
 const sky=new T.Mesh(new T.SphereGeometry(1800,24,12),new T.ShaderMaterial({side:T.BackSide,depthWrite:false,uniforms:{top:{value:new T.Color('#748eaa')},bottom:{value:new T.Color('#d5d3bd')}},vertexShader:'varying float h;void main(){h=position.y/1800.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_Position.z=gl_Position.w-.00001;}',fragmentShader:'uniform vec3 top,bottom;varying float h;void main(){gl_FragColor=vec4(mix(bottom,top,smoothstep(-.1,.8,h)),1.);}'}));sky.position.set(FIELD.width/2,0,FIELD.height/2);sky.frustumCulled=false;scene.add(sky);
}
