"""بيانات المشاعر الحقيقية: منى (الخيام الحقيقية)، الجمرات، مزدلفة، عرفات + خريطة المنطقة
لكل محطة: إطار محلي (أصل + دوران)، تضاريس حقيقية، صورة قمر صناعي 1024، مبانٍ/خيام من OSM، ومواقع المعالم.
المخرجات: out/mashaer/*.npy + *.jpg + mashaer.json
"""
import glob, json, math, os, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage
from shapely.geometry import Polygon, LineString, Point
sys.path.insert(0, __import__('os').path.dirname(__import__('os').path.abspath(__file__)))
from dem import Mosaic
from build_city_data_helpers import grade

ROOT = __import__('os').environ.get('OSM_ROOT', __import__('os').path.join(__import__('os').path.dirname(__import__('os').path.abspath(__file__)), 'work')); OUT = f'{ROOT}/out/mashaer'; os.makedirs(OUT, exist_ok=True)
D14 = Mosaic(f'{ROOT}/dem', 14, 'png', 'dem'); D12 = Mosaic(f'{ROOT}/dem', 12, 'png', 'dem')
I15 = Mosaic(f'{ROOT}/img24', 15, 'jpg', 'img'); I14 = Mosaic(f'{ROOT}/img24', 14, 'jpg', 'img'); I12 = Mosaic(f'{ROOT}/img24', 12, 'jpg', 'img')

def load(prefix):
    els = {}
    for f in glob.glob(f'{ROOT}/tiles/{prefix}_*.json'):
        try:
            for e in json.load(open(f))['elements']: els[(e['type'], e['id'])] = e
        except Exception: pass
    return list(els.values())

class Frame:
    """إطار محلي: الأصل (lat, lon)، rot بالدرجات (يدير المحور x المحلي)، 1 وحدة = 1 م"""
    def __init__(self, lat, lon, rot=0.0):
        self.lat, self.lon = lat, lon; self.C = math.cos(math.radians(lat)); self.r = math.radians(rot)
    def xz(self, lat, lon):
        x = (np.asarray(lon) - self.lon) * 111320 * self.C; z = -(np.asarray(lat) - self.lat) * 110574
        c, s = math.cos(self.r), math.sin(self.r)
        return x * c - z * s, x * s + z * c
    def inv(self, x, z):
        c, s = math.cos(self.r), math.sin(self.r)
        rx = x * c + z * s; rz = -x * s + z * c
        return self.lat - rz / 110574, self.lon + rx / (111320 * self.C)

def elev(lat, lon):
    a = D14.sample(lat, lon); b = D12.sample(lat, lon)
    inside = (lat > 21.331) & (lat < 21.434) & (lon > 39.856) & (lon < 40.004)
    return np.where(inside, a, b)

def stage(name, F, half, step, tex=1024, ref=None):
    xs = np.arange(-half, half + .1, step); X, Z = np.meshgrid(xs, xs)
    lat, lon = F.inv(X, Z)
    E = ndimage.gaussian_filter(elev(lat, lon), 1.0)
    e0 = float(elev(*F.inv(np.array(ref[0] if ref else 0.0), np.array(ref[1] if ref else 0.0)))) if True else 0
    H = (E - e0).astype(np.float32)
    t = (np.arange(tex) + .5) / tex * 2 * half - half; TX, TZ = np.meshgrid(t, t)
    la, lo = F.inv(TX, TZ)
    img = I15.sample(la, lo)
    m = ~((la > 21.331) & (la < 21.434) & (lo > 39.856) & (lo < 40.004))
    if m.any(): img[m] = I12.sample(la[m], lo[m])
    img = Image.fromarray(grade(img)).filter(ImageFilter.UnsharpMask(radius=2, percent=50, threshold=2))
    return H, img, e0

def hs(H, half, step, x, z):
    u = (np.asarray(x) + half) / step; v = (np.asarray(z) + half) / step
    u = np.clip(u, 0, H.shape[1] - 1.001); v = np.clip(v, 0, H.shape[0] - 1.001)
    i, j = np.floor(v).astype(int), np.floor(u).astype(int); fv, fu = v - i, u - j
    return H[i, j] * (1 - fu) * (1 - fv) + H[i, j + 1] * fu * (1 - fv) + H[i + 1, j] * (1 - fu) * fv + H[i + 1, j + 1] * fu * fv

def footprints(els, F, half, keep=lambda t: True):
    out = []
    for e in els:
        t = e.get('tags', {})
        if e['type'] != 'way' or 'building' not in t or not e.get('geometry') or not keep(t): continue
        p = [tuple(map(float, F.xz(q['lat'], q['lon']))) for q in e['geometry']]
        if len(p) < 4: continue
        P = Polygon(p)
        if not P.is_valid or P.area < 6: continue
        c = P.centroid
        if abs(c.x) > half - 10 or abs(c.y) > half - 10: continue
        out.append((P.simplify(.3), t))
    return out

