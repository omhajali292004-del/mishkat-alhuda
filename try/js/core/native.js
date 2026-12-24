// =====================================================================
//  داخل تطبيق الأندرويد: يصل الواجهة بالجوال (التنبيهات، الويدجت، زر الرجوع،
//  المشاركة، التلاوة في الخلفية، التسميع بالصوت). لا يُحمَّل في الموقع أبداً.
// =====================================================================
import { store, $, $$, todayKey } from './util.js';
import { setApp, act } from './media.js';

const C = globalThis.Capacitor;
export const M = C.registerPlugin('Mishkat');
const App = C.registerPlugin('App'), Splash = C.registerPlugin('SplashScreen'), Bars = globalThis.capacitorExports?.SystemBars || C.registerPlugin('SystemBars');
/** حال الأذونات في الجوال */
export let phone = { notify: 'denied', exact: true, widgets: 0, canPin: false, speech: false };
export const refresh = async () => (phone = await M.state().catch(() => phone));
const soon = (p, ms = 1500) => Promise.race([p, new Promise(r => setTimeout(r, ms))]);
const b64 = (blob) => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result.split(',')[1]); r.onerror = rej; r.readAsDataURL(blob); });
const put = (o, k, value) => Object.defineProperty(o, k, { value, configurable: true });

export async function init({ closeNav, closeSettings }) {
  await soon(comeBack()); await soon(refresh());
  fill(); back({ closeNav, closeSettings }); bars();
  setApp((d) => { M.playing(d).catch(() => {}); });
  M.addListener('media', ({ a }) => act(a));
  M.addListener('go', ({ to }) => { if (to && location.hash.slice(1) !== to) location.hash = to; });
  // كل تغيير في الورد أو المدينة أو التنبيهات يصل الجوال بعد ثانية
  const WATCH = new Set(['location', 'khatma', 'alerts', 'settings', 'lastPage']), set = store.set, del = store.del;
  let t = 0; const later = () => { clearTimeout(t); t = setTimeout(plan, 1200); };
  store.set = (k, v) => { set.call(store, k, v); dirty = true; if (WATCH.has(k)) later(); }; store.del = (k) => { del.call(store, k); dirty = true; if (WATCH.has(k)) later(); };
  document.addEventListener('visibilitychange', () => { if (document.hidden) keep(); else { refresh(); if (day !== todayKey()) later(); } });
  setTimeout(plan, 2500);
}
export const ready = () => { Splash.hide({ fadeOutDuration: 250 }).catch(() => {}); };

// ---------- جدول التنبيهات والويدجت ----------
let day = '';
/** يحسب أوقات سنة كاملة ويرسلها مع اختيارات المستخدم؛ فتستمر التنبيهات وإن لم يُفتح التطبيق */
export async function plan() {
  day = todayKey(); const { build } = await import('./alerts.js'); const p = await build().catch((e) => { console.error(e); return null; });
  if (p) await M.plan({ json: JSON.stringify(p) }).catch(() => {});
}

// ---------- نسخة في الجوال تعود عند تبديله (النسخ الاحتياطي لأندرويد) ----------
const NS = 'mishkat-try:'; let dirty = false;
function keep() {
  if (!dirty) return; dirty = false; const d = {};
  for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k.startsWith(NS) && !k.startsWith(NS + 'timing:')) d[k.slice(NS.length)] = localStorage.getItem(k); }
  M.keep({ json: JSON.stringify({ app: 'mishkat', v: 1, d }) }).catch(() => {});
}
async function comeBack() {
  if (Object.keys(localStorage).some(k => k.startsWith(NS))) return;
  const { json } = await M.kept(); const o = json && JSON.parse(json); if (o?.app !== 'mishkat' || !o.d) return;
  for (const [k, v] of Object.entries(o.d)) if (typeof v === 'string') localStorage.setItem(NS + k, v);
  if (Object.keys(o.d).length) { location.reload(); await new Promise(() => {}); }
}

// ---------- ما ينقص متصفح التطبيق ----------
function fill() {
  put(navigator, 'canShare', () => true);
  put(navigator, 'share', async ({ title, text = '', url = '', files }) => {
    const f = files?.[0], tx = [title && !text.startsWith(title) ? title : '', text, url].filter(Boolean).join('\n');
    await M.share(f ? { name: f.name, type: f.type || 'application/octet-stream', data: await b64(f), ...(tx ? { text: tx } : {}) } : { text: tx });
  });
  put(navigator, 'wakeLock', { request: async () => { await M.awake({ on: true }); return { release: () => M.awake({ on: false }), addEventListener() {}, removeEventListener() {} }; } });
  Element.prototype.requestFullscreen = () => Promise.reject(new Error('css'));   // ملء الشاشة عندنا بالتنسيق وإخفاء شريطي الجوال
  window.print = () => { M.print({ name: document.title }).catch(() => {}); };
  if (phone.speech) window.SpeechRecognition = Ears;
}

