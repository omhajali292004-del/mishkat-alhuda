// =====================================================================
//  محاكاة الصلاة بشخص واقعي: وضعياتها وحركات الانتقال بينها، وثوب حُوكي قماشه في كل حركة
//  (مسجّل إطاراً إطاراً)، فينثني في الركوع وينسدل في السجود كما في الواقع.
// =====================================================================
import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { Human, SHAPES, clothMaterial } from './sim3d-human.js';
import { prayerSteps } from './sim3d-prayer.js';
import { P } from './sim3d-poses.js';

const mv = (v) => [-v[0], v[1], v[2]], mir = (h) => { const o = { ...h }; for (const k of ['c', 'f', 'p', 'e', 'a', 'u', 'k']) if (o[k]) o[k] = mv(o[k]); return o; };
const LEG = (a, f, u, k, t = 0) => ({ a, f, u, k, t }), both = (l) => ({ legR: l, legL: mir(l) }), hands = (h) => ({ R: h, L: mir(h) });

// ---------- القدمان ----------
const FLAT = LEG([.105, .075, 0], [.12, 0, -1], [0, 1, 0], [.08, 0, -1]), HEEL = LEG([.104, .142, -.056], [.08, -.57, -.82], [0, .82, -.57], [.12, 0, -1], .62), TOES = LEG([.10, .152, -.150], [0, -1, .10], [0, -.10, -1], [.06, -.25, -1], 1.25);
// ---------- الكفّان ----------
const DOWN = { c: [.272, .832, -.048], f: [-.02, -1, -.10], p: [-1, .02, -.18], s: 'rest', e: [.9, -.3, .8] }, UP = { c: [.250, 1.520, -.185], f: [-.03, 1, -.10], p: [-.05, .08, -1], s: 'flat', e: [.50, -1, .22] };
const QR = { c: [-.046, 1.258, -.264], f: [-1, -.02, .06], p: [.10, -.04, 1], s: 'wrap', e: [.75, -1, .30] }, QL = { c: [.026, 1.226, -.226], f: [1, -.14, -.05], p: [-.06, -.02, 1], s: 'soft', e: [-.75, -1, .30] };
const FLOOR = { c: [.245, .008, -1.045], f: [-.04, 0, -1], p: [0, -1, 0], s: 'flat', e: [1, .62, .42] }, LAP = { c: [.150, .222, -.470], f: [-.05, -.40, -1], p: [0, -1, .40], s: 'flat', e: [1, -.3, .5] };
const up = { hips: [0, .99, .02], hipsR: [0, 0, 0], spine: [0, 0, 0], ...both(FLAT), first: 'L' };

