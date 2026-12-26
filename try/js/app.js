// =====================================================================
//  مشكاة الهدى — نواة التطبيق: الموجّه، القائمة، الإعدادات، الصفحة الرئيسية
// =====================================================================
import { CONFIG } from './config.js';
import { READY, phoneLang, t, setLang, lang, langInfo } from './core/i18n.js';
import { loadLang, watch as watchLang } from './core/tr.js';
import { store, $, $$, esc, hijri, greg, toast, arNum } from './core/util.js';
import { backup, restore, report } from './core/files.js';
import { dimmed, notHere, needNet, NET, PACK, usage, remove, mb, native } from './core/packs.js';
import { icon } from './core/icons.js';
import { tour, stopTour, resetTours } from './core/tour.js';
import { needWelcome, welcome } from './core/welcome.js';
import { pick, card, img, onTurn, KIDS } from './core/promos.js';

// ---------- الأقسام ----------
export const ROUTES = [
  { id: 'home',    ic: 'home', group: 0 },
  { id: 'mushaf',  ic: 'mushaf', group: 1, c: '#0f7b5f' },
  { id: 'khatma',  ic: 'khatma', group: 1, c: '#2e7d32' },
  { id: 'test',    ic: 'test', group: 2, c: '#6a4fc6' },
  { id: 'mutun',   ic: 'mutun', group: 2, c: '#8e5b2b' },
  { id: 'tajweed', ic: 'tajweed', group: 2, c: '#c2185b' },
  { id: 'salah',   ic: 'salah', group: 3, c: '#1565c0' },
  { id: 'hajj',    ic: 'hajj', group: 3, c: '#5d4037' },
  { id: 'sim3d',   ic: 'sim3d', group: 3, c: '#37474f' },
  { id: 'rafiq',   ic: 'locate', group: 3, c: '#7a5a1c' },
  { id: 'times',   ic: 'times', group: 3, c: '#ef6c00' },
  { id: 'qibla',   ic: 'qibla', group: 3, c: '#00695c' },
  { id: 'azkar',   ic: 'azkar', group: 4, c: '#d4a017' },
  { id: 'tasbih',  ic: 'tasbih', group: 4, c: '#7b1fa2' },
  { id: 'zad',     ic: 'zad', group: 4, c: '#388e3c' },
  { id: 'search',  ic: 'search', group: 5, label: 'searchAll', c: '#455a64' },
  { id: 'hadith',  ic: 'hadith', group: 5, hidden: true }, // الأربعون النووية — يُفتح من صفحة البحث
  { id: 'zakat',   ic: 'zakat', group: 5, c: '#a1887f' },
  { id: 'mirath',  ic: 'mirath', group: 5, c: '#6d4c41' },
  { id: 'atlas',   ic: 'atlas', group: 6, c: '#b71c1c' },
  { id: 'ayyam',   ic: 'ayyam', group: 6, c: '#283593' },
  { id: 'kids',    ic: 'star', group: 7, c: '#c2185b' },
  { id: 'about',   ic: 'info', group: 7, hidden: true }, // المصادر والحقوق: تُفتح من الإعدادات
];
// محاكاة تُفتح من القائمة مباشرة
const SIMS = { salah: [['sim3d-wudu', 'drop', 'محاكاة الوضوء', 'wudu'], ['sim3d-tayammum', 'sand', 'محاكاة التيمم', 'tayammum'], ['sim3d-salah', 'sim3d', 'محاكاة الصلاة', 'salah'], ['sim3d-janazah', 'moon', 'صلاة الجنازة', 'janazah'], ['sim3d-umrah', 'sim3d', 'محاكاة العمرة', 'tawaf'], ['sim3d-hajj', 'sim3d', 'محاكاة الحج', 'simhajj']] };
// صورة كل قسم في قائمة الجوال، وعرضها من ستة أعمدة (نصف الصف ٣، ثلثه ٢، كله ٦)
// بطاقة «استكشف مكة» تفتحها هي، لا آخر محاكاة فُتحت
const HREF = { sim3d: 'sim3d-explore' };
const PIC = { mushaf: 'mushaf', khatma: 'khatma', test: 'mic', mutun: 'mutun', tajweed: 'tajweed', salah: 'mihrab', hajj: 'manasik', sim3d: 'haram', rafiq: 'masaa' };
const WIDE = { mushaf: 3, khatma: 3, salah: 3, 'sim3d-wudu': 3, 'sim3d-umrah': 3, 'sim3d-hajj': 3, hajj: 3, sim3d: 3, search: 2, zakat: 2, mirath: 2, atlas: 3, ayyam: 3, kids: 6 };
const GROUPS = {
  ar: ['', 'القرآن الكريم', 'الحفظ والتعلّم', 'العبادات', 'الذكر واليوم', 'العلم والأدوات', 'التاريخ', 'للصغار'],
  en: ['', 'Quran', 'Memorize & Learn', 'Worship', 'Dhikr & Day', 'Knowledge & Tools', 'History', 'Kids'],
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
// أول مرة: لغة الجوال. ومن استعمل الموقع من قبل يبقى على العربية حتى يغيّرها بنفسه
if (!saved) { if (!store.any()) settings.lang = phoneLang(); store.set('settings', settings); }
// ترقية لمرة واحدة: الخط الكوفي القديم والسمة الافتراضية القديمة إلى الواجهة الجديدة، مع إبقاء بقية اختيارات المستخدم
if (saved && saved.v !== 2) { settings.v = 2; if (/Kufi/.test(settings.headFont)) settings.headFont = DEFAULTS.headFont; if (/Kufi/.test(settings.uiFont)) settings.uiFont = DEFAULTS.uiFont; if (settings.theme === 'emerald') settings.theme = 'kiswah'; store.set('settings', settings); }
if (!READY.some(l => l.code === settings.lang)) settings.lang = 'en';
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
  r.style.setProperty('--head-font', settings.headFont === 'Mishkat Thuluth' ? "'Amiri', 'Tajawal', serif" : `'${settings.headFont}', 'Amiri', serif`);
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
    if (r.group !== last && g[r.group]) { if (r.group === 1 || r.group === 4) html += `<div class="nv-pr">${card(pick(1, r.group + 6)[0], { cls: 'nv' })}</div>`; html += `<div class="group">${esc(g[r.group])}</div>`; }
    last = r.group;
    const im = (k) => `<img class="nv-im" src="${img(k, '-s')}" alt="" loading="lazy" decoding="async">`;
    html += `<a href="#${HREF[r.id] || r.id}" data-route="${r.id}" class="nw${WIDE[r.id] || 2}" style="--c:${r.c || 'var(--primary)'}">${r.id === 'home' ? '' : im(PIC[r.id] || r.id)}<span class="ic">${icon(r.ic)}</span><span>${esc(arT(r.id))}</span></a>`;
    for (const [href, ic, n, p] of SIMS[r.id] || []) html += `<a href="#${href}" data-route="sim3d" data-sub class="nw${WIDE[href] || 2}">${im(p)}<span class="ic">${icon(ic)}</span><span>${n}</span></a>`;
  }
  $('#sidenav').innerHTML = html;
  markOffline();
  renderBottomNav();
  markNav();
}
// شريط سفلي للهاتف: أكثر الأقسام استعمالاً + زر القائمة الكاملة
function renderBottomNav() {
  let bn = $('#bottomNav');
  if (!bn) { bn = document.createElement('nav'); bn.id = 'bottomNav'; bn.className = 'bottom-nav'; bn.setAttribute('aria-label', 'تنقل سريع'); document.body.appendChild(bn); }
  const items = [['home', 'home', 'الرئيسية'], ['mushaf', 'mushaf', 'المصحف'], ['test', 'test', 'الاختبار'], ['azkar', 'azkar', 'الأذكار']];
  bn.innerHTML = items.map(([id, ic, short]) => `<a href="#${id}" data-route="${id}"><span>${icon(ic)}</span><small>${esc(short)}</small></a>`).join('')
    + `<button type="button" id="bnMenu"><span>${icon('menu')}</span><small>الأقسام</small></button>`;
  $('#bnMenu').onclick = (e) => { e.stopPropagation(); toggleNav(); };
}
function markNav() {
  const cur = currentRoute().id, id = cur === 'hadith' ? 'search' : cur;
  $$('#sidenav a, #bottomNav a').forEach(a => a.classList.toggle('on', a.dataset.route === id && !('sub' in a.dataset) && !a.classList.contains('pr')));
}

