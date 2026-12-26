// =====================================================================
//  إنسان واقعي (الجسم من MakeHuman، أصول CC0): حلّ وضعياته بحركة عكسية للذراعين والساقين،
//  وأصابع كاملة المفاصل. كل الأهداف بإطار الشخص: x يمين، y أعلى، ‎-z أمامه.
// =====================================================================
import * as THREE from 'three';
const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion(), clamp = THREE.MathUtils.clamp, v3 = (a) => a.isVector3 ? a.clone() : V3(...a);
const basis = (f, u) => { const F = f.clone().normalize(), U = u.clone().addScaledVector(F, -u.dot(F)).normalize(); return new THREE.Matrix4().makeBasis(F, U, F.clone().cross(U)); };
const turn = (f0, u0, f1, u1) => { const a = basis(f0, u0).transpose(), b = basis(f1, u1); return Q().setFromRotationMatrix(b.multiply(a)); };
const eul = (a) => Q().setFromEuler(new THREE.Euler(a[0] || 0, a[1] || 0, a[2] || 0, 'YXZ'));

// هيئات الكف: لكل إصبع [ثني١، ثني٢، ثني٣، انفراج] من السبابة إلى الخنصر، ثم الإبهام [ضمّ، تقابل، ثني٢، ثني٣]
export const SHAPES = {
  rest:  [[.28, .4, .22, 0], [.34, .44, .24, 0], [.4, .48, .26, 0], [.46, .5, .28, .02], [.1, .25, .15, .15]],
  flat:  [[.02, .04, .02, -.03], [0, .03, .02, 0], [.02, .04, .02, .03], [.05, .05, .03, .08], [.12, .1, .02, .04]],
  open:  [[.02, .06, .04, .12], [0, .05, .04, .02], [.02, .06, .04, -.08], [.05, .08, .04, -.2], [-.25, 0, .02, .04]],
  cup:   [[.42, .38, .26, -.07], [.46, .42, .28, -.01], [.5, .42, .28, .05], [.56, .42, .28, .13], [.42, .5, .2, .25]],
  wrap:  [[.52, .62, .34, -.02], [.55, .66, .36, 0], [.58, .66, .36, .03], [.62, .66, .36, .08], [-.12, .62, .2, .25]],
  soft:  [[.2, .28, .16, -.04], [.2, .3, .16, 0], [.22, .3, .16, .04], [.26, .32, .16, .1], [.06, .3, .1, .15]],
  lace:  [[.62, .72, .3, .06], [.6, .74, .3, .01], [.6, .74, .3, -.04], [.62, .72, .3, -.1], [.1, .3, .2, .2]],
  ear:   [[.12, .5, .5, .12], [.85, 1.1, .6, 0], [1.05, 1.2, .7, 0], [1.1, 1.2, .7, 0], [-.05, .35, .35, .45]],
  pinky: [[.95, 1.2, .7, 0], [1.0, 1.25, .7, 0], [.9, 1.1, .6, 0], [.18, .35, .2, -.05], [.3, .6, .4, .4]],
  point: [[0, .05, .03, .04], [.95, 1.2, .6, 0], [1.2, 1.3, .8, 0], [1.25, 1.3, .8, 0], [.3, .75, .5, .5]],
  hold:  [[.8, .95, .5, 0], [.85, 1, .5, 0], [.88, 1, .5, 0], [.92, 1, .5, 0], [.2, .75, .4, .4]],
  nose:  [[.3, .5, .3, 0], [.62, .8, .4, 0], [.85, 1, .5, 0], [.95, 1.05, .5, 0], [.2, .7, .35, .3]],
};
const SIDES = [['R', 1], ['L', -1]];

