// =====================================================================
//  الحاج والمعتمر: الشخص الواقعي نفسه بلباس الإحرام ورأسه مكشوف، أو المرأة بعباءتها وخمارها.
//  يقدّم الواجهة التي تستعملها مشاهد المناسك (now, pose, walkAt, idle, setOutfit, attach…)
// =====================================================================
import * as THREE from 'three';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { Human, SHAPES, clothMaterial } from './sim3d-human.js';
import { Dress } from './sim3d-dress.js';
import { POSE, MOVE, flow } from './sim3d-salah.js';
import { P } from './sim3d-poses.js';
import { MOTION } from './sim3d-walk.js';

const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp = THREE.MathUtils.clamp, Qt = () => new THREE.Quaternion();
const mv = (v) => [-v[0], v[1], v[2]], mir = (h) => { const o = { ...h }; for (const k of ['c', 'f', 'p', 'e', 'a', 'u', 'k']) if (o[k]) o[k] = mv(o[k]); return o; }, ez = (k) => k * k * (3 - 2 * k);

// ---------- وضعيات المناسك ----------
const ST = POSE.stand, H = (R, L, x = {}) => ({ ...ST, neck: [-.08, 0, 0], ...x, ...(R ? { R } : {}), ...(L ? { L } : {}) });
const DUA = { c: [.082, 1.335, -.335], f: [-.16, .66, -.73], p: [-.02, .74, .67], s: 'soft', e: [.95, -1, .15] }, POINT = { c: [.215, 1.500, -.560], f: [-.06, .80, -.60], p: [0, -.60, -.80], s: 'flat', e: [.9, -1, .1] };
const HOLD = [[.72, .95, .5, 0], [.76, 1, .5, 0], [.8, 1, .5, 0], [.84, 1, .5, .02], [.25, .75, .35, .35]], CUP = { c: [.115, 1.260, -.330], f: [-.72, .12, -.68], p: [-.66, 0, .75], s: HOLD, e: [.9, -1, .2] };
const NP = {
  stand: { ...ST, neck: [-.06, 0, 0] }, dua: H(DUA, mir(DUA), { neck: [.04, 0, 0] }), ishara: H(POINT), istilam: H(POINT),
  reach: H({ c: [.205, 1.10, -.500], f: [-.10, .05, -1], p: [-1, 0, .10], s: HOLD, e: [.9, -1, .3] }, null, { spine: [-.10, 0, 0], neck: [-.16, 0, 0] }),
  cupHold: H(CUP), drink: H({ c: [.070, 1.560, -.262], f: [-.80, .30, -.52], p: [-.52, .06, .85], s: HOLD, e: [1, -.75, .1] }, null, { neck: [.16, 0, 0] }),
  throw0: H({ c: [.330, 1.640, .020], f: [-.05, .92, .38], p: [.1, .38, -.92], s: HOLD, e: [1, -.15, .5] }, null, { spine: [.05, -.16, 0], neck: [-.02, .14, 0] }), throw1: H({ c: [.190, 1.480, -.560], f: [0, .15, -1], p: [0, -1, -.15], s: 'soft', e: [.9, -1, .1] }, null, { spine: [-.09, .14, 0], neck: [0, -.10, 0] }),
};
// مفاتيح الصلاة تقابلها وضعيات مشهد الصلاة
const KEY = new Map([[P.stand, 'stand'], [P.dua, 'dua'], [P.ishara, 'ishara'], [P.istilam, 'istilam'], [P.reach, 'reach'], [P.cupHold, 'cupHold'], [P.drink, 'drink'], [P.throw0, 'throw0'], [P.throw1, 'throw1'], [P.takbir, '*takbir'], [P.qabd, '*qabd'], [P.itidal, '*qabd'], [P.ruku, '*ruku'], [P.kneel, '*kneel'], [P.sujud, '*sujud'], [P.jalsa, '*jalsa'], [P.sit, '*jalsa'], [P.tashahhud, 'tash'], [P.tawarruk, '*tawarruk'], [P.taslimR, 'taR'], [P.taslimL, 'taL']]);
const TASH = { ...POSE.jalsa, R: { ...POSE.jalsa.R, c: [POSE.jalsa.R.c[0], POSE.jalsa.R.c[1] + .014, POSE.jalsa.R.c[2] - .012], f: [-.03, -.20, -1], p: [-.80, -.62, .10], s: 'point' } }; Object.assign(NP, { tash: TASH, taR: { ...TASH, neck: [-.10, -1.12, 0] }, taL: { ...TASH, neck: [-.10, 1.12, 0] } });
const poseOf = (p) => { const k = KEY.get(p) || 'stand'; return k[0] === '*' ? POSE[k.slice(1)] : NP[k]; };
const EDGE = { 'stand>takbir': ['takbir', 0, 1.18], 'stand>qabd': ['takbir', 0], 'takbir>qabd': ['takbir', 1.18], 'qabd>ruku': ['ruku', 0], 'ruku>qabd': ['rise', 0], 'qabd>sujud': ['down', 0], 'sujud>jalsa': ['sit', 0], 'sujud>tash': ['sit', 0], 'jalsa>sujud': ['again', 0], 'sujud>qabd': ['up', 0] };

