// =====================================================================
//  ركن الأطفال: سور قصيرة وألعاب ترتيب، وتعليم الوضوء والصلاة بالصور، وأذكار، ومسابقة.
//  كل نشاط يُكمله الطفل يعطيه نجوماً، والنجوم تُنبت نخيلاً في واحته. لا حساب ولا إعلانات.
// =====================================================================
import { store, $, $$, esc, arNum, toast, Q, pad3, SURAHS } from '../core/util.js';
import { CONFIG } from '../config.js';
import { icon } from '../core/icons.js';
import * as N from '../core/narrator.js';
import { gate, has, blobUrl, urlOf } from '../core/packs.js';
import { WUDU_K, SALAH_K, ZIKR_K, QUIZ_K, SURAH_K, SAY_K, KIDS_SAY } from './kids-data.js';

const REC = 'Husary_Muallim_128kbps';   // المصحف المعلم للشيخ محمود خليل الحصري
const mix = (a) => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const pick = (a, n) => mix(a).slice(0, n), STAR = '<svg viewBox="0 0 24 24" class="kd-star" aria-hidden="true"><path d="M12 1.8l3 6.4 7 .9-5.1 4.8 1.3 7L12 17.5 5.8 20.9l1.3-7L2 9.1l7-.9z"/></svg>';

