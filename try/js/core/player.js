// =====================================================================
//  المشغل الصوتي للتلاوات — مستوى الآية (EveryAyah) ومستوى السورة (MP3Quran)
//  يدعم: تحديد مدى الآيات، تكرار الآية، تكرار المدى، البسملة، التحميل،
//  ويبث حدث 'mishkat:ayah' لتظليل الآية الجارية في المصحف.
// =====================================================================
import { CONFIG } from '../config.js';
import { store, $, esc, pad3, remote, Q, toast, arNum, SURAHS, modal } from './util.js';
import { icon } from './icons.js';
import { playing, ended } from './media.js';

const audio = new Audio();
audio.preload = 'auto';
const next = new Audio(); // تحميل مسبق للآية التالية
let queue = [], qi = 0, rep = 0, rangeRep = 0;
let opts = { reciter: store.get('reciter', 'ayyoub'), ayahRepeat: 1, rangeRepeat: 1, mode: 'ayah' };
let meta = null;
let gen = 0; // رقم الطلب الحالي؛ يلغي الطلبات القديمة المتداخلة

export const reciters = CONFIG.reciters;
// opts.override: قارئ مفروض لتشغيل معيّن (مثل المنشاوي في شرح المحاكاة) دون تغيير اختيار المستخدم
export const getReciter = (id = opts.override || opts.reciter) => reciters.find(r => r.id === id) || reciters[0];
export function setReciter(id) { opts.reciter = id; store.set('reciter', id); }
export const currentReciter = () => opts.reciter;

const ayahUrl = (r, s, a) => `${CONFIG.everyAyahBase}${r.ayah}/${pad3(s)}${pad3(a)}.mp3`;

// ---------- قرّاء بملف سورة + توقيتات آيات (مثل القرافي) ----------
// سبب الخلل السابق: كان القرافي بلا مصدر آية آية فيُحوَّل الطلب إلى playSurah فيبدأ من أول السورة.
// الحل: جلب توقيت بداية ونهاية كل آية من MP3Quran ثم تشغيل المقطع المحدد فقط من ملف السورة.
const timings = new Map();
// العنوان بلا www كان يعيد نسخة قديمة مخزّنة من توقيت الفاتحة والبقرة للقرافي، فتُقرأ آية غير المختارة.
// نطلب من www بلا أي ذاكرة وسيطة، ونترك ما حُفظ بالمفتاح القديم.
try { for (const k of Object.keys(localStorage)) if (/^mishkat[^:]*:timing:/.test(k)) localStorage.removeItem(k); } catch { /* التخزين مغلق */ }
// توقيتات الآيات تُحفظ في التخزين المحلي بعد أول جلب، فلا يتكرر الطلب ولا يتأثر التشغيل بانقطاع لاحق
async function fresh(u) { const r = await fetch(u, { cache: 'no-store' }); if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }
async function fetchTiming(r, s) {
  const lsKey = `timing2:${r.timed.read}:${s}`;
  const cached = store.get(lsKey);
  if (cached && cached[1]) return cached;
  let lastErr;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const arr = await fresh(`${CONFIG.mp3QuranTiming}?surah=${s}&read=${r.timed.read}&_=${Date.now()}`);
      const m = {};
      (arr || []).forEach(x => { if (x.end_time > x.start_time) m[x.ayah] = [x.start_time, x.end_time]; });
      if (!m[1]) throw new Error('no timing');
      store.set(lsKey, m);
      return m;
    } catch (e) { lastErr = e; if (!navigator.onLine) break; await new Promise(res => setTimeout(res, 600 * (attempt + 1))); }
  }
  throw lastErr;
}
async function timingFor(r, s) {
  const key = r.id + ':' + s;
  if (!timings.has(key)) {
    const p = fetchTiming(r, s);
    timings.set(key, p);
    p.catch(() => timings.delete(key));
  }
  return timings.get(key);
}
/** جلب مسبق لتوقيت سورة (يُستدعى عند فتح صفحة في المصحف والقارئ المختار يعتمد التوقيت) */
export function prefetchTiming(s) {
  const r = getReciter();
  if (r.timed) timingFor(r, s).catch(() => {});
}
/** حدود المقطع المسموع: يبدأ قبل الآية بقليل وينتهي بعدها بقليل داخل السكتة، فلا يُقتطع حرف من أولها ولا من آخرها */
function edges(it, tm) {
  const p = tm[it.a - 1], n = tm[it.a + 1], [t0, t1] = it.t;
  it.b = Math.max(0, p ? t0 - Math.min(400, Math.max(0, t0 - p[1]) * .6) : it.a ? t0 - 250 : t0); it.e = n ? t1 + Math.min(300, Math.max(0, n[0] - t1) * .4) : t1 + 400;
}
const surahFile = (r, s) => r.timed.server + pad3(s) + '.mp3';