// ---------- لوحة الإعدادات ----------
function renderSettings() {
  const opt = (list, val) => list.map(([v, n]) => `<option value="${esc(v)}" ${v === val ? 'selected' : ''}>${esc(n)}</option>`).join('');
  $('#settings').innerHTML = `
    <div class="row"><h2 style="margin:0">${esc(t('settings'))}</h2><span class="spacer"></span><button class="icon-btn" data-close aria-label="${esc(t('close'))}">${icon('x')}</button></div>
    <div id="sAl"></div>
    <h3>${esc(t('language'))}</h3>
    <select id="sLang">${READY.map(l => `<option value="${l.code}" ${l.code === settings.lang ? 'selected' : ''}>${esc(l.name)}</option>`).join('')}</select>
    <h3>${esc(t('theme'))}</h3>
    <div class="swatches">${THEMES.map(([id, p, b]) => `<button class="swatch ${settings.theme === id ? 'on' : ''}" data-theme-id="${id}" style="background:${p ? `linear-gradient(135deg, ${p} 50%, ${b} 50%)` : 'conic-gradient(#e74c3c,#f1c40f,#2ecc71,#3498db,#9b59b6,#e74c3c)'}">${esc(themeName(id))}</button>`).join('')}</div>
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
    <p class="small muted">صفحات المصحف تُعرض دائماً بخط حفص العثماني من مجمع الملك فهد، وبترتيب صفحات مصحف المدينة.</p>
    <h3>حجم النص القرآني</h3><input type="range" id="sSize" min="80" max="160" step="5" value="${settings.quranSize}">
    <h3>شرح الأقسام</h3><p class="small muted">شرح مكتوب قصير يظهر أول ما تدخل كل قسم.</p>
    <div class="row"><button class="btn" id="sTour">${icon('refresh')}<span>أعد الشروحات</span></button><button class="btn" id="sWel">${icon('sparkle')}<span>اختر اللون والخط والقارئ</span></button></div>
    <h3>حفظ نسختك</h3><p class="small muted">ملف فيه وردك وختمتك وعلاماتك وتقدّمك، تسترجعه في أي جهاز. بلا تسجيل دخول.</p>
    <div class="row"><button class="btn" id="sCopy">${icon('download')}<span>احفظ نسخة</span></button><button class="btn" id="sRs">${icon('refresh')}<span>استرجع نسخة</span></button></div>
    <h3>الملفات المحمّلة</h3><div id="sPk"><p class="small muted">…</p></div>
    <div class="row" style="margin-top:18px"><button class="btn" id="sRep">${icon('info')}<span>بلّغ عن خطأ</span></button><button class="btn" id="sReset">${esc(t('reset'))}</button></div>
    <p class="small muted" style="margin-top:20px">مشكاة الهدى ${CONFIG.version} — كل شيء محفوظ في جهازك وحده. <a class="lnk" href="#about">المصادر والحقوق</a> · <a class="lnk" href="${CONFIG.site}privacy.html" target="_blank" rel="noopener">الخصوصية</a></p>`;
  const s = $('#settings');
  import('./core/alerts.js').then(m => m.panel($('#sAl'))).catch(() => {});
  $('#sTour', s).onclick = () => { resetTours(); closeSettings(); toast('ستظهر الشروحات عند دخول كل قسم'); const r = currentRoute(); tour(r.id, r.arg); };
  $('#sWel', s).onclick = () => { closeSettings(); hello(); };
  s.querySelector('[data-close]').onclick = toggleSettings;
  $('#sLang', s).onchange = e => { setLanguage(e.target.value); };
  $$('[data-theme-id]', s).forEach(b => b.onclick = () => { settings.theme = b.dataset.themeId; commit(); renderSettings(); });
  const bindC = (id, k) => { $(id, s).oninput = e => { settings.custom[k] = e.target.value; commit(); }; };
  bindC('#cPrimary', 'primary'); bindC('#cAccent', 'accent'); bindC('#cBg', 'bg'); bindC('#cInk', 'ink');
  $('#sUi', s).onchange = e => { settings.uiFont = e.target.value; commit(); };
  $('#sHead', s).onchange = e => { settings.headFont = e.target.value; commit(); };
  $('#sQuran', s).onchange = e => { settings.quranFont = e.target.value; commit(); };
  $('#sSize', s).oninput = e => { settings.quranSize = +e.target.value; document.documentElement.style.fontSize = ''; document.documentElement.style.setProperty('--qscale', settings.quranSize / 100); commit(); };
  $('#sCopy', s).onclick = backup; $('#sRs', s).onclick = restore; $('#sRep', s).onclick = () => report();
  const files = async () => {
    const L = await usage(), box = $('#sPk'); if (!box) return;
    box.innerHTML = L.length ? L.map((x, i) => `<div class="pk-l"><span><b>${x.n}</b><small>${mb(x.b)}</small></span><button class="icon-btn" data-i="${i}" aria-label="حذف ${x.n}">${icon('trash')}</button></div>`).join('') : '<p class="small muted">لم تحمّل شيئاً بعد. تُحمَّل الملفات من داخل أقسامها.</p>';
    $$('[data-i]', box).forEach(b => b.onclick = async () => { await remove(L[+b.dataset.i]); toast('حُذفت الملفات، ويمكنك تحميلها ثانية من القسم'); files(); });
  }; files();
  $('#sReset', s).onclick = () => { Object.assign(settings, structuredClone(DEFAULTS), { lang: settings.lang }); commit(true); renderSettings(); };
}
function setLanguage(c) { if (c === settings.lang) return; settings.lang = c; saveSettings(); location.reload(); }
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
// أقسام مادتها ما زالت بالعربية: يُنبَّه عليها في أعلى الصفحة عند اختيار لغة أخرى
const AR_BODY = new Set(['salah', 'hajj', 'sim3d', 'rafiq', 'tajweed', 'azkar', 'hadith', 'atlas', 'ayyam', 'zakat', 'mirath', 'kids']);
function currentRoute() {
  const [id, ...rest] = (location.hash.slice(1) || 'home').split('-');
  return { id: ROUTES.some(r => r.id === id) ? id : 'home', arg: rest.join('-') };
}
export const ctx = { settings, saveSettings, t, lang, langInfo, navigate: (h) => { location.hash = h; } };
// في التطبيق: زر «ذكّرني» في الأقسام التي لها تنبيه
const REMIND = { times: 'نبّهني وقت الصلاة', azkar: 'ذكّرني بالأذكار', khatma: 'ذكّرني بوردي' };
const openAlerts = () => { store.set('alSeen', 1); if (!$('#settings').classList.contains('open')) toggleSettings(); $('#settings').scrollTop = 0; };

