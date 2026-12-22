"""بيئة المسجد الحرام حول المطاف (وحدات تُكرَّر داخل التطبيق):
- ArcadeBay: وحدة رواق بطابقين بأقواس مدببة وأعمدة رخامية وقبة صغيرة على السطح وفانوس معلّق
- Minaret: مئذنة بقاعدة مربعة وجذع مثمن وشرفتين ورأس بقبة وهلال ذهبي
- ClockTower: برج الساعة بواجهات الساعة والقمة الذهبية
- ZamzamStation: موزعات ماء زمزم الحديثة (حافظات معدنية بصنابير، أكواب، لوحة، سلة)
الوحدات مبنية بحيث تكون الواجهة الداخلية عند y=0 والعمق نحو +Y (= ‎-Z في three.js).
"""
import math

import bpy  # noqa
import bmesh
import numpy as np
from mathutils import Vector

from common import (Image, ImageDraw, ImageFilter, apply_mods, apply_tf, arabic_text_img, bevel, boolean, export,
                    extrude_polygon, join, lathe, link, mat, mesh_obj, noise2d, normal_from_height, pointed_arch_pts, prim,
                    reset, save_img, smooth, tileable, uv_rect, uv_world)
from build_mosque import arch_prism, arch_ring

BW = 6.8      # عرض الوحدة
DEPTH = 12.0
H1, H2 = 9.6, 16.0


def textures():
    T = {}
    S = 512
    n = noise2d(S, S, (4, 16, 64), (0.4, 0.35, 0.25), 41)
    yy, xx = np.mgrid[0:S, 0:S].astype(np.float32)
    veins = np.abs(np.sin((xx * 0.6 + yy * 0.8 + noise2d(S, S, (16, 64, 128), (0.5, 0.3, 0.2), 42) * 140) / 22))
    m = 236 - n * 12 - np.clip(1 - veins * 12, 0, 1) * 22
    T['stone'] = save_img('haram_stone.jpg', tileable(np.stack([m + 2, m - 2, m - 10], -1)))
    T['stone_n'] = save_img('haram_stone_n.jpg', normal_from_height(tileable(n) * 1.2, 1.2))
    g = 150 - n * 20
    T['band'] = save_img('haram_band.jpg', tileable(np.stack([g + 10, g, g - 14], -1)))
    # لوحة «ماء زمزم»
    im = Image.new('RGB', (1024, 256), (12, 74, 60))
    d = ImageDraw.Draw(im)
    d.rectangle((6, 6, 1017, 249), outline=(214, 178, 96), width=8)
    ti = arabic_text_img('ماء زمزم', 150, 230, (255, 255, 255, 255), w_px=600)
    im.paste(ti, (212, 10), ti)
    T['sign'] = save_img('zamzam_sign.jpg', im)
    # واجهة الساعة
    im = Image.new('RGB', (512, 512), (240, 244, 240))
    d = ImageDraw.Draw(im)
    d.ellipse((10, 10, 502, 502), outline=(30, 90, 60), width=14)
    for i in range(12):
        a = i / 12 * 2 * math.pi
        x0, y0 = 256 + math.sin(a) * 210, 256 - math.cos(a) * 210
        x1, y1 = 256 + math.sin(a) * 175, 256 - math.cos(a) * 175
        d.line((x0, y0, x1, y1), fill=(20, 60, 40), width=12 if i % 3 == 0 else 6)
    d.line((256, 256, 256, 120), fill=(20, 20, 20), width=14)
    d.line((256, 256, 350, 300), fill=(20, 20, 20), width=10)
    ti = arabic_text_img('الله أكبر', 64, 90, (20, 90, 60, 255), w_px=260)
    im.paste(ti, (126, 300), ti)
    T['clock'] = save_img('clock_face.jpg', im)
    # فولاذ مصقول بخطوط فرشاة
    st = 200 + noise2d(256, 256, (1, 2, 64), (0.3, 0.3, 0.4), 43) * 40
    st = st + np.sin(np.arange(256)[None, :] * 3.0) * 3
    T['steel'] = save_img('steel.jpg', np.stack([st, st + 2, st + 4], -1))
    return T


