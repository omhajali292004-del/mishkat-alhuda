"""المشاعر المقدسة (وحدات تُكرَّر داخل التطبيق):
عرفات: ArafatTent (خيمة)، JabalRahmah (جبل الرحمة بدرجه والشاخص الأبيض)، NamirahMosque (مسجد نمرة)، MistPole (أعمدة الرذاذ)
مزدلفة: MashaarMosque (المشعر الحرام)، LightTower (برج إنارة)، PebbleSpot (موضع التقاط الحصى)
منى: MinaTent (خيمة مقاومة للحريق)، JamaratLevel (مقطع من منشأة الجمرات)، JamrahWall (شاخص الجمرة وحوضه)
خامات الأرض: GroundSand، GroundGravel (تُستعمل على تضاريس التطبيق)
لوحات: SignArafat (حدود عرفة)، SignMina (حدود منى)، SignMuzdalifah (بداية مزدلفة)، SignPebbles (التقاط الحصى)
"""
import math
import random

import bpy  # noqa
import bmesh
import numpy as np
from mathutils import Vector, noise

from common import (Image, ImageDraw, apply_mods, apply_tf, arabic_text_img, bevel, boolean, export, join, lathe, link, mat,
                    noise2d, normal_from_height, prim, reset, save_img, smooth, tileable, uv_rect, uv_world)
from build_mosque import arch_prism, arch_ring

random.seed(3)


def textures():
    T = {}
    S = 512
    yy, xx = np.mgrid[0:S, 0:S].astype(np.float32)
    # قماش الخيام: أبيض مع درزات
    n = noise2d(S, S, (2, 8, 32), (0.5, 0.3, 0.2), 61)
    seams = (np.abs(((xx / 64) % 1) - 0.5) > 0.48).astype(np.float32)
    tent = 246 - n * 10 - seams * 22
    T['tent'] = save_img('tent.jpg', tileable(np.stack([tent, tent, tent - 4], -1)))
    T['tent_n'] = save_img('tent_n.jpg', normal_from_height(-seams * 1.5 + n * 0.3, 2))
    # صخر الجبل (غرانيت عرفات)
    rn = noise2d(S, S, (2, 6, 24), (0.5, 0.3, 0.2), 62)
    sp = (np.random.default_rng(1).random((S, S)) > 0.96).astype(np.float32)
    rock = np.stack([92 + rn * 58 - sp * 40, 84 + rn * 50 - sp * 36, 76 + rn * 42 - sp * 30], -1)
    T['granite'] = save_img('granite.jpg', tileable(rock))
    T['granite_n'] = save_img('granite_n.jpg', normal_from_height(tileable(rn) * 5, 3))
    # رمل وحصى الأرض
    sn = noise2d(S, S, (1, 4, 32), (0.4, 0.35, 0.25), 63)
    ripples = np.sin((xx * 0.12 + noise2d(S, S, (32, 64, 128), (0.5, 0.3, 0.2), 64) * 30)) * 0.5 + 0.5
    sand = np.stack([214 - sn * 30 - ripples * 8, 188 - sn * 28 - ripples * 8, 150 - sn * 24 - ripples * 6], -1)
    T['sand'] = save_img('sand.jpg', tileable(sand))
    T['sand_n'] = save_img('sand_n.jpg', normal_from_height(tileable(ripples * 0.6 + sn), 2))
    gn = noise2d(S, S, (1, 2, 8), (0.5, 0.3, 0.2), 65)
    pebbles = (np.random.default_rng(2).random((S, S)) > 0.9).astype(np.float32)
    grav = np.stack([150 - gn * 50 + pebbles * 30, 132 - gn * 44 + pebbles * 26, 110 - gn * 38 + pebbles * 20], -1)
    T['gravel'] = save_img('gravel.jpg', tileable(grav))
    T['gravel_n'] = save_img('gravel_n.jpg', normal_from_height(tileable(gn * 3 + pebbles * 2), 3))
    # واجهة المساجد: أقواس ونوافذ
    im = Image.new('RGB', (512, 256), (238, 232, 218))
    d = ImageDraw.Draw(im)
    for i in range(4):
        x = i * 128
        d.rectangle((x + 24, 80, x + 104, 236), fill=(80, 70, 58))
        d.pieslice((x + 24, 40, x + 104, 120), 180, 360, fill=(80, 70, 58))
        d.rectangle((x + 30, 90, x + 98, 230), fill=(120, 150, 160))
        d.line((x + 64, 70, x + 64, 230), fill=(80, 70, 58), width=4)
    d.rectangle((0, 0, 512, 24), fill=(200, 190, 170))
    T['facade'] = save_img('facade.jpg', im)
    # منشأة الجمرات: خرسانة فاتحة
    cn = noise2d(S, S, (4, 16, 64), (0.4, 0.35, 0.25), 66)
    T['concrete'] = save_img('concrete.jpg', tileable(np.stack([222 - cn * 20, 218 - cn * 20, 210 - cn * 20], -1)))
    # اللوحات
    for key, txt, col in (('arafat', 'حدود عرفة', (20, 70, 140)), ('mina', 'حدود منى', (20, 70, 140)),
                          ('muz', 'بداية مزدلفة', (20, 70, 140)), ('peb', 'التقاط الحصى', (12, 74, 60))):
        im = Image.new('RGB', (1024, 256), col)
        d = ImageDraw.Draw(im)
        d.rectangle((8, 8, 1015, 247), outline=(255, 255, 255), width=8)
        ti = arabic_text_img(txt, 140, 240, (255, 255, 255, 255), w_px=980)
        im.paste(ti, (22, 8), ti)
        T['sign_' + key] = save_img(f'msign_{key}.jpg', im)
    return T


