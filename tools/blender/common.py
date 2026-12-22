"""أدوات مشتركة لبناء مجسمات «مشكاة الهدى» في Blender وتصديرها GLB.

التشغيل (Blender كوحدة بايثون):  python3 tools/blender/build_all.py
المخرجات: assets/models/*.glb  (مضغوطة بـ Draco، والأنسجة JPEG/PNG مضمّنة)
المحاور: Blender (Z لأعلى، +Y أمام) ← glTF (Y لأعلى، ‎-Z أمام). أي أن الشخص يتجه نحو +Y هنا.
"""
import math
import os
import random

import bpy  # noqa: يجب استيراده قبل bmesh
import bmesh
import numpy as np
from mathutils import Vector
from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
OUT = os.path.join(ROOT, 'assets', 'models', 'raw')  # ثم يضغطها compress.sh إلى assets/models
TEX = os.path.join(os.path.dirname(__file__), 'tex')
FONT = os.environ.get('AMIRI_FONT', '/home/claude/fonts/Amiri-1.000/Amiri-Bold.ttf')
os.makedirs(OUT, exist_ok=True)
os.makedirs(TEX, exist_ok=True)
rng = np.random.default_rng(7)
random.seed(7)


# ------------------------------------------------------------------ المشهد
def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    for c in (bpy.data.meshes, bpy.data.materials, bpy.data.images, bpy.data.armatures, bpy.data.actions):
        for x in list(c):
            c.remove(x)


def link(obj):
    bpy.context.scene.collection.objects.link(obj)
    return obj


def mesh_obj(name, verts, faces, mat=None, smooth=True):
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(v) for v in verts], [], [tuple(f) for f in faces])
    me.update()
    ob = link(bpy.data.objects.new(name, me))
    if mat:
        ob.data.materials.append(mat)
    if smooth:
        for p in me.polygons:
            p.use_smooth = True
    return ob


def select_only(*objs):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]


def apply_mods(ob):
    select_only(ob)
    for m in list(ob.modifiers):
        bpy.ops.object.modifier_apply(modifier=m.name)


def apply_tf(ob):
    select_only(ob)
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)


def join(objs, name=None):
    objs = [o for o in objs if o]
    select_only(*objs)
    bpy.context.view_layer.objects.active = objs[0]
    target = objs[0]
    with bpy.context.temp_override(active_object=target, selected_editable_objects=objs, selected_objects=objs):
        bpy.ops.object.join()
    ob = target
    if name:
        ob.name = name
        ob.data.name = name
    return ob


def smooth(ob, on=True):
    for p in ob.data.polygons:
        p.use_smooth = on


def subsurf(ob, levels=1, apply=True):
    m = ob.modifiers.new('sub', 'SUBSURF')
    m.levels = levels
    m.render_levels = levels
    if apply:
        apply_mods(ob)


def bevel(ob, width=0.01, segments=2, apply=True):
    m = ob.modifiers.new('bev', 'BEVEL')
    m.width = width
    m.segments = segments
    m.limit_method = 'ANGLE'
    if apply:
        apply_mods(ob)


def weighted_normals(ob):
    m = ob.modifiers.new('wn', 'WEIGHTED_NORMAL')
    m.keep_sharp = True
    apply_mods(ob)


def boolean(ob, cutter, op='DIFFERENCE'):
    m = ob.modifiers.new('bool', 'BOOLEAN')
    m.object = cutter
    m.operation = op
    m.solver = 'EXACT'
    apply_mods(ob)
    bpy.data.objects.remove(cutter, do_unlink=True)


# ------------------------------------------------------------------ أشكال أولية للبناء (داخل Blender فقط)
def prim(kind, name, mat=None, loc=(0, 0, 0), rot=(0, 0, 0), scale=(1, 1, 1), **kw):
    fn = {
        'cube': bpy.ops.mesh.primitive_cube_add,
        'cyl': bpy.ops.mesh.primitive_cylinder_add,
        'cone': bpy.ops.mesh.primitive_cone_add,
        'sphere': bpy.ops.mesh.primitive_uv_sphere_add,
        'ico': bpy.ops.mesh.primitive_ico_sphere_add,
        'torus': bpy.ops.mesh.primitive_torus_add,
        'plane': bpy.ops.mesh.primitive_plane_add,
        'circle': bpy.ops.mesh.primitive_circle_add,
    }[kind]
    fn(location=loc, rotation=rot, **kw)
    ob = bpy.context.active_object
    ob.name = name
    ob.scale = scale
    if mat:
        ob.data.materials.append(mat)
    apply_tf(ob)
    return ob


