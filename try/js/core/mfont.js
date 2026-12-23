// =====================================================================
//  خط مصحف المدينة: يُنزَّل من مصدره إلى جهاز القارئ ويُحفظ فيه.
//  يتأكد من سلامة الملف قبل استعماله، وإن تعذّر مصدر جرّب غيره، وإن رفض المتصفح
//  صيغته المضغوطة فكّها وأعطاه الخط نفسه بصيغته العادية.
// =====================================================================
import { CONFIG } from '../config.js';

const CACHE = 'mishkat-mushaf-font', file = (n) => `${n}${n.endsWith('QBSML') ? '' : '_W'}.woff2`, key = (n) => CONFIG.mushafFontBase[0] + file(n);
export const mushafFonts = ['QCF4_QBSML', ...Array.from({ length: 47 }, (_, i) => `QCF4_Hafs_${String(i + 1).padStart(2, '0')}`)];
/** آخر سبب للتعذّر: net (لم يصل الملف) أو face (رفضه المتصفح) */
export const fontWhy = { code: '' };

// ملف woff2 كامل: توقيعه وطوله المكتوب في أوله
const whole = (b) => { if (!b || b.byteLength < 48) return false; const d = new DataView(b); return d.getUint32(0) === 0x774F4632 && d.getUint32(8) === b.byteLength; };
const box = () => (globalThis.caches ? caches.open(CACHE).catch(() => null) : Promise.resolve(null));
async function pull(url, opt = {}) {   // يتوقف إن انقطع وصول البيانات ٩ ثوانٍ
  const ac = new AbortController(); let tm = setTimeout(() => ac.abort(), 9000); const beat = () => { clearTimeout(tm); tm = setTimeout(() => ac.abort(), 9000); };
  try {
    const r = await fetch(url, { signal: ac.signal, credentials: 'omit', ...opt }); if (!r.ok) throw new Error(`HTTP ${r.status}`); beat();
    if (!r.body?.getReader) return await r.arrayBuffer(); const rd = r.body.getReader(), L = []; let n = 0; for (;;) { const { done, value } = await rd.read(); if (done) break; beat(); L.push(value); n += value.length; }
    const o = new Uint8Array(n); let k = 0; for (const x of L) { o.set(x, k); k += x.length; } return o.buffer;
  } finally { clearTimeout(tm); }
}
/** بايتات الخط: من الجهاز إن كانت سليمة، وإلا من المصادر بالترتيب */
export async function fontBytes(name) {
  const c = await box(), hit = await c?.match(key(name)).catch(() => null);
  if (hit) { const b = await hit.arrayBuffer().catch(() => null); if (whole(b)) return b; await c.delete(key(name)).catch(() => {}); }
  for (const opt of [{}, { cache: 'reload' }]) for (const base of CONFIG.mushafFontBase) {
    const b = await pull(base + file(name), opt).catch(() => null); if (!whole(b)) continue;
    c?.put(key(name), new Response(b.slice(0), { headers: { 'content-type': 'font/woff2' } })).catch(() => {}); return b;
  }
  fontWhy.code = 'net'; throw new Error('net');
}

