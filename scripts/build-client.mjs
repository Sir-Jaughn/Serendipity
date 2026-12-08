import {build} from 'esbuild';
import {mkdir,copyFile} from 'node:fs/promises';
await mkdir('dist/vendor',{recursive:true});
await build({stdin:{contents:"export * from 'three'; export { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';",resolveDir:process.cwd()},bundle:true,minify:true,format:'esm',target:'es2020',outfile:'dist/vendor/three.mjs',legalComments:'eof'});
await copyFile('node_modules/three/LICENSE','dist/vendor/THREE-LICENSE.txt');
console.log('Bundled local Three.js renderer. No CDN required.');
