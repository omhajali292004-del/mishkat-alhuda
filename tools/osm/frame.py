"""إطار المشهد: الكعبة في المركز، المحور z على امتداد المسعى (مدوّر φ عن الشمال الحقيقي)، 1 وحدة = 1 م."""
import json, math
import numpy as np
_d = json.load(open(__import__('os').path.join(__import__('os').environ.get('OSM_ROOT', __import__('os').path.join(__import__('os').path.dirname(__import__('os').path.abspath(__file__)), 'work')), 'haram_feat.json')))
def _poly(name):
    for e in _d['elements']:
        if e.get('tags', {}).get('name:en') == name and e.get('geometry'):
            return [(p['lat'], p['lon']) for p in e['geometry']]
def _centroid(pts):
    pts = pts[:-1] if pts[0] == pts[-1] else pts
    return sum(p[0] for p in pts) / len(pts), sum(p[1] for p in pts) / len(pts)
K0 = _centroid(_poly('Kaaba'))
C = math.cos(math.radians(K0[0]))
MLON, MLAT = 111320 * C, 110574
def raw(lat, lon):  # شرق، جنوب (بلا دوران)
    return (np.asarray(lon) - K0[1]) * MLON, -(np.asarray(lat) - K0[0]) * MLAT
_s = raw(*_centroid(_poly('Al Safa Mountain'))); _m = raw(*_centroid(_poly('Marwa')))
# دوران يجعل الصفا والمروة على خط x ثابت
PHI = math.atan2(float(_s[0] - _m[0]), float(_s[1] - _m[1]))
cp, sp = math.cos(PHI), math.sin(PHI)
def xz(lat, lon):
    x, z = raw(lat, lon)
    return x * cp - z * sp, x * sp + z * cp
def inv(x, z):
    rx = x * cp + z * sp; rz = -x * sp + z * cp
    return K0[0] - rz / MLAT, K0[1] + rx / MLON
if __name__ == '__main__':
    print('K0', K0, 'PHI deg', math.degrees(PHI))
    print('safa', xz(*_centroid(_poly('Al Safa Mountain'))), 'marwa', xz(*_centroid(_poly('Marwa'))))
    k = _poly('Kaaba'); print('kaaba', [tuple(round(float(v), 1) for v in xz(*p)) for p in k])