def merlons(y, z, width, m, count=9, size=0.55):
    parts = []
    for i in range(count):
        x = -width / 2 + (i + 0.5) * width / count
        parts.append(prim('cube', 'mer', m, loc=(x, y, z + size / 2), scale=(size / 2.6, 0.18, size / 2)))
        c = prim('cone', 'merTip', m, loc=(x, y, z + size + 0.12), scale=(size / 2.8, 0.2, 0.25), vertices=4, radius1=1, depth=1)
        parts.append(c)
    return parts


def arcade_bay(M):
    parts = []
    # الطابق الأرضي: واجهة بقوس مدبب
    f1 = prim('cube', 'face1', M['stone'], loc=(0, 0.45, H1 / 2), scale=(BW / 2, 0.45, H1 / 2))
    boolean(f1, arch_prism('c1', BW - 1.0, 5.6, 2.5, 2.0, bottom=-1))
    uv_world(f1, 1 / 3)
    parts.append(f1)
    r1 = arch_ring('ring1', BW - 1.0, 5.6, 2.5, 0.22, 0.06, M['band'])
    r1.location = (0, -0.03, 0)
    apply_tf(r1)
    parts.append(r1)
    # عمود رخامي ملاصق للدعامة (نصف عند كل حافة حتى تكتمل الأعمدة بين الوحدات)
    for sx in (-1, 1):
        col = lathe('col', [(0.30, 0.3), (0.29, 3.0), (0.27, 5.2)], 16, M['stone'])
        col.location = (sx * (BW / 2 - 0.5), -0.25, 0)
        apply_tf(col)
        cap = lathe('cap', [(0.27, 5.2), (0.38, 5.45), (0.42, 5.6)], 8, M['band'], close_top=True)
        cap.location = (sx * (BW / 2 - 0.5), -0.25, 0)
        apply_tf(cap)
        base = prim('cube', 'cbase', M['band'], loc=(sx * (BW / 2 - 0.5), -0.25, 0.15), scale=(0.4, 0.4, 0.15))
        smooth(col)
        parts += [col, cap, base]
    # بلاطة السقف الأول وشريط حجري
    parts.append(prim('cube', 'slab1', M['stone'], loc=(0, DEPTH / 2, H1 - 0.3), scale=(BW / 2, DEPTH / 2, 0.3)))
    parts.append(prim('cube', 'band1', M['band'], loc=(0, -0.05, H1 - 0.2), scale=(BW / 2, 0.08, 0.2)))
    # الطابق الأول: درابزين وقوس أصغر
    f2 = prim('cube', 'face2', M['stone'], loc=(0, 0.4, (H1 + H2) / 2), scale=(BW / 2, 0.4, (H2 - H1) / 2))
    boolean(f2, arch_prism('c2', BW - 1.4, H1 + 3.4, 2.0, 2.0, bottom=H1 + 1.0))
    uv_world(f2, 1 / 3)
    parts.append(f2)
    r2 = arch_ring('ring2', BW - 1.4, H1 + 3.4, 2.0, 0.18, 0.06, M['band'])
    r2.location = (0, -0.03, 0)
    apply_tf(r2)
    parts.append(r2)
    for i in range(9):  # درابزين
        x = -BW / 2 + 0.9 + i * (BW - 1.8) / 8
        parts.append(prim('cyl', 'bal', M['stone'], loc=(x, 0.1, H1 + 0.5), vertices=8, radius=0.07, depth=0.9))
    parts.append(prim('cube', 'rail', M['band'], loc=(0, 0.1, H1 + 1.0), scale=(BW / 2 - 0.7, 0.12, 0.06)))
    parts.append(prim('cube', 'slab2', M['stone'], loc=(0, DEPTH / 2, H2 - 0.25), scale=(BW / 2, DEPTH / 2, 0.25)))
    parts.append(prim('cube', 'band2', M['band'], loc=(0, -0.05, H2 - 0.2), scale=(BW / 2, 0.08, 0.2)))
    # شرفات السطح وقبة صغيرة
    parts += merlons(0.1, H2, BW, M['stone'])
    dome = lathe('dome', [(1.6, H2), (1.55, H2 + 0.5), (1.2, H2 + 1.3), (0.6, H2 + 1.85), (0.0, H2 + 2.05)], 24, M['stone'])
    dome.location = (0, 5.0, 0)
    apply_tf(dome)
    smooth(dome)
    drum = lathe('drum', [(1.7, H2), (1.7, H2 + 0.4)], 24, M['band'])
    drum.location = (0, 5.0, 0)
    apply_tf(drum)
    fin = prim('sphere', 'fin', M['gold'], loc=(0, 5.0, H2 + 2.25), scale=(0.12, 0.12, 0.18), segments=12, ring_count=8)
    parts += [dome, drum, fin]
    # الجدار الخلفي والسقف الداخلي (داكن قليلاً)
    parts.append(prim('cube', 'back', M['shade'], loc=(0, DEPTH, H2 / 2), scale=(BW / 2, 0.3, H2 / 2)))
    for o in parts:
        if o.name.startswith(('face', 'slab', 'back')):
            uv_world(o, 1 / 3)
    bay = join(parts, 'ArcadeBay')
    # فانوس معلّق داخل القوس
    lb = lathe('lamp', [(0.0, -0.45), (0.16, -0.35), (0.22, -0.1), (0.2, 0.15), (0.1, 0.3), (0.0, 0.35)], 8, M['brass'])
    lb.location = (0, 1.2, 7.1)
    apply_tf(lb)
    lg = lathe('lampg', [(0.0, -0.3), (0.18, -0.15), (0.19, 0.1), (0.0, 0.22)], 8, M['glow'])
    lg.location = (0, 1.2, 7.1)
    apply_tf(lg)
    ch = prim('cyl', 'chain', M['brass'], loc=(0, 1.2, 8.3), vertices=6, radius=0.012, depth=1.6)
    lamp = join([lb, ch], 'ArcadeLamp')
    return bay, lamp, lg


