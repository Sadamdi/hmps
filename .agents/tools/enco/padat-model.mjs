// Memadatkan model Enco hasil ekspor-model.py: node padat-model.mjs <enco_utuh.glb> <enco.glb>. Lingkungan GLTF sama dengan benda3d/padat.mjs.
// Bentuknya tidak disederhanakan; hanya atribut yang tidak dipakai dibuang dan angkanya dipadatkan.
import {createRequire} from 'node:module';import path from 'node:path';import {pathToFileURL} from 'node:url';
const r=createRequire(path.join(path.resolve(process.env.GLTF||'.'),'x.js'));const u=n=>import(pathToFileURL(r.resolve(n)).href);
const {NodeIO}=await u('@gltf-transform/core'),{ALL_EXTENSIONS}=await u('@gltf-transform/extensions'),{dedup,prune,meshopt}=await u('@gltf-transform/functions'),{MeshoptEncoder,MeshoptDecoder}=await u('meshoptimizer');
await MeshoptEncoder.ready;const io=new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'meshopt.encoder':MeshoptEncoder,'meshopt.decoder':MeshoptDecoder});
const d=await io.read(process.argv[2]);const h=()=>d.getRoot().listMeshes().reduce((a,m)=>a+m.listPrimitives().reduce((b,p)=>b+p.getIndices().getCount()/3,0),0);const a=h();
for(const m of d.getRoot().listMeshes())for(const p of m.listPrimitives()){const n=m.getName();p.setAttribute('COLOR_0',null);if(!/Cube.012/.test(n))for(const s of['TEXCOORD_1','TEXCOORD_2'])p.setAttribute(s,null);if(!/Cube.012|Plane/.test(n))p.setAttribute('TEXCOORD_0',null)}
await d.transform(dedup(),prune({keepAttributes:true,keepLeaves:true}),meshopt({encoder:MeshoptEncoder,level:'high',quantizePosition:14,quantizeNormal:10,quantizeTexcoord:14}));
await io.write(process.argv[3],d);console.log('segitiga',a,'->',h());for(const m of d.getRoot().listMeshes())console.log(m.getName(),m.listPrimitives().map(p=>p.listSemantics().join('+')+' t'+p.listTargets().length+' '+p.getMaterial()?.getName()).join(' | '))