let routeN = 0;
async function route() {
  const my = ++routeN;
  const { id, arg } = currentRoute(); stopTour();
  if (typeof cleanup === 'function') { try { cleanup(); } catch {} }
  cleanup = null;
  // كل فتح له صفحته، فما تأخر تحميله من قسم سابق لا يظهر فوق القسم الجديد
  const old = $('#view'), view = old.cloneNode(false); old.replaceWith(view); $$('.modal-wrap').forEach(m => m._close ? m._close() : m.remove());
  closeNav(); closeSettings();
  markNav();
  document.body.dataset.route = id; $('#repFoot').hidden = id === 'home' || id === 'mushaf' || id === 'sim3d';
  document.title = id === 'home' ? t('appName') : `${t(ROUTES.find(r => r.id === id)?.label || id)} | ${t('appName')}`;
  view.innerHTML = `<div class="empty"><span class="spinner"></span><p>${esc(t('loading'))}</p></div>`;
  try {
    if (id === 'home') cleanup = await renderHome(view);
    else {
      const mod = await import(`./modules/${id}.js`); if (my !== routeN) return;
      const done = await mod.mount(view, { ...ctx, arg });
      if (my !== routeN) { try { done?.(); } catch { /* أُغلق */ } return; }
      cleanup = done;
    }
  } catch (e) {
    if (my !== routeN) return;
    console.error(e);
    const off = !navigator.onLine;
    view.innerHTML = `<div class="empty fail"><span class="pk-i off">${icon(off ? 'globe' : 'info')}</span><h2>${off ? 'تحتاج هذه الصفحة إلى نت' : 'لم تُفتح الصفحة'}</h2><p>${off ? 'افتحها مرة واحدة وأنت متصل، ثم تعمل بعدها بدون نت.' : 'قد يكون الاتصال ضعيفاً. جرّب مرة أخرى، وإن تكرّر فبلّغنا.'}</p><button class="btn primary" id="again">أعد المحاولة</button></div>`;
    $('#again').onclick = () => route();
  }
  if (native() && REMIND[id]) { const h = $('.page-head', view); if (h) { h.insertAdjacentHTML('beforeend', `<button type="button" class="btn al-b">${icon('bell')}<span>${REMIND[id]}</span></button>`); $('.al-b', h).onclick = (e) => { e.stopPropagation(); openAlerts(); }; } }
  if (lang() !== 'ar' && AR_BODY.has(id)) ($('.page-head', view) || view.firstElementChild)?.insertAdjacentHTML('afterend', `<p class="ar-note">${icon('globe')}<span>${esc(t('contentArNote'))}</span></p>`);
  view.focus({ preventScroll: true });
  window.scrollTo(0, 0);
  if (currentRoute().id === id) tour(id, arg);
}

