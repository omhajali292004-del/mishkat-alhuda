// =====================================================================
//  محاكاة الوضوء: مَيضأة رخامية بإضاءة مخبوزة، وشخص واقعي يغسل كل عضو بماء جارٍ،
//  والبلل يظهر على الموضع المغسول بقدر ما بلغه الغسل.
// =====================================================================
import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { Human, track } from './sim3d-human.js';
import { arNum } from '../core/util.js';

const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp = THREE.MathUtils.clamp, lerp = THREE.MathUtils.lerp;
const ss = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const mirV = (v) => [-v[0], v[1], v[2]], mir = (h) => { const o = { ...h }; for (const k of ['c', 'w', 'f', 'p', 'e']) if (o[k]) o[k] = mirV(o[k]); return o; };
export const OUT = V3(0, .992, -.64), WATER_Y = -.108;   // فوهة الصنبور وسطح القناة

// ---------------------------------------------------------------------
//  الماء: خيط الصنبور، وما ينساب من الأعضاء، والرذاذ، وسطح القناة، وصوته
// ---------------------------------------------------------------------
const STREAM_V = `varying vec3 vN, vV; varying float vH; uniform float uT, uL, uR0;
void main() { vec3 p = position; float h = -p.y; float r = mix(1., .70, smoothstep(0., 1., h)); float a = atan(p.z, p.x);
  float w = sin(h * uL * 62. - uT * 38. + a * 2.) * .10 + sin(h * uL * 27. - uT * 23. + a) * .07; p.xz *= r * (1. + w * smoothstep(.02, .5, h));
  p.x += sin(h * uL * 15. - uT * 8.) * .16 * h; p.z += cos(h * uL * 12. - uT * 7.) * .12 * h;
  vec4 mv = modelViewMatrix * vec4(p, 1.); vN = normalize(normalMatrix * vec3(normal.x, 0., normal.z)); vV = -mv.xyz; vH = h; gl_Position = projectionMatrix * mv; }`;
