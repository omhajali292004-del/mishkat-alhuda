// =====================================================================
//  أدوات مشتركة: التخزين، جلب البيانات مع التخزين المؤقت، عناصر الواجهة
// =====================================================================
import { CONFIG } from '../config.js';
import { icon } from './icons.js';
import { uiLoc } from './i18n.js';

// ---------- التخزين المحلي الآمن ----------
const NS = 'mishkat-try:';
export const store = {
  get(k, d = null) { try { const v = localStorage.getItem(NS + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem(NS + k, JSON.stringify(v)); } catch { /* وضع خاص أو امتلاء */ } },
  any() { try { return Object.keys(localStorage).some(k => k.startsWith(NS) && k !== NS + 'promoN'); } catch { return false; } },
  del(k) { try { localStorage.removeItem(NS + k); } catch {} },
};

// ---------- خانات الأرقام ----------
// تقبل الأرقام العربية والإنجليزية، وتحذف الفواصل والحروف، وتلتزم بالحد الأدنى والأعلى
export const latin = (s) => String(s).replace(/[٠-٩]/g, d => d.charCodeAt(0) - 1632).replace(/[۰-۹]/g, d => d.charCodeAt(0) - 1776).replace(/٫/g, '.');
document.addEventListener('input', (e) => {
  const el = e.target; if (!el.matches?.('input[data-num]')) return;
  const clean = (x) => { let v = latin(x).replace(/[^\d.-]/g, ''); v = (+el.min < 0 && v[0] === '-' ? '-' : '') + v.replace(/-/g, ''); if (el.inputMode !== 'decimal') return v.replace(/\./g, ''); const i = v.indexOf('.'); return i < 0 ? v : v.slice(0, i + 1) + v.slice(i + 1).replace(/\./g, ''); };
  const v = clean(el.value); if (v === el.value) return; const at = clean(el.value.slice(0, el.selectionStart ?? el.value.length)).length; el.value = v; try { el.setSelectionRange(at, at); } catch { /* لا مؤشر */ }
}, true);
document.addEventListener('change', (e) => {
  const el = e.target; if (!el.matches?.('input[data-num]') || el.value === '' || isNaN(+el.value)) return;
  const n = +el.value, lo = el.min === '' ? -Infinity : +el.min, hi = el.max === '' ? Infinity : +el.max, k = Math.min(hi, Math.max(lo, n)); if (k !== n) { el.value = k; el.dispatchEvent(new Event('input', { bubbles: true })); }
}, true);

// ---------- جلب البيانات ----------
const mem = new Map();
/** يجلب ملف JSON محلياً من مجلد data مع ذاكرة داخلية */
export function local(path) {
  if (!mem.has(path)) {
    mem.set(path, fetch(`data/${path}`).then(r => {
      if (!r.ok) throw new Error(`${path}: ${r.status}`);
      return r.json();
    }).catch(e => { mem.delete(path); throw e; }));
  }
  return mem.get(path);
}
/** يجلب مورداً خارجياً مع ذاكرة Cache API ليعمل لاحقاً دون اتصال */
export async function remote(url, { type = 'json' } = {}) {
  const key = 'r:' + url;
  if (mem.has(key)) return mem.get(key);
  const p = (async () => {
    let cache = null;
    try { cache = await caches.open('mishkat-remote-v1'); } catch {}
    if (cache) {
      const hit = await cache.match(url);
      if (hit) return type === 'json' ? hit.json() : hit.text();
    }
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    if (cache) cache.put(url, res.clone()).catch(() => {});
    return type === 'json' ? res.json() : res.text();
  })();
  mem.set(key, p);
  p.catch(() => mem.delete(key));
  return p;
}

// ---------- القرآن: واجهات مختصرة ----------
export const Q = {
  meta: () => local('quran/meta.json'),
  uthmani: () => local('quran/uthmani.json'),
  simple: () => local('quran/simple.json'),
  pagejuz: () => local('quran/pagejuz.json'),
  pages: () => local('quran/mushaf-pages.json'),
  muyassar: () => local('quran/tafsir-muyassar.json'),
  async ayah(s, a) { const u = await Q.uthmani(); return u[s - 1]?.[a - 1] ?? ''; },
  /** تفسير آية من spa5k/tafsir_api */
  async tafsir(slug, s, a) {
    const d = await remote(`${CONFIG.tafsirBase}${slug}/${s}/${a}.json`);
    return d.text || '';
  },
};

// ---------- عناصر الواجهة ----------
export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const arNum = (n) => String(n).replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[d]);
export const pad3 = (n) => String(n).padStart(3, '0');

