import {mkdir,writeFile} from 'node:fs/promises';
import {GLTFExporter} from 'three/addons/exporters/GLTFExporter.js';
import {authorProp} from './props-source.mjs';
import {authorModel,CLIPS} from './model-source.mjs';
globalThis.FileReader=class{readAsArrayBuffer(blob){blob.arrayBuffer().then(result=>{this.result=result;this.onloadend?.();});}readAsDataURL(blob){blob.arrayBuffer().then(b=>{this.result='data:application/octet-stream;base64,'+Buffer.from(b).toString('base64');this.onloadend?.();});}};
await mkdir('dist/assets/models',{recursive:true});const manifest={license:'Original Serendipity assets, CC0-1.0 dedication',sources:['scripts/model-source.mjs','scripts/props-source.mjs'],clips:CLIPS,models:[]};
for(const [name,mounted,segments]of [['infantry',false,12],['infantry-low',false,4],['mounted',true,12],['mounted-low',true,4],['artillery',false,16],['artillery-low',false,8],['wagon',false,16],['wagon-low',false,8]]){const {scene,clips,mesh,bones}=(name.startsWith('artillery')||name.startsWith('wagon')?authorProp(name.startsWith('wagon'),segments):authorModel(mounted,segments));const binary=await new GLTFExporter().parseAsync(scene,{binary:true,animations:clips,onlyVisible:false});await writeFile('dist/assets/models/'+name+'.glb',Buffer.from(binary));manifest.models.push({name,bytes:binary.byteLength,vertices:mesh.geometry.attributes.position.count,triangles:mesh.geometry.index.count/3,bones:bones.length});}
await writeFile('dist/assets/models/manifest.json',JSON.stringify(manifest,null,2));console.log(JSON.stringify(manifest.models));
