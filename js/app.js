// =====================================================================
//  مشكاة الهدى — نواة التطبيق: الموجّه، القائمة، الإعدادات، الصفحة الرئيسية
// =====================================================================
import { CONFIG } from './config.js';
import { LANGS, t, setLang, lang, langInfo } from './core/i18n.js';
import { store, $, $$, esc, Q, hijri, greg, toast, arNum } from './core/util.js';
import { PROPHETIC, QURANIC } from './data/duas.js';
import { icon } from './core/icons.js';

// ---------- الأقسام ----------
export const ROUTES = [
  { id: 'home',    ic: 'home', group: 0 },
  { id: 'mushaf',  ic: 'mushaf', group: 1, c: '#0f7b5f' },
  { id: 'khatma',  ic: 'khatma', group: 1, c: '#2e7d32' },
  { id: 'qmap',    ic: 'qmap', group: 1, c: '#00838f' },
  { id: 'test',    ic: 'test', group: 2, c: '#6a4fc6' },
  { id: 'mutun',   ic: 'mutun', group: 2, c: '#8e5b2b' },
  { id: 'tajweed', ic: 'tajweed', group: 2, c: '#c2185b' },
  { id: 'salah',   ic: 'salah', group: 3, c: '#1565c0' },
  { id: 'hajj',    ic: 'hajj', group: 3, c: '#5d4037' },
  { id: 'sim3d',   ic: 'sim3d', group: 3, c: '#37474f' },
  { id: 'times',   ic: 'times', group: 3, c: '#ef6c00' },
  { id: 'qibla',   ic: 'qibla', group: 3, c: '#00695c' },
  { id: 'azkar',   ic: 'azkar', group: 4, c: '#d4a017' },
  { id: 'tasbih',  ic: 'tasbih', group: 4, c: '#7b1fa2' },
  { id: 'zad',     ic: 'zad', group: 4, c: '#388e3c' },
  { id: 'search',  ic: 'search', group: 5, label: 'searchAll', c: '#455a64' },
  { id: 'hadith',  ic: 'hadith', group: 5, hidden: true }, // الأربعون النووية — يُفتح من صفحة البحث
  { id: 'fatwa',   ic: 'fatwa', group: 5, c: '#3949ab' },
  { id: 'zakat',   ic: 'zakat', group: 5, c: '#a1887f' },
  { id: 'mirath',  ic: 'mirath', group: 5, c: '#6d4c41' },
  { id: 'atlas',   ic: 'atlas', group: 6, c: '#b71c1c' },
  { id: 'ayyam',   ic: 'ayyam', group: 6, c: '#283593' },
];
const GROUPS = {
  ar: ['', 'القرآن الكريم', 'الحفظ والتعلّم', 'العبادات', 'الذكر واليوم', 'العلم والأدوات', 'التاريخ'],
  en: ['', 'Quran', 'Memorize & Learn', 'Worship', 'Dhikr & Day', 'Knowledge & Tools', 'History'],
};

// ---------- الخطوط ----------
export const UI_FONTS = [
  ['Tajawal', 'تجوال (حديث واضح)'], ['Cairo', 'القاهرة'], ['Noto Naskh Arabic', 'نسخ نوتو'], ['El Messiri', 'المسيري'],
  ['Noto Kufi Arabic', 'كوفي نوتو'], ['Markazi Text', 'مركزي'], ['Amiri', 'أميري (نسخ تراثي)'],
];
export const QURAN_FONTS = [
  ['KFGQPC Hafs', 'خط مصحف المدينة – حفص (مجمع الملك فهد)'], ['Amiri Quran', 'أميري قرآن (نسخ عثماني)'],
  ['Scheherazade New', 'شهرزاد (نسخ واضح)'], ['Noto Naskh Arabic', 'نسخ نوتو'], ['Lateef', 'لطيف'], ['Amiri', 'أميري'],
];
export const HEAD_FONTS = [['Mishkat Thuluth', 'خط الثلث'], ['Amiri', 'النسخ الواضح'], ['Aref Ruqaa', 'الرقعة'], ['El Messiri', 'المسيري'], ['Tajawal', 'تجوال (بسيط)']];
// الخطوط المرفقة مع الموقع؛ وما عداها يُجلب عند اختياره فقط ليبقى الفتح سريعاً
const BUNDLED = new Set(['Mishkat Thuluth', 'Amiri', 'Amiri Quran', 'Tajawal', 'KFGQPC Hafs']);
function needFont(name) {
  if (BUNDLED.has(name) || document.querySelector(`link[data-font="${name}"]`)) return;
  const l = document.createElement('link'); l.rel = 'stylesheet'; l.dataset.font = name;
  l.href = `https://fonts.googleapis.com/css2?family=${name.replace(/ /g, '+')}:wght@400;700&display=swap`; document.head.appendChild(l);
}

