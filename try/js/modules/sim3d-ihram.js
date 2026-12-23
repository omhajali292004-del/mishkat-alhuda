// =====================================================================
//  لباس الإحرام: رداء وإزار منسدلان بثنيات حقيقية، بدل القطع الضيقة القديمة.
//  تُبنى الهندسة مرة عند تحميل مجسم الشخص، وتأخذ أوزان الهيكل من القطع القديمة،
//  فتعمل مع كل الحركات والوضعيات كما هي.
//  الشخص يواجه -Z، ويمينه +X. الأطوال بالمتر لقامة 1.84.
// =====================================================================
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const curve = (pts) => (y) => { if (y >= pts[0][0]) return pts[0][1]; for (let i = 1; i < pts.length; i++) if (y >= pts[i][0]) { const [a, b] = [pts[i - 1], pts[i]], t = (a[0] - y) / (a[0] - b[0]); return a[1] + (b[1] - a[1]) * t * t * (3 - 2 * t) * .5 + (b[1] - a[1]) * t * .5; } return pts[pts.length - 1][1]; };
// نصف العرض ونصف العمق عند كل ارتفاع
const WIDE = curve([[1.56, .066], [1.54, .1], [1.525, .152], [1.503, .2], [1.462, .248], [1.40, .285], [1.30, .312], [1.15, .326], [1.0, .333], [.8, .338]]);
const TORSO = curve([[1.45, .19], [1.32, .186], [1.2, .184], [1.05, .19], [.9, .206], [.8, .214]]);
const BACK = curve([[1.56, .062], [1.53, .082], [1.48, .108], [1.40, .128], [1.25, .136], [1.05, .142], [.8, .158]]);
const FRONT = curve([[1.56, .062], [1.53, .074], [1.48, .094], [1.40, .122], [1.25, .138], [1.05, .142], [.8, .15]]);
const HIPW = curve([[1.08, .188], [1.0, .197], [.88, .209], [.6, .218], [.2, .238]]);
const HIPD = curve([[1.08, .124], [1.0, .134], [.88, .146], [.6, .152], [.2, .172]]);
// مقطع بيضوي ممتلئ: x = جيب، z = جيب تمام (0 = الأمام)
const ring = (a, wr, wl, df, db, e = .82) => { const s = Math.sin(a), c = Math.cos(a), p = (v) => Math.sign(v) * Math.abs(v) ** e; return [p(s) * (s > 0 ? wr : wl), -p(c) * (c > 0 ? df : db)]; };
// ثنيات القماش: موجات حادة القمة تتسع نزولاً ولا تتكرر بانتظام
const fold = (a, v, seed) => {
  const w = a + .16 * Math.sin(3 * v + a * 2 + seed) + .05 * Math.sin(a * 7 + seed * 3);
  const r = (n, ph) => 1 - 2 * Math.abs(Math.sin(w * n + ph)) ** .8;
  return .5 * r(4.5, seed) + .32 * r(7.5, seed * 2.1 + v * 1.2) + .18 * r(13, seed + v * 2.5);
};

