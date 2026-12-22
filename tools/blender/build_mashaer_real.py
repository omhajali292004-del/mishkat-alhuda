"""المشاعر الحقيقية (mashaer_real.glb) من tools/osm/build_mashaer_data.py:
 - Terrain{Jamarat,Mina,Muzdalifah,Arafat,Region}: تضاريس حقيقية بصور Sentinel-2 cloudless 2024 (EOX)
 - MinaTents: خيام منى الحقيقية من OpenStreetMap (قاعدة مستطيلة وسقف هرمي)
 - Bld{Mina,Muzdalifah,Arafat}: المباني الأخرى بارتفاعات تقريبية
كل محطة في إطارها المحلي (انظر mashaer.json)."""
import json, math, os

import bpy  # noqa
import numpy as np

from common import export, mat, noise2d, reset, save_img, tileable
from build_makkah_city import bl, make_mesh, terrain, emissive_mat, facade_tex

SRC = os.environ.get('MASHAER_OUT', '/home/claude/osm/out/mashaer')
J = json.load(open(f'{SRC}/mashaer.json'))


def terrain_rect(name, H, hx, hz, step, m):
    """شبكة مستطيلة (للخريطة الإقليمية)"""
    nz, nx = H.shape
    xs = np.arange(nx) * step - hx; zs = np.arange(nz) * step - hz
    X, Z = np.meshgrid(xs, zs)
    verts = np.stack([X.ravel(), -Z.ravel(), H.ravel()], 1)
    uvs = np.stack([(X.ravel() + hx) / (2 * hx), 1 - (Z.ravel() + hz) / (2 * hz)], 1).astype(np.float32)
    faces = [(i * nx + j, (i + 1) * nx + j, (i + 1) * nx + j + 1, i * nx + j + 1) for i in range(nz - 1) for j in range(nx - 1)]
    ob = make_mesh(name, [tuple(v) for v in verts], faces, uvs, None, m)
    for p in ob.data.polygons: p.use_smooth = True
    return ob


def tents_mesh(tents, m):
    V, F, UV = [], [], []
    for x, z, a, b, ang, base in tents:
        a = max(3.0, min(a, 24)); b = max(3.0, min(b, 24))
        ca, sa = math.cos(ang), math.sin(ang)
        c = [(x + ca * sx * a / 2 - sa * sz * b / 2, z + sa * sx * a / 2 + ca * sz * b / 2) for sx, sz in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
        ar = sum(c[j][0] * c[(j + 1) % 4][1] - c[(j + 1) % 4][0] * c[j][1] for j in range(4))
        if ar > 0: c = c[::-1]
        y0, y1, y2 = base - .3, base + 3.0, base + 3.0 + min(a, b) * .32
        n0 = len(V)
        for j in range(4):   # جدران
            (x0, z0), (x1, z1) = c[j], c[(j + 1) % 4]
            k = len(V); V += [bl(x0, z0, y0), bl(x1, z1, y0), bl(x1, z1, y1), bl(x0, z0, y1)]; F.append((k, k + 1, k + 2, k + 3))
            UV += [(0, 0), (1, 0), (1, .45), (0, .45)]
        top = len(V); V.append(bl(x, z, y2)); UV.append((.5, 1))
        for j in range(4):   # سقف هرمي
            (x0, z0), (x1, z1) = c[j], c[(j + 1) % 4]
            k = len(V); V += [bl(x0, z0, y1), bl(x1, z1, y1)]; UV += [(0, .45), (1, .45)]; F.append((k, k + 1, top))
    return make_mesh('MinaTents', V, F, np.array(UV, np.float32), None, m)


def blds(name, items, m):
    V, F, UV = [], [], []
    for b in items:
        p = b['p']
        if len(p) < 3: continue
        a2 = sum(p[j][0] * p[(j + 1) % len(p)][1] - p[(j + 1) % len(p)][0] * p[j][1] for j in range(len(p)))
        if a2 > 0: p = p[::-1]
        base, top = b['b'] - .4, b['b'] + b['h']; s = 0
        for j in range(len(p)):
            (x0, z0), (x1, z1) = p[j], p[(j + 1) % len(p)]
            L = math.hypot(x1 - x0, z1 - z0)
            if L < .05: continue
            k = len(V); V += [bl(x0, z0, base), bl(x1, z1, base), bl(x1, z1, top), bl(x0, z0, top)]; F.append((k, k + 1, k + 2, k + 3))
            UV += [(s / 16, 0), ((s + L) / 16, 0), ((s + L) / 16, (top - base) / 14), (s / 16, (top - base) / 14)]; s += L
        k = len(V); V += [bl(x, z, top) for x, z in p]; F.append(tuple(range(k, k + len(p)))); UV += [(x / 30, -z / 30) for x, z in p]
    return make_mesh(name, V, F, np.array(UV, np.float32), None, m) if F else None


def build():
    reset()
    objs = []
    for st, title in (('jamarat', 'Jamarat'), ('mina', 'Mina'), ('muzdalifah', 'Muzdalifah'), ('arafat', 'Arafat')):
        g = mat(f'Ground{title}', tex=f'{SRC}/{st}.jpg', rough=.95)
        H = np.load(f'{SRC}/{st}.npy')
        objs.append(terrain(f'Terrain{title}', H, J[st]['half'], J[st]['step'], g))
    rg = J['region']
    objs.append(terrain_rect('TerrainRegion', np.load(f'{SRC}/region.npy'), rg['halfX'], rg['halfZ'], rg['step'], mat('GroundRegion', tex=f'{SRC}/region.jpg', rough=.95)))
    S = 256; n = noise2d(S, S, (4, 16, 64), (0.4, 0.4, 0.2), 8)
    canvas = np.stack([244 + n * 10, 243 + n * 10, 238 + n * 10], -1)
    canvas[int(S * .53):int(S * .56)] = (208, 206, 198)        # حافة السقف
    for x in range(0, S, 32): canvas[:int(S * .45), x:x + 2] = (222, 220, 214)   # ألواح الجدار
    objs.append(tents_mesh(J['mina']['tents'], mat('TentFabric', tex=save_img('tent.jpg', canvas), rough=.85)))
    fl = facade_tex('fac_mash', 512, 4, 4, (226, 216, 196), (70, 70, 66), 'low')
    stone = emissive_mat('MashaerStone', fl[0], None, rough=.8)
    for st, title in (('mina', 'Mina'), ('muzdalifah', 'Muzdalifah'), ('arafat', 'Arafat')):
        o = blds(f'Bld{title}', J[st].get('bld', []), stone)
        if o: objs.append(o)
    export('mashaer_real.glb', objs)


if __name__ == '__main__':
    build()