def roads_paint(img, els, F, half, wide=False):
    S = img.width; k = S / (2 * half); d = ImageDraw.Draw(img, 'RGBA')
    W = {'motorway': 30, 'trunk': 26, 'primary': 22, 'secondary': 16, 'tertiary': 12, 'pedestrian': 10, 'footway': 4, 'service': 6}
    for e in els:
        t = e.get('tags', {}); hw = t.get('highway')
        if e['type'] != 'way' or hw not in W or not e.get('geometry'): continue
        q = [((float(x) + half) * k, (float(z) + half) * k) for x, z in (F.xz(p['lat'], p['lon']) for p in e['geometry'])]
        if len(q) < 2: continue
        col = (222, 216, 202, 200) if hw in ('pedestrian', 'footway') else (70, 68, 64, 225)
        d.line(q, fill=col, width=max(1, int(W[hw] * k)), joint='curve')
    return img

def bld_list(fps, H, half, step, hfn):
    out = []
    for P, t in fps:
        xs, zs = np.array(P.exterior.coords).T
        base = float(np.min(hs(H, half, step, xs, zs)))
        out.append({'p': [[round(float(x), 2), round(float(z), 2)] for x, z in list(P.exterior.coords)[:-1]], 'b': round(base, 2), 'h': round(hfn(P, t), 1), 'k': t.get('building')})
    return out

J = {}
mina_els = load('mina'); muz_els = load('muzd'); ara_els = load('arafat')
def node(els, name_part):
    for e in els:
        if e['type'] == 'node' and name_part in e.get('tags', {}).get('name', ''): return e['lat'], e['lon']
def wayc(els, name_part):
    for e in els:
        if e['type'] == 'way' and name_part in e.get('tags', {}).get('name', '') and e.get('bounds'):
            b = e['bounds']; return (b['minlat'] + b['maxlat']) / 2, (b['minlon'] + b['maxlon']) / 2

# ---------- الجمرات: المحور من الصغرى إلى الكبرى على x ----------
js, jw, jb = node(mina_els, 'الجمرة الصغرى'), node(mina_els, 'الجمرة الوسطى'), node(mina_els, 'الجمرة الكبرى')
F0 = Frame(*jw)
sx, sz = F0.xz(*js); bx, bz = F0.xz(*jb)
rot = math.degrees(math.atan2(float(bz - sz), float(bx - sx)))   # اتجاه الكبرى من الصغرى
FJ = Frame(jw[0], jw[1], -rot)
pits = [[round(float(FJ.xz(*p)[0]), 1), 0.0] for p in (js, jw, jb)]   # على محور الجسر
print('jamarat pits', pits, 'rot', rot)
HJ, IJ, e0 = stage('jamarat', FJ, 700, 8)
bridge = [P for P, t in footprints(mina_els, FJ, 700) if 'الجمرات' in t.get('name', '') or 'Jamar' in t.get('name:en', '')]
IJ = roads_paint(IJ, mina_els, FJ, 700); IJ.save(f'{OUT}/jamarat.jpg', quality=84)
# تسوية مسار الجسر عند منسوب الصفر
xsJ = np.arange(-700, 700.1, 8); XJ, ZJ = np.meshgrid(xsJ, xsJ)
deck = (np.abs(ZJ) < 45) & (XJ > pits[0][0] - 120) & (XJ < pits[2][0] + 120)
HJ = np.where(deck, np.minimum(HJ, 0) - .3, HJ); HJ = ndimage.gaussian_filter(HJ, .6); HJ[deck] = -.3
np.save(f'{OUT}/jamarat.npy', HJ.astype(np.float32))
J['jamarat'] = {'half': 700, 'step': 8, 'pits': pits, 'rot': rot, 'origin': jw, 'bridgeLen': round(pits[2][0] - pits[0][0] + 240)}