// ---------- الصفحة الرئيسية ----------
const arT = (id) => SHORT[id] ? SHORT[id] : t(ROUTES.find(r => r.id === id)?.label || id);
async function renderHome(view) {
  const h = new Date().getHours(), [zk, zn, zs] = h >= 3 && h < 13 ? ['sabah', 'أذكار الصباح', 'sunrise'] : h >= 13 && h < 21 ? ['masa', 'أذكار المساء', 'sunset'] : ['nawm', 'أذكار النوم', 'moon'];
  const last = store.get('lastPage', 1);
  view.innerHTML = `
  <header class="kw">
    <div class="kw-top"><span>${esc(hijri(new Date(), lang() === 'ar' ? 'ar-SA' : lang()))}</span><span id="kwCity"></span></div>
    <div class="kw-belt"><h1>${esc(t('appName'))}</h1></div>
    <a class="kw-next" id="homeNext" href="#times"><small>${esc(t('nextPrayer'))}</small><b>—</b><span class="left" id="homeNextSub"></span></a>
    <div class="kw-day" id="kwDay"></div>
  </header>
  <div class="hm">
    <a class="hm-r" id="hmW" href="#mushaf-p${last}"><span class="hm-i">${icon('mushaf')}</span><span class="hm-t"><b>وردك</b><small>أكمل من صفحة ${arNum(last)}</small></span><span class="hm-g">${icon('next')}</span></a>
    <a class="hm-r" id="hmZ" href="#azkar-${zk}"><span class="hm-i">${icon(zs)}</span><span class="hm-t"><b>${zn}</b><small id="hmZs"></small></span><span class="hm-g">${icon('next')}</span></a>
    <a class="hm-r" id="hmA" href="#ayyam"><span class="hm-i">${icon('ayyam')}</span><span class="hm-t"><b>حكاية اليوم</b><small id="homeAyyamT"></small></span><span class="hm-g">${icon('next')}</span></a>
  </div>
  <section class="prs" id="prs" aria-label="اكتشف"></section>
  ${card(KIDS, { cls: 'kids' })}
  <button class="btn hm-all" id="hmAll">${icon('menu')}<span>كل الأقسام</span></button>`;
  $('#hmAll').onclick = (e) => { e.stopPropagation(); toggleNav(); };
  if (native() && !store.get('alSeen')) { $('.hm').insertAdjacentHTML('afterbegin', `<button type="button" class="hm-r" id="hmB"><span class="hm-i">${icon('bell')}</span><span class="hm-t"><b>نبّهني وقت الصلاة</b><small>وأضف الصلاة القادمة إلى شاشتك</small></span><span class="hm-g">${icon('next')}</span></button>`); $('#hmB').onclick = (e) => { e.stopPropagation(); openAlerts(); }; }
  markOffline();
  import('./modules/khatma.js').then(m => m.wirdToday?.()).then(w => {
    const el = $('#hmW'); if (!el || !w) return; el.querySelector('small').textContent = w.done ? 'تم ورد اليوم، تقبّل الله' : `من صفحة ${arNum(w.from)} إلى ${arNum(w.to)}`;
    el.classList.toggle('done', !!w.done); if (!w.done && !(last >= w.from && last <= w.to)) el.href = `#mushaf-p${w.from}`;
  }).catch(() => {});
  import('./modules/azkar.js').then(m => m.zikrPct?.(zk)).then(p => { const el = $('#hmZs'); if (!el || p == null) return; el.textContent = p >= 100 ? 'أتممتها، تقبّل الله' : p ? `أنجزت ${arNum(p)}٪` : 'لم تبدأ بعد'; $('#hmZ').classList.toggle('done', p >= 100); }).catch(() => {});
  if (store.get('rafiq')?.on) import('./modules/rafiq.js').then(m => { const l = m.rafiqLine(), box = $('.hm'); if (l && box) box.insertAdjacentHTML('afterbegin', `<a class="hm-r" href="#rafiq"><span class="hm-i">${icon('locate')}</span><span class="hm-t"><b>أكمل عمرتك</b><small>${esc(l)}</small></span><span class="hm-g">${icon('next')}</span></a>`); }).catch(() => {});
  import('./modules/ayyam.js').then(m => {
    const hp = m.hijriParts(), ev = m.eventsFor(hp.m, hp.d), el = $('#homeAyyamT'); if (!el) return;
    const f = ev.exact[0], yy = (y) => y == null ? '' : y > 0 ? ` (${arNum(y)} هـ)` : ` (${arNum(-y)} ق.هـ)`; el.textContent = f ? f.t + yy(f.y) : m.storyOf(hp.m, hp.d).t;
  }).catch(() => {});
  const box = $('#prs'), deal = () => {
    const L = pick(5); box.innerHTML = `<div class="prs-r">${L.map((x, i) => card(x, { lazy: i > 0 })).join('')}</div><div class="prs-d" aria-hidden="true">${L.map((_, i) => `<i class="${i ? '' : 'on'}"></i>`).join('')}</div>`;
    const R = box.firstElementChild, D = box.lastElementChild.children; let f = 0; R.onscroll = () => { cancelAnimationFrame(f); f = requestAnimationFrame(() => { const w = R.firstElementChild.offsetWidth + 12, k = Math.max(0, Math.min(4, Math.round(Math.abs(R.scrollLeft) / w))); [...D].forEach((d, i) => d.classList.toggle('on', i === k)); }); }; markOffline();
  };
  deal(); const offTurn = onTurn(() => { if (box.isConnected) deal(); });
  let clock = null;
  import('./modules/times.js').then(m => {
    if (clock === -1) return;
    const paint = () => {
      const box = $('#homeNext'); if (!box) { clearInterval(clock); return; }
      const sum = m.nextPrayerSummary(), day = m.dayTimes();
      box.querySelector('b').textContent = `${sum.name} ${sum.time}`;
      $('#homeNextSub').textContent = sum.leftText; $('#kwCity').textContent = sum.city;
      $('#kwDay').innerHTML = day.map(d => `<div class="${d.on ? 'on' : d.past ? 'past' : ''}">${esc(d.name)}<b>${esc(d.time)}</b></div>`).join('');
    };
    paint(); clock = setInterval(paint, 20000);
  }).catch(() => {});
  return () => { offTurn(); clearInterval(clock); clock = -1; };
}
// ---------- ما لا يعمل دون نت يخفت لونه ----------
let dimSet = {};
async function markOffline() {
  dimSet = {}; if (!navigator.onLine) { for (const r of ROUTES) { const d = await dimmed(r.id); if (d) dimSet[r.id] = d; } for (const L of Object.values(SIMS)) for (const [h] of L) { const [id, arg] = h.split('-'), d = await dimmed(id, arg); if (d) dimSet[h] = d; } const x = await dimmed('sim3d', 'explore'); if (x) dimSet['sim3d-explore'] = x; }
  document.body.classList.toggle('offline', !navigator.onLine);
  $$('#sidenav a, .kw-feature').forEach(a => { const h = a.getAttribute('href')?.slice(1) || ''; a.classList.toggle('dim', !!dimSet[h.startsWith('sim3d-') ? h : a.dataset.route]); });
}
document.addEventListener('click', (e) => {
  const a = e.target.closest?.('a[href^="#"]'); if (!a || navigator.onLine) return; const h = a.getAttribute('href').slice(1), id = h.split('-')[0], d = h.startsWith('sim3d-') && h in { ...dimSet } ? dimSet[h] : h.startsWith('sim3d-') ? null : dimSet[id]; if (!d) return;
  e.preventDefault(); e.stopPropagation(); closeNav(); d === 'net' ? needNet(NET[id]) : notHere(PACK[id][0]);
}, true);
for (const ev of ['online', 'offline']) window.addEventListener(ev, () => { markOffline(); if (ev === 'offline') toast('أنت الآن بدون نت. ما حُمّل يعمل كالمعتاد'); });
const SHORT = { mushaf: 'المصحف', khatma: 'الختمة', test: 'اختبار الحفظ', mutun: 'المتون', tajweed: 'التجويد', salah: 'الصلاة', hajj: 'شرح الحج والعمرة', sim3d: 'استكشف مكة', rafiq: 'رفيق العمرة', kids: 'الأطفال', times: 'المواقيت', qibla: 'القبلة', azkar: 'الأذكار', tasbih: 'المسبحة', zad: 'زاد يومي', search: 'البحث', zakat: 'الزكاة', mirath: 'المواريث', atlas: 'التاريخ', ayyam: 'ذاكرة الأيام' };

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

