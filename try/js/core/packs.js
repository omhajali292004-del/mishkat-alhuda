// =====================================================================
//  الملفات الثقيلة: تُحمَّل من داخل أقسامها مرة واحدة، ثم تعمل دون إنترنت.
//  كل ملف يكتمل يُحفظ وحده، فإن انقطع الاتصال أُكمل من الملف الذي توقف عنده.
// =====================================================================
import { CONFIG } from '../config.js';
import { local, esc, arNum, modal, toast, store } from './util.js';
import { icon } from './icons.js';

const NAME = 'mishkat-packs-try';
export const native = () => !!globalThis.Capacitor?.isNativePlatform?.();
// داخل التطبيق: الملفات الثقيلة ليست في الحزمة، فتُجلب من الموقع
export const urlOf = (p) => native() ? CONFIG.site + p : new URL(p, document.baseURI).href;
const open = () => globalThis.caches ? caches.open(NAME).catch(() => null) : Promise.resolve(null);
let sizes = null; const sizeMap = async () => (sizes ||= await local('packs.json').catch(() => ({})));

// ملف محفوظ تغيّر في الموقع (حجمه غير المسجّل): يُعاد جلبه ما دام في الجهاز نت
const stale = async (hit, path) => { if (!hit || !navigator.onLine) return false; const want = (await sizeMap())[path], got = +hit.headers.get('content-length'); return !!(want && got && want !== got); };
/** يعيد الملف: من الجهاز إن وُجد، وإلا من الشبكة ثم يحفظه */
export async function fetchPack(path, onProgress) {
  const u = urlOf(path), c = await open(), hit = await c?.match(u); if (hit && !(await stale(hit, path))) { onProgress?.(1); return hit; }
  const r = await fetch(u); if (!r.ok) throw new Error(`HTTP ${r.status}`); const total = (await sizeMap())[path] || +r.headers.get('content-length') || 0;
  const rd = r.body?.getReader(), parts = []; let n = 0;
  if (rd) for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); n += value.length; if (total) onProgress?.(Math.min(1, n / total)); }
  const blob = rd ? new Blob(parts, { type: r.headers.get('content-type') || '' }) : await r.blob(); const out = () => new Response(blob, { headers: { 'content-type': blob.type, 'content-length': String(blob.size) } });
  await c?.put(u, out()).catch(() => {}); onProgress?.(1); return out();
}
export async function has(paths) { const c = await open(); if (!c) return false; for (const p of paths) { const h = await c.match(urlOf(p)); if (!h || await stale(h, p)) return false; } return true; }
export async function blobUrl(path) { const c = await open(), h = await c?.match(urlOf(path)); return h && !(await stale(h, path)) ? URL.createObjectURL(await h.blob()) : null; }
export const mb = (b) => b < 1048576 ? `${arNum(Math.max(1, Math.round(b / 1024)))} كيلوبايت` : `${arNum((b / 1048576).toFixed(b < 10485760 ? 1 : 0).replace('.', '٫').replace(/٫0$/, ''))} ميجا`;
const missing = async (paths) => { const c = await open(), o = []; for (const p of paths) { const h = await c?.match(urlOf(p)); if (!h || await stale(h, p)) o.push(p); } return o; };
export async function sizeOf(paths) { const s = await sizeMap(); return paths.reduce((a, p) => a + (s[p] || 0), 0); }

const inFlight = new Map();
async function pull(paths, step, stopped) {
  const S = await sizeMap(), all = paths.reduce((a, p) => a + (S[p] || 1), 0); let done = 0; const now = new Map(), rep = () => step((done + [...now.values()].reduce((a, b) => a + b, 0)) / all);
  const q = [...paths]; const w = async () => { while (q.length && !stopped()) { const p = q.shift(); await fetchPack(p, k => { now.set(p, k * (S[p] || 1)); rep(); }); now.delete(p); done += S[p] || 1; rep(); } };
  await Promise.all(Array.from({ length: Math.min(4, paths.length) }, w));
}
/**
 * يتأكد أن ملفات القسم على الجهاز، وإلا سأل المستخدم عن تحميلها.
 * alt: زر بديل (مثل «شغّله من النت») يعيد 'alt'. يعيد true عند الاكتمال و false عند الرفض.
 */