def minaret(M):
    p = []
    p.append(prim('cube', 'mbase', M['stone'], loc=(0, 0, 10), scale=(3.2, 3.2, 10)))
    for side in range(4):  # أقواس زخرفية على القاعدة
        a = side * math.pi / 2
        r = arch_ring('mar', 2.6, 12.5, 1.6, 0.18, 0.08, M['band'])
        r.rotation_euler = (0, 0, a)
        r.location = (math.sin(a) * 3.22, -math.cos(a) * 3.22, 0)
        apply_tf(r)
        p.append(r)
    p.append(prim('cube', 'mband', M['band'], loc=(0, 0, 20.2), scale=(3.35, 3.35, 0.25)))
    sh1 = lathe('shaft1', [(2.6, 20.4), (2.5, 40), (2.4, 54)], 8, M['stone'])
    p.append(sh1)
    def balcony(z, r):
        out = [lathe('corbel', [(r - 0.9, z - 1.4), (r - 0.6, z - 0.9), (r - 0.2, z - 0.4), (r + 0.2, z)], 16, M['band']),
               lathe('floor', [(r + 0.2, z), (r + 0.2, z + 0.25)], 16, M['stone'], close_top=True)]
        for i in range(24):
            a = i / 24 * 2 * math.pi
            out.append(prim('cyl', 'post', M['stone'], loc=(math.cos(a) * (r + 0.1), math.sin(a) * (r + 0.1), z + 0.75), vertices=6, radius=0.06, depth=1.0))
        out.append(prim('torus', 'rail', M['band'], loc=(0, 0, z + 1.25), major_radius=r + 0.1, minor_radius=0.07, major_segments=32, minor_segments=6))
        return out
    # أحزمة خضراء تحت الشرفات وفوق القاعدة (كما في مآذن المسجد الحرام)
    for z, r in ((20.9, 2.75), (52.4, 2.68), (72.5, 2.2), (81.2, 1.75)):
        p.append(lathe('gband', [(r, z), (r + 0.06, z + 0.35), (r + 0.06, z + 0.9), (r, z + 1.25)], 16, M['green']))
    p += balcony(54.2, 2.6)
    sh2 = lathe('shaft2', [(2.1, 54.4), (2.0, 66), (1.9, 74)], 8, M['stone'])
    p.append(sh2)
    p += balcony(74.2, 2.1)
    top = lathe('top', [(1.6, 74.4), (1.6, 82)], 16, M['stone'])
    p.append(top)
    for i in range(8):
        a = i / 8 * 2 * math.pi
        p.append(prim('cube', 'twin', M['glow'], loc=(math.cos(a) * 1.58, math.sin(a) * 1.58, 78.5), rot=(0, 0, a), scale=(0.03, 0.35, 1.4)))
    p.append(lathe('cap', [(1.85, 82), (1.85, 82.5), (1.6, 82.6)], 16, M['band']))
    p.append(lathe('cone', [(1.6, 82.6), (1.5, 84.5), (1.1, 87.5), (0.5, 90.5), (0.08, 92.5)], 16, M['green']))
    p.append(prim('sphere', 'ball', M['gold'], loc=(0, 0, 93.2), scale=(0.35, 0.35, 0.35), segments=12, ring_count=8))
    # هلال ذهبي
    cres = prim('torus', 'crescent', M['gold'], loc=(0, 0, 95.0), rot=(math.pi / 2, 0, 0), major_radius=1.0, minor_radius=0.14, major_segments=32, minor_segments=8)
    bm = bmesh.new()
    bm.from_mesh(cres.data)
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.z < 94.6 and abs(v.co.x) < 0.55], context='VERTS')
    bm.to_mesh(cres.data)
    bm.free()
    p.append(cres)
    for o in p:
        if o.name.startswith(('ball', 'crescent', 'cone', 'shaft')):
            smooth(o)
    return join(p, 'Minaret')