# ---------- منى: الوادي من الجمرات شرقاً، والخيام الحقيقية من OSM ----------
kh = wayc(mina_els, 'الخيف')
FMa = Frame(*kh)
ax, az = FMa.xz(*jb)   # محور الوادي: من مسجد الخيف نحو الجمرات (غرباً)
rotm = math.degrees(math.atan2(float(-az), float(-ax)))
FM = Frame(kh[0], kh[1], -rotm)
HM, IM, _ = stage('mina', FM, 900, 8)
tents = []
def tent_ok(t): return t.get('building') in ('yes', 'tent', 'roof') and not t.get('name')
fpm = footprints(mina_els, FM, 900, tent_ok)
for P, t in fpm:
    if P.area > 900 or P.area < 15: continue
    mr = P.minimum_rotated_rectangle; c = mr.centroid
    pts = list(mr.exterior.coords)[:4]
    e1 = math.hypot(pts[1][0] - pts[0][0], pts[1][1] - pts[0][1]); e2 = math.hypot(pts[2][0] - pts[1][0], pts[2][1] - pts[1][1])
    ang = math.atan2(pts[1][1] - pts[0][1], pts[1][0] - pts[0][0])
    tents.append([round(c.x, 1), round(c.y, 1), round(e1, 1), round(e2, 1), round(ang, 3), round(float(hs(HM, 900, 8, c.x, c.y)), 2)])
others = bld_list([(P, t) for P, t in footprints(mina_els, FM, 900) if not tent_ok(t) or P.area > 900], HM, 900, 8, lambda P, t: 14 if t.get('building') == 'mosque' else 10)
IM = roads_paint(IM, mina_els, FM, 900); IM.save(f'{OUT}/mina.jpg', quality=84)
np.save(f'{OUT}/mina.npy', HM)
khx = [0.0, 0.0]; jbx = [round(float(v), 1) for v in FM.xz(*jb)]
print('mina tents', len(tents), 'others', len(others), 'jamarat at', jbx)
J['mina'] = {'half': 900, 'step': 8, 'rot': rotm, 'origin': kh, 'tents': tents, 'bld': others, 'khayf': khx, 'jamarat': jbx}

# ---------- مزدلفة: الأصل 160 م جنوب المشعر الحرام (كما في المشهد) ----------
mash = wayc(muz_els, 'المشعر الحرام')
FZ0 = Frame(*mash)
FZ = Frame(*FZ0.inv(np.array(0.0), np.array(160.0)))
HZ, IZ, _ = stage('muzdalifah', FZ, 900, 8)
mz = [round(float(v), 1) for v in FZ.xz(*mash)]
bz_ = bld_list(footprints(muz_els, FZ, 900), HZ, 900, 8, lambda P, t: 16 if t.get('building') == 'mosque' else 8)
IZ = roads_paint(IZ, muz_els, FZ, 900); IZ.save(f'{OUT}/muzdalifah.jpg', quality=84)
np.save(f'{OUT}/muzdalifah.npy', HZ)
print('muzdalifah mosque at', mz, 'bld', len(bz_))
J['muzdalifah'] = {'half': 900, 'step': 8, 'origin': FZ.lat, 'mosque': mz, 'bld': bz_}

# ---------- عرفات: جبل الرحمة عند (60, -60) كما في المشهد، ومسجد نمرة في موضعه الحقيقي ----------
rah = node(ara_els, 'الرحمة') or wayc(ara_els, 'الرحمة') or (21.35530, 39.98390)
nam = wayc(ara_els, 'نمرة') or (21.35220, 39.96660)
FA0 = Frame(*rah)
FA = Frame(*FA0.inv(np.array(-60.0), np.array(60.0)))
HA, IA, _ = stage('arafat', FA, 1300, 10, tex=1024, ref=(60, -60))
HA = HA - float(np.percentile(HA, 20))    # الأرض المستوية حول الجبل عند الصفر تقريباً
# جبل الرحمة يوضع من المجسم (أدق من دقة الارتفاعات): تُسوّى الأرض تحته
xa = np.arange(-1300, 1300.1, 10); XA, ZA = np.meshgrid(xa, xa)
rr = np.hypot(XA - 60, ZA + 60); base_r = float(np.percentile(HA[(rr > 120) & (rr < 170)], 50))
w_ = np.clip((rr - 70) / 90, 0, 1); w_ = w_ * w_ * (3 - 2 * w_)
HA = HA * w_ + base_r * (1 - w_)
nm_ = [round(float(v), 1) for v in FA.xz(*nam)]
ba = bld_list(footprints(ara_els, FA, 1300), HA, 1300, 10, lambda P, t: 20 if t.get('building') == 'mosque' else 8)
IA = roads_paint(IA, ara_els, FA, 1300); IA.save(f'{OUT}/arafat.jpg', quality=84)
np.save(f'{OUT}/arafat.npy', HA.astype(np.float32))
peak = float(hs(HA, 1300, 10, 60, -60))   # منسوب قاعدة المجسم
print('arafat namirah at', nm_, 'rahmah h', round(peak, 1), 'bld', len(ba))
J['arafat'] = {'half': 1300, 'step': 10, 'namirah': nm_, 'rahmah': [60, -60, round(peak, 1)], 'bld': ba}