/** شبكة من دالة (u,v) → [x,y,z]؛ mask تُسقط ما لا يلزم */
function sheet(nu, nv, f) {
  const pos = [], uv = [], idx = [];
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { pos.push(...f(i / nu, j / nv)); uv.push(i / nu * 4, j / nv * 2); }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1; idx.push(a, b, c, b, d, c); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
const PI = Math.PI;

// الرداء على المنكبين: يلتف من الأمام الأيمن حول الظهر إلى الأمام الأيسر وينطبق طرفاه على الصدر
function rida(q) {
  return sheet(Math.round(96 * q), Math.round(30 * q), (u, v) => {
    const hem = .93 - .05 * Math.cos(PI * 2 * u) ** 2 * (u > .25 && u < .75 ? 1 : -.35) + .012 * Math.sin(u * 23);
    const y = 1.555 - (1.555 - hem) * v ** .92;
    // زاوية الحافتين: بجانب العنق أعلى، وتتقاطعان على الصدر نزولاً
    const open = (1 - sm(1.22, 1.55, y)), eR = .98 - 1.22 * open, eL = .98 - 1.40 * open;
    const a = eR + (2 * PI - eL - eR) * u;
    const over = u > .8 ? .016 * sm(.86, .97, u) * open : 0;      // الطرف الأيسر فوق الأيمن
    let [x, z] = ring(a, WIDE(y), WIDE(y), FRONT(y), BACK(y));
    const amp = (.004 + .019 * v ** 1.2) * (.75 + .25 * Math.cos(a * 2)), k = 1 + (amp * fold(a, v, 1.7) + over + .006) / Math.hypot(x, z);
    // ارتخاء القماش بين الكتف والعضد
    const sag = -.014 * Math.sin(v * PI) * Math.abs(Math.sin(a));
    return [x * k, y + sag * .5 + .006 * fold(a, v + 1, 4) * v, z * k];
  });
}
// الاضطباع: تحت الإبط الأيمن وفوق المنكب الأيسر، وطرفه مُلقى على الكتف
function idtiba(q) {
  const body = sheet(Math.round(96 * q), Math.round(26 * q), (u, v) => {
    const a = -PI * .5 + u * 2 * PI, s = Math.sin(a), side = sm(-1, .75, -s);  // 1 = الأيسر
    const top = 1.315 + .24 * side - .015 * Math.abs(Math.cos(a)), hem = .92 - .04 * side + .012 * Math.sin(u * 21), y = top - (top - hem) * v;
    let [x, z] = ring(a, TORSO(y) + .012, WIDE(y), FRONT(y), BACK(y));
    // ثنيات مائلة من الكتف الأيسر إلى الخاصرة اليمنى
    const amp = .004 + .013 * v, k = 1 + (amp * fold(a + (y - 1.2) * 1.6 * Math.sign(Math.cos(a)), v, 2.6) + .007 + (v < .05 ? .006 : 0)) / Math.hypot(x, z);
    return [x * k, y, z * k];
  });
  const tail = sheet(Math.round(18 * q) + 4, Math.round(34 * q), (u, v) => {
    // شريط من مقدّم الصدر فوق الكتف الأيسر ثم ينسدل على الظهر
    const w = -.085 - .15 * u, t = v * 2 - .62, yTop = 1.565 - Math.max(0, -w - .07) * .62, f = .012 * Math.sin(u * 15 + v * 2) + .02;
    if (t < 0) { const y = yTop - (-t) * .42 - .02 * Math.max(0, -t), z = -(FRONT(Math.min(1.5, y)) * Math.sqrt(Math.max(.1, 1 - (w / (WIDE(y) + .02)) ** 2)) + f) * sm(-.02, .16, -t + .03); return [w, y + f * .6, z]; }
    const y = yTop - t * .43, z = (BACK(Math.min(1.5, y)) * Math.sqrt(Math.max(.12, 1 - (w / (WIDE(y) + .02)) ** 2)) + f + .008 * t) * sm(-.02, .16, t + .03); return [w * (1 + .1 * t), y + f * .6, z];
  });
  return mergeGeometries([body, tail]);
}
// الإزار: لفة كاملة يظهر طرفها من الأمام، وطيّة مشدودة عند الوسط
function izar(q) {
  return sheet(Math.round(80 * q), Math.round(24 * q), (u, v) => {
    const a = .42 + u * 2 * PI, y = 1.075 - (1.075 - (.19 + .014 * Math.sin(u * 17))) * v;
    let [x, z] = ring(a, HIPW(y), HIPW(y), HIPD(y), HIPD(y), .9);
    const roll = v < .07 ? .012 * Math.sin(v / .07 * PI) : 0, amp = .002 + .017 * sm(.05, 1, v), over = .015 * sm(.86, 1, u) - .002;
    const k = 1 + (amp * fold(a, v * .5, 5.2) + roll + over) / Math.hypot(x, z);
    return [x * k, y, z * k];
  });
}

/** أوزان الهيكل من أقرب رؤوس القطعة القديمة */
function weights(geo, old) {
  const P = old.attributes.position, J = old.attributes.skinIndex, W = old.attributes.skinWeight, n = geo.attributes.position.count, p = geo.attributes.position, K = 6;
  const si = new Uint16Array(n * 4), sw = new Float32Array(n * 4), px = P.array;
  for (let i = 0; i < n; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), best = [];
    for (let k = 0; k < P.count; k++) { const d = (px[k * 3] - x) ** 2 + (px[k * 3 + 1] - y) ** 2 + (px[k * 3 + 2] - z) ** 2; if (best.length < K || d < best[K - 1][0]) { best.push([d, k]); best.sort((a, b) => a[0] - b[0]); if (best.length > K) best.pop(); } }
    const acc = {}; for (const [d, k] of best) { const w = 1 / (d + 4e-4); for (let c = 0; c < 4; c++) { const ww = W.getComponent(k, c); if (ww) { const j = J.getComponent(k, c); acc[j] = (acc[j] || 0) + ww * w; } } }
    const L = Object.entries(acc).sort((a, b) => b[1] - a[1]).slice(0, 4), s = L.reduce((q, l) => q + l[1], 0) || 1;
    L.forEach(([j, w], c) => { si[i * 4 + c] = +j; sw[i * 4 + c] = w / s; });
  }
  geo.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); geo.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4)); return geo;
}