// ---------- المزج بين وضعيتين ----------
const num = (a, b, k) => a.map((x, i) => x + (b[i] - x) * k), sh = (s) => (typeof s === 'string' ? SHAPES[s] || SHAPES.rest : s), nz = (a) => { const l = Math.hypot(...a) || 1; return a.map(x => x / l); };
const leg = (a, b, k) => ({ a: num(a.a, b.a, k), f: num(a.f, b.f, k), u: num(a.u || [0, 1, 0], b.u || [0, 1, 0], k), k: num(a.k || [0, 0, -1], b.k || [0, 0, -1], k), t: (a.t || 0) + ((b.t || 0) - (a.t || 0)) * k, fl: .062 });
function frame(f, p) { const F = V3(...f).normalize(), N = V3(...p); N.addScaledVector(F, -N.dot(F)).normalize(); return Qt().setFromRotationMatrix(new THREE.Matrix4().makeBasis(F, N, F.clone().cross(N))); }
function hand(a, b, k) { const q = frame(a.f, a.p).slerp(frame(b.f, b.p), k), A = sh(a.s), B = sh(b.s), z = -.05 * Math.sin(Math.PI * k) * Math.min(1, Math.hypot(a.c[0] - b.c[0], a.c[1] - b.c[1], a.c[2] - b.c[2]) * 2); return { c: num(a.c, b.c, k).map((v, i) => (i === 2 ? v + z : v)), f: V3(1, 0, 0).applyQuaternion(q).toArray(), p: V3(0, 1, 0).applyQuaternion(q).toArray(), s: A.map((r, i) => num(r, B[i], k)), e: num(nz(a.e), nz(b.e), k) }; }
const mixP = (a, b, k) => ({ first: 'L', hips: num(a.hips, b.hips, k), hipsR: num(a.hipsR || [0, 0, 0], b.hipsR || [0, 0, 0], k), spine: num(a.spine, b.spine, k), neck: num(a.neck, b.neck, k), legR: leg(a.legR, b.legR, k), legL: leg(a.legL, b.legL, k), R: hand(a.R, b.R, k), L: hand(a.L, b.L, k) });

