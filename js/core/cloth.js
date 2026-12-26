// =====================================================================
//  الثوب المتحرك: يفكّ ملف الحركة المسجّلة (مركّبات أساسية + تنبؤ من الجيران + ترميز نطاقي)
//  ويُخرج لكل حركة نسيجاً فيه موضع كل رأس واتجاهه وظلّه في كل إطار. يعمل في عامل خلفي أو مباشرة.
// =====================================================================
export function unpack(buf) {
  const dv = new DataView(buf), hl = dv.getUint32(4, true), H = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 8, hl))), { nf, nv, nq, K, D, S, MS } = H; let o = 8 + hl;
  const sec = (T, n) => { const by = n * T.BYTES_PER_ELEMENT, a = new T(buf.slice(o, o + by)); o += by + (-by & 3); return a; };
  const F = sec(Uint16Array, nq * 4), uv = sec(Int16Array, nv * 2), fl = sec(Uint8Array, nv), mean = sec(Int16Array, nv * 4), tt = sec(Float32Array, nf), CS = sec(Float32Array, K), C = sec(Int16Array, nf * K), rc = new Uint8Array(buf, o, H.rc);
  const ix = []; for (let i = 0; i < nq; i++) { const a = F[i * 4], b = F[i * 4 + 1], c = F[i * 4 + 2], d = F[i * 4 + 3]; ix.push(a, b, c); if (d !== c) ix.push(a, c, d); }
  const index = new Uint16Array(ix);
  // جيران كل رأس السابقون له
  const pre = Array.from({ length: nv }, () => []); for (let i = 0; i < nq; i++) for (let a = 0; a < 4; a++) { const u = F[i * 4 + a], v = F[i * 4 + (a + 3) % 4]; if (u === v) continue; const hi = Math.max(u, v), lo = Math.min(u, v); if (!pre[hi].includes(lo)) pre[hi].push(lo); }
  const st = new Int32Array(nv + 1); for (let i = 0; i < nv; i++) st[i + 1] = st[i] + pre[i].length; const id = new Int32Array(st[nv]); for (let i = 0; i < nv; i++) id.set(pre[i], st[i]);
  // ---------- فك الترميز ----------
  let rg = 0xFFFFFFFF, cd = 0, p = 1; for (let i = 0; i < 4; i++) cd = ((cd * 256) + rc[p++]) >>> 0;
  const Z = [0, 1].map(() => new Uint16Array(8).fill(1024)), U = [0, 1].map(() => Array.from({ length: 8 }, () => new Uint16Array(16).fill(1024)));
  const bit = (a, i) => { const q = a[i], bd = (rg >>> 11) * q; let b; if (cd < bd) { rg = bd; a[i] = q + ((2048 - q) >> 5); b = 0; } else { cd -= bd; rg -= bd; a[i] = q - (q >> 5); b = 1; } while (rg < 16777216) { rg = (rg * 256) >>> 0; cd = ((cd * 256) + rc[p++]) >>> 0; } return b; };
  const raw = (n) => { let v = 0; for (let i = 0; i < n; i++) { rg >>>= 1; if (cd >= rg) { cd -= rg; v = v * 2 + 1; } else v *= 2; while (rg < 16777216) { rg = (rg * 256) >>> 0; cd = ((cd * 256) + rc[p++]) >>> 0; } } return v; };
  const B = new Float32Array(K * nv * 4), q = new Int32Array(nv), e = new Int32Array(nv);
  for (let k = 0; k < K; k++) for (let ch = 0; ch < 4; ch++) {
    const md = raw(1), z = Z[ch === 3 ? 1 : 0], us = U[ch === 3 ? 1 : 0];
    for (let i = 0; i < nv; i++) {
      const a = st[i], b = st[i + 1], n = b - a; let s = 0, w = 0; for (let j = a; j < b; j++) { s += e[id[j]]; w += q[id[j]]; }
      const m = n ? ((2 * s) / n) | 0 : 4, cx = m === 0 ? 0 : m <= 1 ? 1 : m <= 2 ? 2 : m <= 4 ? 3 : m <= 8 ? 4 : m <= 16 ? 5 : m <= 40 ? 6 : 7, sh = cx < 5 ? 0 : cx === 5 ? 1 : cx === 6 ? 3 : 5; let x = 0;
      if (bit(z, cx)) { const neg = raw(1), u = us[cx]; let hi = 0; for (;;) { if (hi < 15) { if (!bit(u, hi)) break; hi++; } else { hi = 15 + raw(16); break; } } x = (hi << sh) + (sh ? raw(sh) : 0) + 1; e[i] = x; if (neg) x = -x; } else e[i] = 0;
      q[i] = x + (md && n ? Math.floor(w / n + .5) : 0); B[(k * nv + i) * 4 + ch] = q[i] * D;
    }
  }
  // جيران كل رأس كلهم (لتنعيم أثر التقريب)
  const al = Array.from({ length: nv }, () => []); for (let i = 0; i < nv; i++) for (const u of pre[i]) { al[i].push(u); al[u].push(i); } const as = new Int32Array(nv + 1); for (let i = 0; i < nv; i++) as[i + 1] = as[i] + al[i].length; const ai = new Int32Array(as[nv]); for (let i = 0; i < nv; i++) ai.set(al[i], as[i]);
  const relax = (src, st4, dst, w) => { for (let i = 0; i < nv; i++) { const a = as[i], b = as[i + 1], n = b - a || 1; let x = 0, y = 0, z = 0; for (let j = a; j < b; j++) { const c = ai[j] * st4; x += src[c]; y += src[c + 1]; z += src[c + 2]; } const c = i * st4, d = i * 3; dst[d] = src[c] + (x / n - src[c]) * w; dst[d + 1] = src[c + 1] + (y / n - src[c + 1]) * w; dst[d + 2] = src[c + 2] + (z / n - src[c + 2]) * w; } };
  return { H, F, index, uv, fl, mean, tt, CS, C, B, as, ai, relax, sec, skip: () => { o += H.rc + (-H.rc & 3); } };
}
/** يفك الملف. يعيد {head, clip(name)}؛ وclip تُخرج {name, nf, W, H, data: Uint32Array, t: Float32Array} */
export function openCloth(buf) {
  const { H, index, uv, fl, mean, tt, CS, C, B, relax } = unpack(buf), { nv, K, S, MS } = H;
  const pos = new Float32Array(nv * 3), UV = new Float32Array(nv * 2), flag = new Uint8Array(nv * 4); for (let i = 0; i < nv; i++) { for (let k = 0; k < 3; k++) pos[i * 3 + k] = mean[i * 4 + k] * MS; UV[i * 2] = uv[i * 2] / 8192; UV[i * 2 + 1] = uv[i * 2 + 1] / 8192; flag[i * 4] = fl[i] & 1 ? 255 : 0; flag[i * 4 + 1] = fl[i] & 2 ? 255 : 0; }
  const head = { nv, index, pos, uv: UV, flag, clips: H.marks.map(m => ({ name: m[0], n: m[2], T: m[3] })) };
  // ---------- الإطارات ----------
  const NT = index.length, X = new Float32Array(nv * 4), N = new Float32Array(nv * 3), Y = new Float32Array(nv * 3), Y2 = new Float32Array(nv * 3), WD = 1024;
  const BX = [-1.1, 2.2, -.05, 1.9, -1.6, 2.6];   // المدى: س، ص، ع
  const clip = (nm) => {
    const [name, a, n, T] = H.marks.find(m => m[0] === nm);
    const HH = Math.ceil(n * nv / WD), out = new Uint32Array(WD * HH * 2);
    for (let f = 0; f < n; f++) {
      for (let i = 0; i < nv * 4; i++) X[i] = mean[i] * MS; for (let k = 0; k < K; k++) { const c = C[(a + f) * K + k] * CS[k]; if (Math.abs(c) < 1e-4) continue; const b = k * nv * 4; for (let i = 0, m = nv * 4; i < m; i++) X[i] += c * B[b + i]; }
      relax(X, 4, Y, .5); relax(Y, 3, Y2, -.52); for (let i = 0; i < nv; i++) { X[i * 4] = Y2[i * 3]; X[i * 4 + 1] = Y2[i * 3 + 1]; X[i * 4 + 2] = Y2[i * 3 + 2]; } relax(X, 4, Y2, .22);
      N.fill(0); for (let i = 0; i < NT; i += 3) { const A = index[i] * 3, b = index[i + 1] * 3, c = index[i + 2] * 3, ux = Y2[b] - Y2[A], uy = Y2[b + 1] - Y2[A + 1], uz = Y2[b + 2] - Y2[A + 2], vx = Y2[c] - Y2[A], vy = Y2[c + 1] - Y2[A + 1], vz = Y2[c + 2] - Y2[A + 2], nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; for (let j = 0; j < 3; j++) { const r = index[i + j] * 3; N[r] += nx; N[r + 1] += ny; N[r + 2] += nz; } }
      for (let i = 0; i < nv; i++) {
        const c = i * 4, px = Math.max(0, Math.min(16383, Math.round((X[c] - BX[0]) / BX[1] * 16383))), py = Math.max(0, Math.min(16383, Math.round((X[c + 1] - BX[2]) / BX[3] * 16383))), pz = Math.max(0, Math.min(16383, Math.round((X[c + 2] - BX[4]) / BX[5] * 16383))), ao = Math.max(0, Math.min(63, Math.round((X[c + 3] / S - .5) * 126)));
        let nx = N[i * 3], ny = N[i * 3 + 1], nz = N[i * 3 + 2]; const l = Math.abs(nx) + Math.abs(ny) + Math.abs(nz) || 1; nx /= l; ny /= l; nz /= l; if (nz < 0) { const t = (1 - Math.abs(ny)) * (nx >= 0 ? 1 : -1); ny = (1 - Math.abs(nx)) * (ny >= 0 ? 1 : -1); nx = t; }
        const ox = Math.round((nx * .5 + .5) * 255), oy = Math.round((ny * .5 + .5) * 255), w = (f * nv + i) * 2; out[w] = (px | py << 14 | (pz & 15) << 28) >>> 0; out[w + 1] = (pz >> 4 | ox << 10 | oy << 18 | ao << 26) >>> 0;
      }
    }
    return { name, nf: n, W: WD, H: HH, data: out, t: tt.slice(a, a + n), T };
  };
  return { head, clip };
}
/** يخرج الحركات واحدة بعد واحدة، والمطلوبة الآن أولاً */
export async function runCloth(buf, onHead, onClip, want = []) {
  const c = openCloth(buf); onHead(c.head); const left = c.head.clips.map(x => x.name); while (left.length) { const i = Math.max(0, left.indexOf(want.find(w => left.includes(w)))); onClip(c.clip(left.splice(i, 1)[0])); await new Promise(r => setTimeout(r, 0)); }
}
/** يفك في عامل خلفي إن أمكن. يعيد {head, clips: Map(name → Promise)} */
export function loadCloth(buf) {
  const wait = {}, clips = new Map(), P = (k) => { let r; const p = new Promise(x => { r = x; }); p.ok = r; return p; }; wait.head = P(); let names = [];
  const want = []; const head = (h) => { names = h.clips.map(c => c.name); names.forEach(n => { if (!clips.has(n)) clips.set(n, P()); }); wait.head.ok(h); }, clip = (c) => clips.get(c.name).ok(c), here = () => runCloth(buf, head, clip, want); let w = null, end = false;
  try { w = new Worker(new URL('../workers/cloth.js', import.meta.url), { type: 'module' }); const cp = buf.slice(0); let started = false; w.onmessage = (e) => { started = true; const m = e.data; if (m.head) head(m.head); else if (m.clip) clip(m.clip); else if (m.end) { end = true; w.terminate(); } }; w.onerror = () => { w.terminate(); w = null; if (!started) here(); }; w.postMessage({ buf: cp }, [cp]); } catch { w = null; here(); }
  return { head: wait.head, clips, want: (n) => { if (want[0] !== n && !end) { want.unshift(n); w?.postMessage({ want: n }); } } };
}