export function toast(msg, ms = 2600) {
  let box = $('#toasts');
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = msg;
  box.appendChild(el);
  setTimeout(() => el.classList.add('out'), ms);
  setTimeout(() => el.remove(), ms + 400);
}

/** نافذة حوار مبنية داخل الصفحة */
export function modal(title, bodyHtml, { wide = false } = {}) {
  const wrap = document.createElement('div');
  wrap.className = 'modal-wrap';
  wrap.innerHTML = `<div class="modal ${wide ? 'wide' : ''}" role="dialog" aria-modal="true" aria-label="${esc(title)}">
    <header><h3>${esc(title)}</h3><button class="icon-btn" data-x aria-label="close">${icon('x')}</button></header>
    <div class="modal-body">${bodyHtml}</div></div>`;
  // ضغطات سريعة على الزر نفسه تفتح نافذة واحدة لا نوافذ متراكبة
  const top = [...document.querySelectorAll('.modal-wrap')].pop(); if (top?._t === title && Date.now() - top._at < 700) top._close();
  const close = () => { wrap.remove(); document.removeEventListener('keydown', onKey); };
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  wrap._t = title; wrap._at = Date.now(); wrap._close = close;
  wrap.addEventListener('click', e => { if (e.target === wrap || e.target.closest('[data-x]')) close(); });
  document.addEventListener('keydown', onKey);
  document.body.appendChild(wrap);
  return { el: wrap, body: $('.modal-body', wrap), close };
}

/** نسخ إلى الحافظة مع تنبيه */
export async function copy(text, okMsg = 'تم النسخ') {
  try { await navigator.clipboard.writeText(text); toast(okMsg); }
  catch { toast('تعذّر النسخ'); }
}

/** تطبيع النص العربي للمقارنة (حذف التشكيل وتوحيد الهمزات…) */
export function normAr(s) {
  return String(s)
    .replace(/[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u08D3-\u08FF]/g, '')
    .replace(/\u0640/g, '')
    .replace(/[إأآٱا]/g, 'ا').replace(/ى/g, 'ي').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي')
    .replace(/ة/g, 'ه').replace(/[^\u0621-\u064A\s]/g, ' ')
    .replace(/\s+/g, ' ').trim();
}

export const debounce = (fn, ms = 250) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/** التاريخ الهجري (أم القرى) والميلادي */
export function hijri(date = new Date(), locale = 'ar-SA') {
  try { return new Intl.DateTimeFormat(uiLoc(locale) + '-u-ca-islamic-umalqura', { day: 'numeric', month: 'long', year: 'numeric' }).format(date); }
  catch { return ''; }
}
export function greg(date = new Date(), locale = 'ar') {
  try { return new Intl.DateTimeFormat(uiLoc(locale) + '-u-ca-gregory-nu-latn', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(date); }
  catch { return date.toDateString(); }
}
/** تاريخ اليوم المحلي بصيغة YYYY-MM-DD */
/** يوسّط العنصر داخل شريطه الأفقي دون أن تتحرك الصفحة نفسها */
export function centerIn(el) { const b = el?.parentElement; if (!b) return; const r = el.getBoundingClientRect(), R = b.getBoundingClientRect(); b.scrollBy({ left: r.left + r.width / 2 - R.left - R.width / 2, behavior: 'smooth' }); }
export function todayKey(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** أسماء السور بالإملاء المعتاد */
export const SURAHS = 'الفاتحة البقرة آل_عمران النساء المائدة الأنعام الأعراف الأنفال التوبة يونس هود يوسف الرعد إبراهيم الحجر النحل الإسراء الكهف مريم طه الأنبياء الحج المؤمنون النور الفرقان الشعراء النمل القصص العنكبوت الروم لقمان السجدة الأحزاب سبأ فاطر يس الصافات ص الزمر غافر فصلت الشورى الزخرف الدخان الجاثية الأحقاف محمد الفتح الحجرات ق الذاريات الطور النجم القمر الرحمن الواقعة الحديد المجادلة الحشر الممتحنة الصف الجمعة المنافقون التغابن الطلاق التحريم الملك القلم الحاقة المعارج نوح الجن المزمل المدثر القيامة الإنسان المرسلات النبأ النازعات عبس التكوير الانفطار المطففين الانشقاق البروج الطارق الأعلى الغاشية الفجر البلد الشمس الليل الضحى الشرح التين العلق القدر البينة الزلزلة العاديات القارعة التكاثر العصر الهمزة الفيل قريش الماعون الكوثر الكافرون النصر المسد الإخلاص الفلق الناس'.split(' ').map(x => x.replace('_', ' '));