def arafat_tent(M):
    W, Dp, Hw, Hr = 10.0, 16.0, 3.2, 5.6
    p = []
    walls = prim('cube', 'walls', M['tent'], loc=(0, 0, Hw / 2), scale=(W / 2, Dp / 2, Hw / 2))
    door = prim('cube', 'door', None, loc=(0, -Dp / 2, 1.2), scale=(1.4, 0.4, 1.3))
    boolean(walls, door)
    uv_world(walls, 1 / 3)
    p.append(walls)
    roof = []
    for s in (-1, 1):  # سقف جملوني
        r = prim('plane', 'roof', M['tent'], scale=(math.hypot(W / 2, Hr - Hw) / 2 + 0.2, Dp / 2 + 0.3, 1))
        r.rotation_euler = (0, s * -math.atan2(Hr - Hw, W / 2), 0)
        apply_tf(r)
        r.location = (s * W / 4, 0, (Hw + Hr) / 2)
        apply_tf(r)
        uv_world(r, 1 / 3)
        roof.append(r)
    for y in (-Dp / 2, Dp / 2):
        g = prim('cube', 'gable', M['tent'], scale=(1, 0.02, 1))
        me = g.data
        me.clear_geometry()
        me.from_pydata([(-W / 2, y, Hw), (W / 2, y, Hw), (0, y, Hr)], [], [(0, 1, 2)])
        uv_world(g, 1 / 3)
        roof.append(g)
    p += roof
    for x in (-W / 2, 0, W / 2):
        p.append(prim('cyl', 'pole', M['steel'], loc=(x, 0, Hr / 2 if x == 0 else Hw / 2), vertices=6, radius=0.06, depth=Hr if x == 0 else Hw))
    p.append(prim('cube', 'skirt', M['tentTrim'], loc=(0, 0, 0.25), scale=(W / 2 + 0.01, Dp / 2 + 0.01, 0.25)))
    return join(p, 'ArafatTent')