const THEMES = [
  ['kiswah', '#0b0d0c', '#f2f3f1'], ['layl', '#0d100f', '#d9b566'],
  ['day', '#0f5b45', '#f7f5ef'], ['warm', '#d4a24c', '#1b1612'], ['emerald', '#0c3b2e', '#eef4f0'],
  ['gold', '#7a4f12', '#f6efe0'], ['custom', null, null],
];

const THEME_T = (k) => k === 'الكسوة' || k === 'الليل' ? k : t(k);
const DEFAULTS = {
  lang: 'ar', theme: 'kiswah', uiFont: 'Tajawal', quranFont: 'Amiri Quran', headFont: 'Mishkat Thuluth', v: 2,
  custom: { primary: '#14532d', accent: '#d4a017', bg: '#f4f1ea', ink: '#1b1b1b' }, quranSize: 100,
};
const saved = store.get('settings', null);
export const settings = Object.assign({}, DEFAULTS, saved || {});
// ترقية لمرة واحدة: الخط الكوفي القديم والسمة الافتراضية القديمة إلى الواجهة الجديدة، مع إبقاء بقية اختيارات المستخدم
if (saved && saved.v !== 2) { settings.v = 2; if (/Kufi/.test(settings.headFont)) settings.headFont = DEFAULTS.headFont; if (/Kufi/.test(settings.uiFont)) settings.uiFont = DEFAULTS.uiFont; if (settings.theme === 'emerald') settings.theme = 'kiswah'; store.set('settings', settings); }
if (!LANGS.some(l => l.code === settings.lang)) settings.lang = 'ar';
export const saveSettings = () => store.set('settings', settings);

let hafsLoaded = false;
async function ensureHafs() {
  if (hafsLoaded) return;
  try {
    const f = new FontFace('KFGQPC Hafs', `url(${CONFIG.hafsFontUrl})`);
    document.fonts.add(await f.load());
    hafsLoaded = true;
  } catch { toast('تعذّر تحميل خط مصحف المدينة — سيُستخدم خط بديل'); }
}

export function applySettings() {
  const r = document.documentElement;
  r.dataset.theme = settings.theme;
  if (settings.theme === 'custom') {
    r.style.setProperty('--primary', settings.custom.primary);
    r.style.setProperty('--accent', settings.custom.accent);
    r.style.setProperty('--bg', settings.custom.bg);
    r.style.setProperty('--ink', settings.custom.ink);
  } else ['--primary', '--accent', '--bg', '--ink'].forEach(p => r.style.removeProperty(p));
  r.style.setProperty('--ui-font', `'${settings.uiFont}', 'Inter', system-ui, sans-serif`);
  [settings.uiFont, settings.headFont, settings.quranFont].forEach(needFont);
  r.style.setProperty('--display-font', `'${settings.headFont}', 'Amiri', serif`);
  r.style.setProperty('--head-font', settings.headFont === 'Mishkat Thuluth' ? "'Amiri', 'Noto Naskh Arabic', serif" : `'${settings.headFont}', 'Amiri', serif`);
  if (settings.quranFont === 'KFGQPC Hafs') ensureHafs();
  r.style.setProperty('--quran-font', `'${settings.quranFont}', 'Amiri Quran', 'Amiri', serif`);
  document.querySelector('meta[name="theme-color"]').content = getComputedStyle(r).getPropertyValue('--hero').trim() || '#0c3b2e';
  setLang(settings.lang);
}