def profile_shape(points):
    """مضلع مغلق من نقاط (x, y) — لصنع أقواس مدببة وغيرها."""
    return [Vector((x, y, 0)) for x, y in points]


def pointed_arch_pts(w, spring, rise, n=16):
    """نقاط قوس مدبب (قوسان متقاطعان) — العرض w، ارتفاع النبع spring، ارتفاع القمة rise فوق النبع."""
    r = (w * w / 4 + rise * rise) / w  # نصف قطر كل قوس
    pts = []
    cxr = -w / 2 + r  # مركز القوس الأيسر يقع يمين البداية
    a0 = math.pi
    a1 = math.atan2(rise, -w / 2 - (-w / 2 + r) + w / 2)
    # القوس الأيسر: من النبع الأيسر إلى القمة
    for i in range(n + 1):
        t = i / n
        # زاوية من 180° إلى الزاوية عند القمة
        ang_top = math.atan2(rise, 0 - cxr)
        a = math.pi + (ang_top - math.pi) * t
        pts.append((cxr + r * math.cos(a), spring + r * math.sin(a)))
    cxl = w / 2 - r
    for i in range(1, n + 1):
        t = i / n
        ang_top = math.atan2(rise, 0 - cxl)
        a = ang_top + (0 - ang_top) * t
        pts.append((cxl + r * math.cos(a), spring + r * math.sin(a)))
    return pts


def extrude_polygon(name, pts2d, depth, mat=None, plane='XZ', y0=0.0):
    """يحوّل مضلعاً ثنائي الأبعاد إلى مجسم مبثوق (مستوى XZ، العمق على Y)."""
    bm = bmesh.new()
    vs = []
    for x, z in pts2d:
        if plane == 'XZ':
            vs.append(bm.verts.new((x, y0 - depth / 2, z)))
        else:
            vs.append(bm.verts.new((y0 - depth / 2, x, z)))
    f = bm.faces.new(vs)
    bmesh.ops.recalc_face_normals(bm, faces=[f])
    ext = bmesh.ops.extrude_face_region(bm, geom=[f])
    vec = Vector((0, depth, 0)) if plane == 'XZ' else Vector((depth, 0, 0))
    bmesh.ops.translate(bm, verts=[e for e in ext['geom'] if isinstance(e, bmesh.types.BMVert)], vec=vec)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    ob = link(bpy.data.objects.new(name, me))
    if mat:
        ob.data.materials.append(mat)
    return ob


# ------------------------------------------------------------------ الخامات
def save_img(name, arr_or_img):
    path = os.path.join(TEX, name)
    img = arr_or_img if isinstance(arr_or_img, Image.Image) else Image.fromarray(np.clip(arr_or_img, 0, 255).astype(np.uint8))
    img.save(path)
    return path


def load_img(path, non_color=False):
    im = bpy.data.images.load(path, check_existing=True)
    if non_color:
        im.colorspace_settings.name = 'Non-Color'
    return im


