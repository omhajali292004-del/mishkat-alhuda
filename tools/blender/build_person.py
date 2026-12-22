"""مجسم الشخص: جسم بهيكل عظمي مطابق لمفاصل المحاكاة + ملابس الإحرام (إزار ورداء، مع اضطباع وبدونه)
وثوب الصلاة مع الطاقية، إضافة إلى نسخ خفيفة غير مُحرّكة للحشود.

أسماء العظام مطابقة لجدول الوضعيات في js/modules/sim3d.js:
hips, spine, neck, armL, armR, foreL, foreR, thighL, thighR, shinL, shinR, footL, footR
(L = يسار الشخص = ‎-X). الشخص يتجه نحو +Y في Blender (= ‎-Z في three.js، أي القبلة).
"""
import math

import bpy  # noqa: يجب استيراده قبل bmesh
import bmesh
import numpy as np
from mathutils import Vector

from common import (Image, ImageDraw, ImageFilter, apply_mods, apply_tf, export, join, link, mat, mesh_obj, noise2d,
                    normal_from_height, prim, reset, save_img, select_only, smooth, subsurf, tileable)

AX = 0.235   # بُعد الكتف عن المحور
LX = 0.10    # بُعد الورك
HIP_Z = 0.95

BONES = {  # الاسم: (الرأس، الذيل، الأب)
    'hips': ((0, 0, HIP_Z), (0, 0, HIP_Z + 0.12), None),
    'spine': ((0, 0, HIP_Z), (0, 0, HIP_Z + 0.60), 'hips'),
    'neck': ((0, 0, HIP_Z + 0.60), (0, 0, HIP_Z + 0.86), 'spine'),
    'armL': ((-AX, 0, HIP_Z + 0.52), (-AX, 0, HIP_Z + 0.22), 'spine'),
    'foreL': ((-AX, 0, HIP_Z + 0.22), (-AX, 0, HIP_Z - 0.10), 'armL'),
    'armR': ((AX, 0, HIP_Z + 0.52), (AX, 0, HIP_Z + 0.22), 'spine'),
    'foreR': ((AX, 0, HIP_Z + 0.22), (AX, 0, HIP_Z - 0.10), 'armR'),
    'thighL': ((-LX, 0, HIP_Z - 0.02), (-LX, 0, HIP_Z - 0.47), 'hips'),
    'shinL': ((-LX, 0, HIP_Z - 0.47), (-LX, 0, HIP_Z - 0.92), 'thighL'),
    'footL': ((-LX, 0, HIP_Z - 0.92), (-LX, 0.15, 0.0), 'shinL'),
    'thighR': ((LX, 0, HIP_Z - 0.02), (LX, 0, HIP_Z - 0.47), 'hips'),
    'shinR': ((LX, 0, HIP_Z - 0.47), (LX, 0, HIP_Z - 0.92), 'thighR'),
    'footR': ((LX, 0, HIP_Z - 0.92), (LX, 0.15, 0.0), 'shinR'),
    # عظام ثانوية لحركة القماش (يحرّكها التطبيق بنابض مُخمَّد حسب السرعة والخطوة)
    'skirtF': ((0, 0.06, HIP_Z - 0.02), (0, 0.10, 0.30), 'hips'),
    'skirtB': ((0, -0.06, HIP_Z - 0.02), (0, -0.10, 0.30), 'hips'),
}


