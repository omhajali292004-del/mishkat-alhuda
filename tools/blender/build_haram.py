"""المسجد الحرام حول المطاف بتخطيطه الحقيقي (haram.glb):
- HaramCourt: صحن المطاف (رخام أبيض ببلاطات) بحدود «المطاف» من OpenStreetMap (العلاقة 12792656)
- Portico: الرواق العثماني على حافة الصحن: أعمدة رخامية وأقواس مدببة وصفّان من القباب
- PorticoDomes / Finials: قباب الرواق ورؤوسها الذهبية
- PorticoFloor: أرضية الرواق بالسجاد
- MatafBldg: مبنى توسعة المطاف خلف الرواق بطوابقه وأقواسه وأعمدته المزدوجة وشرفات السطح
- Interior / Lamps: داخل المبنى المضاء والفوانيس
الإحداثيات بإطار المشهد (الكعبة في الأصل، 1 م = 1 وحدة) فتوضع في three.js عند الأصل بلا تحويل.
"""
import json
import math
import os

import bpy  # noqa
import numpy as np
import mapbox_earcut as earcut
from shapely.geometry import Polygon

from common import (TEX, Image, ImageFilter, uv_rect, apply_tf, export, extrude_polygon, join, lathe, link, mat, mesh_obj, noise2d,
                    normal_from_height, pointed_arch_pts, prim, reset, save_img, smooth, tileable, uv_world)

# حدود المطاف من OSM (إطار المشهد x شرق، z جنوب) بعد حذف نتوءين عند ممرّي المسعى
MATAF = [(63.5, -58.0), (60.5, -63.9), (56.6, -71.1), (44.2, -65.8), (22.6, -73.3), (0.4, -80.9), (-33.0, -64.1),
         (-66.8, -46.9), (-74.0, -24.5), (-80.1, -4.3), (-63.8, 30.0), (-47.1, 63.2), (-25.5, 70.6), (-4.2, 77.4),
         (11.4, 69.1), (17.4, 66.1), (22.3, 63.7), (36.7, 56.5), (63.5, 32.7), (64.0, -12.7)]

HD = os.environ.get('HD') == '1'   # نسخة فخمة للأجهزة القوية (haram_hd.glb)
FW = 6.6 if HD else 8.0   # عرض وحدة الواجهة
AN = 14 if HD else 7      # نقاط قوس الواجهة
PN = 16 if HD else 8      # نقاط أقواس الرواق ومبنى المطاف
SEG = 18 if HD else 8     # أضلاع الأعمدة
DSEG = 28 if HD else 12   # أضلاع القباب
DP = 9.2          # عمق الرواق (صفّا قباب)
BAYO = 4.6        # عرض وحدة الرواق
D0 = DP + 1.0     # بعد واجهة مبنى المطاف عن الصحن
BAYM = 7.2        # عرض وحدة مبنى المطاف
LV = [0.0, 8.4, 15.0, 21.0]   # مناسيب الطوابق
TOP, RIM = 22.2, 23.6


def court_poly():
    p = Polygon(MATAF).buffer(0)
    p = p.buffer(7, join_style=1).buffer(-7, join_style=1)      # تدوير الزوايا المقعرة
    p = p.buffer(-6, join_style=1).buffer(6, join_style=1)      # والمحدبة
    return p.simplify(0.15)


def bl(x, z, h=0.0):
    return (x, -z, h)


