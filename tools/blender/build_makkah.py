"""مدينة مكة حول الحرم (تقريبية، تُوزَّع داخل التطبيق):
- أبراج الفنادق: أربعة طُرز × ثلاثة ارتفاعات (Tower{طراز}_{ارتفاع})، بنوافذ تضيء ليلاً
- AbrajAlBait: منصة مجمع أبراج البيت مع الأبراج الستة حول برج الساعة (برج الساعة نفسه في haram_env)
- GatePortal: بوابة رئيسية بقوس مدبب وبابين ذهبيين ولوحة رقم (الرقم يكتبه التطبيق)
- Mountains: حلقة جبال مكة الصخرية حول المدينة
- StreetLamp: عمود إنارة للساحات
القبلة/الشمال: الشمال = ‎-Z في three.js (+Y هنا)، الشرق = +X.
"""
import math
import random

import bpy  # noqa
import bmesh
import numpy as np
from mathutils import Vector, noise

from common import (Image, ImageDraw, apply_mods, apply_tf, bevel, boolean, export, join, lathe, link, mat, noise2d,
                    normal_from_height, prim, reset, save_img, smooth, tileable, uv_world)
from build_mosque import arch_prism, arch_ring

random.seed(11)
STYLES = {
    'A': dict(stone=(226, 214, 190), glass=(70, 96, 110), crown='arch'),     # حجر فاتح ونوافذ زرقاء
    'B': dict(stone=(196, 200, 204), glass=(60, 80, 96), crown='flat'),      # زجاج وألمنيوم
    'C': dict(stone=(214, 196, 160), glass=(84, 74, 60), crown='step'),      # حجر رملي
    'D': dict(stone=(236, 232, 224), glass=(90, 110, 120), crown='dome'),    # أبيض بقبة
}
HEIGHTS = [60, 110, 170]


def facade(name, stone, glass, floor_px=32, cols=8):
    """واجهة بنوافذ: لون + خريطة توهج (نوافذ مضاءة ليلاً بنِسب مختلفة)."""
    S = 256
    col = np.zeros((S, S, 3), np.float32)
    col[:] = stone
    emi = np.zeros((S, S, 3), np.float32)
    r = np.random.default_rng(hash(name) % 1000)
    n = noise2d(S, S, (4, 16, 64), (0.4, 0.35, 0.25), hash(name) % 97)
    col *= (0.92 + n[..., None] * 0.12)
    cw = S // cols
    for fy in range(0, S, floor_px):
        for cx in range(0, S, cw):
            x0, x1, y0, y1 = cx + 4, cx + cw - 4, fy + 7, fy + floor_px - 5
            col[y0:y1, x0:x1] = np.array(glass) * (0.85 + r.random() * 0.3)
            if r.random() < 0.55:
                warm = np.array([255, 214, 150]) * (0.6 + r.random() * 0.4)
                emi[y0:y1, x0:x1] = warm
    return save_img(f'{name}_c.jpg', col), save_img(f'{name}_e.jpg', emi)


def tower(M, style, h):
    st = STYLES[style]
    w = random.choice([22, 26, 30]) if h < 150 else 30
    d = w * random.choice([0.6, 0.8, 1.0])
    parts = []
    body = prim('cube', 'body', M['fac' + style], loc=(0, 0, h / 2), scale=(w / 2, d / 2, h / 2))
    uv_world(body, 1 / 24)
    parts.append(body)
    parts.append(prim('cube', 'base', M['stone' + style], loc=(0, 0, 4), scale=(w / 2 + 2, d / 2 + 2, 4)))
    for z in range(30, int(h) - 5, 30):  # أشرطة حجرية كل 30 م
        parts.append(prim('cube', 'band', M['stone' + style], loc=(0, 0, z), scale=(w / 2 + 0.4, d / 2 + 0.4, 0.6)))
    c = st['crown']
    if c == 'arch':
        parts.append(prim('cube', 'crown', M['stone' + style], loc=(0, 0, h + 3), scale=(w / 2 - 1, d / 2 - 1, 3)))
        for sx in (-1, 1):
            parts.append(prim('cube', 'pin', M['stone' + style], loc=(sx * (w / 2 - 2), 0, h + 9), scale=(1.2, 1.2, 4)))
    elif c == 'step':
        parts.append(prim('cube', 'step1', M['stone' + style], loc=(0, 0, h + 4), scale=(w / 2 - 3, d / 2 - 3, 4)))
        parts.append(prim('cube', 'step2', M['stone' + style], loc=(0, 0, h + 10), scale=(w / 2 - 6, d / 2 - 6, 2.5)))
    elif c == 'dome':
        dm = lathe('dome', [(min(w, d) * 0.3, h), (min(w, d) * 0.29, h + 3), (min(w, d) * 0.2, h + 7), (0, h + 9.5)], 20, M['gold'])
        smooth(dm)
        parts.append(dm)
    else:
        parts.append(prim('cube', 'roof', M['stone' + style], loc=(0, 0, h + 1.5), scale=(w / 2 - 2, d / 2 - 2, 1.5)))
    return join(parts, f'Tower{style}_{h}')


