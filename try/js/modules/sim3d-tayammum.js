// =====================================================================
//  محاكاة التيمم: برّية رملية وقت الضحى، وشخص واقعي يضرب الصعيد ضربة واحدة،
//  فيتطاير الغبار وتبقى آثار كفيه في الرمل، ثم يمسح وجهه وكفيه.
// =====================================================================
import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { Human, track } from './sim3d-human.js';
import { NOISE } from './sim3d-fx.js';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp = THREE.MathUtils.clamp, lerp = THREE.MathUtils.lerp;
const ss = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const mirV = (v) => [-v[0], v[1], v[2]], mir = (h) => { const o = { ...h }; for (const k of ['c', 'w', 'f', 'p', 'e']) if (o[k]) o[k] = mirV(o[k]); return o; };
const H = (g, v) => g.pt('head', v), D = (g, v) => g.dir('head', v), osc = (t, w, a) => Math.sin(t * w) * a;

// ---------- الرمل ----------
const SUN = V3(-.62, .50, -.42).normalize();
const hsh = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
const vn = (x, y) => { const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g); return lerp(lerp(hsh(i, j), hsh(i + 1, j), u), lerp(hsh(i, j + 1), hsh(i + 1, j + 1), u), v); };
/** ارتفاع الكثبان: مستوٍ حول الشخص، وتعلو الكثبان بعيداً */
export function duneH(x, z) {
  const r = Math.hypot(x, z), far = ss(6, 42, r); let h = (vn(x * .55 + 9, z * .55) - .5) * .05 * ss(.9, 2.6, r) + (vn(x * .16, z * .16 + 4) - .5) * .55 * ss(2.5, 9, r);
  for (const [f, a, ox] of [[.018, 7, 3], [.034, 3.4, 11], [.071, 1.2, 23]]) { const n = vn(x * f + ox, z * f * .62 + ox * .7), rd = 1 - Math.abs(n * 2 - 1); h += rd * rd * a * far; }
  return h - far * 1.6;
}
function sand(S) {
  const NR = 150, NA = 132, P = [], I = []; for (let i = 0; i <= NR; i++) { const r = i === 0 ? 0 : .10 * (Math.exp(i / NR * 8.0) - 1) / (Math.exp(8 / NR) - 1) * .32; for (let a = 0; a < NA; a++) { const t = a / NA * Math.PI * 2, x = Math.cos(t) * r, z = Math.sin(t) * r; P.push(x, duneH(x, z), z); } }
  for (let i = 0; i < NR; i++) for (let a = 0; a < NA; a++) { const b = (a + 1) % NA, p = i * NA + a, q = i * NA + b, r = p + NA, s = q + NA; I.push(p, q, r, q, s, r); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals();
  const U = { uT: { value: 0 }, uPr: { value: [0, 0].map(() => new THREE.Vector4(0, 0, 0, 0)) }, tPr: { value: [null, null] } }, m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .93, metalness: 0 });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = (modelMatrix * vec4(position, 1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vW; uniform vec4 uPr[2]; uniform sampler2D tPr[2]; uniform float uT;\n${NOISE}
      float rip(vec2 p) { float w = fxF(p * .55) * 5.5 + fxN(p * 2.3) * 1.3; float a = p.x * 52. + p.y * 21. + w * 6.; float s = sin(a) * .5 + .5; return pow(s, 1.7) * (.45 + .55 * fxN(p * 1.7 + 4.)); }
      float grain(vec2 p) { return fxH(floor(p)); }
      vec4 prn(int i, vec2 p) { vec2 q = (p - uPr[i].xy) / .28 + .5; if (uPr[i].z < .01 || q.x < 0. || q.x > 1. || q.y < 0. || q.y > 1.) return vec4(.5, .5, 1., 0.); return i == 0 ? texture2D(tPr[0], q) : texture2D(tPr[1], q); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      float dst = length(vViewPosition), near = 1. - smoothstep(5., 22., dst); vec2 wp = vW.xz; float big = fxF(wp * .09), mid = fxF(wp * 1.1 + 7.);
      vec3 c1 = vec3(.60, .395, .225), c2 = vec3(.74, .53, .33); diffuseColor.rgb = mix(c1, c2, clamp(big * .7 + mid * .45, 0., 1.)); float r0 = rip(wp); float flat_ = smoothstep(.55, 1.15, length(wp - vec2(0., -.12)));
      diffuseColor.rgb *= 1. - .13 * (1. - r0) * near * flat_; float gr = grain(wp * 900.), gr2 = grain(wp * 420. + 3.); diffuseColor.rgb *= 1. + ((gr - .5) * .34 + (gr2 - .5) * .22) * (1. - smoothstep(.9, 3.2, dst));
      vec4 k0 = prn(0, wp), k1 = prn(1, wp); float pd = max(k0.a * uPr[0].z, k1.a * uPr[1].z); diffuseColor.rgb *= 1. - .30 * pd;`)
      .replace('#include <normal_fragment_maps>', `
      { float e = .0035; vec2 g = vec2(rip(wp + vec2(e, 0.)) - r0, rip(wp + vec2(0., e)) - r0) / e * .0105 * near * flat_; vec2 q = wp * 34.; float n0 = fxN(q); g += vec2(fxN(q + vec2(.2, 0.)) - n0, fxN(q + vec2(0., .2)) - n0) * .9 * near; vec2 u = wp * 260.; float m0 = fxN(u); g += vec2(fxN(u + vec2(.3, 0.)) - m0, fxN(u + vec2(0., .3)) - m0) * 1.1 * (1. - smoothstep(.8, 2.6, dst));
        g += (k0.xy * 2. - 1.) * -1.5 * uPr[0].z * step(.004, k0.a + abs(k0.x - .5)) + (k1.xy * 2. - 1.) * -1.5 * uPr[1].z * step(.004, k1.a + abs(k1.x - .5));
        normal = normalize(normal - (viewMatrix * vec4(g.x, 0., g.y, 0.)).xyz); }`)
      .replace('#include <opaque_fragment>', `{ float sp = step(.9965, gr) * pow(clamp(dot(normalize(vViewPosition), reflect(-normalize((viewMatrix * vec4(${SUN.x.toFixed(3)}, ${SUN.y.toFixed(3)}, ${SUN.z.toFixed(3)}, 0.)).xyz), normalize(normal + (vec3(fxH(floor(wp * 900.) + 1.), fxH(floor(wp * 900.) + 2.), fxH(floor(wp * 900.) + 5.)) - .5) * 1.3))), 0., 1.), 6.); outgoingLight += vec3(1., .9, .7) * sp * 1.6 * (1. - smoothstep(1., 4., dst)); }\n#include <opaque_fragment>`);
  };
  const o = new THREE.Mesh(g, m); o.receiveShadow = true; S.add(o); o.userData.U = U; return o;
}
/** أثر الكف: يُرسم من رؤوس اليد القريبة من الأرض فعلاً */
function handPrint(mesh, cx, cz, side) {
  const n = 192, c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, n, n); g.fillStyle = 'rgba(255,255,255,.5)'; const v = V3(), pos = mesh.geometry.attributes.position; mesh.skeleton.update();
  for (let i = 0; i < pos.count; i += 1) { if (pos.getX(i) * side < .3) continue; v.fromBufferAttribute(pos, i); mesh.applyBoneTransform(i, v); v.applyMatrix4(mesh.matrixWorld); if (v.y > .030) continue; const x = ((v.x - cx) / .28 + .5) * n, y = ((v.z - cz) / .28 + .5) * n; g.globalAlpha = clamp((.034 - v.y) / .02, .1, 1); g.beginPath(); g.arc(x, y, 3.1, 0, 7); g.fill(); }
  const b = document.createElement('canvas'); b.width = b.height = n; const h = b.getContext('2d', { willReadFrequently: true }); h.filter = 'blur(2.6px)'; h.drawImage(c, 0, 0); h.filter = 'none'; const a = h.getImageData(0, 0, n, n).data, H_ = (x, y) => a[(clamp(y, 0, n - 1) * n + clamp(x, 0, n - 1)) * 4] / 255, o = h.createImageData(n, n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const i = (y * n + x) * 4, dx = (H_(x - 1, y) - H_(x + 1, y)) * 2.2, dy = (H_(x, y - 1) - H_(x, y + 1)) * 2.2; o.data[i] = clamp(dx * .5 + .5, 0, 1) * 255; o.data[i + 1] = clamp(dy * .5 + .5, 0, 1) * 255; o.data[i + 2] = 255; o.data[i + 3] = Math.max(1, H_(x, y) * 255); }
  const T = new THREE.DataTexture(new Uint8Array(o.data.buffer.slice(0)), n, n, THREE.RGBAFormat); T.minFilter = T.magFilter = THREE.LinearFilter; T.needsUpdate = true; return T;
}
// ---------- الغبار ----------
let puffT = null;
class Dust {
  constructor(S, n = 110) {
    if (!puffT) { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'); for (let i = 0; i < 26; i++) { const x = 64 + (Math.random() - .5) * 56, y = 64 + (Math.random() - .5) * 56, r = 14 + Math.random() * 24, q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, 'rgba(255,255,255,.17)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(0, 0, 128, 128); } puffT = new THREE.CanvasTexture(c); }
    this.L = Array.from({ length: n }, () => { const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: puffT, color: 0xf3e2c4, transparent: true, depthWrite: false, opacity: 0 })); m.visible = false; m.renderOrder = 6; S.add(m); return { m, l: 0, L: 1, v: V3(), r0: .03, r1: .2, a: .4 }; }); this.i = 0;
  }
  puff(p, v, r0, r1, life, a) { const q = this.L[this.i = (this.i + 1) % this.L.length]; q.l = q.L = life; q.m.position.copy(p); q.v.copy(v); q.r0 = r0; q.r1 = r1; q.a = a; q.m.material.rotation = Math.random() * 6.28; q.m.visible = true; }
  update(dt) { for (const q of this.L) { if (q.l <= 0) continue; q.l -= dt; const k = 1 - q.l / q.L; q.v.multiplyScalar(Math.exp(-dt * 2.6)); q.v.y += dt * .05; q.m.position.addScaledVector(q.v, dt); const r = lerp(q.r0, q.r1, 1 - (1 - k) ** 2); q.m.scale.set(r, r, 1); q.m.material.opacity = q.a * (1 - k) ** 1.4 * ss(0, .08, k); if (q.l <= 0) q.m.visible = false; } }
}
// ---------- نباتات وحجارة ومتاع ----------
function props(S) {
  const rng = ((s) => () => (s = (s * 16807) % 2147483647) / 2147483647)(91), rm = new THREE.MeshStandardMaterial({ color: 0xa98a68, roughness: .95 });
  const rock = (x, z, r) => { const g0 = new THREE.IcosahedronGeometry(r, 7); g0.deleteAttribute('uv'); g0.deleteAttribute('normal'); const g = mergeVertices(g0, 1e-4), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const v = V3().fromBufferAttribute(p, i), n = v.clone().normalize(), k = 1 + (vn(n.x * 2.4 + x, n.y * 2.4 + z) - .5) * .7 + (vn(n.z * 6 + 3, n.x * 6 + z) - .5) * .30 + (vn(n.x * 19 + 3, n.y * 19 + n.z * 11) - .5) * .09; p.setXYZ(i, v.x * k * 1.25, v.y * k * .72, v.z * k); } g.computeVertexNormals(); const m = new THREE.Mesh(g, rm); m.position.set(x, duneH(x, z) + r * .12, z); m.rotation.y = rng() * 6; m.castShadow = m.receiveShadow = true; S.add(m); };
  rock(-1.55, -1.7, .17); rock(-1.86, -1.5, .09); rock(1.9, .9, .13); rock(2.6, -2.9, .28); rock(3.05, -2.7, .14); rock(-3.4, 2.2, .36); rock(-6.4, -5.2, .7);
  // شجيرات صحراوية يابسة
  const tw = new THREE.MeshStandardMaterial({ color: 0x8d7a4c, roughness: 1 }), leaf = new THREE.MeshStandardMaterial({ color: 0x8c8f58, roughness: 1, side: THREE.DoubleSide });
  const bush = (x, z, s) => { const P = [], I = [], add = (a, b, r) => { const d = b.clone().sub(a), t = V3(d.z, 0, -d.x).normalize().multiplyScalar(r), i = P.length / 3; P.push(...a.clone().add(t).toArray(), ...a.clone().sub(t).toArray(), ...b.toArray(), a.x, a.y + r, a.z); I.push(i, i + 1, i + 2, i, i + 3, i + 2, i + 1, i + 3, i + 2); };
    const LP = [], LI = []; for (let i = 0; i < 74; i++) { const a = rng() * 6.28, el = .35 + rng() * 1.1, L = s * (.35 + rng() * .65); let p = V3(Math.cos(a) * .03 * s, 0, Math.sin(a) * .03 * s), d = V3(Math.cos(a) * Math.cos(el), Math.sin(el), Math.sin(a) * Math.cos(el)); for (let k = 0; k < 3; k++) { const q = p.clone().addScaledVector(d, L / 3); add(p, q, .004 * s * (3 - k)); if (k) for (let l = 0; l < 3; l++) { const o = p.clone().lerp(q, rng()), e = V3(rng() - .5, rng() - .2, rng() - .5).normalize().multiplyScalar(.032 * s), j = LP.length / 3; LP.push(...o.toArray(), ...o.clone().add(e).toArray(), o.x + e.z * .5, o.y + e.y * .6, o.z - e.x * .5); LI.push(j, j + 1, j + 2); } p = q; d.add(V3((rng() - .5) * .7, (rng() - .35) * .5, (rng() - .5) * .7)).normalize(); } }
    for (const [pp, ii, mm] of [[P, I, tw], [LP, LI, leaf]]) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pp, 3)); g.setIndex(ii); g.computeVertexNormals(); const m = new THREE.Mesh(g, mm); m.position.set(x, duneH(x, z) - .02, z); m.castShadow = true; S.add(m); } };
  bush(-2.1, -2.35, .52); bush(2.55, 1.6, .6); bush(4.6, -5.4, .9); bush(-5.2, -3.1, .8); bush(-7.6, 5, 1); bush(6.8, 3.4, .9);
  // قارورة ماء فارغة ملقاة: علامة فقد الماء
  const b = new THREE.Mesh(new THREE.LatheGeometry([[0, 0], [.030, 0], [.034, .006], [.034, .05], [.031, .055], [.034, .06], [.034, .11], [.031, .115], [.034, .12], [.034, .15], [.026, .178], [.014, .196], [.013, .215]].map(p => new THREE.Vector2(...p)), 28), new THREE.MeshPhysicalMaterial({ color: 0xdfeef5, roughness: .08, transparent: true, opacity: .34, side: THREE.DoubleSide, envMapIntensity: 1.6 })), cp = new THREE.Mesh(new THREE.CylinderGeometry(.0155, .0155, .016, 20), new THREE.MeshStandardMaterial({ color: 0x2f7fc1, roughness: .4 }));
  b.rotation.set(Math.PI / 2 - .05, 0, 2.2); b.position.set(.72, .032, -.62); b.castShadow = true; cp.position.set(.86, .010, -.50); cp.castShadow = true; S.add(b, cp);
}

