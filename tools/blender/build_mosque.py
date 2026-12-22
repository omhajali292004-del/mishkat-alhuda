"""مسجد داخلي لمشهد الصلاة: أعمدة بقواعد وتيجان، أروقة بأقواس مدببة، إزار من الزليج، نوافذ مقوسة
بزجاج معشّق، محراب مزخرف، منبر خشبي، سقف خشبي مقسّم، قبة بطبلة نوافذ، ثريات وفوانيس، سجاد بصفوف.

الإحداثيات (Blender): القاعة 20 م (X) × 28 م (Y) × 8 م، والقبلة نحو +Y (= ‎-Z في three.js).
نقاط الإضاءة تُصدَّر عناصر فارغة باسم Light_* ليضع التطبيق عندها أضواءه.
"""
import math

import bpy  # noqa
import bmesh
import numpy as np
from mathutils import Vector

from common import (Image, ImageDraw, ImageFilter, apply_mods, apply_tf, arabic_text_img, bevel, boolean, export,
                    extrude_polygon, join, lathe, link, mat, mesh_obj, noise2d, normal_from_height, pointed_arch_pts, prim,
                    reset, save_img, select_only, smooth, tileable, uv_rect, uv_world)

HW, HL, HH = 10.0, 14.0, 8.0     # نصف العرض، نصف الطول، الارتفاع
COL_X = 6.0
COL_Y = [-10, -5, 0, 5, 10]
CAP = 5.2                          # ارتفاع أعلى التاج
DOME_Y, DOME_R = 4.0, 3.6
V_MIHRAB = 'كُلَّمَا دَخَلَ عَلَيْهَا زَكَرِيَّا الْمِحْرَابَ وَجَدَ عِنْدَهَا رِزْقًا'


# ------------------------------------------------------------------ الأنسجة
def star8(d, cx, cy, r, fill=None, outline=None, width=1, inner=0.55):
    pts = []
    for i in range(16):
        a = i * math.pi / 8
        rr = r if i % 2 == 0 else r * inner
        pts.append((cx + math.cos(a) * rr, cy + math.sin(a) * rr))
    d.polygon(pts, fill=fill, outline=outline, width=width)