const STREAM_F = `varying vec3 vN, vV; varying float vH; uniform float uT, uL, uA; uniform vec3 uK;
void main() { vec3 V = normalize(vV); float n = sin(vH * uL * 130. - uT * 62. + vN.x * 5.) * .5 + .5; vec3 N = normalize(vN + vec3((n - .5) * .7, (n - .5) * .25, 0.));
  float nv = abs(dot(N, V)), f = pow(1. - nv, 1.8); vec3 R = reflect(-V, N); float s = pow(max(dot(R, normalize(vec3(-.35, .75, .55))), 0.), 26.) + .7 * pow(max(dot(R, normalize(vec3(.5, .6, .6))), 0.), 40.);
  vec3 c = mix(vec3(.42, .54, .58), vec3(1.05, 1.08, 1.1), f) * uK + s * 2.2; float a = .30 + f * .62 + s * .9 + n * .14; gl_FragColor = vec4(c, clamp(a, 0., .94) * uA);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
class Stream {
  constructor(S, r) {
    this.r = r; this.a = 0; const g = new THREE.CylinderGeometry(1, 1, 1, 12, 22, true).translate(0, -.5, 0);
    this.U = { uT: { value: 0 }, uL: { value: .3 }, uA: { value: 1 }, uR0: { value: r }, uK: { value: new THREE.Color(1, 1, 1) } };
    this.m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: this.U, vertexShader: STREAM_V, fragmentShader: STREAM_F, transparent: true, depthWrite: false })); this.m.renderOrder = 4; this.m.frustumCulled = false; S.add(this.m);
  }
  set(p, y1, a, t) { this.m.visible = a > .02 && p.y - y1 > .004; if (!this.m.visible) return; const L = p.y - y1; this.m.position.copy(p); this.m.scale.set(this.r * (.55 + .45 * a), L, this.r * (.55 + .45 * a)); this.U.uL.value = L; this.U.uT.value = t; this.U.uA.value = a; }
}
export class Drops {   // قطرات بفيزياء بسيطة
  constructor(S, n = 200, col = 0xe8f4f6) {
    this.n = n; this.i = 0; const g = new THREE.IcosahedronGeometry(1, 1), m = new THREE.MeshStandardMaterial({ color: col, roughness: .04, metalness: 0, transparent: true, opacity: .72, envMapIntensity: 1.6 });
    this.m = new THREE.InstancedMesh(g, m, n); this.m.frustumCulled = false; this.m.renderOrder = 5; this.m.castShadow = false; S.add(this.m); this.p = Array.from({ length: n }, () => ({ l: 0, p: V3(), v: V3(), r: 0, y: WATER_Y })); this.M = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.s = V3(); this.up = V3(0, 1, 0); this.d = V3();
    for (let i = 0; i < n; i++) this.m.setMatrixAt(i, this.M.makeScale(0, 0, 0));
  }
  add(p, v, r, y = WATER_Y) { const q = this.p[this.i = (this.i + 1) % this.n]; q.l = 1.4; q.p.copy(p); q.v.copy(v); q.r = r; q.y = y; }
  update(dt, onHit) {
    for (let i = 0; i < this.n; i++) { const q = this.p[i]; if (q.l <= 0) { if (q.r) { q.r = 0; this.m.setMatrixAt(i, this.M.makeScale(0, 0, 0)); } continue; }
      q.l -= dt; q.v.y -= 9.8 * dt; q.p.addScaledVector(q.v, dt); if (q.p.y < q.y) { onHit?.(q); q.l = 0; continue; }
      const sp = q.v.length(), st = 1 + Math.min(1.8, sp * .42); this.d.copy(q.v).multiplyScalar(1 / Math.max(sp, 1e-4)); this.q.setFromUnitVectors(this.up, this.d); this.s.set(q.r / Math.sqrt(st), q.r * st, q.r / Math.sqrt(st)); this.m.setMatrixAt(i, this.M.compose(q.p, this.q, this.s)); }
    this.m.instanceMatrix.needsUpdate = true;
  }
}
class Channel {   // سطح ماء القناة
  constructor(S) {
    this.i = 0; this.U = { uT: { value: 0 }, uR: { value: Array.from({ length: 10 }, () => new THREE.Vector4(0, 0, 99, 0)) } };
    const m = this.mat = new THREE.MeshStandardMaterial({ color: 0x5f8f90, roughness: .05, metalness: 0, transparent: true, opacity: .52 });
    m.onBeforeCompile = (s) => { Object.assign(s.uniforms, this.U); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = (modelMatrix * vec4(position, 1.)).xyz;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vW; uniform float uT; uniform vec4 uR[10];').replace('#include <normal_fragment_maps>', `
        { vec2 g = vec2(sin(vW.x * 23. + uT * 1.7 + vW.z * 9.) + sin(vW.x * 51. - uT * 2.6 + vW.z * 31.) * .6, cos(vW.z * 41. - uT * 2.1 + vW.x * 13.) + sin(vW.z * 67. + uT * 3.1) * .5) * .035;
          for (int i = 0; i < 10; i++) { vec2 d = vW.xz - uR[i].xy; float l = length(d), a = uR[i].z; float w = cos((l - a * .42) * 150.) * exp(-abs(l - a * .42) * 34.) * exp(-a * 2.3) * uR[i].w; g += d / max(l, .004) * w; }
          normal = normalize(normal + (viewMatrix * vec4(g.x, 0., g.y, 0.)).xyz); }`); };
    this.m = new THREE.Mesh(new THREE.PlaneGeometry(9.2, .36, 1, 1).rotateX(-Math.PI / 2), m); this.m.position.set(0, WATER_Y, -.57); this.m.renderOrder = 2; S.add(this.m);
  }
  ring(x, z, k = 1) { const r = this.U.uR.value[this.i = (this.i + 1) % 10]; r.set(x, z, 0, k); }
  update(dt, t) { this.U.uT.value = t; for (const r of this.U.uR.value) r.z += dt; }
}
class Sound {   // خرير الماء: ضجيج مرشّح يتغيّر مع موضع سقوط الماء
  constructor(get) { this.get = get; }
  start() {
    if (this.c || !(window.AudioContext || window.webkitAudioContext)) return; const c = this.c = new (window.AudioContext || window.webkitAudioContext)(), n = c.sampleRate * 3, b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0); let l = 0; for (let i = 0; i < n; i++) { const w = Math.random() * 2 - 1; l = l * .93 + w * .07; d[i] = w * .45 + l * 2.2; } for (let i = 0; i < 4000; i++) { const k = i / 4000; d[i] = d[i] * k + d[n - 4000 + i] * (1 - k); }
    const s = c.createBufferSource(); s.buffer = b; s.loop = true; const f1 = this.f = c.createBiquadFilter(); f1.type = 'bandpass'; f1.frequency.value = 1500; f1.Q.value = .55; const f2 = c.createBiquadFilter(); f2.type = 'highpass'; f2.frequency.value = 340; const g = this.g = c.createGain(); g.gain.value = 0; const lf = c.createOscillator(), lg = c.createGain(); lf.frequency.value = 6.3; lg.gain.value = 260; lf.connect(lg).connect(f1.frequency); lf.start(); s.connect(f1).connect(f2).connect(g).connect(c.destination); s.start();
  }
  update(on, y) { if (!this.c) return; const v = this.get() ? on * (.055 + .05 * ss(.9, 0, y)) : 0; this.g.gain.setTargetAtTime(v, this.c.currentTime, .12); this.f.frequency.setTargetAtTime(1150 + 900 * clamp(y, 0, 1), this.c.currentTime, .15); }
  stop() { this.c?.close().catch(() => {}); this.c = null; }
}

// ---------------------------------------------------------------------
//  وضعيات الوضوء
// ---------------------------------------------------------------------
const LR = { a: [.17, .08, -.36], f: [.12, 0, -1], k: [.12, 1, -.6] }, LL = { a: [-.17, .08, -.36], f: [-.12, 0, -1], k: [-.12, 1, -.6] };
const KNEE = { c: [.175, .665, -.25], f: [-.10, -.16, -1], p: [0, -1, .16], s: 'soft', e: [1, -.25, .5] };
const SIT = { hips: [0, .53, .1], hipsR: [0, 0, 0], spine: [-.22, 0, 0], neck: [-.22, 0, 0], legR: LR, legL: LL, R: KNEE, L: mir(KNEE), first: 'R' };
const LEAN = { spine: [-.56, 0, 0], neck: [-.20, 0, 0] };
const osc = (t, w, a) => Math.sin(t * w) * a;
// كفّان متجاورتان تحت الماء
const under = (g, t, s, lift = 0) => ({ c: [s * .046, .80 + lift + osc(t, 7, .004), -.632], f: [-s * .30, .04, -1], p: [-s * .30, 1, .05], s: 'cup', e: [s * .9, -1, .3] });
// دلك الكف بالكف: اليسرى مبسوطة لأعلى واليمنى فوقها
const rubL = (g, t) => ({ c: [-.012, .79, -.60], f: [.80, .10, -.62], p: [0, 1, .1], s: 'flat', e: [-.9, -1, .3] });
const rubR = (g, t) => ({ c: [-.004 + osc(t, 10, .020), .797, -.604 + osc(t, 10, -.026)], f: [-.72, .02, -.72], p: [0, -1, -.05], s: 'soft', e: [.9, -.9, .3] });
// تخليل: باطن كف على ظهر الأخرى والأصابع بين الأصابع
const laceTop = (g, t, s) => ({ c: [s * .010, .824 , -.612 + osc(t, 9, .016)], f: [-s * .20, -.16, -1], p: [0, -1, .12], s: 'lace', e: [s, -.7, .3] });
const laceLow = (g, t, s) => ({ c: [s * .002, .752, -.60], f: [-s * .12, -.10, -1], p: [0, -1, .1], s: 'open', e: [s * .9, -1, .3] });
// حمل الماء إلى الوجه
const H = (g, v) => g.pt('head', v), D = (g, v) => g.dir('head', v);
const carryR = (g) => ({ c: H(g, [.014, 1.618, -.196]), f: D(g, [-1, .30, .16]), p: D(g, [.10, .55, .83]), s: 'cup', e: [1, -.55, .25] });
const noseR = (g) => ({ c: H(g, [.012, 1.644, -.206]), f: D(g, [-1, .32, .18]), p: D(g, [.08, .50, .86]), s: 'cup', e: [1, -.55, .25] });
const blowL = (g, t) => ({ ...g.byTip('L', 2, H(g, [.013, 1.666 + osc(t, 11, .002), -.170]), D(g, [.34, .74, .58]), D(g, [.10, -.62, .78]), 'nose', [-1, -.7, .2]) });
const waitL = { c: [-.13, .82, -.50], f: [.35, .05, -1], p: [.35, 1, 0], s: 'soft', e: [-1, -.8, .3] };
// غسل الوجه: من منابت الشعر إلى الذقن
const faceAt = (g, s, k, t) => { const y = lerp(1.752, 1.612, k), x = lerp(.034, .060, ss(.25, .8, k)) - .022 * ss(.8, 1, k), z = lerp(-.160, -.136, ss(.2, .75, k)) - .004; return { c: H(g, [s * x, y, z]), f: D(g, [-s * .34, 1, lerp(.24, .02, k)]), p: D(g, [-s * lerp(.18, .66, ss(.2, .8, k)), lerp(-.12, .14, k), 1]), s: 'soft', e: [s * 1, -.75, .15] }; };
// الذراع الممدودة للغسل، والأخرى تدلكها
const armOut = (s, t, tw) => ({ c: [-s * .018, .835, -.632], f: [-s * .46, .13, -1], p: [s * lerp(0, .5, tw), lerp(1, -.75, tw), lerp(.1, .3, tw)], s: 'soft', e: [s * .8, -1, .1] });
const rubArm = (g, o, u, side) => { const s = o === 'R' ? 1 : -1, n = [[0, 1, .15], [-s * .3, -1, .1]][side]; const h = g.onArm(o, u, n, 'wrap', side ? -s : s, .034); return { ...h, e: [-s * 1, -.8, .3] }; };
// مسح الرأس: زاوية حول الجمجمة من مقدّمها (٠) إلى القفا (١)
const headAt = (g, s, k) => { const a = lerp(.42, 3.62, k), r = lerp(lerp(.106, .090, ss(.4, 1.4, a)), .108, ss(1.6, 3, a)) + .004, x = .050; return { c: H(g, [s * x, 1.735 + Math.sin(a) * r * .985, -.055 - Math.cos(a) * r]), f: D(g, [-s, Math.sin(a) * .30, -Math.cos(a) * .30]), p: D(g, [-s * .42, -Math.sin(a), Math.cos(a)]), s: [[.16, .22, .14, .02], [.16, .22, .14, 0], [.18, .24, .14, -.02], [.2, .26, .16, -.02], [.0, .1, .1, .1]], e: [s, lerp(-.35, .1, k), .25] }; };
const earAt = (g, s, k, t) => g.byTip(s > 0 ? 'R' : 'L', 2, H(g, [s * (.084 - .005 * k), 1.690 + osc(t, 4.6, .005), -.052 + osc(t + .34, 4.6, .005)]), D(g, [-s * .10, .88, .46]), D(g, [-s * .98, -.08, .04]), 'ear', [s, -.45, -.1]);
// القدم تحت الماء
const footLeg = (s) => ({ a: [s * .050, .290, -.500], f: [-s * .06, -.34, -1], k: [s * .62, 1, -.30], t: .10 });
const FOOT = (s) => ({ hips: [0, .535, .075], hipsR: [-.36, 0, 0], spine: [-1.18, -s * .10, 0], neck: [.10, 0, 0], ['leg' + (s > 0 ? 'R' : 'L')]: footLeg(s) });
const toesRub = (g, s, t) => { const o = s > 0 ? 'R' : 'L', k = .5 + .5 * Math.sin(t * 2.1), T = g.pt('toes' + o, [s * lerp(.172, .235, k), .040, -.175]); return g.byTip('L', 5, T, [.14, -1, .32], [.10, .26, 1], 'pinky', [-1, .15, .15]); };   // بخنصر اليد اليسرى
const heelRub = (g, s, t) => { const o = s > 0 ? 'R' : 'L', k = .5 + .5 * Math.sin(t * 3.2), c = g.pt('foot' + o, [s * .152, lerp(.082, .118, k), lerp(.018, -.030, k)]); return { c, f: g.dir('foot' + o, [s * .22, -1, .42]), p: g.dir('foot' + o, [s, -.05, .10]), s: 'wrap', e: [-s, -.15, .45] }; };   // باطن العقب باليد المقابلة
const topRub = (g, s, t, by) => { const o = s > 0 ? 'R' : 'L', k = .5 + .5 * Math.sin(t * 3.4), c = g.pt('foot' + o, [s * .200, lerp(.084, .112, k), lerp(-.078, -.012, k)]); return { c, f: g.dir('foot' + o, [-by * .72, -.42, -.55]), p: g.dir('foot' + o, [0, -1, .28]), s: 'wrap', e: [by * 1, -.2, .4] }; };
const soleRub = (g, s, t) => { const o = s > 0 ? 'R' : 'L', k = .5 + .5 * Math.sin(t * 3.0), c = g.pt('foot' + o, [s * .200, -.002, lerp(-.115, .02, k)]); return { c, f: g.dir('foot' + o, [s * .9, .05, -.4]), p: g.dir('foot' + o, [0, 1, 0]), s: 'soft', e: [-s, -.3, .4] }; };
const TAP = { c: [.010, 1.066, -.872], f: [-.16, -.36, -1], p: [0, -1, .36], s: 'hold', e: [1, -.6, .3] };
const TAP2 = { ...TAP, f: [-.62, -.36, -.84], p: [-.10, -1, .36] };

// يكرّر مقطعاً ثلاث مرات
const rep = (n, dur, f) => { const o = []; for (let i = 0; i < n; i++) for (const [t, p] of f(i)) o.push([i * dur + t, p]); return o; };
const NTH = ['الأولى', 'الثانية', 'الثالثة'];

const KEYS = {
  niyyah: [[0, SIT], [2.2, { ...SIT, neck: [-.16, 0, 0] }], [3.2, { spine: [-.70, -.06, 0], neck: [.02, -.02, 0], R: TAP }], [3.5, { R: TAP }], [4.1, { R: TAP2 }], [4.4, { R: TAP2 }], [5.6, { ...LEAN, R: (g, t) => under(g, t, 1), L: (g, t) => under(g, t, -1) }]],
  hands: rep(3, 3.6, () => [[0, { ...LEAN, first: 'L', R: (g, t) => under(g, t, 1), L: (g, t) => under(g, t, -1) }], [.55, { R: (g, t) => under(g, t, 1), L: (g, t) => under(g, t, -1) }], [1.0, { R: rubR, L: rubL }], [1.8, { R: rubR, L: rubL }], [2.15, { R: (g, t) => laceTop(g, t, 1), L: (g, t) => laceLow(g, t, -1) }], [2.7, { R: (g, t) => laceTop(g, t, 1), L: (g, t) => laceLow(g, t, -1) }], [3.0, { R: (g, t) => laceLow(g, t, 1), L: (g, t) => laceTop(g, t, -1) }], [3.4, { R: (g, t) => laceLow(g, t, 1), L: (g, t) => laceTop(g, t, -1) }]]),
  mouth: rep(3, 4.6, () => [[0, { ...LEAN, R: (g, t) => under(g, t, .6), L: waitL }], [.6, { R: (g, t) => under(g, t, .6) }], [1.4, { spine: [-.40, 0, 0], neck: [-.30, 0, 0], R: carryR }], [2.1, { neck: [-.34, 0, 0], R: carryR }], [2.5, { neck: [-.26, 0, 0], R: noseR }], [2.9, { neck: [-.26, 0, 0], R: noseR, L: waitL }], [3.4, { spine: [-.52, 0, 0], neck: [-.46, 0, 0], R: (g, t) => ({ ...under(g, t, 1), c: [.12, .80, -.50] }), L: blowL }], [4.0, { L: blowL }]]),
  face: rep(3, 4.0, () => [[0, { ...LEAN, R: (g, t) => under(g, t, 1), L: (g, t) => under(g, t, -1) }], [.6, { R: (g, t) => under(g, t, 1), L: (g, t) => under(g, t, -1) }], [1.35, { spine: [-.46, 0, 0], neck: [-.36, 0, 0], R: (g, t) => faceAt(g, 1, 0, t), L: (g, t) => faceAt(g, -1, 0, t) }], [2.0, { R: (g, t) => faceAt(g, 1, .5, t), L: (g, t) => faceAt(g, -1, .5, t) }], [2.6, { R: (g, t) => faceAt(g, 1, 1, t), L: (g, t) => faceAt(g, -1, 1, t) }], [2.95, { neck: [-.40, 0, 0], R: (g, t) => faceAt(g, 1, .55, t), L: (g, t) => faceAt(g, -1, .55, t) }], [3.4, { R: (g, t) => faceAt(g, 1, 1, t), L: (g, t) => faceAt(g, -1, 1, t) }]]),
  head: [[0, { ...LEAN, R: (g, t) => under(g, t, 1), L: (g, t) => under(g, t, -1) }], [.9, { R: (g, t) => under(g, t, 1), L: (g, t) => under(g, t, -1) }], [2.0, { spine: [-.26, 0, 0], neck: [-.34, 0, 0], R: (g) => headAt(g, 1, 0), L: (g) => headAt(g, -1, 0) }], [2.9, { neck: [-.42, 0, 0], R: (g) => headAt(g, 1, .5), L: (g) => headAt(g, -1, .5) }], [3.8, { neck: [-.46, 0, 0], R: (g) => headAt(g, 1, 1), L: (g) => headAt(g, -1, 1) }], [4.1, { R: (g) => headAt(g, 1, 1), L: (g) => headAt(g, -1, 1) }], [5.0, { neck: [-.40, 0, 0], R: (g) => headAt(g, 1, .5), L: (g) => headAt(g, -1, .5) }], [5.9, { neck: [-.30, 0, 0], R: (g) => headAt(g, 1, 0), L: (g) => headAt(g, -1, 0) }]],
  ears: [[0, { ...SIT, spine: [-.24, 0, 0], neck: [-.26, 0, 0], R: (g) => headAt(g, 1, .12), L: (g) => headAt(g, -1, .12) }], [1.0, { neck: [-.20, 0, 0], R: (g, t) => earAt(g, 1, 1, t), L: (g, t) => earAt(g, -1, 1, t) }], [4.2, { R: (g, t) => earAt(g, 1, 1, t), L: (g, t) => earAt(g, -1, 1, t) }]],
  dhikr: [[0, { ...LEAN, R: { ...KNEE }, L: mir(KNEE) }], [1.0, { spine: [-.70, -.06, 0], neck: [.02, 0, 0], R: TAP2 }], [1.3, { R: TAP2 }], [1.9, { R: TAP }], [2.2, { R: TAP }], [3.6, { spine: [-.16, 0, 0], neck: [-.06, 0, 0], R: KNEE, L: mir(KNEE) }], [8, { neck: [-.04, 0, 0] }]],
};
const armKeys = (s) => { const w = s > 0 ? 'R' : 'L', o = s > 0 ? 'L' : 'R', K = (tw, u, side) => ({ [w]: (g, t) => armOut(s, t, tw), [o]: (g) => rubArm(g, w, u, side), first: w }); return rep(3, 4.2, () => [[0, { ...LEAN, spine: [-.58, s * .10, 0], neck: [-.24, -s * .10, 0], [w]: (g, t) => armOut(s, t, 0), [o]: (g, t) => under(g, t, -s * 1.2), first: w }], [.6, K(0, -.30, 0)], [1.7, K(0, .98, 0)], [2.0, K(.25, 1.10, 0)], [2.4, K(.8, 1.02, 1)], [3.5, K(1, -.20, 1)], [3.8, K(1, -.28, 1)]]); };
KEYS.armR = armKeys(1); KEYS.armL = armKeys(-1);
const footKeys = (s) => { const w = s > 0 ? 'R' : 'L', o = s > 0 ? 'L' : 'R', a = { ...FOOT(s), first: w }, top = (h) => (g, t) => topRub(g, s, t, h === 'R' ? 1 : -1), heel = { [o]: (g, t) => heelRub(g, s, t), [w]: top(w) }, toes = { L: (g, t) => toesRub(g, s, t), R: top('R') };
  return [[0, { ...a, ...heel }], ...rep(3, 4.0, () => [[0, heel], [1.5, heel], [2.0, toes], [3.6, toes]])]; };
KEYS.footR = footKeys(1); KEYS.footL = footKeys(-1);

export const WUDU = [
  { id: 'niyyah', t: 'النية والتسمية', d: 'ينوي بقلبه رفع الحدث دون أن يتلفّظ بالنية، ثم يسمّي الله، ويفتح الماء بقدر الحاجة بلا إسراف.', say: 'بِسْمِ اللَّهِ', note: 'محل النية القلب. ومن نسي التسمية فوضوؤه صحيح.', dur: 6 },
  { id: 'hands', n: 3, per: 3.6, reg: 'hands', t: 'غسل الكفين ثلاثاً', d: 'يغسل كفيه إلى الرسغين ثلاث مرات، ويدلكهما، ويخلّل بين الأصابع.', note: 'الواجب في أعضاء الوضوء غسلة واحدة تعمّ العضو، والثلاث سنّة.' },
  { id: 'mouth', n: 3, per: 4.6, t: 'المضمضة والاستنشاق', d: 'يأخذ الماء بكفه اليمنى فيتمضمض ويستنشق من غرفة واحدة، ثم يستنثر بيده اليسرى، يفعل ذلك ثلاثاً.', note: 'يبالغ في الاستنشاق إلا أن يكون صائماً.' },
  { id: 'face', n: 3, per: 4.0, reg: 'face', t: 'غسل الوجه ثلاثاً', d: 'يغسل وجهه كله ثلاثاً: من منابت شعر الرأس إلى أسفل الذقن، ومن الأذن إلى الأذن، ويخلّل لحيته إن كانت كثيفة.', note: 'الموضع المضيء هو حدّ الوجه الواجب غسله.' },
  { id: 'armR', n: 3, per: 4.2, reg: 'foreR', t: 'غسل اليد اليمنى إلى المرفق', d: 'يغسل يده اليمنى ثلاثاً، من أطراف الأصابع حتى يُدخل المرفق في الغسل، ويدلكها.', note: 'الكف داخلة في غسل اليد هنا، ولا يكفي غسلها أول الوضوء.' },
  { id: 'armL', n: 3, per: 4.2, reg: 'foreL', t: 'غسل اليد اليسرى إلى المرفق', d: 'ثم يغسل يده اليسرى كذلك ثلاثاً، من أطراف الأصابع إلى المرفق.' },
  { id: 'head', reg: 'head', t: 'مسح الرأس', d: 'يبلّ يديه ثم يمسح رأسه مرة واحدة: يبدأ بمقدّم رأسه إلى قفاه، ثم يردّهما إلى الموضع الذي بدأ منه.', dur: 6.6, note: 'الرأس يُمسح ولا يُغسل، ومرة واحدة لا ثلاثاً.' },
  { id: 'ears', reg: 'ears', t: 'مسح الأذنين', d: 'يمسح أذنيه مرة واحدة مع الرأس: يُدخل سبّابتيه في أذنيه، ويمسح ظاهرهما بإبهاميه.', dur: 4.6 },
  { id: 'footR', n: 3, per: 4.0, reg: 'footR', t: 'غسل الرجل اليمنى إلى الكعبين', d: 'يغسل رجله اليمنى ثلاثاً مع الكعبين، ويخلّل بين أصابعها بخنصره، ويتعاهد عقبه.', note: 'قال ﷺ: «ويلٌ للأعقاب من النار» (متفق عليه)، فلا يترك موضعاً لم يصبه الماء.' },
  { id: 'footL', n: 3, per: 4.0, reg: 'footL', t: 'غسل الرجل اليسرى إلى الكعبين', d: 'ثم يغسل رجله اليسرى كذلك ثلاثاً، وبها يتم الوضوء مرتّباً متوالياً.' },
  { id: 'dhikr', t: 'الذكر بعد الوضوء', d: 'يغلق الماء ثم يقول الذكر الوارد، فمن قاله فُتحت له أبواب الجنة الثمانية يدخل من أيها شاء.', say: 'أَشْهَدُ أَنْ لَا إِلَهَ إِلَّا اللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ، وَأَشْهَدُ أَنَّ مُحَمَّدًا عَبْدُهُ وَرَسُولُهُ', dur: 8, note: 'رواه مسلم.' },
];
// الكاميرا لكل خطوة: [موضع، هدف] للجوال الطولي
const CAM = {
  niyyah: [[1.30, 1.42, -1.95], [.02, .74, -.24]], hands: [[.46, 1.16, -1.50], [0, .74, -.54]], mouth: [[.66, 1.18, -1.52], [0, .94, -.38]], face: [[.52, 1.12, -1.52], [0, .96, -.34]],
  armR: [[.78, 1.22, -1.46], [.05, .78, -.44]], armL: [[-.78, 1.22, -1.46], [-.05, .78, -.44]], head: [[.86, 1.46, -1.42], [0, 1.03, -.24]], ears: [[1.10, 1.24, -.98], [0, 1.06, -.20]],
  footR: [[.84, .92, -.74], [.03, .32, -.47]], footL: [[-.84, .92, -.74], [-.03, .32, -.47]], dhikr: [[1.30, 1.42, -1.95], [.02, .74, -.24]],
};

/** يبني المشهد ويعيد خطواته. k: {eng, GL, ctl:{playing,speed,mode}, soundOn} */
export function wuduScene(k) {
  const { eng, GL, ctl } = k, S = eng.scene; eng.studio(true);
  // ---------- القاعة ----------
  const hall = GL.wudu.scene; hall.traverse(o => { if (!o.isMesh) return; const m = o.material, n = m.name; o.castShadow = false; o.receiveShadow = false;
    if (!m.userData.done) { m.userData.done = 1; if (o.geometry.attributes.uv1 && GL.wuduLM) { m.lightMap = GL.wuduLM; m.lightMapIntensity = 4 * Math.PI; const q = m.onBeforeCompile; m.onBeforeCompile = (s, r) => { q?.(s, r); s.fragmentShader = s.fragmentShader.replace('#include <lights_fragment_maps>', '#include <lights_fragment_maps>\n iblIrradiance = vec3(0.);'); }; m.customProgramCacheKey = () => 'lm'; }
      else if (n === 'Floor') o.material = new THREE.MeshBasicMaterial({ map: m.map, color: new THREE.Color(1.5, 1.38, 1.16) });
      if (m.map) m.map.anisotropy = 8; } });
  S.add(hall); S.background = new THREE.Color(0xe8e2d4);
  // ---------- الشخص ----------
  const me = new Human(GL.human, 'sit', cloneSkinned, { shells: k.low ? 6 : 9, robe: 0xffffff }); S.add(me.root); me.root.visible = false;
  // انعكاسات القاعة نفسها على الجلد والماء والنحاس
  const pm = new THREE.PMREMGenerator(eng.renderer), sh = eng.renderer.shadowMap.enabled; S.environmentIntensity = .3; const rt = pm.fromScene(S, .015, .05, 40, { size: 256, position: V3(.1, 1.15, -.5) }); pm.dispose(); S.environment = rt.texture; S.environmentIntensity = 1; eng.trash.push(() => rt.dispose()); me.root.visible = true; void sh;
  // شمس الصحن من خلفه، وضوء القاعة من أمامه
  const mk = (c, i, p, sz, r) => { const l = new THREE.DirectionalLight(c, i); l.position.set(...p); l.target.position.set(0, .7, -.2); l.castShadow = true; l.shadow.mapSize.set(sz, sz); Object.assign(l.shadow.camera, { left: -.95, right: .95, top: 1.0, bottom: -1.0, near: .5, far: 9 }); l.shadow.bias = -.0004; l.shadow.normalBias = .006; l.shadow.radius = r; S.add(l, l.target); return l; };
  const sun = mk(0xffd9a6, 3.4, [.52, 2.42, 4.5], 1024, 2.2), key = mk(0xfff4e4, 1.35, [-1.5, 3.4, -2.3], 1024, 7); key.shadow.intensity = .5;
  const fl = new THREE.Mesh(new THREE.PlaneGeometry(4, 2.4).rotateX(-Math.PI / 2), new THREE.ShadowMaterial({ opacity: .5 })); fl.position.set(0, .002, .84); fl.receiveShadow = true; fl.renderOrder = 1; S.add(fl);
  // ---------- الماء ----------
  const main = new Stream(S, .0092), riv = [0, 1, 2].map(i => new Stream(S, [.0060, .0042, .0034][i])), drops = new Drops(S, k.low ? 150 : 260), ch = new Channel(S), snd = new Sound(() => k.soundOn() && !document.hidden && ctl.playing()); eng.trash.push(() => snd.stop());
  const pool = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 12), new THREE.MeshStandardMaterial({ color: 0xcfe6ea, roughness: .03, transparent: true, opacity: .55, envMapIntensity: 1.5 })); pool.renderOrder = 3; pool.visible = false; S.add(pool);
  let on = 0, onT = 0, flow = { y: .8 }, wetT = {}, T = 0, poolK = 0, poolT = 0, cur = null, faceSpill = 0; const tmp = V3(), v = V3(), rnd = (a) => (Math.random() - .5) * 2 * a;
  // الأعضاء التي قد يصيبها الخيط: كبسولات بين المفاصل
  const caps = () => { const p = me.rig.p, g = me.rig, L = []; for (const s of ['R', 'L']) { const pc = V3(...[0, 0, 0]).copy(g.H[s].c).applyQuaternion(g.q['hand' + s]).add(p['hand' + s]), ft = g.at('f32' + s); L.push(['hand' + s, p['hand' + s], pc, .042], ['hand' + s, pc, ft, .046], ['arm' + s, p['hand' + s], p['fore' + s], .036], ['foot' + s, p['foot' + s], g.pt('toes' + s, [s === 'R' ? .205 : -.205, .03, -.19]), .040]); } return L; };
  const hit = () => { let best = null; for (const [n, a, b, r] of caps()) { const dx = b.x - a.x, dz = b.z - a.z, q = dx * dx + dz * dz, u = clamp(q > 1e-8 ? ((OUT.x - a.x) * dx + (OUT.z - a.z) * dz) / q : 0, 0, 1), x = a.x + dx * u, z = a.z + dz * u, d = Math.hypot(x - OUT.x, z - OUT.z); if (d > r) continue; const y = a.y + (b.y - a.y) * u, yt = y + Math.sqrt(r * r - d * d) * .72; if (yt < OUT.y - .01 && (!best || yt > best.y)) best = { n, y: yt, p: V3(x, y - r * .75, z), a, b, r }; } return best; };
  function water(dt) {
    T += dt; on += clamp(onT - on, -dt * 4, dt * 4); const h = on > .05 ? hit() : null, y1 = h ? h.y : WATER_Y; flow.y = y1; main.set(OUT, y1, on, T);
    if (h) { wetT[h.n] = 2.6; const lo = h.a.y < h.b.y ? h.a : h.b; for (let i = 0; i < 3; i++) { const q = i === 0 ? tmp.copy(h.p) : tmp.copy(h.p).lerp(lo, i === 1 ? .55 : .9).setY(lerp(h.p.y, lo.y - h.r * .6, i === 1 ? .55 : .9)); q.x += Math.sin(T * (2 + i) + i * 2) * .006 + (i - 1) * .010; q.z += Math.cos(T * 1.7 + i) * .005; riv[i].set(q, WATER_Y, on * [.95, .8, .7][i] * (i && lo.distanceTo(h.p) < .05 ? .0 : 1), T + i); }
      const n = on * dt * (k.low ? 60 : 110); for (let i = 0; i < n || Math.random() < n - i; i++) { const a = Math.random() * 6.28, sp = .25 + Math.random() * .75; v.set(Math.cos(a) * sp, .25 + Math.random() * .8, Math.sin(a) * sp * .8); drops.add(tmp.set(rnd(.008), y1 + .004, OUT.z + rnd(.008)), v, .0008 + Math.random() ** 2 * .0020); if (i > 8) break; } }
    else { riv.forEach(r => { r.m.visible = false; }); if (on > .3 && Math.random() < dt * 26) { ch.ring(rnd(.01), OUT.z + rnd(.01), .55); } if (on > .3) for (let i = 0; i < 2; i++) if (Math.random() < dt * 40) { const a = Math.random() * 6.28; drops.add(tmp.set(rnd(.01), WATER_Y + .006, OUT.z + rnd(.01)), v.set(Math.cos(a) * .35, .5 + Math.random() * .7, Math.sin(a) * .3), .0012 + Math.random() * .0018); } }
    if (h && Math.random() < dt * 14) ch.ring(h.p.x + rnd(.03), clamp(h.p.z + rnd(.03), -.72, -.42), .4);
    // ما بقي على العضو يقطر
    for (const [n, a, b, r] of caps()) { const w = wetT[n] || 0; if (w <= 0) continue; if (Math.random() < dt * w * 5) { const lo = a.y < b.y ? a : b; tmp.copy(lo).add(v.set(rnd(.012), -r * .75, rnd(.012))); drops.add(tmp, v.set(rnd(.05), -.05, rnd(.05)), .0013 + Math.random() * .0014, tmp.z > -.4 ? .004 : WATER_Y); } } for (const n in wetT) wetT[n] = Math.max(0, wetT[n] - dt);
    if (faceSpill > 0) { const n = faceSpill * dt * 120; for (let i = 0; i < n || Math.random() < n - i; i++) { const s = Math.random() < .5 ? 1 : -1; me.rig.pt('head', [s * Math.random() * .055, 1.60 + Math.random() * .05, -.150 + Math.random() * .03]).toArray(tmpA); drops.add(tmp.fromArray(tmpA), v.set(rnd(.16), -.1 - Math.random() * .3, -.12 + rnd(.14)), .0011 + Math.random() * .0018, tmp.z > -.4 ? .60 : WATER_Y); if (i > 6) break; } }
    // ماء في الكف
    poolK += clamp(poolT - poolK, -dt * 5, dt * 3); pool.visible = poolK > .03; if (pool.visible) { const g = me.rig, a = palmC('R'), both = cur?.id !== 'mouth'; if (both) a.lerp(palmC('L'), .5); const up = both ? 0 : .006; pool.position.copy(a).add(v.set(0, up - .004, 0)); pool.scale.set((both ? .052 : .034) * poolK, .010 * poolK, .036 * poolK); void g; }
    drops.update(dt, (q) => { if (q.y < 0 && q.p.z < -.4 && q.p.z > -.76 && q.r > .0016) ch.ring(q.p.x, q.p.z, .28); }); ch.update(dt, T); snd.update(on, y1);
  }
  const tmpA = []; const palmC = (s) => V3().copy(me.rig.H[s].c).applyQuaternion(me.rig.q['hand' + s]).add(me.rig.p['hand' + s]);
  // ---------- الخطوات ----------
  const REG = ['hands', 'face', 'foreR', 'foreL', 'head', 'ears', 'footR', 'footL'];
  const cam = (id) => () => { const [p, t] = CAM[id], wide = innerWidth > innerHeight, q = V3(...p), g = V3(...t); if (wide) q.lerp(g, .22); return [q, g]; };
  let trk = null, st = 0; const steps = WUDU.map((w, i) => ({ ...w, dur: w.dur || w.n * w.per + .3, hold: true, cam: cam(w.id), run: (cap) => {
    trk = track(KEYS[w.id], SIT); cur = w; me.ease(); st = 0; snd.start(); const done = {}; WUDU.slice(0, i).forEach(x => { if (x.reg) done[x.reg] = 1; }); if (i > 4) done.hands = 1; for (const r of REG) { me.wet[r] = done[r] || 0; me.glow[r] = 0; } onT = i > 0 && i < 10 ? 1 : w.id === 'dhikr' ? 1 : 0; if (i > 0) on = 1; faceSpill = 0; poolT = 0;
    return (t) => { st = t; const K = w.per ? Math.min(w.n - 1, Math.floor(t / w.per)) : 0, u = w.per ? t - K * w.per : t; if (w.n) cap(`<span class="badge" style="background:#c9a227;color:#1b1405">الغسلة ${NTH[K]} من ثلاث</span>`);
      const r = w.reg, g = r ? (1 - ss(1.2, 2.6, t)) : 0; if (r) me.glow[r] = g;
      const prog = (a, b) => K > 0 ? 1.1 : ss(a, b, u) * 1.1;
      if (w.id === 'niyyah') onT = t > 3.7 ? 1 : 0; else if (w.id === 'dhikr') onT = t < 1.6 ? 1 : 0;
      if (w.id === 'hands') me.wet.hands = K > 0 ? 1.1 : ss(0, 2.4, u) * 1.1;
      if (w.id === 'mouth') { me.wet.hands = 1; poolT = u > .25 && u < 2.75 ? 1 - .5 * ss(1.5, 2.7, u) : 0; faceSpill = u > 1.45 && u < 2.0 ? .25 : u > 3.35 && u < 4.1 ? .9 : 0; }
      if (w.id === 'face') { poolT = u > .2 && u < 1.25 ? 1 : 0; me.wet.face = prog(1.2, 2.7); faceSpill = u > 1.3 && u < 3.0 ? 1 : u >= 3 ? .35 : 0; }
      if (w.id === 'armR') me.wet.foreR = K > 0 ? 1.1 : Math.max(.45, ss(.4, 2.0, u) * 1.1); if (w.id === 'armL') me.wet.foreL = K > 0 ? 1.1 : Math.max(.45, ss(.4, 2.0, u) * 1.1);
      if (w.id === 'head') me.wet.head = ss(1.9, 3.9, t) * 1.05; if (w.id === 'ears') me.wet.ears = ss(.8, 2.4, t) * 1.05;
      if (w.id === 'footR') me.wet.footR = prog(.1, 2.6); if (w.id === 'footL') me.wet.footL = prog(.1, 2.6); };
  } }));
  const hide = (h) => me.root.traverse(o => { if (o.isMesh && (/^(Head|Hair|Beard)/.test(o.name) || o.userData.shell)) o.visible = !h; }); let hid = false;
  eng.updaters.add((dt) => { const d = ctl.playing() ? dt * Math.min(ctl.speed(), 4) : 0; if (!trk) return; const e = eng.mode === 'eyes'; if (e !== hid) hide(hid = e); me.step(trk(st), dt, T); me.sync(T); water(d || dt * .0001); });
  eng.eyes = (c) => { const p = me.rig.pt('head', [0, 1.715, -.135]), t = me.rig.pt('head', [0, 1.45, -.60]); c.position.copy(p); c.lookAt(t); };
  eng.fp.ground = () => 0; eng.fp.bounds = 3.3; eng.fp.center = V3(0, 0, 1.2); eng.fp.speed = 1.3; eng.fp.eye = 1.6; eng.camera.position.set(1.9, 1.7, -2.2); eng.orbit.target.set(0, .8, -.2);
  void sun; void key; void arNum; return steps;
}