// ---------- الخط نفسه بلا ضغط، وبالجداول اللازمة للعرض وحدها ----------
const pad = (n) => (n + 3) & ~3;
function plain(u8, id = 'Mushaf') {
  const d = new DataView(u8.buffer, u8.byteOffset, u8.byteLength), n = d.getUint16(4), T = {}; for (let i = 0; i < n; i++) { const o = 12 + i * 16, t = String.fromCharCode(...u8.subarray(o, o + 4)); T[t] = u8.slice(d.getUint32(o + 8), d.getUint32(o + 8) + d.getUint32(o + 12)); }
  const K = {}; for (const t of ['cmap', 'glyf', 'head', 'hhea', 'hmtx', 'loca', 'maxp', 'OS/2']) { if (!T[t]) throw new Error(t); K[t] = T[t]; }
  const put = (t, f) => f(new DataView(K[t].buffer)); put('maxp', v => { v.setUint16(14, 2); v.setUint16(20, 0); v.setUint16(24, 0); }); put('OS/2', v => v.setUint16(8, 0)); put('head', v => { v.setUint32(8, 0); v.setUint16(16, 3); v.setUint16(48, 2); });
  const post = K.post = new Uint8Array(32); new DataView(post.buffer).setUint32(0, 0x00030000);
  const S = [[1, id], [2, 'Regular'], [3, id], [4, id], [5, 'Version 1.0'], [6, id]], sl = S.reduce((a, x) => a + x[1].length * 2, 0), nm = K.name = new Uint8Array(6 + 12 * S.length + sl), nv = new DataView(nm.buffer); nv.setUint16(2, S.length); nv.setUint16(4, 6 + 12 * S.length); let so = 0;
  S.forEach(([id, s], i) => { const o = 6 + i * 12; nv.setUint16(o, 3); nv.setUint16(o + 2, 1); nv.setUint16(o + 4, 0x409); nv.setUint16(o + 6, id); nv.setUint16(o + 8, s.length * 2); nv.setUint16(o + 10, so); for (let k = 0; k < s.length; k++) nv.setUint16(6 + 12 * S.length + so + k * 2, s.charCodeAt(k)); so += s.length * 2; });
  const L = Object.keys(K).sort(), m = L.length, lg = Math.floor(Math.log2(m)), o = new Uint8Array(12 + m * 16 + L.reduce((a, t) => a + pad(K[t].length), 0)), v = new DataView(o.buffer); v.setUint32(0, 0x00010000); v.setUint16(4, m); v.setUint16(6, 16 << lg); v.setUint16(8, lg); v.setUint16(10, m * 16 - (16 << lg));
  const sum = (a, b) => { let s = 0; for (let i = a; i < b; i += 4) s = (s + v.getUint32(i)) >>> 0; return s; }; let p = 12 + m * 16, hp = 0; L.forEach((t, i) => { const e = 12 + i * 16; o.set(K[t], p); if (t === 'head') hp = p; for (let k = 0; k < 4; k++) o[e + k] = t.charCodeAt(k); v.setUint32(e + 4, sum(p, p + pad(K[t].length))); v.setUint32(e + 8, p); v.setUint32(e + 12, K[t].length); p += pad(K[t].length); });
  v.setUint32(hp + 8, (0xB1B0AFBA - sum(0, o.length)) >>> 0); return o.buffer;
}
const face = (name, src) => Promise.race([new FontFace(name, src).load(), new Promise((_, no) => setTimeout(() => no(new Error('slow')), 12000))]);
const loads = new Map();
/** يحمّل خطاً ويضيفه إلى الصفحة. يعيد true إن صار جاهزاً */
export function loadFont(name) {
  if (!loads.has(name)) loads.set(name, (async () => {
    const b = await fontBytes(name); let f = null;
    for (const go of [() => face(name, b.slice(0)), async () => face(name, plain(await (await import('../../vendor/woff2/decompress.js')).default(b.slice(0)), name)), () => face(name, `url(${key(name)}) format('woff2')`)]) { try { f = await go(); break; } catch { /* الطريقة التالية */ } }
    if (!f) { fontWhy.code = 'face'; throw new Error('face'); } document.fonts.add(f); fontWhy.code = ''; return true;
  })().catch(() => { loads.delete(name); return false; }));
  return loads.get(name);
}
/** خط المصحف كله على الجهاز: للقراءة دون إنترنت */
export async function mushafFontState() { try { const c = await caches.open(CACHE), k = await c.keys(); return { have: k.length, all: mushafFonts.length }; } catch { return { have: 0, all: mushafFonts.length }; } }
export async function downloadMushafFont(onStep) { let n = 0; for (const f of mushafFonts) { await fontBytes(f); onStep?.(++n / mushafFonts.length); } }
export const _test = { plain, whole };