def mat(name, color=(1, 1, 1, 1), rough=0.6, metal=0.0, tex=None, rough_tex=None, normal_tex=None, emit=None, emit_strength=1.0,
        alpha=None, sheen=0.0, uv_scale=None, double=False, transmission=0.0, ior=1.45, mr_tex=None, normal_strength=1.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    bsdf = nt.nodes['Principled BSDF']
    bsdf.inputs['Base Color'].default_value = color
    bsdf.inputs['Roughness'].default_value = rough
    bsdf.inputs['Metallic'].default_value = metal
    if sheen and 'Sheen Weight' in bsdf.inputs:
        bsdf.inputs['Sheen Weight'].default_value = sheen
    if transmission:
        bsdf.inputs['Transmission Weight'].default_value = transmission
        bsdf.inputs['IOR'].default_value = ior

    def img_node(path, non_color=False):
        n = nt.nodes.new('ShaderNodeTexImage')
        n.image = load_img(path, non_color)
        if uv_scale:
            mp = nt.nodes.new('ShaderNodeMapping')
            mp.inputs['Scale'].default_value = (uv_scale[0], uv_scale[1], 1)
            uvn = nt.nodes.new('ShaderNodeTexCoord')
            nt.links.new(uvn.outputs['UV'], mp.inputs['Vector'])
            nt.links.new(mp.outputs['Vector'], n.inputs['Vector'])
        return n

    if tex:
        n = img_node(tex)
        nt.links.new(n.outputs['Color'], bsdf.inputs['Base Color'])
    if rough_tex:
        n = img_node(rough_tex, True)
        nt.links.new(n.outputs['Color'], bsdf.inputs['Roughness'])
    if normal_tex:
        n = img_node(normal_tex, True)
        nm = nt.nodes.new('ShaderNodeNormalMap')
        nm.inputs['Strength'].default_value = normal_strength
        nt.links.new(n.outputs['Color'], nm.inputs['Color'])
        nt.links.new(nm.outputs['Normal'], bsdf.inputs['Normal'])
    if mr_tex:  # خريطة معدنية/خشونة: الأخضر = الخشونة، الأزرق = المعدنية (معيار glTF)
        n = img_node(mr_tex, True)
        sep = nt.nodes.new('ShaderNodeSeparateColor')
        nt.links.new(n.outputs['Color'], sep.inputs['Color'])
        nt.links.new(sep.outputs['Green'], bsdf.inputs['Roughness'])
        nt.links.new(sep.outputs['Blue'], bsdf.inputs['Metallic'])
    if emit:
        bsdf.inputs['Emission Color'].default_value = emit
        bsdf.inputs['Emission Strength'].default_value = emit_strength
    if alpha is not None:
        bsdf.inputs['Alpha'].default_value = alpha
        m.surface_render_method = 'BLENDED'
    m.use_backface_culling = not double
    return m


# ------------------------------------------------------------------ توليد الأنسجة
def noise2d(h, w, scales=(8, 32, 128), weights=(0.5, 0.3, 0.2), seed=1):
    r = np.random.default_rng(seed)
    out = np.zeros((h, w), np.float32)
    for s, wt in zip(scales, weights):
        small = r.random((max(2, h // s), max(2, w // s))).astype(np.float32)
        im = Image.fromarray((small * 255).astype(np.uint8)).resize((w, h), Image.BICUBIC)
        out += np.asarray(im, np.float32) / 255 * wt
    return out / sum(weights)


def tileable(arr):
    """يجعل النسيج قابلاً للتكرار بمزج حوافه."""
    h, w = arr.shape[:2]
    a = arr.astype(np.float32)
    sh = np.roll(np.roll(a, h // 2, 0), w // 2, 1)
    yy, xx = np.mgrid[0:h, 0:w]
    m = np.minimum(np.minimum(xx, w - 1 - xx) / (w / 2), np.minimum(yy, h - 1 - yy) / (h / 2))
    m = np.clip(m * 1.6, 0, 1)
    if a.ndim == 3:
        m = m[..., None]
    return a * m + sh * (1 - m)


def normal_from_height(hgt, strength=2.0):
    gy, gx = np.gradient(hgt.astype(np.float32))
    nx, ny = -gx * strength, gy * strength
    nz = np.ones_like(nx)
    l = np.sqrt(nx * nx + ny * ny + nz * nz)
    n = np.stack([nx / l, ny / l, nz / l], -1)
    return ((n * 0.5 + 0.5) * 255).astype(np.uint8)


def arabic_text_img(text, size, h_px, color, bg=None, w_px=None, font=FONT, pad=10):
    f = ImageFont.truetype(font, size)
    tmp = Image.new('RGBA', (10, 10))
    d = ImageDraw.Draw(tmp)
    bb = d.textbbox((0, 0), text, font=f, direction='rtl', language='ar')
    w = w_px or (bb[2] - bb[0] + pad * 2)
    im = Image.new('RGBA', (w, h_px), bg or (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    d.text(((w - (bb[2] - bb[0])) / 2 - bb[0], (h_px - (bb[3] - bb[1])) / 2 - bb[1]), text, font=f, fill=color, direction='rtl', language='ar')
    return im


# ------------------------------------------------------------------ التصدير
def export(name, objects=None, animations=False, draco=False, jpeg=True, skins=False):
    path = os.path.join(OUT, name)
    if objects is not None:
        select_only(*objects)
    kw = dict(
        filepath=path, export_format='GLB', use_selection=objects is not None,
        export_apply=True, export_yup=True, export_texcoords=True, export_normals=True,
        export_materials='EXPORT', export_cameras=False, export_lights=False,
        export_animations=animations, export_skins=skins, export_extras=True,
        export_image_format='JPEG' if jpeg else 'AUTO', export_jpeg_quality=82,
    )
    if draco:
        kw.update(export_draco_mesh_compression_enable=True, export_draco_mesh_compression_level=7,
                  export_draco_position_quantization=14, export_draco_normal_quantization=10,
                  export_draco_texcoord_quantization=12)
    try:
        bpy.ops.export_scene.gltf(**kw)
    except TypeError as e:  # اختلاف أسماء الخيارات بين الإصدارات
        print('export option fallback:', e)
        for k in ('export_jpeg_quality',):
            kw.pop(k, None)
        bpy.ops.export_scene.gltf(**kw)
    print('exported', path, round(os.path.getsize(path) / 1024), 'KB')
    return path


# ------------------------------------------------------------------ إحداثيات UV
def uv_world(ob, s=1.0, offset=(0, 0)):
    """إسقاط مستوٍ بحسب اتجاه الوجه؛ s = تكرارات لكل متر."""
    me = ob.data
    if not me.uv_layers:
        me.uv_layers.new()
    if me.uv_layers.active is None:
        me.uv_layers.active = me.uv_layers[0]
    uv = me.uv_layers.active.data
    for poly in me.polygons:
        n = poly.normal
        ax = max(range(3), key=lambda i: abs(n[i]))
        for li in poly.loop_indices:
            co = ob.matrix_world @ me.vertices[me.loops[li].vertex_index].co
            if ax == 2:
                a, b = co.x, co.y
            elif ax == 1:
                a, b = (co.x if n.y > 0 else -co.x), co.z
            else:
                a, b = (-co.y if n.x > 0 else co.y), co.z
            uv[li].uv = (a * s + offset[0], b * s + offset[1])


def uv_rect(ob, x0, x1, z0, z1, axis='x'):
    """يمد نسيجاً واحداً على مستطيل (لوحات، شرائط)."""
    me = ob.data
    if not me.uv_layers:
        me.uv_layers.new()
    if me.uv_layers.active is None:
        me.uv_layers.active = me.uv_layers[0]
    uv = me.uv_layers.active.data
    for poly in me.polygons:
        for li in poly.loop_indices:
            co = me.vertices[me.loops[li].vertex_index].co
            a = co.x if axis == 'x' else co.y
            uv[li].uv = ((a - x0) / (x1 - x0), (co.z - z0) / (z1 - z0))


def lathe(name, profile, segs=48, m=None, close_top=False):
    """مجسم دوراني من مقطع [(نصف القطر، الارتفاع)]."""
    verts, faces = [], []
    for r, z in profile:
        for i in range(segs):
            a = i / segs * 2 * math.pi
            verts.append((math.cos(a) * r, math.sin(a) * r, z))
    for k in range(len(profile) - 1):
        for i in range(segs):
            a, b = k * segs + i, k * segs + (i + 1) % segs
            faces.append((a, b, b + segs, a + segs))
    if close_top:
        c = len(verts)
        verts.append((0, 0, profile[-1][1]))
        base = (len(profile) - 1) * segs
        for i in range(segs):
            faces.append((base + i, base + (i + 1) % segs, c))
    ob = mesh_obj(name, verts, faces, m)
    me = ob.data
    me.uv_layers.new()
    uvd = me.uv_layers.active.data
    for poly in me.polygons:
        for li in poly.loop_indices:
            vi = me.loops[li].vertex_index
            co = me.vertices[vi].co
            uvd[li].uv = ((math.atan2(co.y, co.x) / (2 * math.pi)) % 1, co.z)
    return ob
