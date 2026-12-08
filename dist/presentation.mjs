const cache=new WeakMap();
export function stableHTML(element,key,html){if(cache.get(element)===key)return false;element.innerHTML=html;cache.set(element,key);return true;}
export function text(element,value){if(!element)return;const next=String(value);if(element.textContent!==next)element.textContent=next;}
export function shown(element,value){if(!element)return;if(element.hidden===value)element.hidden=!value;}
// A shot has a stable identity across server snapshots and many animation frames.
export function effectKey(effect,time){if(effect.id!=null)return String(effect.id);const life=effect.type==='cannon'?.45:effect.type==='shot'?.2:.85;return `${effect.type}:${Math.round(effect.x*100)}:${Math.round(effect.y*100)}:${Math.round((time+effect.ttl-life)*100)}:${effect.x2??''}:${effect.y2??''}`;}
export class EffectTracker{
 constructor(){this.seen=new Set();this.lastTime=-1;this.lastGeneration=null;}
 reset(){this.seen.clear();this.lastTime=-1;}
 consume(battle){if(battle.time<this.lastTime-.1||battle.generation!==this.lastGeneration){this.reset();this.lastGeneration=battle.generation;}this.lastTime=battle.time;const fresh=[];for(const effect of battle.effects){const key=effectKey(effect,battle.time);if(!this.seen.has(key)){this.seen.add(key);fresh.push({...effect,key});}}if(this.seen.size>4000){const tail=[...this.seen].slice(-2000);this.seen=new Set(tail);}return fresh;}
}