// ---------- الوضعيات ----------
export const POSE = {
  stand: { ...up, neck: [-.12, 0, 0], ...hands(DOWN) },
  takbir: { ...up, neck: [-.14, 0, 0], ...hands(UP) },
  qabd: { ...up, neck: [-.30, 0, 0], R: QR, L: QL },
  ruku: { hips: [0, 1.026, .165], hipsR: [-1.30, 0, 0], spine: [-.20, 0, 0], neck: [.02, 0, 0], ...both(FLAT), ...hands({ c: [.142, .530, -.092], f: [-.06, -1, .10], p: [-.12, .02, 1], s: 'open', e: [1, .25, .15] }) },
  squat: { hips: [0, .64, .055], hipsR: [-.66, 0, 0], spine: [-.36, 0, 0], neck: [.10, 0, 0], ...both(HEEL), ...hands({ c: [.165, .505, -.430], f: [-.05, -.75, -.75], p: [-.1, -.75, .75], s: 'soft', e: [1, -.2, .5] }) },
  kneel: { kn: 1, hips: [0, .536, -.535], hipsR: [-.40, 0, 0], spine: [-.34, 0, 0], neck: [.02, 0, 0], ...both(TOES), ...hands({ c: [.19, .40, -.80], f: [-.05, -.45, -1], p: [0, -1, .45], s: 'soft', e: [1, -.1, .5] }) },
  hands: { kn: 1, hips: [0, .562, -.548], hipsR: [-1.14, 0, 0], spine: [-.42, 0, 0], neck: [.20, 0, 0], ...both(TOES), ...hands(FLOOR) },
  sujud: { kn: 1, hips: [0, .568, -.555], hipsR: [-1.750, 0, 0], spine: [-.55, 0, 0], neck: [0.500, 0, 0], ...both(TOES), ...hands(FLOOR) },
  back: { kn: 1, hips: [0, .430, -.375], hipsR: [-.62, 0, 0], spine: [-.27, 0, 0], neck: [-.04, 0, 0], legR: LEG([.125, .152, -.150], [0, -1, .10], [0, -.10, -1], [.02, -.22, -1], 1.25), legL: LEG([-.080, .118, -.155], [.42, -.62, .20], [.05, -.55, -.62], [-.10, -.22, -1], .5), ...hands({ c: [.185, .372, -.735], f: [-.05, -.30, -1], p: [0, -1, .30], s: 'soft', e: [1, -.1, .5] }) },
  jalsa: { kn: 1, hips: [0, .226, -.136], hipsR: [-.05, 0, 0], spine: [-.10, 0, 0], neck: [-.28, 0, 0], legR: LEG([.158, .150, -.150], [0, -1, .10], [0, -.10, -1], [-.02, -.2, -1], 1.25), legL: LEG([-.045, .062, -.161], [1, -.04, .30], [0, -1, 0], [-.17, -.2, -1]), ...hands(LAP) },
  tawarruk: { hips: [-.03, .140, -.140], hipsR: [-.02, 0, .05], spine: [-.12, 0, -.05], neck: [-.28, 0, 0], legR: LEG([.205, .150, -.150], [0, -1, .10], [0, -.10, -1], [.10, -.1, -1], 1.25), legL: LEG([.165, .046, -.300], [1, -.05, -.25], [.05, -1, 0], [-.6, -.05, -1]), R: { ...LAP, c: [.158, .228, -.455] }, L: { ...mir(LAP), c: [-.165, .216, -.430] } },
};
// الركبتان على الأرض: الوركان يدوران حولهما على قوس بطول الفخذ
function onKnees(h, r) { const oy = .063 * Math.sin(r), oz = -.063 * Math.cos(r), y = h[1] + oy - .064, z = h[2] + oz + .608, l = .4462 / Math.hypot(y, z); return [h[0], .064 + y * l - oy, -.608 + z * l - oz]; }
for (const k in POSE) if (POSE[k].kn) POSE[k].hips = onKnees(POSE[k].hips, POSE[k].hipsR[0]);
const LIFT = { c: [.158, .350, -.520], f: [-.05, -.22, -1], p: [0, -1, .22], s: 'soft', e: [1, -.2, .5] };   // الكفّان فوق الفخذين قبل أن تنزلا، فلا تجرّان الثوب
POSE.swing = { ...POSE.back, kn: 0, hips: [-.012, .262, -.185], hipsR: [-.24, 0, .02], spine: [-.18, 0, -.02], neck: [-.18, 0, 0], legR: LEG([.165, .151, -.150], [0, -1, .10], [0, -.10, -1], [.06, -.16, -1], 1.25), legL: LEG([.030, .070, -.235], [.95, -.18, -.02], [.05, -.95, -.2], [-.32, -.14, -1], .1), ...hands({ ...LIFT, c: [.172, .372, -.625] }) };
POSE.over = { ...POSE.jalsa, hips: [0, .244, -.134], spine: [-.13, 0, 0], ...hands(LIFT) }; POSE.overT = { ...POSE.tawarruk, hips: [-.026, .156, -.150], ...hands({ ...LIFT, c: [.162, .375, -.500] }) };
// ---------- الكفّان في منتصف الطريق: ترتفعان وتنزلان أمام الجسم والمرفقان قريبان من الجنبين ----------
export const VIA = {
  rise: { c: [.258, 1.180, -.385], f: [-.02, .44, -1], p: [-.34, -.88, -.40], s: 'soft', e: [.22, -1, .45] },
  fold: { c: [.150, 1.372, -.338], f: [-.58, .56, -.60], p: [-.12, -.70, -.70], s: 'soft', e: [.55, -1, .25] },
  drop: { c: [.200, 1.030, -.500], f: [-.05, -.12, -1], p: [-.05, -1, .10], s: 'soft', e: [.42, -1, .35] },
};
const lp = (a, b, k) => a.map((x, i) => x + (b[i] - x) * k), mid = (a, b, k, h) => ({ ...POSE[a], hips: lp(POSE[a].hips, POSE[b].hips, k), hipsR: lp(POSE[a].hipsR, POSE[b].hipsR, k), spine: lp(POSE[a].spine, POSE[b].spine, k), neck: lp(POSE[a].neck, POSE[b].neck, k), ...hands(h) });
const RISE = mid('stand', 'takbir', .5, VIA.rise), FOLD = mid('takbir', 'qabd', .5, VIA.fold), DROP = mid('takbir', 'ruku', .42, VIA.drop), LIFTUP = { ...mid('stand', 'squat', .30, { ...VIA.rise, c: [.235, 1.04, -.440] }), ...both(FLAT) };
// ---------- الحركات: [الزمن، الوضعية] ----------
export const MOVE = {
  takbir: ['stand', 'qabd', [[0, 'stand'], [.52, RISE], [1.0, 'takbir'], [1.35, 'takbir'], [1.85, FOLD], [2.35, 'qabd']]],
  ruku: ['qabd', 'ruku', [[0, 'qabd'], [.42, FOLD], [.85, 'takbir'], [1.55, DROP], [2.35, 'ruku']]],
  rise: ['ruku', 'qabd', [[0, 'ruku'], [.82, DROP], [1.5, 'takbir'], [2.05, FOLD], [2.55, 'qabd']]],
  down: ['qabd', 'sujud', [[0, 'qabd'], [1.0, 'squat'], [1.65, 'kneel'], [2.15, 'hands'], [2.75, 'sujud']]],
  sit: ['sujud', 'jalsa', [[0, 'sujud'], [.5, 'hands'], [1.05, 'back'], [1.6, 'over'], [1.95, 'jalsa']]],
  again: ['jalsa', 'sujud', [[0, 'jalsa'], [.28, 'over'], [.8, 'back'], [1.3, 'hands'], [1.85, 'sujud']]],
  up: ['sujud', 'qabd', [[0, 'sujud'], [.5, 'hands'], [1.05, 'kneel'], [1.8, 'squat'], [3.0, 'qabd']]],
  third: ['jalsa', 'qabd', [[0, 'jalsa'], [.28, 'over'], [.95, 'kneel'], [1.7, 'squat'], [2.3, LIFTUP], [2.8, 'takbir'], [3.25, FOLD], [3.7, 'qabd']]],
  last: ['sujud', 'tawarruk', [[0, 'sujud'], [.5, 'hands'], [1.05, 'back'], [1.45, 'swing'], [1.95, 'overT'], [2.3, 'tawarruk']]],
};
/** مسار أملس يمرّ بالوضعيات دون توقّف بينها. SH: هيئات الأصابع */
export function flow(keys, SH, poses = POSE) {
  const flat = (o) => { const r = []; for (const k of ['hips', 'hipsR', 'spine', 'neck']) r.push(...o[k]); for (const s of ['legR', 'legL']) { const l = o[s]; r.push(...l.a, ...l.f, ...l.u, ...l.k, l.t); } for (const s of ['R', 'L']) { const h = o[s]; r.push(...h.c, ...h.f, ...h.p, ...h.e, ...SH[h.s].flat()); } return r; };
  const P = keys.map(k => typeof k[1] === 'string' ? poses[k[1]] : k[1]), T = keys.map(k => k[0]), X = P.map(flat), n = T.length, D = X.map((x, i) => x.map((v, j) => { if (!i || i === n - 1) return 0; const a = (v - X[i - 1][j]) / (T[i] - T[i - 1]), b = (X[i + 1][j] - v) / (T[i + 1] - T[i]); return a * b <= 0 ? 0 : 2 * a * b / (a + b); }));
  const out = new Array(X[0].length), v3 = (i) => [out[i], out[i + 1], out[i + 2]];
  const at = (t) => {
    t = Math.min(T[n - 1], Math.max(0, t)); let i = 0; while (i < n - 2 && t >= T[i + 1]) i++; const h = T[i + 1] - T[i], k = (t - T[i]) / h, k2 = k * k, k3 = k2 * k, a = 2 * k3 - 3 * k2 + 1, b = k3 - 2 * k2 + k, c = 3 * k2 - 2 * k3, d = k3 - k2; for (let j = 0; j < out.length; j++) out[j] = a * X[i][j] + b * h * D[i][j] + c * X[i + 1][j] + d * h * D[i + 1][j];
    const leg = (i) => ({ a: v3(i), f: v3(i + 3), u: v3(i + 6), k: v3(i + 9), t: out[i + 12], fl: .062 }), hand = (i) => ({ c: v3(i), f: v3(i + 3), p: v3(i + 6), e: v3(i + 9), s: [0, 1, 2, 3, 4].map(q => out.slice(i + 12 + q * 4, i + 16 + q * 4)) });
    if (P[i].kn && P[i + 1].kn) { const h = onKnees(v3(0), out[3]); out[1] = h[1]; out[2] = h[2]; }
    return { first: 'L', hips: v3(0), hipsR: v3(3), spine: v3(6), neck: v3(9), legR: leg(12), legL: leg(25), R: hand(38), L: hand(70) };
  }; at.end = T[n - 1]; return at;
}

