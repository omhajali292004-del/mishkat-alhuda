// =====================================================================
//  مواضع بعيدة تُبنى عند الحاجة: جبل النور وغار حراء، وجبل ثور وغاره، ومقبرة المعلاة.
//  الموضع والاتجاه من الخريطة الحقيقية، وتفاصيل الصخور والقبور تمثيل تقريبي.
//  القبور بلا أسماء: لا يُعيَّن في المشهد قبر بعينه.
// =====================================================================
import * as THREE from 'three';
import * as ARC from './sim3d-arch.js';
import { patch, NOISE } from './sim3d-fx.js';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { crowdFrom } from './sim3d-assets.js';
import { realCrowd } from './sim3d-crowd.js';

const V3 = (x, y, z) => new THREE.Vector3(x, y, z), clamp = THREE.MathUtils.clamp, lerp = THREE.MathUtils.lerp;
const ss = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const rng = (s) => () => ((s = Math.imul(s ^ s >>> 15, 1 | s), s ^= s + Math.imul(s ^ s >>> 7, 61 | s), (s ^ s >>> 14) >>> 0) / 4294967296);
const hash = (x, y, z) => { let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(z | 0, 2147483647 / 7 | 0); h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; };
function noise(x, y, z = 0) {
  const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z), f = (t) => t * t * (3 - 2 * t), u = f(x - X), v = f(y - Y), w = f(z - Z), h = (i, j, k) => hash(X + i, Y + j, Z + k);
  return lerp(lerp(lerp(h(0, 0, 0), h(1, 0, 0), u), lerp(h(0, 1, 0), h(1, 1, 0), u), v), lerp(lerp(h(0, 0, 1), h(1, 0, 1), u), lerp(h(0, 1, 1), h(1, 1, 1), u), v), w);
}
const fbm = (x, y, z = 0, o = 4) => { let s = 0, a = .5, n = 0; for (let i = 0; i < o; i++) { s += a * noise(x, y, z); n += a; a *= .5; x *= 2.03; y *= 2.03; z *= 2.03; } return s / n; };
const ridge = (x, y, o = 4) => { let s = 0, a = .5, n = 0; for (let i = 0; i < o; i++) { s += a * (1 - Math.abs(noise(x, y, i * 7) * 2 - 1)); n += a; a *= .5; x *= 2.1; y *= 2.1; } return s / n; };
// صخر مكة: طبقات وشقوق وحصى على المنبسط. الإحداثيات تُحسب من مركز الموضع كي لا تضيع دقة الضجيج بعيداً عن الأصل
const ORG = { value: V3(0, 0, 0) };
const rockMat = ({ cut, ...o } = {}) => patch(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, envMapIntensity: .5, ...o }), 'siterock' + (cut || ''), (sh) => {
  sh.uniforms.uO = { value: ORG.value.clone() };
  sh.vertexShader = 'varying vec3 vL, vGN, vPs; uniform vec3 uO;\n' + sh.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
    { vec4 w = vec4(transformed, 1.);
      #ifdef USE_INSTANCING
        w = instanceMatrix * w;
      #endif
      vL = (modelMatrix * w).xyz - uO; vPs = position;
      vec3 nn = normal;
      #ifdef USE_INSTANCING
        nn = mat3(instanceMatrix) * nn;
      #endif
      vGN = normalize(mat3(modelMatrix) * nn); }`);
  sh.fragmentShader = `varying vec3 vL, vGN, vPs; float rkH = .5, rkF = 0.;\n${NOISE}\n` + sh.fragmentShader
    .replace('#include <map_fragment>', `{
      vec3 q = vL, gn = normalize(vGN); ${cut ? `if (${cut}) discard;` : ''} float d = length(vViewPosition); rkF = 1. - smoothstep(30., 160., d);
      float up = smoothstep(.72, .93, abs(gn.y));
      vec2 sd = abs(gn.x) > abs(gn.z) ? q.zy : q.xy;
      float big = fxF(q.xz * .035 + q.y * .02), warp = fxF(sd * .22 + big * 2.), lay = fxN(vec2(sd.y * 1.15 + warp * 4.5, big * 6.)), md = fxF(sd * 1.1 + warp * 2.), fin = fxN(sd * 11.) * .6 + fxN(sd * 27.) * .4;
      float cr = 1. - smoothstep(.0, .07, abs(fxF(sd * .75 + 7.) - .47)); cr *= smoothstep(.35, .6, md) * (1. - up);
      vec3 rk = mix(vec3(.175,.15,.13), vec3(.47,.40,.325), lay * .45 + md * .55); rk = mix(rk, vec3(.56,.44,.32), smoothstep(.55, .8, big) * .45);
      rk *= mix(1., .74 + .5 * fin, rkF); rk *= 1. - .6 * cr * rkF;
      vec2 g = q.xz; float gm = fxF(g * .7), st = fxN(g * 6.), gr = fxN(g * 31.), peb = smoothstep(.6, .78, st) * smoothstep(.3, .65, gm);
      vec3 sand = mix(vec3(.37,.30,.22), vec3(.60,.50,.375), gm) * mix(1., .8 + .4 * gr, rkF); sand = mix(sand, vec3(.33,.29,.25) * (.7 + .8 * fxH(floor(g * 6.))), peb * rkF * .8);
      diffuseColor.rgb *= mix(rk, sand, up); rkH = mix(lay * .25 + md * .5 + fin * .16 - cr * .3, gm * .12 + peb * .14 + gr * .03, up);
    }`)
    .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
    { vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), r1 = cross(sy, normal), r2 = cross(normal, sx); float det = dot(sx, r1);
      vec2 dh = vec2(dFdx(rkH), dFdy(rkH)) * .22 * rkF; normal = normalize(abs(det) * normal - sign(det) * (dh.x * r1 + dh.y * r2)); }`);
});

