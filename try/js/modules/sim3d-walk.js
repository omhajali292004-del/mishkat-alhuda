// =====================================================================
//  المشي والوقوف: حركة من تأليفنا، تُحسب من منحنيات زوايا المفاصل المعروفة في مشي الإنسان الهادئ
//  (ثني الورك والركبة والكاحل في دورة الخطوتين)، بلا أي ملف حركة خارجي.
// =====================================================================
const D = Math.PI / 180, TAU = Math.PI * 2;
// قيم عند كل عُشر من الدورة، تبدأ من لمس العقب للأرض (بالدرجات)
const HIP = [29, 26, 16.5, 6, -4.5, -11.5, -5, 14, 27, 31], KNEE = [4, 14, 12.5, 6.5, 5, 12, 37, 58, 49, 18], ANK = [1, -3, 2.5, 6, 8.5, 4, -15, -7, .5, 2.5];
/** منحنى دوري أملس يمر بالقيم (متسلسلة فورييه) */
function curve(v, H = 4) { const n = v.length, c = []; for (let h = 0; h <= H; h++) { let a = 0, b = 0; v.forEach((x, i) => { a += x * Math.cos(TAU * h * i / n); b += x * Math.sin(TAU * h * i / n); }); const k = (h ? 2 : 1) / n; c.push([a * k, b * k]); } return (u) => c.reduce((s, [a, b], h) => s + a * Math.cos(TAU * h * u) + b * Math.sin(TAU * h * u), 0); }
const hip = curve(HIP), knee = curve(KNEE), ank = curve(ANK), sin = Math.sin, cos = Math.cos;
const mul = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
const X = (d) => [sin(d * D / 2), 0, 0, cos(d * D / 2)], Y = (d) => [0, sin(d * D / 2), 0, cos(d * D / 2)], Z = (d) => [0, 0, sin(d * D / 2), cos(d * D / 2)];
const REST = X(-90), J = ['spine', 'neck', 'armL', 'armR', 'foreL', 'foreR', 'thighL', 'thighR', 'shinL', 'shinR', 'footL', 'footR'];
function build(n, fps, f) { const q = Object.fromEntries(J.map(j => [j, []])), hy = []; for (let i = 0; i < n; i++) { const o = f(i / n); for (const j of J) q[j].push(...mul(o[j], REST)); hy.push(o.hy || 0); } return { fps, n, rest: Object.fromEntries(J.map(j => [j, REST])), q, hy, height: 1.04 }; }
function step(u) {
  const o = {}; for (const [s, p] of [['R', u], ['L', u + .5]]) { const h = hip(p), k = Math.max(2, knee(p)), a = ank(p), sw = cos(TAU * (p - .5 + .02)), arm = 1 + 13.5 * sw, el = 17 + 7 * sw, sg = s === 'L' ? 1 : -1; o['thigh' + s] = X(-h); o['shin' + s] = X(k - h); o['foot' + s] = X(k - h - a); o['arm' + s] = mul(Z(sg * 5), X(-arm)); o['fore' + s] = mul(Z(sg * 1), X(-arm - el)); }
  const t = cos(TAU * (u - .48)); o.spine = mul(Y(4 * t), mul(Z(1.1 * sin(TAU * u)), X(2.6 + .6 * cos(TAU * 2 * u)))); o.neck = X(1.6); o.hy = -.024 - .017 * cos(TAU * 2 * (u - .06)); return o;
}
function rest(u) {
  const b = sin(TAU * u * 2), w = sin(TAU * u), o = {}; for (const [s, sg] of [['R', -1], ['L', 1]]) { const h = 1.5 + sg * .4 * w; o['thigh' + s] = X(-h); o['shin' + s] = X(1.6); o['foot' + s] = X(0); o['arm' + s] = mul(Z(sg * (6 + .4 * b)), X(-2 - .6 * w)); o['fore' + s] = mul(Z(sg * 2), X(-14 - .8 * b)); }
  o.spine = mul(Z(.5 * w), X(.6 + .5 * b)); o.neck = mul(Y(1.5 * w), X(1.2)); o.hy = -.006; return o;
}
export const MOTION = { walk1: build(32, 30, step), idle: build(120, 15, rest) };