const themeName = (id) => THEME_T({ kiswah: 'الكسوة', layl: 'الليل', day: 'tDay', warm: 'tWarm', emerald: 'tEmerald', gold: 'tGold', custom: 'tCustom' }[id]);
const hello = () => welcome({ settings, commit, themes: THEMES, themeName, fonts: UI_FONTS, needFont, langs: READY, setLanguage });

// ---------- الإقلاع ----------
applySettings();
try { await loadLang(lang()); watchLang(); } catch (e) { console.error(e); }
if (needWelcome()) hello();
import('./core/adhan.js').then(m => m.watch());
document.documentElement.style.setProperty('--qscale', settings.quranSize / 100);
renderNav(); onTurn(renderNav);
updateDate();
$('#menuBtn').onclick = toggleNav;
$('#navScrim').onclick = () => { closeNav(); closeSettings(); };
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { closeNav(); closeSettings(); } });
$('#settingsBtn').onclick = toggleSettings;
$('#focusBtn').onclick = () => toggleFocus();
$('#repBtn').onclick = () => report();
window.addEventListener('hashchange', route);
// الضغط على القسم المفتوح نفسه يعيد فتحه من أوله، ولو تنقّل داخله إلى غيره
document.addEventListener('click', (e) => { const a = e.target.closest?.('#sidenav a[href^="#"], #bottomNav a[href^="#"]'); if (a && !e.defaultPrevented && a.getAttribute('href') === (location.hash || '#home')) { e.preventDefault(); route(); } });
if (native()) import('./core/native.js').then(m => m.init({ closeNav, closeSettings }).then(route).then(m.ready)).catch((e) => { console.error(e); route(); });
else route();
if ('serviceWorker' in navigator && location.protocol !== 'file:' && !native()) {
  // الملفات تُطلب من الشبكة أولاً، فالجديد يظهر عند الفتح بلا إعادة تحميل تقطع القراءة
  navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(r => r.update()).catch(() => {});
}