export function gate({ id, title, paths, note = '', alt = null, warn = '' }) {
  if (inFlight.has(id)) return inFlight.get(id);
  const p = (async () => {
    const need = await missing(paths); if (!need.length) return true; const size = await sizeOf(need), off = !navigator.onLine, part = need.length < paths.length;
    if (off) { notHere(title); return false; }
    return new Promise((res) => {
      let stop = false, end = false; const fin = (v) => { if (end) return; end = true; m.close(); res(v); };
      const m = modal(title, `<div class="pk"><span class="pk-i">${icon('download')}</span><p class="pk-s">${part ? 'بقي' : 'الحجم'} <b>${mb(size)}</b></p>${warn ? `<p class="pk-w">${warn}</p>` : ''}<p class="muted">${note || 'تُحمَّل مرة واحدة، ثم يعمل هذا القسم بدون نت.'}</p><div class="dl-bar" hidden><i></i></div><p class="pk-p" hidden aria-live="polite"></p><div class="pk-a"><button class="btn primary" data-go>${icon('download')}<span>${part ? 'أكمل التحميل' : 'حمّل'}</span></button><button class="btn" data-no>${alt || 'ليس الآن'}</button></div></div>`);
      const $ = (s) => m.el.querySelector(s); const mo = new MutationObserver(() => { if (!document.body.contains(m.el)) { mo.disconnect(); stop = true; if (!end) { end = true; res(false); } } }); mo.observe(document.body, { childList: true });
      $('[data-no]').onclick = () => { stop = true; fin(alt ? 'alt' : false); };
      $('[data-go]').onclick = async (e) => {
        const b = e.currentTarget; b.disabled = true; $('.dl-bar').hidden = $('.pk-p').hidden = false; stop = false;
        try { await pull(await missing(paths), k => { if (end) return; $('.dl-bar i').style.width = `${k * 100}%`; $('.pk-p').textContent = `${arNum(Math.round(k * 100))}٪`; }, () => stop); if (!stop) { navigator.vibrate?.(15); fin(true); } }
        catch { if (end) return; $('.pk-p').textContent = 'انقطع التحميل. ما اكتمل محفوظ، فاضغط لتكمل.'; b.disabled = false; b.querySelector('span').textContent = 'أكمل التحميل'; }
      };
    });
  })();
  inFlight.set(id, p); p.finally(() => inFlight.delete(id)); return p;
}
export function notHere(name) { modal('لا يتوفر الآن', `<div class="pk"><span class="pk-i off">${icon('globe')}</span><p><b>${esc(name)}</b> يحتاج إلى نت، وجهازك غير متصل.</p><p class="muted">اتصل بالنت وافتحه مرة واحدة ليُحمَّل، ثم يعمل بعدها بدون نت.</p></div>`); }
export function needNet(name) { modal('لا يوجد نت', `<div class="pk"><span class="pk-i off">${icon('globe')}</span><p><b>${esc(name)}</b> يعمل مع النت فقط، وجهازك غير متصل الآن.</p></div>`); }

// ---------- إدارة ما حُمّل ----------
const KIND = [['المحاكاة واستكشف مكة', /assets\/(models|env|data)\//], ['كتب الحديث', /data\/hadith\//], ['المتون', /data\/mutun\//], ['صور ركن الأطفال', /assets\/kids\//], ['الشرح الصوتي', /assets\/voice\//]];
export async function usage() {
  const c = await open(), S = await sizeMap(), L = KIND.map(([n, re]) => ({ n, re, b: 0, k: 0 })); for (const r of await c?.keys() || []) { const x = L.find(l => l.re.test(r.url)); if (x) { const p = Object.keys(S).find(k => r.url.includes(k)); x.b += S[p] || 0; x.k++; } }
  const f = globalThis.caches ? await caches.open('mishkat-mushaf-font').then(k => k.keys()).catch(() => []) : []; L.push({ n: 'خط المصحف', b: Math.round(f.length * 781000), k: f.length, font: 1 }); return L.filter(x => x.k);
}
export async function remove(x) { if (x.font) return void await caches.delete('mishkat-mushaf-font'); const c = await open(); for (const r of await c?.keys() || []) if (x.re.test(r.url)) await c.delete(r); }

// ---------- حالة الاتصال ----------
export const NET = { fatwa: 'الفتاوى' };                        // يحتاج النت دائماً
export const PACK = { sim3d: ['المحاكاة واستكشف مكة'], kids: ['ركن الأطفال'] };   // يحتاج تحميلاً مرة
const M = (...a) => a.map(x => `assets/models/${x}`);
const SCENE = { wudu: M('human.glb', 'wudu.glb', 'wudu_lm.jpg'), tayammum: M('human.glb', 'moves.bin'), salah: M('human.glb', 'human_row.glb', 'mosque.glb', 'salah.bin'), janazah: M('human.glb', 'human_row.glb', 'mosque.glb'), umrah: M('human.glb', 'dress_ihram.bin', 'kaaba_fab.glb', 'haram.glb'), hajj: M('human.glb', 'dress_ihram.bin', 'kaaba_fab.glb', 'mashaer_real.glb'), explore: M('human.glb', 'crowd.bin', 'kaaba_fab.glb', 'haram.glb') };
/** هل يُعتَّم القسم الآن؟ (بلا نت ولم يُحمَّل). arg: مشهد بعينه من المحاكاة */
export async function dimmed(route, arg) {
  if (navigator.onLine) return false; if (NET[route]) return 'net';
  if (route === 'sim3d') { for (const k of arg ? [arg] : Object.keys(SCENE)) if (SCENE[k] && await has(SCENE[k])) return false; return 'pack'; }
  if (route === 'kids' && !(await has(['assets/kids/w1.webp', 'assets/kids/s1.webp']))) return 'pack'; return false;
}
export { store, toast };