def clock_tower(M):
    p = []
    p.append(prim('cube', 'podium', M['stone'], loc=(0, 0, 30), scale=(45, 45, 30)))
    p.append(prim('cube', 't1', M['stone'], loc=(0, 0, 120), scale=(24, 24, 60)))
    p.append(prim('cube', 't2', M['stone'], loc=(0, 0, 215), scale=(20, 20, 35)))
    for k in range(4):
        a = k * math.pi / 2
        f = prim('plane', 'face', M['clock'], scale=(19, 19, 1))
        f.rotation_euler = (-math.pi / 2, 0, 0)
        apply_tf(f)
        uv_rect(f, -19, 19, -19, 19)
        for l in f.data.uv_layers.active.data:
            l.uv.x = 1 - l.uv.x
        f.rotation_euler = (0, 0, a + math.pi)
        f.location = (math.sin(a) * 20.1, -math.cos(a) * 20.1, 222)
        apply_tf(f)
        p.append(f)
    p.append(prim('cube', 't3', M['stone'], loc=(0, 0, 262), scale=(14, 14, 12)))
    p.append(lathe('spire', [(9, 274), (6, 290), (3, 320), (1.2, 350), (0.3, 365)], 16, M['gold']))
    p.append(prim('torus', 'cres', M['gold'], loc=(0, 0, 372), rot=(math.pi / 2, 0, 0), major_radius=5, minor_radius=0.8, major_segments=24, minor_segments=8))
    for o in p:
        uv_world(o, 1 / 6) if o.name.startswith(('podium', 't')) else None
    return join(p, 'ClockTower')


