# Merapikan benda unduhan (CC0) untuk dipegang Enco: digabung, diperkecil, diputar, diberi satu bahan, lalu diekspor jadi satu berkas.
# blender -b --factory-startup -P olah.py -- <folder kerja>   berisi mentah/<nama>/<berkas .glb atau .gltf>
import bpy,os,sys,math,mathutils,numpy as np
from mathutils import Matrix,Vector
D=os.path.abspath(sys.argv[sys.argv.index('--')+1]);K=f'{D}/hasil';os.makedirs(K,exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
def ambil(n,buang=None):
    lama=set(bpy.data.objects);d=f'{D}/mentah/{n}';f=[x for x in os.listdir(d) if x.endswith(('.glb','.gltf'))][0]
    bpy.ops.import_scene.gltf(filepath=f'{d}/{f}',merge_vertices=True);baru=[o for o in bpy.data.objects if o not in lama]
    ms=[o for o in baru if o.type=='MESH' and not (buang and buang(o.name))]
    for o in ms:
        o.data=o.data.copy();o.data.transform(o.matrix_world);o.parent=None;o.matrix_world=Matrix()
    for o in baru:
        if o not in ms: bpy.data.objects.remove(o)
    bpy.ops.object.select_all(action='DESELECT')
    for o in ms:o.select_set(True)
    bpy.context.view_layer.objects.active=ms[0]
    if len(ms)>1:bpy.ops.object.join()
    return bpy.context.view_layer.objects.active
def titik(o):
    a=np.empty(len(o.data.vertices)*3);o.data.vertices.foreach_get('co',a);return a.reshape(-1,3)
def jadi(o,nama,tri,skala,pusat,putar=Matrix(),tex=256,kasar=.6,logam=0):
    o.data.transform(Matrix.Scale(skala,4)@putar@Matrix.Translation(-Vector(pusat)));o.name=o.data.name=nama
    n=sum(len(p.vertices)-2 for p in o.data.polygons)
    if n>tri:
        m=o.modifiers.new('d','DECIMATE');m.ratio=tri/n
        bpy.context.view_layer.objects.active=o;bpy.ops.object.modifier_apply(modifier='d')
    o.data.shade_smooth()
    for m in list(o.data.materials):
        if not m or not m.node_tree: continue
        nt=m.node_tree;b=next(x for x in nt.nodes if x.type=='BSDF_PRINCIPLED');s=b.inputs['Base Color'];img=None
        if s.is_linked:
            q=[s.links[0].from_node]
            while q:
                x=q.pop()
                if x.type=='TEX_IMAGE':img=x.image;break
                for i in x.inputs:
                    for l in i.links:q.append(l.from_node)
        warna=tuple(s.default_value)
        nt.nodes.clear();b=nt.nodes.new('ShaderNodeBsdfPrincipled');u=nt.nodes.new('ShaderNodeOutputMaterial');nt.links.new(b.outputs[0],u.inputs[0]);b.inputs['Roughness'].default_value=kasar;b.inputs['Metallic'].default_value=logam;m.name=nama
        if img:
            img.scale(tex,tex)
            if nama=='bantal':
                a=np.empty(tex*tex*4,np.float32);img.pixels.foreach_get(a);a=a.reshape(-1,4);l=a[:,:3]@np.array([.3,.59,.11],np.float32);l=np.clip((l-l.min())/(np.percentile(l,98)-l.min()),0,1)[:,None]
                a[:,:3]=np.array([.05,.20,.42])*(1-l)+np.array([.72,.88,.98])*l;img.pixels.foreach_set(a.ravel().astype(np.float32))
            img.update();img.pack();img.name=nama;t=nt.nodes.new('ShaderNodeTexImage');t.image=img;nt.links.new(t.outputs[0],b.inputs['Base Color'])
        else:b.inputs['Base Color'].default_value=warna
    p=titik(o);print('##',nama,sum(len(x.vertices)-2 for x in o.data.polygons),p.min(0).round(3),p.max(0).round(3))
Rz=lambda d:Matrix.Rotation(math.radians(d),4,'Z');Rx=lambda d:Matrix.Rotation(math.radians(d),4,'X')
o=ambil('Camera_01',lambda n:'strap' in n);p=titik(o);tepi=p[(p[:,0]<p[:,0].min()+.02)|(p[:,0]>p[:,0].max()-.02)]
jadi(o,'kamera',1900,.64/np.ptp(p[:,0]),[(p[:,0].min()+p[:,0].max())/2,(tepi[:,1].min()+tepi[:,1].max())/2,(p[:,2].min()+p[:,2].max())/2],tex=512,kasar=.42)
o=ambil('Megaphone_01');jadi(o,'megafon',2000,.80/.371,[0,0,0],Rz(90),tex=512,kasar=.45)
o=ambil('magnifying_glass_01');p=titik(o);R=np.ptp(p[:,0])/2;zc=p[:,2].max()-R
import bmesh
bm=bmesh.new();bm.from_mesh(o.data);h=[f for f in bm.faces if math.hypot(f.calc_center_median().x,f.calc_center_median().z-zc)<R*.80];print('lensa',len(h),'R',R*3.5);bmesh.ops.delete(bm,geom=h,context='FACES');bm.to_mesh(o.data);bm.free()
jadi(o,'kaca',900,3.5,[0,0,zc],kasar=.35)
o=ambil('cardboard_box_01');p=titik(o);jadi(o,'kardus',1100,.95/np.ptp(p[:,1]),(p.min(0)+p.max(0))/2,Rz(90),tex=512,kasar=.9)
o=ambil('throw_pillows_01',lambda n:'02' in n);p=titik(o);c=p.mean(0);w,v=np.linalg.eigh(np.cov((p-c).T));tipis=Vector(v[:,0]);q=tipis.rotation_difference(Vector((0,-1,0))).to_matrix();pp=(p-c)@np.array(q).T
def luas(a):
    x=pp[:,0]*math.cos(a)-pp[:,2]*math.sin(a);z=pp[:,0]*math.sin(a)+pp[:,2]*math.cos(a);return np.ptp(x)*np.ptp(z)
a=min(np.linspace(0,math.pi/2,90),key=luas);R2=Matrix.Rotation(-a,4,'Y')@q.to_4x4()
jadi(o,'bantal',1000,.92/math.sqrt(luas(a)),c,R2,kasar=.95)
o=ambil('JEDMpG0UIR');p=titik(o);jadi(o,'buku',9999,.98/np.ptp(p[:,0]),(p.min(0)+p.max(0))/2,Rx(-90),kasar=.85)
bpy.ops.object.select_all(action='SELECT')
bpy.ops.export_scene.gltf(filepath=f'{K}/benda-mentah.glb',export_format='GLB',use_selection=True,export_image_format='WEBP',export_image_quality=80,export_yup=True,export_animations=False,export_tangents=False)
print('## ukuran',os.path.getsize(f'{K}/benda-mentah.glb'))