// ---------- القائمة الجانبية ----------
function renderNav() {
  const g = GROUPS[lang()] || GROUPS.en;
  let html = '', last = -1;
  for (const r of ROUTES) {
    if (r.hidden) continue;
    if (r.group !== last && g[r.group]) html += `<div class="group">${esc(g[r.group])}</div>`;
    last = r.group;
    html += `<a href="#${r.id}" data-route="${r.id}" style="--c:${r.c || 'var(--primary)'}"><span class="ic">${icon(r.ic)}</span><span>${esc(t(r.label || r.id))}</span></a>`;
  }
  $('#sidenav').innerHTML = html;
  renderBottomNav();
  markNav();
}
// شريط سفلي للهاتف: أكثر الأقسام استعمالاً + زر القائمة الكاملة
function renderBottomNav() {
  let bn = $('#bottomNav');
  if (!bn) { bn = document.createElement('nav'); bn.id = 'bottomNav'; bn.className = 'bottom-nav'; bn.setAttribute('aria-label', 'تنقل سريع'); document.body.appendChild(bn); }
  const ar = lang() === 'ar';
  const items = [['home', 'home', 'الرئيسية'], ['mushaf', 'mushaf', 'المصحف'], ['test', 'test', 'الاختبار'], ['azkar', 'azkar', 'الأذكار']];
  bn.innerHTML = items.map(([id, ic, short]) => `<a href="#${id}" data-route="${id}"><span>${icon(ic)}</span><small>${esc(ar ? short : t(id))}</small></a>`).join('')
    + `<button type="button" id="bnMenu"><span>${icon('menu')}</span><small>${lang() === 'ar' ? 'الأقسام' : 'Menu'}</small></button>`;
  $('#bnMenu').onclick = (e) => { e.stopPropagation(); toggleNav(); };
}
function markNav() {
  const cur = currentRoute().id, id = cur === 'hadith' ? 'search' : cur;
  $$('#sidenav a, #bottomNav a').forEach(a => a.classList.toggle('on', a.dataset.route === id));
}

