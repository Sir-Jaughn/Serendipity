import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {startServer} from './server.mjs';
import {RELEASE_VERSION} from './dist/release.mjs';
import {FIELD} from './dist/data.mjs';

test('release identity and multiplayer protocol are verifiable on the deployed health endpoint',async()=>{
 const pkg=JSON.parse(await readFile(new URL('./package.json',import.meta.url),'utf8'));
 const lock=JSON.parse(await readFile(new URL('./package-lock.json',import.meta.url),'utf8'));
 assert.equal(pkg.version,RELEASE_VERSION);assert.equal(lock.version,RELEASE_VERSION);assert.equal(lock.packages[''].version,RELEASE_VERSION);
 assert.equal(FIELD.protocol,10);
 const app=await startServer({host:'127.0.0.1',port:0});
 try{const health=await(await fetch('http://127.0.0.1:'+app.port+'/health')).json();assert.equal(health.version,RELEASE_VERSION);assert.equal(health.field.protocol,10);assert.equal(health.multiplayer,true);}finally{await app.close();}
});
