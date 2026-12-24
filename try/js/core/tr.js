// =====================================================================
//  ترجمة الواجهة: النص العربي في الشيفرة هو المفتاح، وقاموس كل لغة في js/lang/<رمز>.js
//  يترجم ما يُرسم في الصفحة قبل أن يظهر، ويترك ما ليس في القاموس عربياً كما هو
//  (القرآن والحديث والأذكار والمتون لا تدخل القاموس أبداً).
//  {} في المفتاح مكان متغيّر: رقم أو اسم.
// =====================================================================
const AR = /[\u0621-\u064a]/, DG = /[٠-٩]/;
// نصوص لا تُمسّ أبداً ولو وافقت كلمة منها كلمة في القاموس
const KEEP = '.quran,.aya-end,.spread,.mpage,.mline,.ayah-box,.rc-text,.mr-text,.mz-text,.xp-text,.tafsir-text,.kw-belt,.ntr,[lang="ar"],textarea,script,style';
const ATTR = ['placeholder', 'aria-label', 'title', 'alt'];
const WEAK = new Set(['من', 'إلى', 'على', 'عن', 'و', 'في', 'م', 'هـ']);
let D = null, S = null, F = {}, P = [], memo = new Map();

export const lat = (s) => s.replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/٪/g, '%').replace(/٫/g, '.').replace(/٬/g, ',');
const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
const X = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export async function loadLang(code) {
  if (code === 'ar') return; const m = await import(`../lang/${code}.js`); D = m.D; S = m.S;
  // جملة يقطعها رابط أو رقم داخل الصفحة تصل قطعاً: نحفظ قطعها أيضاً
  F = {}; for (const [k, v] of Object.entries(D)) if (k.includes('{}')) { const a = k.split('{}'), b = v.split('{}'); a.forEach((x, i) => { const y = x.trim(); if (y.split(' ').length > 1 && AR.test(y) && b[i].trim()) F[y] ??= b[i].trim(); }); }
  P = Object.keys(D).filter(k => k.includes('{}')).map(k => {
    const parts = k.split('{}'), words = parts.join(' ').match(/[\u0621-\u0652]+/g) || [], n = words.join('').length;
    return { re: new RegExp('^' + parts.map(X).join('(.*?)') + '$', 's'), out: D[k].split('{}'), n, hint: [...parts].sort((a, b) => b.length - a.length)[0], loose: n >= 4 && !words.every(w => WEAK.has(w)), sura: /سورة/.test(k) };
  }).sort((a, b) => b.n - a.n);
}

function find(s, sura) {
  if (sura && has(S, s)) return S[s];
  if (has(D, s)) return D[s];
  if (has(S, s)) return S[s];
  const e = /[.،:…]$/.test(s) ? s.slice(-1) : ''; if (e) { const r = find(s.slice(0, -1).trim(), sura); if (r != null) return r + (e === '،' ? ',' : e); }
  if (/^[.،] /.test(s)) { const r = find(s.slice(2), sura); if (r != null) return (s[0] === '،' ? ', ' : '. ') + r; }
  for (const p of P) {
    if (!s.includes(p.hint)) continue; const m = p.re.exec(s); if (!m) continue;
    const g = []; let ok = true;
    for (const x of m.slice(1)) {
      const y = x.trim(); if (!AR.test(y)) { g.push(lat(x)); continue; }
      const r = find(y, p.sura); if (r != null) g.push(x.replace(y, () => r)); else if (p.loose && y.length <= 70) g.push(x); else { ok = false; break; }
    }
    if (ok) return p.out.reduce((a, b, i) => a + (g[i - 1] ?? '') + b);
  }
  for (const [sep, to] of [[' • ', ' • '], [' — ', ' — '], [' · ', ' · '], [' | ', ' | '], ['، ', ', '], [' / ', ' / '], [' – ', ' – '], [': ', ': '], [' (', ' ('], [' ', ' ']]) {
    if (!s.includes(sep)) continue; const L = s.split(sep); if (sep === ' ' && (L.length > 3 || !DG.test(s))) continue;
    const R = L.map(x => { const y = x.trim(); if (!AR.test(y)) return lat(y); const e = /[)،.:]$/.test(y) && !has(D, y) ? y.slice(-1) : ''; const r = find(e ? y.slice(0, -1) : y, sura); return r == null ? null : r + (e === '،' ? ',' : e); });
    if (R.every(x => x != null)) return R.join(to);
  }
  return has(F, s) ? F[s] : null;
}
/** يترجم نصاً واحداً، ويعيده كما هو إن لم يكن في القاموس */
export function tr(s, sura) {
  if (!D || typeof s !== 'string') return s; const k = s.replace(/\s+/g, ' ').trim(); if (!k) return s;
  if (!AR.test(k)) return DG.test(k) || k.includes('٪') ? lat(s) : s;
  const mk = (sura ? '§' : '') + k; let r = memo.get(mk);
  if (r === undefined) { r = find(k, sura); if (memo.size > 6000) memo.clear(); memo.set(mk, r); }
  if (r == null) { globalThis.__miss?.(k); return s; }
  return (/^\s/.test(s) ? ' ' : '') + r + (/\s$/.test(s) ? ' ' : '');
}

function text(n) {
  const v = n.nodeValue; if (!v || !(AR.test(v) || DG.test(v) || v.includes('٪'))) return; const p = n.parentElement; if (!p || p.closest(KEEP)) return;
  const r = tr(v, !!p.closest('[data-sura]')); if (r !== v) { globalThis.__hit?.(v, r, p); n.nodeValue = r; }
}
function attrs(e) { for (const a of ATTR) { const v = e.getAttribute(a); if (v && AR.test(v)) { const r = tr(v); if (r !== v) e.setAttribute(a, r); } } }
function tree(r) {
  if (r.nodeType === 3) return text(r); if (r.nodeType !== 1 || r.closest(KEEP)) return; attrs(r);
  const w = document.createTreeWalker(r, 5, (n) => n.nodeType === 1 && n.matches(KEEP) ? 2 : 1); let n; while ((n = w.nextNode())) n.nodeType === 3 ? text(n) : attrs(n);
}
/** يبدأ مراقبة الصفحة. يعمل قبل الرسم فلا يلمح أحد النص قبل ترجمته */
export function watch() {
  if (!D) return; tree(document.documentElement);
  new MutationObserver((L) => { for (const m of L) { if (m.type === 'childList') m.addedNodes.forEach(tree); else if (m.type === 'characterData') text(m.target); else if (!m.target.closest(KEEP)) attrs(m.target); } })
    .observe(document.documentElement, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTR });
}