// ---------- المشي على هذا الجسم (حركة sim3d-walk.js) ----------
const FLIP = Qt().setFromAxisAngle(V3(0, 1, 0), Math.PI), DOWN = V3(0, -1, 0);
function gait(rig, name) {
  const d = MOTION[name]; const r = rig.rest, inv = FLIP.clone().invert(), n = d.n, out = [], J = Object.keys(d.q), C = {}, rs = {}; for (const j of J) { rs[j] = Qt().fromArray(d.rest[j]); C[j] = /^(arm|fore)/.test(j) ? Qt().setFromUnitVectors(DOWN, V3(0, 0, -1).applyQuaternion(rs[j]).applyQuaternion(FLIP).normalize()) : Qt(); }
  const len = (a, b) => r[a].distanceTo(r[b]), hx = V3(); const kH = .99 / (d.height || 1.04);
  for (let i = 0; i < n; i++) {
    const G = {}; for (const j of J) G[j] = FLIP.clone().multiply(Qt().fromArray(d.q[j], i * 4)).multiply(rs[j].clone().invert()).multiply(inv).multiply(C[j]);
    const eu = new THREE.Euler().setFromQuaternion(G.spine, 'YXZ'), en = new THREE.Euler().setFromQuaternion(G.spine.clone().invert().multiply(G.neck), 'YXZ'), hips = V3(0, .985 + d.hy[i] * kH, .02), o = { first: 'L', hipsR: [0, 0, 0], spine: [eu.x * .8, eu.y, eu.z * .7], neck: [-eu.x * .6 + en.x * .3 - .04, -eu.y * .8, -eu.z * .5] }, foot = {}; let low = 9;
    for (const [s, sg] of [['R', 1], ['L', -1]]) {
      const S = hips.clone().add(r['thigh' + s]).sub(r.hips), t = DOWN.clone().applyQuaternion(G['thigh' + s]), sh_ = DOWN.clone().applyQuaternion(G['shin' + s]); t.x = t.x * .6 + sg * .012; sh_.x = sh_.x * .5 + sg * .006; t.normalize(); sh_.normalize();
      const K = S.clone().addScaledVector(t, len('thigh' + s, 'shin' + s)), A = K.clone().addScaledVector(sh_, len('shin' + s, 'foot' + s)), f = V3(0, 0, -1).applyQuaternion(G['foot' + s]), u = V3(0, 1, 0).applyQuaternion(G['foot' + s]); f.x = f.x * .5 + sg * .10; f.normalize(); u.addScaledVector(f, -u.dot(f)).normalize();
      // أدنى نقطة من القدم: العقب أو مقدّمها
      const heel = A.clone().addScaledVector(f, -.048).addScaledVector(u, -.074), ball = A.clone().addScaledVector(f, .150).addScaledVector(u, -.074), pitch = Math.asin(clamp(-f.y, -1, 1)); low = Math.min(low, heel.y, ball.y); foot[s] = { S, K, A, f, u, bend: pitch > .12 ? Math.min(.9, (pitch - .08) * 1.0) : 0 };
    }
    hips.y -= low; o.hips = hips.toArray();
    for (const [s, sg] of [['R', 1], ['L', -1]]) {
      const q = foot[s], A = q.A.clone(); A.y -= low; const mid = q.S.clone().add(q.A).multiplyScalar(.5), k = q.K.clone().sub(mid).add(V3(0, 0, -.02)).normalize(); o['leg' + s] = { a: A.toArray(), f: q.f.toArray(), u: q.u.toArray(), k: k.toArray(), t: q.bend };
      // الذراعان
      const chest = Qt().setFromEuler(new THREE.Euler(o.spine[0], o.spine[1], o.spine[2], 'YXZ')), Sh = hips.clone().add(r['arm' + s].clone().sub(r.hips).applyQuaternion(chest)), ua = DOWN.clone().applyQuaternion(G['arm' + s]), fa = DOWN.clone().applyQuaternion(G['fore' + s]); ua.lerp(DOWN, .30); fa.lerp(DOWN, .38); ua.x = sg * Math.max(.19, sg * ua.x); ua.normalize(); fa.x = sg * Math.max(.03, sg * fa.x); fa.normalize();
      const E = Sh.clone().addScaledVector(ua, len('arm' + s, 'fore' + s)), W = E.clone().addScaledVector(fa, len('fore' + s, 'hand' + s)), pl = E.clone().sub(Sh.clone().add(W).multiplyScalar(.5)).add(V3(sg * .01, 0, .02)); o[s] = { w: W.toArray(), f: fa.clone().add(V3(-sg * .03, 0, -.05)).toArray(), p: [-sg, -.02, -.10], s: 'rest', e: pl.toArray() }; void hx;
    } out.push(o);
  }
  // طول الدورة: ما تقطعه القدم الثابتة على الأرض إلى الخلف
  let st = 0; for (let i = 0; i < n; i++) { const a = out[i], b = out[(i + 1) % n], s = a.legR.a[1] - a.legR.t * .05 < a.legL.a[1] - a.legL.t * .05 ? 'legR' : 'legL'; st += Math.max(0, b[s].a[2] - a[s].a[2]); } out.stride = st; return out;
}
const mixW = (a, b, k) => { const o = mixP({ ...a, R: { ...a.R, c: a.R.w }, L: { ...a.L, c: a.L.w } }, { ...b, R: { ...b.R, c: b.R.w }, L: { ...b.L, c: b.L.w } }, k); for (const s of ['R', 'L']) { o[s].w = o[s].c; delete o[s].c; } return o; };