// ---------- الثوب المتحرك على كرت الشاشة ----------
const VAT = `uniform highp usampler2D tA, tB; uniform vec3 uA; uniform vec4 uB; vec3 vP, vN; float vA;
void vat1(highp usampler2D s, float f, out vec3 p, out vec3 n, out float a) { int i = int(f + .5) * NV + gl_VertexID; uvec2 q = texelFetch(s, ivec2(i % 1024, i / 1024), 0).xy; p = vec3(float(q.x & 16383u), float((q.x >> 14u) & 16383u), float((q.x >> 28u) | ((q.y & 1023u) << 4u))) / 16383. * vec3(2.2, 1.9, 2.6) + vec3(-1.1, -.05, -1.6); vec2 o = vec2(float((q.y >> 10u) & 255u), float((q.y >> 18u) & 255u)) / 127.5 - 1.; n = vec3(o, 1. - abs(o.x) - abs(o.y)); float t = max(-n.z, 0.); n.x += n.x >= 0. ? -t : t; n.y += n.y >= 0. ? -t : t; n = normalize(n); a = float(q.y >> 26u) / 126. + .5; }
void vat() { vec3 p, n; float a; vat1(tA, uA.x, vP, vN, vA); vat1(tA, uA.y, p, n, a); vP = mix(vP, p, uA.z); vN = mix(vN, n, uA.z); vA = mix(vA, a, uA.z); if (uB.w > .001) { vec3 p0, n0, p1, n1; float a0, a1; vat1(tB, uB.x, p0, n0, a0); vat1(tB, uB.y, p1, n1, a1); vP = mix(vP, mix(p0, p1, uB.z), uB.w); vN = mix(vN, mix(n0, n1, uB.z), uB.w); vA = mix(vA, mix(a0, a1, uB.z), uB.w); } }`;
class Robe {
  constructor(geo, nv, tex, color) {
    this.tex = tex; const U = this.U = { tA: { value: null }, tB: { value: null }, uA: { value: new THREE.Vector3() }, uB: { value: new THREE.Vector4() } }, m = clothMaterial(color, 'thobe'), base = m.onBeforeCompile;
    m.onBeforeCompile = (s) => { base(s); Object.assign(s.uniforms, U); s.vertexShader = s.vertexShader.replace('#include <common>', `#define NV ${nv}\n#include <common>\n${VAT}`).replace('#include <color_vertex>', 'vat(); vColor.rgb = vec3(vA);').replace('#include <beginnormal_vertex>', 'vec3 objectNormal = normalize(vN);').replace('#include <begin_vertex>', 'vec3 transformed = vP;'); }; m.customProgramCacheKey = () => 'clvat' + nv;
    const d = new THREE.MeshDepthMaterial(); d.onBeforeCompile = (s) => { Object.assign(s.uniforms, U); s.vertexShader = s.vertexShader.replace('#include <common>', `#define NV ${nv}\n#include <common>\n${VAT}`).replace('#include <begin_vertex>', 'vat(); vec3 transformed = vP;'); }; d.customProgramCacheKey = () => 'dpvat' + nv;
    const o = this.mesh = new THREE.Mesh(geo, m); o.customDepthMaterial = d; o.frustumCulled = false; o.castShadow = o.receiveShadow = true; o.visible = false;
  }
  at(name, t, out) { const c = this.tex.get(name); if (!c) return null; const T = c.t; let i = 0; while (i < T.length - 2 && t >= T[i + 1]) i++; const k = Math.min(1, Math.max(0, (t - T[i]) / (T[i + 1] - T[i]))); out.x = i; out.y = i + 1; out.z = k; return c.map; }
  set(name, t) { const m = this.at(name, t, this.U.uA.value); if (!m) return false; this.U.tA.value = m; this.U.tB.value ||= m; this.mesh.visible = true; return true; }
  /** يمزج من الشكل الحالي إلى ما بعده حتى لا يقفز القماش */
  from(name, t) { const m = this.at(name, t, this.U.uB.value); if (m) { this.U.tB.value = m; this.U.uB.value.w = 1; } }
  fade(dt) { const u = this.U.uB.value; if (u.w > 0) u.w = Math.max(0, u.w - dt / .4); }
}