# ------------------------------------------------------------------ الأنسجة
def textures():
    T = {}
    S = 512
    yy, xx = np.mgrid[0:S, 0:S].astype(np.float32)
    # حجر الرواق العثماني: مداميك رمادية دافئة (المربع = 2 م)
    n = noise2d(S, S, (4, 16, 64), (0.45, 0.35, 0.2), 71)
    course = (yy % 116 < 3).astype(np.float32)
    row = (yy // 116).astype(int)
    vert = (((xx + row * 97) % 205) < 3).astype(np.float32)
    joints = np.clip(course + vert, 0, 1)
    blk = noise2d(S, S, (2, 4, 8), (0.6, 0.3, 0.1), 72)
    g = 196 - n * 22 - blk * 16 - joints * 46
    T['otto'] = save_img('otto_stone_c.jpg', tileable(np.stack([g + 6, g + 1, g - 10], -1)))
    T['otto_n'] = save_img('otto_stone_n.jpg', normal_from_height(tileable(n * 0.6 - joints * 1.4), 1.6))
    # قباب: جصّ رمادي فاتح بتبقيع خفيف
    n2 = noise2d(S, S, (8, 32, 128), (0.4, 0.35, 0.25), 73)
    g = 214 - n2 * 18
    T['dome'] = save_img('otto_dome_c.jpg', tileable(np.stack([g, g + 1, g + 3], -1)))
    # حجر مبنى المطاف: بيج فاتح بعروق رخامية ومداميك رفيعة (المربع = 3 م)
    n3 = noise2d(S, S, (4, 16, 64), (0.4, 0.35, 0.25), 74)
    veins = np.abs(np.sin((xx * 0.7 + yy * 0.5 + noise2d(S, S, (16, 64, 128), (0.5, 0.3, 0.2), 75) * 160) / 26))
    j3 = ((yy % 128) < 2).astype(np.float32) + ((((xx + (yy // 128) * 128) % 256) < 2)).astype(np.float32)
    g = 232 - n3 * 10 - np.clip(1 - veins * 10, 0, 1) * 16 - np.clip(j3, 0, 1) * 34
    T['mtf'] = save_img('mtf_stone_c.jpg', tileable(np.stack([g + 3, g - 2, g - 12], -1)))
    T['mtf_n'] = save_img('mtf_stone_n.jpg', normal_from_height(tileable(n3 * 0.5 - np.clip(j3, 0, 1) * 1.2), 1.4))
    # رخام الصحن: بلاطات 1.2 م بفواصل رمادية رفيعة وعروق ناعمة (النسيج = 4.8 م)
    S2 = 1024
    y2, x2 = np.mgrid[0:S2, 0:S2].astype(np.float32)
    n4 = noise2d(S2, S2, (4, 16, 64), (0.4, 0.35, 0.25), 76)
    v4 = np.abs(np.sin((x2 * 0.35 + y2 * 0.9 + noise2d(S2, S2, (8, 32, 128), (0.5, 0.3, 0.2), 77) * 260) / 34))
    tile = ((x2 % 256 < 2) | (y2 % 256 < 2)).astype(np.float32)
    tid = (x2 // 256) * 7 + (y2 // 256) * 3
    shade = np.sin(tid * 1.7) * 3
    g = 244 - n4 * 7 - np.clip(1 - v4 * 14, 0, 1) * 12 - tile * 40 + shade
    T['court'] = save_img('court_marble_c.jpg', tileable(np.stack([g - 1, g, g + 2], -1)))
    T['court_n'] = save_img('court_marble_n.jpg', normal_from_height(-tile * 1.5, 1.0))
    # السقف الداخلي: كريمي بزخرفة مربعات غائرة
    c = 222 - noise2d(S, S, (4, 16, 64), (0.4, 0.35, 0.25), 78) * 10
    grid = (((xx % 128) < 6) | ((yy % 128) < 6)).astype(np.float32)
    c = c - grid * 30
    T['ceil'] = save_img('mtf_ceil_c.jpg', tileable(np.stack([c + 4, c, c - 12], -1)))
    # الداخل المضاء: أعمدة خافتة وثريات (يُرى عبر الأقواس)
    im = np.zeros((256, 512, 3), np.float32) + np.array([150, 128, 96])
    for k in range(4):
        cx = 64 + k * 128
        im[:, cx - 10:cx + 10] = [205, 190, 160]
        im[40:52, cx - 40:cx + 40] = [255, 232, 180]
    im[200:, :] = [120, 100, 76]
    T['interior'] = save_img('mtf_interior_c.jpg', im)
    # زخارف محفورة: شبكة نجوم ثمانية (مربع النسيج = 3 م) للأفاريز والأشرطة
    S3 = 512
    y3, x3 = np.mgrid[0:S3, 0:S3].astype(np.float32)
    cell = 128
    u = (x3 % cell) - cell / 2; v = (y3 % cell) - cell / 2
    r = np.hypot(u, v); a = np.arctan2(v, u)
    star = r < (34 + 14 * np.cos(8 * a))                       # نجمة ثمانية
    ring = (np.abs(r - 50) < 3)
    u2 = ((x3 + cell / 2) % cell) - cell / 2; v2 = ((y3 + cell / 2) % cell) - cell / 2
    cross = (np.abs(u2) + np.abs(v2)) < 20                     # معيّن بين النجوم
    h = star * 1.0 + ring * .6 + cross * .8
    hb = np.array(Image.fromarray((h * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(2.2)), np.float32) / 255
    nb = noise2d(S3, S3, (8, 32, 128), (0.4, 0.35, 0.25), 79)
    g = 150 + hb * 46 - nb * 16
    T['oband'] = save_img('otto_band_c.jpg', tileable(np.stack([g + 4, g, g - 8], -1)))
    T['oband_n'] = save_img('otto_band_n.jpg', normal_from_height(hb * 3.0 + nb * .3, 2.4))
    g = 214 - hb * 10 - nb * 8
    gold = hb > .55
    col = np.stack([g + 4, g - 2, g - 14], -1)
    col[gold] = col[gold] * .55 + np.array([200, 160, 80]) * .45
    T['mband'] = save_img('mtf_band_c.jpg', tileable(col))
    T['mband_n'] = save_img('mtf_band_n.jpg', normal_from_height(hb * 2.6 + nb * .2, 2.0))
    # رخام الواجهة الخارجية: رمادي فاتح بعروق، وشرائط رمادية مخضرّة (المربع = 3 م)
    n5 = noise2d(S, S, (4, 16, 64), (0.4, 0.35, 0.25), 81)
    v5 = np.abs(np.sin((xx * 0.5 + yy * 0.9 + noise2d(S, S, (16, 64, 128), (0.5, 0.3, 0.2), 82) * 200) / 24))
    j5 = np.clip(((yy % 171) < 2).astype(np.float32) + ((((xx + (yy // 171) * 128) % 256) < 2)).astype(np.float32), 0, 1)
    g = 214 - n5 * 12 - np.clip(1 - v5 * 9, 0, 1) * 26 - j5 * 30
    T['gfac'] = save_img('gfac_c.jpg', tileable(np.stack([g - 2, g + 1, g + 1], -1)))
    T['gfac_n'] = save_img('gfac_n.jpg', normal_from_height(tileable(n5 * .4 - j5 * 1.2), 1.4))
    g = 118 - n5 * 18 - np.clip(1 - v5 * 9, 0, 1) * 14
    T['gband'] = save_img('gband_c.jpg', tileable(np.stack([g - 6, g + 6, g - 2], -1)))
    # مشربية/شبك النوافذ: شبكة نجوم داكنة يظهر خلفها ضوء خافت
    lat = np.zeros((S, S, 3), np.float32) + np.array([42, 40, 36])
    holes = (hb < .35) & (((xx % 64) - 32) ** 2 + ((yy % 64) - 32) ** 2 < 26 ** 2)
    lat[holes] = [92, 84, 66]
    T['screen'] = save_img('screen_c.jpg', lat)
    # باب البوابة: خشب داكن بإطارات وحشوات نحاسية
    door = np.zeros((S, S, 3), np.float32) + np.array([72, 46, 26])
    door *= (0.85 + 0.15 * noise2d(S, S, (2, 8, 64), (0.4, 0.4, 0.2), 83))[..., None]
    pan = (((xx % 128) < 8) | ((yy % 128) < 8) | ((xx % 256) < 10) | (hb > .6))
    door[pan] = [196, 150, 72]
    T['door'] = save_img('gate_door_c.jpg', door)
    return T


# ------------------------------------------------------------------ مساعدات
def arch_wall(name, w, z0, z1, cw, spring, rise, thick, m, y0=0.0, n=None):
    n = n or PN
    """جدار عرضه w من z0 إلى z1 تخترقه فتحة قوس مدبب عرضها cw تبدأ من z0."""
    arch = pointed_arch_pts(cw, spring, rise, n)
    pts = [(-w / 2, z0), (-cw / 2, z0)] + [(-cw / 2, spring - 0.001)] + arch[1:-1] + [(cw / 2, spring - 0.001), (cw / 2, z0), (w / 2, z0), (w / 2, z1), (-w / 2, z1)]
    return extrude_polygon(name, pts, thick, m, y0=y0)


def arch_band(name, cw, spring, rise, t, depth, m, y0=0.0, n=None):
    n = n or PN
    o = pointed_arch_pts(cw + t * 2, spring, rise + t * 1.15, n)
    i = pointed_arch_pts(cw, spring, rise, n)
    pts = [(-cw / 2 - t, spring - 0.3)] + o + [(cw / 2 + t, spring - 0.3), (cw / 2, spring - 0.3)] + i[::-1] + [(-cw / 2, spring - 0.3)]
    return extrude_polygon(name, pts, depth, m, y0=y0)


def box(name, m, x0, x1, y0, y1, z0, z1):
    return prim('cube', name, m, loc=((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), scale=((x1 - x0) / 2, (y1 - y0) / 2, (z1 - z0) / 2))


def rot90(ob, about=(0, 0)):
    """تدوير 90° حول z (لتحويل جدار XZ إلى جدار YZ)."""
    ob.rotation_euler = (0, 0, math.pi / 2)
    apply_tf(ob)
    return ob


def ring_samples(poly, spacing):
    """نقاط متساوية على الحد الخارجي مع اتجاه المماس (في مستوى Blender XY) ومتجه للخارج."""
    ring = poly.exterior
    L = ring.length
    n = max(8, round(L / spacing))
    out = []
    for i in range(n):
        d = (i + 0.5) * L / n
        p = ring.interpolate(d)
        a = ring.interpolate((d - 0.5) % L)
        b = ring.interpolate((d + 0.5) % L)
        tx, tz = b.x - a.x, b.y - a.y
        l = math.hypot(tx, tz)
        tx, tz = tx / l, tz / l
        nx, nz = tz, -tx
        if poly.contains(type(p)(p.x + nx * 0.5, p.y + nz * 0.5)):
            nx, nz = -nx, -nz
        bx, by, _ = bl(p.x, p.y)
        # في Blender: محور x المحلي = المماس، y المحلي = للخارج
        ux, uy = tx, -tz
        vx, vy = nx, -nz
        if ux * vy - uy * vx < 0:   # نحافظ على نظام يميني (x × y = z)
            ux, uy = -ux, -uy
        out.append((bx, by, math.atan2(uy, ux)))
    return out, L / n


def stamp(module, samples, name, sx=1.0):
    """نسخ وحدة على امتداد الحلقة ثم دمج النسخ."""
    obs = []
    for x, y, a in samples:
        o = bpy.data.objects.new(name, module.data)
        link(o)
        o.location = (x, y, 0)
        o.rotation_euler = (0, 0, a)
        o.scale = (sx, 1, 1)
        obs.append(o)
    return join(obs, name)


def flat_mesh(name, geom, h, scale, m):
    V, F, UV = [], [], []
    for g in (geom.geoms if hasattr(geom, 'geoms') else [geom]):
        rings = [np.array(g.exterior.coords[:-1])] + [np.array(r.coords[:-1]) for r in g.interiors]
        allp = np.concatenate(rings).astype(np.float64)
        ends = np.cumsum([len(r) for r in rings]).astype(np.uint32)
        tris = earcut.triangulate_float64(allp, ends).reshape(-1, 3)
        n0 = len(V)
        V += [bl(x, z, h) for x, z in allp]
        UV += [(x / scale, -z / scale) for x, z in allp]
        for a, b, c in tris:
            (xa, ya, _), (xb, yb, _), (xc, yc, _) = V[n0 + a], V[n0 + b], V[n0 + c]
            F.append((n0 + a, n0 + b, n0 + c) if (xb - xa) * (yc - ya) - (yb - ya) * (xc - xa) > 0 else (n0 + a, n0 + c, n0 + b))
    ob = mesh_obj(name, V, F, m, smooth=False)
    me = ob.data
    me.uv_layers.new()
    uv = me.uv_layers.active.data
    for poly in me.polygons:
        for li in poly.loop_indices:
            uv[li].uv = UV[me.loops[li].vertex_index]
    return ob


# ------------------------------------------------------------------ الرواق العثماني
def portico_module(M, w):
    P, Dm, G = [], [], []
    cw = w - 0.7
    spring = 4.95
    rise = cw * 0.55
    # الأعمدة: عند الحافة اليسرى لكل وحدة في الصفوف الثلاثة (الوحدة التالية تكمل)
    for yc in (0.0, DP / 2, DP):
        x = -w / 2
        P.append(box('plinth', M['otto'], x - 0.36, x + 0.36, yc - 0.36, yc + 0.36, 0, 0.5))
        sh = lathe('shaft', [(0.27, 0.5), (0.26, 2.0), (0.24, 4.3)], SEG, M['col'])
        sh.location = (x, yc, 0); apply_tf(sh); smooth(sh); P.append(sh)
        cap = lathe('cap', [(0.24, 4.3), (0.3, 4.5), (0.38, 4.7), (0.42, 4.75)], 8, M['col'], close_top=True)
        cap.location = (x, yc, 0); apply_tf(cap); P.append(cap)
        P.append(box('imp', M['otto'], x - 0.4, x + 0.4, yc - 0.4, yc + 0.4, 4.75, spring))
    # جدران الأقواس الطولية (الواجهة والصف الأوسط والخلفي)
    for yc, t in ((0.0, 0.7), (DP / 2, 0.5), (DP, 0.6)):
        P.append(arch_wall('aw', w, 4.75, 7.45, cw, spring, rise, t, M['otto'], y0=yc))
        P.append(arch_band('ab', cw, spring, rise, 0.2, t + 0.06, M['band'], y0=yc))
    # الأقواس العرضية بين الصفوف
    for yc in (DP / 4, 3 * DP / 4):
        a = rot90(arch_wall('tw', DP / 2, 4.75, 7.45, DP / 2 - 0.7, spring, (DP / 2 - 0.7) * 0.55, 0.5, M['otto']))
        a.location = (-w / 2, yc, 0); apply_tf(a); P.append(a)
    # الكورنيش والشرفات
    P.append(box('corn', M['band'], -w / 2, w / 2, -0.55, 0.0, 7.45, 7.75))
    P.append(box('corn2', M['otto'], -w / 2, w / 2, -0.45, 0.0, 7.75, 7.95))
    P.append(box('par', M['otto'], -w / 2, w / 2, -0.4, -0.1, 7.95, 8.5))
    for i in range(4):
        x = -w / 2 + (i + 0.5) * w / 4
        P.append(box('mer', M['otto'], x - 0.22, x + 0.22, -0.38, -0.12, 8.5, 8.95))
    # السطح والسقف
    P.append(box('roof', M['otto'], -w / 2, w / 2, -0.35, DP + 0.6, 7.45, 7.95))
    for o in P:
        if o.name.startswith(('aw', 'tw', 'plinth', 'imp', 'corn', 'par', 'mer', 'roof', 'ab')):
            uv_world(o, 0.5)
    ceil = box('ceil', M['ceil'], -w / 2, w / 2, -0.3, DP + 0.3, 7.40, 7.44)
    uv_world(ceil, 0.25)
    P.append(ceil)
    # قبتان لكل وحدة على رقبتين مثمنتين
    for yc in (DP / 4, 3 * DP / 4):
        dr = lathe('drum', [(1.95, 7.9), (1.95, 8.55), (1.85, 8.6)], 8, M['otto'], close_top=False)
        dr.location = (0, yc, 0); dr.rotation_euler = (0, 0, math.pi / 8); apply_tf(dr); uv_world(dr, 0.5); P.append(dr)
        prof = [(1.84, 8.6)] + [(1.84 * math.cos(t), 8.6 + 1.9 * math.sin(t)) for t in np.linspace(0.15, math.pi / 2 - 0.05, 6)] + [(0.0, 10.5)]
        d = lathe('dome', prof, DSEG, M['dome'])
        d.location = (0, yc, 0); apply_tf(d); smooth(d); Dm.append(d)
        f = lathe('alem', [(0.0, 10.45), (0.1, 10.5), (0.14, 10.65), (0.1, 10.8), (0.04, 10.85), (0.05, 11.0), (0.0, 11.3)], 8, M['gold'])
        f.location = (0, yc, 0); apply_tf(f); G.append(f)
    # فانوس نحاسي معلّق في قوس الواجهة
    lb = lathe('lamp', [(0.0, -0.45), (0.17, -0.35), (0.23, -0.1), (0.21, 0.15), (0.1, 0.32), (0.0, 0.36)], 8, M['brass'])
    lb.location = (0, 0.0, 4.4); apply_tf(lb); G.append(lb)
    ch = prim('cyl', 'chain', M['brass'], loc=(0, 0.0, 5.6), vertices=4, radius=0.015, depth=2.1)
    G.append(ch)
    gl = lathe('glow', [(0.0, -0.3), (0.19, -0.15), (0.2, 0.1), (0.0, 0.22)], 8, M['glow'])
    gl.location = (0, 0.0, 4.4); apply_tf(gl)
    return join(P, 'PorticoMod'), join(Dm, 'DomeMod'), join(G, 'GoldMod'), gl


# ------------------------------------------------------------------ مبنى توسعة المطاف
def matafbldg_module(M, w):
    P, I = [], []
    depth = 9.0
    for k in range(3):
        z0, z1 = LV[k], LV[k + 1]
        h = z1 - z0
        cw = w - 1.9 if k else w - 1.5
        spring = z0 + (h * 0.62 if k else h * 0.55)
        rise = cw * 0.5
        bot = z0 + (1.05 if k else 0.0)          # درابزين في الطابقين العلويين
        P.append(arch_wall('mw', w, z0, z1, cw, spring, rise, 0.9, M['mtf'], y0=0.45))
        P.append(arch_band('mb', cw, spring, rise, 0.22, 0.98, M['mtfband'], y0=0.45))
        if k:
            P.append(box('bal', M['mtf'], -cw / 2, cw / 2, 0.15, 0.75, z0, bot))
            P.append(box('balc', M['mtfband'], -cw / 2 - 0.05, cw / 2 + 0.05, 0.08, 0.82, bot, bot + 0.12))
        # عمودان رخاميان مزدوجان عند حافة الوحدة
        for dx in (-0.34, 0.34):
            x = -w / 2 + dx
            ch = spring - z0 - 0.5
            sh = lathe('mc', [(0.21, z0 + 0.35), (0.2, z0 + ch * 0.5), (0.18, z0 + ch)], SEG, M['col'])
            sh.location = (x, -0.25, 0); apply_tf(sh); smooth(sh); P.append(sh)
            cp = lathe('mcap', [(0.18, z0 + ch), (0.27, z0 + ch + 0.25), (0.3, z0 + ch + 0.4)], 8, M['gold'], close_top=True)
            cp.location = (x, -0.25, 0); apply_tf(cp); I.append(cp)
            P.append(box('mcb', M['mtfband'], x - 0.28, x + 0.28, -0.53, 0.03, z0, z0 + 0.35))
        P.append(box('imps', M['mtf'], -w / 2 - 0.65, -w / 2 + 0.65, -0.55, 0.0, spring - 0.12, spring + 0.25))
        # بلاطة الطابق والشريط
        if k:
            P.append(box('slab', M['mtf'], -w / 2, w / 2, 0.0, depth, z0 - 0.45, z0))
            P.append(box('band', M['mtfband'], -w / 2, w / 2, -0.25, 0.0, z0 - 0.5, z0 - 0.05))
        sl = box('ceil', M['ceil'], -w / 2, w / 2, 0.2, depth, z1 - 0.5, z1 - 0.46)
        uv_world(sl, 0.25); P.append(sl)
        # الداخل: عمود وسطي وجدار خلفي مضاء
        ic = lathe('ic', [(0.32, z0), (0.3, z1 - 0.5)], 10, M['col'])
        ic.location = (0, depth * 0.55, 0); apply_tf(ic); P.append(ic)
        bk = box('back', M['interior'], -w / 2, w / 2, depth - 0.2, depth, z0, z1 - 0.45)
        I.append(bk)
        fl = box('flr', M['ceil'], -w / 2, w / 2, 0.9, depth, z0 + 0.0, z0 + 0.02) if not k else None
        if fl: P.append(fl)
    # الكورنيش والشرفات العلوية
    P.append(box('cor1', M['mtfband'], -w / 2, w / 2, -0.4, 0.9, LV[3] - 0.1, LV[3] + 0.35))
    P.append(box('frz', M['mtfband'], -w / 2, w / 2, -0.1, 0.9, LV[3] + 0.35, TOP - 0.2))
    P.append(box('cor2', M['mtfband'], -w / 2, w / 2, -0.35, 0.9, TOP - 0.2, TOP))
    P.append(box('par', M['mtf'], -w / 2, w / 2, -0.25, 0.25, TOP, TOP + 0.55))
    for i in range(6):
        x = -w / 2 + (i + 0.5) * w / 6
        m = prim('cube', 'mer', M['mtf'], loc=(x, 0.0, TOP + 0.55 + 0.4), scale=(0.28, 0.22, 0.4))
        t = prim('cone', 'mert', M['mtf'], loc=(x, 0.0, TOP + 1.35 + 0.15), vertices=4, radius1=0.38, depth=0.3)
        t.rotation_euler = (0, 0, math.pi / 4); apply_tf(t)
        P += [m, t]
    P.append(box('topslab', M['mtf'], -w / 2, w / 2, 0.0, depth + 1, TOP - 0.6, TOP))
    for o in P:
        if not o.name.startswith(('mc', 'ic', 'ceil')):
            uv_world(o, 1 / 3)
    return join(P, 'MatafMod'), join(I, 'MatafInt')


# ------------------------------------------------------------------ الواجهة الخارجية والأبواب الكبرى


def facade_module(M, w):
    """وحدة واجهة: الوجه عند y=0 متجه نحو -y (للخارج)، والسماكة نحو +y."""
    P = []
    P.append(box('plinth', M['gband'], -w / 2, w / 2, -0.15, 1.4, 0, 0.8))
    cw = w - 2.4
    P.append(arch_wall('fw1', w, 0.8, 10.0, cw, 6.6, cw * .5, 1.2, M['gfac'], y0=0.6, n=AN))
    P.append(box('scr1', M['screen'], -cw / 2, cw / 2, 1.05, 1.15, 0.8, 6.6 + cw * .5))
    P.append(box('band1', M['gband'], -w / 2, w / 2, -0.25, 1.2, 9.6, 10.3))
    cw2 = w - 3.2
    if HD:   # أطر بارزة حول الأقواس
        P.append(arch_band('fb1', cw, 6.6, cw * .5, 0.22, 1.28, M['gband'], y0=0.6, n=AN))
        P.append(arch_band('fb2', w - 3.2, 16.0, (w - 3.2) * .5, 0.2, 1.28, M['gband'], y0=0.6, n=AN))
    P.append(arch_wall('fw2', w, 10.3, 20.0, cw2, 16.0, cw2 * .5, 1.2, M['gfac'], y0=0.6, n=AN))
    P.append(box('sill', M['gfac'], -cw2 / 2 - .2, cw2 / 2 + .2, -0.25, 1.2, 10.3, 12.2))
    P.append(box('scr2', M['screen'], -cw2 / 2, cw2 / 2, 1.05, 1.15, 12.2, 16.0 + cw2 * .5))
    P.append(box('band2', M['gband'], -w / 2, w / 2, -0.3, 1.2, 19.6, 20.3))
    P.append(box('frieze', M['mtfband'], -w / 2, w / 2, -0.12, 1.2, 20.3, 21.8))
    P.append(box('corn', M['gfac'], -w / 2, w / 2, -0.45, 1.2, 21.8, 22.25))
    P.append(box('par', M['gfac'], -w / 2, w / 2, 0.0, 0.5, 22.25, RIM))
    for i in range(5):
        x = -w / 2 + (i + 0.5) * w / 5
        P.append(prim('cube', 'mer', M['gfac'], loc=(x, 0.25, RIM + 0.55), scale=(0.3, 0.2, 0.55)))
        if HD:
            t = prim('cone', 'mert', M['gfac'], loc=(x, 0.25, RIM + 1.1 + 0.17), vertices=4, radius1=0.42, depth=0.34)
            t.rotation_euler = (0, 0, math.pi / 4); apply_tf(t); P.append(t)
    # دعامة بين الوحدات بعمودين رخاميين
    P.append(box('pil', M['gfac'], -w / 2 - .5, -w / 2 + .5, -0.4, 1.2, 0.8, 21.8))
    if HD:
        for dx in (-.32, .32):
            c = lathe('pc', [(0.19, 0.8), (0.22, 1.0), (0.17, 1.15), (0.16, 8.5), (0.15, 9.3), (0.24, 9.5)], 12, M['col'])
            c.location = (-w / 2 + dx, -0.55, 0); apply_tf(c); smooth(c); P.append(c)
    else:
        P.append(box('pc', M['col'], -w / 2 - .38, -w / 2 + .38, -0.62, -0.38, 0.8, 9.5))
    for o in P:
        if not o.name.startswith(('pc', 'scr')):
            uv_world(o, 1 / 3)
    for o in P:
        if o.name.startswith('scr'):
            uv_world(o, 0.5)
    return join(P, 'FacadeMod')


def gate_grand(M):
    """بوابة كبرى (مثل باب الملك عبدالعزيز وباب الملك فهد): كتلة بارزة بقوس عظيم وقوسين جانبيين وباب نحاسي.
    الوجه نحو -y، والقاعدة عند y=0 (خط الواجهة). تُضاف المئذنتان من التطبيق على جانبيها."""
    P = []
    W, D, H = 30.0, 6.0, 29.0
    # الكتلة بقوس كبير عميق
    cw, sp = 10.0, 15.5
    P.append(arch_wall('gw', W, 0.0, H, cw, sp, cw * .55, 1.6, M['gfac'], y0=-D + 0.8))
    P.append(arch_band('gb', cw, sp, cw * .55, 0.45, 1.7, M['gband'], y0=-D + 0.8))
    P.append(arch_band('gb2', cw + 1.4, sp, cw * .55 + .8, 0.3, 1.4, M['mtfband'], y0=-D + 0.55))
    # جدران جانبية للبروز وسقف القوس
    for sx in (-1, 1):
        P.append(box('gside', M['gfac'], (W / 2 - 1.2) * sx - 0.6, (W / 2 - 1.2) * sx + 0.6, -D, 0.5, 0, H))
    # العمق داخل القوس: جدار خلفي بالباب
    P.append(box('grec', M['gfac'], -cw / 2 - .1, cw / 2 + .1, -D + 1.6, -1.0, sp + cw * .55, H - 1.5))
    door = box('gdoor', M['door'], -cw / 2 + 1.2, cw / 2 - 1.2, -1.2, -0.9, 0, 11.5)
    uv_rect(door, -cw / 2 + 1.2, cw / 2 - 1.2, 0, 11.5)
    P.append(door)
    P.append(arch_wall('gin', cw, 11.5, sp + cw * .55, cw - 2.4, 11.5, (cw - 2.4) * .5, 0.5, M['gfac'], y0=-1.05))
    P.append(box('gscr', M['screen'], -cw / 2 + 1.2, cw / 2 - 1.2, -0.9, -0.8, 11.5, 11.5 + (cw - 2.4) * .5))
    # القوسان الجانبيان (مداخل أصغر)
    for sx in (-1, 1):
        x = sx * 8.6
        a = arch_wall('gsw', 5.4, 0.0, 12.0, 3.6, 6.5, 2.0, 0.6, M['gfac'], y0=-D - 0.1)
        a.location = (x, 0, 0); apply_tf(a); P.append(a)
        sc = box('gss', M['screen'], x - 1.8, x + 1.8, -D + 0.4, -D + 0.5, 0, 8.5)
        P.append(sc)
        win = arch_wall('gsw2', 5.4, 13.0, 24.0, 3.0, 19.5, 1.7, 0.6, M['gfac'], y0=-D - 0.1)
        win.location = (x, 0, 0); apply_tf(win); P.append(win)
        P.append(box('gss2', M['screen'], x - 1.5, x + 1.5, -D + 0.4, -D + 0.5, 13.0, 21.2))
    # الشرائط والإفريز والشرفات
    P.append(box('gplinth', M['gband'], -W / 2, W / 2, -D - 0.35, 0.5, 0, 1.0))
    P.append(box('gband1', M['gband'], -W / 2, W / 2, -D - 0.3, 0.5, 12.4, 13.0))
    P.append(box('gfr', M['mtfband'], -W / 2, W / 2, -D - 0.2, 0.5, H - 3.0, H - 0.8))
    P.append(box('gcor', M['gfac'], -W / 2 - .3, W / 2 + .3, -D - 0.6, 0.5, H - 0.8, H))
    P.append(box('gtop', M['gfac'], -W / 2, W / 2, -D, 0.5, H - 1.0, H))
    for i in range(11):
        x = -W / 2 + (i + 0.5) * W / 11
        m = prim('cube', 'gm', M['gfac'], loc=(x, -D + 0.3, H + 0.55), scale=(0.38, 0.3, 0.55))
        t = prim('cone', 'gmt', M['gfac'], loc=(x, -D + 0.3, H + 1.1 + 0.22), vertices=4, radius1=0.52, depth=0.44)
        t.rotation_euler = (0, 0, math.pi / 4); apply_tf(t)
        P += [m, t]
    # قبة صغيرة فوق البوابة
    dr = lathe('gdr', [(3.2, H), (3.2, H + 1.4), (3.0, H + 1.5)], 16, M['gfac'])
    dr.location = (0, -D / 2, 0); apply_tf(dr); P.append(dr)
    prof = [(3.0, H + 1.5)] + [(3.0 * math.cos(t), H + 1.5 + 3.2 * math.sin(t)) for t in np.linspace(0.12, math.pi / 2 - .05, 7)] + [(0.0, H + 4.75)]
    dm = lathe('gdome', prof, 20, M['dome']); dm.location = (0, -D / 2, 0); apply_tf(dm); smooth(dm); P.append(dm)
    al = lathe('galem', [(0.0, H + 4.7), (0.16, H + 4.8), (0.22, H + 5.05), (0.16, H + 5.3), (0.06, H + 5.4), (0.0, H + 6.0)], 8, M['gold'])
    al.location = (0, -D / 2, 0); apply_tf(al); P.append(al)
    for o in P:
        if not o.name.startswith(('gdoor', 'gdome', 'galem', 'gscr', 'gss')):
            uv_world(o, 1 / 3)
        elif o.name.startswith(('gscr', 'gss')):
            uv_world(o, 0.5)
    g = join(P, 'GateGrand')
    return g


def facades(M):
    from shapely.geometry import Point, Polygon as SP
    real = json.load(open(os.path.join(os.path.dirname(__file__), '..', '..', 'assets', 'data', 'makkah_real.json')))
    mod = facade_module(M, FW)
    obs = []
    for part in real['haram']:
        poly = SP(part['outer']).buffer(0)
        ring = list(poly.exterior.coords)[:-1]
        for j in range(len(ring)):
            (x0, z0), (x1, z1) = ring[j], ring[(j + 1) % len(ring)]
            L = math.hypot(x1 - x0, z1 - z0)
            if L < 3.0:
                continue
            n = max(1, round(L / FW))
            tx, tz = (x1 - x0) / L, (z1 - z0) / L
            nx, nz = tz, -tx
            mx, mz = (x0 + x1) / 2, (z0 + z1) / 2
            if poly.contains(Point(mx + nx * .8, mz + nz * .8)):
                nx, nz = -nx, -nz
            # إطار Blender: x المحلي = المماس، -y المحلي = للخارج
            ux, uy = tx, -tz
            vx, vy = -nx, nz          # y المحلي = للداخل
            if ux * vy - uy * vx < 0:
                ux, uy = -ux, -uy
            a = math.atan2(uy, ux)
            for i in range(n):
                cx, cz = x0 + (x1 - x0) * (i + .5) / n, z0 + (z1 - z0) * (i + .5) / n
                o = bpy.data.objects.new('fac', mod.data); link(o)
                o.location = (cx, -cz, 0); o.rotation_euler = (0, 0, a); o.scale = (L / n / FW, 1, 1)
                obs.append(o)
    out = join(obs, 'HaramFacadeNew')
    bpy.data.objects.remove(mod)
    return out


def roof_domes(M):
    """القباب الثلاث على سطح توسعة الملك فهد، خلف باب الملك فهد."""
    real = json.load(open(os.path.join(os.path.dirname(__file__), '..', '..', 'assets', 'data', 'makkah_real.json')))
    g = next(x for x in real['gates'] if 'Fahd' in (x.get('en') or ''))
    dx, dz = g['dx'], g['dz']
    cx, cz = g['x'] - dx * 58, g['z'] - dz * 58
    tx, tz = -dz, dx
    P = []
    for k in (-1, 0, 1):
        x, z = cx + tx * k * 24, cz + tz * k * 24
        bx, by = x, -z
        base = box('dbase', M['gfac'], bx - 8.2, bx + 8.2, by - 8.2, by + 8.2, TOP - .2, TOP + 2.2); uv_world(base, 1 / 3); P.append(base)
        dr = lathe('ddrum', [(7.2, TOP + 2.2), (7.2, TOP + 5.2), (7.5, TOP + 5.5), (7.0, TOP + 5.8)], DSEG * 2, M['gfac'])
        dr.location = (bx, by, 0); apply_tf(dr); uv_world(dr, 1 / 3); P.append(dr)
        prof = [(7.0, TOP + 5.8)] + [(7.0 * math.cos(t), TOP + 5.8 + 6.6 * math.sin(t)) for t in np.linspace(0.08, math.pi / 2 - .04, 10)] + [(0.0, TOP + 12.4)]
        d = lathe('ddome', prof, DSEG * 2, M['rdome']); d.location = (bx, by, 0); apply_tf(d); smooth(d); P.append(d)
        al = lathe('dalem', [(0.0, TOP + 12.3), (0.3, TOP + 12.5), (0.42, TOP + 13.0), (0.3, TOP + 13.5), (0.1, TOP + 13.7), (0.0, TOP + 15.0)], 10, M['gold'])
        al.location = (bx, by, 0); apply_tf(al); P.append(al)
    return join(P, 'RoofDomes')


# ------------------------------------------------------------------ البناء
def build():
    reset()
    T = textures()
    M = {
        'otto': mat('OttoStone', tex=T['otto'], normal_tex=T['otto_n'], rough=0.85),
        'band': mat('OttoBand', tex=T['oband'], normal_tex=T['oband_n'], rough=0.75),
        'col': mat('ColumnMarble', tex=os.path.join(TEX, 'colmarble_c.jpg'), rough=0.3),
        'dome': mat('OttoDome', tex=T['dome'], rough=0.75),
        'gold': mat('HaramGold', color=(0.86, 0.66, 0.3, 1), rough=0.3, metal=1.0),
        'brass': mat('Brass', color=(0.7, 0.52, 0.25, 1), rough=0.35, metal=1.0),
        'glow': mat('LampGlow', color=(1, 0.86, 0.6, 1), emit=(1, 0.8, 0.5, 1), emit_strength=3.0),
        'mtf': mat('MatafStone', tex=T['mtf'], normal_tex=T['mtf_n'], rough=0.6),
        'mtfband': mat('MatafBand', tex=T['mband'], normal_tex=T['mband_n'], rough=0.45),
        'ceil': mat('Ceiling', tex=T['ceil'], rough=0.8),
        'interior': mat('InteriorLit', tex=T['interior'], emit=(1, 0.85, 0.62, 1), emit_strength=0.35, rough=0.9),
        'court': mat('CourtMarble', tex=T['court'], normal_tex=T['court_n'], rough=0.22),
        'carpet': mat('PorticoCarpet', tex=os.path.join(TEX, 'carpet_c.jpg'), rough=0.95),
        'gfac': mat('FacadeMarble', tex=T['gfac'], normal_tex=T['gfac_n'], rough=0.45),
        'gband': mat('FacadeBand', tex=T['gband'], rough=0.35),
        'screen': mat('Screen', tex=T['screen'], emit=(1, .78, .5, 1), emit_strength=.08, rough=.9),
        'door': mat('GateDoor', tex=T['door'], rough=.45, metal=.35),
        'rdome': mat('RoofDome', color=(0.42, 0.36, 0.32, 1), rough=.55, metal=.15),
    }
    C = court_poly()
    print('court area', round(C.area), 'perimeter', round(C.exterior.length))
    objs = []
    # الصحن والرواق والأرضيات
    court = flat_mesh('HaramCourt', C, 0.006, 4.8, M['court'])
    objs.append(court)
    pf = flat_mesh('PorticoFloor', C.buffer(DP + 0.2, join_style=1).difference(C), 0.02, 3.2, M['carpet'])
    objs.append(pf)
    # الرواق العثماني
    so, wo = ring_samples(C, BAYO)
    pm, dm, gm, gl = portico_module(M, wo)
    objs += [stamp(pm, so, 'Portico'), stamp(dm, so, 'PorticoDomes'), stamp(gm, so, 'PorticoGold'), stamp(gl, so, 'Lamps')]
    for o in (pm, dm, gm, gl):
        bpy.data.objects.remove(o)
    print('portico bays', len(so), round(wo, 2))
    # مبنى توسعة المطاف
    C2 = C.buffer(D0, join_style=1)
    sm, wm = ring_samples(C2, BAYM)
    mm, mi = matafbldg_module(M, wm)
    objs += [stamp(mm, sm, 'MatafBldg'), stamp(mi, sm, 'MatafInterior')]
    for o in (mm, mi):
        bpy.data.objects.remove(o)
    print('matafbldg bays', len(sm), round(wm, 2))
    # الواجهة الخارجية حول المسجد كله، ووحدة البوابة الكبرى (تُوضع عند كل باب من التطبيق)
    objs.append(facades(M))
    gg = gate_grand(M); gg.location = (0, 0, -200); objs.append(gg)
    objs.append(roof_domes(M))
    # أرضية الطابق الأرضي بين الرواق والمبنى وما تحته
    objs.append(flat_mesh('MatafGround', C.buffer(D0 + 9.5, join_style=1).difference(C.buffer(DP + 0.2, join_style=1)), 0.015, 3.0, M['ceil']))
    # حلقة الحدود ليستعملها build_makkah_city (فتحة السطح) والتطبيق
    hole = C.buffer(D0 + 0.6, join_style=1).simplify(0.3)
    json.dump({'court': [list(map(lambda v: round(v, 2), c)) for c in C.exterior.coords[:-1]],
               'roofHole': [list(map(lambda v: round(v, 2), c)) for c in hole.exterior.coords[:-1]],
               'D0': D0, 'DP': DP}, open(os.path.join(os.path.dirname(__file__), '..', '..', 'assets', 'data', 'haram_layout.json'), 'w'))
    for o in objs:
        for p in o.data.polygons:
            pass
    export('haram_hd.glb' if HD else 'haram.glb', objs)


if __name__ == '__main__':
    build()
