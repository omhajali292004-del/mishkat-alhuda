// =====================================================================
//  المصحف الشريف — بترتيب صفحات مصحف المدينة وأسطره، وخط حفص العثماني من مجمع الملك فهد
//  الصفحة تملأ الشاشة، وتمشي مع الإصبع كالورق، والضغط المطوّل على الآية يفتح أدواتها.
//  الخط والنص المطابق له مرفقان مع التطبيق كما هما بلا تعديل، فيعمل بلا إنترنت.
//  تفسير، أسباب نزول، ترجمات متعددة اللغات، ومشغل تلاوات.
// =====================================================================
import { CONFIG } from '../config.js';
import { Q, $, $$, esc, arNum, store, clamp, remote, modal, copy, toast, local, debounce, normAr, SURAHS } from '../core/util.js';
import { t, langInfo, LANGS } from '../core/i18n.js';
import * as P from '../core/player.js';
import { SR, noSR, createReciter, tick } from '../core/recite.js';
import { icon } from '../core/icons.js';
import { wirdToday, markWird } from './khatma.js';
import { report } from '../core/files.js';
import { loadFont, words, SURAH_T, JUZ_T, FRAME } from '../core/mfont.js';
import { encList, encSura, langName, CREDIT } from '../core/enc.js';

// التفاسير العربية المتاحة (spa5k/tafsir_api) — الميسر محلي للعمل دون اتصال
const TAFASIR = [
  ['muyassar', 'التفسير الميسر (مجمع الملك فهد)'],
  ['ar-tafsir-al-mukhtasar', 'المختصر في التفسير (مركز تفسير)'],
  ['ar-tafseer-al-saddi', 'تفسير السعدي'],
  ['ar-tafsir-ibn-kathir', 'تفسير ابن كثير'],
  ['ar-tafsir-al-tabari', 'تفسير الطبري'],
  ['ar-tafsir-al-baghawi', 'تفسير البغوي'],
  ['ar-tafseer-al-qurtubi', 'تفسير القرطبي'],
  ['ar-tafsir-al-wasit', 'التفسير الوسيط (طنطاوي)'],
  ['ar-tafsir-al-jalalayn', 'تفسير الجلالين'],
  ['tafsir-ibn-uthaymeen', 'تفسير ابن عثيمين'],
  ['adwa-al-bayan', 'أضواء البيان (الشنقيطي)'],
  ['asseraj-fi-bayan-gharib-alquran', 'السراج في بيان غريب القرآن'],
];
// ترجمات التفسير (المختصر/السعدي/ابن كثير) بلغات متعددة
const TAFSIR_TR = [
  ['en-tafsir-al-mukhtasar', 'English — Al-Mukhtasar'], ['en-al-jalalayn', 'English — Al-Jalalayn'], ['en-tafsir-ibn-kathir', 'English — Ibn Kathir'],
  ['french-mokhtasar', 'Français — Al-Mukhtasar'], ['turkish-mokhtasar', 'Türkçe — Al-Muhtasar'], ['tr-tafsir-ibne-kathir', 'Türkçe — İbn Kesîr'],
  ['indonesian-mokhtasar', 'Indonesia — Al-Mukhtasar'], ['persian-mokhtasar', 'فارسی — المختصر'], ['russian-mokhtasar', 'Русский — Аль-Мухтасар'],
  ['tafsir-as-saadi-russian', 'Русский — Ас-Саади'], ['bengali-mokhtasar', 'বাংলা — আল-মুখতাসার'], ['bn-tafisr-fathul-majid', 'বাংলা — ফাতহুল মাজীদ'],
  ['ur-tafseer-ibn-e-kaseer', 'اردو — ابن کثیر'], ['ur-tafsir-as-saadi-urdu', 'اردو — السعدی'], ['italian-mokhtasar', 'Italiano — Al-Mukhtasar'],
  ['chinese-mokhtasar', '中文 — 古兰经简明注释'], ['japanese-mokhtasar', '日本語 — 簡潔な注釈'], ['vietnamese-mokhtasar', 'Tiếng Việt — Al-Mukhtasar'],
  ['bosnian-mokhtasar', 'Bosanski — Al-Mukhtasar'], ['tagalog-mokhtasar', 'Tagalog — Al-Mukhtasar'], ['malayalam-mokhtasar', 'മലയാളം — Al-Mukhtasar'],
  ['sq-saadi', 'Shqip — Es-Sadi'], ['khmer-mokhtasar', 'ខ្មែរ — Al-Mukhtasar'], ['assamese-mokhtasar', 'অসমীয়া — Al-Mukhtasar'],
];
const ASBAB = 'en-asbab-al-nuzul-by-al-wahidi';