def textures():
    T = {}
    S = 1024
    # سجاد: لون عنابي، صفوف صلاة كل 1.2 م (النسيج يغطي 2.4 م × 2.4 م)، محاريب صغيرة ونقوش
    im = Image.new('RGB', (S, S), (122, 24, 36))
    d = ImageDraw.Draw(im)
    row = S // 2
    for r in range(2):
        y0 = r * row
        d.rectangle((0, y0, S, y0 + 26), fill=(196, 160, 82))
        d.rectangle((0, y0 + 30, S, y0 + 38), fill=(20, 60, 48))
        for k in range(4):  # سجادة لكل مصلٍّ بعرض 0.6 م
            x0 = k * S // 4
            d.rectangle((x0 + 6, y0 + 50, x0 + S // 4 - 6, y0 + row - 10), outline=(196, 160, 82), width=5)
            cx = x0 + S // 8
            d.polygon([(cx - 70, y0 + 150), (cx - 70, y0 + 110), (cx, y0 + 60), (cx + 70, y0 + 110), (cx + 70, y0 + 150)], outline=(196, 160, 82), width=5)
            star8(d, cx, y0 + 300, 60, fill=(20, 72, 58), outline=(196, 160, 82), width=3)
            star8(d, cx, y0 + 300, 26, fill=(196, 160, 82))
            for yy in range(y0 + 400, y0 + row - 30, 34):
                for xx in range(x0 + 30, x0 + S // 4 - 30, 34):
                    d.point((xx, yy), fill=(160, 46, 58))
    arr = np.asarray(im, np.float32)
    pile = noise2d(S, S, (1, 2, 6), (0.5, 0.3, 0.2), 2)
    arr = arr * (0.9 + pile[..., None] * 0.18)
    T['carpet'] = save_img('carpet_c.jpg', arr)
    T['carpet_n'] = save_img('carpet_n.jpg', normal_from_height(pile * 2, 2))
    # جص الجدران
    n = noise2d(S, S, (8, 32, 128), (0.4, 0.35, 0.25), 6)
    T['plaster'] = save_img('plaster_c.jpg', tileable(np.stack([238 - n * 14, 229 - n * 14, 210 - n * 14], -1)))
    T['plaster_n'] = save_img('plaster_n.jpg', normal_from_height(tileable(n) * 1.5, 1.5))
    # زليج: نجوم ثمانية خضراء وذهبية على أرضية عاجية مع فواصل
    im = Image.new('RGB', (512, 512), (240, 232, 214))
    d = ImageDraw.Draw(im)
    for (x, y) in [(0, 0), (512, 0), (0, 512), (512, 512), (256, 256)]:
        star8(d, x, y, 150, fill=(14, 90, 70), outline=(30, 30, 30), width=4)
        star8(d, x, y, 80, fill=(200, 160, 60), outline=(30, 30, 30), width=3)
        star8(d, x, y, 34, fill=(240, 232, 214), outline=(30, 30, 30), width=3)
    for (x, y) in [(256, 0), (0, 256), (512, 256), (256, 512)]:
        star8(d, x, y, 70, fill=(36, 86, 140), outline=(30, 30, 30), width=3)
    T['zellige'] = save_img('zellige_c.jpg', im)
    hz = np.asarray(im.convert('L').filter(ImageFilter.FIND_EDGES), np.float32) / 255
    T['zellige_n'] = save_img('zellige_n.jpg', normal_from_height(-hz * 3, 2))
    # خشب جوز
    yy, xx = np.mgrid[0:512, 0:512].astype(np.float32)
    warp = noise2d(512, 512, (16, 64, 128), (0.5, 0.3, 0.2), 14) * 40
    grain = np.sin((xx + warp) * 0.35) * 0.5 + 0.5
    g2 = noise2d(512, 512, (2, 8, 32), (0.5, 0.3, 0.2), 15)
    wood = np.stack([92 + grain * 30 + g2 * 20, 56 + grain * 20 + g2 * 12, 32 + grain * 12 + g2 * 8], -1)
    T['wood'] = save_img('wood_c.jpg', tileable(wood))
    T['wood_n'] = save_img('wood_n.jpg', normal_from_height(grain * 0.6, 1.2))
    # مشربية المنبر: شبكة خشبية
    im = Image.fromarray(tileable(wood).astype(np.uint8))
    d = ImageDraw.Draw(im)
    for x in range(0, 512, 64):
        for y in range(0, 512, 64):
            star8(d, x + 32, y + 32, 26, fill=(24, 14, 8), inner=0.6)
    T['lattice'] = save_img('lattice_c.jpg', im)
    # سقف خشبي مقسّم بنجوم ذهبية (يغطي 2.5 م)
    im = Image.fromarray(tileable(wood).astype(np.uint8)).resize((512, 512))
    d = ImageDraw.Draw(im)
    d.rectangle((24, 24, 488, 488), fill=(40, 70, 62), outline=(176, 140, 64), width=10)
    star8(d, 256, 256, 170, fill=(28, 52, 46), outline=(200, 160, 70), width=6)
    star8(d, 256, 256, 70, fill=(200, 160, 70))
    for (x, y) in [(70, 70), (442, 70), (70, 442), (442, 442)]:
        star8(d, x, y, 28, fill=(200, 160, 70))
    T['ceiling'] = save_img('ceiling_c.jpg', im)
    # زجاج معشّق متوهج
    im = Image.new('RGB', (256, 512), (40, 30, 20))
    d = ImageDraw.Draw(im)
    cols = [(247, 215, 116), (127, 196, 232), (233, 146, 122), (143, 209, 158), (255, 241, 201)]
    for y in range(0, 512, 48):
        for x in range(0, 256, 48):
            d.rectangle((x + 3, y + 3, x + 45, y + 45), fill=cols[(x // 48 + y // 48) % 5])
    star8(d, 128, 160, 80, fill=(255, 236, 170), outline=(40, 30, 20), width=6)
    T['glass'] = save_img('glass_c.jpg', im)
    # باطن القبة: أضلاع ونجوم
    im = Image.new('RGB', (1024, 512), (236, 226, 200))
    d = ImageDraw.Draw(im)
    for i in range(16):
        x = i * 64
        d.polygon([(x, 512), (x + 32, 0), (x + 64, 512)], outline=(18, 90, 70), width=5)
        for y in range(60, 480, 70):
            star8(d, x + 32, y, 12, fill=(200, 160, 70))
    d.rectangle((0, 470, 1024, 512), fill=(18, 90, 70))
    T['dome'] = save_img('dome_c.jpg', im)
    # شريط كتابة المحراب
    im = Image.new('RGB', (2048, 200), (18, 70, 56))
    ti = arabic_text_img(V_MIHRAB, 110, 190, (226, 190, 100, 255), w_px=1980)
    im.paste(ti, (34, 5), ti)
    d = ImageDraw.Draw(im)
    d.rectangle((0, 0, 2047, 199), outline=(226, 190, 100), width=8)
    T['callig'] = save_img('callig_c.jpg', im)
    # رخام الأعمدة
    n = noise2d(512, 512, (4, 16, 64), (0.4, 0.35, 0.25), 31)
    v = np.abs(np.sin((xx * 0.7 + yy * 0.3 + noise2d(512, 512, (32, 64, 128), (0.5, 0.3, 0.2), 32) * 160) / 18))
    mar = 240 - n * 12 - np.clip(1 - v * 10, 0, 1) * 30
    T['colmarble'] = save_img('colmarble_c.jpg', tileable(np.stack([mar, mar - 4, mar - 10], -1)))
    return T


# ------------------------------------------------------------------ عناصر معمارية
def arch_prism(name, w, spring, rise, depth, x=0.0, y=0.0, axis='Y', bottom=-1.0):
    """منشور بمقطع قوس مدبب (للقطع البولياني)."""
    pts = [(-w / 2, bottom)] + pointed_arch_pts(w, spring, rise, 18) + [(w / 2, bottom)]
    ob = extrude_polygon(name, pts, depth)
    if axis == 'X':
        ob.rotation_euler = (0, 0, math.pi / 2)
        apply_tf(ob)
    ob.location = (x, y, 0)
    apply_tf(ob)
    return ob


def arch_ring(name, w, spring, rise, thick, depth, m):
    """إطار قوس مدبب (حافة بارزة حول الفتحة)."""
    outer = pointed_arch_pts(w + thick * 2, spring, rise + thick * 1.2, 20)
    inner = pointed_arch_pts(w, spring, rise, 20)
    pts = [(-w / 2 - thick, spring - 0.01)] + outer + [(w / 2 + thick, spring - 0.01), (w / 2, spring - 0.01)] + inner[::-1] + [(-w / 2, spring - 0.01)]
    return extrude_polygon(name, pts, depth, m)


def column(name, x, y, m_mar, m_gold, m_stone):
    parts = []
    parts.append(prim('cube', 'plinth', m_stone, loc=(x, y, 0.2), scale=(0.48, 0.48, 0.2)))
    parts.append(prim('torus', 'torus1', m_mar, loc=(x, y, 0.46), major_radius=0.34, minor_radius=0.07, major_segments=32, minor_segments=10))
    parts.append(prim('torus', 'torus2', m_mar, loc=(x, y, 0.58), major_radius=0.31, minor_radius=0.045, major_segments=32, minor_segments=8))
    shaft = lathe('shaft', [(0.31, 0.55), (0.30, 1.6), (0.29, 3.0), (0.27, 4.35)], 24, m_mar)
    shaft.location = (x, y, 0)
    apply_tf(shaft)
    parts.append(shaft)
    parts.append(prim('torus', 'neck', m_gold, loc=(x, y, 4.38), major_radius=0.285, minor_radius=0.035, major_segments=32, minor_segments=8))
    cap = lathe('capital', [(0.28, 4.40), (0.33, 4.55), (0.42, 4.75), (0.50, 4.90)], 8, m_mar, close_top=True)
    cap.location = (x, y, 0)
    apply_tf(cap)
    parts.append(cap)
    parts.append(prim('cube', 'abacus', m_stone, loc=(x, y, 5.05), scale=(0.56, 0.56, 0.15)))
    for o in parts:
        smooth(o, o.name not in ('plinth', 'abacus', 'capital'))
    return join(parts, name)


def lantern(name, loc, m_brass, m_glow, scale=1.0):
    x, y, z = loc
    s = scale
    parts = [
        lathe('lbody', [(0.0, -0.32 * s), (0.09 * s, -0.28 * s), (0.16 * s, -0.12 * s), (0.17 * s, 0.10 * s), (0.10 * s, 0.22 * s), (0.04 * s, 0.30 * s), (0.0, 0.34 * s)], 8, m_brass),
    ]
    parts[0].location = (x, y, z)
    apply_tf(parts[0])
    glow = lathe('lglow', [(0.0, -0.22 * s), (0.135 * s, -0.10 * s), (0.145 * s, 0.08 * s), (0.0, 0.16 * s)], 8, m_glow)
    glow.location = (x, y, z)
    apply_tf(glow)
    chain = prim('cyl', 'chain', m_brass, loc=(x, y, z + 0.34 * s + 0.6), vertices=6, radius=0.008, depth=1.2)
    for o in parts + [glow]:
        smooth(o)
    return join(parts + [chain], name), glow


def chandelier(name, c, r, n, m_brass, m_glow, drop):
    cx, cy, cz = c
    ring = prim('torus', 'cring', m_brass, loc=(cx, cy, cz), major_radius=r, minor_radius=0.04, major_segments=64, minor_segments=8)
    ring2 = prim('torus', 'cring2', m_brass, loc=(cx, cy, cz + 0.5), major_radius=r * 0.55, minor_radius=0.03, major_segments=48, minor_segments=8)
    parts, glows = [ring, ring2], []
    for i in range(n):
        a = i / n * 2 * math.pi
        px, py = cx + math.cos(a) * r, cy + math.sin(a) * r
        cup = lathe('cup', [(0.02, 0), (0.06, 0.04), (0.075, 0.16), (0.05, 0.2)], 10, m_glow)
        cup.location = (px, py, cz + 0.02)
        apply_tf(cup)
        glows.append(cup)
    for i in range(n // 2):
        a = i / (n // 2) * 2 * math.pi
        px, py = cx + math.cos(a) * r * 0.55, cy + math.sin(a) * r * 0.55
        cup = lathe('cup', [(0.02, 0), (0.05, 0.03), (0.06, 0.13), (0.04, 0.16)], 10, m_glow)
        cup.location = (px, py, cz + 0.52)
        apply_tf(cup)
        glows.append(cup)
    for i in range(4):  # سلاسل إلى السقف
        a = i / 4 * 2 * math.pi + math.pi / 4
        p0 = Vector((cx + math.cos(a) * r, cy + math.sin(a) * r, cz))
        p1 = Vector((cx, cy, cz + drop))
        mid, d = (p0 + p1) / 2, p1 - p0
        ch = prim('cyl', 'chn', m_brass, vertices=6, radius=0.01, depth=d.length)
        ch.rotation_mode = 'QUATERNION'
        ch.rotation_quaternion = Vector((0, 0, 1)).rotation_difference(d.normalized())
        ch.location = mid
        apply_tf(ch)
        parts.append(ch)
    finial = lathe('fin', [(0.0, -0.5), (0.12, -0.3), (0.16, -0.1), (0.1, 0.0)], 16, m_brass)
    finial.location = (cx, cy, cz)
    apply_tf(finial)
    parts.append(finial)
    for o in parts + glows:
        smooth(o)
    return join(parts, name), join(glows, name + 'Glow')


def empty(name, loc):
    e = bpy.data.objects.new(name, None)
    e.location = loc
    link(e)
    return e


# ------------------------------------------------------------------ البناء
def build():
    reset()
    T = textures()
    m_carpet = mat('Carpet', tex=T['carpet'], normal_tex=T['carpet_n'], rough=0.95)
    m_plaster = mat('Plaster', tex=T['plaster'], normal_tex=T['plaster_n'], rough=0.88)
    m_zel = mat('Zellige', tex=T['zellige'], normal_tex=T['zellige_n'], rough=0.25)
    m_wood = mat('Wood', tex=T['wood'], normal_tex=T['wood_n'], rough=0.55)
    m_lat = mat('Lattice', tex=T['lattice'], rough=0.6)
    m_ceil = mat('Ceiling', tex=T['ceiling'], rough=0.6)
    m_glass = mat('StainedGlass', tex=T['glass'], emit=(1.0, 0.92, 0.75, 1), emit_strength=0.0, rough=0.3)
    m_dome = mat('DomeInner', tex=T['dome'], rough=0.7, double=True)
    m_callig = mat('Calligraphy', tex=T['callig'], rough=0.5)
    m_mar = mat('ColumnMarble', tex=T['colmarble'], rough=0.25)
    m_stone = mat('Stone', (0.86, 0.81, 0.72, 1), 0.6)
    m_gold = mat('Gold', (0.84, 0.66, 0.30, 1), 0.3, 1.0)
    m_brass = mat('Brass', (0.72, 0.55, 0.28, 1), 0.35, 1.0)
    m_glow = mat('LampGlow', (1.0, 0.86, 0.6, 1), 0.3, emit=(1.0, 0.82, 0.5, 1), emit_strength=6.0)
    m_win = mat('WindowGlow', tex=T['glass'], emit=(1, 1, 1, 1), emit_strength=1.5, rough=0.3)
    # تفعيل توهج الزجاج من النسيج نفسه
    nt = m_win.node_tree
    bsdf = nt.nodes['Principled BSDF']
    img = [n for n in nt.nodes if n.type == 'TEX_IMAGE'][0]
    nt.links.new(img.outputs['Color'], bsdf.inputs['Emission Color'])

    objs = []
    # الأرضية: سجاد مع حافة رخامية
    floor = prim('plane', 'Carpet', m_carpet, loc=(0, 0, 0.01), scale=(HW - 0.6, HL - 0.6, 1))
    uv_world(floor, 1 / 2.4)
    edge = prim('plane', 'FloorEdge', m_stone, loc=(0, 0, 0.0), scale=(HW, HL, 1))
    objs += [floor, edge]
    # الجدران مع فتحات النوافذ والمحراب
    walls = []
    for sx in (-1, 1):
        w = prim('cube', f'WallX{sx}', m_plaster, loc=(sx * (HW + 0.2), 0, HH / 2), scale=(0.2, HL + 0.4, HH / 2))
        for wy in (-9, -3, 3, 9):
            c = arch_prism('cut', 1.3, 3.6, 1.0, 1.0, x=0, y=0, axis='X', bottom=2.0)
            c.location = (sx * (HW + 0.2), wy, 0)
            apply_tf(c)
            boolean(w, c)
        walls.append(w)
    back = prim('cube', 'WallBack', m_plaster, loc=(0, -HL - 0.2, HH / 2), scale=(HW + 0.4, 0.2, HH / 2))
    qib = prim('cube', 'WallQibla', m_plaster, loc=(0, HL + 0.5, HH / 2), scale=(HW + 0.4, 0.5, HH / 2))
    niche = arch_prism('niche', 2.2, 3.0, 1.3, 1.2, x=0, y=HL + 0.6, bottom=0.0)
    boolean(qib, niche)
    walls += [back, qib]
    for w in walls:
        uv_world(w, 1 / 2.0)
    objs += walls
    # بطانة المحراب بالزليج وإطاره الذهبي وشريط الكتابة
    lin = arch_prism('nicheLining', 2.2, 3.0, 1.3, 0.05, x=0, y=HL + 1.12, bottom=0.0)
    lin.data.materials.append(m_zel)
    uv_world(lin, 1 / 1.0)
    for side in (-1, 1):
        sw = prim('cube', f'nicheSide{side}', m_zel, loc=(side * 1.09, HL + 0.6, 1.5), scale=(0.01, 0.5, 1.5))
        uv_world(sw, 1)
        objs.append(sw)
    ring = arch_ring('MihrabFrame', 2.2, 3.0, 1.3, 0.18, 0.12, m_gold)
    ring.location = (0, HL - 0.02, 0)
    apply_tf(ring)
    pil = [prim('cyl', f'mihrabCol{s}', m_mar, loc=(s * 1.24, HL - 0.05, 1.5), vertices=16, radius=0.09, depth=3.0) for s in (-1, 1)]
    for o in pil:
        smooth(o)
    band = prim('cube', 'MihrabCallig', m_callig, loc=(0, HL - 0.03, 5.15), scale=(2.6, 0.02, 0.26))
    uv_rect(band, -2.6, 2.6, 5.15 - 0.26, 5.15 + 0.26)
    for l in band.data.uv_layers.active.data:
        l.uv.x = 1 - l.uv.x
    objs += [lin, ring, band] + pil
    # إزار الزليج وشريط ذهبي على الجدران
    for sx in (-1, 1):
        dz = prim('cube', f'DadoX{sx}', m_zel, loc=(sx * (HW - 0.01), 0, 0.7), scale=(0.01, HL, 0.7))
        uv_world(dz, 1 / 1.4)
        tr = prim('cube', f'TrimX{sx}', m_gold, loc=(sx * (HW - 0.02), 0, 1.42), scale=(0.02, HL, 0.04))
        objs += [dz, tr]
    for sy, name in ((-1, 'B'), (1, 'Q')):
        y = sy * (HL - 0.01)
        for x0, x1 in ((-HW, -1.45), (1.45, HW)) if sy > 0 else ((-HW, HW),):
            dz = prim('cube', f'Dado{name}{x0}', m_zel, loc=((x0 + x1) / 2, y, 0.7), scale=((x1 - x0) / 2, 0.01, 0.7))
            uv_world(dz, 1 / 1.4)
            tr = prim('cube', f'Trim{name}{x0}', m_gold, loc=((x0 + x1) / 2, y - sy * 0.01, 1.42), scale=((x1 - x0) / 2, 0.02, 0.04))
            objs += [dz, tr]
    # زجاج النوافذ (متوهج) وأطرها
    for sx in (-1, 1):
        for wy in (-9, -3, 3, 9):
            pane = arch_prism('pane', 1.3, 3.6, 1.0, 0.04, axis='X', bottom=2.0)
            pane.location = (sx * (HW + 0.15), wy, 0)
            apply_tf(pane)
            pane.data.materials.append(m_win)
            uv_rect(pane, wy - 0.65 if False else -0.65 + wy, 0.65 + wy, 2.0, 4.6, axis='y')
            fr = arch_ring('wframe', 1.3, 3.6, 1.0, 0.1, 0.08, m_gold)
            fr.rotation_euler = (0, 0, math.pi / 2)
            apply_tf(fr)
            fr.location = (sx * (HW - 0.02), wy, 0)
            apply_tf(fr)
            sill = prim('cube', 'sill', m_stone, loc=(sx * (HW - 0.05), wy, 1.98), scale=(0.1, 0.75, 0.04))
            objs += [pane, fr, sill]
    # الأعمدة والأروقة
    for sx in (-1, 1):
        for cy in COL_Y:
            objs.append(column(f'Col{sx}{cy}', sx * COL_X, cy, m_mar, m_gold, m_stone))
        arc = prim('cube', f'Arcade{sx}', m_plaster, loc=(sx * COL_X, 0, (CAP + HH) / 2), scale=(0.28, 12.6, (HH - CAP) / 2))
        for a, b in zip(COL_Y[:-1], COL_Y[1:]):
            cut = arch_prism('acut', 4.3, CAP, 2.1, 1.0, axis='X', bottom=CAP - 1)
            cut.location = (sx * COL_X, (a + b) / 2, 0)
            apply_tf(cut)
            boolean(arc, cut)
        uv_world(arc, 1 / 2.0)
        objs.append(arc)
        for a, b in zip(COL_Y[:-1], COL_Y[1:]):
            for face in (-1, 1):
                rg = arch_ring('aring', 4.3, CAP, 2.1, 0.16, 0.04, m_gold)
                rg.rotation_euler = (0, 0, math.pi / 2)
                apply_tf(rg)
                rg.location = (sx * COL_X + face * 0.3, (a + b) / 2, 0)
                apply_tf(rg)
                objs.append(rg)
    # السقف الخشبي المقسّم مع فتحة القبة وعوارض
    ceil = prim('plane', 'Ceiling', m_ceil, scale=(HW, HL, 1))
    ceil.rotation_euler = (math.pi, 0, 0)
    ceil.location = (0, 0, HH - 0.001)
    apply_tf(ceil)
    hole = prim('cyl', 'hole', None, loc=(0, DOME_Y, HH), vertices=48, radius=DOME_R, depth=2)
    sol = ceil.modifiers.new('s', 'SOLIDIFY')
    sol.thickness = 0.1
    apply_mods(ceil)
    boolean(ceil, hole)
    uv_world(ceil, 1 / 2.5)
    objs.append(ceil)
    for by in [-12.5, -7.5, -2.5, 2.5, 7.5, 12.5]:
        if abs(by - DOME_Y) < DOME_R + 0.3:
            continue
        objs.append(prim('cube', 'beam', m_wood, loc=(0, by, HH - 0.18), scale=(HW, 0.16, 0.18)))
    # القبة: طبلة بنوافذ متوهجة وباطن مزخرف
    drum = lathe('Drum', [(DOME_R, HH), (DOME_R, HH + 1.2)], 48, m_plaster)
    drum.location = (0, DOME_Y, 0)
    apply_tf(drum)
    for i in range(12):
        a = i / 12 * 2 * math.pi
        w = prim('cube', 'dwin', m_win, loc=(math.cos(a) * (DOME_R - 0.02), DOME_Y + math.sin(a) * (DOME_R - 0.02), HH + 0.6), rot=(0, 0, a), scale=(0.02, 0.28, 0.42))
        objs.append(w)
    prof = [(DOME_R * math.cos(t), HH + 1.2 + DOME_R * 0.95 * math.sin(t)) for t in np.linspace(0, math.pi / 2, 16)]
    dome = lathe('Dome', prof, 48, m_dome)
    dome.location = (0, DOME_Y, 0)
    apply_tf(dome)
    for poly in dome.data.polygons:
        poly.flip()
    smooth(dome)
    dring = prim('torus', 'DomeRing', m_gold, loc=(0, DOME_Y, HH + 1.2), major_radius=DOME_R - 0.02, minor_radius=0.06, major_segments=64, minor_segments=8)
    objs += [drum, dome, dring]
    # المنبر: درج خشبي بجانبين مشربيين وبوابة وقبة صغيرة
    mx, my = 2.6, HL - 1.0
    mb = []
    n_steps = 8
    for i in range(n_steps):
        h = 0.25 * (i + 1)
        mb.append(prim('cube', 'step', m_wood, loc=(mx, my - 3.2 + i * 0.36 + 0.18, h / 2), scale=(0.45, 0.18, h / 2)))
    for s in (-1, 1):
        pts = [(-1.6, 0), (1.6, 0), (1.6, 3.2), (1.3, 3.2), (-1.6, 0.4)]
        side = extrude_polygon('mside', [(p[0], p[1]) for p in pts], 0.06, m_lat, plane='YZ')
        side.location = (mx + s * 0.5, my - 1.6, 0)
        apply_tf(side)
        uv_world(side, 1 / 0.8)
        mb.append(side)
    for s in (-1, 1):
        mb.append(prim('cube', 'gatepost', m_wood, loc=(mx + s * 0.5, my - 3.25, 1.2), scale=(0.07, 0.07, 1.2)))
    mb.append(prim('cube', 'gatetop', m_wood, loc=(mx, my - 3.25, 2.45), scale=(0.57, 0.08, 0.12)))
    for s in (-1, 1):
        for t in (-1, 1):
            mb.append(prim('cube', 'canpost', m_wood, loc=(mx + s * 0.45, my + 0.1 + t * 0.35, 2.75), scale=(0.04, 0.04, 0.55)))
    cdome = lathe('candome', [(0.55, 3.3), (0.5, 3.55), (0.32, 3.8), (0.1, 3.95), (0.0, 4.0)], 16, m_wood)
    cdome.location = (mx, my + 0.1, 0)
    apply_tf(cdome)
    smooth(cdome)
    mb.append(cdome)
    mb.append(prim('cube', 'seat', m_wood, loc=(mx, my + 0.1, 2.2), scale=(0.45, 0.4, 0.05)))
    minbar = join(mb, 'Minbar')
    objs.append(minbar)
    # رف المصاحف ورحل بمصحف
    shelf = prim('cube', 'Shelf', m_wood, loc=(-6.5, HL - 0.35, 0.8), scale=(1.5, 0.22, 0.8))
    books = []
    cols_b = [mat(f'Book{i}', c, 0.6) for i, c in enumerate([(0.06, 0.35, 0.27, 1), (0.48, 0.12, 0.17, 1), (0.12, 0.23, 0.35, 1)])]
    for row_z in (0.55, 1.15):
        for i in range(16):
            books.append(prim('cube', 'book', cols_b[i % 3], loc=(-7.85 + i * 0.18, HL - 0.42, row_z + 0.16), scale=(0.07, 0.13, 0.16)))
    objs.append(join([shelf] + books, 'Shelf'))
    reh = []
    for s in (-1, 1):
        p = prim('cube', 'rehal', m_wood, loc=(0, 0, 0), scale=(0.25, 0.18, 0.01))
        p.rotation_euler = (0, s * 0.6, 0)
        apply_tf(p)
        p.location = (-1.4 + s * 0.12, 2.2, 0.3)
        apply_tf(p)
        reh.append(p)
    reh.append(prim('cube', 'mushaf', mat('MushafCover', (0.06, 0.32, 0.25, 1), 0.5), loc=(-1.4, 2.2, 0.42), scale=(0.2, 0.15, 0.02)))
    objs.append(join(reh, 'Rehal'))
    # الثريات والفوانيس + نقاط الإضاءة
    glows = []
    ch, chg = chandelier('Chandelier', (0, DOME_Y, 5.0), 1.5, 24, m_brass, m_glow, drop=HH + 2.0 - 5.0)
    objs.append(ch)
    glows.append(chg)
    empties = [empty('Light_Chandelier', (0, DOME_Y, 5.2))]
    for i, cy in enumerate((-4.0, -10.0)):
        c2, c2g = chandelier(f'Chandelier{i}', (0, cy, 5.6), 0.9, 12, m_brass, m_glow, drop=HH - 5.6)
        objs.append(c2)
        glows.append(c2g)
        empties.append(empty(f'Light_Chandelier{i}', (0, cy, 5.7)))
    for sx in (-1, 1):
        for ly in (-6, 0, 6, 12):
            l, g = lantern('Lantern', (sx * (COL_X + (0.0)), ly - 2.5 if ly < 12 else 11.5, 3.6), m_brass, m_glow, 0.9)
            objs.append(l)
            glows.append(g)
        empties.append(empty(f'Light_Side{sx}', (sx * COL_X, 0, 3.6)))
    for sx in (-1, 1):
        for wy in (-9, -3, 3, 9):
            empties.append(empty(f'Window_{sx}_{wy}', (sx * (HW - 0.2), wy, 3.3)))
    empties.append(empty('Mihrab', (0, HL - 0.2, 0)))
    allg = join(glows, 'Glow')
    world = join([o for o in objs if o.type == 'MESH'], 'Mosque')
    export('mosque.glb', [world, allg] + empties)


if __name__ == '__main__':
    build()