/** يقرأ الهيكل من عظام ملف GLB (وضعية الأصل بلا دوران) */
export class Rig {
  constructor(bones, tips) {
    this.b = bones; this.rest = {}; const w = (n) => { const o = bones[n]; return o.parent?.name in bones ? w(o.parent.name).add(o.position) : o.position.clone(); };
    for (const n in bones) this.rest[n] = w(n); for (const n in tips) this.rest[n] = v3(tips[n]);
    this.loc = {}; for (const n in bones) this.loc[n] = bones[n].position.clone();
    this.q = {}; this.p = {}; this.H = {}; const r = this.rest;
    for (const [s, sg] of SIDES) {
      const f = V3(); for (const k of [2, 3, 4, 5]) f.add(r[`f${k}1${s}`]).addScaledVector(r['hand' + s], -1); f.normalize();
      const f2 = r['f34' + s].clone().sub(r['f31' + s]).normalize(), across = r['f21' + s].clone().sub(r['f51' + s]); let pn = across.clone().cross(f).normalize(); if (pn.dot(r['f24' + s].clone().sub(r['f21' + s]).normalize().addScaledVector(f, -1)) < 0) pn.negate();
      pn.addScaledVector(f, -pn.dot(f)).normalize(); const ax = f.clone().cross(pn).normalize();   // محور الثني: يقرّب الأصابع من باطن الكف
      const c = V3(); for (const k of [2, 3, 4, 5]) c.add(r[`f${k}1${s}`]); c.multiplyScalar(.25).lerp(r['hand' + s], .38).addScaledVector(pn, .022).sub(r['hand' + s]);
      const td = r['f14' + s].clone().sub(r['f11' + s]).normalize(); this.H[s] = { f, pn, ax, c, sp: pn.clone(), td, tx: td.clone().cross(pn).normalize(), sg, f2 };
    }
    this.cur = {}; for (const [s] of SIDES) this.cur[s] = SHAPES.rest.map(a => [...a]);
  }
  set(n, wq) { const o = this.b[n], pn = o.parent?.name, pq = this.q[pn]; this.q[n] = wq.clone(); o.quaternion.copy(pq ? pq.clone().invert().multiply(wq) : wq); this.p[n] = pq ? this.p[pn].clone().add(this.loc[n].clone().applyQuaternion(pq)) : o.position.clone(); }
  /** p: {hips, hipsR, spine, neck, R, L, legR, legL} */
  apply(p) {
    const b = this.b, r = this.rest, h = b.hips; h.position.copy(v3(p.hips || r.hips)); const hq = eul(p.hipsR || [0]); this.set('hips', hq);
    const sp = p.spine || [0, 0, 0], sq = [.22, .33, .45]; let q = hq.clone(); ['spine1', 'spine2', 'chest'].forEach((n, i) => { q.multiply(eul(sp.map(v => v * sq[i]))); this.set(n, q); });
    const nk = p.neck || [0, 0, 0], q1 = q.clone().multiply(eul(nk.map(v => v * .42))); this.set('neck', q1); this.set('head', q1.clone().multiply(eul(nk.map(v => v * .58))));
    for (const [s, sg] of SIDES) this.leg(s, sg, p['leg' + s]);
    // اليد التي تلامس الأخرى تُحلّ بعدها
    const order = p.first === 'L' ? ['L', 'R'] : ['R', 'L']; for (const s of order) { let a = p[s]; if (typeof a === 'function') a = a(this); if (a?.on) a = a.on(this); this.arm(s, s === 'R' ? 1 : -1, a); }
  }
  arm(s, sg, a) {
    const r = this.rest, H = this.H[s], cq = this.q.chest; if (!a) a = { w: r['hand' + s] };
    const hq = a.q ? new THREE.Quaternion(...a.q) : a.f ? turn(H.f, H.pn, v3(a.f), v3(a.p)) : null, W = a.c ? v3(a.c).sub(H.c.clone().applyQuaternion(hq)) : v3(a.w);
    // الترقوة تتبع رفع الذراع
    this.set('clav' + s, cq); let S = this.p['clav' + s].clone().add(this.loc['arm' + s].clone().applyQuaternion(cq)); const d0 = W.clone().sub(S).applyQuaternion(cq.clone().invert()).normalize(), up = clamp((d0.y + .25) * .42, 0, .42), fw = clamp(-d0.z * .16 - d0.x * sg * -.12, -.05, .24);
    this.set('clav' + s, cq.clone().multiply(eul([0, sg * fw, sg * up]))); S = this.p['clav' + s].clone().add(this.loc['arm' + s].clone().applyQuaternion(this.q['clav' + s]));
    const UA = r['fore' + s].distanceTo(r['arm' + s]), FA = r['hand' + s].distanceTo(r['fore' + s]), D = W.clone().sub(S), d = clamp(D.length(), .12, (UA + FA) * .997); D.normalize();
    const pl = v3(a.e || [sg * .7, -1, .35]); pl.addScaledVector(D, -pl.dot(D)).normalize(); const c = clamp((UA * UA + d * d - FA * FA) / (2 * UA * d), -1, 1), k = Math.sqrt(1 - c * c);
    const E = S.clone().addScaledVector(D, c * UA).addScaledVector(pl, k * UA), W1 = S.clone().addScaledVector(D, d), ud = E.clone().sub(S).normalize(), fd = W1.clone().sub(E).normalize();
    const u0 = r['fore' + s].clone().sub(r['arm' + s]).normalize(), f0 = r['hand' + s].clone().sub(r['fore' + s]).normalize(), pl0 = f0.clone().addScaledVector(u0, -f0.dot(u0)).normalize(), pl1 = fd.clone().addScaledVector(ud, -fd.dot(ud)); if (pl1.lengthSq() < 1e-5) pl1.copy(pl).negate(); pl1.normalize();
    const full = turn(u0, pl0, ud, pl1), sw = Q().setFromUnitVectors(u0.clone().applyQuaternion(this.q['clav' + s]), ud).multiply(this.q['clav' + s]);
    this.set('arm' + s, sw.clone().slerp(full, .45)); this.set('armt' + s, full);
    const p0 = u0.clone().addScaledVector(f0, -u0.dot(f0)).normalize(), p1 = ud.clone().addScaledVector(fd, -ud.dot(fd)); if (p1.lengthSq() < 1e-5) p1.copy(p0).applyQuaternion(full); p1.normalize();
    const fq = turn(f0, p0, fd, p1); this.p['fore' + s] = E.clone(); const o = this.b['fore' + s]; this.q['fore' + s] = fq.clone();
    // الساعد ابن العضد: يُحفظ الدوران المحلي
    o.quaternion.copy(this.q['arm' + s].clone().invert().multiply(fq)); this.p['hand' + s] = W1;
    const h2 = hq || fq.clone(); this.q['hand' + s] = h2.clone(); this.b['hand' + s].quaternion.copy(fq.clone().invert().multiply(h2));
    // لفّ الساعد يتوزع على طوله
    const rel = fq.clone().invert().multiply(h2), ax = f0, pr = V3(rel.x, rel.y, rel.z).dot(ax), tw = new THREE.Quaternion(ax.x * pr, ax.y * pr, ax.z * pr, rel.w).normalize(); if (tw.w < 0) tw.set(-tw.x, -tw.y, -tw.z, -tw.w);
    this.set('foret' + s, fq.clone().multiply(Q().slerp(tw, .62)));
    const sh = typeof a.s === 'object' ? a.s : SHAPES[a.s] || SHAPES.rest, cu = this.cur[s], kk = this.k ?? 1; for (let i = 0; i < 5; i++) for (let j = 0; j < 4; j++) cu[i][j] += (sh[i][j] - cu[i][j]) * kk; this.fingers(s, H, cu);
  }
  fingers(s, H, c) {
    const hq = this.q['hand' + s], t = Q(), t2 = Q(); for (let k = 2; k <= 5; k++) { const x = c[k - 2]; let q = hq.clone().multiply(t.setFromAxisAngle(H.pn, -H.sg * x[3])).multiply(t2.setFromAxisAngle(H.ax, x[0])); this.set(`f${k}1${s}`, q); q = q.clone().multiply(t.setFromAxisAngle(H.ax, x[1])); this.set(`f${k}2${s}`, q); q = q.clone().multiply(t.setFromAxisAngle(H.ax, x[2])); this.set(`f${k}3${s}`, q); }
    const x = c[4]; let q = hq.clone().multiply(t.setFromAxisAngle(H.pn, H.sg * x[0])).multiply(t2.setFromAxisAngle(H.f, -H.sg * x[1])); this.set('f11' + s, q); q = q.clone().multiply(t.setFromAxisAngle(H.pn, H.sg * x[2])); this.set('f12' + s, q); q = q.clone().multiply(t.setFromAxisAngle(H.pn, H.sg * x[3])); this.set('f13' + s, q);
  }
  leg(s, sg, a) {
    const r = this.rest, hq = this.q.hips, S = this.p.hips.clone().add(this.loc['thigh' + s].clone().applyQuaternion(hq)), W = a?.a ? v3(a.a) : S.clone().add(r['foot' + s]).sub(r['thigh' + s]);
    const UA = r['shin' + s].distanceTo(r['thigh' + s]), FA = r['foot' + s].distanceTo(r['shin' + s]), D = W.clone().sub(S), d = clamp(D.length(), .1, (UA + FA) * .9995); D.normalize(); const pl = v3(a?.k || [sg * .08, 0, -1]); pl.addScaledVector(D, -pl.dot(D)).normalize();
    const c = clamp((UA * UA + d * d - FA * FA) / (2 * UA * d), -1, 1), k = Math.sqrt(1 - c * c);
    if (a?.fl && S.y + D.y * c * UA + pl.y * k * UA < a.fl) {   // الركبة لا تنزل تحت الأرض: يدور مستوى الساق قليلاً حول محوره
      const q = D.clone().cross(pl), g = clamp((a.fl - S.y - D.y * c * UA) / (k * UA) / Math.max(1e-4, Math.hypot(pl.y, q.y)), -1, 1), ph = Math.atan2(q.y, pl.y), ac = Math.acos(g), wrap = (x) => Math.atan2(Math.sin(x), Math.cos(x)), t1 = wrap(ph + ac), t2 = wrap(ph - ac), th = Math.abs(t1) < Math.abs(t2) ? t1 : t2; pl.multiplyScalar(Math.cos(th)).addScaledVector(q, Math.sin(th)).normalize();
    }
    const E = S.clone().addScaledVector(D, c * UA).addScaledVector(pl, k * UA), W1 = S.clone().addScaledVector(D, d), ud = E.clone().sub(S).normalize(), fd = W1.sub(E).normalize();
    const f = V3(0, 0, -1), kn = (x) => { const v = pl.clone().addScaledVector(x, -pl.dot(x)); return v.lengthSq() < 1e-4 ? f.clone().addScaledVector(x, -f.dot(x)).normalize() : v.normalize(); }, u0 = r['shin' + s].clone().sub(r['thigh' + s]).normalize(), f0 = r['foot' + s].clone().sub(r['shin' + s]).normalize(), px = (x) => f.clone().addScaledVector(x, -f.dot(x)).normalize();
    this.set('thigh' + s, turn(u0, px(u0), ud, kn(ud))); this.set('shin' + s, turn(f0, px(f0), fd, kn(fd)));
    const t0 = r['toes' + s].clone().sub(r['foot' + s]); t0.y = 0; t0.normalize(); const fq = a?.f ? turn(t0, V3(0, 1, 0), v3(a.f), v3(a.u || [0, 1, 0])) : a?.a || true ? Q() : this.q['shin' + s].clone(); this.set('foot' + s, fq); this.set('toes' + s, fq.clone().multiply(eul([a?.t || 0, 0, 0])));
  }
  /** نقطة على الجسم: عظمة وإزاحة بإطار الأصل */
  at(n, off = [0, 0, 0]) { return this.p[n].clone().add(v3(off).applyQuaternion(this.q[n])); }
  dir(n, v) { return v3(v).applyQuaternion(this.q[n]); }
}