// ---------- الرسوم ----------
const palm = (st) => {   // مراحل نمو النخلة: ٠ فسيلة … ٣ نخلة مثمرة
  if (!st) return '<path d="M0 0c-2-7-9-10-13-9 3 1 8 4 11 9M0 0c1-9 7-13 13-12-4 1-9 5-11 12M-1 0c0-6-1-12-4-16" fill="none" stroke="#3c9a5c" stroke-width="3" stroke-linecap="round"/>';
  const h = [0, 26, 46, 66][st], w = [0, 4, 5.5, 7][st], L = [0, 20, 30, 38][st], f = (a, k = 1) => { const x = Math.cos(a) * L * k, y = -Math.sin(a) * L * k; return `<path d="M0 ${-h}Q${(x * .55).toFixed(1)} ${(-h + y * .55 - L * .34).toFixed(1)} ${x.toFixed(1)} ${(-h + y + L * .30).toFixed(1)}Q${(x * .5).toFixed(1)} ${(-h + y * .5 - L * .10).toFixed(1)} 0 ${-h}z"/>`; };
  const seg = Array.from({ length: Math.round(h / 8) }, (_, i) => `<path d="M${-w / 2} ${-i * 8 - 5}q${w / 2} 3 ${w} 0" stroke="#7a5228" stroke-width="1.2" fill="none"/>`).join('');
  return `<path d="M${-w * .62} 0Q${-w * .2} ${-h * .5} ${-w * .42} ${-h}H${w * .42}Q${w * .5} ${-h * .5} ${w * .62} 0z" fill="#a5733c"/>${seg}<g fill="#2c8450">${[2.75, 2.2, .95, .4].map(a => f(a)).join('')}</g><g fill="#43a868">${[3.12, 2.5, 1.57, .65, .02].map(a => f(a, .93)).join('')}</g>${st === 3 ? `<g fill="#8a3b1e">${[[-6, 5], [-3, 9], [1, 6], [5, 9], [7, 4], [-1, 12], [3, 13]].map(([x, y]) => `<circle cx="${x}" cy="${-h + y}" r="2.6"/>`).join('')}</g>` : ''}`;
};
const SPOTS = [[196, 196, 1.02], [70, 204, .92], [322, 206, .95], [128, 182, .74], [262, 184, .76], [28, 186, .62], [366, 188, .64], [100, 226, 1.12], [298, 230, 1.14], [160, 172, .56], [234, 172, .56], [44, 236, 1.2], [350, 240, 1.18], [210, 238, 1.2]];
const PER = 6;   // نجوم كل نخلة
const stageOf = (stars, i) => { const g = Math.max(0, Math.min(PER, stars - i * PER)); return g <= 0 ? -1 : Math.min(3, Math.floor(g / 2)); };
function oasis(stars, grow = -1) {
  const L = SPOTS.map((s, i) => ({ s, i, st: stageOf(stars, i) })).filter(x => x.st >= 0 || x.i === Math.min(SPOTS.length - 1, Math.ceil(stars / PER))).sort((a, b) => a.s[1] - b.s[1]), extra = Math.max(0, stars - SPOTS.length * PER);
  return `<svg viewBox="0 0 392 262" preserveAspectRatio="xMidYMax slice" class="kd-oasis" role="img" aria-label="واحتك وفيها ${arNum(Math.ceil(stars / PER))} نخلات"><defs><linearGradient id="kdS" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5fb4d6"/><stop offset=".62" stop-color="#bfe6ea"/><stop offset="1" stop-color="#fff0cc"/></linearGradient><linearGradient id="kdD" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f3d59d"/><stop offset="1" stop-color="#e2b26a"/></linearGradient></defs>
  <rect width="392" height="262" fill="url(#kdS)"/><circle cx="318" cy="52" r="24" fill="#ffd667"/><circle cx="318" cy="52" r="36" fill="#ffd667" opacity=".25"/><g fill="#fff" opacity=".85"><path d="M46 58a13 13 0 0 1 24-6 11 11 0 0 1 19 7 9 9 0 0 1-2 17H50a9 9 0 0 1-4-18z"/><path d="M182 36a9 9 0 0 1 17-4 8 8 0 0 1 13 5 6 6 0 0 1-1 12h-26a6 6 0 0 1-3-13z" opacity=".8"/></g>
  <path d="M0 150Q70 112 150 146T300 138T392 150V262H0z" fill="#f7dfae"/><path d="M0 172Q90 142 196 168T392 160V262H0z" fill="url(#kdD)"/><ellipse cx="196" cy="214" rx="92" ry="15" fill="#4fb3c8"/><ellipse cx="188" cy="211" rx="66" ry="8" fill="#8fdce6" opacity=".7"/>
  ${extra ? Array.from({ length: Math.min(26, Math.ceil(extra / 2)) }, (_, i) => { const x = 18 + (i * 73 % 360), y = 190 + (i * 41 % 62); return `<g transform="translate(${x} ${y})"><path d="M0 0v7" stroke="#3c9a5c" stroke-width="1.6"/><g fill="${['#e0567a', '#f2a93b', '#8a63c9'][i % 3]}"><circle cx="-2.4" r="2.2"/><circle cx="2.4" r="2.2"/><circle cy="-2.4" r="2.2"/></g></g>`; }).join('') : ''}
  ${L.map(({ s: [x, y, k], i, st }) => `<g transform="translate(${x} ${y}) scale(${k})"><ellipse rx="${st > 0 ? 16 : 9}" ry="3.4" fill="#b98440" opacity=".45"/><g class="${i === grow ? 'kd-grow' : ''}">${st < 0 ? '<path d="M-9 0q9-9 18 0z" fill="#b98440"/>' : palm(st)}</g></g>`).join('')}</svg>`;
}
const I = {   // رسوم الأذكار والأنشطة (٦٤×٦٤)
  book: '<path d="M32 16c-6-5-16-6-24-4v36c8-2 18-1 24 4 6-5 16-6 24-4V12c-8-2-18-1-24 4z" fill="#fff"/><path d="M32 16v36M14 21c5-.6 9 0 13 2M14 29c5-.6 9 0 13 2M50 21c-5-.6-9 0-13 2M50 29c-5-.6-9 0-13 2" stroke="#1c7c54" stroke-width="2.6" fill="none" stroke-linecap="round"/><path d="M32 16c-6-5-16-6-24-4v36c8-2 18-1 24 4 6-5 16-6 24-4V12c-8-2-18-1-24 4z" fill="none" stroke="#1c7c54" stroke-width="3" stroke-linejoin="round"/>',
  tap: '<path d="M10 22h22a12 12 0 0 1 12 12v4H34v-4a2 2 0 0 0-2-2H10z" fill="#f0bd4e" stroke="#a8792a" stroke-width="2.6" stroke-linejoin="round"/><path d="M18 22v-7h-7v-5h20v5h-7v7" fill="#f0bd4e" stroke="#a8792a" stroke-width="2.6" stroke-linejoin="round"/><path d="M39 43c4 6 6 8 6 11a6 6 0 0 1-12 0c0-3 2-5 6-11z" fill="#4db4dd"/>',
  tap2: '<path d="M12 30h40l-4 18a6 6 0 0 1-6 5H22a6 6 0 0 1-6-5z" fill="#fff" stroke="#4a90a8" stroke-width="3" stroke-linejoin="round"/><circle cx="24" cy="24" r="6" fill="#bfe8f5"/><circle cx="36" cy="17" r="8" fill="#d9f2fa"/><circle cx="45" cy="26" r="5" fill="#bfe8f5"/>',
  mosque: '<path d="M16 54V36c0-9 8-12 16-20 8 8 16 11 16 20v18z" fill="#3a9c7c"/><path d="M27 54V42a5 5 0 0 1 10 0v12z" fill="#ffe9b3"/><path d="M52 54V22l3-6 3 6v32zM6 54V22l3-6 3 6v32z" fill="#2c7c62"/><path d="M32 16V9" stroke="#d3a548" stroke-width="2.6"/><circle cx="32" cy="8" r="2.6" fill="#d3a548"/><path d="M4 54h56" stroke="#2c7c62" stroke-width="3" stroke-linecap="round"/>',
  plate: '<path d="M8 32h48c0 13-10 22-24 22S8 45 8 32z" fill="#e8734a"/><path d="M8 32h48" stroke="#b34c28" stroke-width="3" stroke-linecap="round"/><path d="M22 24c-3-4 3-6 0-11M32 24c-3-4 3-6 0-11M42 24c-3-4 3-6 0-11" stroke="#b9a48a" stroke-width="3" fill="none" stroke-linecap="round"/>',
  plate2: '<ellipse cx="32" cy="38" rx="25" ry="13" fill="#fff" stroke="#c9a877" stroke-width="3"/><ellipse cx="32" cy="37" rx="14" ry="6" fill="#f4ead8"/><path d="M32 8l2.4 5.6L40 16l-5.6 2.4L32 24l-2.4-5.6L24 16l5.6-2.4z" fill="#f2b632"/>',
  moon: '<rect width="64" height="64" rx="18" fill="#2a3a6b"/><path d="M41 43A18 18 0 0 1 28 12a20 20 0 1 0 24 26 18 18 0 0 1-11 5z" fill="#ffe08a"/><path d="M46 14l1.6 3.6 3.6 1.6-3.6 1.6L46 24.400l-1.6-3.6-3.6-1.6 3.6-1.600z" fill="#fff"/>',
  sun: '<path d="M8 46a24 24 0 0 1 48 0z" fill="#ffc640"/><path d="M32 8v7M13 16l5 5M51 16l-5 5M4 34h6M54 34h6" stroke="#f0a020" stroke-width="3.6" stroke-linecap="round"/><path d="M4 48h56M14 55h36" stroke="#4fae8a" stroke-width="4" stroke-linecap="round"/>',
  house: '<path d="M8 30L32 10l24 20v24H8z" fill="#f6d9a4" stroke="#b07a34" stroke-width="3" stroke-linejoin="round"/><path d="M22 54V36h14v18z" fill="#8a5a2a"/><path d="M42 44h15m-5-5l5 5-5 5" stroke="#1c7c54" stroke-width="4" fill="none" stroke-linecap="round" stroke-linejoin="round"/>',
  house2: '<path d="M8 30L32 10l24 20v24H8z" fill="#f6d9a4" stroke="#b07a34" stroke-width="3" stroke-linejoin="round"/><path d="M22 54V36h14v18z" fill="#8a5a2a"/><path d="M58 44H43m5-5l-5 5 5 5" stroke="#1c7c54" stroke-width="4" fill="none" stroke-linecap="round" stroke-linejoin="round"/>',
  wind: '<path d="M8 26h28a7 7 0 1 0-7-7M8 36h42a7 7 0 1 1-7 7M8 46h20" stroke="#5aa9c4" stroke-width="4.6" fill="none" stroke-linecap="round"/>',
  wind2: '<path d="M10 14h44a5 5 0 0 1 5 5v20a5 5 0 0 1-5 5H34L22 55V44H10a5 5 0 0 1-5-5V19a5 5 0 0 1 5-5z" fill="#fff" stroke="#5aa9c4" stroke-width="3.4" stroke-linejoin="round"/><path d="M32 38c-7-5-11-8-11-13a6 6 0 0 1 11-3 6 6 0 0 1 11 3c0 5-4 8-11 13z" fill="#e0567a"/>',
  rain: '<path d="M16 36a11 11 0 0 1 2-22 15 15 0 0 1 28 3 10 10 0 0 1 2 19z" fill="#9fb9c9"/><path d="M20 43l-3 8M32 43l-3 8M44 43l-3 8" stroke="#3f9fd0" stroke-width="4" stroke-linecap="round"/>',
  hands: '<path d="M8 12h34a5 5 0 0 1 5 5v15a5 5 0 0 1-5 5H24L14 46v-9H8a5 5 0 0 1-5-5V17a5 5 0 0 1 5-5z" fill="#4fae8a"/><path d="M52 26h4a5 5 0 0 1 5 5v13a5 5 0 0 1-5 5h-4v8l-9-8H31a5 5 0 0 1-5-5" fill="none" stroke="#f0a93b" stroke-width="4" stroke-linejoin="round" stroke-linecap="round"/><path d="M13 24h24" stroke="#fff" stroke-width="4" stroke-linecap="round" stroke-dasharray="1 8"/>',
  gift: '<path d="M10 28h44v26H10z" fill="#e0567a"/><path d="M6 20h52v10H6z" fill="#c43f63"/><path d="M28 20h8v34h-8z" fill="#ffe08a"/><path d="M32 20c-10 0-16-4-13-10 3-5 11 0 13 10zm0 0c10 0 16-4 13-10-3-5-11 0-13 10z" fill="none" stroke="#f2b632" stroke-width="4" stroke-linejoin="round"/>',
  quiz: '<circle cx="32" cy="32" r="25" fill="#8a63c9"/><path d="M23 25a9 9 0 1 1 13 8c-3 1.6-4 3-4 6" stroke="#fff" stroke-width="5" fill="none" stroke-linecap="round"/><circle cx="32" cy="48" r="3.2" fill="#fff"/>',
}; I.mosque2 = I.mosque;
const art = (k) => `<svg viewBox="0 0 64 64" class="kd-art" aria-hidden="true">${I[k] || I.book}</svg>`;

