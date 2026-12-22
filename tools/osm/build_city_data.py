"""يجهّز بيانات مدينة مكة الحقيقية للمشهد:
 - تضاريس (شبكة قريبة 3.2 كم بدقة 8 م + شبكة بعيدة 14 كم بدقة 70 م) من ارتفاعات Terrarium
 - صورتا أرض من Sentinel-2 cloudless 2024 (EOX) مع رسم الشوارع والساحات من OSM
 - المباني من OSM بارتفاعاتها، ثم تعبئة الأحياء غير المرسومة بمبانٍ إجرائية حسب صورة القمر الصناعي
 - مخطط المسجد الحرام والمآذن والأبواب
المخرجات في out/ : city.json + terrain_*.npy + ground_*.jpg + night_*.png
"""
import glob, hashlib, json, math, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage
from shapely.geometry import Polygon, MultiPolygon, LineString, Point, box
from shapely.ops import unary_union, polygonize, linemerge
from shapely.prepared import prep

ROOT = __import__('os').environ.get('OSM_ROOT', __import__('os').path.join(__import__('os').path.dirname(__import__('os').path.abspath(__file__)), 'work'))
sys.path.insert(0, ROOT)
from frame import xz, inv, PHI, K0
from dem import Mosaic

OUT = f'{ROOT}/out'
E0 = 278.0                       # منسوب أرض المطاف تقريباً
CORE, CSTEP = 1600, 12           # نصف عرض الشبكة القريبة وخطوتها
OUTER, OSTEP = 7000, 90
CTEX, OTEX = 2048, 2048

def hrand(*k):
    h = hashlib.md5(('|'.join(map(str, k))).encode()).digest()
    return int.from_bytes(h[:4], 'little') / 2 ** 32

def load(pattern):
    els = {}
    for f in sorted(glob.glob(f'{ROOT}/tiles/{pattern}')):
        try: d = json.load(open(f))
        except Exception: print('bad', f); continue
        for e in d.get('elements', []):
            k = (e['type'], e['id'])
            if k in els and not (e.get('members') and not els[k].get('members')): continue
            els[k] = e
    return list(els.values())

def pts(geom): return [xz(p['lat'], p['lon']) for p in geom if p]
def shape_of(e):
    """مضلّع المبنى/المنطقة في إحداثيات المشهد"""
    if e['type'] == 'way':
        g = e.get('geometry') or []
        if len(g) < 4: return None
        p = Polygon([(float(x), float(z)) for x, z in pts(g)])
    else:
        outer = [LineString([(float(x), float(z)) for x, z in pts(m['geometry'])]) for m in e.get('members', []) if m.get('role') == 'outer' and m.get('geometry') and len(m['geometry']) > 1]
        inner = [LineString([(float(x), float(z)) for x, z in pts(m['geometry'])]) for m in e.get('members', []) if m.get('role') == 'inner' and m.get('geometry') and len(m['geometry']) > 1]
        if not outer: return None
        polys = list(polygonize(linemerge(outer)))
        if not polys: return None
        p = unary_union(polys)
        if inner:
            holes = list(polygonize(linemerge(inner)))
            if holes: p = p.difference(unary_union(holes))
    if not p.is_valid: p = p.buffer(0)
    return p if not p.is_empty else None

def num(v):
    try: return float(str(v).split()[0].replace(',', '.'))
    except Exception: return None

# ---------------------------------------------------------------------
print('PHI', math.degrees(PHI))
haram_els = load('haram_rel.json')
haram = None
for e in haram_els:
    if e['type'] == 'relation' and e.get('tags', {}).get('name:en') == 'Grand Mosque of Mecca':
        haram = shape_of(e)
if haram is None:
    print('!! no haram relation, fallback circle'); haram = Point(0, 0).buffer(170)
