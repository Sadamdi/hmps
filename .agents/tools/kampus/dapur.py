# Bahan, cahaya, render, dan garis tepi untuk elemen kampus berlatar transparan.
import math, os, warnings
import bpy, numpy as np
from mathutils import Vector
import bentuk as B
warnings.filterwarnings('ignore', category=DeprecationWarning)


def rgb(h): return [((c / 12.92) if c <= .04045 else ((c + .055) / 1.055) ** 2.4) for c in (int(h[i:i + 2], 16) / 255 for i in (1, 3, 5))]


def hash_kecil(s): return sum((i + 7) * 31 * ord(c) for i, c in enumerate(s))


def buat_bahan(nama, d, MALAM):
    m = bpy.data.materials.get(nama) or bpy.data.materials.new(nama); m.use_nodes = True; T = m.node_tree; T.nodes.clear(); N, L = T.nodes.new, T.links.new
    w = rgb(d['malam'] if MALAM and d['malam'] else d['siang']); keluar = N('ShaderNodeOutputMaterial'); aov = N('ShaderNodeOutputAOV'); aov.aov_name = 'id'
    acak = (hash_kecil(nama) % 97) / 97; aov.inputs['Color'].default_value = (*(rgb(d['siang'])[:2]), acak, 1); warna = N('ShaderNodeRGB'); warna.outputs[0].default_value = (*w, 1); sumber = warna.outputs[0]; derau = None
    if d['petak']:
        g = N('ShaderNodeNewGeometry'); a = N('ShaderNodeVectorMath'); a.operation = 'MULTIPLY_ADD'; L(g.outputs['Normal'], a.inputs[0]); a.inputs[1].default_value = (-.06,) * 3; L(g.outputs['Position'], a.inputs[2]); s = N('ShaderNodeVectorMath'); s.operation = 'SNAP'; L(a.outputs[0], s.inputs[0]); s.inputs[1].default_value = (d['petak'],) * 3
        n = N('ShaderNodeTexWhiteNoise'); n.noise_dimensions = '3D'; L(s.outputs[0], n.inputs[0]); derau = n.outputs[0]; r = N('ShaderNodeMapRange'); L(derau, r.inputs[0]); r.inputs[3].default_value, r.inputs[4].default_value = 1 - d['ragam'] * 1.3, 1 + d['ragam']; k = N('ShaderNodeVectorMath'); k.operation = 'SCALE'; L(sumber, k.inputs[0]); L(r.outputs[0], k.inputs['Scale']); sumber = k.outputs[0]
    if d['rata'] and not (MALAM and d['nyala']): e = N('ShaderNodeEmission'); L(sumber, e.inputs[0]); L(e.outputs[0], keluar.inputs[0]); return
    p = N('ShaderNodeBsdfDiffuse'); L(sumber, p.inputs[0]); hasil = p.outputs[0]
    if MALAM and d['nyala']:
        e = N('ShaderNodeEmission'); e.inputs[0].default_value = (*rgb(d['nyala']), 1); e.inputs[1].default_value = 1.05 if not d['rata'] else 1.5; x = N('ShaderNodeMixShader')
        if derau: c = N('ShaderNodeMath'); c.operation = 'LESS_THAN'; L(derau, c.inputs[0]); c.inputs[1].default_value = .46; L(c.outputs[0], x.inputs[0])
        else: x.inputs[0].default_value = 1
        L(hasil, x.inputs[1]); L(e.outputs[0], x.inputs[2]); hasil = x.outputs[0]
    L(hasil, keluar.inputs[0])



def mulai():
    bpy.ops.wm.read_factory_settings(use_empty=True); S = bpy.context.scene; W = bpy.data.worlds.new('dunia'); S.world = W; W.use_nodes = True; T = W.node_tree; T.nodes.clear(); g = T.nodes.new('ShaderNodeBackground'); o = T.nodes.new('ShaderNodeOutputWorld'); T.links.new(g.outputs[0], o.inputs[0])
    for n, d in B.SEMUA.items(): buat_bahan(n, d, False)
    S.render.engine = 'BLENDER_EEVEE'; S.eevee.taa_render_samples = 32; S.render.film_transparent = True; S.render.resolution_percentage = 100; S.view_settings.view_transform = 'Standard'
    V = S.view_layers[0]; V.use_pass_normal = V.use_pass_z = True; a = V.aovs.add(); a.name = 'id'; a.type = 'COLOR'; F = S.render.image_settings
    try: F.media_type = 'MULTI_LAYER_IMAGE'
    except Exception: pass
    F.file_format = 'OPEN_EXR_MULTILAYER'; F.color_depth = '16'; S.render.use_file_extension = False


