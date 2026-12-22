"""المسعى بين الصفا والمروة (وحدات تُكرَّر على طول المسعى داخل التطبيق):
- MasaBay: مقطع بطول 10 م: أرضية رخامية بمسارين وحاجز أوسط، أعمدة، أقواس مدببة على الجدارين، سقف مقسّم بثريات
- MasaBayGreen: المقطع نفسه بين العلمين الأخضرين بإضاءة خضراء في السقف والأعمدة
- SafaHill / MarwaHill: صخور الجبل داخل حاجز زجاجي بإطار معدني
- لوحات إرشادية: الصفا، المروة، بداية الإسراع، نهاية الإسراع
الطول على محور Y (= ‎-Z في three.js)، والعرض على X من ‎-13 إلى 13.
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

L = 10.0
HW = 13.0
HH = 9.0


def textures():
    T = {}
    S = 1024
    n = noise2d(S, S, (4, 16, 64), (0.4, 0.35, 0.25), 51)
    yy, xx = np.mgrid[0:S, 0:S].astype(np.float32)
    v = np.abs(np.sin((xx * 0.5 + yy * 0.9 + noise2d(S, S, (16, 64, 128), (0.5, 0.3, 0.2), 52) * 150) / 26))
    m = 242 - n * 10 - np.clip(1 - v * 14, 0, 1) * 26
    tile = S // 4
    grout = ((xx % tile) < 2) | ((yy % tile) < 2)
    m[grout] -= 18
    T['floor'] = save_img('masa_floor.jpg', tileable(np.stack([m, m, m + 2], -1)))
    T['floor_n'] = save_img('masa_floor_n.jpg', normal_from_height(-grout.astype(np.float32) + n * 0.2, 2))
    # سقف مقسّم أبيض بإطارات ذهبية
    im = Image.new('RGB', (512, 512), (236, 232, 222))
    d = ImageDraw.Draw(im)
    d.rectangle((16, 16, 496, 496), outline=(196, 160, 82), width=8)
    d.rectangle((60, 60, 452, 452), outline=(210, 204, 190), width=6)
    for r in (150, 110, 70):
        d.ellipse((256 - r, 256 - r, 256 + r, 256 + r), outline=(196, 160, 82), width=4)
    T['ceil'] = save_img('masa_ceil.jpg', im)
    # صخر الصفا والمروة
    rn = noise2d(512, 512, (2, 8, 32), (0.5, 0.3, 0.2), 53)
    rock = np.stack([72 + rn * 46, 64 + rn * 40, 56 + rn * 34], -1)
    T['rock'] = save_img('rock.jpg', tileable(rock))
    T['rock_n'] = save_img('rock_n.jpg', normal_from_height(tileable(rn) * 4, 3))
    # اللوحات
    for key, txt in (('safa', 'الصفا'), ('marwa', 'المروة'), ('gstart', 'بداية الإسراع'), ('gend', 'نهاية الإسراع')):
        green = key.startswith('g')
        im = Image.new('RGB', (1024, 256), (20, 120, 60) if green else (12, 74, 60))
        d = ImageDraw.Draw(im)
        d.rectangle((8, 8, 1015, 247), outline=(255, 255, 255) if green else (214, 178, 96), width=8)
        ti = arabic_text_img(txt, 150, 240, (255, 255, 255, 255), w_px=980)
        im.paste(ti, (22, 8), ti)
        T['sign_' + key] = save_img(f'sign_{key}.jpg', im)
    return T


def bay(M, green=False):
    p = []
    fl = prim('plane', 'floor', M['floor'], loc=(0, L / 2, 0.0), scale=(HW, L / 2, 1))
    uv_world(fl, 1 / 4.8)
    p.append(fl)
    # الحاجز الأوسط بين اتجاهي السعي
    p.append(prim('cube', 'divider', M['stone'], loc=(0, L / 2, 0.45), scale=(0.3, L / 2, 0.45)))
    p.append(prim('cube', 'divtop', M['brass'], loc=(0, L / 2, 0.95), scale=(0.34, L / 2, 0.04)))
    # الجداران الجانبيان بأقواس صمّاء
    for sx in (-1, 1):
        w = prim('cube', 'wall', M['stone'], loc=(sx * (HW + 0.3), L / 2, HH / 2), scale=(0.3, L / 2, HH / 2))
        cut = arch_prism('wcut', 7.6, 5.0, 2.4, 0.4, axis='X', bottom=0.4)
        cut.location = (sx * (HW + 0.05), L / 2, 0)
        apply_tf(cut)
        boolean(w, cut)
        uv_world(w, 1 / 3)
        p.append(w)
        rg = arch_ring('wring', 7.6, 5.0, 2.4, 0.22, 0.06, M['gold'])
        rg.rotation_euler = (0, 0, math.pi / 2)
        apply_tf(rg)
        rg.location = (sx * (HW - 0.02), L / 2, 0)
        apply_tf(rg)
        p.append(rg)
        panel = prim('cube', 'recess', M['shade'] if not green else M['greenGlow'], loc=(sx * (HW + 0.06), L / 2, 3.5), scale=(0.01, 3.7, 3.0))
        p.append(panel)
    # الأعمدة (صفّان جانبيان وصف أوسط مزدوج)
    for x in (-HW + 1.0, -5.5, 5.5, HW - 1.0):
        col = lathe('col', [(0.55, 0.0), (0.55, 0.5), (0.45, 0.6), (0.42, 7.6), (0.55, 7.9), (0.65, 8.2)], 16, M['stone'])
        col.location = (x, 0.0, 0)
        apply_tf(col)
        smooth(col)
        p.append(col)
        if green:
            p.append(prim('torus', 'gband', M['greenGlow'], loc=(x, 0.0, 3.2), major_radius=0.44, minor_radius=0.05, major_segments=24, minor_segments=6))
            p.append(prim('torus', 'gband', M['greenGlow'], loc=(x, 0.0, 6.0), major_radius=0.43, minor_radius=0.05, major_segments=24, minor_segments=6))
    # أقواس عرضية فوق الأعمدة
    for a, b in ((-HW + 1.0, -5.5), (-5.5, 5.5), (5.5, HW - 1.0)):
        span = b - a
        beam = prim('cube', 'xbeam', M['stone'], loc=((a + b) / 2, 0.0, (8.2 + HH) / 2), scale=(span / 2, 0.45, (HH - 8.2) / 2))
        p.append(beam)
    # السقف
    c = prim('plane', 'ceil', M['ceil'], scale=(HW, L / 2, 1))
    c.rotation_euler = (math.pi, 0, 0)
    c.location = (0, L / 2, HH)
    apply_tf(c)
    uv_world(c, 1 / 5)
    p.append(c)
    # ثريات/إضاءة السقف
    for x in (-8.5, 0.0, 8.5):
        if green:
            p.append(prim('cube', 'gstrip', M['greenGlow'], loc=(x, L / 2, HH - 0.06), scale=(2.2, L / 2 - 0.4, 0.04)))
        else:
            rim = prim('cyl', 'lrim', M['gold'], loc=(x, L / 2, HH - 0.12), vertices=32, radius=1.0, depth=0.18)
            disk = prim('cyl', 'ldisk', M['glow'], loc=(x, L / 2, HH - 0.22), vertices=32, radius=0.85, depth=0.04)
            p += [rim, disk]
    return join(p, 'MasaBayGreen' if green else 'MasaBay')


def hill(M, name, size):
    """صخور الجبل: كتلة غير منتظمة بإزاحة ضجيج + حاجز زجاجي بإطار معدني."""
    sx, sy, sz = size
    r = prim('ico', name + 'Rock', M['rock'], scale=(sx / 2, sy / 2, sz), subdivisions=5)
    for v in r.data.vertices:
        if v.co.z < 0:
            v.co.z = 0
        else:
            d = noise.noise(v.co * 0.6) * 0.6 + noise.noise(v.co * 1.7) * 0.25
            v.co += v.normal * d
            v.co.z = max(0, v.co.z)
    smooth(r)
    uv_world(r, 1 / 2.5)
    parts = [r]
    W, D, H = sx + 2.5, sy + 2.5, sz + 1.2
    for x in (-W / 2, W / 2):
        for y in (-D / 2, D / 2):
            parts.append(prim('cube', 'post', M['steel'], loc=(x, y, H / 2), scale=(0.06, 0.06, H / 2)))
    frame = [prim('cube', 'rail', M['steel'], loc=(0, s * D / 2, H), scale=(W / 2, 0.05, 0.05)) for s in (-1, 1)]
    frame += [prim('cube', 'rail', M['steel'], loc=(s * W / 2, 0, H), scale=(0.05, D / 2, 0.05)) for s in (-1, 1)]
    parts += frame
    rock = join(parts, name)
    gl = []
    for s in (-1, 1):
        gl.append(prim('cube', 'glass', M['glass'], loc=(0, s * D / 2, H / 2), scale=(W / 2, 0.01, H / 2)))
        gl.append(prim('cube', 'glass', M['glass'], loc=(s * W / 2, 0, H / 2), scale=(0.01, D / 2, H / 2)))
    glass = join(gl, name + 'Glass')
    base = prim('cube', name + 'Plinth', M['floor'], loc=(0, 0, 0.02), scale=(W / 2 + 3, D / 2 + 3, 0.02))
    uv_world(base, 1 / 4.8)
    return join([rock, base], name), glass


def sign(M, key, name):
    s = prim('cube', name, M[key], scale=(2.6, 0.05, 0.65))
    uv_rect(s, -2.6, 2.6, -0.65, 0.65)
    for l in s.data.uv_layers.active.data:
        l.uv.x = 1 - l.uv.x
    return s


def build():
    reset()
    T = textures()
    M = {
        'floor': mat('MasaFloor', tex=T['floor'], normal_tex=T['floor_n'], rough=0.22, normal_strength=0.5),
        'stone': mat('MasaStone', (0.93, 0.91, 0.87, 1), 0.4),
        'shade': mat('MasaShade', (0.86, 0.83, 0.77, 1), 0.6),
        'ceil': mat('MasaCeil', tex=T['ceil'], rough=0.5),
        'gold': mat('Gold', (0.86, 0.68, 0.30, 1), 0.25, 1.0),
        'brass': mat('Brass', (0.72, 0.55, 0.28, 1), 0.3, 1.0),
        'steel': mat('Steel', (0.75, 0.76, 0.78, 1), 0.3, 1.0),
        'glow': mat('CeilGlow', (1, 0.95, 0.85, 1), 0.3, emit=(1, 0.95, 0.85, 1), emit_strength=4.0),
        'greenGlow': mat('GreenGlow', (0.1, 0.9, 0.4, 1), 0.3, emit=(0.1, 1.0, 0.45, 1), emit_strength=5.0),
        'rock': mat('Rock', tex=T['rock'], normal_tex=T['rock_n'], rough=0.85),
        'glass': mat('Glass', (0.8, 0.9, 0.95, 1), 0.05, alpha=0.18, double=True),
    }
    for k in ('safa', 'marwa', 'gstart', 'gend'):
        M['sign_' + k] = mat('Sign_' + k, tex=T['sign_' + k], rough=0.4, emit=(1, 1, 1, 1), emit_strength=0.6)
        nt = M['sign_' + k].node_tree
        nt.links.new([n for n in nt.nodes if n.type == 'TEX_IMAGE'][0].outputs['Color'], nt.nodes['Principled BSDF'].inputs['Emission Color'])
    b1 = bay(M)
    b2 = bay(M, green=True)
    b2.location.x = 40
    safa, safa_g = hill(M, 'SafaHill', (8, 7, 2.6))
    marwa, marwa_g = hill(M, 'MarwaHill', (6, 5, 1.8))
    for o, x in ((safa, -40), (safa_g, -40), (marwa, -70), (marwa_g, -70)):
        o.location.x = x
    signs = [sign(M, 'sign_' + k, n) for k, n in (('safa', 'SignSafa'), ('marwa', 'SignMarwa'), ('gstart', 'SignGreenStart'), ('gend', 'SignGreenEnd'))]
    for i, s in enumerate(signs):
        s.location = (-100 - i * 7, 0, 3)
    export('masa.glb', [b1, b2, safa, safa_g, marwa, marwa_g] + signs)


if __name__ == '__main__':
    build()