haram = haram.buffer(1.5).buffer(-1.5).simplify(1.0)
HPARTS = list(haram.geoms) if isinstance(haram, MultiPolygon) else [haram]
print('haram parts', [round(g.area) for g in HPARTS])
print('haram area', round(haram.area), 'bounds', [round(v) for v in haram.bounds])
minarets = []
for e in haram_els:
    t = e.get('tags', {})
    if t.get('building') == 'minaret' or t.get('man_made') == 'minaret':
        if e['type'] == 'node': minarets.append(tuple(map(float, xz(e['lat'], e['lon']))))
        else:
            s = shape_of(e)
            if s is not None: c = s.centroid; minarets.append((c.x, c.y))
print('minarets', len(minarets))

# ---------- الطرق ----------
WID = {'motorway': 26, 'trunk': 22, 'primary': 18, 'secondary': 14, 'tertiary': 11, 'motorway_link': 9, 'trunk_link': 9, 'primary_link': 8, 'secondary_link': 7,
       'residential': 7, 'unclassified': 7, 'living_street': 5, 'service': 4.5, 'pedestrian': 6}
roads = []
for e in load('roads_*.json'):
    t = e.get('tags', {}); hw = t.get('highway')
    if hw not in WID or not e.get('geometry'): continue
    if t.get('tunnel') in ('yes', 'building_passage') or t.get('layer', '0').startswith('-'): continue
    line = [tuple(map(float, p)) for p in pts(e['geometry'])]
    area = t.get('area') == 'yes' or (hw == 'pedestrian' and line[0] == line[-1] and len(line) > 3)
    roads.append({'hw': hw, 'w': WID[hw], 'pts': line, 'area': area, 'bridge': t.get('bridge') == 'yes', 'name': t.get('name', '')})
print('roads', len(roads))
landuse = load('landuse_*.json') + load('peaks.json')
peaks = [(tuple(map(float, xz(e['lat'], e['lon']))), e.get('tags', {}).get('name', '')) for e in landuse if e['type'] == 'node' and e.get('tags', {}).get('natural') == 'peak']
print('peaks', len(peaks))

# ---------- التضاريس ----------
D14 = Mosaic(f'{ROOT}/dem', 14, 'png', 'dem'); D11 = Mosaic(f'{ROOT}/dem', 11, 'png', 'dem')
def elev(X, Z):
    lat, lon = inv(X, Z)
    a = D14.sample(lat, lon); b = D11.sample(lat, lon)
    lat0, lat1 = 21.372, 21.473; lon0, lon1 = 39.762, 39.888
    inside = (lat > lat0) & (lat < lat1) & (lon > lon0) & (lon < lon1)
    return np.where(inside, a, b) - E0
cx = np.arange(-CORE, CORE + .1, CSTEP); CX, CZ = np.meshgrid(cx, cx)
H = ndimage.gaussian_filter(elev(CX, CZ), 1.2)
# تسوية الحرم وما حوله: داخل المخطط = 0 ثم تدرّج 90 م
import shapely
dist = np.zeros_like(H)
hb = haram.buffer(6)
inside = shapely.contains_xy(hb, CX, CZ)
# مسافة تقريبية من حدود الحرم عبر تحويل المسافة على الشبكة
dist = ndimage.distance_transform_edt(~inside) * CSTEP
blend = np.clip((dist - 8) / 170, 0, 1); blend = blend * blend * (3 - 2 * blend)
H = H * blend + 0 * (1 - blend)
H[inside] = -0.25
# ساحات الحرم المشاة (مسطحة عند منسوب قريب)
print('terrain core', H.shape, float(H.min()), float(H.max()))

def hsample(x, z):
    """ارتفاع التضاريس القريبة (bilinear)"""
    u = (np.asarray(x) + CORE) / CSTEP; v = (np.asarray(z) + CORE) / CSTEP
    u = np.clip(u, 0, H.shape[1] - 1.001); v = np.clip(v, 0, H.shape[0] - 1.001)
    i, j = np.floor(v).astype(int), np.floor(u).astype(int); fv, fu = v - i, u - j
    return H[i, j] * (1 - fu) * (1 - fv) + H[i, j + 1] * fu * (1 - fv) + H[i + 1, j] * (1 - fu) * fv + H[i + 1, j + 1] * fu * fv

