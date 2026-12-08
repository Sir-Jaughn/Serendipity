import {readdir} from 'node:fs/promises';import {spawnSync} from 'node:child_process';
for(const folder of ['.','dist','scripts'])for(const entry of await readdir(folder,{withFileTypes:true}))if(entry.isFile()&&entry.name.endsWith('.mjs')){const result=spawnSync(process.execPath,['--check',folder+'/'+entry.name],{stdio:'inherit'});if(result.status)process.exit(result.status);}
console.log('All application, server and authoring modules passed syntax checks.');