# ------------------------------------------------------------------ الأنسجة
def textures():
    S = 512
    # جلد: لون أساسي مع تفاوت خفيف (يُضرب في لون البشرة داخل التطبيق)
    n = noise2d(S, S, (4, 16, 64), (0.4, 0.35, 0.25), 3)
    skin = np.stack([np.full((S, S), 236) - n * 16, np.full((S, S), 200) - n * 22, np.full((S, S), 176) - n * 22], -1)
    p_skin = save_img('skin.jpg', tileable(skin))
    # قماش الإحرام (منشفة قطنية): حلقات دقيقة + تفاوت
    yy, xx = np.mgrid[0:S, 0:S]
    loops = (np.sin(xx * 0.9) * np.sin(yy * 0.9) * 0.5 + 0.5)
    nn = noise2d(S, S, (2, 6, 24), (0.5, 0.3, 0.2), 5)
    h = loops * 0.6 + nn * 0.4
    towel = np.stack([248 - h * 18, 248 - h * 18, 244 - h * 20], -1)
    # حاشية منسوجة قرب الطرف
    band = ((yy % S) > S * 0.9) & ((yy % S) < S * 0.94)
    towel[band] -= 10
    p_towel = save_img('towel.jpg', tileable(towel))
    p_towel_n = save_img('towel_n.jpg', normal_from_height(tileable(h) * 3, 2.5))
    # قطن الثوب: نسج ناعم
    weave = (np.sin(xx * 1.6) * 0.5 + 0.5) * 0.5 + (np.sin(yy * 1.6) * 0.5 + 0.5) * 0.5
    nn2 = noise2d(S, S, (8, 32, 128), (0.4, 0.35, 0.25), 9)
    cot = np.stack([246 - weave * 6 - nn2 * 8, 245 - weave * 6 - nn2 * 8, 240 - weave * 6 - nn2 * 9], -1)
    p_cot = save_img('cotton.jpg', tileable(cot))
    p_cot_n = save_img('cotton_n.jpg', normal_from_height(weave + nn2, 1.2))
    # طاقية مخرّمة: نقش دوائر صغيرة
    im = Image.new('RGB', (256, 256), (246, 246, 242))
    d = ImageDraw.Draw(im)
    for y in range(0, 256, 16):
        for x in range(0, 256, 16):
            o = 8 if (y // 16) % 2 else 0
            d.ellipse((x + o + 4, y + 4, x + o + 11, y + 11), outline=(205, 205, 198), width=2)
    p_cap = save_img('taqiyah.jpg', im)
    # شعر قصير ولحية
    hn = noise2d(256, 256, (1, 2, 4), (0.5, 0.3, 0.2), 11)
    hair = np.stack([30 + hn * 25, 24 + hn * 18, 20 + hn * 14], -1)
    p_hair = save_img('hair.jpg', hair)
    p_hair_n = save_img('hair_n.jpg', normal_from_height(noise2d(256, 256, (1, 2, 3), (0.5, 0.3, 0.2), 12), 4))
    return dict(skin=p_skin, towel=p_towel, towel_n=p_towel_n, cot=p_cot, cot_n=p_cot_n, cap=p_cap, hair=p_hair, hair_n=p_hair_n)


# ------------------------------------------------------------------ أدوات الجسم
def skin_mesh(name, nodes, edges, sub=2):
    """جسم عضوي ناعم من هيكل نقاط بنصف قطر لكل نقطة (Skin modifier)."""
    verts = [n[0] for n in nodes]
    me = bpy.data.meshes.new(name)
    me.from_pydata(verts, edges, [])
    ob = link(bpy.data.objects.new(name, me))
    sk = ob.modifiers.new('skin', 'SKIN')
    sk.use_smooth_shade = True
    for i, n in enumerate(nodes):
        r = n[1]
        me.skin_vertices[0].data[i].radius = (r, r) if isinstance(r, (int, float)) else r
    me.skin_vertices[0].data[0].use_root = True
    s = ob.modifiers.new('sub', 'SUBSURF')
    s.levels = sub
    apply_mods(ob)
    ob.data.validate(clean_customdata=False)
    smooth(ob)
    return ob


def body_skeleton(arm_r=1.0, leg_r=1.0, torso=(1, 1), sleeves=False, z_cut=None):
    """نقاط الجسم. الإحداثيات بالأمتار؛ أنصاف الأقطار (عرض، عمق)."""
    tw, td = torso
    N = []
    E = []

    def add(p, r):
        N.append((p, r))
        return len(N) - 1

    pel = add((0, 0, 0.93), (0.150 * tw, 0.110 * td))
    waist = add((0, 0.005, 1.08), (0.138 * tw, 0.098 * td))
    chest = add((0, 0.01, 1.28), (0.162 * tw, 0.112 * td))
    up = add((0, 0, 1.43), (0.170 * tw, 0.098 * td))
    nb = add((0, -0.005, 1.52), (0.056, 0.056))
    nt = add((0, 0.0, 1.60), (0.050, 0.052))
    E += [(pel, waist), (waist, chest), (chest, up), (up, nb), (nb, nt)]
    for sx in (-1, 1):
        cl = add((sx * 0.165, 0, 1.445), (0.058 * arm_r, 0.055 * arm_r))
        sh = add((sx * AX, 0, 1.43), (0.060 * arm_r, 0.058 * arm_r))
        el = add((sx * AX, 0, 1.165), (0.044 * arm_r, 0.044 * arm_r))
        wr = add((sx * AX, 0, 0.92), (0.032 * arm_r, 0.026 * arm_r))
        E += [(up, cl), (cl, sh), (sh, el), (el, wr)]
        if not sleeves:
            hd = add((sx * AX, 0.008, 0.85), (0.046, 0.021))
            fg = add((sx * AX, 0.012, 0.775), (0.040, 0.016))
            E += [(wr, hd), (hd, fg)]
        hp = add((sx * LX, 0, 0.90), (0.088 * leg_r, 0.090 * leg_r))
        kn = add((sx * LX, 0.005, 0.48), (0.052 * leg_r, 0.055 * leg_r))
        ca = add((sx * LX, -0.005, 0.30), (0.050 * leg_r, 0.050 * leg_r))
        an = add((sx * LX, 0, 0.07), (0.034 * leg_r, 0.034 * leg_r))
        E += [(pel, hp), (hp, kn), (kn, ca), (ca, an)]
        to = add((sx * LX, 0.16, 0.028), (0.040, 0.022))
        he = add((sx * LX, -0.045, 0.035), (0.030, 0.026))
        E += [(an, to), (an, he)]
    return N, E


HC = Vector((0, 0.012, 1.705))   # مركز الرأس
HR = Vector((0.086, 0.100, 0.118))


def g2(d2, r):
    return math.exp(-d2 / (r * r))


def face_disp(x, y, z):
    """إزاحة سطح الوجه نحو الأمام (المحور +Y) لتشكيل الملامح."""
    d = 0.0
    for s in (-1, 1):
        d -= 0.011 * g2((x - s * 0.031) ** 2 + ((z - 1.713) * 1.3) ** 2, 0.019)   # تجويف العين
        d += 0.006 * g2((x - s * 0.033) ** 2 + ((z - 1.738) * 2.2) ** 2, 0.026)   # حاجب العين
        d += 0.006 * g2(((x - s * 0.052) * 1.2) ** 2 + (z - 1.688) ** 2, 0.022)   # عظم الوجنة
        d += 0.010 * g2((x - s * 0.013) ** 2 + (z - 1.669) ** 2, 0.008)           # جناحا الأنف
    t = min(1.0, max(0.0, (1.728 - z) / 0.056))                                   # الأنف من الجسر إلى الطرف
    if 1.660 < z < 1.735:
        d += (0.006 + 0.020 * t ** 1.4) * g2(x * x, 0.010 + 0.006 * t)
    d += 0.007 * g2(x * x * 0.6 + ((z - 1.644) * 2.6) ** 2, 0.03)                 # الشفتان
    d -= 0.004 * g2(x * x * 0.5 + ((z - 1.642) * 9) ** 2, 0.03)                   # خط الفم
    d += 0.009 * g2(x * x * 0.5 + (z - 1.612) ** 2, 0.022)                         # الذقن
    return d


def surf(x, z):
    """نقطة على سطح الوجه الأمامي (بعد الإزاحة)."""
    k = 1 - (x / HR.x) ** 2 - ((z - HC.z) / HR.z) ** 2
    y = HC.y + HR.y * math.sqrt(max(0.0, k))
    return Vector((x, y + face_disp(x, y, z), z))


def relax_boundary(ob, it=12):
    """تنعيم حواف القماش المقصوص حتى لا تظهر متدرجة."""
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    bv = [v for v in bm.verts if v.is_boundary]
    for _ in range(it):
        new = {}
        for v in bv:
            nb = [e.other_vert(v) for e in v.link_edges if e.is_boundary]
            if len(nb) == 2:
                new[v] = v.co * 0.4 + (nb[0].co + nb[1].co) * 0.3
        for v, c in new.items():
            v.co = c
    bm.to_mesh(ob.data)
    bm.free()


def head(skin_m, hair_m, beard=False):
    """رأس بلا ملامح وجه (بلا عينين ولا أنف ولا فم ولا حاجبين ولا لحية) — شكل عام فقط."""
    hd = prim('sphere', 'Head', skin_m, loc=tuple(HC), scale=tuple(HR), segments=48, ring_count=32)
    for v in hd.data.vertices:
        p = v.co
        rel = (p.z - HC.z) / HR.z
        if rel < -0.15:  # الفك يضيق قليلاً للأسفل ليبقى شكل الرأس طبيعياً
            k = (-rel - 0.15) / 0.85
            p.x *= 1 - 0.22 * k ** 1.2
        if p.y < -0.03 and rel > -0.4:
            p.y -= 0.01 * (1 - abs(rel))
    smooth(hd)
    head_ob = join([hd], 'Head')
    hair = shell_from(head_ob, 'Hair', hair_m, 0.004, lambda c: (c.z > 1.745 and c.y < 0.06) or (c.z > 1.66 and c.y < -0.03), solid=0.006)
    relax_boundary(hair)
    return [head_ob, hair]


def shell_from(src, name, m, offset, keep, solid=0.004):
    """غلاف قماشي مأخوذ من سطح الجسم: يُبقي الوجوه التي تحقق keep(مركز) ويرفعها على الناظم."""
    ob = src.copy()
    ob.data = src.data.copy()
    ob.name = name
    link(ob)
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    rm = [f for f in bm.faces if not keep(f.calc_center_median())]
    bmesh.ops.delete(bm, geom=rm, context='FACES')
    for v in bm.verts:
        v.co += v.normal * offset
    bm.to_mesh(ob.data)
    bm.free()
    relax_boundary(ob)
    ob.data.materials.clear()
    ob.data.materials.append(m)
    sol = ob.modifiers.new('sol', 'SOLIDIFY')
    sol.thickness = solid
    sol.offset = 1
    apply_mods(ob)
    smooth(ob)
    return ob


def tube(name, rings, m, segs=28, cap_top=False):
    """أنبوب مفتوح بحلقات (z, rx, ry, cy) — للإزار والتنورة والأكمام."""
    verts, faces = [], []
    for z, rx, ry, cy in rings:
        for i in range(segs):
            a = i / segs * 2 * math.pi
            verts.append((math.sin(a) * rx, cy + math.cos(a) * ry, z))
    for r in range(len(rings) - 1):
        for i in range(segs):
            a, b = r * segs + i, r * segs + (i + 1) % segs
            faces.append((a, b, b + segs, a + segs))
    ob = mesh_obj(name, verts, faces, m)
    sol = ob.modifiers.new('sol', 'SOLIDIFY')
    sol.thickness = 0.005
    apply_mods(ob)
    uv_cyl(ob)
    return ob


def uv_cyl(ob, sx=3.0, sz=3.0):
    me = ob.data
    if not me.uv_layers:
        me.uv_layers.new()
    if me.uv_layers.active is None:
        me.uv_layers.active = me.uv_layers[0]
    uv = me.uv_layers.active.data
    for poly in me.polygons:
        for li in poly.loop_indices:
            co = me.vertices[me.loops[li].vertex_index].co
            u = (math.atan2(co.x, co.y) / (2 * math.pi) + 0.5) * sx
            uv[li].uv = (u, co.z * sz)


def uv_box(ob, s=2.5):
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
            co = me.vertices[me.loops[li].vertex_index].co
            a, b = [(co.y, co.z), (co.x, co.z), (co.x, co.y)][ax]
            uv[li].uv = (a * s, b * s)


# ------------------------------------------------------------------ الهيكل العظمي والأوزان
def armature():
    arm = bpy.data.armatures.new('Rig')
    ob = link(bpy.data.objects.new('Rig', arm))
    select_only(ob)
    bpy.ops.object.mode_set(mode='EDIT')
    eb = {}
    for n, (h, t, p) in BONES.items():
        b = arm.edit_bones.new(n)
        b.head, b.tail = Vector(h), Vector(t)
        b.roll = 0
        if p:
            b.parent = eb[p]
            b.use_connect = False
        eb[n] = b
    bpy.ops.object.mode_set(mode='OBJECT')
    return ob


def seg_dist(p, a, b):
    ab = b - a
    t = max(0.0, min(1.0, (p - a).dot(ab) / max(1e-9, ab.dot(ab))))
    return (a + ab * t - p).length, t


def custom_weights(ob, rig, allow=None, power=6.0, region=None):
    """أوزان بحسب المسافة إلى قطع العظام (للملابس) مع تقييد العظام حسب المنطقة."""
    for n in BONES:
        if n not in ob.vertex_groups:
            ob.vertex_groups.new(name=n)
    segs = {n: (Vector(h), Vector(t)) for n, (h, t, _) in BONES.items() if n != 'hips'}
    segs['hips'] = (Vector((0, 0, 0.86)), Vector((0, 0, 1.0)))
    for v in ob.data.vertices:
        p = v.co
        names = allow(p) if allow else list(segs)
        ws = {}
        for n in names:
            d, _ = seg_dist(p, *segs[n])
            ws[n] = 1.0 / max(1e-4, d) ** power
        s = sum(ws.values())
        top = sorted(ws.items(), key=lambda kv: -kv[1])[:4]
        s = sum(w for _, w in top)
        for n, w in top:
            if w / s > 0.01:
                ob.vertex_groups[n].add([v.index], w / s, 'REPLACE')


def bind(ob, rig, auto=True, **kw):
    if auto:
        select_only(ob, rig)
        bpy.context.view_layer.objects.active = rig
        bpy.ops.object.parent_set(type='ARMATURE_AUTO')
    else:
        custom_weights(ob, rig, **kw)
        ob.parent = rig
        m = ob.modifiers.new('Armature', 'ARMATURE')
        m.object = rig


def add_skirt_weights(ob, z_top=0.95, amount=0.6):
    """يوزّع جزءاً من وزن أسفل الإزار/الثوب على عظمتي القماش حتى يتأرجح بطبيعية."""
    for n in ('skirtF', 'skirtB'):
        if n not in ob.vertex_groups:
            ob.vertex_groups.new(name=n)
    gF, gB = ob.vertex_groups['skirtF'], ob.vertex_groups['skirtB']
    for v in ob.data.vertices:
        p = v.co
        if p.z >= z_top or abs(p.x) > 0.32:
            continue
        w = min(1.0, (z_top - p.z) / 0.62) ** 1.3 * amount
        for g in v.groups:
            g.weight *= (1 - w)
        f = min(1.0, max(0.0, 0.5 + p.y / 0.26))
        if w * f > 0.005:
            gF.add([v.index], w * f, 'REPLACE')
        if w * (1 - f) > 0.005:
            gB.add([v.index], w * (1 - f), 'REPLACE')


def region_body(p):
    """منطقة العظام المسموحة لنقطة ملبس على الجسم."""
    if p.z > 1.47:
        return ['neck', 'spine']
    if abs(p.x) > 0.2 and p.z > 0.8:
        side = 'L' if p.x < 0 else 'R'
        return ['arm' + side, 'fore' + side, 'spine']
    if p.z > 1.0:
        return ['spine', 'hips']
    side = 'L' if p.x < 0 else 'R'
    if p.z > 0.55:
        return ['hips', 'thighL', 'thighR', 'spine'] if abs(p.x) < 0.06 else ['hips', 'thigh' + side, 'shin' + side]
    return ['thigh' + side, 'shin' + side, 'foot' + side]


def skirt_region(p):
    # الثوب/الإزار: الجزء الأمامي والخلفي يتبع الفخذين معاً حتى لا يتمزق بين الساقين
    if p.z > 1.0:
        return ['spine', 'hips']
    if p.z > 0.7:
        return ['hips', 'thighL', 'thighR']
    return ['thighL', 'thighR', 'shinL', 'shinR', 'hips']


REGIONS = {  # أجزاء الجسم: تُخفى داخل التطبيق ما يغطيه اللباس حتى لا تبرز الركبتان والمرفقان منه
    'B_Neck': lambda c: c.z >= 1.50 and abs(c.x) < 0.17,
    'B_Torso': lambda c: 0.98 <= c.z < 1.50 and abs(c.x) < 0.19,
    'B_UpperArmL': lambda c: abs(c.x) >= 0.17 and c.z >= 1.14 and c.x < 0,
    'B_UpperArmR': lambda c: abs(c.x) >= 0.17 and c.z >= 1.14 and c.x > 0,
    'B_Forearms': lambda c: abs(c.x) >= 0.19 and 0.93 <= c.z < 1.14,
    'B_Hands': lambda c: abs(c.x) >= 0.19 and c.z < 0.93,
    'B_Thighs': lambda c: abs(c.x) < 0.19 and 0.50 <= c.z < 0.98,
    'B_Shins': lambda c: abs(c.x) < 0.19 and 0.10 <= c.z < 0.50,
    'B_Feet': lambda c: abs(c.x) < 0.19 and c.z < 0.10,
}


def split_body(body):
    out = []
    for name, keep in REGIONS.items():
        o = body.copy()
        o.data = body.data.copy()
        o.name = name
        o.data.name = name
        link(o)
        bm = bmesh.new()
        bm.from_mesh(o.data)
        bmesh.ops.delete(bm, geom=[f for f in bm.faces if not keep(f.calc_center_median())], context='FACES')
        bm.to_mesh(o.data)
        bm.free()
        out.append(o)
    bpy.data.objects.remove(body, do_unlink=True)
    return out


CROWD_COL = {'Skin': (0.80, 0.62, 0.50), 'Hair': (0.10, 0.08, 0.07), 'Ihram': (0.96, 0.96, 0.94), 'Thobe': (0.95, 0.95, 0.93),
             'Taqiyah': (0.97, 0.97, 0.95), 'Lip': (0.62, 0.40, 0.36), 'EyeWhite': (0.8, 0.78, 0.74), 'EyeIris': (0.1, 0.06, 0.04)}


def bake_vertex_colors(ob):
    """نسخة الحشد: مادة واحدة بألوان الرؤوس بدل عدة خامات (استدعاء رسم واحد لكل الحشد)."""
    me = ob.data
    ca = me.color_attributes.new('Col', 'BYTE_COLOR', 'CORNER')
    for poly in me.polygons:
        mname = me.materials[poly.material_index].name.split('.')[0] if me.materials else 'Ihram'
        c = CROWD_COL.get(mname, (0.9, 0.9, 0.88))
        for li in poly.loop_indices:
            ca.data[li].color = (*c, 1)
    me.materials.clear()
    m = bpy.data.materials.new('CrowdMat')
    m.use_nodes = True
    nt = m.node_tree
    attr = nt.nodes.new('ShaderNodeVertexColor')
    attr.layer_name = 'Col'
    nt.links.new(attr.outputs['Color'], nt.nodes['Principled BSDF'].inputs['Base Color'])
    nt.nodes['Principled BSDF'].inputs['Roughness'].default_value = 0.9
    me.materials.append(m)
    for p in me.polygons:
        p.material_index = 0


# ------------------------------------------------------------------ البناء
def build():
    reset()
    T = textures()
    m_skin = mat('Skin', tex=T['skin'], rough=0.55)
    m_hair = mat('Hair', tex=T['hair'], normal_tex=T['hair_n'], rough=0.8)
    m_towel = mat('Ihram', tex=T['towel'], normal_tex=T['towel_n'], rough=0.95, sheen=0.4, uv_scale=(3, 3), double=True)
    m_cot = mat('Thobe', tex=T['cot'], normal_tex=T['cot_n'], rough=0.85, sheen=0.3, uv_scale=(4, 4), double=True)
    m_cap = mat('Taqiyah', tex=T['cap'], rough=0.9, uv_scale=(3, 3))
    m_sandal = mat('Sandal', (0.24, 0.16, 0.10, 1), 0.6)

    rig = armature()
    N, E = body_skeleton(arm_r=1.12, leg_r=1.04)
    body = skin_mesh('Body', N, E, sub=2)
    body.data.materials.append(m_skin)
    uv_box(body, 3)
    head_m, hair_m = head(m_skin, m_hair)
    bind(body, rig, auto=True)
    for o in (head_m, hair_m):
        bind(o, rig, auto=False, allow=lambda p: ['neck'])

    # ---------- الثوب (ملابس الصلاة)
    thobe_top = shell_from(body, 'ThobeTop', m_cot, 0.016,
                           lambda c: (c.z > 1.05 and c.z < 1.535 and not (abs(c.x) > 0.2 and c.z < 0.95)) or (abs(c.x) > 0.18 and 0.9 < c.z < 1.47))
    # الأكمام تتسع قليلاً عند الرسغ
    for v in thobe_top.data.vertices:
        if abs(v.co.x) > 0.19 and v.co.z < 1.1:
            k = (1.1 - v.co.z) / 0.2
            d = Vector((v.co.x - math.copysign(AX, v.co.x), v.co.y, 0))
            v.co += d * 0.25 * k
    uv_box(thobe_top, 3)
    skirt = tube('ThobeSkirt', [(1.13, 0.160, 0.120, 0.006), (1.02, 0.172, 0.127, 0.004), (0.92, 0.185, 0.132, 0.0), (0.70, 0.215, 0.150, 0.0), (0.40, 0.235, 0.165, 0.005), (0.07, 0.255, 0.180, 0.01)], m_cot)
    thobe = join([thobe_top, skirt], 'Thobe')
    bind(thobe, rig, auto=False, allow=lambda p: skirt_region(p) if p.z < 1.0 and abs(p.x) < 0.2 else region_body(p), power=5)
    add_skirt_weights(thobe, 0.92, 0.55)
    cap = prim('sphere', 'Taqiyah', m_cap, loc=(0, 0.0, 1.732), scale=(0.104, 0.116, 0.112), segments=28, ring_count=14)
    bm = bmesh.new()
    bm.from_mesh(cap.data)
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.z < 1.748 - (0.012 if v.co.y < 0 else 0)], context='VERTS')
    bm.to_mesh(cap.data)
    bm.free()
    smooth(cap)
    uv_box(cap, 4)
    bind(cap, rig, auto=False, allow=lambda p: ['neck'])

    # ---------- الإحرام: إزار + رداء (بالاضطباع وبدونه)
    izar = tube('Izar', [(1.06, 0.165, 0.122, 0.004), (0.98, 0.178, 0.130, 0.0), (0.80, 0.205, 0.145, 0.0), (0.55, 0.225, 0.158, 0.004), (0.30, 0.235, 0.168, 0.008)], m_towel)
    # طيّة الإزار عند الخصر
    fold = tube('IzarFold', [(1.075, 0.172, 0.128, 0.004), (1.03, 0.176, 0.131, 0.004)], m_towel)
    izar = join([izar, fold], 'Izar')
    bind(izar, rig, auto=False, allow=skirt_region, power=5)
    add_skirt_weights(izar, 0.95, 0.6)

    def rida_keep(idtiba):
        def k(c):
            if c.z < 1.02 or c.z > 1.545:
                return False
            if abs(c.x) > 0.19 and c.z < 1.18:  # يغطي العضد فقط
                return c.x < 0 and c.z > 1.12 if idtiba else c.z > 1.12
            if idtiba:
                # يمر تحت الإبط الأيمن ويُلقى طرفاه على الكتف الأيسر
                return (c.z - 1.25) < -(c.x - 0.17) * 1.05
            return True
        return k

    rida = shell_from(body, 'Rida', m_towel, 0.022, rida_keep(False), solid=0.006)
    rida_i = shell_from(body, 'RidaIdtiba', m_towel, 0.022, rida_keep(True), solid=0.006)
    for r in (rida, rida_i):
        uv_box(r, 3)
        bind(r, rig, auto=False, allow=region_body, power=5)

    # ---------- نعال بسيطة (تظهر مع الإحرام)
    sandals = []
    for sx in (-1, 1):
        s = prim('cube', f'Sandal{sx}', m_sandal, loc=(sx * LX, 0.055, 0.006), scale=(0.048, 0.125, 0.006))
        st = prim('cube', f'Strap{sx}', m_sandal, loc=(sx * LX, 0.09, 0.035), rot=(0.5, 0, 0), scale=(0.046, 0.012, 0.004))
        sandals += [s, st]
    sand = join(sandals, 'Sandals')
    bind(sand, rig, auto=False, allow=lambda p: ['footL' if p.x < 0 else 'footR'])

    # ---------- كوب زمزم (يُثبَّت في يد الشخص داخل التطبيق)
    m_cup = mat('Cup', (0.97, 0.97, 0.96, 1), 0.35)
    from common import lathe
    cup = lathe('ZamzamCup', [(0.0, 0.0), (0.024, 0.0), (0.026, 0.004), (0.036, 0.095), (0.034, 0.096), (0.022, 0.006), (0.0, 0.006)], 24, m_cup)
    cup.location = (2.0, 0, 0)
    apply_tf(cup)
    smooth(cup)

    # ---------- نسخ الحشود (بلا هيكل، قليلة المضلعات)
    crowd = []
    for kind, outfit in (('CrowdIhram', [izar, rida]), ('CrowdThobe', [thobe, cap])):
        objs = []
        for o in [body, head_m, hair_m] + outfit:
            c = o.copy()
            c.data = o.data.copy()
            c.modifiers.clear()
            c.parent = None
            link(c)
            for vg in list(c.vertex_groups):
                c.vertex_groups.remove(vg)
            objs.append(c)
        cm = join(objs, kind)
        d = cm.modifiers.new('dec', 'DECIMATE')
        d.ratio = 0.035
        apply_mods(cm)
        bake_vertex_colors(cm)
        cm.location.x = 3 if kind == 'CrowdIhram' else 4
        crowd.append(cm)

    # إخفاء ما لا يلزم افتراضياً يتم داخل التطبيق؛ هنا نصدّر كل شيء
    body_parts = split_body(body)
    objs = [rig] + body_parts + [head_m, hair_m, thobe, cap, izar, rida, rida_i, sand, cup] + crowd
    for o in objs:
        o.select_set(True)
    export('person.glb', objs, animations=False, skins=True)


if __name__ == '__main__':
    build()