# ---------- المباني من OSM ----------
SKIP_REL = {12896421}   # أبراج الساعة: يوضع نموذجنا مكانها
abraj = None
buildings = []
hprep = prep(haram.buffer(-1.5))
BLD = load('bld_*.json')
for e in BLD:
    if e['type'] == 'relation' and e['id'] in SKIP_REL: abraj = shape_of(e)
aprep = prep(abraj.buffer(4)) if abraj is not None else None
for e in BLD:
    t = e.get('tags', {})
    if e['type'] == 'relation' and e['id'] in SKIP_REL:
        s = shape_of(e)
        if s is not None: abraj = s
        continue
    s = shape_of(e)
    if s is None or s.area < 12: continue
    if isinstance(s, MultiPolygon): s = max(s.geoms, key=lambda g: g.area)
    c = s.centroid
    if abs(c.x) > CORE - 20 or abs(c.y) > CORE - 20: continue
    if hprep.contains(c) or (aprep is not None and aprep.contains(c)): continue
    if t.get('building') in ('roof', 'canopy', 'ruins', 'collapsed', 'no') or t.get('layer', '0').startswith('-'): continue
    s = s.simplify(.6)
    h = num(t.get('height')) or num(t.get('building:height'))
    lv = num(t.get('building:levels'))
    d = math.hypot(c.x, c.y); r = hrand(e['id'])
    if not h and lv: h = lv * 3.5 + 3
    nm_ = t.get('name', '') + t.get('name:en', '')
    if not h and (t.get('amenity') in ('toilets', 'parking', 'parking_entrance') or t.get('building') in ('parking', 'garage', 'garages', 'service', 'kiosk', 'toilets', 'shed', 'hut') or any(w in nm_ for w in ('حمامات', 'دورات', 'Toilet', 'Parking', 'مواقف'))):
        h = 6 + r * 3
    if not h:
        a = s.area
        if t.get('building') == 'construction': h = 6 + r * 30
        elif d < 650: h = min(105, max(20, math.sqrt(a) * (1.1 + r * .9))) if a > 300 else 12 + r * 18
        elif d < 1300: h = min(70, max(12, math.sqrt(a) * (.8 + r * .6))) if a > 250 else 8 + r * 12
        else: h = 7 + r * 12
    h = float(min(h, 330))
    xs, zs = np.array(s.exterior.coords).T
    base = float(np.min(hsample(xs, zs)))
    buildings.append({'p': [[round(float(x), 2), round(float(z), 2)] for x, z in list(s.exterior.coords)[:-1]], 'b': round(base, 2), 'h': round(h, 1), 'id': e['id'], 'name': t.get('name', ''), 'osm': 1})
print('osm buildings', len(buildings))

# ---------- صور الأرض ----------
I15 = Mosaic(f'{ROOT}/img24', 15, 'jpg', 'img'); I14 = Mosaic(f'{ROOT}/img24', 14, 'jpg', 'img'); I11 = Mosaic(f'{ROOT}/img24', 11, 'jpg', 'img')
def grade(a):
    """تدفئة الألوان وتخفيف الأخضر المصطنع لتقارب لون صخور مكة"""
    a = a.astype(np.float32)
    lum = a @ np.array([.3, .59, .11], np.float32)
    g_ex = np.clip(a[..., 1] - (a[..., 0] + a[..., 2]) / 2, 0, None)
    a[..., 1] -= g_ex * .75
    a = lum[..., None] + (a - lum[..., None]) * .85
    a = a * np.array([1.12, 1.0, .86], np.float32) + np.array([14, 8, 0], np.float32)
    a = (a - 128) * 1.08 + 128
    return np.clip(a, 0, 255).astype(np.uint8)