// ---------- شبكة الحركات: من أي وضعية إلى أي وضعية ----------
const EDGE = [['stand', 'takbir', 'takbir', 0, 1.18], ['takbir', 'qabd', 'takbir', 1.18], ['qabd', 'ruku', 'ruku', 0], ['ruku', 'qabd', 'rise', 0], ['qabd', 'sujud', 'down', 0], ['sujud', 'jalsa', 'sit', 0], ['jalsa', 'sujud', 'again', 0], ['sujud', 'qabd', 'up', 0], ['jalsa', 'qabd', 'third', 0], ['sujud', 'tawarruk', 'last', 0]];
function route(a, b) {   // أقصر طريق؛ والحركة المعكوسة أبعد
  const D = { [a]: [0, null] }, Q = [a]; while (Q.length) { Q.sort((x, y) => D[x][0] - D[y][0]); const u = Q.shift(); if (u === b) break; for (const e of EDGE) for (const [x, y, dir, c] of [[e[0], e[1], 1, 1], [e[1], e[0], -1, 2.3]]) if (x === u && (!D[y] || D[y][0] > D[u][0] + c)) { D[y] = [D[u][0] + c, u, e, dir]; if (!Q.includes(y)) Q.push(y); } }
  const out = []; for (let n = b; D[n]?.[1]; n = D[n][1]) out.unshift({ to: n, clip: D[n][2][2], a: D[n][2][3], b: D[n][2][4] || null, dir: D[n][3] }); return out;
}
let FL = null; const lerp3 = (a, b, k) => a.map((x, i) => x + (b[i] - x) * k), RAISED = SHAPES.point.map((r, i) => (i ? r : [-.34, .02, .02, .02]));
export class Musalli {
  constructor(h, robe) { this.h = h; this.robe = robe; this.node = 'stand'; this.clip = 'takbir'; this.t = 0; this.e = null; this.q = []; this.wait = 0; this.ov = { pt: 0, up: 0, turn: 0 }; this.ot = { pt: 0, up: 0, turn: 0 }; h.root.add(robe.mesh); this.pend = null; }
  go(node, ov, delay = 0) { this.pend = { node, ov, wait: delay }; }
  /** فرغ من حركته واستقر */
  get idle() { return !this.pend && !this.e && !this.q.length; }
  start() { const { node, ov } = this.pend; this.pend = null; this.ot = ov; this.q = route(this.e ? this.e.to : this.node, node); if (!this.e) this.next(); }
  next() {
    const e = this.q.shift(); if (!e) return; const end = FL[e.clip].end; const c0 = this.clip, t0 = this.t; this.e = { ...e, stop: e.dir > 0 ? (e.b ?? end) : e.a }; this.clip = e.clip; this.t = e.dir > 0 ? e.a : e.b ?? end + .5;
    if (c0 !== e.clip || Math.abs(t0 - this.t) > .05) this.robe.from(c0, t0);
  }
  update(dt, T, low) {
    if (this.pend && (!this.lead || this.lead.idle) && (this.pend.wait -= dt) <= 0) this.start(); if (this.e && !this.robe.tex.has(this.clip)) { this.robe.want?.(this.clip); return; }   // الحركة لم تُفكّ بعد: ينتظر
    const n = this.q.length, sp = n ? 1.25 + n * .75 : 1;
    if (this.e) { const e = this.e; this.t += dt * sp * e.dir; if (e.dir > 0 ? this.t >= e.stop : this.t <= e.stop) { this.node = e.to; if (e.dir < 0 || e.b) this.t = e.stop; this.e = null; if (n) this.next(); } }
    else if (this.node !== 'takbir' && this.t >= FL[this.clip].end) this.t = Math.min(this.robe.T?.(this.clip) || FL[this.clip].T, this.t + dt);   // استقرار القماش بعد الحركة
    const o = this.ov, g = this.ot, still = !this.e, k = 1 - Math.exp(-dt * 3.4); for (const x in o) o[x] += ((still ? g[x] : 0) - o[x]) * k; this.robe.fade(dt); const ok = this.robe.set(this.clip, this.t); if (!ok) return;
    const p = FL[this.clip](this.t); if (o.turn) { p.neck[1] -= 1.12 * o.turn; p.neck[0] += .17 * Math.abs(o.turn); }
    if (o.pt > .002) { const R = p.R, S = SHAPES.point; R.c = lerp3(R.c, [R.c[0], R.c[1] + .014, R.c[2] - .012], o.pt); R.f = lerp3(R.f, [-.03, -.20, -1], o.pt); R.p = lerp3(R.p, [-.80, -.62, .10], o.pt); R.s = R.s.map((r, i) => r.map((v, j) => v + ((S[i][j] + (RAISED[i][j] - S[i][j]) * o.up) - v) * o.pt)); }
    void low; this.h.step(p, dt, T); this.robe.after?.();
  }
}