def jabal_rahmah(M):
    R, Hh = 42.0, 26.0
    hill = prim('circle', 'hillBase', M['granite'], vertices=96, radius=R, fill_type='TRIFAN')
    bpy.context.view_layer.objects.active = hill
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.subdivide(number_cuts=10)
    bpy.ops.object.mode_set(mode='OBJECT')
    for v in hill.data.vertices:
        r = math.hypot(v.co.x, v.co.y) / R
        h = Hh * max(0.0, 1 - r) ** 1.25
        n = noise.noise(Vector((v.co.x * 0.08, v.co.y * 0.08, 0))) * 6.0 + noise.noise(Vector((v.co.x * 0.3, v.co.y * 0.3, 1))) * 2.4 + noise.noise(Vector((v.co.x * 0.9, v.co.y * 0.9, 2))) * 0.8
        v.co.z = max(0.0, h + n * (1 - r) * 1.2) if r < 1 else 0
    smooth(hill)
    uv_world(hill, 1 / 4)
    parts = [hill]
    # صخور متناثرة
    for i in range(110):
        a, r = random.random() * 2 * math.pi, random.uniform(3, R * 0.95)
        x, y = math.cos(a) * r, math.sin(a) * r
        z = Hh * max(0.0, 1 - r / R) ** 1.25
        b = prim('ico', 'boulder', M['granite'], loc=(x, y, z + 0.3), scale=(random.uniform(1.0, 3.4), random.uniform(1.0, 3.0), random.uniform(0.8, 2.2)), subdivisions=2)
        for v in b.data.vertices:
            v.co += v.normal * noise.noise(v.co * 2.0) * 0.25
        smooth(b)
        uv_world(b, 1 / 2)
        parts.append(b)
    # الدرج الصاعد إلى القمة
    steps = []
    n = 70
    for i in range(n):
        t = i / n
        r = R * (1 - t) * 0.98
        a = -math.pi / 2 + t * 1.2
        x, y = math.cos(a) * r, math.sin(a) * r
        z = Hh * max(0.0, 1 - r / R) ** 1.25
        s = prim('cube', 'step', M['concrete'], loc=(x, y, z + 0.15), rot=(0, 0, a + math.pi / 2), scale=(1.6, 0.4, 0.25))
        steps.append(s)
    parts += steps
    # الشاخص الأبيض على القمة
    parts.append(prim('cube', 'pillarBase', M['concrete'], loc=(0, 0, Hh + 0.5), scale=(1.6, 1.6, 0.5)))
    parts.append(prim('cube', 'pillar', M['white'], loc=(0, 0, Hh + 4.8), scale=(0.7, 0.7, 4.0)))
    parts.append(prim('cone', 'pillarTop', M['white'], loc=(0, 0, Hh + 9.2), vertices=4, radius1=0.75, depth=0.8, rot=(0, 0, math.pi / 4)))
    return join(parts, 'JabalRahmah')


def mosque_body(M, name, size):
    W, D, H = size
    p = []
    b = prim('cube', 'body', M['facade'], loc=(0, 0, H / 2), scale=(W / 2, D / 2, H / 2))
    me = b.data
    uv = me.uv_layers.active.data
    for poly in me.polygons:
        n = poly.normal
        for li in poly.loop_indices:
            co = me.vertices[me.loops[li].vertex_index].co
            a = co.x if abs(n.y) > 0.5 else co.y
            uv[li].uv = (a / 12, co.z / H)
    p.append(b)
    p.append(prim('cube', 'parapet', M['stoneTrim'], loc=(0, 0, H + 0.4), scale=(W / 2 + 0.3, D / 2 + 0.3, 0.4)))
    for i, x in enumerate((-W / 4, 0, W / 4) if W > 50 else (0,)):
        r = min(W, D) * 0.18
        dome = lathe('dome', [(r, H + 0.8), (r * 0.97, H + r * 0.4), (r * 0.75, H + r * 0.85), (r * 0.4, H + r * 1.1), (0, H + r * 1.2)], 24, M['domeGreen'] if i == 1 or W <= 50 else M['white'])
        dome.location = (x, 0, 0)
        apply_tf(dome)
        smooth(dome)
        p.append(dome)
    return join(p, name)


def mist_pole(M):
    p = [prim('cyl', 'pole', M['steel'], loc=(0, 0, 4), vertices=8, radius=0.12, depth=8)]
    p.append(prim('torus', 'ring', M['steel'], loc=(0, 0, 7.6), major_radius=0.9, minor_radius=0.06, major_segments=24, minor_segments=6))
    for i in range(8):
        a = i / 8 * 2 * math.pi
        p.append(prim('sphere', 'nozzle', M['steel'], loc=(math.cos(a) * 0.9, math.sin(a) * 0.9, 7.5), scale=(0.08, 0.08, 0.08), segments=8, ring_count=6))
    p.append(prim('cyl', 'fan', M['dark'], loc=(0, 0, 6.7), rot=(math.pi / 2, 0, 0), vertices=24, radius=0.6, depth=0.3))
    return join(p, 'MistPole')


def light_tower(M):
    p = [prim('cyl', 'pole', M['steel'], loc=(0, 0, 10), vertices=8, radius=0.22, depth=20)]
    p.append(prim('cube', 'frame', M['steel'], loc=(0, 0, 20.3), scale=(1.6, 0.25, 0.6)))
    lamps = []
    for x in (-1.2, -0.4, 0.4, 1.2):
        for z in (20.0, 20.6):
            lamps.append(prim('cube', 'lamp', M['glow'], loc=(x, -0.28, z), scale=(0.32, 0.05, 0.25)))
    return join(p, 'LightTower'), join(lamps, 'LightTowerGlow')


