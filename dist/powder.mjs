import * as T from './vendor/three.mjs';

// One reusable GPU point per discharged barrel. Smoke and the hot core share an origin.
export class PowderLine {
 constructor(scene,capacity=24576){
  this.capacity=capacity;this.total=0;this.cursor=0;
  const geo=new T.BufferGeometry();
  this.xyz=new T.Float32BufferAttribute(new Float32Array(capacity*3),3).setUsage(T.DynamicDrawUsage);
  this.born=new T.Float32BufferAttribute(new Float32Array(capacity).fill(-100),1).setUsage(T.DynamicDrawUsage);
  geo.setAttribute('position',this.xyz);geo.setAttribute('born',this.born);geo.setDrawRange(0,0);
  this.material=new T.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{clock:{value:0},pixels:{value:700},lifetime:{value:4.5},wind:{value:new T.Vector2(.44,.19)}},
   vertexShader:`
    attribute float born;uniform float clock,pixels,lifetime;uniform vec2 wind;
    varying float age,noiseSeed;
    void main(){age=max(0.,clock-born);noiseSeed=fract(sin(float(gl_VertexID)*14.317)*2337.53);
     if(age>lifetime){gl_Position=vec4(2.,2.,2.,1.);gl_PointSize=1.;return;}
     vec3 p=position;p.xz+=wind*age+vec2(noiseSeed-.5,.5-noiseSeed)*age*.16;
     p.y+=age*(.16+noiseSeed*.11);vec4 mv=modelViewMatrix*vec4(p,1.);
     gl_Position=projectionMatrix*mv;gl_PointSize=clamp((.22+sqrt(age)*.79)*pixels/max(1.,-mv.z),2.5,124.);
    }`,
   fragmentShader:`
    uniform float lifetime;varying float age,noiseSeed;
    void main(){vec2 p=gl_PointCoord*2.-1.;float r=length(p);if(r>1.)discard;
     float flash=(1.-smoothstep(.035,.115,age))*(1.-smoothstep(.05,.88,r));
     float cloud=(1.-smoothstep(.09,1.,r+.08*sin(9.*p.y+noiseSeed*12.)*cos(8.*p.x+age)))*(.12+.04*noiseSeed)*(1.-age/lifetime);
     vec3 colour=mix(vec3(.83,.82,.76),mix(vec3(1.,.48,.12),vec3(1.,.98,.81),1.-r),min(1.,flash*2.));
     gl_FragColor=vec4(colour,max(cloud,flash*.98));
    }`});
  this.mesh=new T.Points(geo,this.material);this.mesh.frustumCulled=false;this.mesh.renderOrder=2;scene.add(this.mesh);
 }
 emit(x,y,z,clock){
  const i=this.cursor;this.xyz.setXYZ(i,x,y,z);this.born.setX(i,clock);
  this.cursor=(i+1)%this.capacity;this.total++;
  this.mesh.geometry.setDrawRange(0,Math.min(this.capacity,this.total));
  this.xyz.addUpdateRange(i*3,3);this.born.addUpdateRange(i,1);this.dirty=true;
 }
 update(clock,height,quality,seed=0){
  if(this.dirty){this.xyz.needsUpdate=this.born.needsUpdate=true;this.dirty=false;}
  const bearing=(seed%251)*.025+Math.sin(clock*.015)*.22;
  this.material.uniforms.wind.value.set(.45*Math.cos(bearing),.45*Math.sin(bearing));
  this.material.uniforms.clock.value=clock;this.material.uniforms.pixels.value=height*1.2;
  this.material.uniforms.lifetime.value=quality?5.2:3.2;
 }
 reset(){this.total=this.cursor=0;this.mesh.geometry.setDrawRange(0,0);}
}
