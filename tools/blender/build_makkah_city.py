"""مدينة مكة الحقيقية حول المسجد الحرام (makkah_city.glb)
المدخلات من tools/osm (build_city_data.py): city.json + terrain_*.npy + ground_*.jpg + night_core.png
 - TerrainCore / TerrainOuter: تضاريس حقيقية بصورة القمر الصناعي (Sentinel-2 cloudless 2024 — EOX)
 - BldTower / BldMid / BldLow / BldRoof: مبانٍ من OpenStreetMap بارتفاعاتها + تعبئة إجرائية للأحياء غير المرسومة
 - HaramFacade / HaramRoof / HaramFloor: مخطط المسجد الحرام الحقيقي
الإحداثيات: الكعبة في المركز، 1 وحدة = 1 م. (Blender: Z للأعلى، و‎+Y = ‎-Z في three.js)
"""
import json, math, os, sys

import bpy  # noqa
import numpy as np
import mapbox_earcut as earcut

from common import TEX, export, load_img, mat, noise2d, reset, save_img, tileable

SRC = os.environ.get('CITY_OUT', '/home/claude/osm/out')
C = json.load(open(f'{SRC}/city.json'))
RT, RR = 22.2, 23.6     # سطح الحرم وحافته (موافق للمشهد)
rng = np.random.default_rng(3)


def bl(x, z, y=0.0):
    """إحداثيات المشهد (x شرق، z جنوب، y أعلى) → Blender"""
    return (x, -z, y)


def make_mesh(name, verts, faces, uvs=None, cols=None, m=None, uv2=None):
    me = bpy.data.meshes.new(name)
    me.from_pydata(verts, [], faces)
    me.validate(clean_customdata=False)
    if uvs is not None:
        uv = me.uv_layers.new(name='UVMap')
        loop_v = np.zeros(len(me.loops), np.int64); me.loops.foreach_get('vertex_index', loop_v)
        if isinstance(uvs, np.ndarray) and len(uvs) == len(verts):   # UV لكل رأس
            uv.data.foreach_set('uv', uvs[loop_v].ravel())
        else:                                                       # UV لكل زاوية وجه
            uv.data.foreach_set('uv', np.asarray(uvs, np.float32).ravel())
    if cols is not None:
        ca = me.color_attributes.new('Col', 'BYTE_COLOR', 'CORNER')
        ca.data.foreach_set('color', np.asarray(cols, np.float32).ravel())
    ob = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(ob)
    if m: me.materials.append(m)
    for p in me.polygons: p.use_smooth = False
    return ob