// ---------- مستوى السورة عبر MP3Quran ----------
let mp3List = null;
async function surahUrl(r, s) {
  if (!mp3List) {
    const d = await remote(CONFIG.mp3QuranApi);
    mp3List = d.reciters || [];
  }
  const hit = mp3List.find(x => r.match.some(m => x.name.includes(m)));
  if (!hit) throw new Error('لم يُعثر على القارئ في خدمة MP3Quran');
  // نفضّل المصحف المرتل الكامل لرواية حفص
  const own = r.moshaf ? hit.moshaf.filter(x => r.moshaf.test(x.name)) : [], ms = [...(own.length ? own : hit.moshaf)].sort((a, b) => (b.surah_total || 0) - (a.surah_total || 0));
  const m = ms.find(x => String(x.surah_list).split(',').includes(String(s))) || ms[0];
  return m.server + pad3(s) + '.mp3';
}

// ---------- التشغيل ----------
/** انقطع النت أو تعذّر الملف: يعود الزر إلى «تشغيل»، والضغط عليه يعيد المحاولة من الموضع نفسه */
let broke = false, resumeAt = 0, told = 0;
function failed(e) {
  if (e?.name === 'AbortError') return;   // ضغطة أسرع ألغت التي قبلها
  if (e?.name === 'NotAllowedError') return updateUi();
  if (!broke) resumeAt = opts.mode === 'surah' ? audio.currentTime || resumeAt : 0;
  broke = true; clearSeekWait(); audio.pause(); updateUi(); tell(false);
  if (Date.now() - told > 2500) { told = Date.now(); toast(navigator.onLine ? 'تعذّر تشغيل الصوت. اضغط زر التشغيل للمحاولة مرة أخرى' : 'انقطع النت. إذا رجع فاضغط زر التشغيل'); }
}
function retry() {
  const p = resumeAt; broke = false; resumeAt = 0; audio.removeAttribute('src');
  if (p > 1) audio.addEventListener('loadedmetadata', () => { audio.currentTime = p; }, { once: true });
  playCurrent();
}
function toggle() { if (broke || audio.error) return retry(); audio.paused ? audio.play().catch(failed) : audio.pause(); updateUi(); }
/** سورة لم تُنشر بصوت هذا القارئ: ننبّه ولا نشغّل غيره بدلاً عنه */
function missing(r, s) { if (!r.miss?.includes(s)) return false; stop(); toast(`سورة ${SURAHS[s - 1]} غير متوفرة بصوت الشيخ ${r.name}. اختر قارئاً آخر لها.`); return true; }
/**
 * تشغيل مدى من الآيات
 * @param {number} s السورة  @param {number} a1 من آية  @param {number} a2 إلى آية
 * flow: يتابع إلى السورة التالية حتى يوقفه المستمع
 */