// ---------- أدوات الوضعيات ----------
Object.assign(Rig.prototype, {
  /** نقطة من وضعية الأصل كما هي الآن على الجسم */
  pt(n, v) { return this.p[n].clone().add(v3(v).sub(this.rest[n]).applyQuaternion(this.q[n])); },
  /** إزاحة طرف الإصبع k عن الرسغ في هيئة معيّنة */
  tip(s, shape, k) {
    this._t ||= {}; const key = s + shape + k; if (this._t[key]) return this._t[key]; const sq = { ...this.q }, sp = { ...this.p }, bq = {}; for (const n in this.b) bq[n] = this.b[n].quaternion.clone();
    this.q['hand' + s] = Q(); this.p['hand' + s] = V3(); this.fingers(s, this.H[s], SHAPES[shape]); const o = this.p[`f${k}3${s}`].clone().add(this.rest[`f${k}4${s}`].clone().sub(this.rest[`f${k}3${s}`]).applyQuaternion(this.q[`f${k}3${s}`]));
    this.q = sq; this.p = sp; for (const n in bq) this.b[n].quaternion.copy(bq[n]); return this._t[key] = o;
  },
  /** يضع طرف الإصبع k على النقطة at ويعيد هدف اليد */
  byTip(s, k, at, f, p, sh, e) { const H = this.H[s], hq = turn(H.f, H.pn, v3(f), v3(p)); return { w: v3(at).sub(this.tip(s, sh, k).clone().applyQuaternion(hq)), f, p, s: sh, e }; },
  /** كف على ساعد اليد الأخرى: u من الرسغ (٠) إلى المرفق (١)، n جهة الملامسة إلى الخارج */
  onArm(o, u, n, sh = 'wrap', sgn = 1, r = .036) {
    const A = this.p['hand' + o], E = this.p['fore' + o], ax = E.clone().sub(A).normalize(), N = v3(n); N.addScaledVector(ax, -N.dot(ax)).normalize(); const c = A.clone().lerp(E, u).addScaledVector(N, r + .010 * clamp(u, 0, 1)), f = N.clone().cross(ax).multiplyScalar(sgn).addScaledVector(ax, .28); return { c, f, p: N.clone().negate(), s: sh };
  },
});
const mixV = (a, b, k) => v3(a).lerp(v3(b), k), mixS = (a, b, k) => { const A = SHAPES[a] || a, B = SHAPES[b] || b; return A.map((r, i) => r.map((x, j) => x + (B[i][j] - x) * k)); };
function palm(rig, s, h) { const H = rig.H[s]; if (h.c) return v3(h.c); return v3(h.w).add(H.c.clone().applyQuaternion(turn(H.f, H.pn, v3(h.f), v3(h.p)))); }
function blendHand(rig, s, a, b, k, t) {
  const A = typeof a === 'function' ? a(rig, t) : a, B = typeof b === 'function' ? b(rig, t) : b; if (k <= 0) return A; if (k >= 1) return B; const sg = s === 'R' ? 1 : -1, de = [sg * .8, -1, .35];
  const c = palm(rig, s, A).lerp(palm(rig, s, B), k); const arc = (A.arc || B.arc || 0) * Math.sin(Math.PI * k); if (arc) c.z -= arc;
  const q = turn(v3(A.f), v3(A.p), v3(A.f), v3(A.p)); const H = rig.H[s], q0 = turn(H.f, H.pn, v3(A.f), v3(A.p)), q1 = turn(H.f, H.pn, v3(B.f), v3(B.p)); q.copy(q0).slerp(q1, k);
  return { c, f: H.f.clone().applyQuaternion(q), p: H.pn.clone().applyQuaternion(q), s: mixS(A.s || 'rest', B.s || 'rest', k), e: mixV(A.e || de, B.e || de, k) };
}
const ez = (k) => k * k * (3 - 2 * k), num = (a, b, k) => a.map((x, i) => x + (b[i] - x) * k);
/** مسار من مفاتيح: كل مفتاح [زمن، وضعية جزئية]؛ ما لم يُذكر يبقى كما قبله. L/R تقبلان دالة تُحسب من الجسم. */
export function track(keys, base) {
  const K = []; let cur = base; for (const [t, p] of keys) { cur = { ...cur, ...p }; K.push([t, cur]); }
  const at = (t) => {
    let i = 0; while (i < K.length - 1 && t >= K[i + 1][0]) i++; const [t0, A] = K[i], [t1, B] = K[Math.min(i + 1, K.length - 1)], k = t1 > t0 ? ez(clamp((t - t0) / (t1 - t0), 0, 1)) : 0, o = { first: k < .5 ? A.first : B.first };
    for (const n of ['hips', 'hipsR', 'spine', 'neck']) if (A[n] || B[n]) o[n] = num(A[n] || [0, 0, 0], B[n] || [0, 0, 0], k);
    for (const n of ['legR', 'legL']) { const a = A[n], b = B[n]; o[n] = a && b ? { a: num(a.a, b.a, k), k: num(a.k, b.k, k), f: num(a.f, b.f, k), u: num(a.u || [0, 1, 0], b.u || [0, 1, 0], k), t: (a.t || 0) + ((b.t || 0) - (a.t || 0)) * k } : a || b; }
    for (const s of ['R', 'L']) o[s] = (rig) => blendHand(rig, s, A[s], B[s], k, t); return o;
  }; at.end = K[K.length - 1][0]; at.last = K[K.length - 1][1]; return at;
}