let _blob = null;
function shadow(r = .45) { if (!_blob) { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'), q = g.createRadialGradient(64, 64, 2, 64, 64, 64); q.addColorStop(0, 'rgba(0,0,0,.42)'); q.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = q; g.fillRect(0, 0, 128, 128); _blob = new THREE.CanvasTexture(c); } const m = new THREE.Mesh(new THREE.PlaneGeometry(r * 2, r * 2.4), new THREE.MeshBasicMaterial({ map: _blob, transparent: true, depthWrite: false })); m.rotation.x = -Math.PI / 2; m.position.y = .012; m.renderOrder = 1; return m; }

// ---------- القماش المقابل لكل وضعية ----------
const STAT = { stand: ['stand', 0], takbir: ['takbir', 1.18], qabd: ['takbir', 99], ruku: ['ruku', 99], sujud: ['down', 99], jalsa: ['sit', 99], tash: ['sit', 99], taR: ['sit', 99], taL: ['sit', 99], kneel: ['down', 1.65], tawarruk: ['last', 99] };
const PRED = { dua: 'stand', ishara: 'stand', reach: 'stand', cupHold: 'reach', drink: 'cupHold', throw0: 'stand', throw1: 'throw0' };
const clean = (k) => { const x = (k || 'stand').replace('*', ''); return x === 'istilam' ? 'ishara' : x; };

/** بُعد كل رأس عن حافة القماش السفلى: عندها ينغرس طرف غطاء الرأس في الخمار فلا يظهر بينهما خط */
function hemDist(g, uv, top) {
  const P = g.attributes.position, I = g.index, key = new Map(), id = new Int32Array(P.count); for (let i = 0; i < P.count; i++) { const k = `${Math.round(uv.getX(i) * 4e3)},${Math.round(uv.getY(i) * 4e3)},${Math.round(P.getX(i) * 4e3)},${Math.round(P.getY(i) * 4e3)},${Math.round(P.getZ(i) * 4e3)}`; if (!key.has(k)) key.set(k, i); id[i] = key.get(k); }
  const E = new Map(); for (let i = 0; i < I.count; i += 3) for (let j = 0; j < 3; j++) { const a = id[I.getX(i + j)], b = id[I.getX(i + (j + 1) % 3)], k = a < b ? a * 1e6 + b : b * 1e6 + a; E.set(k, (E.get(k) || 0) + 1); }
  const H = []; for (const [k, n] of E) if (n === 1) for (const v of [Math.floor(k / 1e6), k % 1e6]) if (uv.getY(v) < top) H.push(P.getX(v), P.getY(v), P.getZ(v)); const o = new Float32Array(P.count).fill(9);
  for (let i = 0; i < P.count; i++) { if (uv.getY(i) > 1.6) continue; const x = P.getX(i), y = P.getY(i), z = P.getZ(i); let m = 81; for (let j = 0; j < H.length; j += 3) { const a = x - H[j], b = y - H[j + 1], c = z - H[j + 2], d = a * a + b * b + c * c; if (d < m) m = d; } o[i] = Math.sqrt(m); } return o;
}
const ABAYA = 0x4a4854, VEIL = 0xd9cfbf;   // ألوان هادئة غير لافتة
export class Pilgrim {
  /** GL: {human, human_f, torso, dress_ihram, dress_idtiba, dress_thobe, dress_fem} ، who: m | f */
  constructor(GL, { who = 'm', outfit = 'ihram', low = true, tint, hair, robe, veil } = {}) {
    const f = this.fem = who === 'f'; this.isGLB = true; this.real = true; this.root = new THREE.Group(); this.GL = GL; this.D = {}; this.look = { robe, veil };
    const h = this.h = new Human(f ? GL.human_f : GL.human, 'stand', clone, f ? { fem: true, scarf: 'hood', robe: 0x24222a, veil: veil ?? VEIL, tint } : { head: 'bare', robe: 0xf7f5ef, shells: low ? 4 : 7, hair: hair ?? 0x2c211a, tint });
    this.model = h.root; this.root.add(h.root, shadow()); this.J = { head: h.rig.b.head, hips: h.rig.b.hips }; h.thobe?.removeFromParent(); this.body(GL.torso); this.setOutfit(outfit);
    this.cur = NP.stand; this.key = 'stand'; this.tr = null; this.t = 0; this.time = Math.random() * 9; this.walkK = 0; this.props = []; h.pose(this.cur); this.G = gait(h.rig, 'walk1'); h.sync(0); this.cloth.frame('stand', 0); this.sync();
  }
  // الجلد الظاهر، وطبقة قماش ملاصقة للجذع تحت الرداء فلا ينكشف شيء إن ارتفع
  body(kit) {
    const L = {}; this.h.root.traverse(o => { if (o.isSkinnedMesh) (L[o.name] ||= []).push(o); }); const base = L.Legs[0], arm = L.Arms[0], r = this.h.rig.rest, v = V3(); this.arm = arm; this.L = L;
    const pick = (geo, ok) => { const g = geo.clone(), I = g.index, out = []; for (let i = 0; i < I.count; i += 3) { const a = I.getX(i), b = I.getX(i + 1), c = I.getX(i + 2); if (ok(a, b, c)) out.push(a, b, c); } g.setIndex(out); return g; }, along = (geo) => { const P = geo.attributes.position, o = new Float32Array(P.count); for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i); const s = v.x > 0 ? 'R' : 'L', E = r['fore' + s], ax = r['hand' + s].clone().sub(E), l = ax.length(); o[i] = v.sub(E).dot(ax) / (l * l); } return o; };
    const legs = base.geometry, LP = legs.attributes.position, hi = .16; const upto = (h) => pick(legs, (a, b, c) => Math.max(LP.getY(a), LP.getY(b), LP.getY(c)) < h); base.geometry = upto(hi); this.leg = base; this.legG = this.fem ? null : [upto(.45), upto(.215)];
    const full = arm.geometry, T = along(full), puff = (geo, d, taper) => { const g = geo.clone(), P = g.attributes.position.clone(), N = g.attributes.normal, w = V3(), n = V3(); for (let i = 0; i < P.count; i++) { w.fromBufferAttribute(P, i); n.fromBufferAttribute(N, i); w.addScaledVector(n, typeof d === 'function' ? d(i) : d); P.setXYZ(i, w.x, w.y, w.z); } g.setAttribute('position', P); const C = new Float32Array(P.count * 3); for (let i = 0; i < P.count; i++) C.fill(taper ? taper(i) : .9, i * 3, i * 3 + 3); g.deleteAttribute('color'); g.setAttribute('color', new THREE.BufferAttribute(C, 3)); return g; };
    const skinned = (geo, mat, name) => { const m = new THREE.SkinnedMesh(geo, mat); m.name = name; m.bind(base.skeleton, base.bindMatrix); m.frustumCulled = false; m.castShadow = m.receiveShadow = true; base.parent.add(m); return m; };
    let tor = null; kit?.scene.traverse(o => { if (o.isMesh && o.name === 'Torso') tor = o; }); this.part = {}; const lk = this.look, TP = tor?.geometry.attributes.position, above = (a, b, c) => Math.min(TP.getY(a), TP.getY(b), TP.getY(c)) > 1.05;
    const NA = full.attributes.normal, NX = (i) => NA.getX(i) + NA.getZ(i), under = (mat) => this.part.legs = skinned(puff(pick(legs, (a, b, c) => Math.min(LP.getY(a), LP.getY(b), LP.getY(c)) > (this.fem ? .13 : .195)), .0035), mat, 'Under2');
    if (this.fem) {
      const cl = clothMaterial(lk.robe ?? ABAYA, 'dress'); arm.geometry = pick(full, (a, b, c) => Math.min(T[a], T[b], T[c]) > .80); this.sleeve = skinned(puff(pick(full, (a, b, c) => Math.max(T[a], T[b], T[c]) < .97 && Math.min(T[a], T[b], T[c]) > -.95), (i) => .0082 + .0018 * Math.sin(T[i] * 31 + 2 * Math.sin(T[i] * 9 + NX(i) * 2)) * Math.max(0, Math.min(1, T[i] * 2)) + .005 * Math.max(0, T[i]), (i) => .88 + .06 * Math.sin(T[i] * 31 + 1 + 2 * Math.sin(T[i] * 9 + NX(i) * 2))), cl, 'Sleeve'); { const g = this.sleeve.geometry, C = g.attributes.color, P = g.attributes.position, T2 = along(g), a = new THREE.Color(lk.robe ?? ABAYA), b = new THREE.Color(lk.veil ?? VEIL); for (let i = 0; i < P.count; i++) if (T2[i] < .02) C.setXYZ(i, C.getX(i) * b.r / a.r, C.getY(i) * b.g / a.g, C.getZ(i) * b.b / a.b); const H = this.h.veil, hg = H.geometry = H.geometry.clone(), hp = hg.attributes.position, hn = hg.attributes.normal, uv = hg.attributes.uv, q = hp.clone(); const hd = hemDist(hg, uv, 1.52); for (let i = 0; i < hp.count; i++) { const k = 1 - THREE.MathUtils.smoothstep(uv.getY(i), 1.505, 1.56), o = (.029 * THREE.MathUtils.smoothstep(hd[i], .016, .050) - .016) * k; if (k > 0) q.setXYZ(i, hp.getX(i) + hn.getX(i) * o, hp.getY(i) + hn.getY(i) * o, hp.getZ(i) + hn.getZ(i) * o); } hg.setAttribute('position', q); { const I = hg.index, out = []; for (let i = 0; i < I.count; i += 3) { const a = I.getX(i), b = I.getX(i + 1), c = I.getX(i + 2); if (Math.min(hd[a], hd[b], hd[c]) > .015) out.push(a, b, c); } hg.setIndex(out); } const hc = hg.attributes.color, C3 = new Float32Array(hc.count * 3); for (let i = 0; i < hc.count; i++) C3.fill(Math.max(.74 + .24 * (1 - THREE.MathUtils.smoothstep(hd[i], .01, .05)), hc.getX(i)), i * 3, i * 3 + 3); hg.setAttribute('color', new THREE.BufferAttribute(C3, 3)); } under(cl);
      if (tor) this.part.shell = skinned(puff(pick(tor.geometry, above), .004), clothMaterial(lk.veil ?? VEIL, 'dress'), 'Shell'); return;
    }
    if (!tor) return; const M = tor.geometry.attributes.color_3, cv = (ch) => (a, b, c) => M.getComponent(a, ch) > .5 && M.getComponent(b, ch) > .5 && M.getComponent(c, ch) > .5, lin = clothMaterial(0xe9e5da, 'dress'); under(lin);
    const right = (i) => { v.fromBufferAttribute(full.attributes.position, i); return v.x > 0; }; void right; this.armG = { full, thobe: pick(full, (a, b, c) => Math.min(T[a], T[b], T[c]) > .55) };
    for (const [k, ch] of [['ihram', 1], ['idtiba', 2]]) { const c0 = cv(ch), pit = (i) => TP.getY(i) > 1.25 && TP.getX(i) > .06, c = k === 'idtiba' ? (a, b, d) => c0(a, b, d) && !(pit(a) || pit(b) || pit(d)) : c0; this.part[k] = [skinned(pick(tor.geometry, (a, b, d) => !c(a, b, d)), this.h.skin, 'Chest'), skinned(puff(pick(tor.geometry, (a, b, d) => c(a, b, d) && above(a, b, d)), .006), lin, 'Under')]; }
  }
  setOutfit(n) {
    const k = this.fem ? 'fem' : n === 'idtiba' ? 'idtiba' : n === 'thobe' || n === 'salah' ? 'thobe' : 'ihram'; if (k === this.outfit) return; const GL = this.GL, K = 'dress_' + k, src = GL[K] || GL.dress_ihram, lk = this.look; if (!src) return; this.outfit = k;
    const D = this.D[k] ||= new Dress(src, k === 'fem' ? [lk.robe ?? ABAYA, lk.veil ?? VEIL] : k === 'thobe' ? [lk.robe ?? 0xefece4] : [0xeae6dc, 0xefece3, 0xe6e1d5], k === 'thobe' ? 'thobe' : 'dress'); for (const x in this.D) if (x !== k) this.D[x].mesh.removeFromParent(); this.h.root.add(D.mesh); D.fat = this.fem ? .012 : 0; const old = this.cloth; this.cloth = D;
    if (!this.fem) { for (const x of ['ihram', 'idtiba']) this.part[x]?.forEach(m => { m.visible = x === k; }); if (this.armG) this.arm.geometry = k === 'thobe' ? this.armG.thobe : this.armG.full; }
    if (old) { D.w = 1; this.rest(this.key); this.clo = null; if (this.cur) this.sync(); }
  }
  /** بعد الحلق: يبقى أثر الشعر على فروة الرأس فقط */
  shave(on) { if (this.fem || on === this._sv) return; this._sv = on; this.h.root.traverse(o => { if (o.userData.shell && o.geometry === this._hair()) o.visible = !on; }); }
  _hair() { return (this._hg ||= (() => { let g = null; this.GL.human.scene.traverse(o => { if (o.name === 'Hair') g = o.geometry; }); return g; })()); }
  /** شكل القماش الساكن لوضعية */
  rest(key) { const k = clean(key), C = this.cloth; if (PRED[k]) { if (C.frame(k, 9)) return; } const [c, t] = STAT[k] || STAT.stand; if (!C.frame(c, t)) C.frame('stand', 0); }
  // ---------- الحركة ----------
  now(p) { this.key = KEY.get(p) || 'stand'; this.cur = poseOf(p); this.tr = null; this.walkK = 0; this.h.pose(this.cur); this.cloth.w = 1; this.clo = null; this.rest(this.key); this.sync(); }
  pose(p, d = .8) {
    const key = KEY.get(p) || 'stand', from = clean(this.key), to = clean(key); if (key === this.key && !this.walkK && !this.tr) return; const free = !this.walkK && !this.tr, E = free && EDGE[`${from}>${to}`], tgt = poseOf(p), C = this.cloth; C.mark(); this.ct = 0;
    if (E) { const f = flow(MOVE[E[0]][2], SHAPES), a = E[1], end = E[2] || f.end, last = f(end), sp = Math.max(1, (end - a) / 2.6); this.tr = { d: (end - a) / sp + (to === 'tash' ? .5 : 0), at: (t) => { const u = a + t * sp; return u <= end ? f(u) : mixP(last, tgt, ez(clamp((u - end) / .5, 0, 1))); } }; this.clo = C.has(E[0]) ? (t) => { C.w = Math.min(1, t / .35); C.frame(E[0], a + t * sp); } : (t) => { C.w = Math.min(1, t / .5); }; }
    else {
      const A = this.snap(); this.tr = { d, at: (t) => mixP(A, tgt, ez(clamp(t / d, 0, 1))) }; const go = free && PRED[to] === from && C.has(to), back = free && PRED[from] === to && C.has(from);
      this.clo = go ? (t) => { const k = ez(clamp(t / d, 0, 1)); C.w = Math.min(1, t / .25); C.frame(to, t < d ? k : 1 + (t - d)); } : back ? (t) => { const k = ez(clamp(t / d, 0, 1)); C.w = Math.min(1, t / .25); if (t < d + .6) C.frame(from, 1 - k); if (t >= d) { if (!this._b) { this._b = 1; C.mark(); } C.w = Math.min(1, (t - d) / .6); C.frame('stand', 0); } } : (t) => { C.w = ez(clamp(t / d, 0, 1)); this.rest(to); }; this._b = 0;
    }
    this.key = key; this.t = 0; this.walkK = 0; this.goal = tgt;
  }
  /** الوضعية الحالية كما هي على الجسم الآن */
  snap() {
    const r = this.h.rig, c = this.cur, o = { hips: [...c.hips], hipsR: [...(c.hipsR || [0, 0, 0])], spine: [...c.spine], neck: [...c.neck], legR: c.legR, legL: c.legL }; for (const s of ['R', 'L']) { const q = r.q['hand' + s], Hh = r.H[s], w = r.p['hand' + s]; o[s] = { c: Hh.c.clone().applyQuaternion(q).add(w).toArray(), f: Hh.f.clone().applyQuaternion(q).toArray(), p: Hh.pn.clone().applyQuaternion(q).toArray(), s: r.cur[s].map(x => [...x]), e: r.p['fore' + s].clone().sub(r.p['arm' + s].clone().add(w).multiplyScalar(.5)).normalize().toArray() }; } return o;
  }
  idle() { return false; }
  playOnce() { return false; }
  strideLength() { return (this._stride = this.G?.stride || 1.4); }
  walkAt(phase) {
    const G = this.G; if (!G) return; const u = ((phase / (Math.PI * 2)) % 1 + 1) % 1, x = u * G.length, i = Math.floor(x) % G.length, p = mixW(G[i], G[(i + 1) % G.length], x - Math.floor(x));
    if (!this.walkK) { this.from = this.snap(); this.tr = null; this.clo = null; this.key = 'walk'; this.cloth.mark(); } this.walkK = Math.min(1, this.walkK + .06); this.gp = p; this.cloth.w = ez(this.walkK); this.cloth.frame('walk', u, true);
  }
  update(dt) {
    this.time += dt; const r = this.h.rig; r.k = 1; let p = this.cur;
    if (this.walkK) { p = this.gp; if (this.walkK < 1) { const S = this.from, k = ez(this.walkK), w = {}; for (const s of ['R', 'L']) { const Hh = r.H[s], q = frame(p[s].f, p[s].p), base = frame(Hh.f.toArray(), Hh.pn.toArray()); w[s] = { ...p[s], c: Hh.c.clone().applyQuaternion(q.multiply(base.invert())).add(V3(...p[s].w)).toArray() }; } p = mixP(S, { ...p, ...w }, k); } }
    else if (this.tr) { this.t += dt; p = this.tr.at(this.t); if (this.t >= this.tr.d) { this.tr = null; p = this.goal; } }
    if (this.clo) { this.ct += dt; this.clo(this.ct); if (this.ct > 5) this.clo = null; }
    this.cur = p; const b = this.walkK ? 0 : Math.sin(this.time * 1.5) * .006; r.apply({ ...p, spine: [p.spine[0] + b, p.spine[1], p.spine[2]], neck: [p.neck[0] - b * .8, p.neck[1], p.neck[2]] }); this.sync();
  }
  sync() { if (this.fem) { const y = this.h.rig.p.hips.y, V = this.h.veil?.material.userData.V; this.leg.visible = y >= .8; if (V) V.uSk.value = 0; }
    if (this.legG) { const low = this.h.rig.p.hips.y < .8; if (low !== this._low) { this._low = low; this.leg.geometry = this.legG[+low]; if (this.part.legs) this.part.legs.visible = low; } } this.cloth.update(this.h.rig); for (const q of this.props) q.place(this); }
  /** كوب زمزم في اليد اليمنى، قائم دائماً ويميل عند الشرب */
  makeCup() { const g = new THREE.Group(), m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .5, side: THREE.DoubleSide }), c = new THREE.Mesh(new THREE.CylinderGeometry(.036, .027, .085, 28, 1, true), m), b = new THREE.Mesh(new THREE.CircleGeometry(.027, 24), m), w = new THREE.Mesh(new THREE.CircleGeometry(.033, 24), new THREE.MeshStandardMaterial({ color: 0xbfe3ea, roughness: .05, transparent: true, opacity: .75 })); b.rotation.x = Math.PI / 2; b.position.y = -.0425; w.rotation.x = -Math.PI / 2; w.position.y = .022; c.castShadow = true; g.add(c, b, w); return g; }
  attach(obj) { const w = new THREE.Group(); w.add(obj); this.root.add(w); const it = { place: (me) => { if (!w.parent) { me.props = me.props.filter(x => x !== it); return; } const r = me.h.rig, q = r.q.handR, c = r.H.R.c.clone().addScaledVector(r.H.R.pn, .030).applyQuaternion(q).add(r.p.handR); w.position.copy(c).add(V3(0, .012, 0)); const k = clamp((c.y - 1.38) / .16, 0, 1); w.rotation.set(.95 * k, 0, 0); } }; this.props.push(it); it.place(this); return w; }
}