export const flows = () => { if (!FL) { FL = {}; for (const n in MOVE) { FL[n] = flow(MOVE[n][2], SHAPES); FL[n].T = FL[n].end + .8; } } return FL; };
const NODE = new Map([[P.stand, 'stand'], [P.takbir, 'takbir'], [P.qabd, 'qabd'], [P.itidal, 'qabd'], [P.ruku, 'ruku'], [P.sujud, 'sujud'], [P.jalsa, 'jalsa'], [P.tashahhud, 'jalsa'], [P.tawarruk, 'tawarruk'], [P.taslimR, 'jalsa'], [P.taslimL, 'jalsa'], [P.taslimTR, 'tawarruk'], [P.taslimTL, 'tawarruk']]);
const CAM = { stand: [[1.25, 1.66, -2.9], [.02, 1.02, -.05]], takbir: [[.95, 1.62, -2.5], [.02, 1.22, -.1]], qabd: [[1.05, 1.58, -2.45], [.02, 1.14, -.1]], ruku: [[2.55, 1.28, -1.75], [0, .74, -.28]], sujud: [[1.95, 1.02, -2.15], [0, .26, -.62]], feet: [[2.45, .66, .12], [0, .22, -.58]], jalsa: [[1.5, 1.02, -2.05], [0, .48, -.36]], tawarruk: [[1.65, .98, -1.95], [0, .42, -.36]], finger: [[.66, .66, -1.22], [.13, .27, -.50]], salam: [[.75, 1.06, -2.0], [0, .72, -.25]] };