// ---------- الخامات ----------
let TX = null;
function textures() {
  if (TX) return TX; const mk = (n, f) => { const c = document.createElement('canvas'); c.width = c.height = n; f(c.getContext('2d'), n); return c; }, rnd = ((s) => () => (s = (s * 16807) % 2147483647) / 2147483647)(77);
  const bump = (c, k) => { const n = c.width, a = c.getContext('2d').getImageData(0, 0, n, n).data, o = document.createElement('canvas'); o.width = o.height = n; const g = o.getContext('2d'), im = g.createImageData(n, n), h = (x, y) => a[(((y + n) % n) * n + (x + n) % n) * 4]; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const dx = (h(x - 1, y) - h(x + 1, y)) / 255 * k, dy = (h(x, y - 1) - h(x, y + 1)) / 255 * k, l = Math.hypot(dx, dy, 1), i = (y * n + x) * 4; im.data[i] = (dx / l * .5 + .5) * 255; im.data[i + 1] = (dy / l * .5 + .5) * 255; im.data[i + 2] = (1 / l * .5 + .5) * 255; im.data[i + 3] = h(x, y); } g.putImageData(im, 0, 0); const t = new THREE.CanvasTexture(o); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return t; };
  // مسام الجلد: خلايا صغيرة متجاورة
  const pores = mk(256, (g, n) => { g.fillStyle = '#b4b4b4'; g.fillRect(0, 0, n, n); g.lineWidth = .8; for (let i = 0; i < 2600; i++) { const x = rnd() * n, y = rnd() * n, a = rnd() * 6.3, l = 3 + rnd() * 6; g.strokeStyle = `rgba(60,60,60,${.1 + rnd() * .3})`; for (const ox of [0, -n, n]) for (const oy of [0, -n, n]) { g.beginPath(); g.moveTo(x + ox, y + oy); g.lineTo(x + ox + Math.cos(a) * l, y + oy + Math.sin(a) * l); g.stroke(); } } });
  // قطرات الماء على الجلد
  const drops = mk(512, (g, n) => { g.fillStyle = '#000'; g.fillRect(0, 0, n, n); for (let i = 0; i < 330; i++) { const x = rnd() * n, y = rnd() * n, r = 1.3 + rnd() ** 4 * 3.6, sx = .85 + rnd() * .25, sy = 1 + rnd() * .5; for (const ox of [0, -n, n]) for (const oy of [0, -n, n]) { const q = g.createRadialGradient(0, 0, 0, 0, 0, r); q.addColorStop(0, 'rgba(255,255,255,1)'); q.addColorStop(.6, 'rgba(225,225,225,1)'); q.addColorStop(.9, 'rgba(120,120,120,.8)'); q.addColorStop(1, 'rgba(0,0,0,0)'); g.save(); g.translate(x + ox, y + oy); g.scale(sx, sy); g.fillStyle = q; g.beginPath(); g.arc(0, 0, r, 0, 7); g.fill(); g.restore(); } } });
  const weave = mk(128, (g, n) => { for (let y = 0; y < n; y += 2) for (let x = 0; x < n; x += 2) { const o = ((x + y) >> 1) & 1, v = 110 + o * 60 + rnd() * 40; g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(x, y, 2, 2); } });
  const knit = mk(128, (g, n) => { g.fillStyle = '#777'; g.fillRect(0, 0, n, n); for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { const X = (x + (y % 2) * .5) * 16 + 4, Y = y * 16 + 8; for (const ox of [0, -n]) { g.fillStyle = '#111'; g.beginPath(); g.ellipse(X + ox, Y, 3, 4.4, 0, 0, 7); g.fill(); g.strokeStyle = '#ddd'; g.lineWidth = 2.6; g.beginPath(); g.ellipse(X + ox, Y, 5.6, 7, 0, 0, 7); g.stroke(); } } });
  return TX = { pores: bump(pores, 1.6), drops: bump(drops, 2.2), weave: bump(weave, 1.1), knit: bump(knit, 3) };
}
const HEAD_V = `attribute vec4 color_1; attribute vec4 color_2; attribute vec4 color_3; varying vec4 vR1, vR2, vR3; varying vec2 vU;`;
function skinMaterial(tint) {
  const T = textures(), m = new THREE.MeshStandardMaterial({ color: tint, vertexColors: true, roughness: .56, metalness: 0 }), U = m.userData.U = { uW1: { value: new THREE.Vector4() }, uW2: { value: new THREE.Vector4() }, uG1: { value: new THREE.Vector4() }, uG2: { value: new THREE.Vector4() }, uD: { value: new THREE.Vector2() }, uT: { value: 0 }, tP: { value: T.pores }, tD: { value: T.drops } };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U); s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${HEAD_V}`).replace('#include <begin_vertex>', '#include <begin_vertex>\nvR1 = color_1; vR2 = color_2; vR3 = color_3; vU = uv;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec4 vR1, vR2, vR3; varying vec2 vU; uniform vec4 uW1, uW2, uG1, uG2; uniform vec2 uD; uniform float uT; uniform sampler2D tP, tD; float wetK, glowK, edgeK, bead;
      vec3 bumpBy(vec3 n, vec2 uv, vec2 b, float k) { vec3 p = -vViewPosition, dx = dFdx(p), dy = dFdy(p); vec2 du = dFdx(uv), dv = dFdy(uv); vec3 a = cross(dy, n), c = cross(n, dx), t = a * du.x + c * dv.x, bt = a * du.y + c * dv.y; float i = inversesqrt(max(max(dot(t, t), dot(bt, bt)), 1e-12)); return normalize(n + (t * b.x + bt * b.y) * i * k); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      { vec4 a = smoothstep(vR3.xxxx - .02, vR3.xxxx + .06, uW1 * 1.1) * step(.001, uW1) * vR1, b = smoothstep(vR3.xxxx - .02, vR3.xxxx + .06, uW2 * 1.1) * step(.001, uW2) * vR2; wetK = clamp(max(max(max(a.x, a.y), max(a.z, a.w)), max(max(b.x, b.y), max(b.z, b.w))), 0., 1.);
        vec4 g1 = uG1 * vR1, g2 = uG2 * vR2; glowK = clamp(max(max(max(g1.x, g1.y), max(g1.z, g1.w)), max(max(g2.x, g2.y), max(g2.z, g2.w))), 0., 1.);
        vec4 l1 = uG1 * smoothstep(.06, .42, vR1) * (1. - smoothstep(.55, .94, vR1)), l2 = uG2 * smoothstep(.06, .42, vR2) * (1. - smoothstep(.55, .94, vR2)); edgeK = clamp(max(max(max(l1.x, l1.y), max(l1.z, l1.w)), max(max(l2.x, l2.y), max(l2.z, l2.w))) * 1.15, 0., 1.);
        bead = texture2D(tD, vU * 11.).a * wetK; diffuseColor.rgb *= mix(1., .84, wetK); diffuseColor.rgb *= .93 + .14 * texture2D(tP, vU * 7.).a;
        float du = max(uD.x * vR1.x, uD.y * vR1.y); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.62, .45, .28), du * (.35 + .5 * texture2D(tP, vU * 3.).a)); }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor + (texture2D(tP, vU * 9.).a - .6) * .25, .13, wetK * .9);')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      { vec2 u = vU * 34.; vec2 b = texture2D(tP, u).xy * 2. - 1.; normal = bumpBy(normal, u, b, .5 * (1. - wetK * .6)); if (wetK > .01) { vec2 w = vU * 11.; vec2 d = texture2D(tD, w).xy * 2. - 1.; normal = bumpBy(normal, w, d, .24 * wetK); } }`)
      .replace('#include <opaque_fragment>', `{ float nv = clamp(dot(normal, normalize(vViewPosition)), 0., 1.); outgoingLight += diffuseColor.rgb * vec3(.30, .07, .03) * pow(1. - nv, 2.2) * .55; outgoingLight += vec3(1., .70, .26) * glowK * (.035 + .42 * pow(1. - nv, 2.4)); outgoingLight = mix(outgoingLight, vec3(1.35, .92, .30), edgeK * .92); }\n#include <opaque_fragment>`);
  }; m.defines = { ...m.defines, USE_UV: '' }; return m;
}
function hairMaterial(h, col, len, U0) {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .5, side: THREE.FrontSide }), U = { uH: { value: h }, uL: { value: len }, uC: { value: new THREE.Color(col) }, ...U0 };
  m.onBeforeCompile = (s) => { Object.assign(s.uniforms, U); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 color; attribute vec4 color_3; varying float vD, vT; varying vec2 vU; uniform float uH, uL, uWet;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvD = color.r; vT = color_3.x; vU = uv; transformed += (normal * uH + vec3(0., -.55, .25) * uH * uH) * uL * (.35 + .65 * vD) * (1. - uWet * .45);');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying float vD, vT; varying vec2 vU; uniform float uH, uWet; uniform vec3 uC; float hs(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }`)
      .replace('#include <color_fragment>', `vec2 g = vU * vec2(720., 720.), id = floor(g), f = fract(g) - .5; float r = hs(id), k = length(f - (vec2(hs(id + 3.), hs(id + 7.)) - .5) * .45); float dn = smoothstep(.10, .80, vD); if (uH > .001 ? (k > .62 * (1. - uH * .8) || r > dn * 1.12 - uH * .28 * r) : hs(id * 1.31 + 5.) > dn * 1.05) discard; diffuseColor.rgb = uC * (.22 + 1.05 * uH) * (.55 + .9 * r) * mix(1., .55, uWet); diffuseColor.a = 1.;`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(.78, .46, uWet) + (r - .5) * .3;').replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize(normal + (vec3(hs(id + 11.), hs(id + 17.), hs(id + 23.)) - .5) * 1.1);'); }; m.defines = { USE_UV: '' }; m.customProgramCacheKey = () => 'hair'; return m;
}
// قماش يعلو على ما تحته: كبسولات (الكفّان والأصابع) تدفع الرؤوس إلى الخارج باتجاه السطح
const NC = 14, capsU = () => ({ uCa: { value: Array.from({ length: NC }, () => new THREE.Vector4()) }, uCb: { value: Array.from({ length: NC }, () => new THREE.Vector4()) }, uCk: { value: 0 }, uCl: { value: new THREE.Vector2(.11, .04) }, uCm: { value: 0 }, uSk: { value: 0 }, uCh: { value: new THREE.Matrix4() } });
const pushOver = (v) => v.replace('#include <common>', `#include <common>
uniform vec4 uCa[${NC}], uCb[${NC}]; uniform float uCk, uCm, uSk; uniform vec2 uCl; uniform mat4 uCh;
float liftC(vec3 p, vec3 nn) { float t = 0., m = 0.; for (int i = 0; i < ${NC}; i++) { if (uCb[i].w < .5) continue; vec3 a = uCa[i].xyz, ab = uCb[i].xyz - a; float h = clamp(dot(p - a, ab) / max(dot(ab, ab), 1e-6), 0., 1.), r = uCa[i].w; vec3 d = p - a - ab * h; float b = dot(nn, d), sd = sqrt(max(dot(d, d) - b * b, 0.)), e = (r - b) * (1. - smoothstep(r * (.55 + .35 * uCm), r + uCl.y, sd)); if (b < -uCl.x || e <= 0.) continue; if (uCm > .5) { vec3 hl = (uCh * vec4(a + ab * h, 1.)).xyz; e *= max(smoothstep(-.172, -.108, hl.z), smoothstep(1.745, 1.785, hl.y)); m = max(m, e); e *= e; t += e * e; } else t = max(t, e); } return uCm > .5 ? mix(m, sqrt(sqrt(t)), .55) : t; }`).replace('#include <skinning_vertex>', `#include <skinning_vertex>
  if (uSk != 0.) transformed += normalize(objectNormal) * uSk * (1. - smoothstep(1.505, 1.56, uv.y));
  if (uCk > .01) { vec3 nn = normalize(objectNormal), n0 = nn; if (uCm > .5) { vec3 hl = (uCh * vec4(transformed, 1.)).xyz, o = vec3(hl.x, max(hl.y - 1.70, 0.) * 1.2, hl.z + .045); nn = normalize(mix(nn, normalize(o * mat3(uCh)), .8)); }
    float t = liftC(transformed, nn); if (uCm > .5 && t > .0005) { vec3 T = normalize(abs(n0.y) > .9 ? cross(n0, vec3(1., 0., 0.)) : cross(n0, vec3(0., 1., 0.))), B = cross(n0, T); float h = .010, t1 = liftC(transformed + T * h, nn), t2 = liftC(transformed + B * h, nn); vec3 q = normalize(cross(B * h + nn * (t2 - t) * uCk, T * h + nn * (t1 - t) * uCk)); if (dot(q, n0) < 0.) q = -q; vNormal = normalize(normalMatrix * mix(n0, q, .85)); }
    transformed += nn * t * uCk; }`);