def tex(R, S, mosaics):
    xs = (np.arange(S) + .5) / S * 2 * R - R
    X, Z = np.meshgrid(xs, xs)
    lat, lon = inv(X, Z)
    out = None
    for M, bb in mosaics:
        s = M.sample(lat, lon)
        if out is None or bb is None: out = s
        else:
            la0, la1, lo0, lo1 = bb
            m = ((lat > la0) & (lat < la1) & (lon > lo0) & (lon < lo1))[..., None]
            out = np.where(m, s, out)
    return grade(out), X, Z
# الترتيب: الأدق في الأخير
ctex, CXt, CZt = tex(CORE, CTEX, [(I11, None), (I14, (21.371, 21.474, 39.761, 39.889)), (I15, (21.396, 21.449, 39.796, 39.859))])
otex, _, _ = tex(OUTER, OTEX, [(I11, None), (I14, (21.371, 21.474, 39.761, 39.889))])
img = Image.fromarray(ctex).filter(ImageFilter.UnsharpMask(radius=2, percent=60, threshold=2))
night = Image.new('L', (CTEX, CTEX), 0)
dr, dn = ImageDraw.Draw(img, 'RGBA'), ImageDraw.Draw(night)
k = CTEX / (2 * CORE)
P = lambda x, z: ((x + CORE) * k, (z + CORE) * k)
# الساحات المشاة حول الحرم
for r_ in roads:
    if r_['area'] and len(r_['pts']) > 3:
        dr.polygon([P(*p) for p in r_['pts']], fill=(232, 226, 214, 235))
order = ['service', 'living_street', 'pedestrian', 'unclassified', 'residential', 'tertiary', 'secondary_link', 'primary_link', 'trunk_link', 'motorway_link', 'secondary', 'primary', 'trunk', 'motorway']
for hw in order:
    for r_ in roads:
        if r_['hw'] != hw or r_['area']: continue
        q = [P(*p) for p in r_['pts']]
        if len(q) < 2: continue
        w = max(1, int(r_['w'] * k))
        col = (232, 226, 214, 220) if hw == 'pedestrian' else (78, 76, 72, 235)
        dr.line(q, fill=(46, 44, 42, 120) if hw != 'pedestrian' else (200, 192, 178, 150), width=w + 2, joint='curve')
        dr.line(q, fill=col, width=w, joint='curve')
        if r_['w'] >= 14: dr.line(q, fill=(230, 226, 210, 110), width=1)
        dn.line(q, fill=200 if r_['w'] >= 11 else 120, width=w + 2, joint='curve')
# المسجد الحرام: رخام أبيض
for g in HPARTS: dr.polygon([P(*p) for p in g.exterior.coords], fill=(244, 241, 234, 255))
img.save(f'{OUT}/ground_core.jpg', quality=84)
night.filter(ImageFilter.GaussianBlur(2)).save(f'{OUT}/night_core.png')
Image.fromarray(otex).save(f'{OUT}/ground_outer.jpg', quality=82)

# ---------- التضاريس البعيدة ----------
ox = np.arange(-OUTER, OUTER + .1, OSTEP); OX, OZ = np.meshgrid(ox, ox)
HO = ndimage.gaussian_filter(elev(OX, OZ), .8)
inner = (np.abs(OX) < CORE - OSTEP) & (np.abs(OZ) < CORE - OSTEP)
HO[(np.abs(OX) <= CORE) & (np.abs(OZ) <= CORE)] = hsample(OX, OZ)[(np.abs(OX) <= CORE) & (np.abs(OZ) <= CORE)] - .6

# ---------- تعبئة الأحياء غير المرسومة ----------
RES = 2.0
N = int(2 * CORE / RES)
excl = Image.new('L', (N, N), 0); de = ImageDraw.Draw(excl)
Q = lambda x, z: ((x + CORE) / RES, (z + CORE) / RES)
hb35 = haram.buffer(35)
for g in (hb35.geoms if hasattr(hb35, 'geoms') else [hb35]): de.polygon([Q(*p) for p in g.exterior.coords], fill=255)
if abraj is not None:
    for g in (abraj.geoms if isinstance(abraj, MultiPolygon) else [abraj]): de.polygon([Q(*p) for p in g.buffer(20).exterior.coords], fill=255)
