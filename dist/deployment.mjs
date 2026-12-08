import {FIELD,deploymentBounds,CLASSES} from './data.mjs';
import {formationLayout} from './fieldmath.mjs';
export function deploymentRect(team,battle){const z=battle?.deploymentZones?.find(z=>z.team===team);return z?{minX:z.x-z.width/2,maxX:z.x+z.width/2,minY:z.y-z.height/2,maxY:z.y+z.height/2}:deploymentBounds(team);}
export function formationExtents(u){
 const points=CLASSES[u.kind].category==='support'?u.kind==='ammo'||u.kind==='medical'?[{x:-1,z:-.7},{x:1,z:.7}]:[{x:-1,z:-6.2},{x:1,z:6.2}]:formationLayout(u),a=u.angle??0,c=Math.cos(a),s=Math.sin(a);
 const world=points.map(p=>({x:c*p.x-s*p.z,y:s*p.x+c*p.z}));return {minX:Math.min(...world.map(p=>p.x))-.2,maxX:Math.max(...world.map(p=>p.x))+.2,minY:Math.min(...world.map(p=>p.y))-.2,maxY:Math.max(...world.map(p=>p.y))+.2};
}
export function validDeployment(u,point,team,battle,{gm=false}={}){const b=gm?{minX:0,maxX:FIELD.width,minY:0,maxY:FIELD.height}:deploymentRect(team,battle),f=formationExtents(u);return Number.isFinite(point.x)&&Number.isFinite(point.y)&&point.x+f.minX>=b.minX&&point.x+f.maxX<=b.maxX&&point.y+f.minY>=b.minY&&point.y+f.maxY<=b.maxY;}