/** يحدّث كبسولات القماش: [[نقطة، نقطة، نصف قطر]…] */
export function setCaps(mesh, L, k = 1, far = .11, soft = .04) { const V = mesh?.material.userData.V; if (!V) return; V.uCk.value = k; V.uCl.value.set(far, soft); for (let i = 0; i < NC; i++) { const q = L[i]; if (q) { V.uCa.value[i].set(q[0].x, q[0].y, q[0].z, q[2]); V.uCb.value[i].set(q[1].x, q[1].y, q[1].z, 1); } else V.uCb.value[i].w = 0; } }
export function clothMaterial(col, kind) {
  const dress = kind === 'dress' || kind === 'ihram', plain = kind !== 'thobe' && kind !== 'cap', push = plain && kind !== 'dress', T = textures(), m = new THREE.MeshStandardMaterial({ color: col, vertexColors: true, roughness: .9, side: THREE.DoubleSide, shadowSide: THREE.BackSide }), t = (kind === 'cap' ? T.knit : T.weave);
  m.onBeforeCompile = (s) => { s.uniforms.tW = { value: t }; s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${kind === 'cap' ? '' : dress ? 'varying vec4 vF;' : 'attribute vec4 color_1; varying vec4 vF;'} varying vec2 vU;`).replace('#include <begin_vertex>', `#include <begin_vertex>\nvU = uv; ${kind === 'cap' ? '' : dress ? 'vF = vec4(0.);' : 'vF = color_1;'}`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${kind === 'cap' ? '' : 'varying vec4 vF;'} varying vec2 vU; uniform sampler2D tW; vec3 bB(vec3 n, vec2 uv, vec2 b, float k) { vec3 p = -vViewPosition, dx = dFdx(p), dy = dFdy(p); vec2 du = dFdx(uv), dv = dFdy(uv); vec3 a = cross(dy, n), c = cross(n, dx), t = a * du.x + c * dv.x, bt = a * du.y + c * dv.y; float i = inversesqrt(max(max(dot(t, t), dot(bt, bt)), 1e-12)); return normalize(n + (t * b.x + bt * b.y) * i * k); }
      float ln(float d, float w) { return 1. - smoothstep(w * .5, w * 1.5, abs(d)); }`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n{ vec2 u = vU * ${kind === 'cap' ? '26.' : '34.'}; float fw = max(length(dFdx(u)), length(dFdy(u))) * ${kind === 'cap' ? '10.' : '128.'}; normal = bB(normal, u, texture2D(tW, u).xy * 2. - 1., ${kind === 'cap' ? '1.1' : '.35'} * clamp(1.5 - fw, 0., 1.)); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${kind === 'cap' ? 'diffuseColor.rgb *= .62 + .5 * texture2D(tW, vU * 26.).a;' : `{ float fr = step(.6, vF.x) * step(1.24, vU.y) * step(vU.y, 1.575); float x = vU.x; float e = max(ln(x - .018, .0011), ln(x + .018, .0011)) * .30 + max(ln(x - .0145, .0006), ln(x + .0145, .0006)) * step(.4, fract(vU.y * 260.)) * .16; e = max(e, ln(vU.y - 1.245, .0011) * step(abs(x), .018) * .3); diffuseColor.rgb *= 1. - e * fr;
        float by = fract((1.555 - vU.y) / .075) * .075 - .0375; float bd = length(vec2(x, by)); float b = (1. - smoothstep(.0052, .0060, bd)) * fr * step(1.26, vU.y); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.93, .91, .86) * (1. - .55 * smoothstep(.0036, .0056, bd)) * (1. - .7 * step(length(vec2(abs(x) - .0014, by)), .0008)), b); diffuseColor.rgb *= .97 + .04 * texture2D(tW, vU * 34., 1.).a; }`}`); if (plain) { s.fragmentShader = s.fragmentShader.replace('diffuseColor.rgb *= 1. - e * fr;', '').replace('diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.93, .91, .86)', 'if (false) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.93, .91, .86)'); } if (push) { Object.assign(s.uniforms, m.userData.V); s.vertexShader = pushOver(s.vertexShader); } }; m.defines = { USE_UV: '' }; if (push) m.userData.V = capsU(); m.customProgramCacheKey = () => 'cl' + kind; return m;
}

