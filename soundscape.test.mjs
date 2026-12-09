import test from 'node:test';
import assert from 'node:assert/strict';
import {SampleBattlefield,acousticPosition,volleyPlan,SOUND_FILES} from './dist/soundscape.mjs';
import {BattleAudio} from './dist/audio.mjs';
import {readFile} from 'node:fs/promises';

function context(){const nodes=[];const param=()=>({value:0});const node=()=>{const n={connect(){},disconnect(){this.disconnected=true;},stop(){this.stopped=true;},start(t){this.time=t;},playbackRate:param(),frequency:param(),gain:param(),pan:param()};nodes.push(n);return n;};return {currentTime:0,nodes,createBufferSource:node,createGain:node,createBiquadFilter:node,createStereoPanner:node,decodeAudioData:async data=>({duration:1,length:data.byteLength})};}
test('Volleys scale by strength; six guns stagger; light infantry fires less uniformly',()=>{
 const effect={id:4,source:8,type:'shot'},line=volleyPlan(effect,{kind:'line',hp:120}),light=volleyPlan(effect,{kind:'light',hp:120}),weak=volleyPlan(effect,{kind:'line',hp:30}),guns=volleyPlan({...effect,type:'cannon'},{kind:'field',hp:30});
 assert.equal(guns.length,6);assert.ok(guns.at(-1).delay>.6);assert.ok(light.at(-1).delay>line.at(-1).delay);assert.ok(weak.length<line.length);assert.ok(new Set(line.map(x=>x.rate)).size>1);assert.deepEqual(line,volleyPlan(effect,{kind:'line',hp:120}));
});
test('Distant fire becomes quieter, darker and delayed; panning follows camera yaw',()=>{
 const near=acousticPosition({x:5,y:0},{x:0,z:0}),far=acousticPosition({x:200,y:0},{x:0,z:0}),rotated=acousticPosition({x:5,y:0},{x:0,z:0,yaw:Math.PI});assert.ok(far.gain<near.gain);assert.ok(far.cutoff<near.cutoff);assert.ok(far.delay>near.delay);assert.ok(rotated.pan<0);assert.equal(acousticPosition({x:400,y:0},{x:0,z:0}).gain,0);
});
test('artillery reports match the ready guns rather than inventing shots from missing crews',()=>{
 for(const count of [0,1,4,6])assert.equal(volleyPlan({type:'cannon',count},{kind:'field',hp:30}).length,count);
 assert.equal(volleyPlan({type:'cannon',count:4},{kind:'field',hp:30})[0].gain,.42);
});
test('Six sample assets load once and a failed request does not break remaining audio',async()=>{
 const c=context();let requests=0;const bank=new SampleBattlefield(c,{}, {fetcher:async url=>{requests++;return {ok:!url.includes('impact'),status:404,arrayBuffer:async()=>new ArrayBuffer(8)};}});await bank.load();await bank.load();assert.equal(requests,6);assert.equal(bank.buffers.size,5);assert.deepEqual(bank.failed,['impact']);assert.ok(bank.ready);
});
test('Voice cap holds under many corps, artillery gets priority, and stop releases all nodes',()=>{
 const c=context(),bank=new SampleBattlefield(c,{}, {maxVoices:4});for(const list of Object.values(SOUND_FILES))for(const n of list)bank.buffers.set(n,{});
 for(let i=0;i<100;i++)bank.play('musket-1',{priority:1});assert.equal(bank.voices.size,4);assert.equal(bank.play('cannon-1',{priority:2}),true);assert.ok([...bank.voices].some(v=>v.priority===2));assert.equal(bank.voices.size,4);bank.stop();assert.equal(bank.voices.size,0);assert.ok(c.nodes.every(n=>n.disconnected));
});
test('nearby volleys displace distant reports within the voice budget',()=>{
 const c=context(),bank=new SampleBattlefield(c,{}, {maxVoices:4});
 for(const list of Object.values(SOUND_FILES))for(const name of list)bank.buffers.set(name,{});
 bank.shot({type:'shot',id:1,count:60,x:250,y:0},{x:0,z:0},{kind:'line'});
 const distant=Math.max(...[...bank.voices].map(v=>v.priority));
 bank.shot({type:'shot',id:2,count:60,x:5,y:0},{x:0,z:0},{kind:'line'});
 assert.equal(bank.voices.size,4);assert.ok([...bank.voices].every(v=>v.priority>distant));
});
test('Gunfire events trigger exactly once across network snapshots and paused audio is stopped',()=>{
 const audio=new BattleAudio({AudioClass:null,ContextClass:null});audio.unlocked=true;audio.context={currentTime:1};let shots=0,stops=0;audio.samples={ready:true,shot(){shots++;return true;},stop(){stops++;},impact(){}};audio.nextMarch=Infinity;const b={generation:1,time:1,phase:'battle',units:[{id:2,kind:'line',hp:120}],effects:[{id:1,type:'shot',source:2,x:0,y:0}]};for(let i=0;i<10;i++)audio.update(b,{x:0,z:0});assert.equal(shots,1);audio.update(b,{x:0,z:0},true);assert.equal(stops,1);audio.update(b,{x:0,z:0},true);assert.equal(stops,1,'deployment previews must not be stopped every frame');audio.setMuted(true);assert.equal(stops,2);
});
test('Every bundled sample is a nonempty MP3 and documented with provenance',async()=>{
 for(const name of Object.values(SOUND_FILES).flat()){const bytes=await readFile(new URL('./dist/assets/audio/sfx/'+name+'.mp3',import.meta.url));assert.ok(bytes.length>2000);assert.equal(bytes.subarray(0,3).toString(),'ID3');}const credits=await readFile(new URL('./dist/assets/audio/sfx/CREDITS.txt',import.meta.url),'utf8');assert.ok(credits.includes('CC0'));assert.ok(credits.includes('rubberduck'));assert.ok(credits.includes('Thimras'));
});
