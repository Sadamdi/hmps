# Melihat benda unduhan dari empat arah beserta ukuran dan jumlah segitiganya, sebelum dipakai di olah.py.
# blender -b --factory-startup -P periksa.py -- <folder kerja> <nama> ...
import bpy,sys,os,math,mathutils
_a=sys.argv[sys.argv.index('--')+1:]; D=os.path.abspath(_a[0]); nama=_a[1:]
for n in nama:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    d=f'{D}/mentah/{n}'; f=[x for x in os.listdir(d) if x.endswith(('.glb','.gltf'))][0]
    bpy.ops.import_scene.gltf(filepath=f'{d}/{f}')
    ms=[o for o in bpy.context.scene.objects if o.type=='MESH']
    lo=mathutils.Vector((9e9,)*3);hi=-lo;tri=0
    for o in ms:
        tri+=sum(len(p.vertices)-2 for p in o.data.polygons)
        for c in o.bound_box:
            w=o.matrix_world@mathutils.Vector(c); lo=mathutils.Vector(map(min,lo,w));hi=mathutils.Vector(map(max,hi,w))
    print('##',n,[o.name for o in ms][:8],'tri',tri,'min',[round(x,3) for x in lo],'max',[round(x,3) for x in hi])
    s=bpy.context.scene; c=(lo+hi)/2; r=(hi-lo).length
    cam=bpy.data.objects.new('c',bpy.data.cameras.new('c')); s.collection.objects.link(cam); cam.data.type='ORTHO';cam.data.ortho_scale=r*1.05;cam.data.clip_end=r*20;cam.data.clip_start=r*.01;s.camera=cam
    s.render.engine='BLENDER_WORKBENCH'; s.display.shading.light='STUDIO'; s.display.shading.color_type='TEXTURE' if any(m and m.node_tree and any(x.type=='TEX_IMAGE' for x in m.node_tree.nodes) for o in ms for m in o.data.materials) else 'MATERIAL'
    s.render.resolution_x=s.render.resolution_y=240; s.render.film_transparent=True
    for v,a in (('depan',(0,-1,0)),('kanan',(1,0,0)),('atas',(0,-.001,1)),('serong',(.7,-1,.6))):
        a=mathutils.Vector(a).normalized(); cam.location=c+a*r*3; cam.rotation_euler=(-a).to_track_quat('-Z','Y').to_euler()
        s.render.filepath=f'{D}/lihat/{n}-{v}.png'; bpy.ops.render.render(write_still=True)