/** خامة الخف (جلد) والجورب (منسوج): يظهر البلل على ظاهر القدم بقدر ما مُسح منه */
function footMaterial(kind) {
  const T = textures(), sock = kind === 'Sock', m = new THREE.MeshStandardMaterial({ color: sock ? 0xb9b2a4 : 0x3a2416, vertexColors: true, roughness: sock ? .96 : .46, side: THREE.DoubleSide, shadowSide: THREE.BackSide }), U = m.userData.U = { uM: { value: new THREE.Vector2() }, tK: { value: sock ? T.knit : T.pores }, tD: { value: T.drops } };
  m.onBeforeCompile = (s) => { Object.assign(s.uniforms, U); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 color_1; varying vec4 vK; varying vec2 vU;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvK = color_1; vU = uv;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec4 vK; varying vec2 vU; uniform vec2 uM; uniform sampler2D tK, tD; float wetF, edF;
      vec3 bF(vec3 n, vec2 uv, vec2 b, float k) { vec3 p = -vViewPosition, dx = dFdx(p), dy = dFdy(p); vec2 du = dFdx(uv), dv = dFdy(uv); vec3 a = cross(dy, n), c = cross(n, dx), t = a * du.x + c * dv.x, bt = a * du.y + c * dv.y; float i = inversesqrt(max(max(dot(t, t), dot(bt, bt)), 1e-12)); return normalize(n + (t * b.x + bt * b.y) * i * k); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      { wetF = vK.z * smoothstep(vK.w - .03, vK.w + .05, uM.x * 1.08) * step(.001, uM.x); edF = uM.y * smoothstep(.10, .45, vK.z) * (1. - smoothstep(.55, .95, vK.z)); float n = texture2D(tK, vU * ${sock ? '24.' : '9.'}).a;
        ${sock ? 'diffuseColor.rgb *= (.60 + .55 * n) * mix(1., .80, step(.5, vK.y)); diffuseColor.rgb *= mix(1., .62, wetF);' : `diffuseColor.rgb *= .78 + .40 * n; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.050, .034, .024), smoothstep(.35, .65, vK.x)); float st = (1. - smoothstep(.05, .11, abs(vK.x - .16))) * step(.35, fract(vU.x * 330.)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.42, .30, .17), st * .8); diffuseColor.rgb *= mix(1., .70, wetF);`} }`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, ${sock ? '.72' : '.16'}, wetF);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n{ vec2 u = vU * ${sock ? '24.' : '30.'}; float fw = max(length(dFdx(u)), length(dFdy(u))) * ${sock ? '10.' : '40.'}; normal = bF(normal, u, texture2D(tK, u).xy * 2. - 1., ${sock ? '1.0' : '.55'} * clamp(1.4 - fw, 0., 1.)); if (wetF > .02) { vec2 w = vU * 11.; normal = bF(normal, w, texture2D(tD, w).xy * 2. - 1., ${sock ? '.05' : '.22'} * wetF); } }`)
      .replace('#include <opaque_fragment>', `{ outgoingLight = mix(outgoingLight, vec3(1.35, .92, .30), clamp(edF, 0., 1.) * .92); outgoingLight += vec3(1., .70, .26) * uM.y * vK.z * .05; }\n#include <opaque_fragment>`); }; m.defines = { USE_UV: '' }; m.customProgramCacheKey = () => 'ft' + kind; return m;
}