export async function playRange(s, a1, a2, { ayahRepeat = 1, rangeRepeat = 1, toEndOfSurah = false, reciter = null, flow = false } = {}) {
  opts.override = reciter; opts.flow = flow && s;
  meta = meta || await Q.meta();
  const r = getReciter();
  if (missing(r, s)) { if (flow && s < 114) return playRange(s + 1, 1, 0, { toEndOfSurah: true, flow: true }); return; }
  const max = meta.surahs[s - 1].ayahs;
  a2 = toEndOfSurah ? max : Math.min(a2 || a1, max);
  const my = ++gen;
  if (r.timed) {
    let tm; const slow = setTimeout(() => { if (my === gen) toast('جارٍ تجهيز التلاوة…'); }, 500);
    try { tm = await timingFor(r, s); }
    catch {
      // لا نشغّل السورة من أولها بصمت؛ فهذا ما كان يُظهر القارئ وكأنه يبدأ من موضع خاطئ
      if (my === gen) toast('تعذّر جلب توقيت آيات هذا القارئ (تحقق من الاتصال). اضغط زر التشغيل مجدداً للمحاولة.');
      return;
    }
    finally { clearTimeout(slow); }
    if (my !== gen) return; // طلب أحدث ألغى هذا الطلب
    queue = [];
    const url = surahFile(r, s);
    // الآية 0 في التوقيت هي الاستعاذة/البسملة قبل الآية الأولى
    if (a1 === 1 && s !== 9 && tm[0] && tm[0][1] > 500) queue.push({ s, a: 0, bism: true, forS: s, url, t: tm[0] });
    for (let a = a1; a <= a2; a++) if (tm[a]) queue.push({ s, a, url, t: tm[a] });
    const L = Math.max(...Object.values(tm).map(x => x[1]));
    queue.forEach(it => { edges(it, tm); it.L = L; });
  } else if (!r.ayah) return playSurah(s); // قارئ متاح بالسور الكاملة فقط
  else {
    queue = [];
    if (a1 === 1 && s !== 1 && s !== 9) queue.push({ s: 1, a: 1, bism: true, forS: s });
    for (let a = a1; a <= a2; a++) queue.push({ s, a });
  }
  opts.ayahRepeat = Math.max(1, ayahRepeat); opts.rangeRepeat = Math.max(1, rangeRepeat); opts.mode = 'ayah';
  qi = 0; rep = 0; rangeRep = 0;
  show(); playCurrent();
}

export async function playSurah(s) {
  const my = ++gen;
  opts.override = null;
  meta = meta || await Q.meta();
  const r = getReciter();
  if (missing(r, s)) return;
  if (r.timed) return playRange(s, 1, 0, { toEndOfSurah: true });   // بتوقيت الآيات يعمل زرّا السابق والتالي آية آية
  opts.mode = 'surah';
  clearSeekWait();
  try {
    const url = r.timed ? surahFile(r, s) : await surahUrl(r, s);
    if (my !== gen) return;
    queue = [{ s, a: 0, url }]; qi = 0;
    audio.src = url;
    await audio.play();
    show();
  } catch (e) {
    if (my !== gen || e.name === 'AbortError') return;
    queue[0]?.s ? (show(), failed(e)) : toast(e.message || 'تعذّر تشغيل التلاوة');
  }
}