for b in buildings: de.polygon([Q(*p) for p in b['p']], fill=255)
for r_ in roads:
    if r_['area']: de.polygon([Q(*p) for p in r_['pts']], fill=255); continue
    de.line([Q(*p) for p in r_['pts']], fill=255, width=int((r_['w'] + 5) / RES))
for e in landuse:
    t = e.get('tags', {})
    if e['type'] == 'way' and (t.get('landuse') in ('construction', 'cemetery', 'grass', 'brownfield', 'railway') or t.get('leisure') in ('park', 'pitch', 'garden')):
        s = shape_of(e)
        if s is not None and s.geom_type == 'Polygon': de.polygon([Q(*p) for p in s.exterior.coords], fill=255)
excl = np.asarray(excl.filter(ImageFilter.MaxFilter(5))) > 0
# مؤشر العمران من الصورة: تباين محلي عالٍ وانحدار معتدل
lum = (ctex.astype(np.float32) @ np.array([.3, .59, .11], np.float32))
urb = ndimage.gaussian_filter(np.abs(lum - ndimage.gaussian_filter(lum, 2)), 4)
urb = ndimage.gaussian_filter((urb > np.percentile(urb, 52)).astype(np.float32), 5)
gy, gx = np.gradient(H, CSTEP)
slope = np.hypot(gx, gy)
# شبكة الطرق لتوجيه المباني
seg = []
for r_ in roads:
    if r_['area']: continue
    p = r_['pts']
    for a, b in zip(p, p[1:]):
        if math.hypot(b[0] - a[0], b[1] - a[1]) > 1: seg.append(((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, math.atan2(b[1] - a[1], b[0] - a[0])))
from scipy.spatial import cKDTree
segA = np.array(seg) if seg else np.zeros((1, 3))
tree = cKDTree(segA[:, :2])
def at(arr, x, z, R_, step):
    i = int((z + R_) / step); j = int((x + R_) / step)
    i = min(max(i, 0), arr.shape[0] - 1); j = min(max(j, 0), arr.shape[1] - 1); return arr[i, j]
urb_thr = 0.55
proc = []
rng = np.random.default_rng(7)
SP = 15.0
for gz in np.arange(-CORE + 40, CORE - 40, SP):
    for gx_ in np.arange(-CORE + 40, CORE - 40, SP):
        x = gx_ + rng.uniform(-3, 3); z = gz + rng.uniform(-3, 3)
        d = math.hypot(x, z)
        if d > 1550 or d < 120: continue
        if at(slope, x, z, CORE, CSTEP) > .42: continue
        u = at(urb, x, z, CORE, CTEX * 0 + 2 * CORE / CTEX)
        if u < urb_thr: continue
        _, ii = tree.query((x, z)); ang = segA[ii, 2] if seg else 0
        w = rng.uniform(8.5, 13.5); dd = rng.uniform(8.5, 13.5)
        ca, sa = math.cos(ang), math.sin(ang)
        corners = [(x + ca * sx * w / 2 - sa * sz * dd / 2, z + sa * sx * w / 2 + ca * sz * dd / 2) for sx, sz in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
        if any(excl[min(N - 1, max(0, int((cz + CORE) / RES))), min(N - 1, max(0, int((cx_ + CORE) / RES)))] for cx_, cz in corners + [(x, z)]): continue
        r = rng.random()
        if d < 700: h = 13 + r * 24 + (r > .9) * 25
        elif d < 1100: h = 9 + r * 15
        else: h = 6.5 + r * 11
        base = float(min(hsample(np.array([c[0] for c in corners]), np.array([c[1] for c in corners]))))
        proc.append({'p': [[round(cx_, 2), round(cz, 2)] for cx_, cz in corners], 'b': round(base, 2), 'h': round(h, 1)})
print('procedural', len(proc))

# خفض التضاريس تحت المباني إلى قاعدتها
hm = Image.new('F', H.shape[::-1], 1e9); dh = ImageDraw.Draw(hm)
for b in buildings + proc:
    dh.polygon([((x + CORE) / CSTEP, (z + CORE) / CSTEP) for x, z in b['p']], fill=b['b'])
ab_base = 0.0
if abraj is not None:
    ag = abraj if abraj.geom_type == 'Polygon' else max(abraj.geoms, key=lambda g: g.area)
    ax, az = np.array(ag.exterior.coords).T; ab_base = float(np.min(hsample(ax, az)))
    dh.polygon([((x + CORE) / CSTEP, (z + CORE) / CSTEP) for x, z in ag.buffer(6).exterior.coords], fill=ab_base)
hm = np.asarray(hm)
H = np.minimum(H, hm)
np.save(f'{OUT}/terrain_core.npy', H.astype(np.float32)); np.save(f'{OUT}/terrain_outer.npy', HO.astype(np.float32))

# ---------- الأبواب والمعالم الحقيقية ----------
feats = json.load(open(f'{ROOT}/haram_feat.json'))['elements']
gates = []
for e in feats:
    t = e.get('tags', {})
    if e['type'] == 'node' and t.get('entrance') == 'main' and (t.get('name') or t.get('name:en')) and 'Jab' not in t.get('name:en', '') and 'Jumeirah' not in t.get('name', ''):
        x, z = map(float, xz(e['lat'], e['lon']))
        if not haram.buffer(25).contains(Point(x, z)): continue
        # الاتجاه: عمودي على أقرب ضلع في المخطط نحو الخارج
        ext = min((g.exterior for g in HPARTS), key=lambda r: r.distance(Point(x, z))); dpos = ext.project(Point(x, z)); a = ext.interpolate(max(0, dpos - 3)); b = ext.interpolate(dpos + 3)
        tx, tz = b.x - a.x, b.y - a.y; l = math.hypot(tx, tz) or 1; nx, nz = tz / l, -tx / l
        p = ext.interpolate(dpos)
        if (p.x + nx) ** 2 + (p.y + nz) ** 2 < p.x ** 2 + p.y ** 2: nx, nz = -nx, -nz
        gates.append({'name': t.get('name', ''), 'en': t.get('name:en', ''), 'ref': t.get('ref', ''), 'x': round(p.x, 1), 'z': round(p.y, 1), 'dx': round(nx, 3), 'dz': round(nz, 3)})
print('gates', len(gates), [g['name'] for g in gates])
marks = {}
for e in feats:
    n = e.get('tags', {}).get('name:en', '')
    if n in ('As Safa', 'Al Marwa', 'Maqam Ibrahim', 'Al Safa Royal Palace') and e['type'] == 'node':
        marks[n] = [round(float(v), 1) for v in xz(e['lat'], e['lon'])]
ab = None
if abraj is not None:
    c = abraj.centroid; mb = abraj.minimum_rotated_rectangle
    ab = {'base': round(ab_base, 1), 'x': round(c.x, 1), 'z': round(c.y, 1), 'bounds': [round(v, 1) for v in abraj.bounds], 'poly': [[round(x, 1), round(z, 1)] for x, z in (abraj.exterior.coords if abraj.geom_type == 'Polygon' else max(abraj.geoms, key=lambda g: g.area).exterior.coords)]}
named = [{'name': b['name'], 'x': round(float(np.mean([p[0] for p in b['p']])), 1), 'z': round(float(np.mean([p[1] for p in b['p']])), 1), 'h': b['h']} for b in buildings if b['name'] and b['h'] > 40]
city = {
    'phi': PHI, 'k0': K0, 'e0': E0, 'core': CORE, 'cstep': CSTEP, 'outer': OUTER, 'ostep': OSTEP,
    'haram': [{'outer': [[round(x, 2), round(z, 2)] for x, z in g.exterior.coords][:-1], 'holes': [[[round(x, 2), round(z, 2)] for x, z in r.coords][:-1] for r in g.interiors]} for g in HPARTS],
    'minarets': [[round(x, 1), round(z, 1)] for x, z in minarets], 'gates': gates, 'marks': marks, 'abraj': ab,
    'peaks': [{'x': round(p[0][0], 1), 'z': round(p[0][1], 1), 'name': p[1], 'h': round(float(at(H, p[0][0], p[0][1], CORE, CSTEP)) if abs(p[0][0]) < CORE and abs(p[0][1]) < CORE else 0, 1)} for p in peaks],
    'named': named,
    'buildings': buildings, 'proc': proc,
}
json.dump(city, open(f'{OUT}/city.json', 'w'), ensure_ascii=False)
print('written', len(json.dumps(city)) // 1024, 'KB')

# ---------- بيانات خفيفة للواجهة (assets/data/makkah_real.json) ----------
from collections import defaultdict
byname = defaultdict(list)
for r_ in roads:
    r_['name'] = __import__('re').sub(r'[\u064B-\u065F\u0670]', '', r_['name'])
    if r_['name'] and __import__('re').search(r'[\u0600-\u06FF]', r_['name']) and r_['hw'] in ('motorway', 'trunk', 'primary', 'secondary', 'tertiary') and not r_['area']:
        byname[r_['name']].append(r_['pts'])
streets = []
for nm, lines in byname.items():
    L = sum(LineString(l).length for l in lines if len(l) > 1)
    if L < 250: continue
    ml = linemerge([LineString(l) for l in lines if len(l) > 1])
    best = max(ml.geoms, key=lambda g: g.length) if ml.geom_type == 'MultiLineString' else ml
    best = best.simplify(4)
    if best.distance(Point(0, 0)) > 1400: continue
    streets.append({'name': nm, 'len': round(L), 'pts': [[round(x, 1), round(z, 1)] for x, z in best.coords]})
streets.sort(key=lambda s: LineString(s['pts']).distance(Point(0, 0)))
mapb = [[[round(x), round(z)] for x, z in Polygon(b['p']).simplify(2).exterior.coords][:-1] for b in buildings if Polygon(b['p']).area > 60]
omar = [b for b in buildings if 'جبل عمر' in b['name'] or 'Jabal Omar' in b['name'] or 'Jabel Omar' in b['name']]
light = {
    'phi': PHI, 'k0': K0,
    'haram': city['haram'], 'gates': gates, 'minarets': city['minarets'], 'marks': marks, 'abraj': ab, 'peaks': city['peaks'],
    'named': named, 'streets': streets[:14], 'bld': mapb,
    'omar': [round(float(np.mean([np.mean([p[0] for p in b['p']]) for b in omar])), 1), round(float(np.mean([np.mean([p[1] for p in b['p']]) for b in omar])), 1)] if omar else None,
}
# اتجاهات المعالم البعيدة الحقيقية (زاوية المشهد: الشرق = 0، الشمال = 90، مع دوران φ) ومسافاتها
FARP = {'maala': (21.4318, 39.8296), 'hira': (21.4576, 39.8615), 'thawr': (21.3775, 39.8497), 'mina': (21.4140, 39.8930), 'muzdalifah': (21.3833, 39.9121), 'arafat': (21.3549, 39.9842)}
far = {}
for k_, (la, lo) in FARP.items():
    x, z = map(float, xz(la, lo)); far[k_] = [round((math.degrees(math.atan2(-z, x)) + 360) % 360, 1), round(math.hypot(x, z) / 1000, 1)]
light['far'] = far
json.dump(light, open(f'{OUT}/makkah_real.json', 'w'), ensure_ascii=False, separators=(',', ':'))
print('light json', len(json.dumps(light, ensure_ascii=False)) // 1024, 'KB', 'streets', [s['name'] for s in streets[:14]])
