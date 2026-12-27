// Memadatkan hasil olah.py menjadi props.glb (meshopt): node padat.mjs <folder kerja>/hasil/benda-mentah.glb <props.glb>
// Butuh @gltf-transform/core, extensions, functions, dan meshoptimizer; letaknya di env GLTF (folder yang berisi node_modules).
import {createRequire} from 'node:module';import path from 'node:path';import fs from 'node:fs';import {pathToFileURL} from 'node:url';
const r=createRequire(path.join(path.resolve(process.env.GLTF||'.'),'x.js'));const u=n=>import(pathToFileURL(r.resolve(n)).href);
const {NodeIO}=await u('@gltf-transform/core'),X=await u('@gltf-transform/extensions'),F=await u('@gltf-transform/functions'),{MeshoptEncoder,MeshoptDecoder}=await u('meshoptimizer');
await MeshoptEncoder.ready;await MeshoptDecoder.ready;
const io=new NodeIO().registerExtensions(X.ALL_EXTENSIONS).registerDependencies({'meshopt.encoder':MeshoptEncoder,'meshopt.decoder':MeshoptDecoder});
const d=await io.read(process.argv[2]);await d.transform(F.dedup(),F.weld(),F.prune(),F.meshopt({encoder:MeshoptEncoder,level:'medium'}));
const out=process.argv[3];await io.write(out,d);console.log(fs.statSync(out).size,d.getRoot().getScene?.name,d.getRoot().listNodes().map(n=>n.getName()+':'+n.getScale().map(x=>x.toFixed(3))+'|'+n.getTranslation().map(x=>x.toFixed(2))).join('\n'));
for(const t of d.getRoot().listTextures())console.log(t.getName(),t.getMimeType(),t.getImage().length,t.getSize());