// إلغاء أي انتظار قفز سابق (كان مستمع loadedmetadata القديم يقفز إلى آية سابقة إذا اختار المستخدم آية أخرى بسرعة)
let seekWait = null;
function clearSeekWait() {
  if (seekWait) { audio.removeEventListener('loadedmetadata', seekWait.onMeta); audio.removeEventListener('seeked', seekWait.onSeeked); seekWait = null; }
}
// بعض ملفات السور لا يعرف المتصفح مدتها الصحيحة (رأس الملف مضلِّل) فيخطئ في القفز داخلها.
// عندها نجلب بايتات الآيات المطلوبة نفسها: الملفات ثابتة المعدّل، فموضع كل آية في الملف معلوم بالحساب.
let clip = null;   // { url, blob, b, e } بالملّي ثانية من أول السورة
const at = () => audio.currentTime * 1000 + (clip && audio.src === clip.blob ? clip.b : 0);
const wrongLength = (it) => isFinite(audio.duration) && Math.abs(audio.duration * 1000 - it.L) > 12000;
async function bytes(url, a, z) { const r = await fetch(url, { headers: { Range: `bytes=${a}-${z}` } }); if (r.status !== 206) throw new Error('HTTP ' + r.status); return { d: new Uint8Array(await r.arrayBuffer()), size: +(r.headers.get('content-range') || '').split('/')[1] }; }
const KBPS = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320], HZ = [44100, 48000, 32000];
async function makeClip(it) {
  const h = await bytes(it.url, 0, 9), t = h.d, start = t[0] === 73 && t[1] === 68 ? 10 + ((t[6] & 127) << 21 | (t[7] & 127) << 14 | (t[8] & 127) << 7 | (t[9] & 127)) : 0;
  const { d } = await bytes(it.url, start + 20000, start + 28000);
  let bps = 0;
  const len = (i) => (d[i] === 255 && (d[i + 1] & 0xFE) === 0xFA && KBPS[d[i + 2] >> 4] && HZ[(d[i + 2] >> 2) & 3]) ? Math.floor(144000 * KBPS[d[i + 2] >> 4] / HZ[(d[i + 2] >> 2) & 3]) + ((d[i + 2] >> 1) & 1) : 0;
  for (let i = 0; i < d.length - 4 && !bps; i++) { const n = len(i); if (n && i + n < d.length - 4 && len(i + n)) bps = KBPS[d[i + 2] >> 4] * 125; }
  if (!bps) throw new Error('mp3');
  const last = queue[queue.length - 1], a = start + Math.floor(it.b / 1000 * bps), z = Math.min(h.size - 1, start + Math.ceil(last.e / 1000 * bps));
  const c = await bytes(it.url, a, z);
  if (clip) URL.revokeObjectURL(clip.blob);
  clip = { url: it.url, b: it.b, e: last.e, blob: URL.createObjectURL(new Blob([c.d], { type: 'audio/mpeg' })) };
}
function playTimed(it) {
  clearSeekWait();
  const inClip = clip && clip.url === it.url && it.b >= clip.b - 5 && it.e <= clip.e + 5, src = inClip ? clip.blob : it.url;
  const target = Math.max(0, it.b - (inClip ? clip.b : 0)) / 1000;
  const token = { tries: 0 };
  const onSeeked = () => {
    if (seekWait !== token) return;
    // تحقق من أن المتصفح وصل فعلاً إلى بداية الآية؛ وإلا نعيد القفز (حتى مرتين)
    if (Math.abs(audio.currentTime - target) > 0.6 && token.tries++ < 2) { audio.currentTime = target; return; }
    clearSeekWait();
    audio.play().catch(failed);
  };
  const doSeek = () => {
    if (seekWait !== token) return;
    audio.pause();
    if (!inClip && it.L && wrongLength(it)) { makeClip(it).then(() => { if (seekWait === token) playTimed(it); }).catch(() => { if (seekWait === token) { it.L = 0; doSeek(); } }); return; }
    if (Math.abs(audio.currentTime - target) < 0.05) return onSeeked();
    audio.currentTime = target; // التشغيل يبدأ عند حدث seeked فقط، فلا يُسمع جزء من آية أخرى
  };
  token.onMeta = doSeek; token.onSeeked = onSeeked;
  seekWait = token;
  audio.addEventListener('seeked', onSeeked);
  if (audio.src !== src) {
    audio.preload = 'auto';
    audio.src = src;
    audio.addEventListener('loadedmetadata', doSeek, { once: true });
    audio.load();
  } else if (audio.readyState >= 1) doSeek();
  else audio.addEventListener('loadedmetadata', doSeek, { once: true });
}

function playCurrent() {
  broke = false;
  const it = queue[qi];
  if (!it) return stop();
  const r = getReciter();
  if (it.t) playTimed(it);
  else {
    clearSeekWait();
    audio.src = it.url || ayahUrl(r, it.s, it.a);
    audio.play().catch(failed);
  }
  // تحميل مسبق
  const n = queue[qi + 1];
  if (n && !n.url && r.ayah) next.src = ayahUrl(r, n.s, n.a);
  mark(); updateUi();
}
function mark() { const it = queue[qi]; if (it && !it.bism) document.dispatchEvent(new CustomEvent('mishkat:ayah', { detail: { s: it.s, a: it.a } })); }