// ---------- لوحة الإعدادات ----------
function renderSettings() {
  const opt = (list, val) => list.map(([v, n]) => `<option value="${esc(v)}" ${v === val ? 'selected' : ''}>${esc(n)}</option>`).join('');
  $('#settings').innerHTML = `
    <div class="row"><h2 style="margin:0">${esc(t('settings'))}</h2><span class="spacer"></span><button class="icon-btn" data-close aria-label="${esc(t('close'))}">${icon('x')}</button></div>
    <h3>${esc(t('language'))}</h3>
    <select id="sLang">${LANGS.map(l => `<option value="${l.code}" ${l.code === settings.lang ? 'selected' : ''}>${esc(l.name)}</option>`).join('')}</select>
    <h3>${esc(t('theme'))}</h3>
    <div class="swatches">${THEMES.map(([id, p, b]) => `<button class="swatch ${settings.theme === id ? 'on' : ''}" data-theme-id="${id}" style="background:${p ? `linear-gradient(135deg, ${p} 50%, ${b} 50%)` : 'conic-gradient(#e74c3c,#f1c40f,#2ecc71,#3498db,#9b59b6,#e74c3c)'}">${esc(THEME_T({ kiswah: 'الكسوة', layl: 'الليل', day: 'tDay', warm: 'tWarm', emerald: 'tEmerald', gold: 'tGold', custom: 'tCustom' }[id]))}</button>`).join('')}</div>
    <div id="customBox" class="grid" style="margin-top:10px;grid-template-columns:repeat(2,1fr)" ${settings.theme === 'custom' ? '' : 'hidden'}>
      <label class="field">${esc(t('primary'))}<input type="color" id="cPrimary" value="${settings.custom.primary}"></label>
      <label class="field">${esc(t('accent'))}<input type="color" id="cAccent" value="${settings.custom.accent}"></label>
      <label class="field">${esc(t('background'))}<input type="color" id="cBg" value="${settings.custom.bg}"></label>
      <label class="field">النص<input type="color" id="cInk" value="${settings.custom.ink}"></label>
    </div>
    <h3>${esc(t('uiFont'))}</h3><select id="sUi">${opt(UI_FONTS, settings.uiFont)}</select>
    <h3>خط العناوين</h3><select id="sHead">${opt(HEAD_FONTS, settings.headFont)}</select>
    <h3>${esc(t('quranFont'))}</h3><select id="sQuran">${opt(QURAN_FONTS, settings.quranFont)}</select>
    <p class="quran" id="fontPreview" style="font-size:26px;margin:.4em 0">ٱللَّهُ نُورُ ٱلسَّمَٰوَٰتِ وَٱلۡأَرۡضِۚ مَثَلُ نُورِهِۦ كَمِشۡكَوٰةٖ فِيهَا مِصۡبَاحٌۖ</p>
    <p class="small muted">صفحات المصحف تُعرض دائماً بخط طبعة مجمع الملك فهد (QCF4) المطابق للمصحف الورقي.</p>
    <h3>حجم النص القرآني</h3><input type="range" id="sSize" min="80" max="160" step="5" value="${settings.quranSize}">
    <div class="row" style="margin-top:18px"><button class="btn" id="sReset">${esc(t('reset'))}</button></div>
    <p class="small muted" style="margin-top:20px">مشكاة الهدى ${CONFIG.version} — تُحفظ التفضيلات في متصفحك تلقائياً.</p>`;
  const s = $('#settings');
  s.querySelector('[data-close]').onclick = toggleSettings;
  $('#sLang', s).onchange = e => { settings.lang = e.target.value; commit(true); };
  $$('[data-theme-id]', s).forEach(b => b.onclick = () => { settings.theme = b.dataset.themeId; commit(); renderSettings(); });
  const bindC = (id, k) => { $(id, s).oninput = e => { settings.custom[k] = e.target.value; commit(); }; };
  bindC('#cPrimary', 'primary'); bindC('#cAccent', 'accent'); bindC('#cBg', 'bg'); bindC('#cInk', 'ink');
  $('#sUi', s).onchange = e => { settings.uiFont = e.target.value; commit(); };
  $('#sHead', s).onchange = e => { settings.headFont = e.target.value; commit(); };
  $('#sQuran', s).onchange = e => { settings.quranFont = e.target.value; commit(); };
  $('#sSize', s).oninput = e => { settings.quranSize = +e.target.value; document.documentElement.style.fontSize = ''; document.documentElement.style.setProperty('--qscale', settings.quranSize / 100); commit(); };
  $('#sReset', s).onclick = () => { Object.assign(settings, structuredClone(DEFAULTS), { lang: settings.lang }); commit(true); renderSettings(); };
}
function commit(rerender = false) {
  saveSettings(); applySettings();
  if (rerender) { renderNav(); renderSettings(); route(); updateDate(); }
}
// القوائم الجانبية متنافية: فتح أيّها يغلق الأخرى (لا تُفتح القائمة اليمنى والإعدادات معاً أبداً)
function closeNav() { document.body.classList.remove('nav-open'); $('#menuBtn')?.setAttribute('aria-expanded', 'false'); }
function closeSettings() { const s = $('#settings'); if (!s?.classList.contains('open')) return; s.classList.remove('open'); s.setAttribute('aria-hidden', 'true'); document.body.classList.remove('settings-open'); }
function toggleNav() {
  const open = !document.body.classList.contains('nav-open');
  if (open) closeSettings();
  document.body.classList.toggle('nav-open', open);
  $('#menuBtn').setAttribute('aria-expanded', String(open));
}
function toggleSettings() {
  const s = $('#settings'), open = !s.classList.contains('open');
  if (open) { closeNav(); renderSettings(); }
  document.body.classList.toggle('settings-open', open);
  s.classList.toggle('open', open);
  s.setAttribute('aria-hidden', String(!open));
}

// ---------- الموجّه ----------
let cleanup = null;
function currentRoute() {
  const [id, ...rest] = (location.hash.slice(1) || 'home').split('-');
  return { id: ROUTES.some(r => r.id === id) ? id : 'home', arg: rest.join('-') };
}
export const ctx = { settings, saveSettings, t, lang, langInfo, navigate: (h) => { location.hash = h; } };

async function route() {
  const { id, arg } = currentRoute();
  if (typeof cleanup === 'function') { try { cleanup(); } catch {} }
  cleanup = null;
  const view = $('#view');
  closeNav(); closeSettings();
  markNav();
  document.body.dataset.route = id;
  document.title = `${t(id === 'home' ? 'appName' : (ROUTES.find(r => r.id === id)?.label || id))} | ${t('appName')}`;
  view.innerHTML = `<div class="empty"><span class="spinner"></span><p>${esc(t('loading'))}</p></div>`;
  try {
    if (id === 'home') cleanup = await renderHome(view);
    else {
      const mod = await import(`./modules/${id}.js`);
      cleanup = await mod.mount(view, { ...ctx, arg });
    }
  } catch (e) {
    console.error(e);
    view.innerHTML = `<div class="warn">تعذّر تحميل القسم: ${esc(e.message)}</div>`;
  }
  view.focus({ preventScroll: true });
  window.scrollTo(0, 0);
}