// صخرة غير منتظمة ذات أوجه
function boulder(seed, detail = 6) {
  let g = new THREE.IcosahedronGeometry(1, detail); g.deleteAttribute('uv'); g.deleteAttribute('normal'); g = mergeVertices(g, 1e-4); const p = g.attributes.position, v = V3(0, 0, 0);
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).normalize(); let k = .74 + .5 * noise(v.x * 1.3 + seed, v.y * 1.3, v.z * 1.3) + .12 * noise(v.x * 4 + seed, v.y * 4, v.z * 4); 
    for (const [a, b, c, d] of [[.8, .3, .5, .78], [-.7, .5, .5, .74], [.1, .95, .2, .7], [-.3, -.2, -.93, .8], [.6, .1, -.79, .76]]) { const t = v.x * a + v.y * b + v.z * c; if (t * k > d) k = d / t; }   // قصّ مستوٍ يعطي أوجهاً
    p.setXYZ(i, v.x * k, v.y * k, v.z * k); }
  g.computeVertexNormals(); return g;
}
let _sh; const shade = () => { if (_sh) return _sh; const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'), r = g.createRadialGradient(64, 64, 20, 64, 64, 64); r.addColorStop(0, '#f4f4f4'); r.addColorStop(.72, '#d0d0d0'); r.addColorStop(1, '#000'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); return _sh = new THREE.CanvasTexture(c); };
// كتلة صخرية مجوّفة ذات فتحة: جدار خارجي وجوف مظلم
function caveShell(G, { at, rot, s, cut, seed, floor }) {
  const mat = rockMat({ cut }), dark = rockMat({ cut, color: 0x3a322b, side: THREE.BackSide });
  const make = (k) => {
    const g = new THREE.SphereGeometry(1, 96, 64), p = g.attributes.position, v = V3(0, 0, 0);
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const n = v.clone().normalize(), r = 1 + (fbm(n.x * 2 + seed, n.y * 2, n.z * 2) - .5) * .42 + (ridge(n.x * 3 + seed, n.y * 3 + n.z * 2, 3) - .5) * .16; const q = (k === 1 ? r : r * .8 - .03); p.setXYZ(i, n.x * q * s[0], n.y * q * s[1], n.z * q * s[2]); }
    g.computeVertexNormals(); const o = new THREE.Mesh(g, k === 1 ? mat : dark); o.position.copy(at); if (k !== 1) o.position.y -= .22; o.rotation.y = rot; o.receiveShadow = true; G.add(o);
  };
  make(1); make(0);
  // أرض الغار في الظل
  const f = new THREE.Mesh(new THREE.CircleGeometry(1, 48), new THREE.MeshBasicMaterial({ color: 0x0d0a08, transparent: true, depthWrite: false, alphaMap: shade() })); f.rotation.x = -Math.PI / 2; f.rotation.z = rot; f.scale.set(s[0] * .98, s[2] * 1.02, 1); f.position.copy(at); f.position.y = at.y + floor; f.renderOrder = 2; G.add(f);
}

