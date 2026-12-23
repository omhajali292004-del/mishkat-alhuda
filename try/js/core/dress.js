// =====================================================================
//  لباس محاكى على هيكل الشخص (إحرام، عباءة وخمار): مواضع القماش محفوظة في وضعية الأصل،
//  فيُلفّ مع العظام مثل الجلد ويُمزج بين الحركات بلا قفز. الحساب على المعالج في كل إطار.
// =====================================================================
import { unpack } from './cloth.js';

/** يفك الملف كله. يعيد {nf, nv, frames: Int16Array(nf*nv*3), ao: Uint8Array(nf*nv), …} */
export function openDress(buf) {
  const u = unpack(buf), { H, index, uv, fl, mean, tt, CS, C, B, as, ai } = u, { nf, nv, K, S, MS, nd, ndq } = H; u.skip();
  const bi = u.sec(Uint8Array, nv * 4), bw = u.sec(Uint8Array, nv * 4), ds = u.sec(Uint16Array, nd * 2), dt = u.sec(Int16Array, nd * 2), dq = u.sec(Uint16Array, ndq * 4);
  const frames = new Int16Array(nf * nv * 3), ao = new Uint8Array(nf * nv), X = new Float32Array(nv * 4), Y = new Float32Array(nv * 3), m = nv * 4, inn = new Uint8Array(nv); for (let i = 0; i < nv; i++) inn[i] = as[i + 1] - as[i] >= 4 ? 1 : 0;
  const lap = (src, sd, dst, dd, w) => { for (let i = 0; i < nv; i++) { const c = i * sd, d = i * dd; if (!inn[i]) { dst[d] = src[c]; dst[d + 1] = src[c + 1]; dst[d + 2] = src[c + 2]; continue; } const a = as[i], b = as[i + 1], n = b - a; let x = 0, y = 0, z = 0; for (let j = a; j < b; j++) { const q = ai[j] * sd; x += src[q]; y += src[q + 1]; z += src[q + 2]; } dst[d] = src[c] + (x / n - src[c]) * w; dst[d + 1] = src[c + 1] + (y / n - src[c + 1]) * w; dst[d + 2] = src[c + 2] + (z / n - src[c + 2]) * w; } }, Y2 = new Float32Array(nv * 3);
  for (let f = 0; f < nf; f++) {
    for (let i = 0; i < m; i++) X[i] = mean[i] * MS; for (let k = 0; k < K; k++) { const c = C[f * K + k] * CS[k]; if (Math.abs(c) < 1e-4) continue; const b = k * m; for (let i = 0; i < m; i++) X[i] += c * B[b + i]; }
    lap(X, 4, Y, 3, .5); lap(Y, 3, Y2, 3, -.52); const o = f * nv; for (let i = 0; i < nv; i++) { const d = (o + i) * 3; frames[d] = Math.round(Y2[i * 3] * 8192); frames[d + 1] = Math.round(Y2[i * 3 + 1] * 8192); frames[d + 2] = Math.round(Y2[i * 3 + 2] * 8192); ao[o + i] = Math.max(0, Math.min(255, Math.round(X[i * 4 + 3] / S * 255))); }
  }
  const UV = new Float32Array((nv + nd) * 2); for (let i = 0; i < nv * 2; i++) UV[i] = uv[i] / 8192; for (let i = 0; i < nd; i++) { const a = ds[i * 2] * 2, b = ds[i * 2 + 1] * 2, t = dt[i * 2] / 255; for (let k = 0; k < 2; k++) { let q = UV[b + k]; const p = UV[a + k]; if (Math.abs(q - p) > 2) q = p; UV[(nv + i) * 2 + k] = p + (q - p) * t; } }
  const di = new Uint16Array(ndq * 6); for (let i = 0; i < ndq; i++) { const [a, b, c, d] = dq.subarray(i * 4, i * 4 + 4); di.set([a, b, c, a, c, d], i * 6); }
  const all = new Uint16Array(index.length + di.length); all.set(index); all.set(di, index.length);
  return { nf, nv, nd, frames, ao, uv: UV, part: fl, index: all, nb: index.length, bi, bw, ds, dt, bones: H.bones, cape: H.cape, t: tt, clips: H.marks.map(x => ({ name: x[0], a: x[1], n: x[2], T: x[3] })) };
}
/** يفك في عامل خلفي إن أمكن */
export function loadDress(buf) {
  return new Promise((ok) => { const here = () => ok(openDress(buf)); try { const w = new Worker(new URL('../workers/cloth.js', import.meta.url), { type: 'module' }), cp = buf.slice(0); let done = false; w.onmessage = (e) => { done = true; w.terminate(); ok(e.data.dress); }; w.onerror = () => { if (!done) { done = true; w.terminate(); here(); } }; w.postMessage({ dress: cp }, [cp]); } catch { here(); } });
}