// ---------- الصفحة الرئيسية + الدعاء المتغير ----------
// الأدعية في js/data/duas.js: نبوية صحيحة قصيرة + قرآنية قصيرة
const DUA_POOL = [...PROPHETIC.map((d, i) => ({ k: 'p' + i, p: d })), ...QURANIC.map((q, i) => ({ k: 'q' + i, q }))];
function pickDua(skip = new Set()) {
  // يتغير في كل زيارة/تحديث، مع تجنّب تكرار آخر دعاء ظهر ومع استبعاد ما لا يتسع لسطرين
  const last = store.get('lastDuaK', '');
  const pool = DUA_POOL.filter(d => !skip.has(d.k) && d.k !== last);
  const d = (pool.length ? pool : DUA_POOL)[Math.floor(Math.random() * (pool.length || DUA_POOL.length))];
  store.set('lastDuaK', d.k);
  return d;
}

async function renderHome(view, tried = new Set()) {
  const d = pickDua(tried);
  let text, src, link = '', s, a1, a2;
  if (d.p) { text = d.p.ar; src = d.p.src; }
  else {
    [s, a1, a2] = d.q;
    const [meta, uth] = await Promise.all([Q.meta(), Q.uthmani()]);
    const sur = meta.surahs[s - 1];
    text = ''; for (let a = a1; a <= a2; a++) text += `${uth[s - 1][a - 1]} ﴿${arNum(a)}﴾ `;
    src = `${t('surah')} ${sur.ar} — ${t('ayah')} ${a1 === a2 ? arNum(a1) : arNum(a1) + '–' + arNum(a2)}`;
    link = `<a class="btn" href="#mushaf-${s}:${a1}">${icon('mushaf')}<span>${esc(t('mushaf'))}</span></a>`;
  }
  const last = store.get('lastPage', 1);
  const g = GROUPS[lang()] || GROUPS.en;
  const groups = g.map((title, gi) => gi === 0 ? '' : `<section class="hg"><h2 class="hg-t">${esc(title)}</h2><nav class="quick">${ROUTES.filter(r => r.group === gi && !r.hidden).map(r => `<a href="#${r.id}"><span class="ic">${icon(r.ic)}</span><b>${esc(SHORT[r.id] && lang() === 'ar' ? SHORT[r.id] : t(r.label || r.id))}</b><small>${esc(DESC[r.id] || '')}</small></a>`).join('')}${gi === 2 ? `<a href="#mushaf-recite"><span class="ic">${icon('mic')}</span><b>${lang() === 'ar' ? 'تسميع القرآن' : 'Recite Quran'}</b><small>اقرأ من حفظك والصفحة مخفية، مع عدّ الأخطاء</small></a>` : ''}</nav></section>`).join('');
  const lastM = store.get('matnLast');

  view.innerHTML = `
  <header class="kw">
    <div class="kw-top"><span>${esc(hijri(new Date(), lang() === 'ar' ? 'ar-SA' : lang()))}</span><span id="kwCity"></span></div>
    <div class="kw-belt"><h1>${esc(t('appName'))}</h1></div>
    <a class="kw-next" id="homeNext" href="#times"><small>${esc(t('nextPrayer'))}</small><b>—</b><span class="left" id="homeNextSub"></span></a>
    <div class="kw-day" id="kwDay"></div>
  </header>
  <section class="hero" aria-label="${esc(t('welcomeDua'))}">
    <span class="label">${esc(t('welcomeDua'))}</span>
    <div class="dua" title="${esc(text)}">${esc(text.trim())}</div>
    <div class="dua-tr" id="duaTr"></div>
    <div class="src">${esc(src)}</div>
    <div class="row">${link}<button class="btn" id="newDua">${icon('refresh')}<span>دعاء آخر</span></button></div>
  </section>
  <a class="kw-feature" href="#sim3d-explore" style="background-image:url(assets/home-haram.jpg)"><div><h2>استكشف مكة</h2><p>تجوّل في المسجد الحرام وما حوله بالمجسّم، واعرف الأبواب ومحطات الحافلات، وتدرّب على الطواف والسعي قبل أن تصل.</p><span class="btn">${icon('sim3d')}<span>ابدأ الجولة</span></span></div></a>
  <div class="home-strip">
    <a class="card hs" href="#mushaf-p${last}"><div class="muted small">متابعة القراءة</div><div class="stat-big">${esc(t('page'))} ${arNum(last)}</div></a>
    <a class="card hs" id="homeZad" href="#zad"><div class="muted small">${esc(t('zad'))}</div><div class="hs-ring"><svg viewBox="0 0 36 36"><circle cx="18" cy="18" r="15.9" class="bg"/><circle cx="18" cy="18" r="15.9" class="fg" stroke-dasharray="0 100"/></svg><b>—</b></div><div class="muted small" id="homeZadSub"></div></a>
    ${lastM ? `<a class="card hs" id="homeMatn" href="#mutun-${esc(lastM.id)}"><div class="muted small">آخر متن</div><div class="stat-big">—</div></a>` : ''}
    <a class="card hs" id="homeAyyam" href="#ayyam"><div class="muted small">${esc(t('ayyam'))}</div><div class="hs-ev" id="homeAyyamT">—</div></a>
    ${store.get('khatma') ? `<div class="card hs" id="homeKhatma"><div class="muted small">${esc(t('khatma'))}</div><div class="stat-big">—</div></div>` : ''}
  </div>
  ${groups}`;
  if (lastM) import('./core/util.js').then(u => u.local('mutun/index.json')).then(ix => { const m = ix.find(x => x.id === lastM.id), el = $('#homeMatn .stat-big'); if (m && el) el.textContent = m.title; }).catch(() => {});

  // زاد يومي + ذاكرة الأيام
  import('./modules/zad.js').then(m => m.zadToday?.()).then(z => {
    const box = $('#homeZad'); if (!box || !z) return;
    box.querySelector('.fg').setAttribute('stroke-dasharray', `${z.pct} 100`);
    box.querySelector('.hs-ring b').textContent = `${arNum(z.pct)}٪`;
    $('#homeZadSub').textContent = `${arNum(z.done)} من ${arNum(z.total)} مهام اليوم`;
  }).catch(() => {});
  import('./modules/ayyam.js').then(m => {
    const hp = m.hijriParts(), ev = m.eventsFor(hp.m, hp.d);
    const el = $('#homeAyyamT'); if (!el) return;
    const first = ev.exact[0] || ev.month[0];
    const yy = (y) => y == null ? '' : y > 0 ? ` (${arNum(y)} هـ)` : ` (${arNum(-y)} ق.هـ)`;
    el.textContent = first ? `${ev.exact[0] ? '' : 'في هذا الشهر: '}${first.t}${yy(first.y)}` : 'تصفّح وقائع هذا الشهر';
  }).catch(() => {});

  // لا يتجاوز الدعاء سطرين: إن زاد عن سطرين على هذه الشاشة اختير دعاء أقصر
  const duaEl = $('.hero .dua', view);
  const lh = parseFloat(getComputedStyle(duaEl).lineHeight) || 40;
  if (duaEl.scrollHeight > lh * 2.3 && tried.size < DUA_POOL.length - 1) { tried.add(d.k); return renderHome(view, tried); }
  // إعادة الفحص بعد تحميل الخطوط (قد يتغير عرض النص)
  document.fonts?.ready.then(() => { if (duaEl.isConnected && duaEl.scrollHeight > lh * 2.3 && tried.size < DUA_POOL.length - 1) { tried.add(d.k); renderHome(view, tried); } });
  $('#newDua').onclick = () => renderHome(view);
  // ترجمة الدعاء بحسب لغة الواجهة (القرآني من ترجمة المعاني، والنبوي بالإنجليزية لغير العربية)
  const li = langInfo();
  if (lang() !== 'ar') {
    if (d.p) $('#duaTr').textContent = d.p.en;
    else if (li.qt) Q.translation(li.qt, s).then(tr => {
      const out = []; for (let a = a1; a <= a2; a++) out.push(tr[a - 1]);
      const el = $('#duaTr'); if (el) { el.dir = li.dir; el.textContent = out.join(' '); }
    }).catch(() => {});
  }
  // الصلاة القادمة
  let clock = null;
  import('./modules/times.js').then(m => {
    const paint = () => {
      const box = $('#homeNext'); if (!box) { clearInterval(clock); return; }
      const sum = m.nextPrayerSummary(), day = m.dayTimes();
      box.querySelector('b').textContent = `${sum.name} ${sum.time}`;
      $('#homeNextSub').textContent = sum.leftText; $('#kwCity').textContent = sum.city;
      $('#kwDay').innerHTML = day.map(d => `<div class="${d.on ? 'on' : d.past ? 'past' : ''}">${esc(d.name)}<b>${esc(d.time)}</b></div>`).join('');
    };
    paint(); clock = setInterval(paint, 20000);
  }).catch(() => {});
  if (store.get('khatma')) import('./modules/khatma.js').then(m => m.summary?.()).then(sm => {
    const box = $('#homeKhatma'); if (!box || !sm) return;
    box.querySelector('.stat-big').textContent = sm.title;
    box.insertAdjacentHTML('beforeend', `<div class="muted small">${esc(sm.sub)}</div><a class="btn sm" href="#khatma">${esc(t('explore'))}</a>`);
  }).catch(() => {});
}
const SHORT = { mushaf: 'المصحف', khatma: 'الختمة', qmap: 'العلاقات القرآنية', test: 'اختبار الحفظ', mutun: 'المتون', tajweed: 'التجويد', salah: 'الصلاة', hajj: 'الحج والعمرة', sim3d: 'استكشف مكة', times: 'المواقيت', qibla: 'القبلة', azkar: 'الأذكار', tasbih: 'المسبحة', zad: 'زاد يومي', search: 'البحث', fatwa: 'الفتاوى', zakat: 'الزكاة', mirath: 'المواريث', atlas: 'التاريخ', ayyam: 'ذاكرة الأيام' };
const DESC = {
  tajweed: 'دورة للمبتدئين في ١٢ درساً بتدريبات، ومخارج الحروف برسم متحرك', zad: 'مهام يومية ونسبة إنجاز', ayyam: 'وقائع التاريخ الإسلامي في مثل هذا اليوم الهجري',
  mushaf: 'طبعة مجمع الملك فهد، تفسير، ترجمات، تلاوات', test: 'تسميع بصوتك وتقييم فوري', khatma: 'ورد يومي ومتابعة الإنجاز',
  mutun: 'سبعة وسبعون متناً: قراءة واستماع وتسميع بالصوت', salah: 'الفروض والنوافل والصلوات الخاصة', hajj: 'المناسك خطوة بخطوة',
  sim3d: 'عِش المنسك واستكشف مكة والمسجد الحرام', times: 'مواقيت دقيقة لكل المدن', qibla: 'بوصلة وحساب دقيق',
  azkar: 'حصن المسلم مع عدّاد', search: 'بحث فوري في آيات القرآن وكتب الحديث التسعة', tasbih: 'عدّاد تسبيح بأهداف وأذكار مخصصة', mirath: 'قسمة التركة بالفروض والعصبات والحجب', qmap: 'خريطة تربط الكلمة بآياتها وقصصها وموضوعاتها', atlas: 'قصة الإسلام في سبعة فصول سهلة، مع خريطة', fatwa: 'بحث في فتاوى الشيخ ابن باز', zakat: 'نقد وذهب وتجارة وزروع وأنعام',
};