/** التعرّف على الصوت بواجهة المتصفح نفسها، فيعمل التسميع في الأقسام كلها بلا تغيير */
let ears = null, lastEnd = 0, fails = 0, wired = false;
class Ears {
  constructor() { this.lang = 'ar-SA'; this.maxAlternatives = 1; this.interimResults = false; this.continuous = false; this.live = false; }
  start() {
    if (!wired) { wired = true; M.addListener('speech', (e) => ears?.hear(e)); }
    if (ears && ears !== this) ears.live = false; ears = this; this.live = true;
    M.listen({ lang: this.lang, max: this.maxAlternatives, again: performance.now() - lastEnd < 2500 }).catch((e) => { this.onerror?.({ error: /not-allowed$/.test(e.message) ? e.message : 'service-not-allowed' }); this.end(); });
  }
  stop() { if (this.live) M.unlisten({ abort: false }).catch(() => {}); }
  abort() { M.unlisten({ abort: true }).catch(() => {}); this.end(); }
  end() { if (!this.live) return; this.live = false; lastEnd = performance.now(); if (ears === this) ears = null; this.onend?.({}); }
  hear(e) {
    if (!this.live) return;
    if (e.type === 'start') this.onstart?.({});
    else if (e.type === 'result') { fails = 0; if (!e.last && !this.interimResults) return; const r = e.text.map((transcript, i) => ({ transcript, confidence: +e.sure[i] || 0 })); r.isFinal = e.last; this.onresult?.({ resultIndex: 0, results: [r] }); }
    else if (e.type === 'error') { fails = e.error === 'aborted' || e.error === 'audio-capture' ? fails + 1 : 0; this.onerror?.({ error: fails > 5 ? 'service-not-allowed' : e.error }); }   // خدمة معطّلة: لا ندور بلا نهاية
    else if (e.type === 'end') this.end();
  }
}

// ---------- زر الرجوع: يغلق الأقرب ثم يرجع خطوة ----------
function back({ closeNav, closeSettings }) {
  const vis = (s) => $$(s).filter(e => !e.hidden && e.getClientRects().length).pop(), tap = (s) => { const e = vis(s); e?.click(); return !!e; }, B = document.body.classList;
  App.addListener('backButton', () => {
    if (tap('.tr [data-k=skip]') || tap('.wl [data-k=back]') || tap('.wl [data-k=skip]')) return;
    const m = $$('.modal-wrap').pop(); if (m) { m.querySelector('[data-x]')?.click(); return; }
    if (tap('.mr-shade') || tap('.mz-shade')) return;
    if ($('#settings')?.classList.contains('open')) return closeSettings();
    if (B.contains('nav-open')) return closeNav();
    if (B.contains('tsb-full')) { document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })); return; }
    if (tap('.ah-fig.full [data-z="full"]')) return;
    if ($('.sim-max')) { if (!(tap('.sim-max #xpFull') || tap('.sim-max [data-fs]'))) { $('.sim-max').classList.remove('sim-max'); B.remove('sim-max-on'); } return; }
    if (tap('.kd [data-bk]') || tap('.rf [data-x2]') || (B.contains('focus') && tap('.exit-focus'))) return;
    if ((location.hash.slice(1) || 'home') === 'home') return void App.minimizeApp();
    history.length > 1 ? history.back() : (location.hash = 'home');
  });
}

// ---------- شريطا الجوال: لون أيقوناتهما يتبع الصفحة، ويختفيان في المحاكاة ----------
function bars() {
  let style = '', hid = false, t = 0;
  const look = () => {
    const B = document.body.classList, full = B.contains('sim-max-on') || B.contains('focus') || B.contains('tsb-full');
    if (full !== hid) { hid = full; (full ? Bars.hide() : Bars.show())?.catch?.(() => {}); }
    let e = document.elementFromPoint(innerWidth / 2, 3), c = null; if (e?.closest('.kd')) c = [250, 233, 200];
    for (; e && !c; e = e.parentElement) { const q = getComputedStyle(e).backgroundColor, m = q.match(/[\d.]+/g); if (m && (m[3] === undefined || +m[3] > .5)) c = m.slice(0, 3).map(x => x * (q.startsWith('color') ? 255 : 1)); }
    c ||= [11, 13, 12]; const s = c[0] * .3 + c[1] * .59 + c[2] * .11 > 150 ? 'LIGHT' : 'DARK'; if (s !== style) { style = s; Bars.setStyle({ style: s })?.catch?.(() => {}); }
  };
  const later = () => { clearTimeout(t); t = setTimeout(look, 350); };
  new MutationObserver(later).observe(document.body, { attributes: true, attributeFilter: ['class', 'data-route'] }); new MutationObserver(later).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  document.addEventListener('click', later, true); addEventListener('hashchange', later); later();
}