// ---------- جبل ----------
function mountain(G, H, o, low) {
  const { cx, cz, R, relief, seed, cave } = o, base = H(cx, cz);
  const raw = (x, z) => {
    const dx = x - cx, dz = z - cz, r = Math.hypot(dx, dz) / R, w = ss(1, .5, r), b = H(x, z); if (r >= 1) return b;
    const wx = dx + (noise(x * .006, z * .006, seed) - .5) * 160, wz = dz + (noise(x * .006, z * .006, seed + 9) - .5) * 160, rr = Math.hypot(wx, wz) / R;
    let h = relief * Math.pow(Math.max(0, 1 - rr), o.pow) + o.knob * (1 - ss(o.k0, o.k1, rr + (noise(dx * .012, dz * .012, seed + 4) - .5) * .05));
    h += (ridge(x * .011 + seed, z * .011, 5) - .55) * 62 * ss(.02, .3, r) * (1 - r) + (ridge(x * .045, z * .045 + seed, 3) - .5) * 9 * ss(0, .1, r);
    const st = 5.5 + 3 * noise(x * .01, z * .01, 3), q = h / st, f = q - Math.floor(q); h = lerp(h, (Math.floor(q) + ss(.25, .9, f)) * st, .55);   // طبقات صخرية متدرجة
    return Math.max(b * (1 - w) + (base + h) * w, lerp(b, base + h, w));
  };
  // الغار على درجة منبسطة قرب القمة
  const C = V3(cx + Math.sin(cave.ang) * cave.r, 0, cz + Math.cos(cave.ang) * cave.r); C.y = raw(C.x, C.z) + cave.up;
  const fx = Math.sin(cave.face), fz = Math.cos(cave.face);
  const h = (x, z) => { const dx = x - C.x - fx * 3, dz = z - C.z - fz * 3, k = ss(16, 7.5, Math.hypot(dx, dz)); return lerp(raw(x, z), C.y, k) + (1 - k) * 0; };
  const N = low ? 170 : 230, map = (u) => { const t = u * 2 - 1; return Math.sign(t) * Math.abs(t) ** 1.55 * R * 1.02; };
  const pos = new Float32Array((N + 1) ** 2 * 3), col = new Float32Array((N + 1) ** 2 * 4), ix = [];
  for (let j = 0, i = 0; j <= N; j++) for (let k = 0; k <= N; k++, i++) {
    const x = C.x + map(k / N), z = C.z + map(j / N), y = h(x, z), r = Math.hypot(x - cx, z - cz) / R; pos.set([x, y + .25, z], i * 3);
    const e = 2, sl = Math.hypot(h(x + e, z) - h(x - e, z), h(x, z + e) - h(x, z - e)) / (2 * e), t = .72 + .5 * fbm(x * .02, z * .02, seed) - .16 * ss(.7, 1.6, sl), sand = ss(.55, .2, sl) * .5;
    col.set([t * (1.02 + sand * .55), t * (.96 + sand * .42), t * (.9 + sand * .26), ss(.97, .72, r)], i * 4);
    if (j < N && k < N) { const a = i, b = i + 1, c = i + N + 1, d = c + 1; if ((j + k) & 1) ix.push(a, c, b, b, c, d); else ix.push(a, c, d, a, d, b); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 4)); g.setIndex(ix); g.computeVertexNormals();
  const m = new THREE.Mesh(g, rockMat({ vertexColors: true, transparent: true })); m.receiveShadow = true; G.add(m);
  return { h, C, fx, fz, base };
}
function scatter(G, h, C, R, n, seed, { min = .5, max = 3.2, avoid } = {}) {
  const r = rng(seed), V = [0, 1, 2, 3].map(i => new THREE.InstancedMesh(boulder(seed + i * 13, 3), rockMat(), Math.ceil(n / 4))), M = new THREE.Matrix4(), q = new THREE.Quaternion(), E = new THREE.Euler(), c = new THREE.Color();
  V.forEach(m => { let i = 0, tries = 0; while (i < m.count && tries++ < n * 6) {
    const a = r() * 6.283, d = 5 + r() ** 2.1 * R, x = C.x + Math.sin(a) * d, z = C.z + Math.cos(a) * d; if (avoid?.(x, z)) continue;
    const s = min + r() ** 2.6 * (max - min) * (1 + d / 260), y = h(x, z); E.set(r() * 6, r() * 6, r() * 6); q.setFromEuler(E); M.compose(V3(x, y + s * .22, z), q, V3(s, s * (.6 + r() * .5), s * (.8 + r() * .5))); m.setMatrixAt(i, M); m.setColorAt(i, c.setScalar(.8 + r() * .42)); i++; }
    m.count = i; m.castShadow = m.receiveShadow = true; m.computeBoundingSphere(); G.add(m); });
}
// درج صاعد متعرّج إلى موضع الغار
function stairs(G, h, C, { a0, len, swing, turns, w = 2.6, stop = 9 }) {
  const P = []; for (let i = 0; i <= 400; i++) { const t = i / 400, d = lerp(len, stop, t), a = a0 + Math.sin(t * turns * Math.PI) * swing * (1 - t * .55); P.push([C.x + Math.sin(a) * d, C.z + Math.cos(a) * d]); }
  const S = []; let acc = 0; for (let i = 1; i < P.length; i++) { const [x0, z0] = P[i - 1], [x1, z1] = P[i], l = Math.hypot(x1 - x0, z1 - z0); while (acc < l) { const k = acc / l; S.push([lerp(x0, x1, k), lerp(z0, z1, k), Math.atan2(x1 - x0, z1 - z0)]); acc += 1.05; } acc -= l; }
  const m = new THREE.InstancedMesh(new THREE.BoxGeometry(w, 1.8, 1.25), new THREE.MeshStandardMaterial({ color: 0xb7a68b, roughness: .95 }), S.length), wall = new THREE.InstancedMesh(new THREE.BoxGeometry(.3, 2.3, 1.2), new THREE.MeshStandardMaterial({ color: 0xa08d72, roughness: 1 }), S.length);
  const M = new THREE.Matrix4(), q = new THREE.Quaternion(), up = V3(0, 1, 0), I = V3(1, 1, 1), tops = []; let y = null;
  const hy = S.map(([x, z, a]) => Math.max(h(x, z), h(x + Math.cos(a) * w * .4, z - Math.sin(a) * w * .4), h(x - Math.cos(a) * w * .4, z + Math.sin(a) * w * .4)));
  S.forEach(([x, z, a], i) => { let s = 0, n = 0; for (let j = Math.max(0, i - 4); j <= Math.min(S.length - 1, i + 4); j++) { s += hy[j]; n++; } y = Math.max(hy[i], s / n) + .12; tops.push([x, y, z, a]); q.setFromAxisAngle(up, a); m.setMatrixAt(i, M.compose(V3(x, y - .9, z), q, I)); wall.setMatrixAt(i, M.compose(V3(x + Math.cos(a) * (w / 2 + .1), y - .72, z - Math.sin(a) * (w / 2 + .1)), q, I)); });
  for (const o of [m, wall]) { o.castShadow = o.receiveShadow = true; o.computeBoundingSphere(); G.add(o); }
  return { tops, near: (x, z) => S.some((p, i) => i % 3 === 0 && (p[0] - x) ** 2 + (p[1] - z) ** 2 < 14) };
}
function people(G, GL, list) {   // [x, y, z, rot]
  if (!(GL.crowd || GL.person) || !list.length) return; const C = GL.crowd ? realCrowd(GL.crowd, list.length, { mix: { mi: .4, f: .35, th: .25 }, quality: 'low' }) : crowdFrom(GL.person, list.length, { mixed: true, quality: 'low' }); G.add(C.mesh, ...C.extra); list.forEach((p, i) => C.set(i, p[0], p[1], p[2], p[3], .93 + (i * 37 % 13) / 100)); C.commit();
}