// ---------- التاريخ ووضع التركيز ----------
function updateDate() {
  const l = lang();
  $('#todayDate').textContent = `${hijri(new Date(), l === 'ar' ? 'ar-SA' : l)} • ${greg(new Date(), l)}`;
}
function toggleFocus(force) {
  const on = force ?? !document.body.classList.contains('focus');
  document.body.classList.toggle('focus', on);
  let b = $('.exit-focus');
  if (!b) {
    b = document.createElement('button');
    b.className = 'btn exit-focus'; b.innerHTML = `${icon('x')}<span>${esc(t('focus'))}</span>`;
    b.onclick = () => toggleFocus(false);
    document.body.appendChild(b);
  }
  if (on) document.documentElement.requestFullscreen?.().catch(() => {});
  else if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
}
export { toggleFocus };

// ---------- الإقلاع ----------
applySettings();
document.documentElement.style.setProperty('--qscale', settings.quranSize / 100);
renderNav();
updateDate();
$('#menuBtn').onclick = toggleNav;
$('#navScrim').onclick = () => { closeNav(); closeSettings(); };
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { closeNav(); closeSettings(); } });
$('#settingsBtn').onclick = toggleSettings;
$('#focusBtn').onclick = () => toggleFocus();
window.addEventListener('hashchange', route);
route();
if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  const hadSW = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(r => r.update()).catch(() => {});
  // عند وصول نسخة جديدة من الموقع: إعادة تحميل الصفحة مرة واحدة لتظهر التحديثات فوراً
  let reloaded = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (hadSW && !reloaded) { reloaded = true; location.reload(); } });
}
