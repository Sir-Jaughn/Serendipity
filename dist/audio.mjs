import {EffectTracker} from './presentation.mjs';
import {SampleBattlefield,acousticPosition} from './soundscape.mjs';
export const spatialMix=acousticPosition;
export function battlefieldMix(context){
 const master=context.createGain(),limiter=context.createDynamicsCompressor();
 limiter.threshold.value=-12;limiter.ratio.value=8;limiter.attack.value=.004;limiter.release.value=.22;
 master.connect(limiter);
 if(context.createWaveShaper){
  const ceiling=context.createWaveShaper();ceiling.curve=Float32Array.from({length:2049},(_,i)=>.94*Math.tanh((i/1024-1)*1.3));
  limiter.connect(ceiling);ceiling.connect(context.destination);
 }else limiter.connect(context.destination);
 return {master,limiter};
}
export class BattleAudio{
 constructor({AudioClass=globalThis.Audio,ContextClass=globalThis.AudioContext??globalThis.webkitAudioContext}={}){
  this.musketVolume=1;this.artilleryVolume=.85;this.ambientVolume=.65;this.samples=null;this.duckUntil=0;this.musicDuck=1;this.ContextClass=ContextClass;this.context=null;this.unlocked=false;this.muted=false;this.musicVolume=.22;this.effectsVolume=.5;this.tracker=new EffectTracker();this.nextMusket=0;this.nextCannon=0;this.nextMarch=0;this.phase=null;
  this.music=AudioClass?new AudioClass('assets/audio/malbrough.mp3'):null;if(this.music){this.music.loop=true;this.music.preload='metadata';this.music.volume=this.musicVolume;this.music.addEventListener?.('error',()=>{this.musicFailed=true;});}
 }
 async unlock(){
  if(!this.context&&this.ContextClass){this.context=new this.ContextClass();Object.assign(this,battlefieldMix(this.context));this.master.gain.value=this.effectsVolume;this.samples=new SampleBattlefield(this.context,this.master);this.samples.load();const n=this.context.sampleRate*2;this.noise=this.context.createBuffer(1,n,this.context.sampleRate);const a=this.noise.getChannelData(0);for(let i=0;i<n;i++)a[i]=Math.random()*2-1;}
  if(this.context?.state==='suspended')await this.context.resume();this.unlocked=true;this.applyVolume();if(!this.muted&&this.music){try{await this.music.play();this.musicBlocked=false;}catch{this.musicBlocked=true;}}if(this.samples)await this.samples.load();
 }
 applyVolume(){if(this.master)this.master.gain.value=this.muted?0:this.effectsVolume;if(this.music){this.music.volume=this.musicVolume*this.musicDuck;this.music.muted=this.muted;}}
 setMusic(value){this.musicVolume=Math.max(0,Math.min(1,Number(value)||0));this.applyVolume();}
 setEffects(value){this.effectsVolume=Math.max(0,Math.min(1,Number(value)||0));this.applyVolume();}
 setMuted(value){this.muted=!!value;if(this.muted)this.samples?.stop();this.applyVolume();if(!this.muted&&this.unlocked)this.unlock();}
 tone(frequency,duration,gain,delay=0,type='sine',pan=0){if(!this.context||this.muted)return;const c=this.context,t=c.currentTime+delay,o=c.createOscillator(),g=c.createGain(),p=c.createStereoPanner();o.type=type;o.frequency.setValueAtTime(frequency,t);o.frequency.exponentialRampToValueAtTime(Math.max(20,frequency*.55),t+duration);g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(Math.max(.0002,gain),t+.008);g.gain.exponentialRampToValueAtTime(.0001,t+duration);p.pan.value=pan;o.connect(g);g.connect(p);p.connect(this.master);o.start(t);o.stop(t+duration+.02);o.onended=()=>{o.disconnect();g.disconnect();p.disconnect();};}
 burst(duration,gain,cutoff,pan=0,delay=0){if(!this.context||!this.noise||this.muted)return;const c=this.context,t=c.currentTime+delay,s=c.createBufferSource(),g=c.createGain(),f=c.createBiquadFilter(),p=c.createStereoPanner();s.buffer=this.noise;f.type='lowpass';f.frequency.setValueAtTime(cutoff,t);f.frequency.exponentialRampToValueAtTime(140,t+duration);g.gain.setValueAtTime(Math.max(.001,gain),t);g.gain.exponentialRampToValueAtTime(.0001,t+duration);p.pan.value=pan;s.connect(f);f.connect(g);g.connect(p);p.connect(this.master);s.start(t,Math.random()*.6);s.stop(t+duration);s.onended=()=>{s.disconnect();g.disconnect();f.disconnect();p.disconnect();};}
 shot(effect,listener,unit){if(!this.unlocked||this.muted||!this.context)return;if(this.samples?.ready){const played=this.samples.shot(effect,listener,unit,effect.type==='cannon'?this.artilleryVolume:this.musketVolume);if(played&&acousticPosition(effect,listener).gain>.18)this.duckUntil=this.context.currentTime+2;return;}if(this.samples&&!this.samples.ready&&!this.samples.failed.length)return;const mix=spatialMix(effect,listener),t=this.context.currentTime;mix.gain*=effect.type==='cannon'?this.artilleryVolume:this.musketVolume;if(!mix.gain)return;if(effect.type==='cannon'){
   if(t<this.nextCannon)return;this.nextCannon=t+.12;this.burst(1.4,.75*mix.gain,1800,mix.pan);this.tone(75,.8,.65*mix.gain,0,'sine',mix.pan);this.burst(.7,.14*mix.gain,600,-mix.pan,.22);
  }else if(effect.type==='shot'){
   if(t<this.nextMusket)return;this.nextMusket=t+.055;for(let i=0;i<3;i++){this.burst(.22,.25*mix.gain,4200,mix.pan,i*.025);this.tone(170,.13,.14*mix.gain,i*.025,'triangle',mix.pan);}
  }
 }
 async preview(type='shot'){
  await this.unlock();if(this.muted)this.setMuted(false);this.shot({type,id:Date.now()%10000,source:0,x:0,y:0,...(type==='shot'?{count:60}:{})},{x:0,z:0,yaw:0},{kind:type==='cannon'?'field':'line',hp:type==='cannon'?30:120});
 }
 acknowledge(order='move'){
  if(!this.unlocked||!this.context||this.muted)return;const now=this.context.currentTime;if(now<(this.nextAck??0))return;this.nextAck=now+1.2;const notes=order==='charge'?[392,523,659,784]:[392,523,523];notes.forEach((n,i)=>this.tone(n,.14,.045,i*.13,'triangle'));
 }
 update(battle,view,paused=false){
  const effects=this.tracker.consume(battle);if(paused&&!this.wasPaused)this.samples?.stop();this.wasPaused=paused;if(!this.unlocked||this.muted||paused)return;
  const target=(this.context?.currentTime??0)<this.duckUntil?.55:1;this.musicDuck+=(target-this.musicDuck)*.07;if(this.music)this.music.volume=this.musicVolume*this.musicDuck;
  for(const e of effects){if(e.type==='shot'||e.type==='cannon')this.shot(e,view,battle.units.find(u=>u.id===e.source));else if(e.type==='impact'||e.type==='explosion')this.samples?.impact(e,view,this.ambientVolume);}
  if(this.context&&battle.phase==='battle'&&this.context.currentTime>=this.nextMarch){const close=battle.units.filter(u=>u.hp>0&&u.moving&&Math.hypot(u.x-view.x,u.y-view.z)<45);if(close.length&&this.ambientVolume>0){this.burst(.09,.035*this.ambientVolume,1800);this.tone(90,.12,.045*this.ambientVolume);if(this.context.currentTime>=(this.nextFife??0)){[784,880,988,880].forEach((n,i)=>this.tone(n,.15,.012*this.ambientVolume,i*.18,'sine'));this.nextFife=this.context.currentTime+12;}const cavalry=close.some(u=>['hussar','lancer','cuirassier','carabiner'].includes(u.kind));this.tone(cavalry?105:155,.055,(cavalry?.045:.025)*this.ambientVolume,0,'triangle');if(cavalry)this.tone(130,.055,.035*this.ambientVolume,.12,'triangle');}this.nextMarch=this.context.currentTime+.35;}
  if(battle.phase==='result'&&this.phase!=='result'){for(let i=0;i<3;i++)this.tone([330,415,495][i],.6,.08,i*.2,'triangle');}this.phase=battle.phase;
 }
}
