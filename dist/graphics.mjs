export const PRESETS={
 low:{detail:0,texture:256,animation:12,shadow:0,vegetation:.25,particles:50,resolution:.65,aa:false,distance:350,atmosphere:false,post:false,dof:false},
 medium:{detail:1,texture:512,animation:24,shadow:512,vegetation:.6,particles:120,resolution:.85,aa:true,distance:500,atmosphere:true,post:false,dof:false},
 high:{detail:2,texture:1024,animation:30,shadow:1024,vegetation:1,particles:220,resolution:1,aa:true,distance:700,atmosphere:true,post:true,dof:false},
 ultra:{detail:2,texture:2048,animation:60,shadow:2048,vegetation:1.5,particles:300,resolution:1.2,aa:true,distance:1000,atmosphere:true,post:true,dof:false},
 cinematic:{detail:2,texture:2048,animation:60,shadow:2048,vegetation:2,particles:400,resolution:1.35,aa:true,distance:1200,atmosphere:true,post:true,dof:true}
};
const ranges={detail:[0,2],texture:[256,2048],animation:[8,60],shadow:[0,2048],vegetation:[.1,2],particles:[20,400],resolution:[.5,1.5],distance:[200,1400]};
export function sanitizeGraphics(input={}){const result={...PRESETS.high,adaptive:false};for(const [key,value]of Object.entries(input))if(key in ranges&&Number.isFinite(Number(value)))result[key]=Math.min(ranges[key][1],Math.max(ranges[key][0],Number(value)));else if(typeof result[key]==='boolean'&&typeof value==='boolean')result[key]=value;return result;}
export function readGraphics(storage=globalThis.localStorage){try{const saved=JSON.parse(storage?.getItem('serendipity-graphics-v1')??'null');if(!saved)return {preset:'high',options:sanitizeGraphics(PRESETS.high)};return {preset:PRESETS[saved?.preset]?saved.preset:'custom',options:sanitizeGraphics(saved?.options??PRESETS.high)};}catch{return {preset:'high',options:{...PRESETS.high}};}}
export function writeGraphics(preset,options,storage=globalThis.localStorage){try{storage?.setItem('serendipity-graphics-v1',JSON.stringify({preset,options:sanitizeGraphics(options)}));}catch{}}
// Called on a two-second interval, with hysteresis to avoid resolution oscillation.
export function adaptiveResolution(scale,frameMs){return Math.max(.55,Math.min(1,scale+(frameMs>30?-.1:frameMs<18?.05:0)));}