// ---------- الوضعيات ----------
const LR = { a: [.11, .075, .17], f: [0, -.35, 1], u: [0, -1, -.35], k: [.1, .3, -1] }, LL = { a: [-.11, .075, .17], f: [0, -.35, 1], u: [0, -1, -.35], k: [-.1, .3, -1] };
const TH = { c: [.135, .475, -.20], f: [-.14, -.22, -1], p: [0, -1, .22], s: 'soft', e: [1, -.4, .4] };
const KN = { hips: [0, .30, .14], hipsR: [0, 0, 0], spine: [-.10, 0, 0], neck: [-.20, 0, 0], legR: LR, legL: LL, R: TH, L: mir(TH), first: 'R' };
const UP = { c: [.140, .40, -.47], f: [-.05, -.30, -1], p: [0, -1, .30], s: 'open', e: [1, -.2, .4] };
const GR = { c: [.135, .006, -.545], f: [-.04, 0, -1], p: [0, -1, 0], s: 'open', e: [1, .1, .5] };
const LOW = { hips: [0, .315, .12], hipsR: [-.30, 0, 0], spine: [-1.22, 0, 0], neck: [-.02, 0, 0] };
const nearFace = (g, s, t) => ({ c: H(g, [s * .048, 1.585 + osc(t, 9, .002), -.262]), f: D(g, [-s * .55, .62, -.45]), p: D(g, [-s * .25, .55, .80]), s: 'soft', e: [s, -.8, .2] });
const clap = (g, s, t) => { const o = .055 * (.5 + .5 * Math.cos(t * 11)); return { c: [s * (.004 + o), .70, -.34], f: [-s * .10, .52, -.85], p: [-s, 0, 0], s: 'flat', e: [s, -.7, .3] }; };
const faceAt = (g, s, k) => { const y = lerp(1.752, 1.612, k), x = lerp(.034, .060, ss(.25, .8, k)) - .022 * ss(.8, 1, k), z = lerp(-.160, -.136, ss(.2, .75, k)) - .004; return { c: H(g, [s * x, y, z]), f: D(g, [-s * .34, 1, lerp(.24, .02, k)]), p: D(g, [-s * lerp(.18, .66, ss(.2, .8, k)), lerp(-.12, .14, k), 1]), s: 'soft', e: [s, -.75, .15] }; };
// ظاهر الكف: يد مبسوطة وباطن الأخرى يمرّ على ظهرها إلى الرسغ
const held = (g, s) => ({ c: [s * .030, .610, -.375], f: [-s * .62, .02, -.80], p: [0, -1, .04], s: 'flat', e: [s, -.7, .35] });
const over = (g, s, k) => { const o = s > 0 ? 'R' : 'L', c = g.pt('hand' + o, [0, 0, 0]), f = g.dir('hand' + o, g.H[o].f.toArray()), n = g.dir('hand' + o, g.H[o].pn.toArray()).negate(), w = g.p['hand' + o]; c.copy(w).addScaledVector(f, lerp(.165, -.012, k)).addScaledVector(n, .019); return { c, f: f.clone().cross(n).multiplyScalar(s).addScaledVector(f, .25), p: n.clone().negate(), s: 'soft', e: [-s, -.55, .3] }; };
const K2 = (s, k) => { const w = s > 0 ? 'R' : 'L', o = s > 0 ? 'L' : 'R'; return { [w]: (g) => held(g, s), [o]: (g) => over(g, s, k), first: w }; };
const KEYS = {
  when: [[0, KN], [6, { ...KN, neck: [-.16, 0, 0] }]],
  strike: [[0, KN], [1.5, { ...KN, neck: [-.24, 0, 0] }], [2.5, { hipsR: [-.18, 0, 0], spine: [-.86, 0, 0], neck: [-.04, 0, 0], R: UP, L: mir(UP) }], [2.75, { R: { ...UP, c: [.140, .44, -.45] }, L: mir({ ...UP, c: [.140, .44, -.45] }) }], [3.08, { ...LOW, R: GR, L: mir(GR) }], [4.3, { R: GR, L: mir(GR) }], [5.6, { hipsR: [0, 0, 0], hips: KN.hips, spine: [-.34, 0, 0], neck: [-.26, 0, 0], R: { c: [.10, .64, -.36], f: [-.35, .35, -.9], p: [-.3, .85, .42], s: 'soft', e: [1, -.7, .3] }, L: mir({ c: [.10, .64, -.36], f: [-.35, .35, -.9], p: [-.3, .85, .42], s: 'soft', e: [1, -.7, .3] }) }]],
  blow: [[0, { ...KN, spine: [-.34, 0, 0], neck: [-.26, 0, 0], R: { c: [.10, .64, -.36], f: [-.35, .35, -.9], p: [-.3, .85, .42], s: 'soft', e: [1, -.7, .3] }, L: mir({ c: [.10, .64, -.36], f: [-.35, .35, -.9], p: [-.3, .85, .42], s: 'soft', e: [1, -.7, .3] }) }], [1.0, { spine: [-.30, 0, 0], neck: [-.34, 0, 0], R: (g, t) => nearFace(g, 1, t), L: (g, t) => nearFace(g, -1, t) }], [2.6, { neck: [-.40, 0, 0], R: (g, t) => nearFace(g, 1, t), L: (g, t) => nearFace(g, -1, t) }], [3.4, { spine: [-.26, 0, 0], neck: [-.24, 0, 0], R: (g, t) => clap(g, 1, t), L: (g, t) => clap(g, -1, t) }], [4.8, { R: (g, t) => clap(g, 1, t), L: (g, t) => clap(g, -1, t) }]],
  face: [[0, { ...KN, spine: [-.26, 0, 0], neck: [-.24, 0, 0], R: (g) => ({ ...faceAt(g, 1, 0), c: H(g, [.06, 1.70, -.26]) }), L: (g) => ({ ...faceAt(g, -1, 0), c: H(g, [-.06, 1.70, -.26]) }) }], [.9, { neck: [-.28, 0, 0], R: (g) => faceAt(g, 1, 0), L: (g) => faceAt(g, -1, 0) }], [2.1, { R: (g) => faceAt(g, 1, .5), L: (g) => faceAt(g, -1, .5) }], [3.3, { neck: [-.32, 0, 0], R: (g) => faceAt(g, 1, 1), L: (g) => faceAt(g, -1, 1) }], [3.7, { R: (g) => faceAt(g, 1, 1), L: (g) => faceAt(g, -1, 1) }]],
  hands: [[0, { ...KN, spine: [-.30, 0, 0], neck: [-.34, 0, 0], ...K2(1, 0) }], [1.0, K2(1, 0)], [2.7, K2(1, 1)], [3.0, K2(1, 1)], [4.0, K2(-1, 0)], [4.3, K2(-1, 0)], [6.0, K2(-1, 1)], [6.4, K2(-1, 1)]],
  done: [[0, KN], [8, { ...KN, spine: [-.06, 0, 0], neck: [-.06, 0, 0] }]],
};
export const TAYAMMUM = [
  { id: 'when', t: 'متى يُشرع التيمم؟', d: 'إذا لم يجد الماء، أو تضرّر باستعماله لمرض أو برد شديد، فإنه ينوي بقلبه ويتيمم بصعيد طاهر بدل الوضوء والغسل.', dur: 6 },
  { id: 'strike', t: 'التسمية وضرب الصعيد', d: 'يسمّي الله، ثم يضرب الأرض الطاهرة بباطن كفيه ضربة واحدة، مفرّج الأصابع.', say: 'بِسْمِ اللَّهِ', dur: 6, note: 'الصعيد: وجه الأرض من تراب ورمل ونحوهما. وضربة واحدة تكفي للوجه والكفين.' },
  { id: 'blow', t: 'نفخ الكفين', d: 'ينفخ في كفيه أو ينفضهما، ليخفّ ما علق بهما من الغبار.', dur: 5 },
  { id: 'face', reg: 'face', t: 'مسح الوجه', d: 'يمسح وجهه كله بباطن كفيه مرة واحدة، مع ظاهر لحيته.', dur: 4 },
  { id: 'hands', reg: 'hands', t: 'مسح الكفين', d: 'يمسح ظاهر كفه اليمنى بباطن اليسرى، ثم ظاهر اليسرى بباطن اليمنى، إلى الرسغين.', dur: 6.8, note: 'هكذا علّم النبي ﷺ عمّار بن ياسر رضي الله عنهما (متفق عليه)، ولا يُمسح الذراعان.' },
  { id: 'done', t: 'تمام التيمم', d: 'تمّ التيمم، فيصلي به كما يصلي بالوضوء، ثم يأتي بالذكر الوارد بعد الوضوء.', say: 'أَشْهَدُ أَنْ لَا إِلَهَ إِلَّا اللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ، وَأَشْهَدُ أَنَّ مُحَمَّدًا عَبْدُهُ وَرَسُولُهُ', dur: 8, note: 'يبطل التيمم بما يبطل به الوضوء، وبوجود الماء، وبزوال العذر المانع من استعماله.' },
];
const CAM = {
  when: [[1.75, 1.05, -2.25], [0, .60, -.10]], strike: [[1.30, .62, -1.72], [0, .32, -.38]], blow: [[.86, .98, -1.36], [0, .74, -.22]], face: [[.62, 1.02, -1.36], [0, .80, -.12]], hands: [[.42, 1.06, -1.18], [0, .62, -.34]], done: [[1.75, 1.05, -2.25], [0, .60, -.10]],
};
/** k: {eng, GL, skyDome, ctl} */
export function tayammumScene(k) {
  const { eng, GL, ctl } = k, S = eng.scene; eng.studio(true);
  const sky = k.skyDome(S, '#2b6fbd', '#f3d9ac', 900, '#86b8e4', { sun: SUN.clone().multiplyScalar(100).toArray(), glow: 0xffd9a0, clouds: .42 }); S.background = new THREE.Color(0xe9d6b6); S.fog = new THREE.Fog(0xe6cfa9, 40, 330);
  const gd = sand(S); props(S);
  const me = new Human(GL.human, 'kneel', cloneSkinned, { shells: k.low ? 6 : 9 }); S.add(me.root); me.root.visible = false;
  const pm = new THREE.PMREMGenerator(eng.renderer); S.environmentIntensity = .5; const rt = pm.fromScene(S, .02, .05, 1200, { size: 256, position: V3(0, .9, -.2) }); pm.dispose(); S.environment = rt.texture; S.environmentIntensity = .92; eng.trash.push(() => rt.dispose()); me.root.visible = true;
  const sun = new THREE.DirectionalLight(0xffe2b4, 3.6); sun.position.copy(SUN).multiplyScalar(5).add(V3(0, .4, -.2)); sun.target.position.set(0, .4, -.2); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -1.7, right: 1.7, top: 1.7, bottom: -1.7, near: .5, far: 11 }); sun.shadow.bias = -.0004; sun.shadow.normalBias = .008; sun.shadow.radius = 2.4; S.add(sun, sun.target);
  const dust = new Dust(S), U = gd.userData.U, rnd = (a) => (Math.random() - .5) * 2 * a, tmp = V3(), v = V3(); let arms = null; me.root.traverse(o => { if (o.name === 'Arms') arms = o; }); let trk = null, st = 0, T = 0, cur = null, hitDone = false, acc = 0;
  const palmC = (s) => V3().copy(me.rig.H[s].c).applyQuaternion(me.rig.q['hand' + s]).add(me.rig.p['hand' + s]);
  const strike = () => { hitDone = true; me.root.updateMatrixWorld(true); [['R', 1], ['L', -1]].forEach(([s, sg], i) => { const c = palmC(s); U.tPr.value[i]?.dispose?.(); U.tPr.value[i] = handPrint(arms, c.x, c.z - .012, sg); U.uPr.value[i].set(c.x, c.z - .012, 1, 0); for (let j = 0; j < 30; j++) { const a = Math.random() * 6.28, q = .25 + Math.random() * .85; dust.puff(tmp.set(c.x + Math.cos(a) * .06, .012, c.z - .02 + Math.sin(a) * .09), v.set(Math.cos(a) * q * .55, .06 + Math.random() * .24, Math.sin(a) * q * .55), .06, .20 + Math.random() * .30, .9 + Math.random() * 1.5, .34 + Math.random() * .3); } }); navigator.vibrate?.(12); };
  const blank = new THREE.DataTexture(new Uint8Array([128, 128, 255, 0]), 1, 1); blank.needsUpdate = true; U.tPr.value = [blank, blank]; eng.trash.push(() => { sky.geometry.dispose(); });
  const steps = TAYAMMUM.map((w, i) => ({ ...w, hold: true, cam: () => { const [p, t] = CAM[w.id], q = V3(...p), g = V3(...t); if (innerWidth > innerHeight) q.lerp(g, .2); return [q, g]; }, run: () => {
    trk = track(KEYS[w.id], KN); cur = w; me.ease(); st = 0; hitDone = i > 1; acc = 0; me.U.uD.value.set(i > 1 && i < 5 ? .8 : i === 5 ? .22 : 0, i > 3 ? .22 : 0); for (const r in me.glow) me.glow[r] = 0; if (i < 2) { U.uPr.value[0].z = U.uPr.value[1].z = 0; } else if (!U.uPr.value[0].z) { const t0 = track(KEYS.strike, KN); me.pose(t0(3.6)); strike(); dust.L.forEach(q => { q.l = 0; q.m.visible = false; }); }
    return (t) => { st = t; if (w.reg) me.glow[w.reg] = 1 - ss(1.4, 3, t);
      if (w.id === 'strike') { if (!hitDone && t > 3.05) strike(); me.U.uD.value.x = ss(3.0, 3.3, t); }
      if (w.id === 'blow') me.U.uD.value.x = lerp(1, .55, ss(1, 4.6, t)); if (w.id === 'face') me.U.uD.value.y = .26 * ss(.8, 3.4, t); };
  } }));
  eng.updaters.add((dt) => { const d = ctl.playing() ? dt * Math.min(ctl.speed(), 4) : 0; if (!trk) return; T += d; me.step(trk(st), dt, T); me.sync(T); acc += d;
    if (cur.id === 'blow') { while (acc > .03) { acc -= .03; if (st > 1.15 && st < 2.7 && Math.random() < .8) { const c = palmC(Math.random() < .5 ? 'R' : 'L'); dust.puff(c.add(V3(rnd(.03), .012, rnd(.03))), v.copy(me.rig.dir('head', [0, -.25, -1])).multiplyScalar(.5 + Math.random() * .5).add(V3(rnd(.08), .05, rnd(.08))), .03, .14 + Math.random() * .14, .8 + Math.random() * .6, .15); } if (st > 3.5 && st < 4.9 && Math.cos(st * 11) < -.8) dust.puff(tmp.set(rnd(.01), .70 + rnd(.04), -.35 + rnd(.05)), v.set(rnd(.3), .02 + Math.random() * .1, rnd(.3)), .03, .12 + Math.random() * .12, .7, .15); } }
    dust.update(d || 1e-5); });
  const hide = (h) => me.root.traverse(o => { if (o.isMesh && (/^(Head|Cap)/.test(o.name) || o.userData.shell)) o.visible = !h; }); let hid = false; eng.eyes = (c) => { if (!hid) { hide(true); hid = true; } c.position.copy(me.rig.pt('head', [0, 1.715, -.135])); c.lookAt(me.rig.pt('head', [0, 1.42, -.60])); }; eng.updaters.add(() => { if (hid && eng.mode !== 'eyes') { hide(false); hid = false; } });
  eng.fp.ground = duneH; eng.fp.bounds = 26; eng.fp.center = V3(0, 0, 0); eng.fp.speed = 1.8; eng.fp.eye = 1.6; eng.camera.position.set(2.4, 1.5, -3); eng.orbit.target.set(0, .6, 0); return steps;
}
