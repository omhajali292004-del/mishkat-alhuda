// =====================================================================
//  تشغيل اللباس المحاكى (إحرام، اضطباع، عباءة وخمار، ثوب) فوق هيكل الشخص:
//  يقرأ شكل القماش لكل حركة، ويمزج بينها، ويلفّه مع العظام، ويبقيه فوق العضدين دائماً.
// =====================================================================
import * as THREE from 'three';
import { clothMaterial } from './sim3d-human.js';

const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q1 = 1 / 8192;
const _m = new THREE.Matrix4(), _d = V3(), _y = V3(), _z = V3(), _a = V3();
/** إطار يتبع اتجاه العضد دون التوائه */
function capeFrame(S, E, cq, sg, out) { _a.copy(E).sub(S).normalize(); _d.set(sg, .75, 0); if (cq) _d.applyQuaternion(cq); _d.addScaledVector(_a, -_d.dot(_a)).normalize(); _y.copy(_a).negate(); _z.crossVectors(_d, _y); return out.makeBasis(_d, _y, _z); }

export class Dress {
  /** d: ناتج loadDress ، colors: لون كل قطعة */
  constructor(d, colors, kind = 'dress') {
    this.d = d; const n = d.nv, N = n + d.nd, g = this.geo = new THREE.BufferGeometry(); this.N = N; this.P = new Float32Array(N * 3); this.Nr = new Float32Array(N * 3); this.C = new Float32Array(N * 3).fill(1); this.R = new Float32Array(n * 3); this.A = new Float32Array(n); this.S = null; this.w = 1;
    const at = (k, a, s) => { const b = new THREE.BufferAttribute(a, s); if (k !== 'uv') b.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, b); return b; }; this.aP = at('position', this.P, 3); this.aN = at('normal', this.Nr, 3); this.aC = at('color', this.C, 3); at('uv', d.uv, 2); g.setIndex(new THREE.BufferAttribute(d.index, 1));
    this.colors(colors); this.M = new Float32Array(58 * 12); const used = new Uint8Array(58); for (let i = 0; i < n * 4; i++) if (d.bw[i]) used[d.bi[i]] = 1; this.used = [...used.keys()].filter(i => used[i] && i < 56); this.capes = [0, 1].filter(i => used[d.cape[i]]);
    this.fat = 0; const up = []; for (let i = 0; i < n; i++) if (d.part[i] > 0) up.push(i); this.near = [up, up];
    if (kind === 'thobe') { const a = new Uint8Array(N * 4); for (let i = 0; i < n; i++) { a[i * 4] = d.part[i] & 1 ? 255 : 0; a[i * 4 + 1] = d.part[i] & 2 ? 255 : 0; } g.setAttribute('color_1', new THREE.BufferAttribute(a, 4, true)); this.pi = new Uint8Array(n); }
    const m = this.mesh = new THREE.Mesh(g, clothMaterial(0xffffff, kind)); m.frustumCulled = false; m.castShadow = m.receiveShadow = true; this.by = new Map(d.clips.map(c => [c.name, c])); this.cur = [0, 0, 0]; this.frame('stand', 0);
  }
  colors(c) { const d = this.d; this.pc = (c || [0xf4f1e8]).map(x => new THREE.Color(x)); this.pi = d.part; if (this.pc.length > 1 && !this.pc[0].equals(this.pc[1])) { const p = this.pi = d.part.slice(); for (let i = 0; i < d.nv; i++) if (!p[i] && d.uv[i * 2 + 1] < .30) p[i] = 1; } }   // ما تحت الخمار من أعلى العباءة بلونه
  has(k) { return this.by.has(k); }
  end(k) { return this.by.get(k)?.T || 0; }
  /** يختار إطارين متجاورين من حركة عند زمنها */
  frame(name, t, loop = false) {
    const c = this.by.get(name); if (!c) return false; const T = this.d.t, a = c.a, n = c.n;
    if (loop) { const x = (t - Math.floor(t)) * n, i = Math.floor(x) % n; this.cur = [a + i, a + (i + 1) % n, x - Math.floor(x)]; return true; }
    if (n === 1) { this.cur = [a, a, 0]; return true; } let i = 0; while (i < n - 2 && t >= T[a + i + 1]) i++; const t0 = T[a + i], t1 = T[a + i + 1]; this.cur = [a + i, a + i + 1, Math.min(1, Math.max(0, (t - t0) / Math.max(1e-4, t1 - t0)))]; return true;
  }
  /** يحفظ الشكل الحالي ليُمزج منه إلى ما بعده (w من ٠ إلى ١) */
  mark() { const n = this.d.nv; this.S ||= new Float32Array(n * 3); this.SA ||= new Float32Array(n); this.S.set(this.R); this.SA.set(this.A); this.w = 0; }
  mix() {
    const { frames: F, ao, nv: n } = this.d, [f0, f1, k] = this.cur, a = f0 * n, b = f1 * n, R = this.R, A = this.A, k1 = k * Q1, k0 = (1 - k) * Q1, w = this.w; if (w >= 1) { for (let i = 0, m = n * 3, p = a * 3, q = b * 3; i < m; i++) R[i] = F[p + i] * k0 + F[q + i] * k1; for (let i = 0; i < n; i++) A[i] = (ao[a + i] * (1 - k) + ao[b + i] * k) / 255; return; }
    const S = this.S, SA = this.SA, u = 1 - w, w0 = k0 * w, w1 = k1 * w; for (let i = 0, m = n * 3, p = a * 3, q = b * 3; i < m; i++) R[i] = S[i] * u + F[p + i] * w0 + F[q + i] * w1; for (let i = 0; i < n; i++) A[i] = SA[i] * u + (ao[a + i] * (1 - k) + ao[b + i] * k) / 255 * w;
  }
  bones(rig) {
    const M = this.M, nm = this.d.bones; for (const b of this.used) { const k = nm[b], e = _m.makeRotationFromQuaternion(rig.q[k]).elements, p = rig.p[k], r = rig.rest[k], o = b * 12; for (let i = 0; i < 3; i++) { M[o + i * 4] = e[i]; M[o + i * 4 + 1] = e[i + 4]; M[o + i * 4 + 2] = e[i + 8]; M[o + i * 4 + 3] = (i === 0 ? p.x : i === 1 ? p.y : p.z) - (e[i] * r.x + e[i + 4] * r.y + e[i + 8] * r.z); } }
    for (const s of this.capes) { const S = s ? 'L' : 'R', sg = s ? -1 : 1; this.c0 ||= []; const inv = this.c0[s] ||= capeFrame(rig.rest['arm' + S], rig.rest['fore' + S], null, sg, new THREE.Matrix4()).transpose(); const e = capeFrame(rig.p['arm' + S], rig.p['fore' + S], rig.q.chest, sg, _m).multiply(inv).elements, p = rig.p['arm' + S], r = rig.rest['arm' + S], o = this.d.cape[s] * 12; for (let i = 0; i < 3; i++) { M[o + i * 4] = e[i]; M[o + i * 4 + 1] = e[i + 4]; M[o + i * 4 + 2] = e[i + 8]; M[o + i * 4 + 3] = (i === 0 ? p.x : i === 1 ? p.y : p.z) - (e[i] * r.x + e[i + 4] * r.y + e[i + 8] * r.z); } }
  }
  update(rig) {
    this.mix(); this.bones(rig); const { nv: n, nd, bi, bw, ds, dt, index: I, nb } = this.d, R = this.R, P = this.P, M = this.M, Nr = this.Nr;
    for (let i = 0; i < n; i++) {
      const c = i * 4, d = i * 3, x = R[d], y = R[d + 1], z = R[d + 2]; let a = 0, b = 0, e = 0; for (let k = 0; k < 4; k++) { const w = bw[c + k]; if (!w) continue; const o = bi[c + k] * 12; a += w * (M[o] * x + M[o + 1] * y + M[o + 2] * z + M[o + 3]); b += w * (M[o + 4] * x + M[o + 5] * y + M[o + 6] * z + M[o + 7]); e += w * (M[o + 8] * x + M[o + 9] * y + M[o + 10] * z + M[o + 11]); }
      P[d] = a / 255; P[d + 1] = Math.max(.004, b / 255); P[d + 2] = e / 255;
    }
    // العضد لا يخرج من تحت القماش
    for (const s of this.capes) {
      const S = s ? 'L' : 'R', a = rig.p['arm' + S], b = rig.p['fore' + S], h = rig.p['hand' + S]; for (const [A, B, t0, t1, r0, r1] of [[a, b, .3, 1.04, .060, .057], [b, h, -.06, .36, .057, .049]]) {
        const ux = B.x - A.x, uy = B.y - A.y, uz = B.z - A.z, l2 = ux * ux + uy * uy + uz * uz; for (const i of this.near[s]) { const d = i * 3, x = P[d] - A.x, y = P[d + 1] - A.y, z = P[d + 2] - A.z, t = (x * ux + y * uy + z * uz) / l2; if (t < t0 || t > t1) continue; const cx = x - ux * t, cy = y - uy * t, cz = z - uz * t, r = Math.hypot(cx, cy, cz), rr = r0 + (r1 - r0) * (t - t0) / (t1 - t0) + this.fat; if (r < rr && r > .008) { const q = rr / r - 1; P[d] += cx * q; P[d + 1] += cy * q; P[d + 2] += cz * q; } }
      }
    }
    // الاتجاهات
    Nr.fill(0); const acc = (a, b) => { for (let i = a; i < b; i += 3) { const p = I[i] * 3, q = I[i + 1] * 3, r = I[i + 2] * 3, ux = P[q] - P[p], uy = P[q + 1] - P[p + 1], uz = P[q + 2] - P[p + 2], vx = P[r] - P[p], vy = P[r + 1] - P[p + 1], vz = P[r + 2] - P[p + 2], nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; Nr[p] += nx; Nr[p + 1] += ny; Nr[p + 2] += nz; Nr[q] += nx; Nr[q + 1] += ny; Nr[q + 2] += nz; Nr[r] += nx; Nr[r + 1] += ny; Nr[r + 2] += nz; } }, unit = (a, b) => { for (let i = a * 3; i < b * 3; i += 3) { const l = 1 / (Math.hypot(Nr[i], Nr[i + 1], Nr[i + 2]) || 1); Nr[i] *= l; Nr[i + 1] *= l; Nr[i + 2] *= l; } };
    acc(0, nb); unit(0, n);
    // الثنيات وطرف القماش الملتفّ
    for (let j = 0; j < nd; j++) { const a = ds[j * 2] * 3, b = ds[j * 2 + 1] * 3, t = dt[j * 2] / 255, u = 1 - t, o = dt[j * 2 + 1] * 1e-4, d = (n + j) * 3; for (let k = 0; k < 3; k++) { P[d + k] = P[a + k] * u + P[b + k] * t + (Nr[a + k] * u + Nr[b + k] * t) * o; } }
    acc(nb, I.length); unit(n, n + nd); for (let j = 0; j < nd; j++) if (dt[j * 2 + 1] > 0) { const a = ds[j * 2] * 3, b = ds[j * 2 + 1] * 3, t = dt[j * 2] / 255, d = (n + j) * 3; for (let k = 0; k < 3; k++) Nr[d + k] = Nr[a + k] * (1 - t) + Nr[b + k] * t; } unit(0, n);
    // اللون والظل
    const C = this.C, A = this.A, pc = this.pc, pi = this.pi; for (let i = 0; i < n; i++) { const c = pc[pi[i]] || pc[0], s = A[i], d = i * 3; C[d] = c.r * s; C[d + 1] = c.g * s; C[d + 2] = c.b * s; } for (let j = 0; j < nd; j++) { const a = ds[j * 2] * 3, d = (n + j) * 3, s = dt[j * 2 + 1] < 0 ? .72 : 1; C[d] = C[a] * s; C[d + 1] = C[a + 1] * s; C[d + 2] = C[a + 2] * s; }
    this.aP.needsUpdate = this.aN.needsUpdate = this.aC.needsUpdate = true;
  }
}