def zamzam_station(M):
    p = []
    p.append(prim('cube', 'zbase', M['granite'], loc=(0, 0, 0.35), scale=(2.4, 0.45, 0.35)))
    for i in range(4):
        x = -1.65 + i * 1.1
        body = lathe('cooler', [(0.0, 0.7), (0.36, 0.7), (0.38, 0.75), (0.38, 1.45), (0.33, 1.55), (0.1, 1.6), (0.0, 1.6)], 32, M['steel'])
        body.location = (x, 0, 0)
        apply_tf(body)
        smooth(body)
        band = prim('torus', 'zband', M['green'], loc=(x, 0, 1.25), major_radius=0.385, minor_radius=0.025, major_segments=32, minor_segments=6)
        tap = prim('cube', 'tap', M['steel'], loc=(x, -0.42, 0.92), scale=(0.04, 0.08, 0.03))
        tap2 = prim('cyl', 'spout', M['steel'], loc=(x, -0.48, 0.88), vertices=8, radius=0.015, depth=0.08)
        p += [body, band, tap, tap2]
    # موزّع الأكواب وأكواب مكدّسة
    p.append(prim('cyl', 'cupTube', M['steel'], loc=(2.05, -0.1, 1.15), vertices=16, radius=0.07, depth=0.9))
    for k in range(6):
        p.append(lathe('cup', [(0.0, 0.0), (0.026, 0.0), (0.036, 0.095), (0.0, 0.095)], 12, M['cup']))
        p[-1].location = (-0.4 + k * 0.08, -0.32, 0.7 + (k % 2) * 0.0)
        apply_tf(p[-1])
    # لوحة الإرشاد
    for sx in (-1, 1):
        p.append(prim('cyl', 'post', M['steel'], loc=(sx * 2.2, 0.2, 1.4), vertices=8, radius=0.04, depth=2.8))
    sign = prim('cube', 'zsign', M['sign'], loc=(0, 0.2, 2.55), scale=(1.9, 0.04, 0.48))
    uv_rect(sign, -1.9, 1.9, 2.55 - 0.48, 2.55 + 0.48)  # تُقرأ من جهة الصنابير (‎-Y)
    p.append(sign)
    p.append(prim('cyl', 'bin', M['steel'], loc=(2.6, -0.2, 0.45), vertices=16, radius=0.22, depth=0.9))
    return join(p, 'ZamzamStation')


def build():
    reset()
    T = textures()
    M = {
        'stone': mat('HaramStone', tex=T['stone'], normal_tex=T['stone_n'], rough=0.45),
        'band': mat('HaramBand', tex=T['band'], rough=0.55),
        'shade': mat('HaramShade', (0.42, 0.38, 0.33, 1), 0.8),
        'gold': mat('Gold', (0.86, 0.68, 0.30, 1), 0.25, 1.0),
        'brass': mat('Brass', (0.72, 0.55, 0.28, 1), 0.35, 1.0),
        'glow': mat('LampGlow', (1.0, 0.86, 0.6, 1), 0.3, emit=(1.0, 0.82, 0.5, 1), emit_strength=5.0),
        'green': mat('Green', (0.08, 0.36, 0.28, 1), 0.4, 0.3),
        'clock': mat('ClockFace', tex=T['clock'], rough=0.4, emit=(1, 1, 1, 1), emit_strength=0.4),
        'steel': mat('Steel', tex=T['steel'], rough=0.25, metal=1.0),
        'granite': mat('Granite', (0.22, 0.21, 0.2, 1), 0.35),
        'cup': mat('Cup', (0.97, 0.97, 0.96, 1), 0.35),
        'sign': mat('ZamzamSign', tex=T['sign'], rough=0.4, emit=(1, 1, 1, 1), emit_strength=0.25),
    }
    # تفعيل توهج اللوحتين من النسيج
    for k in ('clock', 'sign'):
        nt = M[k].node_tree
        nt.links.new([n for n in nt.nodes if n.type == 'TEX_IMAGE'][0].outputs['Color'], nt.nodes['Principled BSDF'].inputs['Emission Color'])
    bay, lamp, lampg = arcade_bay(M)
    lamp_all = join([lamp, lampg], 'ArcadeLamp')
    mn = minaret(M)
    mn.location.x = 20
    ct = clock_tower(M)
    ct.location.x = 150
    zz = zamzam_station(M)
    zz.location.x = -15
    export('haram_env.glb', [bay, lamp_all, mn, ct, zz])


if __name__ == '__main__':
    build()