export async function mount(view, ctx) {
  const [meta, pages, pj, uth, txt20, f0] = await Promise.all([Q.meta(), Q.pages(), Q.pagejuz(), Q.uthmani(), local('quran/hafs.json'), loadFont()]);
  let fontOk = f0; const W20 = new Map(), wordsOf = (s, a) => { const k = `${s}:${a}`; if (!W20.has(k)) W20.set(k, words(txt20[s - 1][a - 1], k)); return W20.get(k); };
  const st = Object.assign({ mode: 'page', skin: 'auto', fs: 28, tafsir: 'muyassar', tab: 'tafsir', trKey: null, tafTr: langInfo().tf || 'en-tafsir-al-mukhtasar' }, store.get('mushafState', {}));
  const saveSt = () => store.set('mushafState', st);
  let page = clamp(store.get('lastPage', 1), 1, 604);
  let sel = null; // {s, a}
  let playing = null;

  // معامل التوجيه: p123 أو 2:255
  if (ctx.arg) {
    const m1 = ctx.arg.match(/^p(\d+)$/), m2 = ctx.arg.match(/^(\d+):(\d+)$/);
    if (ctx.arg === 'recite') { page = store.get('lastPage', 1); }
    else if (m1) page = clamp(+m1[1], 1, 604);
    else if (m2) { const s = +m2[1], a = +m2[2]; page = pj[s - 1]?.[a - 1]?.[0] || 1; sel = { s, a }; }
  }

  document.body.classList.add('mz-on');
  view.innerHTML = `
  <div class="mz" id="mz">
    <div class="mz-stage" id="spread" aria-label="صفحات المصحف"></div>
    <div class="mz-text" id="mzText" hidden></div>
    <header class="mz-top"><a class="mz-b" href="#home" aria-label="رجوع">${icon('back')}</a><button class="mz-title" id="mGoto" aria-label="الفهرس"><b id="mSurahName"></b><small id="mInfo"></small></button><button class="mz-b" id="mFind" aria-label="بحث في القرآن">${icon('search')}</button><button class="mz-b" id="mMore" aria-label="خيارات العرض">${icon('settings')}</button></header>
    <footer class="mz-bot"><input type="range" id="mSlide" min="1" max="604" dir="rtl" aria-label="رقم الصفحة"><div>
      <button id="mPlayPage">${icon('play')}<span>استماع</span></button><button id="mRecite" aria-pressed="false">${icon('mic')}<span>تسميع</span></button><button id="mIndex">${icon('menu')}<span>الفهرس</span></button><button id="mBm">${icon('bookmark')}<span>علامة</span></button><button id="mMode">${icon('scroll')}<span></span></button></div></footer>
    <div class="mz-pop" id="mzPop" hidden role="toolbar" aria-label="أدوات الآية"><button data-v="taf">${icon('book')}<small>تفسير</small></button><button data-v="play">${icon('play')}<small>استماع</small></button><button data-v="bm">${icon('bookmark')}<small>علامة</small></button><button data-v="copy">${icon('quote')}<small>نسخ</small></button><button data-v="share">${icon('share')}<small>مشاركة</small></button><i></i></div>
    <button class="mz-wird" id="mzWird" hidden>${icon('check')}<span>أتممت ورد اليوم</span></button>
    <div class="mz-shade" id="mzShade" hidden></div>
    <aside class="side-panel card mz-side" id="side"></aside>
    <div class="rc-bar" id="rcBar" hidden>
    <div class="rc-stats"><span class="rc-time" id="rcTime"><i class="rc-dot"></i>٠٠:٠٠</span><button type="button" class="rc-err" id="rcErrs" title="قائمة الأخطاء">الأخطاء ٠</button><span class="small muted" id="rcState"></span></div>
    <div class="rc-ctrl">
      <button class="rc-btn" id="rcPeek" title="إظهار/إخفاء النص" aria-label="إظهار النص أو إخفاؤه" aria-pressed="false">${icon('eye')}</button>
      <button class="rc-btn" id="rcBack" title="رجوع آية" aria-label="رجوع آية">${icon('prev')}</button>
      <button class="rc-mic" id="rcMic" aria-label="ابدأ التسميع"><span></span></button>
      <button class="rc-btn" id="rcFwd" title="تقدّم آية" aria-label="تقدّم آية">${icon('next')}</button>
      <button class="rc-btn" id="rcExit" title="إنهاء التسميع" aria-label="إنهاء التسميع">${icon('x')}</button>
    </div>
    </div>
  </div>`;


  const spread = $('#spread', view), root = $('#mz', view), textBox = $('#mzText', view);
  const land = () => root.clientWidth > root.clientHeight * 1.12, duo = () => land() && root.clientWidth >= 1000;
  const unitOf = (p) => duo() ? Math.floor((p - 1) / 2) : p - 1, pagesOf = (u) => duo() ? [u * 2 + 1, u * 2 + 2] : [u + 1], maxU = () => duo() ? 301 : 603;

  // ---------- بناء صفحة ----------
  const firstOf = (n) => pages[n - 1].l.flatMap(l => l[1]).find(w => w[0] === 0);
  function pageEl(n, side) {
    const pg = pages[n - 1], el = document.createElement('div'); el.className = `mpage ${side}`; el.dataset.page = n;
    const fk = firstOf(n), juz = pj[fk[2] - 1][fk[3] - 1][1], at = {};
    el.innerHTML = `<div class="mhead"><span>${JUZ_T[juz - 1]}</span><span>${SURAH_T[fk[2] - 1]}</span></div><div class="mlines"></div><div class="mfoot">${arNum(n)}</div>`;
    const lines = el.querySelector('.mlines'), center = n <= 2; if (center) el.classList.add('open');
    pg.l.forEach(([ln, ws], idx) => {
      const d = document.createElement('div'); d.className = 'mline'; if (!center) d.style.gridRow = ln;
      const nextIsHeader = pg.l[idx + 1]?.[1]?.[0]?.[0] === 2;
      if (center || ws.some(w => w[0] === 2 || w[0] === 3) || (nextIsHeader && ws.length < 8) || (idx === pg.l.length - 1 && ws.length < 6)) d.classList.add('center');
      d.innerHTML = ws.map(w => {
        if (w[0] === 2) return `<span class="sh" role="heading" aria-level="2">${FRAME}<b>${SURAH_T[w[2] - 1]}</b></span>`;
        if (w[0] === 3) return `<span class="bism">${esc(txt20[0][0])}</span>`; if (w[0] === 4) return '<span class="rub">۞</span>'; const k = `${w[2]}:${w[3]}`;
        if (w[0] === 1) return `<span class="w end" data-k="${k}">${arNum(w[3])}</span>`; at[k] ??= 0; const x = wordsOf(w[2], w[3])[at[k]++]; return x ? `<span class="w" data-k="${k}">${esc(x)}</span>` : '';
      }).join('');
      lines.appendChild(d);
    });
    return el;
  }

  // صفحة بديلة بالنص العثماني إن تعذّر تحميل خطوط المصحف
  function fallbackEl(n, side) {
    const pg = pages[n - 1];
    const el = document.createElement('div');
    el.className = `mpage ${side} fallback`;
    el.dataset.page = n;
    const keys = [], heads = new Set();
    pg.l.forEach(([, ws]) => ws.forEach(w => {
      if (w[0] === 2) heads.add(w[2]);
      if (w[0] === 0) { const k = `${w[2]}:${w[3]}`; if (keys[keys.length - 1] !== k) keys.push(k); }
    }));
    let html = '', seenS = new Set();
    for (const k of keys) {
      const [s, a] = k.split(':').map(Number);
      if (heads.has(s) && !seenS.has(s)) {
        seenS.add(s);
        html += `<span class="shead">${fontOk ? SURAH_T[s - 1] : `سورة ${esc(SURAHS[s - 1])}`}</span>`;
        if (s !== 1 && s !== 9) html += `<span class="shead" style="border:0">بِسۡمِ ٱللَّهِ ٱلرَّحۡمَٰنِ ٱلرَّحِيمِ</span>`;
      }
      const ws = fontOk ? wordsOf(s, a).filter(Boolean) : uth[s - 1][a - 1].split(' '); if (fontOk && txt20[s - 1][a - 1][0] === '۞') html += '<span class="rub">۞</span> ';
      html += `${ws.map(w => `<span class="w" data-k="${k}">${esc(w)}</span>`).join(' ')} <span class="end">${fontOk ? arNum(a) : `﴿${arNum(a)}﴾`}</span> `;
    }
    el.innerHTML = `<div class="mhead"><span>${esc(t('page'))} ${arNum(n)}</span><span></span></div><div class="mlines"><div class="ftext">${html}</div></div><div class="mfoot">${side === 'txt' ? '' : `<button class="mz-retry" data-retry>${icon('refresh')}<span>لم يصل خط المصحف، أعد المحاولة</span></button>`}${arNum(n)}</div>`;
    return el;
  }

  // أكبر خط يسعه عرض الشاشة وارتفاعها معاً؛ وفي الوضع العرضي على الجوال تُملأ بعرضها وتُمرَّر
  // عرض السطر المعتاد ١٧ ضعفاً من حجم الخط: الأطول يُضمّ قليلاً والأقصر يُبسط قليلاً، والباقي فراغ متساوٍ بين الكلمات
  const EM = 17, GAP = .2;
  function fit(el) {
    const L = el.querySelector('.mlines'); if (!L) return; const slot = el.parentElement;
    if (el.classList.contains('fallback')) { let f = Math.min(30, el.clientWidth / 13); const x = L.querySelector('.ftext'); do { x.style.fontSize = `${f}px`; f -= .7; } while (!land() && x.scrollHeight > L.clientHeight + 2 && f > 11); return; }
    const W = el.clientWidth - 2 * (land() && !duo() ? Math.max(18, el.clientWidth * .05) : Math.max(10, el.clientWidth * .03)), H = slot.clientHeight - 62, open = el.classList.contains('open'), long = land() && !duo(); if (W < 50) return;
    const M = [...L.children].filter(l => !l.querySelector('.sh')); if (!el._em) { L.style.cssText = 'font-size:40px;width:max-content'; M.forEach(l => { l.style.cssText = `grid-row:${l.style.gridRow}`; let a = 0; for (const c of l.children) a += c.offsetWidth; l._n = a / 40 + GAP * (l.children.length - 1); }); el._em = Math.max(...M.map(l => l._n)); }
    const em = open ? el._em * 1.12 : EM, fs = open ? Math.min(W / em, H / 16) : long ? W / em : Math.min(W / em, H / 15 / 1.62), lw = open ? Math.min(W, fs * em) : fs * em, rh = open ? fs * 2.05 : long ? fs * 2.05 : Math.min(H / 15, fs * 2.5);
    L.style.cssText = `font-size:${fs}px;width:${lw}px;grid-auto-rows:${rh}px;--rh:${rh}px`;
    for (const l of M) { const r = (open ? em : EM) / l._n; if (r > 1.6) l.classList.add('center'); const c = l.classList.contains('center'), sx = Math.min(c ? 1 : 1.08, Math.max(.87, r)), z = Math.min(1, r / .87); l.style.cssText = `grid-row:${l.style.gridRow};font-size:${z}em;width:${(100 / sx).toFixed(2)}%;transform:scaleX(${sx.toFixed(4)})`; }
  }

  // ---------- مسرح التقليب ----------
  const slots = new Map(); let cu = 0, prog = 0, raf = 0, rendering = 0;
  async function fill(u) {
    const sl = slots.get(u); if (!sl || sl._st) return; sl._st = 1; const ns = pagesOf(u).filter(n => n >= 1 && n <= 604);
    const ok = fontOk ||= await loadFont(); if (slots.get(u) !== sl) return;
    sl.innerHTML = ''; ns.forEach((n, i) => sl.appendChild((ok ? pageEl : fallbackEl)(n, ns.length < 2 ? 'single' : i ? 'left' : 'right'))); sl.classList.remove('wait'); sl._st = ok ? 2 : 0; $$('.mpage', sl).forEach(fit); if (u === cu) { mark(); if (sl._ready) sl._ready(); }
  }
  function ensure() {
    for (const [u, el] of slots) if (Math.abs(u - cu) > 2) { el.remove(); slots.delete(u); }
    for (const o of [0, 1, -1, 2, -2]) { const u = cu + o; if (u < 0 || u > maxU()) continue; if (!slots.has(u)) { const d = document.createElement('div'); d.className = 'mslot wait'; d.innerHTML = '<i class="mz-spin"></i>'; slots.set(u, d); spread.append(d); } if (!o) fill(u); }
    Promise.resolve(slots.get(cu)?._st === 2 || fill(cu)).then(() => { for (const o of [1, -1, 2]) fill(cu + o); });
    place();
  }
  // للأمام: الصفحة الحالية تُسحب يميناً مع الإصبع وتنكشف التي تحتها. للخلف: السابقة تعود من اليمين فوق الحالية
  function place() {
    const W = root.clientWidth; for (const [u, el] of slots) { const o = u - cu; let x = null, z = 1, dim = 0;
      if (!o) { x = prog >= 0 ? prog * W : prog * W * .22; z = prog >= 0 ? 3 : 1; dim = prog < 0 ? -prog * .22 : 0; } else if (o === 1 && prog > 0) { x = -(1 - prog) * W * .22; z = 1; dim = (1 - prog) * .22; } else if (o === -1 && prog < 0) { x = (1 + prog) * W; z = 3; }
      el.style.visibility = x == null ? 'hidden' : ''; if (x != null) { el.style.transform = `translate3d(${x}px,0,0)`; el.style.zIndex = z; el.style.setProperty('--dim', dim.toFixed(3)); el.classList.toggle('lift', z === 3 && prog !== 0); } }
  }
  function settle(to, v0 = 0) {   // نابض مخمّد يكمل حركة الإصبع
    cancelAnimationFrame(raf); if (matchMedia('(prefers-reduced-motion: reduce)').matches) { prog = 0; if (to) { cu += to; synced(); } place(); return; }
    let v = v0, last = performance.now(); const step = (now) => { let dt = Math.min(.032, (now - last) / 1000); last = now; for (let i = 0; i < 4; i++) { const h = dt / 4, a = -260 * (prog - to) - 31 * v; v += a * h; prog += v * h; } if (Math.abs(prog - to) < .002 && Math.abs(v) < .04) { prog = 0; raf = 0; if (to) { cu += to; synced(); } place(); return; } place(); raf = requestAnimationFrame(step); }; raf = requestAnimationFrame(step);
  }
  function synced() { page = duo() ? cu * 2 + 1 : cu + 1; ensure(); info(); if (rc.on) afterTurn?.(); }
  let afterTurn = null;
  function info() {
    const fk = firstOf(page), jz = pj[fk[2] - 1][fk[3] - 1][1]; $('#mSurahName', view).textContent = `سورة ${SURAHS[fk[2] - 1]}`; $('#mInfo', view).textContent = `صفحة ${arNum(page)}، الجزء ${arNum(jz)}`; $('#mSlide', view).value = page; store.set('lastPage', page); hidePop();
    const w = wirdToday(); $('#mzWird', view).hidden = !(w && !w.done && (duo() ? page <= w.to && page + 1 >= w.to : page === w.to)); mark();
    meta.surahs.filter(x => x.page <= page && (meta.surahs[x.n]?.page ?? 605) >= page).slice(0, 3).forEach(x => P.prefetchTiming(x.n));
  }
  async function render(dir = 0) {
    if (st.mode === 'text') { info(); textGo(page); return; }
    const u = unitOf(page); cancelAnimationFrame(raf); raf = 0;
    if (dir && Math.abs(u - cu) === 1 && slots.get(u)) { prog = 0; await new Promise(r => { const chk = () => (cu === u && !raf ? r() : requestAnimationFrame(chk)); settle(u - cu); chk(); }); }
    else { prog = 0; cu = u; for (const [, el] of slots) el.remove(); slots.clear(); ensure(); info(); }
    const sl = slots.get(cu); if (sl && sl._st !== 2) await Promise.race([new Promise(r => { sl._ready = r; }), new Promise(r => setTimeout(r, 9000))]);
    if (rc.on && rc.spans.length && !rc.spans[0].sp.isConnected) { const was = rc.rec?.listening; setupRecitePage(null); if (was) startMic(); }
    mark();
  }
  const go = (d) => { const u = cu + d; if (u < 0 || u > maxU()) return; if (st.mode === 'text') return goto(page + d); if (raf) { cancelAnimationFrame(raf); raf = 0; cu += Math.round(prog); prog = 0; synced(); } settle(d); };
  const goto = (p) => { page = clamp(p, 1, 604); return render(0); };

  // ---------- الوضع النصّي بخط كبير ----------
  const tMade = new Set(); let io = null;
  function textPage(n) { const d = fallbackEl(n, 'txt'); d.querySelector('.mhead').remove(); d.querySelector('.mfoot').textContent = `صفحة ${arNum(n)}`; return d; }
  function textGo(n) {
    textBox.innerHTML = ''; tMade.clear(); textBox.style.setProperty('--fs', st.fs + 'px'); for (let i = Math.max(1, n - 1); i <= Math.min(604, n + 2); i++) { tMade.add(i); textBox.append(textPage(i)); }
    textBox.scrollTop = $(`[data-page="${n}"]`, textBox)?.offsetTop - 64 || 0; mark();
  }
  textBox.addEventListener('scroll', () => { if (textBox.hidden) return;
    const h = textBox.clientHeight, y = textBox.scrollTop, mn = Math.min(...tMade), mx = Math.max(...tMade); if (!tMade.size) return;
    if (y + h * 2 > textBox.scrollHeight && mx < 604) { tMade.add(mx + 1); textBox.append(textPage(mx + 1)); mark(); }
    if (y < h && mn > 1) { const b = textBox.scrollHeight; tMade.add(mn - 1); textBox.prepend(textPage(mn - 1)); textBox.scrollTop = y + textBox.scrollHeight - b; mark(); }
    const c = $$('.mpage', textBox).filter(e => e.offsetTop <= textBox.scrollTop + h * .35).pop(); if (c && +c.dataset.page !== page) { page = +c.dataset.page; info(); }
  }, { passive: true });
  function setMode(m) { st.mode = m; saveSt(); spread.hidden = m === 'text'; textBox.hidden = m !== 'text'; $('#mMode span', view).textContent = m === 'text' ? 'صفحات' : 'خط كبير'; render(0); }

  // ---------- التحديد والتظليل ----------
  // الآيات الملوّنة بالأخضر (يحفظها المستخدم)
  let green = new Set(store.get('greenAyat', []));
  const saveGreen = () => store.set('greenAyat', [...green]);
  const host = () => st.mode === 'text' ? textBox : spread;
  function mark() {
    $$('.w', host()).forEach(w => { const k = w.dataset.k; w.classList.toggle('sel', !!sel && k === `${sel.s}:${sel.a}`); w.classList.toggle('play', !!playing && k === `${playing.s}:${playing.a}`); w.classList.toggle('green', green.has(k)); });
    bands(); if (rc.on) paintRecite();
  }
  // شريط متصل لكل سطر من الآية، بارتفاع السطر، فلا تتراكب الأشرطة ولا تتقطع بين الكلمات
  function bands() {
    $$('.mz-hl', host()).forEach(e => e.remove());
    for (const kind of ['sel', 'play']) { const by = new Map(); $$(`.w.${kind}`, host()).forEach(w => { const L = w.closest('.mlines'); if (!by.has(L)) by.set(L, []); by.get(L).push(w); });
      for (const [L, ws] of by) { const o = L.getBoundingClientRect(), text = !!L.querySelector('.ftext'), rows = []; if (!o.width) continue;
        for (const w of ws) for (const q of w.getClientRects()) { if (q.width < 1) continue; const y = (q.top + q.bottom) / 2; let g = rows.find(x => Math.abs(x.y - y) < 6); if (!g) rows.push(g = { y, l: q.left, r: q.right, w }); g.l = Math.min(g.l, q.left); g.r = Math.max(g.r, q.right); }
        rows.sort((a, b) => a.y - b.y); const lh = text ? parseFloat(getComputedStyle(L.querySelector('.ftext')).lineHeight) : 0; const fr = document.createDocumentFragment();
        rows.forEach((g, i) => { const ln = text ? null : g.w.closest('.mline').getBoundingClientRect(), t = text ? g.y - lh * .5 : ln.top, h = text ? lh : ln.height, e = document.createElement('i'); e.className = `mz-hl ${kind}${i ? '' : ' a'}${i === rows.length - 1 ? ' z' : ''}`; const x0 = Math.max(text ? 0 : -9, g.l - o.left - 3), x1 = Math.min(o.width + (text ? 0 : 9), g.r - o.left + 3); e.style.cssText = `left:${x0.toFixed(1)}px;top:${(t - o.top + h * .03).toFixed(1)}px;width:${(x1 - x0).toFixed(1)}px;height:${(h * .94).toFixed(1)}px`; fr.append(e); }); L.prepend(fr); } }
  }
  const pop = $('#mzPop', view), hidePop = () => { pop.hidden = true; };
  const chrome = (on) => root.classList.toggle('bare', !(on ?? root.classList.contains('bare')));
  function press(w) {
    if (rc.on && !rc.peek) return; const [s, a] = w.dataset.k.split(':').map(Number); sel = { s, a }; P.prefetchTiming(s); mark(); navigator.vibrate?.(14);
    pop.hidden = false; const R = $$(`.w[data-k="${w.dataset.k}"]`, host()).map(x => x.getBoundingClientRect()).filter(r => r.width && r.bottom > 0 && r.top < innerHeight), top = Math.min(...R.map(r => r.top)), bot = Math.max(...R.map(r => r.bottom)), h = pop.offsetHeight + 12, up = top - h > 8; pop.classList.toggle('below', !up); pop.style.top = `${up ? top - h : Math.min(bot + 12, innerHeight - h - 8)}px`;
  }
  pop.onclick = (e) => { const v = e.target.closest('[data-v]')?.dataset.v; if (!v || !sel) return; const { s, a } = sel, sur = meta.surahs[s - 1], tx = `${uth[s - 1][a - 1]} ﴿${arNum(a)}﴾`, ci = `[${SURAHS[s - 1]}: ${arNum(a)}]`; hidePop();
    if (v === 'taf') { renderSide(); openSheet(); } if (v === 'play') P.playRange(s, a, 0, { toEndOfSurah: true, flow: true }); if (v === 'copy') copy(`${tx} ${ci}`); if (v === 'bm') addBm(s, a); if (v === 'share') import('../core/card.js').then(m => m.shareCard({ text: tx, src: `سورة ${SURAHS[s - 1]}، الآية ${arNum(a)}`, quran: true })); };
  const addBm = (s, a) => { const bm = store.get('bookmarks', []).filter(b => !(b.s === s && b.a === a)); bm.unshift({ s, a, page, at: Date.now() }); store.set('bookmarks', bm.slice(0, 100)); toast('حُفظت العلامة'); };
  // إيماءات: سحب للتقليب، لمسة لإظهار الأدوات، ضغط مطوّل لأدوات الآية
  let g = null;
  const down = (e) => { if (e.button || e.target.closest?.('[data-retry]')) return; const w = e.target.closest?.('.w'); g = { x: e.clientX, y: e.clientY, t: performance.now(), id: e.pointerId, p0: raf ? prog : 0, h: [[performance.now(), e.clientX]], w }; if (raf) { cancelAnimationFrame(raf); raf = 0; g.ax = 'x'; } g.lp = w && setTimeout(() => { if (g && !g.ax) { g.lpd = 1; press(w); } }, 420); };
  const move = (e) => {
    if (!g || e.pointerId !== g.id) return; const dx = e.clientX - g.x, dy = e.clientY - g.y;
    if (!g.ax && Math.hypot(dx, dy) > 9) { clearTimeout(g.lp); g.ax = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y'; if (g.ax === 'x' && !g.lpd && st.mode === 'page') { try { spread.setPointerCapture(e.pointerId); } catch {} hidePop(); } }
    if (g.ax === 'x' && !g.lpd && st.mode === 'page') { let p = g.p0 + dx / root.clientWidth; if ((p > 0 && cu >= maxU()) || (p < 0 && cu <= 0)) p *= .22; prog = clamp(p, -1, 1); g.h.push([performance.now(), e.clientX]); if (g.h.length > 5) g.h.shift(); place(); }
  };
  const upEv = (e) => {
    if (!g || e.pointerId !== g.id) return; clearTimeout(g.lp); const q = g; g = null; if (q.lpd) return;
    if (q.ax === 'x' && st.mode === 'page') { const [t0, x0] = q.h[0], v = (e.clientX - x0) / Math.max(8, performance.now() - t0) * 1000 / root.clientWidth; let to = 0; if (Math.abs(prog) > .3 || Math.abs(v) > .55) to = Math.sign(Math.abs(v) > .55 ? v : prog); if (to && (Math.sign(prog) !== to || cu + to < 0 || cu + to > maxU())) to = 0; settle(to, clamp(v, -6, 6)); return; }
    if (!q.ax && e.type === 'pointerup') { if (!pop.hidden) { hidePop(); sel = null; mark(); return; } if (rc.on) return; chrome(); }
  };
  for (const el of [spread, textBox]) { el.addEventListener('pointerdown', down); el.addEventListener('pointermove', move); el.addEventListener('pointerup', upEv); el.addEventListener('pointercancel', upEv); el.addEventListener('contextmenu', e => { e.preventDefault(); const w = e.target.closest?.('.w'); if (w && e.pointerType === 'mouse') press(w); }); }
  spread.addEventListener('click', async (e) => { const b = e.target.closest('[data-retry]'); if (!b) return; b.disabled = true; b.querySelector('span').textContent = 'جارٍ التنزيل…'; for (const [, sl] of slots) sl._st = 0; fontOk = await loadFont(); if (fontOk) { root.classList.add('hafs'); ensure(); } else if (b.isConnected) { b.disabled = false; b.querySelector('span').textContent = 'لم يصل الخط. تأكد من النت وأعد المحاولة'; } });
  const shade = $('#mzShade', view), openSheet = () => { $('#side', view).classList.add('open'); shade.hidden = false; }, closeSheet = () => { $('#side', view)?.classList.remove('open'); shade.hidden = true; }; shade.onclick = closeSheet;

  // ---------- اللوحة الجانبية: تفسير/ترجمة/أسباب نزول/تلاوة ----------
  async function renderSide() {
    const side = $('#side', view);
    if (!sel) {
      side.innerHTML = `<h3>${esc(t('tafsir'))} • ${esc(t('translation'))}</h3><p class="muted">اختر آية من الصفحة لعرض تفسيرها وأسباب نزولها وترجمة معانيها، أو للاستماع إليها وتكرارها.</p>
        <h3>${esc(t('reciter'))}</h3>${reciterControls()}`;
      bindReciter(side);
      return;
    }
    const { s, a } = sel;
    const sur = meta.surahs[s - 1];
    const tabs = [['tafsir', t('tafsir')], ['asbab', 'سبب النزول'], ['listen', 'القراءة'], ['tr', t('translation')], ['tafTr', 'ترجمة التفسير']];
    const isG = green.has(`${s}:${a}`);
    side.innerHTML = `
      <div class="sheet-grip" aria-hidden="true"></div>
      <div class="row"><b>${esc(SURAHS[s - 1])}، الآية ${arNum(a)}</b><span class="spacer"></span>
        <button class="btn sm" id="sPrevA" aria-label="الآية السابقة">${icon('prev')}</button><button class="btn sm" id="sNextA" aria-label="الآية التالية">${icon('next')}</button>
        <button class="btn sm ghost sheet-x" id="sClose" aria-label="إغلاق">${icon('x')}</button></div>
      <div class="ayah-box" style="margin:8px 0">${fontOk ? `${esc(txt20[s - 1][a - 1])} ${arNum(a)}` : `${esc(uth[s - 1][a - 1])} ﴿${arNum(a)}﴾`}</div>
      <div class="row" style="margin-bottom:8px">
        <button class="btn sm primary" id="sPlay">${icon('play')}<span>${esc(t('play'))}</span></button>
        <button class="btn sm" id="sCopy">نسخ</button><button class="btn sm" id="sCard">بطاقة</button>
        <button class="btn sm" id="sBm">${icon('bookmark')}<span>علامة</span></button>
        <button class="btn sm ${isG ? 'on-green' : ''}" id="sGreen" aria-pressed="${isG}">${isG ? `${icon('check')}<span>ملوّنة بالأخضر</span>` : `${icon('paint')}<span>تلوين بالأخضر</span>`}</button></div>
      <details class="mz-gr"><summary>تلوين مقطع من السورة</summary>
      <div class="row small" id="sGreenRange" style="margin-bottom:8px"><span class="muted">تلوين مقطع: من هذه الآية إلى آية</span><input type="number" id="sGTo" min="${a}" max="${sur.ayahs}" value="${Math.min(sur.ayahs, a + 4)}" style="width:80px"><button class="btn sm" id="sGGo">لوّن المقطع</button><button class="btn sm ghost" id="sGClr">إزالة تلوين السورة</button></div>
      </details>
      <div class="tabs">${tabs.map(([id, n]) => `<button data-tab="${id}" class="${st.tab === id ? 'on' : ''}">${esc(n)}</button>`).join('')}</div>
      <div id="sBody"></div>`;
    $$('[data-tab]', side).forEach(b => b.onclick = () => { st.tab = b.dataset.tab; saveSt(); renderSide(); });
    $('#sPrevA', side).onclick = () => moveSel(-1);
    $('#sNextA', side).onclick = () => moveSel(1);
    $('#sPlay', side).onclick = () => P.playRange(s, a, a);
    $('#sCopy', side).onclick = () => copy(`${uth[s - 1][a - 1]} ﴿${a}﴾ [${sur.ar}: ${a}]`);
    $('#sCard', side).onclick = () => import('../core/card.js').then(m => m.shareCard({ text: `${uth[s - 1][a - 1]} ﴿${arNum(a)}﴾`, src: `سورة ${sur.ar} — آية ${arNum(a)}`, quran: true }));
    $('#sClose', side).onclick = closeSheet;
    $('#sGreen', side).onclick = () => { const k = `${s}:${a}`; green.has(k) ? green.delete(k) : green.add(k); saveGreen(); mark(); renderSide(); };
    $('#sGGo', side).onclick = () => { const to = clamp(+$('#sGTo', side).value || a, a, sur.ayahs); for (let x = a; x <= to; x++) green.add(`${s}:${x}`); saveGreen(); mark(); renderSide(); toast(`لُوّنت الآيات ${arNum(a)}–${arNum(to)}`); };
    $('#sGClr', side).onclick = () => { [...green].filter(k => k.startsWith(s + ':')).forEach(k => green.delete(k)); saveGreen(); mark(); renderSide(); };
    $('#sBm', side).onclick = () => { const bm = store.get('bookmarks', []); bm.unshift({ s, a, page, at: Date.now() }); store.set('bookmarks', bm.slice(0, 100)); toast('حُفظت العلامة'); };
    const body = $('#sBody', side);
    body.innerHTML = `<div class="empty"><span class="spinner"></span></div>`;
    try {
      if (st.tab === 'tafsir') {
        body.innerHTML = `<select id="tfSel">${TAFASIR.map(([id, n]) => `<option value="${id}" ${id === st.tafsir ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select><div class="tafsir-text" id="tfTxt" style="margin-top:10px"></div>`;
        $('#tfSel', body).onchange = e => { st.tafsir = e.target.value; saveSt(); renderSide(); };
        const ek = { muyassar: 'arabic_moyassar', 'ar-tafsir-al-mukhtasar': 'arabic_mokhtasar' }[st.tafsir], en = ek && await encSura(ek, s).catch(() => null);
        const txt = en ? en[a - 1].t : st.tafsir === 'muyassar' ? (await Q.muyassar())[s - 1][a - 1] : await Q.tafsir(st.tafsir, s, a); if (!body.isConnected) return;
        $('#tfTxt', body).textContent = txt || 'لا يوجد نص لهذه الآية في هذا التفسير.'; if (ek && en) $('#tfTxt', body).insertAdjacentHTML('afterend', `<p class="small muted">الناشر: ${st.tafsir === 'muyassar' ? 'مجمع الملك فهد لطباعة المصحف الشريف' : 'مركز تفسير للدراسات القرآنية'}. المصدر: ${CREDIT}</p>`);
      } else if (st.tab === 'tr') {
        const all = await encList(), by = {}; for (const x of all) (by[x.iso] ||= []).push(x); const code = langInfo().code, ed = all.find(x => x.key === st.trKey) || by[code]?.[0] || all[0];
        const langs = Object.keys(by).map(c => [c, langName(c)]).sort((x, y) => x[1].localeCompare(y[1], 'ar'));
        body.innerHTML = `<div class="row"><select id="trL" style="flex:1" aria-label="اللغة">${langs.map(([c, n]) => `<option value="${esc(c)}" ${c === ed.iso ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select>
          <select id="trE" style="flex:1" aria-label="الترجمة">${by[ed.iso].map(e => `<option value="${esc(e.key)}" ${e === ed ? 'selected' : ''}>${esc(e.title)}</option>`).join('')}</select></div>
          <div class="tafsir-text" id="trTxt" style="margin-top:10px"><span class="spinner"></span></div><div class="tafsir-text small muted" id="trN"></div><p class="small muted">${esc(ed.by)} الإصدار <bdi>${esc(ed.v)}</bdi>. المصدر: ${CREDIT}</p>`;
        const pick = (k) => { st.trKey = k; saveSt(); renderSide(); }; $('#trL', body).onchange = e => pick(by[e.target.value][0].key); $('#trE', body).onchange = e => pick(e.target.value);
        const x = (await encSura(ed.key, s, ed.v))[a - 1], el = $('#trTxt', body), fn = $('#trN', body); if (!el) return; el.dir = fn.dir = ed.dir === 'rtl' ? 'rtl' : 'ltr'; el.classList.toggle('ltr', ed.dir !== 'rtl'); el.textContent = x?.t || ''; fn.textContent = x?.n || '';
      } else if (st.tab === 'asbab') {
        // أولاً: «أسباب نزول القرآن» للواحدي بالعربية (نص OpenITI) — ثم الترجمة الإنجليزية إن لم يرد شيء
        const AR = await local('quran/asbab-ar.json').catch(() => ({}));
        let ar = AR[`${s}:${a}`];
        if (!ar) { const e = Object.entries(AR).find(([k, v]) => { const [ss, aa] = k.split(':').map(Number); return ss === s && aa <= a && v.to >= a; }); ar = e?.[1]; }
        if (ar) {
          body.innerHTML = `<p class="small muted">من كتاب «أسباب نزول القرآن» للإمام الواحدي (ت ٤٦٨هـ). قد تتعدد الروايات في سبب النزول الواحد وتتفاوت صحة أسانيدها.</p>
            <div class="asbab-h quran">﴿${esc(ar.h.replace(/\s*\.{3}.*$/, ' …'))}﴾</div>
            <div class="tafsir-text asbab-t">${ar.t.split('\n').map(p => `<p>${esc(p)}</p>`).join('')}</div>`;
          return;
        }
        const txt = await Q.tafsir(ASBAB, s, a).catch(() => '');
        const gt = (tl) => `https://translate.google.com/?sl=en&tl=${tl}&op=translate&text=${encodeURIComponent(txt.slice(0, 4500))}`;
        body.innerHTML = txt ? `<p class="small muted">من «أسباب النزول» للإمام الواحدي (ت 468هـ) — النص المتاح مترجَم بالإنجليزية.</p>
          <div class="tafsir-text ltr" dir="ltr">${esc(txt)}</div>
          <div class="row" style="margin-top:10px"><span class="small muted">ترجمة فورية:</span>
          ${LANGS.filter(l => l.code !== 'en').slice(0, 8).map(l => `<a class="chip" target="_blank" rel="noopener" href="${gt(l.code)}">${esc(l.name)}</a>`).join('')}</div>
          <p class="small muted">الترجمة الآلية للاستئناس فقط.</p>`
          : `<p class="muted">لم يذكر الواحدي سبب نزول لهذه الآية — وأكثر آيات القرآن نزلت ابتداءً دون سبب خاص. راجع التفاسير بالمأثور (الطبري، ابن كثير) في تبويب التفسير.</p>`;
      } else if (st.tab === 'tafTr') {
        body.innerHTML = `<select id="ttSel">${TAFSIR_TR.map(([id, n]) => `<option value="${id}" ${id === st.tafTr ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select><div class="tafsir-text" id="ttTxt" style="margin-top:10px"></div>`;
        $('#ttSel', body).onchange = e => { st.tafTr = e.target.value; saveSt(); renderSide(); };
        const mk = /^([a-z]+)-mokhtasar$/.exec(st.tafTr), en = mk && await encSura(`${mk[1]}_mokhtasar`, s).catch(() => null), txt = en ? en[a - 1].t : await Q.tafsir(st.tafTr, s, a);
        const el = $('#ttTxt', body); if (!el) return; if (en) el.insertAdjacentHTML('afterend', `<p class="small muted">المختصر في تفسير القرآن الكريم، مركز تفسير. المصدر: ${CREDIT}</p>`);
        const rtl = /^(ur|persian|fa)/.test(st.tafTr);
        el.dir = rtl ? 'rtl' : 'ltr'; el.classList.toggle('ltr', !rtl); el.textContent = txt || '—';
      } else if (st.tab === 'listen') {
        body.innerHTML = reciterControls(s, a);
        bindReciter(body, s, a);
      }
    } catch (e) {
      body.innerHTML = `<div class="note">${esc(t('offlineNote'))}. التفسير الميسر متاح دون اتصال.</div>`;
    }
  }

  function reciterControls(s = 1, a = 1) {
    const max = meta.surahs[s - 1].ayahs;
    return `<label class="field">${esc(t('reciter'))}<select id="rcSel">${P.reciters.map(r => `<option value="${r.id}" ${r.id === P.currentReciter() ? 'selected' : ''}>${esc(r.name)}${r.ayah || r.timed ? '' : ' (سور كاملة)'}</option>`).join('')}</select></label>
      <div class="grid" style="grid-template-columns:1fr 1fr;margin-top:8px">
        <label class="field">${esc(t('from'))} ${esc(t('ayah'))}<input type="number" id="rcFrom" min="1" max="${max}" value="${a}"></label>
        <label class="field">${esc(t('to'))} ${esc(t('ayah'))}<input type="number" id="rcTo" min="1" max="${max}" value="${Math.min(max, a + 4)}"></label>
        <label class="field">تكرار كل آية<input type="number" id="rcRep" min="1" max="20" value="${store.get('rcRep', 1)}"></label>
        <label class="field">تكرار المدى<input type="number" id="rcRR" min="1" max="20" value="${store.get('rcRR', 1)}"></label>
      </div>
      <div class="row" style="margin-top:10px">
        <button class="btn primary" id="rcGo">${icon('play')}<span>تشغيل المدى</span></button>
        <button class="btn" id="rcSurah">السورة كاملة</button>
      </div>
      <p class="small muted">التلاوات من EveryAyah (آية آية) وMP3Quran (سور كاملة). يمكن تحميل الملف الجاري من زر التحميل في شريط المشغل.</p>`;
  }
  function bindReciter(root, s = sel?.s || 1) {
    $('#rcSel', root).onchange = e => P.setReciter(e.target.value);
    $('#rcGo', root).onclick = () => {
      const f = +$('#rcFrom', root).value, to = +$('#rcTo', root).value;
      const rep = +$('#rcRep', root).value, rr = +$('#rcRR', root).value;
      store.set('rcRep', rep); store.set('rcRR', rr);
      P.playRange(s, Math.min(f, to), Math.max(f, to), { ayahRepeat: rep, rangeRepeat: rr });
    };
    $('#rcSurah', root).onclick = () => P.playSurah(s);
  }

  function moveSel(d) {
    if (!sel) return;
    let { s, a } = sel;
    a += d;
    if (a < 1) { if (s === 1) return; s--; a = meta.surahs[s - 1].ayahs; }
    if (a > meta.surahs[s - 1].ayahs) { if (s === 114) return; s++; a = 1; }
    sel = { s, a };
    const np = pj[s - 1][a - 1][0];
    if (!visible(np)) goto(np); else mark();
    renderSide();
  }
  
  // متابعة التلاوة: تظليل الآية وتقليب الصفحة تلقائياً
  const visible = (p) => st.mode === 'text' ? !!$(`[data-page="${p}"]`, textBox) : pagesOf(cu).includes(p);
  const onAyah = (e) => {
    playing = e.detail; if (playing) { const np = pj[playing.s - 1][playing.a - 1][0]; if (!visible(np) && !g) { const fwd = unitOf(np) === cu + 1; page = np; render(fwd ? 1 : 0); } }
    const pb = $('#mPlayPage', view); if (pb) pb.innerHTML = playing ? `${icon('stop')}<span>إيقاف</span>` : `${icon('play')}<span>استماع</span>`;
    mark(); if (playing && st.mode === 'text') $('.w.play', textBox)?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  };
  document.addEventListener('mishkat:ayah', onAyah);

  // =================================================================
  //  التسميع داخل المصحف: تُخفى كلمات الصفحة وتظهر كلمةً كلمة مع تلاوتك
  // =================================================================
  const rc = { on: false, peek: false, rec: null, spans: [], words: [], marks: [], ptr: 0, errs: 0, errList: [], t0: 0, timer: null, from: null };
  // كلمات الصفحة المعروضة بالترتيب، بدءاً من آية البداية، مربوطة بنص الآية العثماني
  function pageWords(from) {
    const spans = $$('.mpage .w:not(.end)', slots.get(cu));
    const byK = new Map(); spans.forEach(sp => { const k = sp.dataset.k; if (!byK.has(k)) byK.set(k, []); byK.get(k).push(sp); });
    const out = []; let started = !from;
    for (const [k, list] of byK) {
      const [s, a] = k.split(':').map(Number);
      if (!started) { if (s === from.s && a === from.a) started = true; else { list.forEach(x => x.classList.add('rc-before')); continue; } }
      const ws = uth[s - 1][a - 1].split(' ');
      // في آيات السجدة يزيد الخط رمز السجدة؛ يُربط أول n من المقاطع بالكلمات والباقي يُكشف تلقائياً
      list.forEach((sp, i) => { if (i < ws.length) out.push({ sp, w: ws[i], k }); else sp.classList.add('rc-free'); });
    }
    return out;
  }
  function paintRecite() {
    if (!$('#rcErrs', view)) return;
    rc.spans.forEach((x, i) => {
      const m = rc.marks[i];
      x.sp.classList.toggle('rc-hide', !rc.peek && m === undefined);
      x.sp.classList.toggle('rc-ok', m === 1);
      x.sp.classList.toggle('rc-bad', m === -1);
      x.sp.classList.toggle('rc-cur', rc.rec?.listening && i === rc.ptr);
    });
    $('#rcErrs', view).textContent = `الأخطاء ${arNum(rc.errs)}`;
    $('#rcErrs', view).classList.toggle('bad', rc.errs > 0);
  }
  function setupRecitePage(from) {
    if (!document.body.contains(root)) return;   // غادر المستخدم قبل اكتمال الصفحة
    $$('.mpage .w', spread).forEach(x => x.classList.remove('rc-before', 'rc-free', 'rc-ok', 'rc-bad', 'rc-hide', 'rc-cur'));
    rc.spans = pageWords(from); rc.words = rc.spans.map(x => x.w); rc.marks = []; rc.ptr = 0;
    rc.rec?.stop();
    rc.rec = createReciter(rc.words, {
      onNewError: (i) => { rc.errs++; rc.errList.push({ k: rc.spans[i].k, w: rc.spans[i].w, page }); tick(); },
      onUpdate: ({ marks, ptr }) => { rc.marks = marks; rc.ptr = ptr; paintRecite(); },
      onDone: () => {
        paintRecite();
        if (page < 604) { $('#rcState', view).textContent = 'أحسنت — الصفحة التالية…'; setTimeout(async () => { page = duo() ? cu * 2 + 3 : page + 1; await render(1); setupRecitePage(null); startMic(); }, 700); }
        else stopMic('ختمت المصحف — تقبّل الله');
      },
      onState: (on, msg) => { if (!$('#rcState', view)) return; if (msg) $('#rcState', view).textContent = msg; if (!on) { $('#rcMic', view).classList.remove('rec'); clearInterval(rc.timer); rc.timer = null; } },
    });
    paintRecite();
  }
  function startMic() {
    if (!SR) { toast(noSR, 4500); return; }
    if (!rc.rec) setupRecitePage(rc.from);
    rc.rec.start(); $('#rcMic', view).classList.add('rec');
    if (!rc.timer) { rc.t0 = rc.t0 || Date.now(); rc.timer = setInterval(() => { const sec = Math.floor((Date.now() - rc.t0) / 1000); $('#rcTime', view).lastChild.textContent = `${arNum(String(Math.floor(sec / 60)).padStart(2, '0'))}:${arNum(String(sec % 60).padStart(2, '0'))}`; }, 500); }
  }
  function stopMic(msg) { rc.rec?.stop(); $('#rcMic', view).classList.remove('rec'); clearInterval(rc.timer); rc.timer = null; if (msg) $('#rcState', view).textContent = msg; }
  function enterRecite() {
    rc.on = true; rc.peek = false; rc.errs = 0; rc.errList = []; rc.t0 = 0;
    rc.from = sel ? { ...sel } : null;
    closeSheet(); hidePop(); if (st.mode === 'text') setMode('page');
    chrome(false); root.classList.add('rec'); document.body.classList.add('reciting');
    $('#rcBar', view).hidden = false; $('#mRecite', view).setAttribute('aria-pressed', 'true');
    $('#rcState', view).textContent = rc.from ? `ابدأ من ${meta.surahs[rc.from.s - 1].ar} ${arNum(rc.from.a)} — اضغط الميكروفون` : 'ابدأ من أول الصفحة — اضغط الميكروفون';
    setupRecitePage(rc.from);
  }
  function exitRecite() {
    stopMic(); rc.on = false; rc.rec = null;
    root.classList.remove('rec'); document.body.classList.remove('reciting');
    $('#rcBar', view).hidden = true; $('#mRecite', view).setAttribute('aria-pressed', 'false');
    $$('.mpage .w', spread).forEach(x => x.classList.remove('rc-before', 'rc-free', 'rc-ok', 'rc-bad', 'rc-hide', 'rc-cur'));
    if (rc.errList.length) showMistakes();
  }
  function showMistakes() {
    const list = rc.errList;
    const m = modal('أخطاء التسميع', list.length ? `<p>عدد الأخطاء: <b>${arNum(list.length)}</b></p><ol class="rc-mlist">${list.map(e => { const [s, a] = e.k.split(':'); return `<li><span class="quran">${esc(e.w)}</span> — ${esc(meta.surahs[s - 1].ar)} ${arNum(+a)} <button class="btn sm ghost" data-go="${e.k}">اذهب</button></li>`; }).join('')}</ol>` : '<p>لا أخطاء حتى الآن — بارك الله فيك.</p>');
    m.body.addEventListener('click', (e) => { const b = e.target.closest('[data-go]'); if (!b) return; const [s, a] = b.dataset.go.split(':').map(Number); m.close(); sel = { s, a }; goto(pj[s - 1][a - 1][0]); renderSide(); });
  }
  $('#mRecite', view).onclick = () => rc.on ? exitRecite() : enterRecite();
  $('#rcExit', view).onclick = exitRecite;
  $('#rcMic', view).onclick = () => rc.rec?.listening ? stopMic('متوقف — اضغط للمتابعة') : startMic();
  $('#rcPeek', view).onclick = (e) => { rc.peek = !rc.peek; e.currentTarget.setAttribute('aria-pressed', String(rc.peek)); paintRecite(); };
  $('#rcErrs', view).onclick = showMistakes;
  // تقدّم/رجوع آية: يُعاد ضبط نقطة البداية
  const shiftAyah = (d) => {
    const ks = [...new Set(rc.spans.map(x => x.k))];
    const curK = rc.spans[Math.min(rc.ptr, rc.spans.length - 1)]?.k || ks[0];
    let [s, a] = (curK || '1:1').split(':').map(Number);
    a += d; if (a < 1 && s > 1) { s--; a = meta.surahs[s - 1].ayahs; } if (a > meta.surahs[s - 1].ayahs && s < 114) { s++; a = 1; }
    const np = pj[s - 1][a - 1][0];
    const wasOn = rc.rec?.listening;
    rc.from = { s, a };
    const after = () => { setupRecitePage(rc.from); if (wasOn) startMic(); };
    if (!visible(np)) { page = np; render(0).then(after); } else after();
  };
  $('#rcFwd', view).onclick = () => shiftAyah(1);
  $('#rcBack', view).onclick = () => shiftAyah(-1);

  // ---------- الفهرس والبحث والخيارات ----------
  function index() {
    let tab = 'sur'; const m = modal('الفهرس', `<div class="mzi-go"><input type="number" id="mziP" min="1" max="604" inputmode="numeric" placeholder="رقم الصفحة" aria-label="رقم الصفحة"><button class="btn primary" id="mziG">اذهب</button></div><div class="seg mzi-t"><button data-t="sur">السور</button><button data-t="juz">الأجزاء</button><button data-t="bm">العلامات</button></div><div class="mzi" id="mzi"></div>`, { wide: true });
    m.el.classList.add('mzi-w'); const cs = firstOf(page)[2], paint = () => {
      $$('.mzi-t button', m.el).forEach(b => b.classList.toggle('on', b.dataset.t === tab)); const bm = store.get('bookmarks', []);
      $('#mzi', m.el).innerHTML = tab === 'sur' ? meta.surahs.map(x => `<button data-p="${x.page}" class="${x.n === cs ? 'on' : ''}"><i>${arNum(x.n)}</i><span><b>${esc(SURAHS[x.n - 1])}</b><small>${arNum(x.ayahs)} آية</small></span><em>${arNum(x.page)}</em></button>`).join('')
        : tab === 'juz' ? meta.juz.map((j, i) => `<button data-p="${j[2]}"><i>${arNum(i + 1)}</i><span><b>الجزء ${arNum(i + 1)}</b><small>${esc(SURAHS[j[0] - 1])}، الآية ${arNum(j[1])}</small></span><em>${arNum(j[2])}</em></button>`).join('')
        : bm.map(b => `<button data-p="${pj[b.s - 1][b.a - 1][0]}" data-k="${b.s}:${b.a}"><i>${icon('bookmark')}</i><span><b>${esc(SURAHS[b.s - 1])}، الآية ${arNum(b.a)}</b><small class="quran">${esc(uth[b.s - 1][b.a - 1].split(' ').slice(0, 6).join(' '))}</small></span><em>${arNum(pj[b.s - 1][b.a - 1][0])}</em></button>`).join('') || '<div class="empty">لا علامات بعد. اضغط مطوّلاً على أي آية ثم «علامة».</div>'; $('#mzi .on', m.el)?.scrollIntoView({ block: 'center' }); };
    paint(); $('.mzi-t', m.el).onclick = (e) => { const b = e.target.closest('[data-t]'); if (b) { tab = b.dataset.t; paint(); } };
    $('#mzi', m.el).onclick = (e) => { const b = e.target.closest('[data-p]'); if (!b) return; m.close(); if (b.dataset.k) { const [s, a] = b.dataset.k.split(':').map(Number); sel = { s, a }; } goto(+b.dataset.p); }; $('#mziG', m.el).onclick = () => { const n = +$('#mziP', m.el).value; if (n >= 1 && n <= 604) { m.close(); goto(n); } else toast('الصفحات من ١ إلى ٦٠٤'); };
  }
  async function find() {
    const simple = await Q.simple(), m = modal('بحث في القرآن', `<label class="mt-search">${icon('search')}<input type="search" id="mzq" placeholder="كلمة أو جزء من آية"></label><div class="mzi" id="mzr"></div>`, { wide: true }); m.el.classList.add('mzi-w'); const q = $('#mzq', m.el); q.focus(); let R = [];
    q.oninput = debounce(() => { const n = normAr(q.value); R = []; if (n.length > 1) simple.forEach((S, i) => S.forEach((x, j) => { if (R.length < 80 && normAr(x).includes(n)) R.push([i + 1, j + 1]); })); $('#mzr', m.el).innerHTML = R.map(([s, a]) => `<button data-k="${s}:${a}"><span><b class="quran">${esc(uth[s - 1][a - 1])}</b><small>${esc(SURAHS[s - 1])}، الآية ${arNum(a)}</small></span></button>`).join('') || (n.length > 1 ? '<div class="empty">لا نتيجة. جرّب كلمة أقصر.</div>' : ''); }, 220);
    $('#mzr', m.el).onclick = (e) => { const b = e.target.closest('[data-k]'); if (!b) return; const [s, a] = b.dataset.k.split(':').map(Number); m.close(); sel = { s, a }; goto(pj[s - 1][a - 1][0]); };
  }
  const skin = () => { root.dataset.skin = st.skin === 'auto' ? (document.documentElement.dataset.theme === 'layl' ? 'night' : 'paper') : st.skin; };
  function opts() {
    const m = modal('خيارات العرض', `<h4>لون الصفحة</h4><div class="mz-skins">${[['paper', 'ورقي'], ['white', 'أبيض'], ['night', 'ليلي']].map(([k, n]) => `<button data-s="${k}" class="sk-${k}">${n}</button>`).join('')}</div>
      <h4>طريقة القراءة</h4><div class="seg" id="mzM"><button data-m="page">صفحات المصحف</button><button data-m="text">خط كبير</button></div><label class="mt-size big" id="mzF"><span>أ</span><input type="range" min="20" max="48" value="${st.fs}" aria-label="حجم الخط"><b>أ</b></label>
      <h4>القارئ</h4><select id="mRec">${P.reciters.map(r => `<option value="${r.id}" ${r.id === P.currentReciter() ? 'selected' : ''}>${esc(r.name)}</option>`).join('')}</select>
      <p class="ok-l">${icon('check')} المصحف كله يعمل بدون نت.</p><p class="small muted">الخط: حفص العثماني، الإصدار ٢٠، مجمع الملك فهد لطباعة المصحف الشريف. الخط والنص من ${CREDIT}</p>`);
    m.body.insertAdjacentHTML('beforeend', '<button class="btn block" id="mzRep">بلّغ عن خطأ في المصحف</button>'); $('#mzRep', m.el).onclick = () => report(`المصحف، صفحة ${arNum(page)}`);
    const pt = () => { $$('[data-s]', m.el).forEach(b => b.classList.toggle('on', b.dataset.s === root.dataset.skin)); $$('[data-m]', m.el).forEach(b => b.classList.toggle('on', b.dataset.m === st.mode)); $('#mzF', m.el).hidden = st.mode !== 'text'; }; pt();
    m.body.addEventListener('click', async (e) => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.s) { st.skin = b.dataset.s; saveSt(); skin(); pt(); } if (b.dataset.m) { setMode(b.dataset.m); pt(); } });
    $('#mzF input', m.el).oninput = (e) => { st.fs = +e.target.value; saveSt(); textBox.style.setProperty('--fs', st.fs + 'px'); }; $('#mRec', m.el).onchange = (e) => P.setReciter(e.target.value);
  }
  $('#mGoto', view).onclick = $('#mIndex', view).onclick = index; $('#mFind', view).onclick = find; $('#mMore', view).onclick = opts; $('#mBm', view).onclick = () => { const f = firstOf(page); addBm(f[2], f[3]); }; $('#mMode', view).onclick = () => setMode(st.mode === 'text' ? 'page' : 'text');
  $('#mSlide', view).oninput = (e) => { const n = +e.target.value, f = firstOf(n); $('#mSurahName', view).textContent = `سورة ${SURAHS[f[2] - 1]}`; $('#mInfo', view).textContent = `صفحة ${arNum(n)}`; }; $('#mSlide', view).onchange = (e) => goto(+e.target.value);
  $('#mzWird', view).onclick = () => { const w = wirdToday(); if (w) { markWird(w.i); $('#mzWird', view).hidden = true; toast('تقبّل الله. سُجّل ورد اليوم'); navigator.vibrate?.([15, 40, 15]); } };
  $('#mPlayPage', view).onclick = () => { if (P.isPlaying()) return P.stop(); const f = sel && visible(pj[sel.s - 1][sel.a - 1][0]) ? [0, 0, sel.s, sel.a] : firstOf(page); P.playRange(f[2], f[3], 0, { toEndOfSurah: true, flow: true }); chrome(false); };
  const onKey = (e) => { if (/INPUT|SELECT|TEXTAREA/.test(document.activeElement?.tagName)) return; if (e.key === 'ArrowLeft') go(1); if (e.key === 'ArrowRight') go(-1); if (e.key === 'Escape') closeSheet(); };
  document.addEventListener('keydown', onKey);
  let lw = 0, lh = 0; const ro = new ResizeObserver(() => { const w = root.clientWidth, h = spread.clientHeight; if (Math.abs(w - lw) < 2 && Math.abs(h - lh) < 2) return; const first = !lw; lw = w; lh = h; root.classList.toggle('land', land()); root.classList.toggle('duo', duo()); if (first || st.mode === 'text') return; const k = [...slots.keys()].length && unitOf(page) === cu; if (k) { slots.forEach(s => $$('.mpage', s).forEach(fit)); mark(); } else render(0); place(); });
  root.classList.toggle('land', land()); root.classList.toggle('duo', duo()); ro.observe(spread);

  root.classList.toggle('hafs', !!fontOk); skin(); setMode(st.mode); await render(0); renderSide(); if (sel) mark();
  if (!store.get('mzHint')) { store.set('mzHint', 1); toast('اسحب لتقلب الصفحة، واضغط مطوّلاً على الآية لأدواتها', 5000); }
  setTimeout(() => { if (document.body.contains(root) && !rc.on) chrome(false); }, 3200);
  if (ctx.arg === 'recite' && SR) enterRecite();
  // لا تنطفئ الشاشة أثناء القراءة
  let lock = null, gone = false; const awake = async () => { try { if (!gone && navigator.wakeLock && !document.hidden) { lock = await navigator.wakeLock.request('screen'); if (gone) lock.release(); } } catch { /* لا يدعمه المتصفح */ } }; awake(); document.addEventListener('visibilitychange', awake);
  return () => { gone = true; document.removeEventListener('visibilitychange', awake); lock?.release?.()?.catch?.(() => {}); cancelAnimationFrame(raf); ro.disconnect(); rc.rec?.stop(); clearInterval(rc.timer); document.body.classList.remove('mz-on', 'reciting'); document.removeEventListener('keydown', onKey); document.removeEventListener('mishkat:ayah', onAyah); };
}