// في صف النساء تقف الكاميرا أمامهن حتى لا تحجبها التي بجوارها
const CAMF = { takbir: [[.62, 1.58, -2.55], [.02, 1.22, -.1]], qabd: [[.62, 1.55, -2.45], [.02, 1.14, -.1]], ruku: [[1.0, 1.22, -2.75], [0, .72, -.34]], sujud: [[.72, 1.22, -2.9], [0, .20, -.62]], feet: [[-.72, 1.22, -2.9], [0, .20, -.62]], jalsa: [[.62, 1.12, -2.45], [0, .46, -.36]], tawarruk: [[.66, 1.08, -2.4], [0, .42, -.36]], salam: [[.42, 1.10, -2.15], [0, .72, -.25]] };
/** k: {cong: جماعة أو منفرد، eng, GL, buildMosque, ctl, low, prayer, who, Sister} */
export function salahScene(k) {
  const { eng, GL, ctl } = k, S = eng.scene, V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z); eng.studio(true);
  flows(); const fem = k.who === 'f' && !!GL.dress_fem, cong = k.cong !== false;
  const G = new THREE.Group(); G.position.z = 7.4; S.add(G); k.buildMosque(G); S.background = new THREE.Color(0x15110d); S.updateMatrixWorld(true);
  // ---------- المصلون ----------
  const who = [], C = (r, g, b) => new THREE.Color(r, g, b), T1 = C(1.22, 1.20, 1.18), T2 = C(1.02, .96, .92), T3 = C(1.38, 1.38, 1.36), T4 = C(.72, .64, .60), tex = new Map(); let geo = null, alive = true;
  let imam, sis = [];
  if (fem) {   // صف من النساء، والتي تؤمّهن وسط الصف لا تتقدّم عليهن
    sis = (cong ? [0, 1, 2] : [0]).map(i => new k.Sister(GL, S, i, k.low)); sis.forEach(x => who.push(new Musalli(x.h, x.robe))); imam = who[0]; const D = .90; if (cong) [[1, -D, 0, .985], [2, D, 0, 1.01], ...(k.low ? [] : [[2, -2 * D, 0, .97], [1, 2 * D, 0, 1.0]]), ...(k.low ? [-1, 0, 1] : [-1.5, -.5, .5, 1.5]).map((x, i) => [1 + (i + (k.low ? 1 : 0)) % 2, x * D, 1.56, .97 + (i * 37 % 5) * .012])].forEach(([i, x, z, sc]) => sis[i].echo(x, z, sc));
  } else {
  const mk = (g, o, x, z, sc = 1) => { const h = new Human(g, 'stand', cloneSkinned, { ...o, head: 'cap', moving: true }); h.thobe.removeFromParent(); h.root.position.set(x, 0, z); h.root.scale.setScalar(sc); h.root.visible = false; S.add(h.root); const m = new Musalli(h, new Robe(geo, k.cloth.nv, tex, o.robe)); m.robe.want = k.cloth.want; who.push(m); return m; };
  geo = new THREE.BufferGeometry(); { const c = k.cloth.head; geo.setAttribute('position', new THREE.BufferAttribute(c.pos, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(c.uv, 2)); geo.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(c.nv * 3).fill(73), 3, true)); geo.setAttribute('color_1', new THREE.BufferAttribute(c.flag, 4, true)); geo.setIndex(new THREE.BufferAttribute(c.index, 1)); for (const n of c.clips) if (FL[n.name]) FL[n.name].T = n.T; }
  imam = mk(GL.human, { robe: 0xffffff, tint: T1, shells: 6 }, 0, 0);
  const PP = [[0xf7f4ee, T2, 1.0], [0xe9e3d4, T3, .975], [0xffffff, T1, 1.015], [0xdfe5ea, T4, .985], [0xf3f0e8, T1, 1.01], [0xffffff, T2, .96], [0xefe9dc, T3, .99], [0xfafafa, T4, 1.0], [0xe6e0d0, T1, .97]];
  let n = 0; for (const [z, m] of !cong ? [] : k.low ? [[1.52, 5], [2.92, 4]] : [[1.52, 6], [2.92, 5], [4.32, 5]]) for (let i = 0; i < m; i++) { const [rb, tn, sc] = PP[n % PP.length]; mk(GL.human_row, { robe: rb, tint: tn, lite: true, hair: n % 5 === 3 ? 0x8d8780 : 0x33261e }, (i - (m - 1) / 2) * .66 + (n % 2 ? .012 : -.01), z + (n * 37 % 7 - 3) * .006, sc); n++; }
  for (const [name, pr] of k.cloth.clips) pr.then(c => { if (!alive) return; const m = new THREE.DataTexture(c.data, c.W, c.H, THREE.RGIntegerFormat, THREE.UnsignedIntType); m.internalFormat = 'RG32UI'; m.minFilter = m.magFilter = THREE.NearestFilter; m.generateMipmaps = false; m.unpackAlignment = 4; m.needsUpdate = true; tex.set(name, { map: m, t: c.t }); });
  }
  eng.trash.push(() => { alive = false; tex.forEach(c => c.map.dispose()); });
  // ---------- الإضاءة: تُلتقط من المسجد ثم تُستبدل مصابيحه الكثيرة بضوءين ----------
  S.environmentIntensity = .5; const pm = new THREE.PMREMGenerator(eng.renderer), rt = pm.fromScene(S, .02, .05, 60, { size: 256, position: V3(0, 1.5, .4) }); pm.dispose(); eng.trash.push(() => rt.dispose());
  const kill = []; G.traverse(o => { if (o.isSpotLight || o.isHemisphereLight || (o.isPointLight && o.intensity < 5)) kill.push(o); else if (o.isPointLight) o.intensity *= .30; }); kill.forEach(o => o.removeFromParent()); S.environment = rt.texture; S.environmentIntensity = 1.0;
  const sun = new THREE.DirectionalLight(0xffe2b8, 1.85); sun.position.set(2.6, 6.2, -4.6); sun.target.position.set(0, .6, .7); sun.castShadow = true; sun.shadow.mapSize.set(k.low ? 1536 : 2048, k.low ? 1536 : 2048); Object.assign(sun.shadow.camera, { left: -2.6, right: 2.6, top: 2.9, bottom: -2.6, near: .5, far: 15 }); sun.shadow.bias = -.0005; sun.shadow.normalBias = .022; sun.shadow.radius = 3; S.add(sun, sun.target); const fill = new THREE.DirectionalLight(0xdfe9ff, .26); fill.position.set(-4, 3.4, -3); S.add(fill);
  let T = 0, fr = 0, glow = 0; const lag = who.map((_, i) => (i ? .28 + (i * 53 % 9) * .05 : 0)); who.forEach((m, i) => { if (i) m.lead = imam; });   // المأموم لا يتحرك حتى يفرغ الإمام من حركته
  // ---------- الخطوات ----------
  const cam = (id) => () => { const [p, t] = fem && cong && CAMF[id] || CAM[id], q = V3(...p), g = V3(...t); if (innerWidth > innerHeight) q.lerp(g, .14); return [q, g]; }; let sj = 0;
  const steps = prayerSteps(k.prayer, fem, cong).map(s => {
    const node = NODE.get(s.pose) || 'stand', fin = s.pose === P.tashahhud || s.pose === P.tawarruk, turn = s.pose === P.taslimR || s.pose === P.taslimTR ? 1 : s.pose === P.taslimL || s.pose === P.taslimTL ? -1 : 0; if (node === 'sujud') sj++; const id = turn ? 'salam' : node === 'sujud' && sj % 2 === 0 ? 'feet' : node, first = node === 'sujud' && sj === 1;
    return { ...s, dur: cong && !turn && node !== 'takbir' && s.pose !== P.stand ? Math.max(s.dur, 8) : s.dur + (cong ? 1 : 0), hold: true, cam: cam(id), run: () => { who.forEach((m, i) => m.go(node, { pt: fin || turn ? 1 : 0, up: fin ? 1 : 0, turn }, lag[i] + (i && turn ? 1.1 : 0))); let shot = !s.finger; return (t) => { glow = first && t > 2.6 ? 1 : 0; if (!shot && t > 4.2) { shot = true; if (eng.mode === 'guided') eng.flyTo(...cam('finger')(), 1.6); } }; } };
  });
  eng.updaters.add((dt) => { const d = ctl.playing() ? dt * Math.min(ctl.speed(), 4) : 0; T += d; fr++; who.forEach((m, i) => { if (i && (i + fr) % 2) { m.acc = (m.acc || 0) + d; return; } m.update(d + (m.acc || 0), T + i * 1.7); m.acc = 0; if (!m.h.root.visible && m.robe.mesh.visible) m.h.root.visible = true; }); sis.forEach(x => x.sync()); const g = imam.h.glow; for (const x of ['hands', 'face', 'footR', 'footL']) g[x] += (glow - g[x]) * Math.min(1, dt * 3); imam.h.sync(T); });
  const hide = (h) => imam.h.root.traverse(o => { if (o.isMesh && (/^(Head|Cap|Khimar)/.test(o.name) || o.userData.shell)) o.visible = !h; }); let hid = false; eng.eyes = (c) => { if (!hid) { hide(true); hid = true; } c.position.copy(imam.h.rig.pt('head', [0, 1.715, -.135])); c.lookAt(imam.h.rig.pt('head', [0, 1.46, -.75])); }; eng.updaters.add(() => { if (hid && eng.mode !== 'eyes') { hide(false); hid = false; } });
  eng.fp.ground = () => 0; eng.fp.bounds = 8; eng.fp.center = V3(0, 0, 1); eng.fp.speed = 1.6; eng.fp.eye = 1.62; eng.camera.position.set(2.6, 2.1, -4.2); eng.orbit.target.set(0, 1, 0); return steps;
}