function onItemEnd() {
  if (opts.mode === 'surah') return stop();
  const it = queue[qi];
  if (!it.bism && ++rep < opts.ayahRepeat) return playCurrent();
  rep = 0;
  qi++;
  if (qi >= queue.length) {
    if (++rangeRep < opts.rangeRepeat) { qi = queue[0].bism ? 1 : 0; return playCurrent(); }
    if (opts.flow && opts.flow < 114) return playRange(opts.flow + 1, 1, 0, { toEndOfSurah: true, flow: true });
    return stop();
  }
  playCurrent();
}
audio.addEventListener('ended', () => { if (clip && audio.src === clip.blob && queue[qi]?.t) { const k = queue.length - 1; if (qi !== k && !(rep + 1 < opts.ayahRepeat)) qi = k; } onItemEnd(); });
// ملف السورة الواحد يستمر بلا توقف ولا قفز من آية إلى التي تليها (القفز كان يأكل أول حرف كالواو)، ويتحرك التظليل وحده.
// لا نوقف الصوت إلا عند تكرار الآية أو نهاية المدى.
setInterval(() => {
  const it = queue[qi];
  if (opts.mode !== 'ayah' || !it?.t || audio.paused || seekWait || audio.seeking) return;
  const now = at(); if (now >= it.b - 1500 && now < it.e) return;
  const n = queue[qi + 1], again = !it.bism && rep + 1 < opts.ayahRepeat;
  if (now >= it.e && now < it.e + 5000 && (again || !n || n.url !== it.url || n.b > it.e + 1500)) { audio.pause(); return onItemEnd(); }
  // الآية التالية، أو الموضع الذي وصل إليه الصوت إن سحب المستمع الشريط أو كانت الشاشة مقفلة
  let k = -1; queue.forEach((q, x) => { if (q.url === it.url && now >= q.b - 60) k = x; }); if (k < 0) k = 0;
  if (k === qi) { if (now >= it.e) { audio.pause(); onItemEnd(); } return; }
  qi = k; rep = 0; mark(); updateUi(); tell(true);
}, 40);
audio.addEventListener('timeupdate', () => {
  const p = $('#plProg');
  if (p && audio.duration) p.value = (audio.currentTime / audio.duration) * 100;
});
audio.addEventListener('error', () => { if (audio.getAttribute('src')) failed(); });

export function stop() {
  gen++; clearSeekWait();
  audio.pause(); clearTimeout(quiet); ended(KEYS);
  document.dispatchEvent(new CustomEvent('mishkat:ayah', { detail: null }));
  const el = $('#player'); if (el) el.hidden = true;
}
export const isPlaying = () => !audio.paused;

// ---------- واجهة شريط المشغل ----------
function show() {
  const el = $('#player');
  el.hidden = false;
  el.innerHTML = `
    <button class="icon-btn" id="plPrev" aria-label="السابق">${icon('skipPrev')}</button>
    <button class="icon-btn" id="plToggle" aria-label="تشغيل/إيقاف">${icon('pause')}</button>
    <button class="icon-btn" id="plNext" aria-label="التالي">${icon('skipNext')}</button>
    <button type="button" class="now" id="plNow" aria-label="غيّر القارئ"></button>
    <input class="prog" id="plProg" type="range" min="0" max="100" value="0" aria-label="التقدم">
    <select id="plRec" aria-label="القارئ" style="width:auto">${reciters.map(r => `<option value="${r.id}" ${r.id === opts.reciter ? 'selected' : ''}>${esc(r.name)}</option>`).join('')}</select>
    <a class="btn sm" id="plDl" target="_blank" rel="noopener" download aria-label="تحميل">${icon('download')}</a>
    <button class="icon-btn" id="plClose" aria-label="إغلاق">${icon('x')}</button>`;
  $('#plToggle').onclick = toggle;
  $('#plPrev').onclick = () => step(-1);
  $('#plNext').onclick = () => step(1);
  $('#plProg').oninput = e => { if (audio.duration) audio.currentTime = audio.duration * e.target.value / 100; };
  $('#plNow').onclick = () => { if (queue[qi]?.s) pickReciter(); };
  $('#plRec').onchange = e => useReciter(e.target.value);
  $('#plClose').onclick = stop;
  updateUi();
}
/**
 * الآية السابقة أو التالية. القائمة تبدأ من الآية التي اختارها المستمع، فإذا رجع قبلها نجلب ما قبلها،
 * ولا نرجع أبداً إلى أول ملف السورة.
 */
