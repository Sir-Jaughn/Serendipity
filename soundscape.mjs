// Licensed, local sample bank. No runtime CDN, external requests or per-soldier audio nodes.
export const SOUND_FILES=Object.freeze({musket:['musket-1','musket-2','musket-3'],cannon:['cannon-1','cannon-2'],impact:['impact']});
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
export function acousticPosition(source,view){
 const dx=source.x-view.x,dz=source.y-view.z,d=Math.hypot(dx,dz,view.elevation??0),yaw=view.yaw??0;
 return {distance:d,gain:d>360?0:1/(1+(d/56)**1.35),pan:clamp((dx*Math.cos(yaw)-dz*Math.sin(yaw))/55,-.95,.95),cutoff:Math.max(650,14500/(1+d/32)),delay:Math.min(.65,d*.002)};
}
export function volleyPlan(effect,unit={}){
 const cannon=effect.type==='cannon',mounted=['carabiner','cuirassier'].includes(unit.kind),loose=unit.kind==='light'||unit.formation==='open';
 const fraction=clamp((unit.hp??120)/(cannon?30:mounted?100:120),.1,1),count=effect.count!=null?(cannon?clamp(Math.floor(effect.count),0,6):Math.min(9,Math.ceil(Math.sqrt(effect.count)))):Math.max(1,Math.round((cannon?6:mounted?3:unit.fireMode==='section'?6:loose?7:12)*fraction));
 const seed=(effect.id??0)+(effect.source??0)*17;
 return Array.from({length:count},(_,i)=>({delay:i*(effect.bits ? .004 : cannon?.145:loose?.083:.018)+((i*13+seed)%11)*.002,rate:(cannon?.92:.97)+((seed+i*7)%13)*.009,sample:(seed+i)% (cannon?2:3),gain:cannon?.42:effect.count!=null?.17+Math.min(.15,Math.log2(effect.count+1)*.023):mounted?.19:loose?.16:.13}));
}
export class SampleBattlefield{
 constructor(context,output,{fetcher=(...args)=>globalThis.fetch(...args),maxVoices=48}={}){this.context=context;this.output=output;this.fetcher=fetcher;this.maxVoices=maxVoices;this.buffers=new Map();this.voices=new Set();this.failed=[];this.ready=false;this.loading=null;this.mix=3;}
 load(){
  return this.loading??=Promise.all(Object.values(SOUND_FILES).flat().map(async name=>{try{const response=await this.fetcher('assets/audio/sfx/'+name+'.mp3');if(!response.ok)throw Error('HTTP '+response.status);const buffer=await this.context.decodeAudioData(await response.arrayBuffer());this.buffers.set(name,buffer);}catch{this.failed.push(name);}})).then(()=>{this.ready=this.buffers.size>0;return this.ready;});
 }
 play(name,{gain=.2,pan=0,cutoff=12000,delay=0,rate=1,priority=0}={}){
  const buffer=this.buffers.get(name);if(!buffer||this.mix<=0||gain<.002)return false;
  if(this.voices.size>=this.maxVoices){const victim=[...this.voices].find(v=>v.priority<priority);if(!victim)return false;victim.source.stop();victim.dispose();}
  const c=this.context,s=c.createBufferSource(),g=c.createGain(),filter=c.createBiquadFilter(),p=c.createStereoPanner(),time=c.currentTime+Math.max(0,delay);
  s.buffer=buffer;s.playbackRate.value=rate;filter.type='lowpass';filter.frequency.value=cutoff;g.gain.value=gain*this.mix;p.pan.value=pan;
  s.connect(filter);filter.connect(g);g.connect(p);p.connect(this.output);
  const voice={source:s,priority,dispose:()=>{s.disconnect();filter.disconnect();g.disconnect();p.disconnect();this.voices.delete(voice);}};s.onended=voice.dispose;this.voices.add(voice);s.start(time);return true;
 }
 shot(effect,view,unit,volume=1){
  const mix=acousticPosition(effect,view);if(!mix.gain)return;const cannon=effect.type==='cannon',files=SOUND_FILES[cannon?'cannon':'musket'];let played=false;
  for(const voice of volleyPlan(effect,unit))played=this.play(files[voice.sample],{...voice,gain:voice.gain*mix.gain*volume,pan:mix.pan,cutoff:mix.cutoff,delay:mix.delay+voice.delay,priority:(cannon?2:1)+Math.floor(mix.gain*4)})||played;
  // Quiet, filtered outdoor reflections follow the main report; no per-voice convolvers.
  if(played)this.play(files[0],{gain:(cannon?.1:.09)*mix.gain*volume,pan:-mix.pan*.65,cutoff:1100,delay:mix.delay+(cannon?.44:.23),rate:.9,priority:0});return played;
 }
 impact(effect,view,volume=1){const mix=acousticPosition(effect,view);return this.play('impact',{...mix,gain:.16*mix.gain*volume,priority:0});}
 stop(){for(const v of [...this.voices]){v.source.stop();v.dispose();}}
 diagnostics(){return {loaded:this.buffers.size,expected:Object.values(SOUND_FILES).flat().length,failed:[...this.failed],voices:this.voices.size,maxVoices:this.maxVoices};}
}