function hira(k, G, low) {
  const o = { cx: 3907.7, cz: -3466.4, R: 760, relief: 120, pow: 1.15, knob: 118, k0: .035, k1: .27, seed: 4, cave: { ang: 2.55, r: 30, up: 0, face: 2.55 } };
  const T = mountain(G, k.H, o, low), { h, C, fx, fz } = T, face = o.cave.face, r = rng(3), y = C.y;
  const L = (lx, ly, lz) => V3(C.x + lx * fz + lz * fx, y + ly, C.z - lx * fx + lz * fz);   // محور z المحلي نحو خارج الغار
  const mat = rockMat();
  caveShell(G, { at: L(0, .6, -2.2), rot: face, s: [3.1, 3.5, 4.2], seed: 2, floor: -.32, cut: 'vPs.z > .9 && abs(vPs.x + .05 + .1 * (fxN(vPs.xy * 3.) - .5)) < (.86 + .16 * (fxN(vPs.yy * 2.6) - .5)) * (1. - (vPs.y + .9) / 2.95)' });
  // ألواح صخرية متكئة تصنع مدخلاً مثلثاً
  const B = [boulder(21, 7), boulder(34, 7), boulder(55, 7)], put = (i, p, s, e) => { const m = new THREE.Mesh(B[i], mat); m.position.copy(p); m.scale.set(...s); m.rotation.set(e[0], face + e[1], e[2]); m.castShadow = m.receiveShadow = true; G.add(m); };
  put(0, L(-2.1, 1.1, 1.5), [1.35, 2.7, 1.5], [.05, .2, -.38]); put(1, L(2.15, 1.2, 1.3), [1.4, 2.9, 1.6], [-.05, -.3, .4]); put(2, L(.1, 3.9, .9), [2.6, 1.1, 2.2], [.12, .4, .1]); put(0, L(-4.6, 1.6, -.8), [2.6, 3.1, 2.8], [.2, 1.1, .1]); put(1, L(4.8, 1.4, -1.2), [2.7, 2.8, 3], [0, 2, -.2]); put(2, L(-1.4, 4.9, -3.4), [3.6, 2.2, 3.2], [.1, .8, .1]); put(1, L(2.8, 4.4, -4.2), [3, 2.4, 3], [.2, 2.4, 0]); put(2, L(-3.4, .2, 3.7), [1, .7, .9], [0, 1, 0]); put(0, L(3.6, .1, 3.4), [.8, .6, .9], [0, .4, 0]);
  const S = stairs(G, h, C, { a0: face + .5, len: 520, swing: .34, turns: 9 });
  scatter(G, h, C, 430, low ? 420 : 900, 7, { avoid: (x, z) => S.near(x, z) || Math.hypot(x - C.x - fx * 3, z - C.z - fz * 3) < 7.5 });
  const P = []; for (let i = 0; i < 26; i++) { const t = S.tops[Math.floor((.12 + .86 * r()) * (S.tops.length - 1))]; P.push([t[0] + (r() - .5) * 1.2, t[1], t[2] + (r() - .5) * 1.2, t[3] + (r() < .3 ? Math.PI : 0)]); }
  for (const [x, z, a] of [[-1.35, 3.1, .2], [2.6, 4.3, -.5], [3.5, 5, -.9], [-4.4, 5.6, .8]]) { const p = L(x, .3, z); P.push([p.x, Math.max(p.y, h(p.x, p.z) + .25), p.z, face + Math.PI + a]); }
  people(G, k.GL, P);
  const peak = V3(o.cx, h(o.cx, o.cz), o.cz);
  return { point: L(0, 3, 0), wide: { target: V3(peak.x + fx * 40, peak.y - 95, peak.z + fz * 40), cam: V3(peak.x + fx * 560 + fz * 210, peak.y - 20, peak.z + fz * 560 - fx * 210) }, cave: { target: L(0, 1.75, 0), cam: L(.9, 2.2, 8.6) }, h, title: 'غار حراء' };
}
function thawr(k, G, low) {
  const o = { cx: 1848, cz: 5285.3, R: 1050, relief: 215, pow: 1.1, knob: 62, k0: .03, k1: .24, seed: 17, cave: { ang: -2.7, r: 42, up: 0, face: -2.7 } };
  const T = mountain(G, k.H, o, low), { h, C, fx, fz } = T, face = o.cave.face, r = rng(8), y = C.y, L = (lx, ly, lz) => V3(C.x + lx * fz + lz * fx, y + ly, C.z - lx * fx + lz * fz);
  const mat = rockMat();
  // صخرة مجوّفة كالقارب المقلوب، وفتحتها منخفضة
  caveShell(G, { at: L(0, .25, -2.6), rot: face, s: [4.6, 2.5, 3.9], seed: 11, floor: .03, cut: 'vPs.z > .8 && vPs.y < .92 - .55 * pow(abs(vPs.x) / 1.3, 2.2) + .2 * (fxN(vec2(vPs.x * 2.4, 1.)) - .5) && abs(vPs.x) < 1.45' });
  const B = [boulder(71, 7), boulder(84, 7)], put = (i, p, s, e) => { const m = new THREE.Mesh(B[i], mat); m.position.copy(p); m.scale.set(...s); m.rotation.set(e[0], face + e[1], e[2]); m.castShadow = m.receiveShadow = true; G.add(m); };
  put(0, L(-4.9, .6, -.2), [1.9, 1.5, 2], [0, .4, .1]); put(1, L(5.1, .7, -.6), [2, 1.7, 2.3], [0, 1.3, 0]); put(1, L(-3.3, .1, 2.6), [.9, .6, .8], [0, .2, 0]); put(0, L(3.2, .1, 2.9), [1.1, .6, .9], [0, 2, 0]); put(0, L(-7, 1.6, -5), [3.4, 3, 3.6], [0, 1, 0]); put(1, L(6.6, 1.8, -6), [3.6, 3.4, 3.2], [.1, .2, 0]);
  const S = stairs(G, h, C, { a0: face - .45, len: 620, swing: .3, turns: 11, w: 2.2 });
  scatter(G, h, C, 520, low ? 480 : 1000, 19, { max: 3.8, avoid: (x, z) => S.near(x, z) || Math.hypot(x - C.x - fx * 3, z - C.z - fz * 3) < 7.5 });
  const P = []; for (let i = 0; i < 18; i++) { const t = S.tops[Math.floor((.12 + .86 * r()) * (S.tops.length - 1))]; P.push([t[0] + (r() - .5), t[1], t[2] + (r() - .5), t[3] + (r() < .3 ? Math.PI : 0)]); }
  for (const [x, z, a] of [[-2.6, 3.2, .3], [-3.4, 4, .5], [3.7, 4.6, -.8]]) { const p = L(x, 0, z); P.push([p.x, h(p.x, p.z) + .25, p.z, face + Math.PI + a]); }
  people(G, k.GL, P);
  const peak = V3(o.cx, h(o.cx, o.cz), o.cz);
  return { point: L(0, 3, 0), wide: { target: V3(peak.x + fx * 60, peak.y - 110, peak.z + fz * 60), cam: V3(peak.x + fx * 700 - fz * 260, peak.y + 10, peak.z + fz * 700 + fx * 260) }, cave: { target: L(0, .95, 0), cam: L(.7, 1.8, 8.2) }, h, title: 'غار ثور' };
}