function step(d) {
  const it = queue[qi]; if (!it) return;
  if (opts.mode !== 'ayah') { audio.currentTime = Math.max(0, Math.min((audio.duration || 1e9) - 1, audio.currentTime + d * 10)); return; }
  if (queue[qi + d] && !(d < 0 && queue[qi - 1].bism && it.a !== 1)) { qi += d; rep = 0; return playCurrent(); }
  const s = it.bism ? it.forS : it.s, last = queue[queue.length - 1].a, max = meta?.surahs[s - 1].ayahs || last, keep = { ayahRepeat: opts.ayahRepeat, reciter: opts.override, flow: !!opts.flow, toEndOfSurah: !!opts.flow };
  if (d < 0) { if (it.bism || it.a <= 1) { rep = 0; return playCurrent(); } return playRange(s, it.a - 1, last, keep); }
  if (last < max) return playRange(s, last + 1, last + 1, keep);
  if (s < 114 && opts.flow) return playRange(s + 1, 1, 0, keep);
}
/** يغيّر القارئ ويكمل من الآية نفسها إن كانت التلاوة جارية */
export function useReciter(id) {
    setReciter(id); const sel = $('#plRec'); if (sel) sel.value = id;
    if ($('#player')?.hidden !== false) return;
    const it = queue[qi];
    if (!it) return;
    const nr = getReciter();
    if (opts.mode === 'surah' || (!nr.ayah && !nr.timed)) playSurah(it.s);
    else if (nr.timed || it.t) playRange(it.s, Math.max(1, it.a), queue[queue.length - 1].a, { ayahRepeat: opts.ayahRepeat, rangeRepeat: opts.rangeRepeat, ...(opts.flow ? { toEndOfSurah: true, flow: true } : {}) });
    else { if (it.bism) qi++; playCurrent(); }
}
/** قائمة القرّاء: ضغطة واحدة تختار وتغلق */
export function pickReciter(done) {
  const m = modal('اختر القارئ', `<div class="rc-pick">${reciters.map(r => `<button type="button" data-id="${r.id}" class="${r.id === opts.reciter ? 'on' : ''}"><span><b>${esc(r.name)}</b>${r.miss ? `<small>ينقصه ${arNum(r.miss.length)} سور</small>` : ''}</span>${icon('check')}</button>`).join('')}</div>`);
  m.el.classList.add('low', 'rc-w'); m.body.onclick = (e) => { const b = e.target.closest('[data-id]'); if (!b) return; m.close(); if (b.dataset.id !== opts.reciter) useReciter(b.dataset.id); done?.(); };
}
function updateUi() {
  const it = queue[qi]; if (!it) return;
  const r = getReciter();
  const sname = SURAHS[(it.bism ? it.forS : it.s) - 1] || '';
  const now = $('#plNow');
  if (now) { if (it.s) now.innerHTML = `<b>${sname}${it.a && !it.bism ? ` ${arNum(it.a)}` : ''}</b><small>${esc(r.name)} ${icon('down')}</small>`; else now.textContent = label; }
  const tg = $('#plToggle'); if (tg) tg.innerHTML = icon(audio.paused ? 'play' : 'pause');
  const dl = $('#plDl'); if (dl) { dl.href = it.url || audio.src; dl.title = 'تحميل الملف'; }
}
audio.addEventListener('play', updateUi);
audio.addEventListener('pause', updateUi);

// ---------- شاشة القفل ----------
let label = '', quiet = 0;
const KEYS = { play: () => { if (broke || audio.error) retry(); else audio.play().catch(failed); }, pause: () => audio.pause(), next: () => $('#plNext')?.click(), prev: () => $('#plPrev')?.click(), stop: () => stop() };
function tell(on) {
  const it = queue[qi]; if (!it) return; const n = SURAHS[(it.bism ? it.forS : it.s) - 1];
  playing(it.s ? { title: `سورة ${n || ''}${it.a && !it.bism ? `، الآية ${arNum(it.a)}` : ''}`, sub: getReciter().name, on } : { title: label || 'مشكاة الهدى', sub: 'مشكاة الهدى', on }, KEYS);
}
audio.addEventListener('playing', () => { clearTimeout(quiet); tell(true); });
// بين آية وأخرى توقف قصير لا يُعدّ إيقافاً
audio.addEventListener('pause', () => { clearTimeout(quiet); quiet = setTimeout(() => { if (audio.paused && queue[qi] && !$('#player')?.hidden) tell(false); }, 900); });

/** تشغيل ملف صوتي خارجي واحد (متون، أذكار…) */
export function playUrl(url, label_ = '') {
  opts.mode = 'surah'; label = label_;
  queue = [{ s: 0, a: 0, url }]; qi = 0;
  audio.src = url;
  audio.play().catch(failed);
  show();
  const now = $('#plNow'); if (now) now.textContent = label_;
}
export { audio };
export const _audio = audio; // يُستخدم في الاختبارات الآلية فقط