/** يحذف من الجسم ما يغطيه الثوب دائماً: ما فوق الكعبين، وما فوق منتصف الساعد */
function trim(o, r, n) {
  const g = o.geometry.clone(), P = g.attributes.position, I = g.index, out = [], v = V3(), ok = new Uint8Array(P.count);
  for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i); if (n === 'Legs') ok[i] = v.y < .205; else { const s = v.x > 0 ? 'R' : 'L', E = r['fore' + s], ax = r['hand' + s].clone().sub(E), l = ax.length(); ok[i] = v.sub(E).dot(ax) / l > l * .30; } }
  for (let i = 0; i < I.count; i += 3) { const a = I.getX(i), b = I.getX(i + 1), c = I.getX(i + 2); if (ok[a] && ok[b] && ok[c]) out.push(a, b, c); } g.setIndex(out); o.geometry = g;
}
/** الشخص الكامل. kind: sit | kneel | stand */
export class Human {
  constructor(gltf, kind, clone, { tint = new THREE.Color(1.22, 1.20, 1.18), robe = null, head = kind !== 'sit' ? 'cap' : 'bare', red = null, shells = 7, hair = 0x46342a, lite = false, moving = false, fem = false, veil = null, scarf = kind } = {}) {
    robe ??= fem ? 0x2c2a33 : 0xf4f1ea; this.fem = fem; const g = this.root = clone(gltf.scene), bones = {}; this.kind = kind; g.traverse(o => { if (o.isBone) bones[o.name] = o; }); this.rig = new Rig(bones, gltf.userData?.tips || gltf.scene.userData.tips); this.smooth = null;
    const cap = head !== 'bare' && !fem, skin = this.skin = skinMaterial(tint), U = this.U = skin.userData.U; this.wetH = { value: 0 }; const rm = [];
    g.traverse(o => { if (!o.isMesh) return; o.frustumCulled = false; o.castShadow = o.receiveShadow = true; const n = o.name;
      if (/^(Arms|Legs|Head)$/.test(n)) { o.material = skin; if (n === 'Legs' && kind !== 'sit' && lite && !moving) rm.push(o); if ((moving && n !== 'Head') || (n === 'Arms' && kind === 'kneel')) trim(o, this.rig.rest, n); } else if (n === 'Cap') { o.material = clothMaterial(0xf7f5ef, 'cap'); if (head !== 'cap') rm.push(o); } else if (n === 'Ghutra') { if (head !== 'white' && head !== 'shemagh') rm.push(o); else { o.material = new THREE.MeshStandardMaterial({ color: head === 'white' ? 0xfbfaf6 : 0xffffff, map: head === 'shemagh' ? red : null, vertexColors: true, roughness: .92, side: THREE.DoubleSide, shadowSide: THREE.BackSide }); } } else if (n === 'Iqal') { if (head !== 'white' && head !== 'shemagh') rm.push(o); else o.material = new THREE.MeshStandardMaterial({ color: 0x0b0b0c, roughness: .82 }); } else if (n === 'Cover') rm.push(o); else if (/^Thobe/.test(n)) { if (n === 'Thobe_' + kind) { o.material = clothMaterial(robe, fem ? 'abaya' : 'thobe'); this.thobe = o; } else rm.push(o); } else if (/^Khimar/.test(n)) { if (n === 'Khimar_' + scarf) { o.material = clothMaterial(veil ?? 0xe9e2d4, 'khimar'); this.veil = o; } else rm.push(o); } else if (/^(Hair|Beard)$/.test(n)) { rm.push(o); if (n === 'Hair' && cap && lite) return; this._sh ||= []; this._sh.push(o); } });
    for (const o of this._sh || []) { const len = o.name === 'Hair' ? (cap ? .0032 : .0085) : .0105, N = lite ? 3 : shells; for (let i = 0; i <= N; i++) { const m = new THREE.SkinnedMesh(o.geometry, hairMaterial(i / N, hair, len, { uWet: o.name === 'Hair' ? this.wetH : { value: 0 } })); m.bind(o.skeleton, o.bindMatrix); m.userData.shell = 1; m.frustumCulled = false; m.castShadow = i === 0; m.receiveShadow = true; o.parent.add(m); } }
    rm.forEach(o => o.removeFromParent()); this.wet = { hands: 0, face: 0, foreR: 0, foreL: 0, head: 0, ears: 0, footR: 0, footL: 0 }; this.glow = { ...this.wet };
  }
  /** يلبسه الخفين أو الجوربين: kit ملف القطع، kind: Khuff | Sock | null */
  wear(kit, kind) {
    let L = this._legs; if (!L) this.root.traverse(o => { if (o.name === 'Legs') L = this._legs = o; }); if (!L) return; if (this.foot) { this.foot.removeFromParent(); this.foot = null; } L.geometry = L.userData.full ||= L.geometry; if (!kind || !kit) return;
    let src = null; kit.scene.traverse(o => { if (o.name === kind) src = o; }); if (!src) return; const m = this.foot = new THREE.SkinnedMesh(src.geometry, footMaterial(kind)); m.name = kind; m.bind(L.skeleton, L.bindMatrix); m.frustumCulled = false; m.castShadow = m.receiveShadow = true; L.parent.add(m);
    const key = 'cut' + kind; if (!L.userData[key]) { const top = kind === 'Khuff' ? .214 : .186, g = L.geometry.clone(), P = g.attributes.position, I = g.index, out = []; for (let i = 0; i < I.count; i += 3) { const a = I.getX(i), b = I.getX(i + 1), c = I.getX(i + 2); if (Math.max(P.getY(a), P.getY(b), P.getY(c)) > top) out.push(a, b, c); } g.setIndex(out); L.userData[key] = g; } L.geometry = L.userData[key];
  }
  /** اليدان تحت الخمار (٠ إلى ١): ما دخل من اليد وراء فتحة الوجه يعلوه القماش، وما بقي أمامها يبقى أمامه */
  under(k) {
    const V = this.veil?.material.userData.V; if (!V) return; V.uCk.value = k; if (k < .01) return; const r = this.rig, A = V.uCa.value, B = V.uCb.value; let i = 0; V.uCl.value.set(.135, .072); V.uCm.value = 1;
    const h = r.rest.head, ph = r.p.head; V.uCh.value.makeTranslation(h.x, h.y, h.z).multiply(new THREE.Matrix4().makeRotationFromQuaternion(r.q.head.clone().invert())).multiply(new THREE.Matrix4().makeTranslation(-ph.x, -ph.y, -ph.z));
    for (const s of ['R', 'L']) { const add = (a, b, w) => { A[i].set(a.x, a.y, a.z, w); B[i++].set(b.x, b.y, b.z, 1); }, c = r.H[s].c.clone().applyQuaternion(r.q['hand' + s]).add(r.p['hand' + s]); add(r.p['fore' + s].clone().lerp(r.p['hand' + s], .35), r.p['hand' + s], .040); add(r.p['hand' + s], c, .036); for (const f of [2, 3, 4, 5]) add(r.p[`f${f}1${s}`], r.pt(`f${f}3${s}`, r.rest[`f${f}4${s}`]), .025); add(r.p['f11' + s], r.pt('f13' + s, r.rest['f14' + s]), .025); }
  }
  pose(p) { this.rig.k = 1; this.rig.apply(p); }
  /** يبدأ انتقالاً ناعماً من الوضعية الحالية إلى مسار جديد */
  ease() { if (this.posed) { this.fade = 1; this.snap = {}; for (const n in this.rig.b) this.snap[n] = this.rig.b[n].quaternion.clone(); this.snapH = this.rig.b.hips.position.clone(); } }
  step(p, dt, t) {
    const b = this.rig.b, br = p.still ? 0 : Math.sin(t * 1.55) * .007; this.rig.k = 1; this.rig.apply({ ...p, spine: [(p.spine?.[0] || 0) + br, p.spine?.[1] || 0, p.spine?.[2] || 0], neck: [(p.neck?.[0] || 0) - br * .8, p.neck?.[1] || 0, p.neck?.[2] || 0] }); this.posed = 1;
    if (this.fade > 0) { this.fade = Math.max(0, this.fade - dt / .8); const k = 1 - this.fade, e = k * k * (3 - 2 * k); for (const n in b) { const q = b[n].quaternion.clone(); b[n].quaternion.copy(this.snap[n]).slerp(q, e); } const h = b.hips.position.clone(); b.hips.position.copy(this.snapH).lerp(h, e); }
  }
  sync(t) { const w = this.wet, g = this.glow, U = this.U; U.uW1.value.set(w.hands, w.face, w.foreR, w.foreL); U.uW2.value.set(w.head * .6, w.ears, w.footR, w.footL); this.wetH.value = w.head; const k = .6 + .4 * Math.sin(t * 4); U.uG1.value.set(g.hands, g.face, g.foreR, g.foreL).multiplyScalar(k); U.uG2.value.set(g.head, g.ears, g.footR, g.footL).multiplyScalar(k); U.uT.value = t; if (this.foot) this.foot.material.userData.U.uM.value.set(w.mash || 0, (g.mash || 0) * k); }
}
