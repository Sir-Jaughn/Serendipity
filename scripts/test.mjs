import {readdir} from 'node:fs/promises';import {spawnSync} from 'node:child_process';
for(const args of [['test.mjs'],['--test',...(await readdir('.')).filter(n=>n.endsWith('.test.mjs')).sort()]]){const result=spawnSync(process.execPath,args,{stdio:'inherit'});if(result.status)process.exit(result.status);}