def abraj(M):
    """منصة مجمع أبراج البيت والأبراج الستة (برج الساعة يوضع من haram_env في المنتصف)."""
    p = [prim('cube', 'podium', M['facA'], loc=(0, 0, 25), scale=(150, 80, 25))]
    uv_world(p[0], 1 / 24)
    for x, y, h in [(-110, 40, 240), (-110, -40, 230), (-60, -55, 250), (60, -55, 250), (110, 40, 240), (110, -40, 230)]:
        t = prim('cube', 'tw', M['facA'], loc=(x, y, 50 + h / 2), scale=(22, 22, h / 2))
        uv_world(t, 1 / 24)
        cr = prim('cube', 'cr', M['stoneA'], loc=(x, y, 50 + h + 5), scale=(18, 18, 5))
        sp = prim('cone', 'sp', M['gold'], loc=(x, y, 50 + h + 18), vertices=8, radius1=6, depth=16)
        p += [t, cr, sp]
    return join(p, 'AbrajAlBait')


def gate(M):
    p = []
    f = prim('cube', 'gface', M['stoneA'], loc=(0, 0.8, 10), scale=(9, 0.8, 10))
    boolean(f, arch_prism('gcut', 9.0, 10.0, 4.2, 3.0, bottom=-1))
    uv_world(f, 1 / 4)
    p.append(f)
    r = arch_ring('gring', 9.0, 10.0, 4.2, 0.4, 0.12, M['gold'])
    r.location = (0, -0.06, 0)
    apply_tf(r)
    p.append(r)
    for sx in (-1, 1):  # بابان ذهبيان مفتوحان قليلاً
        dr = prim('cube', 'door', M['gold'], loc=(sx * 2.3, 1.1, 5.0), scale=(2.2, 0.08, 5.0))
        p.append(dr)
    p.append(prim('cube', 'plate', M['green'], loc=(0, -0.08, 16.2), scale=(2.6, 0.06, 1.0)))
    p.append(prim('cube', 'cornice', M['stoneB'], loc=(0, 0.6, 20.4), scale=(9.6, 1.2, 0.5)))
    return join(p, 'GatePortal')


def mountains(M):
    m = prim('circle', 'mtn', M['rock'], vertices=160, radius=1600, fill_type='NGON')
    bpy.context.view_layer.objects.active = m
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.delete(type='ONLY_FACE')
    bpy.ops.object.mode_set(mode='OBJECT')
    verts, faces = [], []
    R0, R1, NR, NA = 640, 1700, 18, 180
    for i in range(NR):
        r = R0 + (R1 - R0) * i / (NR - 1)
        for j in range(NA):
            a = j / NA * 2 * math.pi
            x, y = math.cos(a) * r, math.sin(a) * r
            k = (r - R0) / (R1 - R0)
            h = (noise.noise(Vector((x * 0.003, y * 0.003, 0))) * 0.55 + 0.6) * 430 * math.sin(min(1.0, k * 1.5) * math.pi / 2)
            h += noise.noise(Vector((x * 0.012, y * 0.012, 3))) * 70 * k + noise.noise(Vector((x * 0.04, y * 0.04, 7))) * 14 * k
            verts.append((x, y, max(0.0, h)))
    for i in range(NR - 1):
        for j in range(NA):
            a, b = i * NA + j, i * NA + (j + 1) % NA
            faces.append((a, b, b + NA, a + NA))
    bpy.data.objects.remove(m, do_unlink=True)
    from common import mesh_obj
    ob = mesh_obj('Mountains', verts, faces, M['rock'])
    uv_world(ob, 1 / 60)
    return ob