def pebble_spot(M):
    p = []
    for i in range(260):
        a, r = random.random() * 2 * math.pi, random.random() ** 0.6 * 1.6
        s = random.uniform(0.03, 0.08)
        z = max(0.0, 0.45 * (1 - r / 1.6)) + s
        pb = prim('ico', 'peb', M['pebble' + str(i % 3)], loc=(math.cos(a) * r, math.sin(a) * r, z), scale=(s, s * 0.9, s * 0.7), subdivisions=1)
        p.append(pb)
    pile = join(p, 'Pile')
    post = prim('cyl', 'post', M['steel'], loc=(1.9, 0, 1.2), vertices=8, radius=0.05, depth=2.4)
    bag = prim('sphere', 'bag', M['bag'], loc=(-1.9, 0.3, 0.18), scale=(0.16, 0.12, 0.2), segments=12, ring_count=8)
    return join([pile, post, bag], 'PebbleSpot')


def mina_tent(M):
    S, Hw, Hr = 8.0, 2.6, 5.2
    p = []
    w = prim('cube', 'walls', M['tent'], loc=(0, 0, Hw / 2), scale=(S / 2, S / 2, Hw / 2))
    boolean(w, prim('cube', 'door', None, loc=(0, -S / 2, 1.0), scale=(0.9, 0.3, 1.0)))
    uv_world(w, 1 / 3)
    p.append(w)
    roof = prim('cone', 'roof', M['tent'], loc=(0, 0, (Hw + Hr) / 2 + 0.05), vertices=4, radius1=S / 2 * 1.45, depth=Hr - Hw, rot=(0, 0, math.pi / 4))
    uv_world(roof, 1 / 3)
    p.append(roof)
    p.append(prim('cube', 'flap', M['tentTrim'], loc=(0, -S / 2 - 0.02, 2.2), scale=(1.0, 0.02, 0.25)))
    p.append(prim('cube', 'skirt', M['tentTrim'], loc=(0, 0, 0.2), scale=(S / 2 + 0.01, S / 2 + 0.01, 0.2)))
    p.append(prim('sphere', 'top', M['steel'], loc=(0, 0, Hr + 0.1), scale=(0.15, 0.15, 0.15), segments=8, ring_count=6))
    return join(p, 'MinaTent')


def jamarat_level(M):
    L, Wd, H = 21.0, 70.0, 12.0
    p = []
    fl = prim('cube', 'deck', M['concrete'], loc=(0, 0, 0.3), scale=(L / 2, Wd / 2, 0.3))
    uv_world(fl, 1 / 4)
    p.append(fl)
    ce = prim('cube', 'ceiling', M['concrete'], loc=(0, 0, H + 0.5), scale=(L / 2, Wd / 2, 0.5))
    uv_world(ce, 1 / 4)
    p.append(ce)
    for y in (-Wd / 2 + 1, Wd / 2 - 1):
        c = prim('cyl', 'col', M['concrete'], loc=(0, y, H / 2 + 0.3), vertices=16, radius=0.75, depth=H)
        smooth(c)
        p.append(c)
        p.append(prim('cube', 'rail', M['steel'], loc=(0, y + (0.8 if y > 0 else -0.8), 1.3), scale=(L / 2, 0.04, 0.04)))
        for k in range(8):
            p.append(prim('cube', 'baluster', M['steel'], loc=(-L / 2 + 1.3 + k * 2.6, y + (0.8 if y > 0 else -0.8), 0.95), scale=(0.03, 0.03, 0.4)))
    for y in (-18, 0, 18):  # مراوح سقفية ومصابيح
        p.append(prim('cyl', 'fan', M['dark'], loc=(0, y, H - 0.4), vertices=20, radius=0.8, depth=0.12))
    glow = [prim('cube', 'light', M['glow'], loc=(x, y, H - 0.05), scale=(1.4, 0.25, 0.03)) for x in (-6, 6) for y in (-26, -9, 9, 26)]
    return join(p, 'JamaratLevel'), join(glow, 'JamaratLevelGlow')


