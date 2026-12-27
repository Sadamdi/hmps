# Mengekspor Enco dari berkas perancangnya (.blend, tidak ada di repo) menjadi enco_utuh.glb. Berkas aslinya tidak diubah.
# blender -b <maskot.blend> -P ekspor-model.py -- <folder hasil>
import bpy,bmesh,sys
out=sys.argv[-1]
for i in bpy.data.images:
    if i.packed_file:
        n='logo' if 'LOGO' in i.name else 'punggung'
        open(f'{out}/{n}_asli.png','wb').write(i.packed_file.data)
for n in ('cdo_ik','cdo_pole','cdo_eye'):
    o=bpy.data.objects.get(n)
    if o: bpy.data.objects.remove(o)
for o in list(bpy.data.objects):
    if o.type in('LIGHT','CAMERA','EMPTY'): bpy.data.objects.remove(o)
h=bpy.data.objects['head']; m=[x for x in h.modifiers if x.type=='MASK'][0]
print('MASK',m.mode,m.vertex_group,m.invert_vertex_group,m.threshold,m.show_render)
vg=h.vertex_groups.get(m.vertex_group)
if vg and m.show_render:
    bpy.context.view_layer.objects.active=h; bpy.ops.object.mode_set(mode='EDIT')
    bm=bmesh.from_edit_mesh(h.data); d=bm.verts.layers.deform.verify()
    buang=[v for v in bm.verts if (v[d].get(vg.index,0)>m.threshold)==m.invert_vertex_group]
    print('BUANG',len(buang)); bmesh.ops.delete(bm,geom=buang,context='VERTS'); bmesh.update_edit_mesh(h.data); bpy.ops.object.mode_set(mode='OBJECT')
h.modifiers.remove(m)
s=bpy.data.objects['shirt']; sm=[x for x in s.modifiers if x.type=='SOLIDIFY'][0]
print('SOLID',sm.thickness,sm.offset)
with bpy.context.temp_override(object=s,active_object=s,selected_objects=[s]): bpy.ops.object.modifier_move_to_index(modifier=sm.name,index=0); bpy.ops.object.modifier_apply(modifier=sm.name)
# label dada & kancing ikut baju
arm=bpy.data.objects['metarig']; arm.data.pose_position='REST'
print('VIEW',bpy.context.scene.view_settings.view_transform,bpy.context.scene.view_settings.look,bpy.context.scene.view_settings.exposure)
for mt in bpy.data.materials:
    if mt.use_nodes:
        for n in mt.node_tree.nodes:
            if n.type=='BSDF_PRINCIPLED': print('MT',mt.name,round(n.inputs['Roughness'].default_value,2),round(n.inputs['Metallic'].default_value,2),round(n.inputs['Specular IOR Level'].default_value,2),round(n.inputs['Subsurface Weight'].default_value,2),round(n.inputs['Sheen Weight'].default_value,2),round(n.inputs['Coat Weight'].default_value,2))
print('KOSONG',{o.name:[bool(x) for x in o.data.materials] for o in bpy.data.objects if o.type=='MESH'})
bpy.ops.export_scene.gltf(filepath=out+'/enco_utuh.glb',export_format='GLB',export_animations=False,export_morph=True,export_morph_normal=True,export_skins=True,export_apply=False,export_yup=True,export_image_format='NONE',export_lights=False,export_cameras=False,export_def_bones=False,export_texcoords=True)
