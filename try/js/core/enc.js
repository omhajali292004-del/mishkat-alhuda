// =====================================================================
//  موسوعة القرآن الكريم QuranEnc.com: ترجمات معاني القرآن والتفسير الميسر والمختصر
//  شروطها: لا يُعدَّل النص، ويُذكر الناشر والمصدر ورقم الإصدار، وتبقى النصوص على آخر إصدار.
// =====================================================================
import { store } from './util.js';
const API = 'https://quranenc.com/api/v1/', BOX = 'mishkat-enc-v1';
const get = async (u) => { const ac = new AbortController(), t = setTimeout(() => ac.abort(), 12000); try { const r = await fetch(API + u, { signal: ac.signal, credentials: 'omit' }); if (!r.ok) throw new Error(`HTTP ${r.status}`); return await r.json(); } finally { clearTimeout(t); } };

let L = null;
/** قائمة الترجمات بإصداراتها الحالية؛ ودون اتصال: آخر قائمة وصلت */
export function encList() {
  return L ||= get('translations/list').then(d => { const l = d.translations.map(x => ({ key: x.key, dir: x.direction, iso: x.language_iso_code, v: x.version, title: x.title, by: x.description || x.title })); store.set('encList', l); return l; })
    .catch((e) => { L = null; const o = store.get('encList'); if (o) return o; throw e; });
}
const mem = new Map();
/** نصوص سورة: [{ t: النص, n: الحواشي }]. تُحفظ بإصدارها، ويُحذف القديم حين يصدر أحدث منه */
export function encSura(key, s, v) {
  const u = `translation/sura/${key}/${s}`, tag = v || `m${new Date().toISOString().slice(0, 7)}`, id = `${API}${u}?v=${tag}`; if (mem.has(id)) return mem.get(id);
  const p = (async () => {
    const c = await globalThis.caches?.open(BOX).catch(() => null), hit = await c?.match(id).catch(() => null); if (hit) return hit.json();
    try {
      const d = await get(u); if (!Array.isArray(d.result) || !d.result.length) throw new Error('empty'); const r = d.result.map(x => ({ t: x.translation || '', n: x.footnotes || '' }));
      await c?.delete(API + u, { ignoreSearch: true }).catch(() => {}); c?.put(id, new Response(JSON.stringify(r))).catch(() => {}); return r;
    } catch (e) { const old = await c?.match(API + u, { ignoreSearch: true }).catch(() => null); if (old) return old.json(); throw e; }
  })(); mem.set(id, p); p.catch(() => mem.delete(id)); return p;
}
const names = (() => { try { return new Intl.DisplayNames(['ar'], { type: 'language' }); } catch { return null; } })();
const EXTRA = { ceb: 'السيبوانية (بيسايا)', mdh: 'الماغويندانية', nqo: 'أنكو', mos: 'الموسية', ak: 'الأكانية (أسانتي)', aa: 'العفرية', rn: 'الكيروندية', ff: 'الفولانية' };
export const langName = (iso) => { if (EXTRA[iso]) return EXTRA[iso]; try { const n = names?.of(iso); return n && n !== iso ? n : iso; } catch { return iso; } };
export const CREDIT = '<a class="lnk" href="https://quranenc.com" target="_blank" rel="noopener">موسوعة القرآن الكريم QuranEnc.com</a>';