def bersihkan():
    for o in list(bpy.context.scene.collection.objects): bpy.data.objects.remove(o, do_unlink=True)
    B.LAMPU.clear()


def cahaya(malam, terang=1, daya=900):
    S = bpy.context.scene; g = next(n for n in S.world.node_tree.nodes if n.type == 'BACKGROUND'); g.inputs[0].default_value = (*rgb('#6A86C6' if malam else '#C6DDF2'), 1); g.inputs[1].default_value = .62 if malam else .8
    for n, d in B.SEMUA.items(): buat_bahan(n, d, malam)
    m = bpy.data.objects.new('matahari', bpy.data.lights.new('matahari', 'SUN')); S.collection.objects.link(m); m.rotation_euler = Vector((.7, .75, -1)).to_track_quat('-Z', 'Y').to_euler(); m.data.energy = (1.15 if malam else 2.7) * terang; m.data.color = rgb('#A9C2F5' if malam else '#FFF3DF'); m.data.angle = .012
    if malam:
        for x, y, z in B.LAMPU: l = bpy.data.objects.new('l', bpy.data.lights.new('l', 'POINT')); l.location = (x, y - .7, z); l.data.energy = daya; l.data.color = rgb('#FFD08A'); l.data.shadow_soft_size = .3; S.collection.objects.link(l)


def foto(keluar, lebar, tinggi, malam, tebal=1):
    """Render, gambar garis tepi, simpan PNG transparan."""
    import OpenImageIO as oiio
    S = bpy.context.scene; S.render.resolution_x, S.render.resolution_y = lebar, tinggi; exr = keluar + '.exr'; S.render.filepath = exr; bpy.ops.render.render(write_still=True)
    i = oiio.ImageInput.open(exr); lapis, k = {}, 0
    while i.seek_subimage(k, 0):
        sp = i.spec(); d = np.asarray(i.read_image(k, 0, 0, sp.nchannels, 'float')).reshape(sp.height, sp.width, -1); awal = sp.get_string_attribute('name') or ''
        for j, c in enumerate(sp.channelnames): lapis[c if '.' in c else f'{awal}.{c}'] = d[..., j]
        k += 1
    i.close(); os.remove(exr)
    ambil = lambda k, h: np.stack([next(v for c, v in lapis.items() if f'.{k}.' in f'.{c}' and c.endswith('.' + x)) for x in h], -1)
    warna, normal, tanda = ambil('Combined', 'RGBA'), ambil('Normal', 'XYZ'), ambil('id', 'RGB'); dalam = np.minimum(next(v for c, v in lapis.items() if 'Depth' in c or c.endswith('.Z') and 'Normal' not in c), 900)
    def beda(a, ax): b = np.zeros(a.shape[:2]); d = np.abs(np.diff(a, axis=ax)); d = d.sum(-1) if d.ndim == 3 else d; b[(slice(0, -1), slice(None)) if ax == 0 else (slice(None), slice(0, -1))] = d; return b
    al = np.clip(warna[..., 3], 0, 1); tepi = np.zeros(al.shape)
    for ax in (0, 1): tepi = np.maximum(tepi, np.maximum.reduce([(beda(normal, ax) > .5) * .5, (beda(tanda, ax) > .03) * .5, np.clip(beda(dalam, ax) / np.maximum(dalam, 1) * 9 - .25, 0, 1) * .9, (beda(al, ax) > .4) * .95]))
    if tebal > 1: t = tepi.copy(); t[1:] = np.maximum(t[1:], tepi[:-1]); t[:, 1:] = np.maximum(t[:, 1:], tepi[:, :-1]); tepi = t
    srgb = lambda x: np.where(x <= .0031308, x * 12.92, 1.055 * np.clip(x, 1e-6, 1) ** (1 / 2.4) - .055); c = srgb(np.clip(warna[..., :3] / np.maximum(al, 1e-3)[..., None], 0, 1)); h = np.array([int(('#081228' if malam else '#1C2C4E')[k:k + 2], 16) / 255 for k in (1, 3, 5)])
    c = c * (1 - tepi[..., None]) + h * tepi[..., None]; a = np.maximum(al, tepi * (tepi > .8)); hasil = np.concatenate([c, a[..., None]], -1); o = oiio.ImageOutput.create(keluar); s = oiio.ImageSpec(lebar, tinggi, 4, 'uint8'); s.attribute('oiio:UnassociatedAlpha', 1); o.open(keluar, s); o.write_image((np.clip(hasil, 0, 1) * 255 + .5).astype(np.uint8)); o.close(); print('SELESAI', keluar, flush=True)