// ---------- مقبرة المعلاة ----------
const PLOT = [[452, -607], [512, -626], [716, -626], [745, -668], [704, -728], [545, -812], [500, -792], [462, -700]];
const inside = (x, z, P = PLOT) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [a, b] = P[i], [d, e] = P[j]; if ((b > z) !== (e > z) && x < (d - a) * (z - b) / (e - b) + a) c = !c; } return c; };
const edgeD = (x, z) => { let m = 1e9; for (let i = 0; i < PLOT.length; i++) { const [a, b] = PLOT[i], [c, d] = PLOT[(i + 1) % PLOT.length], t = clamp(((x - a) * (c - a) + (z - b) * (d - b)) / ((c - a) ** 2 + (d - b) ** 2), 0, 1); m = Math.min(m, Math.hypot(a + (c - a) * t - x, b + (d - b) * t - z)); } return m; };
// ارتفاع السطح المعروض نفسه (تضاريس وطرق) داخل مستطيل، من مثلثاته مباشرة
function exact(objs, x0, x1, z0, z1, fb) {
  const T = [], a = V3(0, 0, 0), b = V3(0, 0, 0), c = V3(0, 0, 0), S = 16, nx = Math.ceil((x1 - x0) / S), nz = Math.ceil((z1 - z0) / S), cell = Array.from({ length: nx * nz }, () => []);
  (objs || []).forEach(o => { o.updateWorldMatrix(true, true); o.traverse(m => { if (!m.isMesh || m.isInstancedMesh) return; const p = m.geometry.attributes.position, ix = m.geometry.index, n = ix ? ix.count : p.count, I = (i) => ix ? ix.getX(i) : i;
    for (let i = 0; i < n; i += 3) { a.fromBufferAttribute(p, I(i)).applyMatrix4(m.matrixWorld); b.fromBufferAttribute(p, I(i + 1)).applyMatrix4(m.matrixWorld); c.fromBufferAttribute(p, I(i + 2)).applyMatrix4(m.matrixWorld);
      const ax = Math.min(a.x, b.x, c.x), bx = Math.max(a.x, b.x, c.x), az = Math.min(a.z, b.z, c.z), bz = Math.max(a.z, b.z, c.z); if (bx < x0 || ax > x1 || bz < z0 || az > z1) continue;
      const t = [a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z]; T.push(t); for (let i2 = clamp(Math.floor((ax - x0) / S), 0, nx - 1); i2 <= clamp(Math.floor((bx - x0) / S), 0, nx - 1); i2++) for (let j = clamp(Math.floor((az - z0) / S), 0, nz - 1); j <= clamp(Math.floor((bz - z0) / S), 0, nz - 1); j++) cell[j * nx + i2].push(t); } }); });
  return (x, z) => { let y = -1e9; const i = Math.floor((x - x0) / S), j = Math.floor((z - z0) / S); if (i >= 0 && j >= 0 && i < nx && j < nz) for (const t of cell[j * nx + i]) { const d = (t[5] - t[8]) * (t[0] - t[6]) + (t[6] - t[3]) * (t[2] - t[8]); if (Math.abs(d) < 1e-9) continue; const u = ((t[5] - t[8]) * (x - t[6]) + (t[6] - t[3]) * (z - t[8])) / d, v = ((t[8] - t[2]) * (x - t[6]) + (t[0] - t[6]) * (z - t[8])) / d; if (u >= -1e-4 && v >= -1e-4 && u + v <= 1.0002) y = Math.max(y, u * t[1] + v * t[4] + (1 - u - v) * t[7]); } return y > -1e8 ? y : fb(x, z); };
}
function maala(k, G, low) {
  const h = exact(k.terrain, 440, 760, -830, -500, k.ground), r = rng(5), c = [610, -705], n = Math.hypot(...c), v = [-c[0] / n, -c[1] / n], u = [-v[1], v[0]];   // v نحو الكعبة، فالميت على جنبه مستقبلاً القبلة
  const L = [], du = 3.3, dv = 1.75, paths = [];
  for (let j = -80; j < 80; j++) for (let i = -60; i < 60; i++) { if (((j % 14) + 14) % 14 < 2 || ((i % 16) + 16) % 16 === 0) continue; const x = c[0] + u[0] * i * du + v[0] * j * dv + (r() - .5) * .25, z = c[1] + u[1] * i * du + v[1] * j * dv + (r() - .5) * .25; if (inside(x, z) && edgeD(x, z) > 6 && r() > .05 && !k.busy?.(x, z)) L.push([x, z]); }
  const N = L.length, rot = Math.atan2(u[0], u[1]), M = new THREE.Matrix4(), q = new THREE.Quaternion(), up = V3(0, 1, 0), I = V3(1, 1, 1), col = new THREE.Color();
  const curb = new THREE.InstancedMesh(new THREE.BoxGeometry(1.12, .5, 2.35), new THREE.MeshStandardMaterial({ color: 0xcfc6b6, roughness: .95 }), N), fill = new THREE.InstancedMesh(new THREE.BoxGeometry(.86, .5, 2.08), new THREE.MeshStandardMaterial({ color: 0x927e67, roughness: 1 }), N), stone = new THREE.InstancedMesh(boulder(3, 0), new THREE.MeshStandardMaterial({ color: 0x8d8478, roughness: 1 }), N * 2);
  L.forEach(([x, z], i) => { const y = h(x, z), e = (h(x + u[0], z + u[1]) - h(x - u[0], z - u[1])) / 2; q.setFromEuler(new THREE.Euler(-Math.atan(e), rot, 0, 'YXZ')); curb.setMatrixAt(i, M.compose(V3(x, y - .02, z), q, I)); fill.setMatrixAt(i, M.compose(V3(x, y + .03 + r() * .05, z), q, I)); fill.setColorAt(i, col.setScalar(.8 + r() * .4)); curb.setColorAt(i, col.setScalar(.82 + r() * .22));
    [-1, 1].forEach((s, j) => stone.setMatrixAt(i * 2 + j, M.compose(V3(x + u[0] * s * .95, y + .36 + s * e * .95, z + u[1] * s * .95), q, V3(.17, .24 + r() * .1, .13)))); });
  for (const m of [curb, fill, stone]) { m.receiveShadow = true; m.castShadow = !low; m.computeBoundingSphere(); G.add(m); }
  // السور والبوابة
  const wm = new THREE.MeshStandardMaterial({ color: 0xe6ddcb, roughness: .9 }), cap = new THREE.MeshStandardMaterial({ color: 0xc9bda6, roughness: .9 }), seg = [];
  for (let i = 0; i < PLOT.length; i++) { const [a, b] = PLOT[i], [d, e] = PLOT[(i + 1) % PLOT.length], l = Math.hypot(d - a, e - b), k2 = Math.round(l / 6); for (let j = 0; j < k2; j++) { const x = lerp(a, d, (j + .5) / k2), z = lerp(b, e, (j + .5) / k2); if (i === 1 && Math.abs(x - 610) < 9) continue; seg.push([x, z, Math.atan2(d - a, e - b), l / k2]); } }
  const W = new THREE.InstancedMesh(new THREE.BoxGeometry(.4, 5, 1), wm, seg.length), Cp = new THREE.InstancedMesh(new THREE.BoxGeometry(.56, .16, 1), cap, seg.length), Pl = new THREE.InstancedMesh(new THREE.BoxGeometry(.7, 5.5, .7), wm, seg.length);
  seg.forEach(([x, z, a, l], i) => { const y = Math.max(h(x, z), h(x + Math.sin(a) * l / 2, z + Math.cos(a) * l / 2), h(x - Math.sin(a) * l / 2, z - Math.cos(a) * l / 2)); q.setFromAxisAngle(up, a); W.setMatrixAt(i, M.compose(V3(x, y - .1, z), q, V3(1, 1, l + .1))); Cp.setMatrixAt(i, M.compose(V3(x, y + 2.45, z), q, V3(1, 1, l + .1))); Pl.setMatrixAt(i, M.compose(V3(x - Math.sin(a) * l / 2, y - .05, z - Math.cos(a) * l / 2), q, I)); });
  for (const m of [W, Cp, Pl]) { m.castShadow = m.receiveShadow = true; m.computeBoundingSphere(); G.add(m); }
  const gy = h(610, -626), box = (w, H, d, x, y, z, m) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, H, d), m); b.position.set(x, y, z); b.castShadow = b.receiveShadow = true; G.add(b); };
  box(2, 7, 2, 601.5, gy + 3, -626, wm); box(2, 7, 2, 618.5, gy + 3, -626, wm); box(19, 1.8, 2.2, 610, gy + 7.2, -626, wm); box(19.6, .3, 2.7, 610, gy + 8.2, -626, cap);
  const tx = k.canvasTex(1024, 128, (g, w, H) => { g.fillStyle = '#e6ddcb'; g.fillRect(0, 0, w, H); g.fillStyle = '#4a3b22'; g.font = `700 84px Amiri, serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('مقبرة المعلاة', w / 2, H / 2 + 4); });
  for (const s of [1, -1]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(12, 1.5), new THREE.MeshStandardMaterial({ map: tx, roughness: .9 })); p.position.set(610, gy + 7.2, -626 + s * 1.12); p.rotation.y = s > 0 ? 0 : Math.PI; G.add(p); }
  // مظلات صغيرة وزوّار يسلّمون ويدعون
  const post = new THREE.MeshStandardMaterial({ color: 0x8b8b86, metalness: .4, roughness: .5 }), can = new THREE.MeshStandardMaterial({ color: 0xf1eadb, roughness: .8, side: THREE.DoubleSide }), PP = [];
  for (const [x, z] of [[592, -640], [648, -640], [560, -700]]) { const y = h(x, z); for (const [a, b] of [[-3, -2], [3, -2], [-3, 2], [3, 2]]) box(.14, 3.2, .14, x + a, y + 1.6, z + b, post); box(7, .12, 5, x, y + 3.25, z, can); }
  for (let i = 0; i < 34; i++) { const x = 560 + r() * 110, z = -632 - r() * 30; if (inside(x, z) && !L.some(p => (p[0] - x) ** 2 + (p[1] - z) ** 2 < 1.3)) PP.push([x, h(x, z), z, Math.PI + (r() - .5) * 1.4]); }
  people(G, k.GL, PP); void paths;
  const gz = (x, z, a) => V3(x, h(x, z) + a, z);
  return { point: gz(610, -700, 12), wide: { target: gz(605, -700, 0), cam: gz(560, -520, 78) }, cave: { target: gz(606, -668, .8), cam: gz(622, -634, 5.2) }, title: 'مقبرة المعلاة' };
}

const BUILD = { hira, thawr, maala };
/** مدير المواضع: يبني الموضع عند أول زيارة، ويُظهر ما اختير فقط. */
export function sites(k, low) {
  const built = {}; let cur = null;
  return {
    has: (id) => !!BUILD[id],
    open(id) { if (!built[id]) { ORG.value.copy(id === 'hira' ? V3(3907, 200, -3466) : id === 'thawr' ? V3(1848, 200, 5285) : V3(610, 20, -700)); const g = new THREE.Group(); g.name = 'site-' + id; k.scene.add(g); built[id] = { ...BUILD[id](k, g, low), g }; } if (cur && cur !== id) built[cur].g.visible = cur === 'maala'; built[id].g.visible = true; cur = id; return built[id]; },
    hide() { if (cur) built[cur].g.visible = cur === 'maala'; cur = null; },
    get cur() { return cur; },
  };
}
