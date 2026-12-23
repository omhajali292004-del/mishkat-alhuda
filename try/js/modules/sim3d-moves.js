// =====================================================================
//  مشغّل الحركات المخبوزة: مواضع اليدين والأصابع حُلّت مسبقاً على الجسم نفسه
//  حتى تلامس العضو ولا تدخل فيه (tools/human/moves).
// =====================================================================
const PS = 1 / 16000, AS = 1 / 10000, mod = (a, n) => ((a % n) + n) % n;
const mv = (v) => [-v[0], v[1], v[2]], leg = (l) => ({ a: l.slice(0, 3), f: l.slice(3, 6), k: l.slice(6, 9), u: l.slice(9, 12), t: l[12] }), mleg = (l) => ({ a: mv(l.a), f: mv(l.f), k: mv(l.k), u: mv(l.u), t: l.t });
const mirHand = (h) => ({ w: mv(h.w), q: [h.q[0], -h.q[1], -h.q[2], h.q[3]], e: mv(h.e), s: h.s });
// منحنى أملس يمرّ بالعينات
const cr = (a, b, c, d, t) => b + .5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));

export class Clip {
  constructor(m, D) { this.m = m; this.d = m.d; this.on = m.on; const s = m.sym ? 1 : 2; this.np = 12 + 6 * s; this.na = 24 * s; this.P = D.subarray(m.o, m.o + m.n * this.np); this.A = D.subarray(m.a, m.a + m.n * this.na); this.lR = leg(m.legR); this.lL = leg(m.legL); }
  _s(D, w, s, i, t, o) { const n = this.m.n, c = this.m.cyc, f = (k) => (c ? mod(k, n) : Math.max(0, Math.min(n - 1, k))) * w, a = f(i - 1), b = f(i), e = f(i + 1), g = f(i + 2); for (let k = 0; k < w; k++) o[k] = cr(D[a + k], D[b + k], D[e + k], D[g + k], t) * s; return o; }
  /** الوضعية عند الزمن t. mir: يعكس اليمين واليسار */
  at(t, mir = false) {
    const m = this.m, x = m.cyc ? mod(t, m.d) / m.d * m.n : Math.max(0, Math.min(1, t / m.d)) * (m.n - 1), i = Math.min(Math.floor(x), m.n - 1), f = x - i, p = this._s(this.P, this.np, PS, i, f, this._p ||= []), a = this._s(this.A, this.na, AS, i, f, this._a ||= []);
    const hand = (k) => { const j = 12 + k * 6, h = k * 24, q = a.slice(h, h + 4), l = Math.hypot(...q) || 1, s = []; for (let r = 0; r < 5; r++) s.push(a.slice(h + 4 + r * 4, h + 8 + r * 4)); return { w: p.slice(j, j + 3), e: p.slice(j + 3, j + 6), q: q.map(v => v / l), s }; };
    let R = hand(0), L = m.sym ? mirHand(R) : hand(1); const o = { hips: p.slice(0, 3), hipsR: p.slice(3, 6), spine: p.slice(6, 9), neck: p.slice(9, 12), legR: this.lR, legL: this.lL, first: 'R' };
    if (mir) { [R, L] = [mirHand(L), mirHand(R)]; o.hips = mv(o.hips); for (const k of ['hipsR', 'spine', 'neck']) o[k] = [o[k][0], -o[k][1], -o[k][2]]; o.legR = mleg(this.lL); o.legL = mleg(this.lR); }
    o.R = R; o.L = L; return o;
  }
  /** هل يؤخذ الماء عند الزمن t؟ */
  water(t) { const u = this.m.cyc ? mod(t, this.d) : t; return this.on.some(([a, b]) => u >= a && u < b); }
}
export function readMoves(buf) { const n = new DataView(buf).getUint32(0, true), M = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))), D = new Int16Array(buf, 4 + n), o = {}; for (const k in M) o[k] = new Clip(M[k], D); return o; }
