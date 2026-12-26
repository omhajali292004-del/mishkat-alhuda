// =====================================================================
//  الجموع: أشخاص حقيقيون (رجال بالإحرام مكشوفو الرؤوس، ونساء بثيابهن الساترة) بقماش محاكى،
//  يمشون على كرت الشاشة بخطوة محسوبة من المسافة فلا تنزلق أقدامهم. القريب من الكاميرا أكثر تفصيلاً.
// =====================================================================
import * as THREE from 'three';

export function openCrowd(buf) {
  const dv = new DataView(buf), hl = dv.getUint32(4, true), H = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 8, hl))), o = 8 + hl, S = 2.4 / 65535, figs = {};
  for (const f of H.figs) figs[f.k] = f.lod.map(L => ({ nv: L.nv, index: new Uint16Array(buf.slice(o + L.i, o + L.i + L.nt * 6)), pos: new Uint16Array(buf.slice(o + L.p, o + L.p + H.nf * L.nv * 6)), col: new Uint8Array(buf.slice(o + L.c, o + L.c + L.nv * 4)) }));
  return { nf: H.nf, figs, S, geo: new Map() };
}
/** هندسة مستوى واحد: وضع الوقوف + نسيج لقطات المشي (موضع واتجاه) */
function build(K, k, l) {
  const id = k + l; if (K.geo.has(id)) return K.geo.get(id); const L = K.figs[k][l], n = L.nv, nf = K.nf, I = L.index, P = new Float32Array(nf * n * 3), N = new Float32Array(nf * n * 3); for (let i = 0; i < P.length; i++) P[i] = L.pos[i] * K.S + [-1.2, -.1, -1.2][i % 3];
  for (let f = 0; f < nf; f++) { const o = f * n * 3; for (let i = 0; i < I.length; i += 3) { const a = o + I[i] * 3, b = o + I[i + 1] * 3, c = o + I[i + 2] * 3, ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; for (const q of [a, b, c]) { N[q] += x; N[q + 1] += y; N[q + 2] += z; } } for (let i = 0; i < n; i++) { const q = o + i * 3, r = 1 / (Math.hypot(N[q], N[q + 1], N[q + 2]) || 1); N[q] *= r; N[q + 1] *= r; N[q + 2] *= r; } }
  const T = new Float32Array(n * (nf - 1) * 2 * 4); for (let f = 1; f < nf; f++) for (let i = 0; i < n; i++) { const a = (f * n + i) * 3, t = ((f - 1) * 2 * n + i) * 4; for (let j = 0; j < 3; j++) { T[t + j] = P[a + j]; T[t + n * 4 + j] = N[a + j]; } }
  const tex = new THREE.DataTexture(T, n, (nf - 1) * 2, THREE.RGBAFormat, THREE.FloatType); tex.minFilter = tex.magFilter = THREE.NearestFilter; tex.generateMipmaps = false; tex.needsUpdate = true;
  const g = new THREE.BufferGeometry(), C = new Float32Array(n * 3), F = new Float32Array(n); for (let i = 0; i < n; i++) { for (let j = 0; j < 3; j++) C[i * 3 + j] = (L.col[i * 4 + j] / 255) ** 2.2; F[i] = Math.round(L.col[i * 4 + 3] / 85); } g.setAttribute('position', new THREE.BufferAttribute(P.slice(0, n * 3), 3)); g.setAttribute('normal', new THREE.BufferAttribute(N.slice(0, n * 3), 3)); g.setAttribute('color', new THREE.BufferAttribute(C, 3)); g.setAttribute('aK', new THREE.BufferAttribute(F, 1)); g.setIndex(new THREE.BufferAttribute(I, 1));
  const r = { g, tex, nf: nf - 1 }; K.geo.set(id, r); return r;
}
const VS = (nf) => `attribute float aPh; uniform highp sampler2D tV; vec3 vaP, vaN; void vat() { float f = fract(aPh) * ${nf}.; int a = int(f), b = a + 1 >= ${nf} ? 0 : a + 1; float k = f - float(a); vaP = mix(texelFetch(tV, ivec2(gl_VertexID, a * 2), 0).xyz, texelFetch(tV, ivec2(gl_VertexID, b * 2), 0).xyz, k); vaN = mix(texelFetch(tV, ivec2(gl_VertexID, a * 2 + 1), 0).xyz, texelFetch(tV, ivec2(gl_VertexID, b * 2 + 1), 0).xyz, k); if (aPh < 0.) { vaP = position; vaN = normal; } }`;
function material(B, walk, depth) {
  const m = depth ? new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }) : new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .88, side: THREE.DoubleSide });
  m.onBeforeCompile = (s) => {
    if (walk) { s.uniforms.tV = { value: B.tex }; s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${depth ? 'attribute vec3 normal_;' : ''}${VS(B.nf)}`.replace('attribute vec3 normal_;', '')).replace('#include <begin_vertex>', 'vat(); vec3 transformed = vaP;'); if (!depth) s.vertexShader = s.vertexShader.replace('#include <beginnormal_vertex>', 'vat(); vec3 objectNormal = normalize(vaN);'); }
    if (depth) return; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aK; attribute vec3 aA, aB, aS; varying vec3 vT;').replace('#include <begin_vertex>', walk ? '#include <begin_vertex>' : '#include <begin_vertex>').replace('#include <color_vertex>', '#include <color_vertex>\nvT = aK < .5 ? aS : aK < 1.5 ? aA : aB;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vT;').replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= vT;');
  }; m.customProgramCacheKey = () => `crowd${depth ? 'd' : ''}${walk ? B.nf : ''}`; return m;
}
// ألوان ثياب النساء: الخمار ثم العباءة (هادئة غير لافتة)
const FC = [[0x23222a, 0x1d1c23], [0xefeae0, 0xefeae0], [0x23222a, 0x1d1c23], [0xd9cfbf, 0x4a4854], [0xe9e4da, 0x2a2930], [0x5b6472, 0x3a4150], [0xc9bfae, 0x5a5048], [0xf2efe8, 0xe6e0d4], [0x3d3a45, 0x2c2a33]];
let cam = null, hero = null; export const setCrowdCam = (c) => { cam = c; }; export const setCrowdHero = (p) => { hero = p; };   // لا يقف أحد ملاصقاً لصاحب المشهد
let blobT = null; const blobTex = () => { if (!blobT) { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), q = g.createRadialGradient(32, 32, 1, 32, 32, 32); q.addColorStop(0, 'rgba(0,0,0,.42)'); q.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = q; g.fillRect(0, 0, 64, 64); blobT = new THREE.CanvasTexture(c); } return blobT; };

/** mix: نسب الأصناف {mi, mt, f, th} */
export function realCrowd(K, n, { mix = { mi: .62, f: .38 }, walk = false, quality = 'med' } = {}) {
  const root = new THREE.Group(), R = (() => { let s = 7919 + n; return () => ((s = (s * 16807) % 2147483647) / 2147483647); })(), keys = Object.keys(mix).filter(k => mix[k] > 0 && K.figs[k]), tot = keys.reduce((a, k) => a + mix[k], 0), kind = new Uint8Array(n), slot = new Uint16Array(n), cnt = keys.map(() => 0);
  for (let i = 0; i < n; i++) { let r = R() * tot, j = 0; while (j < keys.length - 1 && (r -= mix[keys[j]]) > 0) j++; kind[i] = j; slot[i] = cnt[j]++; }
  const NH = quality === 'high' ? 36 : quality === 'med' ? 16 : 8, col = new THREE.Color(), X = new Float32Array(n * 5), ph = new Float32Array(n), far = [], hd = [], dyn = (a, s) => { const b = new THREE.InstancedBufferAttribute(a, s); b.setUsage(THREE.DynamicDrawUsage); return b; };
  const mk = (k, l, c) => { const B = build(K, k, l), g = new THREE.BufferGeometry(); for (const a of ['position', 'normal', 'color', 'aK']) g.setAttribute(a, B.g.attributes[a]); g.setIndex(B.g.index); for (const a of ['aA', 'aB', 'aS']) g.setAttribute(a, dyn(new Float32Array(c * 3), 3)); if (walk) g.setAttribute('aPh', dyn(new Float32Array(c), 1)); const m = new THREE.InstancedMesh(g, material(B, walk), c); m.frustumCulled = false; m.receiveShadow = true; m.castShadow = quality === 'high' || (quality === 'med' && l === 0); if (walk) m.customDepthMaterial = material(B, true, true); root.add(m); return m; };
  keys.forEach((k, j) => { far[j] = mk(k, 1, Math.max(1, cnt[j])); far[j].count = cnt[j]; hd[j] = mk(k, 0, NH); hd[j].count = 0; });
  // لون كل فرد
  const TA = new Float32Array(n * 9); for (let i = 0; i < n; i++) {
    const k = keys[kind[i]], put = (o, c) => { TA[i * 9 + o] = c.r; TA[i * 9 + o + 1] = c.g; TA[i * 9 + o + 2] = c.b; }; if (k === 'f') { const c = FC[Math.floor(R() * FC.length)]; put(0, col.set(c[0])); put(3, col.set(c[1])); } else { const v = .78 + R() * .10, w = R() * .035; col.setRGB(v, v * (1 - w * .5), v * (1 - w * 1.6)); put(0, col); if (k !== 'th') col.multiplyScalar(.95 + R() * .05); put(3, col); }
    const q = R(), t = q < .18 ? .42 : q < .45 ? .70 : q < .8 ? .95 : 1.18; col.setRGB(t * 1.04, t, t * .97); put(6, col); const g = far[kind[i]].geometry.attributes; g.aA.array.set(TA.subarray(i * 9, i * 9 + 3), slot[i] * 3); g.aB.array.set(TA.subarray(i * 9 + 3, i * 9 + 6), slot[i] * 3); g.aS.array.set(TA.subarray(i * 9 + 6, i * 9 + 9), slot[i] * 3); ph[i] = R();
  }
  let blob = null; if (quality !== 'high') { const g = new THREE.PlaneGeometry(.9, 1.0); g.rotateX(-Math.PI / 2); blob = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ map: blobTex(), transparent: true, depthWrite: false }), n); blob.frustumCulled = false; blob.renderOrder = 1; root.add(blob); }
  const M = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), near = keys.map(() => []), Z = new THREE.Matrix4().makeScale(0, 0, 0); let last = 0, moved = false;
  const place = (i) => { const o = i * 5; q.setFromAxisAngle(UP, X[o + 3]); s.setScalar(X[o + 4]); p.set(X[o], X[o + 1], X[o + 2]); return M.compose(p, q, s); };
  // لا يتداخل شخصان: كل متجاورين يتباعدان حتى يكون بينهما عرض الكتفين، ولا يلتصق أحد بصاحب المشهد
  const GAP = .66, RAW = walk ? new Float32Array(n * 2) : null; let B0 = null;
  const apart = (L, it, hr) => { for (let k = 0; k < it; k++) {
    L.sort((a, b) => X[a * 5] - X[b * 5]); let hit = 0; for (let a = 0; a < L.length; a++) { const i = L[a] * 5; for (let b = a + 1; b < L.length; b++) { const j = L[b] * 5, dx = X[j] - X[i]; if (dx > GAP) break; const dz = X[j + 2] - X[i + 2], d2 = dx * dx + dz * dz; if (d2 >= GAP * GAP || Math.abs(X[j + 1] - X[i + 1]) > 1.4) continue; const d = Math.sqrt(d2), u = (GAP - d) / 2, ux = d > .02 ? dx / d : .6, uz = d > .02 ? dz / d : .8; X[i] -= ux * u; X[i + 2] -= uz * u; X[j] += ux * u; X[j + 2] += uz * u; hit = 1; } }
    if (hero && hr) for (const v of L) { const i = v * 5, dx = X[i] - hero.x, dz = X[i + 2] - hero.z, d = Math.hypot(dx, dz); if (d < hr && Math.abs(X[i + 1] - hero.y) < 3) { const f = d < .02 ? 0 : hr / d; X[i] = hero.x + (f ? dx * f : hr); X[i + 2] = hero.z + dz * f; hit = 1; } } if (!hit) break; } };
  const lod = () => {
    const c = cam?.position; near.forEach(a => { a.length = 0; }); if (c) for (let i = 0; i < n; i++) { const o = i * 5, d = (c.x - X[o]) ** 2 + (c.y - X[o + 1] - 1) ** 2 + (c.z - X[o + 2]) ** 2; if (d < 900) near[kind[i]].push([d, i]); }
    keys.forEach((_, j) => { near[j].sort((a, b) => a[0] - b[0]); const H = hd[j], A = H.geometry.attributes, m = H.count = Math.min(NH, near[j].length); for (let k = 0; k < m; k++) { const i = near[j][k][1]; H.setMatrixAt(k, place(i)); far[j].setMatrixAt(slot[i], Z); A.aA.array.set(TA.subarray(i * 9, i * 9 + 3), k * 3); A.aB.array.set(TA.subarray(i * 9 + 3, i * 9 + 6), k * 3); A.aS.array.set(TA.subarray(i * 9 + 6, i * 9 + 9), k * 3); if (walk) A.aPh.array[k] = ph[i]; } H.instanceMatrix.needsUpdate = far[j].instanceMatrix.needsUpdate = true; A.aA.needsUpdate = A.aB.needsUpdate = A.aS.needsUpdate = true; if (walk) { A.aPh.needsUpdate = true; } });
  };
  const flush = () => { if (B0 && hero) { const L = []; for (let i = 0; i < n; i++) { const o = i * 5; X[o] = B0[i * 2]; X[o + 2] = B0[i * 2 + 1]; if (Math.hypot(X[o] - hero.x, X[o + 2] - hero.z) < 6) L.push(i); } if (L.length) apart(L, 5, 1.9); } for (let i = 0; i < n; i++) far[kind[i]].setMatrixAt(slot[i], place(i)); lod(); };
  if (!walk && far[0]) far[0].onBeforeRender = () => { const t = performance.now(); if (t - last > 420) { last = t; flush(); } };   // الجموع الساكنة: يتبدّل القريب مع حركة الكاميرا
  const Y0 = new Float32Array(n).fill(1e9);
  return {
    mesh: root, n, extra: [], kinds: () => keys.map((k, j) => [k, cnt[j]]),
    set(i, x, y, z, rot = 0, sc = 1) {
      const o = i * 5; if (keys[kind[i]] === 'f') sc *= .93; if (walk && Y0[i] < 1e8) { const d = Math.hypot(x - RAW[i * 2], z - RAW[i * 2 + 1]); if (d < 1.2) ph[i] = (ph[i] + d / (1.344 * sc)) % 1; } if (walk) { RAW[i * 2] = x; RAW[i * 2 + 1] = z; } Y0[i] = y; X[o] = x; X[o + 1] = y; X[o + 2] = z; X[o + 3] = rot; X[o + 4] = sc; const j = kind[i]; far[j].setMatrixAt(slot[i], place(i)); if (walk) far[j].geometry.attributes.aPh.array[slot[i]] = ph[i];
      if (blob) { M.elements[13] += .025; blob.setMatrixAt(i, M); }
    },
    commit() {
      if (walk) { const c = cam?.position, L = []; if (c) for (let i = 0; i < n; i++) { const o = i * 5; if ((c.x - X[o]) ** 2 + (c.z - X[o + 2]) ** 2 < 260) L.push(i); } if (L.length > 1) { if (hero) { const ux = c.x - hero.x, uz = c.z - hero.z, l2 = ux * ux + uz * uz; if (l2 > 1 && l2 < 90 && c.y - hero.y < 6) for (const v of L) { const o = v * 5, px = X[o] - hero.x, pz = X[o + 2] - hero.z, t = Math.min(1.12, (px * ux + pz * uz) / l2); if (t < .05) continue; const ex = px - ux * t, ez = pz - uz * t, d = Math.hypot(ex, ez) || .01, R = 1.05 + .75 * t; if (d < R) { const q = (R - d) / d; X[o] += ex * q; X[o + 2] += ez * q; } } }   // لا يحجب أحد الرؤية
        apart(L, 3, 1.25); for (const i of L) { far[kind[i]].setMatrixAt(slot[i], place(i)); if (blob) { M.elements[13] += .025; blob.setMatrixAt(i, M); } } } }
      else { apart(Array.from({ length: n }, (_, i) => i), 4, 0); B0 = new Float32Array(n * 2); for (let i = 0; i < n; i++) { B0[i * 2] = X[i * 5]; B0[i * 2 + 1] = X[i * 5 + 2]; far[kind[i]].setMatrixAt(slot[i], place(i)); if (blob) { M.elements[13] += .025; blob.setMatrixAt(i, M); } } }
      lod(); if (walk) far.forEach(m => { m.geometry.attributes.aPh.needsUpdate = true; }); if (blob) blob.instanceMatrix.needsUpdate = true; void moved; },
  };
}