/** نسخة الحشد البعيد: شخص كامل خفيف بألوان في الرؤوس، بالرداء والإزار نفسيهما */
function crowdGeo() {
  const parts = [], SK = [.60, .36, .23], HR = [.035, .028, .024], CL = [.86, .85, .82], SN = [.12, .07, .04];
  const add = (g, c, m) => { if (m) g.applyMatrix4(m); g.deleteAttribute('uv'); g.deleteAttribute('normal'); const n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set(c, i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); if (!g.index) g.setIndex([...Array(n).keys()]); parts.push(g); };
  const T = (x, y, z, sx = 1, sy = 1, sz = 1, rx = 0) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, 0, 0)), new THREE.Vector3(sx, sy, sz));
  add(rida(.26), CL); add(izar(.24), CL);
  add(new THREE.SphereGeometry(1, 9, 7), SK, T(0, 1.705, -.006, .084, .116, .1)); add(new THREE.SphereGeometry(1, 9, 5, 0, PI * 2, 0, PI * .5), HR, T(0, 1.722, .012, .091, .112, .108, .35));
  add(new THREE.CylinderGeometry(.048, .06, .12, 7, 1, true), SK, T(0, 1.555, .005));
  for (const s of [-1, 1]) { add(new THREE.CylinderGeometry(.038, .028, .2, 6, 1, true), SK, T(s * .245, .96, -.01)); add(new THREE.SphereGeometry(1, 6, 4), SK, T(s * .24, .83, -.015, .03, .065, .035)); add(new THREE.CylinderGeometry(.05, .036, .2, 6, 1, true), SK, T(s * .1, .16, .005)); add(new THREE.BoxGeometry(.09, .06, .24), SN, T(s * .1, .035, -.045)); }
  const g = mergeGeometries(parts); g.computeVertexNormals(); return g;
}

/** يستبدل ثياب الإحرام في مجسم الشخص (مرة واحدة لكل ملف محمّل). */
export function dressIhram(gltf) {
  if (gltf.userData.ihram) return gltf; gltf.userData.ihram = true;
  const S = gltf.scene, set = (n, g) => { const o = S.getObjectByName(n); let m = o?.isMesh ? o : null; o?.traverse(x => { if (!m && x.isMesh) m = x; }); if (!m) return; m.geometry = weights(g, m.geometry); m.material = m.material.clone(); m.material.name = 'Ihram'; m.material.side = THREE.DoubleSide; m.material.color.setRGB(.93, .925, .905); };
  set('Rida', rida(1)); set('RidaIdtiba', idtiba(1)); set('Izar', izar(1));
  let c = null; S.getObjectByName('CrowdIhram')?.traverse(o => { if (!c && o.isMesh) c = o; });
  if (c) { c.geometry = crowdGeo(); const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .88, side: THREE.DoubleSide }); m.name = 'CrowdMat'; c.material = m; }
  return gltf;
}