def jamrah_wall(M):
    p = []
    # حوض بيضاوي منخفض بحافة وسور
    ring = []
    n = 48
    for i in range(n):
        a = i / n * 2 * math.pi
        ring.append(prim('cube', 'rim', M['concrete'], loc=(math.cos(a) * 16, math.sin(a) * 5.2, 0.6), rot=(0, 0, a + math.pi / 2), scale=(1.1, 0.25, 0.6)))
    p += ring
    basin = prim('cyl', 'basin', M['gravelMat'], loc=(0, 0, 0.15), vertices=48, radius=1, depth=0.3)
    basin.scale = (15.8, 5.0, 1)
    apply_tf(basin)
    uv_world(basin, 1 / 3)
    p.append(basin)
    wall = prim('cube', 'wall', M['stoneTrim'], loc=(0, 0, 4.3), scale=(13, 1.2, 4.0))
    bevel(wall, 0.9, 6)
    uv_world(wall, 1 / 3)
    p.append(wall)
    return join(p, 'JamrahWall')


def sign(M, key, name):
    s = prim('cube', name, M[key], scale=(2.6, 0.05, 0.65))
    uv_rect(s, -2.6, 2.6, -0.65, 0.65)
    for l in s.data.uv_layers.active.data:
        l.uv.x = 1 - l.uv.x
    post = [prim('cyl', 'p', M['steel'], loc=(x, 0, -1.6), vertices=8, radius=0.06, depth=3.2) for x in (-2.2, 2.2)]
    return join([s] + post, name)


def build():
    reset()
    T = textures()
    M = {
        'tent': mat('TentFabric', tex=T['tent'], normal_tex=T['tent_n'], rough=0.9, double=True),
        'tentTrim': mat('TentTrim', (0.12, 0.38, 0.30, 1), 0.8),
        'granite': mat('Granite', tex=T['granite'], normal_tex=T['granite_n'], rough=0.85),
        'concrete': mat('Concrete', tex=T['concrete'], rough=0.8),
        'white': mat('WhitePaint', (0.96, 0.96, 0.95, 1), 0.5),
        'steel': mat('Steel', (0.72, 0.73, 0.75, 1), 0.35, 1.0),
        'dark': mat('Dark', (0.15, 0.15, 0.16, 1), 0.5),
        'glow': mat('FloodGlow', (1, 0.95, 0.85, 1), 0.3, emit=(1, 0.93, 0.8, 1), emit_strength=8.0),
        'facade': mat('Facade', tex=T['facade'], rough=0.6),
        'stoneTrim': mat('StoneTrim', (0.86, 0.82, 0.74, 1), 0.6),
        'domeGreen': mat('DomeGreen', (0.10, 0.40, 0.32, 1), 0.35, 0.3),
        'gravelMat': mat('GroundGravel', tex=T['gravel'], normal_tex=T['gravel_n'], rough=0.95),
        'sandMat': mat('GroundSand', tex=T['sand'], normal_tex=T['sand_n'], rough=0.95),
        'bag': mat('Bag', (0.85, 0.85, 0.82, 1), 0.7),
        'pebble0': mat('Pebble0', (0.35, 0.33, 0.30, 1), 0.7),
        'pebble1': mat('Pebble1', (0.48, 0.44, 0.40, 1), 0.7),
        'pebble2': mat('Pebble2', (0.26, 0.24, 0.22, 1), 0.7),
    }
    for k in ('arafat', 'mina', 'muz', 'peb'):
        M['sign_' + k] = mat('MSign_' + k, tex=T['sign_' + k], rough=0.4)
    objs = []
    objs.append(arafat_tent(M))
    objs.append(jabal_rahmah(M))
    objs.append(mosque_body(M, 'NamirahMosque', (90, 45, 14)))
    objs.append(mist_pole(M))
    objs.append(mosque_body(M, 'MashaarMosque', (46, 28, 11)))
    lt, ltg = light_tower(M)
    objs += [lt, ltg]
    objs.append(pebble_spot(M))
    objs.append(mina_tent(M))
    jl, jlg = jamarat_level(M)
    objs += [jl, jlg]
    objs.append(jamrah_wall(M))
    for key, name in (('sandMat', 'GroundSand'), ('gravelMat', 'GroundGravel')):
        g = prim('plane', name, M[key], scale=(2, 2, 1))
        uv_world(g, 1 / 4)
        objs.append(g)
    for k, n in (('arafat', 'SignArafat'), ('mina', 'SignMina'), ('muz', 'SignMuzdalifah'), ('peb', 'SignPebbles')):
        objs.append(sign(M, 'sign_' + k, n))
    for i, o in enumerate(objs):  # تباعد للمعاينة فقط (يُصفَّر عند الاستنساخ في التطبيق)
        o.location.x += i * 120
    export('mashaer.glb', objs)


if __name__ == '__main__':
    build()