# ------------------------------------------------------------------ الأنسجة
def facade_tex(name, S, floors, bays, wall, glass, kind):
    """نسيج واجهة متكرر: floors طوابق × bays فتحات + خريطة إضاءة ليلية"""
    col = np.zeros((S, S, 3), np.float32); col[:] = wall
    n = noise2d(S, S, (6, 24, 96), (0.45, 0.35, 0.2), hash(name) % 97)
    col *= (0.93 + n[..., None] * 0.1)
    emi = np.zeros((S, S, 3), np.float32)
    fh, bw = S // floors, S // bays
    r = np.random.default_rng(hash(name) % 1000)
    for f in range(floors):
        y0 = f * fh
        col[y0:y0 + max(2, fh // 16)] *= 0.9                                   # خط بلاطة الطابق
        for b in range(bays):
            x0 = b * bw
            if kind == 'tower':   # ألواح زجاج طويلة بإطار رفيع
                wx0, wx1, wy0, wy1 = x0 + bw // 10, x0 + bw - bw // 10, y0 + fh // 8, y0 + fh - fh // 10
            elif kind == 'mid':
                wx0, wx1, wy0, wy1 = x0 + bw // 4, x0 + bw - bw // 4, y0 + fh // 4, y0 + fh - fh // 6
            else:
                wx0, wx1, wy0, wy1 = x0 + bw // 3, x0 + bw - bw // 3, y0 + fh // 3, y0 + fh - fh // 4
            g = np.array(glass) * (0.8 + r.random() * 0.35)
            col[wy0:wy1, wx0:wx1] = g
            col[wy0:wy0 + 2, wx0:wx1] *= 1.25                                   # انعكاس أعلى النافذة
            if kind != 'tower':
                col[wy1:wy1 + max(2, fh // 18), wx0 - 2:wx1 + 2] = np.array(wall) * 1.08   # عتبة
            if kind == 'low' and r.random() < 0.35:                            # مكيّف
                ax = wx1 - (wx1 - wx0) // 2; col[wy1 - fh // 7:wy1, ax - bw // 10:ax + bw // 10] = (205, 205, 200)
            if r.random() < (0.62 if kind == 'tower' else 0.45):
                emi[wy0:wy1, wx0:wx1] = np.array([255, 205, 140]) * (0.55 + r.random() * 0.45)
    return save_img(f'{name}_c.jpg', col), save_img(f'{name}_e.jpg', emi)


def roof_tex():
    S = 512
    n = noise2d(S, S, (8, 32, 128), (0.5, 0.3, 0.2), 41)
    col = np.stack([196 + n * 30, 190 + n * 28, 180 + n * 26], -1)
    r = np.random.default_rng(5)
    for _ in range(60):   # خزانات ومكيفات وبيوت درج
        x, y, w, h = r.integers(0, S - 40, 4); w, h = 8 + w % 30, 8 + h % 30
        c = r.choice([210, 150, 230]); col[y:y + h, x:x + w] = (c, c, c - 6)
        col[y + h:y + h + 3, x:x + w] *= 0.7
    return save_img('roof_c.jpg', tileable(col))


def arcade_tex():
    """واجهة المسجد الحرام: أقواس مدببة بطابقين ورخام فاتح"""
    W, Hh = 1024, 512
    col = np.zeros((Hh, W, 3), np.float32); col[:] = (238, 232, 218)
    n = noise2d(Hh, W, (8, 32, 128), (0.5, 0.3, 0.2), 9); col *= (0.95 + n[..., None] * 0.06)
    emi = np.zeros((Hh, W, 3), np.float32)
    bays = 8; bw = W // bays
    yy, xx = np.mgrid[0:Hh, 0:W]
    for b in range(bays):
        cx = b * bw + bw / 2
        for (top, bot, wid) in ((Hh * 0.08, Hh * 0.45, bw * 0.30), (Hh * 0.55, Hh * 0.98, bw * 0.36)):
            spring = top + (bot - top) * 0.35
            inside = (np.abs(xx - cx) < wid) & (yy > spring) & (yy < bot)
            dx = np.abs(xx - cx) / wid
            arch = (yy <= spring) & (yy > top) & (((spring - yy) / (spring - top)) < np.sqrt(np.clip(1 - dx, 0, 1)) * 1.0) & (dx < 1)
            m = inside | arch
            col[m] = (70, 66, 60)
            ring = (np.abs(xx - cx) < wid + 6) & (yy > top - 6) & (yy < bot) & ~m
            ring &= ((np.abs(xx - cx) > wid - 1) | (yy < spring + 3))
            col[ring & (yy < bot)] *= 0.86
            emi[m] = (255, 236, 196)
        col[int(Hh * 0.5):int(Hh * 0.53)] *= 0.82
    col[:int(Hh * 0.04)] *= 0.85
    return save_img('haram_arc_c.jpg', col), save_img('haram_arc_e.jpg', emi * 0.85)


def emissive_mat(name, ctex, etex, rough=0.65, vcol=False):
    m = mat(name, tex=ctex, rough=rough)
    nt = m.node_tree; bsdf = nt.nodes['Principled BSDF']
    if etex:
        en = nt.nodes.new('ShaderNodeTexImage'); en.image = load_img(etex)
        nt.links.new(en.outputs['Color'], bsdf.inputs['Emission Color'])
        bsdf.inputs['Emission Strength'].default_value = 1.0
    if vcol:   # لون الرأس يضرب في النسيج
        vc = nt.nodes.new('ShaderNodeVertexColor'); vc.layer_name = 'Col'
        mul = nt.nodes.new('ShaderNodeMix'); mul.data_type = 'RGBA'; mul.blend_type = 'MULTIPLY'; mul.inputs['Factor'].default_value = 1.0
        img = [n for n in nt.nodes if n.type == 'TEX_IMAGE' and n.image and n.image.filepath.endswith('_c.jpg')][0]
        nt.links.new(img.outputs['Color'], mul.inputs[6]); nt.links.new(vc.outputs['Color'], mul.inputs[7])
        nt.links.new(mul.outputs[2], bsdf.inputs['Base Color'])
    return m


# ------------------------------------------------------------------ المباني
PAL = {   # ألوان واجهات مكة: حجر فاتح، كريمي، رملي، رمادي، أبيض
    'tower': [(.96, .93, .86), (.86, .88, .9), (.93, .86, .74), (.82, .82, .8), (.98, .97, .94), (.9, .84, .74)],
    'mid': [(.95, .9, .8), (.9, .84, .72), (.84, .8, .74), (.97, .95, .9), (.88, .78, .66), (.8, .8, .78)],
    'low': [(.94, .88, .76), (.86, .8, .7), (.95, .92, .86), (.8, .74, .64), (.9, .84, .72), (.84, .84, .8), (.78, .7, .6)],
}
FLOOR = {'tower': (14.0, 12.0), 'mid': (14.0, 16.0), 'low': (12.0, 16.0)}   # ارتفاع/عرض تكرار النسيج بالمتر


def build_buildings(M):
    acc = {k: dict(v=[], f=[], uv=[], c=[]) for k in ('tower', 'mid', 'low', 'roof')}
    allb = [dict(b, kind='osm') for b in C['buildings']] + [dict(b, kind='proc') for b in C['proc']]
    for i, b in enumerate(allb):
        p = b['p']
        if len(p) < 3: continue
        h = b['h']; base = b['b'] - 0.6; top = b['b'] + h
        k = 'tower' if h >= 45 else 'mid' if h >= 16 else 'low'
        tint = PAL[k][(i * 7 + int(h)) % len(PAL[k])]
        tint = tuple(min(1, t * (0.94 + rng.random() * 0.08)) for t in tint) + (1.0,)
        # اتجاه عكس عقارب الساعة (من الأعلى) لتشير الوجوه للخارج
        a2 = sum(p[j][0] * p[(j + 1) % len(p)][1] - p[(j + 1) % len(p)][0] * p[j][1] for j in range(len(p)))
        if a2 > 0: p = p[::-1]
        A = acc[k]; fh, fw = FLOOR[k]
        s = 0.0; vtop = (top - base) / fh
        for j in range(len(p)):
            x0, z0 = p[j]; x1, z1 = p[(j + 1) % len(p)]
            L = math.hypot(x1 - x0, z1 - z0)
            if L < 0.05: continue
            n0 = len(A['v'])
            A['v'] += [bl(x0, z0, base), bl(x1, z1, base), bl(x1, z1, top), bl(x0, z0, top)]
            A['f'].append((n0, n0 + 1, n0 + 2, n0 + 3))
            u0, u1 = s / fw, (s + L) / fw; s += L
            A['uv'] += [(u0, 0), (u1, 0), (u1, vtop), (u0, vtop)]
            ao = tuple(c * .62 for c in tint[:3]) + (1.0,)   # تظليل أسفل الجدار (إطباق محيطي تقريبي)
            A['c'] += [ao, ao, tint, tint]
        R = acc['roof']; n0 = len(R['v'])
        R['v'] += [bl(x, z, top) for x, z in p]
        R['f'].append(tuple(range(n0, n0 + len(p))))
        R['uv'] += [(x / 22, -z / 22) for x, z in p]
        rt = (0.95 + rng.random() * 0.08,) * 3 + (1.0,)
        R['c'] += [rt] * len(p)
        # حافة سطح بسيطة للأبراج العالية
    obs = []
    for k, A in acc.items():
        if not A['f']: continue
        obs.append(make_mesh(f'Bld{k.capitalize()}', A['v'], A['f'], np.array(A['uv'], np.float32), A['c'], M[k]))
        print(k, len(A['f']), 'faces')
    return obs


# ------------------------------------------------------------------ التضاريس
def terrain(name, H, R, step, m, hole=None):
    n = H.shape[0]
    xs = np.arange(n) * step - R
    X, Z = np.meshgrid(xs, xs)
    verts = np.stack([X.ravel(), -Z.ravel(), H.ravel()], 1)
    uvs = np.stack([(X.ravel() + R) / (2 * R), 1 - (Z.ravel() + R) / (2 * R)], 1).astype(np.float32)
    faces = []
    for i in range(n - 1):
        for j in range(n - 1):
            if hole is not None:
                cx, cz = xs[j] + step / 2, xs[i] + step / 2
                if abs(cx) < hole - step and abs(cz) < hole - step: continue
            a = i * n + j
            faces.append((a, a + n, a + n + 1, a + 1))
    ob = make_mesh(name, [tuple(v) for v in verts], faces, uvs, None, m)
    for p in ob.data.polygons: p.use_smooth = True
    return ob


# ------------------------------------------------------------------ المسجد الحرام
def tri_poly(outer, holes, y):
    """مضلّع بفتحات → رؤوس ووجوه مثلثية"""
    rings = [np.array(outer, np.float64)] + [np.array(h, np.float64) for h in holes]
    allp = np.concatenate(rings)
    ends = np.cumsum([len(r) for r in rings]).astype(np.uint32)
    tris = earcut.triangulate_float64(allp, ends).reshape(-1, 3)
    verts = [bl(x, z, y) for x, z in allp]
    faces = []
    for a, b, c in tris:   # ترتيب عكس عقارب الساعة في Blender ليشير الوجه للأعلى
        (xa, ya, _), (xb, yb, _), (xc, yc, _) = verts[a], verts[b], verts[c]
        faces.append((a, b, c) if (xb - xa) * (yc - ya) - (yb - ya) * (xc - xa) > 0 else (a, c, b))
    return verts, faces, allp


def circle(r, n=96):
    return [(math.cos(a) * r, math.sin(a) * r) for a in np.linspace(0, 2 * math.pi, n, endpoint=False)][::-1]


def poly_tris(geom, y, scale, name, m):
    """مضلّع shapely (قد يكون متعدداً) → شبكة مثلثية مسطحة"""
    from shapely.geometry import MultiPolygon
    V, F, UV = [], [], []
    for g in (geom.geoms if isinstance(geom, MultiPolygon) else [geom]):
        if g.is_empty or g.area < 1: continue
        v, f, pts_ = tri_poly([c for c in g.exterior.coords][:-1], [[c for c in r.coords][:-1] for r in g.interiors], y)
        n0 = len(V); V += v; F += [tuple(i + n0 for i in t) for t in f]; UV += [(x / scale, -z / scale) for x, z in pts_]
    return make_mesh(name, V, F, np.array(UV, np.float32), None, m)


def haram_parts(M):
    from shapely.geometry import Polygon, Point
    from shapely.ops import unary_union
    parts = [Polygon(p['outer'], p['holes']).buffer(0) for p in C['haram']]
    objs = []
    v, f, uv = [], [], []
    for g in parts:   # الواجهة الخارجية: جدار بنسيج الأقواس حول كل جزء
        out = [c for c in g.exterior.coords][:-1]
        a2 = sum(out[j][0] * out[(j + 1) % len(out)][1] - out[(j + 1) % len(out)][0] * out[j][1] for j in range(len(out)))
        if a2 > 0: out = out[::-1]
        s = 0.0
        for j in range(len(out)):
            x0, z0 = out[j]; x1, z1 = out[(j + 1) % len(out)]
            L = math.hypot(x1 - x0, z1 - z0)
            if L < .05: continue
            n0 = len(v)
            v += [bl(x0, z0, -0.5), bl(x1, z1, -0.5), bl(x1, z1, RR), bl(x0, z0, RR), bl(x0, z0, RR), bl(x1, z1, RR), bl(x1, z1, RR + .9), bl(x0, z0, RR + .9)]
            f += [(n0, n0 + 1, n0 + 2, n0 + 3), (n0 + 4, n0 + 5, n0 + 6, n0 + 7)]
            uv += [(s / 56, 0), ((s + L) / 56, 0), ((s + L) / 56, 1), (s / 56, 1), (s / 56, .985), ((s + L) / 56, .985), ((s + L) / 56, 1), (s / 56, 1)]
            s += L
    objs.append(make_mesh('HaramFacade', v, f, np.array(uv, np.float32), None, M['arc']))
    allh = unary_union(parts)
    lay = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'assets', 'data', 'haram_layout.json')
    hole = Polygon(json.load(open(lay))['roofHole']) if os.path.exists(lay) else Point(0, 0).buffer(76, 64)   # فتحة مبنى المطاف (build_haram.py)
    objs.append(poly_tris(allh.difference(hole), RT, 18, 'HaramRoof', M['hroof']))
    objs.append(poly_tris(allh.difference(Point(0, 0).buffer(149.5, 96)), 0.0, 6, 'HaramFloor', M['marble']))
    return objs


def build():
    reset()
    ft = facade_tex('fac_tower', 512, 4, 4, (214, 214, 210), (58, 76, 92), 'tower')
    fm = facade_tex('fac_mid', 512, 4, 4, (226, 214, 192), (62, 70, 78), 'mid')
    fl = facade_tex('fac_low', 512, 4, 4, (226, 214, 194), (66, 66, 64), 'low')
    M = {
        'tower': emissive_mat('FacadeTower', *ft, rough=.35, vcol=True),
        'mid': emissive_mat('FacadeMid', *fm, vcol=True),
        'low': emissive_mat('FacadeLow', *fl, rough=.8, vcol=True),
        'roof': emissive_mat('Roof', roof_tex(), None, rough=.85, vcol=True),
    }
    at = arcade_tex()
    M['arc'] = emissive_mat('HaramArcade', *at, rough=.6); M['arc'].use_backface_culling = False
    # سطح الحرم: بلاطات رخام ومناور صغيرة (وجهان: يظهر سقفاً من الداخل)
    S = 512; rn = noise2d(S, S, (6, 24, 96), (0.4, 0.4, 0.2), 17)
    rc = np.stack([226 + rn * 14, 224 + rn * 14, 218 + rn * 14], -1)
    for i in range(0, S, 64): rc[i:i + 3] *= .9; rc[:, i:i + 3] *= .9
    for (x, y) in ((96, 96), (352, 352)): rc[y:y + 64, x:x + 64] = (198, 196, 190); rc[y + 6:y + 58, x + 6:x + 58] = (232, 230, 224)
    M['hroof'] = mat('HaramRoofMarble', tex=save_img('hroof.jpg', tileable(rc)), rough=0.45, double=True)
    mn = noise2d(256, 256, (4, 16, 64), (0.4, 0.4, 0.2), 3)
    M['marble'] = mat('HaramFloorMarble', tex=save_img('hfloor.jpg', tileable(np.stack([196 + mn * 12, 192 + mn * 12, 184 + mn * 12], -1))), rough=.3)   # أغمق قليلاً: تحت السقف
    gc = emissive_mat('GroundCity', f'{SRC}/ground_core.jpg', None, rough=.95)
    # إضاءة الشوارع ليلاً
    nt = gc.node_tree; en = nt.nodes.new('ShaderNodeTexImage'); en.image = load_img(f'{SRC}/night_core.png')
    nt.links.new(en.outputs['Color'], nt.nodes['Principled BSDF'].inputs['Emission Color'])
    nt.nodes['Principled BSDF'].inputs['Emission Strength'].default_value = 1.0
    go = mat('GroundFar', tex=f'{SRC}/ground_outer.jpg', rough=.95)
    Hc = np.load(f'{SRC}/terrain_core.npy'); Ho = np.load(f'{SRC}/terrain_outer.npy')
    objs = [terrain('TerrainCore', Hc, C['core'], C['cstep'], gc), terrain('TerrainOuter', Ho, C['outer'], C['ostep'], go, hole=C['core'])]
    objs += build_buildings(M)
    objs += haram_parts(M)
    export('makkah_city.glb', objs)


if __name__ == '__main__':
    build()
