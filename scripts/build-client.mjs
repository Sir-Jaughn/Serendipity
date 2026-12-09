import {build} from 'esbuild';
import {mkdir,copyFile} from 'node:fs/promises';
await build({entryPoints:['peer-host.mjs'],bundle:true,minify:true,format:'esm',platform:'browser',target:'es2022',outfile:'dist/vendor/peer-host.mjs',legalComments:'eof'});
await mkdir('dist/vendor',{recursive:true});
await build({stdin:{contents:"export * from 'three'; export { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';",resolveDir:process.cwd()},bundle:true,minify:true,format:'esm',target:'es2020',outfile:'dist/vendor/three.mjs',legalComments:'eof'});
await copyFile('node_modules/three/LICENSE','dist/vendor/THREE-LICENSE.txt');
console.log('Bundled local Three.js renderer. No CDN required.');

await build({stdin:{contents: "export { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'; export { OrbitControls } from 'three/addons/controls/OrbitControls.js'; export { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'; export { RenderPass } from 'three/addons/postprocessing/RenderPass.js'; export { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js'; export { OutputPass } from 'three/addons/postprocessing/OutputPass.js'; export { BokehPass } from 'three/addons/postprocessing/BokehPass.js'; export { FXAAShader } from 'three/addons/shaders/FXAAShader.js';",resolveDir:process.cwd()},bundle:true,minify:true,format:'esm',target:'es2020',outfile:'dist/vendor/assets.mjs',plugins:[{name:'shared-three',setup(b){b.onResolve({filter:/^three$/},()=>({path:'./three.mjs',external:true}));}}],legalComments:'eof'});