export async function mount(view) {
  await N.ready; const IMG = [...WUDU_K, ...SALAH_K].map(s => `assets/kids/${s.img}.webp`), VO = KIDS_SAY.filter(N.hasRecorded).map(t => `assets/voice/${N.keyOf(t)}.mp3`), all = [...IMG, ...VO];
  const ok = await gate({ id: 'kids', title: 'ركن الأطفال', paths: all, note: 'صور وأصوات تُحمَّل مرة واحدة، ثم يعمل الركن بدون نت (عدا تلاوة الشيخ).', alt: 'ادخل بدون تحميل' });
  if (!ok) { view.innerHTML = `<div class="page-head"><h1>ركن الأطفال</h1><p>يحتاج إلى نت أول مرة فقط.</p></div><button class="btn primary" id="kdR">حاول مرة ثانية</button>`; $('#kdR').onclick = () => mount(view).then(f => { if (f) out = f; }); let out = null; return () => out?.(); }
  const src = {}; await Promise.all(IMG.map(async p => { src[p] = await blobUrl(p).catch(() => null) || urlOf(p); })); const pic = (s) => src[`assets/kids/${s.img}.webp`];
  let S = Object.assign({ name: null, stars: 0, done: {} }, store.get('kids', {})), scr = null, alive = true, timers = []; const save = () => store.set('kids', S), later = (f, ms) => { const t = setTimeout(() => { if (alive) f(); }, ms); timers.push(t); return t; };
  document.body.classList.add('kd-on'); view.innerHTML = '<div class="kd"></div>'; const root = $('.kd', view), au = new Audio(), quiet = () => { N.stop(); au.pause(); au.onended = null; timers.forEach(clearTimeout); timers = []; }, mute = () => store.get('kidsMute', false), say = (t, cb) => { if (mute()) return void (cb && later(cb, 600)); if (N.hasRecorded(t)) N.speak(t, { onend: cb }); else if (cb) later(cb, 900); };
  const praise = (cb) => say(SAY_K['ok' + (1 + Math.floor(Math.random() * 3))], cb);
  const head = (t, back = home) => { scr = back; return `<header><button data-bk aria-label="رجوع">${icon(back ? 'back' : 'x')}</button><b>${t}</b><button data-mu aria-label="الصوت" class="${mute() ? 'off' : ''}">${icon('volume') || icon('play')}</button></header>`; };
  /** نجوم جديدة: أول مرة كاملة، والإعادة نجمة واحدة */
  function win(key, n, next) {
    const add = S.done[key] ? 1 : n, before = S.stars; S.done[key] = 1; S.stars += add; save(); quiet(); const grown = Math.floor(S.stars / PER) > Math.floor(before / PER); navigator.vibrate?.([40, 60, 40]);
    root.insertAdjacentHTML('beforeend', `<div class="kd-win" role="dialog" aria-label="أحسنت"><div class="kd-rays"></div><div class="kd-wb"><div class="kd-ws">${Array.from({ length: Math.min(3, add) }, (_, i) => `<i style="animation-delay:${.15 + i * .22}s">${STAR}</i>`).join('')}</div><h2>${S.name ? `أحسنت يا ${esc(S.name)}!` : 'أحسنت!'}</h2><p>${add === 1 ? 'كسبت نجمة' : add === 2 ? 'كسبت نجمتين' : `كسبت ${arNum(add)} نجوم`}</p><button class="kd-go">${grown ? 'شاهد نخلتك' : 'متابعة'}</button></div>${Array.from({ length: 22 }, (_, i) => `<u style="left:${(i * 37) % 100}%;animation-delay:${(i % 7) * .12}s;background:${['#f2b632', '#4fae8a', '#e0567a', '#4db4dd'][i % 4]}"></u>`).join('')}</div>`);
    praise(); $('.kd-win .kd-go', root).onclick = () => { quiet(); $('.kd-win', root)?.remove(); if (grown) { home(Math.floor(before / PER)); say(SAY_K.palm); } else next ? next() : home(); };
  }
  // ---------- الواحة ----------
  function home(grow = -1) {
    quiet(); if (typeof grow !== 'number') grow = -1; const sD = SURAH_K.reduce((a, s) => a + ['l', 'o', 'f'].filter(k => S.done[`s${s}${k}`]).length, 0), zD = ZIKR_K.filter((_, i) => S.done['z' + i]).length, T = [['sur', 'book', 'سوري القصيرة', `${arNum(sD)} من ${arNum(SURAH_K.length * 3)}`], ['wud', 'tap', 'أتعلّم الوضوء', S.done.w ? 'أتممته' : '٨ خطوات'], ['sal', 'mosque', 'أتعلّم الصلاة', S.done.p ? 'أتممتها' : '١١ خطوة'], ['zik', 'sun', 'أذكاري', `${arNum(zD)} من ${arNum(ZIKR_K.length)}`], ['quz', 'quiz', 'المسابقة', '٥ أسئلة']];
    root.innerHTML = `<div class="kd-home"><div class="kd-sky">${oasis(S.stars, grow)}<div class="kd-top"><button data-bk aria-label="خروج">${icon('x')}</button><span class="kd-hi">${S.name ? `أهلاً يا ${esc(S.name)}` : 'أهلاً بك في واحتك'}</span><span class="kd-cnt">${STAR}<b>${arNum(S.stars)}</b></span></div></div><div class="kd-cards">${T.map(([k, a, t, d]) => `<button data-go="${k}" class="c-${k}">${art(a)}<b>${t}</b><small>${d}</small></button>`).join('')}</div></div>`; scr = null;
    if (S.name === null) ask();
  }
  function ask() {
    root.insertAdjacentHTML('beforeend', `<div class="kd-win kd-ask"><div class="kd-wb"><h2>ما اسمك؟</h2><input id="kdN" maxlength="16" autocomplete="off" placeholder="اكتب اسمك"><button class="kd-go">ابدأ</button><p>كل نشاط تُكمله يعطيك نجوماً، والنجوم تُنبت نخيلاً في واحتك.</p></div></div>`);
    say(SAY_K.hi); const go = () => { S.name = $('#kdN').value.trim(); save(); home(); }; $('.kd-ask .kd-go', root).onclick = go; $('#kdN').onkeydown = (e) => { if (e.key === 'Enter') go(); };
  }
  // ---------- السور ----------
  let quran = null; const loadQ = async () => { quran ||= await Q.uthmani(); };
  const ayat = (s) => (quran[s - 1] || []).map(a => String(a.text ?? a));
  async function surahs() { quiet(); await loadQ(); root.innerHTML = `${head('سوري القصيرة')}<main class="kd-sl">${SURAH_K.map(s => `<button data-su="${s}"><b>${esc(SURAHS[s - 1])}</b><span>${['l', 'o', 'f'].map(k => `<i class="${S.done[`s${s}${k}`] ? 'on' : ''}">${STAR}</i>`).join('')}</span></button>`).join('')}</main>`; }
  function surah(s) {
    quiet(); const A = ayat(s), nm = SURAHS[s - 1]; root.innerHTML = `${head(`سورة ${esc(nm)}`, surahs)}<main class="kd-ay">${s === 1 ? '' : '<p class="kd-bs">بِسۡمِ ٱللَّهِ ٱلرَّحۡمَٰنِ ٱلرَّحِيمِ</p>'}${A.map((t, i) => `<button data-ay="${i}"><span>${esc(t)}</span><i>${arNum(i + 1)}</i></button>`).join('')}</main><footer class="kd-ft"><div class="kd-rep" hidden><span>الآن كرّر</span><i></i></div><button class="kd-go" data-ls>${icon('play')}<span>اسمع وكرّر</span></button><div class="kd-g2">${A.length > 2 ? '<button data-or>رتّب الآيات</button>' : ''}<button data-fi>أكمل الكلمة</button></div></footer>`;
    const main = $('main', root), rep = $('.kd-rep', root); let run = 0;
    const play = (i, cb) => { const my = ++run; $$('[data-ay]', main).forEach((b, j) => b.classList.toggle('on', j === i)); $$('[data-ay]', main)[i]?.scrollIntoView({ block: 'center', behavior: 'smooth' }); au.src = `${CONFIG.everyAyahBase}${REC}/${i < 0 ? '001001' : pad3(s) + pad3(i + 1)}.mp3`; au.onended = () => { if (my === run) cb?.(au.duration || 3); }; au.onerror = () => { if (my === run) { stop(); toast('تلاوة الشيخ تحتاج إلى نت'); } }; au.play().catch(e => { if (e.name === 'NotAllowedError') stop(); }); };
    const btn = $('[data-ls]', root), stop = () => { run++; au.pause(); timers.forEach(clearTimeout); rep.hidden = true; btn.classList.remove('on'); btn.innerHTML = `${icon('play')}<span>اسمع وكرّر</span>`; $$('.on', main).forEach(b => b.classList.remove('on')); };
    const chain = (i) => play(i, (d) => { if (i < 0) return chain(0); const w = Math.max(2.2, d * .95); rep.hidden = false; const bar = $('i', rep); bar.style.transition = 'none'; bar.style.width = '0'; void bar.offsetWidth; bar.style.transition = `width ${w}s linear`; bar.style.width = '100%'; later(() => { rep.hidden = true; if (i + 1 < A.length) chain(i + 1); else { stop(); win(`s${s}l`, 2, () => surah(s)); } }, w * 1000); });
    btn.onclick = () => { if (btn.classList.contains('on')) return stop(); N.stop(); btn.classList.add('on'); btn.innerHTML = `${icon('pause')}<span>إيقاف</span>`; chain(s === 1 ? 0 : -1); };
    main.onclick = (e) => { const b = e.target.closest('[data-ay]'); if (b) { stop(); play(+b.dataset.ay, () => $$('.on', main).forEach(x => x.classList.remove('on'))); } };
    const o = $('[data-or]', root); if (o) o.onclick = () => { const n = Math.min(4, A.length), a = Math.floor(Math.random() * (A.length - n + 1)); order(`سورة ${nm}`, A.slice(a, a + n).map(t => `<span class="q">${esc(t)}</span>`), SAY_K.order, `s${s}o`, () => surah(s)); }; $('[data-fi]', root).onclick = () => fill(s, nm, A);
  }
  // ---------- لعبة الترتيب ----------
  function order(title, items, line, key, back, cls = '') {
    quiet(); const n = items.length, sh = mix(items.map((h, i) => ({ h, i }))); if (sh.every((x, i) => x.i === i)) sh.reverse(); let at = 0, bad = 0;
    root.innerHTML = `${head(title, back)}<main class="kd-or ${cls}"><p class="kd-q">${line}</p><ol>${items.map((_, i) => `<li>${arNum(i + 1)}</li>`).join('')}</ol><div class="kd-pool">${sh.map(x => `<button data-i="${x.i}">${x.h}</button>`).join('')}</div></main>`; say(line);
    $('.kd-pool', root).onclick = (e) => { const b = e.target.closest('button'); if (!b || b.disabled) return; if (+b.dataset.i === at) { b.disabled = true; const li = $$('.kd-or li', root)[at]; li.innerHTML = b.innerHTML; li.classList.add('ok'); at++; navigator.vibrate?.(20); if (at === n) later(() => win(key, bad ? 2 : 3, back), 700); } else { bad++; b.classList.remove('no'); void b.offsetWidth; b.classList.add('no'); if (bad % 2) say(SAY_K.no); } };
  }
  // ---------- أكمل الكلمة ----------
  function fill(s, nm, A) {
    const words = A.map(t => t.split(' ').filter(Boolean)), can = words.map((w, i) => (w.length > 2 ? i : -1)).filter(i => i >= 0), R = pick(can.length ? can : [0], Math.min(3, can.length || 1)), bank = [...new Set(words.flat().filter(w => w.length > 3))]; let q = 0, miss = 0;
    const show = () => { quiet(); const i = R[q], w = words[i], j = 1 + Math.floor(Math.random() * (w.length - 1)), right = w[j], opts = mix([right, ...pick(bank.filter(x => x !== right && !w.includes(x)), 2)]); root.innerHTML = `${head(`سورة ${esc(nm)}`, () => surah(s))}<main class="kd-fi"><div class="kd-dots">${R.map((_, k) => `<i class="${k < q ? 'ok' : k === q ? 'on' : ''}"></i>`).join('')}</div><p class="kd-q">${SAY_K.fill}</p><p class="kd-v">${w.map((x, k) => k === j ? '<u>؟</u>' : esc(x)).join(' ')}</p><div class="kd-op">${opts.map(o => `<button data-o="${esc(o)}" class="q">${esc(o)}</button>`).join('')}</div></main>`; if (!q) say(SAY_K.fill);
      $('.kd-op', root).onclick = (e) => { const b = e.target.closest('button'); if (!b || b.disabled) return; if (b.dataset.o === right) { $$('.kd-op button', root).forEach(x => { x.disabled = true; }); b.classList.add('ok'); $('.kd-v u', root).outerHTML = `<em>${esc(right)}</em>`; navigator.vibrate?.(20); later(() => { if (++q < R.length) show(); else win(`s${s}f`, miss ? 2 : 3, () => surah(s)); }, 1100); } else { miss++; b.classList.add('no'); b.disabled = true; say(SAY_K.no); } }; }; show();
  }
  // ---------- الخطوات بالصور ----------
  function steps(title, L, key) {
    let i = 0; const show = () => { quiet(); const x = L[i]; root.innerHTML = `${head(title)}<main class="kd-st"><div class="kd-dots">${L.map((_, k) => `<i class="${k < i ? 'ok' : k === i ? 'on' : ''}"></i>`).join('')}</div><figure><img src="${pic(x)}" alt="${esc(x.t)}" width="640" height="488"><figcaption>${arNum(i + 1)}</figcaption></figure><h2>${x.t}</h2><p>${x.d}</p><button class="kd-hear" data-hr>${icon('play')}<span>اسمع</span></button></main><footer class="kd-ft kd-nv"><button data-pv ${i ? '' : 'disabled'} aria-label="السابق">${icon('back')}</button><button class="kd-go" data-nx>${i < L.length - 1 ? 'التالي' : 'لعبة الترتيب'}</button></footer>`; later(() => say(x.d), 250);
      $('[data-hr]', root).onclick = () => { N.stop(); N.speak(x.d); }; $('[data-pv]', root).onclick = () => { i--; show(); }; $('[data-nx]', root).onclick = () => { if (i < L.length - 1) { i++; show(); } else game(); }; const n = L[i + 1]; if (n) new Image().src = pic(n); };
    const game = () => { const a = Math.floor(Math.random() * (L.length - 3)); order(title, L.slice(a, a + 4).map(x => `<img src="${pic(x)}" alt="${esc(x.t)}"><span>${x.t}</span>`), SAY_K.steps, key, home, 'pics'); }; show();
  }
  // ---------- الأذكار ----------
  function zikr() { quiet(); root.innerHTML = `${head('أذكاري')}<main class="kd-zl">${ZIKR_K.map((z, i) => `<button data-z="${i}" class="${S.done['z' + i] ? 'ok' : ''}">${art(z.ic)}<b>${z.t}</b>${S.done['z' + i] ? STAR : ''}</button>`).join('')}</main>`; }
  function zikr1(i) {
    quiet(); const z = ZIKR_K[i]; root.innerHTML = `${head('أذكاري', zikr)}<main class="kd-z1">${art(z.ic)}<h2>${z.t}</h2><p class="kd-zk">${z.z}</p><small>${z.src}</small><button class="kd-hear" data-hr>${icon('play')}<span>اسمع</span></button></main><footer class="kd-ft"><button class="kd-go" data-ok>${S.done['z' + i] ? 'الذكر التالي' : 'حفظته'}</button></footer>`; later(() => say(z.say), 250); const nx = () => zikr1((i + 1) % ZIKR_K.length);
    $('[data-hr]', root).onclick = () => N.speak(z.say); $('[data-ok]', root).onclick = () => S.done['z' + i] ? nx() : win('z' + i, 1, i + 1 < ZIKR_K.length ? nx : zikr);
  }
  // ---------- المسابقة ----------
  function quiz() {
    const seen = store.get('kidsSeen', []), fresh = QUIZ_K.map((_, i) => i).filter(i => !seen.includes(i)), R = pick(fresh.length >= 5 ? fresh : QUIZ_K.map((_, i) => i), 5); store.set('kidsSeen', fresh.length >= 5 ? [...seen, ...R] : R); let q = 0, good = 0;
    const show = () => { quiet(); const x = QUIZ_K[R[q]], opts = mix(x.o); let first = true; root.innerHTML = `${head('المسابقة')}<main class="kd-qz"><div class="kd-dots">${R.map((_, k) => `<i class="${k < q ? 'ok' : k === q ? 'on' : ''}"></i>`).join('')}</div>${art('quiz')}<p class="kd-qq">${x.q}</p><button class="kd-hear sm" data-hr>${icon('play')}<span>اسمع السؤال</span></button><div class="kd-op">${opts.map(o => `<button data-o="${esc(o)}">${o}</button>`).join('')}</div></main>`; later(() => say(x.q), 250); $('[data-hr]', root).onclick = () => N.speak(x.q);
      $('.kd-op', root).onclick = (e) => { const b = e.target.closest('button'); if (!b || b.disabled) return; if (b.dataset.o === x.o[0]) { if (first) good++; $$('.kd-op button', root).forEach(k => { k.disabled = true; }); b.classList.add('ok'); navigator.vibrate?.(20); const go = () => { if (++q < R.length) show(); else win('q', Math.max(1, good >= 5 ? 3 : good >= 3 ? 2 : 1), home); }; if (q < R.length - 1) praise(() => later(go, 350)); else later(go, 700); } else { first = false; b.classList.add('no'); b.disabled = true; say(SAY_K.no); } }; }; show();
  }
  const GO = { sur: surahs, wud: () => steps('أتعلّم الوضوء', WUDU_K, 'w'), sal: () => steps('أتعلّم الصلاة', SALAH_K, 'p'), zik: zikr, quz: quiz };
  root.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; const d = b.dataset; if ('bk' in d) { quiet(); if (scr) scr(); else location.hash = '#home'; } else if ('mu' in d) { store.set('kidsMute', !mute()); b.classList.toggle('off', mute()); if (mute()) N.stop(); } else if (d.go) GO[d.go](); else if (d.su) surah(+d.su); else if (d.z) zikr1(+d.z); });
  home(); return () => { alive = false; quiet(); document.body.classList.remove('kd-on'); Object.values(src).forEach(u => { if (u.startsWith('blob:')) URL.revokeObjectURL(u); }); }; void has;
}