def haram_roof(M):
    """سطح المسجد الحرام بين الرواق الداخلي والخارجي (يُرى من الأعلى كما في الواقع) مع حاجز وقباب صغيرة."""
    RT, RU, RR = 22.2, 21.7, 23.6   # سطح فوق رواق التوسعة (أعلى من شرفات الوحدات قليلاً)
    p = [lathe('roofTop', [(150.0, RT), (76.0, RT)], 128, M['roof'])]
    p.append(lathe('roofUnder', [(76.0, RU), (150.0, RU)], 128, M['roofUnder']))
    p.append(lathe('rimOut', [(150.0, RU), (150.0, RR), (149.4, RR), (149.4, RT)], 128, M['stoneA']))
    p.append(lathe('rimIn', [(76.6, RT), (76.6, RR), (76.0, RR), (76.0, RU)], 128, M['stoneA']))
    for i in range(36):
        a = i / 36 * 2 * math.pi
        for r in (98, 126):
            dm = lathe('sky', [(3.2, 22.2), (3.1, 23.2), (2.2, 24.8), (0.0, 25.6)], 16, M['stoneA'])
            dm.location = (math.cos(a + (0.09 if r > 100 else 0)) * r, math.sin(a + (0.09 if r > 100 else 0)) * r, 0)
            apply_tf(dm)
            smooth(dm)
            p.append(dm)
    ob = join(p, 'HaramRoof')
    uv_world(ob, 1 / 6)
    return ob


def street_lamp(M):
    p = [prim('cyl', 'pole', M['steel'], loc=(0, 0, 4.5), vertices=8, radius=0.12, depth=9)]
    p.append(prim('cube', 'arm', M['steel'], loc=(0, 0.6, 9), scale=(0.1, 0.7, 0.08)))
    g = prim('sphere', 'lamp', M['glow'], loc=(0, 1.2, 8.8), scale=(0.3, 0.3, 0.22), segments=12, ring_count=8)
    return join(p, 'StreetLamp'), g


def build():
    reset()
    M = {
        'gold': mat('Gold', (0.86, 0.68, 0.30, 1), 0.25, 1.0),
        'green': mat('Green', (0.06, 0.36, 0.28, 1), 0.4),
        'steel': mat('Steel', (0.7, 0.72, 0.74, 1), 0.35, 1.0),
        'glow': mat('LampGlow', (1, 0.9, 0.7, 1), 0.3, emit=(1, 0.88, 0.6, 1), emit_strength=6.0),
    }
    rn = noise2d(512, 512, (2, 8, 32), (0.5, 0.3, 0.2), 71)
    rock = np.stack([118 + rn * 50, 98 + rn * 42, 80 + rn * 36], -1)
    M['rock'] = mat('MountainRock', tex=save_img('mrock.jpg', tileable(rock)), normal_tex=save_img('mrock_n.jpg', normal_from_height(tileable(rn) * 5, 3)), rough=0.95)
    for k, s in STYLES.items():
        c, e = facade(f'fac{k}', s['stone'], s['glass'])
        m = mat(f'Facade{k}', tex=c, rough=0.55, emit=(1, 1, 1, 1), emit_strength=0.0)
        nt = m.node_tree
        img = nt.nodes.new('ShaderNodeTexImage')
        from common import load_img
        img.image = load_img(e)
        nt.links.new(img.outputs['Color'], nt.nodes['Principled BSDF'].inputs['Emission Color'])
        nt.nodes['Principled BSDF'].inputs['Emission Strength'].default_value = 1.0
        M['fac' + k] = m
        M['stone' + k] = mat(f'Stone{k}', tuple(v / 255 for v in s['stone']) + (1,), 0.6)
    objs = []
    for k in STYLES:
        for h in HEIGHTS:
            objs.append(tower(M, k, h))
    objs.append(abraj(M))
    objs.append(gate(M))
    M['roof'] = mat('RoofMarble', (0.93, 0.92, 0.89, 1), 0.35)
    M['roofUnder'] = mat('RoofUnder', (0.80, 0.76, 0.68, 1), 0.7)
    objs.append(haram_roof(M))
    objs.append(mountains(M))
    sl, sg = street_lamp(M)
    objs.append(join([sl, sg], 'StreetLamp'))
    for i, o in enumerate(objs):
        o.location.x += i * 80
    export('makkah.glb', objs)


if __name__ == '__main__':
    build()