# ---------- خريطة المنطقة: مكة ← منى ← مزدلفة ← عرفات (1 وحدة = 12 م) ----------
SC = 12.0
FR = Frame(21.40, 39.905)
kab = (21.422517, 39.826194)
pts = {'haram': kab, 'mina': kh, 'muzdalifah': mash, 'arafat': rah, 'jamarat': jb}
RXZ = {k: [round(float(v) / SC, 1) for v in FR.xz(*p)] for k, p in pts.items()}
RH, RW = 1000, 1500   # نصف الامتداد بالوحدات: 24 كم × 36 كم
gx = np.arange(-RW, RW + .1, 12); gz = np.arange(-RH, RH + .1, 12); GX, GZ = np.meshgrid(gx, gz)
la, lo = FR.inv(GX * SC, GZ * SC)
HRg = ndimage.gaussian_filter(D12.sample(la, lo), 1.0)
HRg = ((HRg - float(D12.sample(*kab))) / SC * 1.6).astype(np.float32)   # تضخيم رأسي خفيف للوضوح
np.save(f'{OUT}/region.npy', HRg)
tw, th = 2048, int(2048 * RH / RW)
tx = (np.arange(tw) + .5) / tw * 2 * RW - RW; tz = (np.arange(th) + .5) / th * 2 * RH - RH; TX, TZ = np.meshgrid(tx, tz)
la, lo = FR.inv(TX * SC, TZ * SC)
img = I12.sample(la, lo)
m14 = (la > 21.331) & (la < 21.469) & (lo > 39.791) & (lo < 40.009)
img[m14] = I14.sample(la[m14], lo[m14])
Image.fromarray(grade(img)).save(f'{OUT}/region.jpg', quality=84)
J['region'] = {'scale': SC, 'halfX': RW, 'halfZ': RH, 'step': 12, 'pts': RXZ, 'vex': 1.6}
print('region pts', RXZ)
# شبكات ارتفاع مخففة (Int16 بالديسيمتر، base64) لوضع الحجاج والكاميرا على الأرض
import base64
def grid(H, half, step, n):
    xs = np.linspace(-half, half, n); X, Z = np.meshgrid(xs, xs)
    g = hs(H, half, step, X, Z)
    return {'n': n, 'half': half, 'd': base64.b64encode(np.clip(np.round(g * 10), -32000, 32000).astype('<i2').tobytes()).decode()}
J['jamarat']['grid'] = grid(HJ, 700, 8, 88)
J['mina']['grid'] = grid(HM, 900, 8, 113)
J['muzdalifah']['grid'] = grid(HZ, 900, 8, 113)
J['arafat']['grid'] = grid(HA, 1300, 10, 131)
rg_ = np.load(f'{OUT}/region.npy')
J['region']['grid'] = {'nx': rg_.shape[1], 'nz': rg_.shape[0], 'd': base64.b64encode(np.clip(np.round(rg_ * 10), -32000, 32000).astype('<i2').tobytes()).decode()}
# مركز منطقة الخيام في منى (نقطة الوقوف) ومواضع خيام مصغّرة على خريطة المنطقة
tc = np.array([[t[0], t[1]] for t in tents]) if tents else np.zeros((1, 2))
cx_, cz_ = np.median(tc, 0)
# أقرب نقطة شارع خالية بين الخيام
best = (cx_, cz_)
for r in range(0, 200, 6):
    ok = False
    for a in np.linspace(0, 2 * math.pi, 24, endpoint=False):
        x, z = cx_ + math.cos(a) * r, cz_ + math.sin(a) * r
        if all((x - t[0]) ** 2 + (z - t[1]) ** 2 > (max(t[2], t[3]) * .75 + 2) ** 2 for t in tents) and not any(Polygon(o['p']).buffer(25).contains(Point(x, z)) for o in others): best = (x, z); ok = True; break
    if ok: break
J['mina']['center'] = [round(float(best[0]), 1), round(float(best[1]), 1), round(float(hs(HM, 900, 8, best[0], best[1])), 2)]
rt = []
for t in tents[::2]:
    la, lo = FM.inv(np.array(t[0]), np.array(t[1])); x, z = FR.xz(la, lo); rt.append([round(float(x) / SC, 1), round(float(z) / SC, 1)])
J['region']['tents'] = rt
J['muzdalifah']['center'] = [0, 0, round(float(hs(HZ, 900, 8, 0, 0)), 2)]
J['jamarat']['center'] = [0, 0, 0]
J['arafat']['center'] = [0, 0, round(float(hs(HA, 1300, 10, 0, 0)), 2)]
json.dump(J, open(f'{OUT}/mashaer.json', 'w'), ensure_ascii=False, separators=(',', ':'))
print('saved', os.path.getsize(f'{OUT}/mashaer.json') // 1024, 'KB')
