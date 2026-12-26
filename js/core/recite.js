// =====================================================================
//  محرك التسميع الصوتي المشترك (اختبار الحفظ + التسميع داخل المصحف)
//  - تطبيع عربي دقيق: حذف التشكيل وعلامات الوقف والرموز، وتوحيد الألف والهمزات
//    والألف المقصورة والتاء المربوطة، وصور الرسم العثماني (الألف الخنجرية، الصلوة…).
//  - مطابقة مرنة: تكلفة أقل للحروف المتقاربة صوتياً، تسامح بطول الكلمة، دمج كلمتين،
//    وقبول «الإبدال الصوتي» حين تتأكد الكلمة التالية (فلا تُتجاهل كلمة قُرئت صحيحة).
//  - التعرّف: اختيار أفضل البدائل (maxAlternatives) لكل مقطع، وإزالة تكرار النتائج
//    التراكمية في أندرويد، والاستمرار عبر انقطاع الجلسات، وعدم فتح الميكروفون مرتين.
// =====================================================================
import { normAr } from './util.js';
import { native } from './packs.js';

export const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
/** سبب غياب التسميع بالصوت، بحسب الجهاز */
const iPhone = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
export const noSR = native() ? 'خدمة التعرّف على الصوت غير متوفرة في جوالك. ثبّت تطبيق Google أو حدّثه'
  : iPhone ? 'التسميع بالصوت على الآيفون يعمل من متصفح Safari، بعد تفعيل الإملاء من الإعدادات، ثم عام، ثم لوحة المفاتيح' : 'متصفحك لا يدعم التعرّف على الكلام. استخدم Chrome أو Edge';

// ---------- التطبيع ----------
const STOP_MARKS = /[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u08D3-\u08FF\u0640]/g;
export const normWord = (w) => normAr(String(w).replace(STOP_MARKS, '')).replace(/[ءآ]/g, '').replace(/\s+/g, '');
export const normText = (txt) => normAr(String(txt)).split(' ').map(w => w.replace(/[ءآ]/g, '')).filter(Boolean);

const NEAR = ['سصث', 'زذظ', 'ضظد', 'تط', 'هحة', 'اعءأإآ', 'قكغ', 'يى'].map(x => new Set(x));
const subCost = (x, y) => x === y ? 0 : NEAR.some(g => g.has(x) && g.has(y)) ? 0.5 : 1;
// حذف/زيادة حروف المد (ا و ي) أخف: التعرّف الصوتي يختلف فيها كثيراً («الرحمان/الرحمن»، «ملك/مالك»)
const indel = (c) => 'اوي'.includes(c) ? 0.5 : 1;
export function lev(a, b) {
  if (Math.abs(a.length - b.length) > 4) return 9;
  const d = [[0]];
  for (let i = 1; i <= a.length; i++) d[i] = [d[i - 1][0] + indel(a[i - 1])];
  for (let j = 1; j <= b.length; j++) d[0][j] = d[0][j - 1] + indel(b[j - 1]);
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++)
    d[i][j] = Math.min(d[i - 1][j] + indel(a[i - 1]), d[i][j - 1] + indel(b[j - 1]), d[i - 1][j - 1] + subCost(a[i - 1], b[j - 1]));
  return d[a.length][b.length];
}
const RASM = [[/صلوه/g, 'صلاه'], [/زكوه/g, 'زكاه'], [/حيوه/g, 'حياه'], [/نجوه/g, 'نجاه'], [/مشكوه/g, 'مشكاه'], [/منوه/g, 'مناه'], [/غدوه/g, 'غداه'], [/ربوا/g, 'ربا']];
/** الصور المقبولة للكلمة العثمانية */
export function forms(uthWord) {
  const base = String(uthWord).replace(/\u06E5|\u06E6/g, '');
  const out = new Set();
  for (const v of [base, base.replace(/\u0670/g, 'ا')]) {
    const n = normWord(v); out.add(n);
    let m = n; for (const [re, to] of RASM) m = m.replace(re, to); out.add(m);
    out.add(n.replace(/اا/g, 'ا'));
    out.add(n.replace(/^((?:و|ف|ب|ك)?)ال(?!ل)/, '$1الل')); // «ٱلَّيۡل/ٱلَّٰتِي» تُكتب بلام واحدة وتُقرأ «الليل/اللاتي»
    out.add(n + 'ا');                                      // «فَآءُو» ← «فاءوا»
    out.add(n.replace(/^((?:و|ف)?)س(?=ل)/, '$1اسا'));       // «وَسۡـَٔلُواْ» ← «واسألوا»
  }
  return [...out].filter(Boolean);
}
const strip = (w) => w.replace(/^(و|ف)(?=...)/, '').replace(/^(ب|ل|ك)(?=ال..)/, '').replace(/^ال(?=..)/, '').replace(/^لل(?=..)/, '');
// التسامح: فرق صوتي/مدّي خفيف في الكلمات القصيرة، وحرف كامل في الطويلة فقط (حتى لا تُقبل «عليم» مكان «حليم»)
const tol = (len) => len >= 9 ? 1.5 : len >= 7 ? 1 : len >= 2 ? 0.5 : 0;
export function same(h, fs, loose = 0) {
  for (const f of fs) {
    if (h === f) return true;
    const a = strip(h), b = strip(f);
    if (a === b) return true;
    if (lev(a, b) <= tol(Math.min(a.length, b.length)) + (loose && Math.min(a.length, b.length) >= 4 ? loose : 0)) return true;
  }
  return false;
}

/**
 * مطابقة الكلمات المسموعة بالمتوقعة بالترتيب.
 * @returns {{marks: (1|-1|undefined)[], ptr: number}}
 * - الكلمات الزائدة/المكررة تُهمل.
 * - التجاوز يُحسب خطأ فقط إذا تأكّد بما بعده (strict).
 * - الإبدال: كلمة مسموعة لا تطابق تليها كلمة تطابق المتوقعة التالية ⇒ خطأ في الكلمة.
 * - الفروق الصوتية الخفيفة التي يقع فيها التعرّف (س/ص، ض/د، المد) مقبولة عبر same().
 */
export function align(exp, heard, strict = true, loose = 0) {
  let p = 0, hi = 0; const marks = [];
  const at = (h, i) => i < exp.length && same(h, exp[i], loose);
  while (hi < heard.length && p < exp.length) {
    const h = heard[hi], h2 = heard[hi + 1] ? h + heard[hi + 1] : null;
    if (at(h, p)) { marks[p++] = 1; hi++; continue; }
    if (h2 && at(h2, p)) { marks[p++] = 1; hi += 2; continue; }
    if (p + 1 < exp.length && exp[p].some(a => exp[p + 1].some(b => same(h, [a + b], loose)))) { marks[p++] = 1; marks[p++] = 1; hi++; continue; }
    const nxt = heard[hi + 1];
    // إبدال كلمة واحدة: الكلمة التالية تطابق ما بعدها ⇒ هذه الكلمة أُبدلت (خطأ)
    if (nxt && at(nxt, p + 1)) { marks[p] = -1; p++; hi++; continue; }
    // آخر كلمة في المقطع قُرئت بغيرها
    if (!nxt && strict && p === exp.length - 1 && hi === heard.length - 1 && h.length > 1) { marks[p] = -1; p++; hi++; continue; }
    // تجاوز كلمة أو أكثر (حتى ٣)
    let jumped = false;
    for (let k = 1; k <= 3 && p + k < exp.length; k++) {
      if (!at(h, p + k)) continue;
      const last = p + k === exp.length - 1;
      const confirmed = last || (nxt && (at(nxt, p + k + 1) || (heard[hi + 2] && at(nxt + heard[hi + 2], p + k + 1))));
      if (confirmed || (!strict && !nxt)) { for (let j = p; j < p + k; j++) marks[j] = -1; marks[p + k] = 1; p += k + 1; hi++; jumped = true; break; }
    }
    if (!jumped) hi++;
  }
  return { marks, ptr: p };
}

// ---------- صوت «طق» عند الخطأ ----------
let actx = null;
export function unlockAudio() { try { actx = actx || new (window.AudioContext || window.webkitAudioContext)(); actx.resume?.(); } catch {} }
export function tick() {
  try {
    unlockAudio(); if (!actx) return;
    const t0 = actx.currentTime, o = actx.createOscillator(), g = actx.createGain();
    o.type = 'square';
    o.frequency.setValueAtTime(1500, t0); o.frequency.exponentialRampToValueAtTime(500, t0 + .05);
    g.gain.setValueAtTime(.0001, t0); g.gain.exponentialRampToValueAtTime(.4, t0 + .004); g.gain.exponentialRampToValueAtTime(.0001, t0 + .07);
    o.connect(g).connect(actx.destination); o.start(t0); o.stop(t0 + .08);
  } catch {}
  try { navigator.vibrate?.(40); } catch {}
}

/**
 * مستمع تسميع لنص محدد.
 * @param {string[]} words كلمات النص العثماني بالترتيب
 * @param {object} cb { onUpdate({marks, ptr, errors:Set, interim}), onNewError(i), onDone(), onState(listening, msg) }
 */
export function createReciter(words, cb = {}) {
  const exp = words.map(forms);
  const errors = new Set();
  let recog = null, listening = false, sessions = [], curFinal = '', lastPtr = 0, doneFired = false;
  const bestAlt = (res, contextWords) => {
    // اختيار البديل الذي يحوي أكثر كلمات متوقعة قرب الموضع الحالي
    let best = res[0].transcript, score = -1;
    const win = new Set(exp.slice(Math.max(0, lastPtr - 2), lastPtr + 40).flat().map(strip));
    for (let k = 0; k < res.length; k++) {
      const ws = normText(res[k].transcript); let s = 0;
      for (const w of ws) if (win.has(strip(w)) || [...win].some(f => lev(strip(w), f) <= 1 && f.length > 3)) s++;
      s += (res[k].confidence || 0) * .5;
      if (s > score) { score = s; best = res[k].transcript; }
    }
    void contextWords; return best;
  };
  function update(interim) {
    const finalText = [...sessions, curFinal].join(' ');
    const fin = align(exp, normText(finalText), true, cb.loose);
    const all = align(exp, normText(finalText + ' ' + interim), false, cb.loose);
    fin.marks.forEach((m, i) => { if (m === -1 && !errors.has(i)) { errors.add(i); cb.onNewError?.(i); } });
    const marks = [];
    for (let i = 0; i < exp.length; i++) marks[i] = errors.has(i) ? -1 : (all.marks[i] === 1 || fin.marks[i] === 1 ? 1 : undefined);
    lastPtr = Math.max(lastPtr, fin.ptr, all.ptr);
    cb.onUpdate?.({ marks, ptr: lastPtr, errors, interim });
    if (!doneFired && (fin.ptr >= exp.length || (all.ptr >= exp.length && !interim.trim()))) { doneFired = true; stop(); cb.onDone?.(); }
  }
  function begin() {
    recog = new SR();
    recog.lang = 'ar-SA'; recog.continuous = true; recog.interimResults = true; recog.maxAlternatives = 5;
    recog.onresult = (e) => {
      const finals = []; let interim = '';
      for (let i = 0; i < e.results.length; i++) {
        const r = e.results[i];
        const tr = (r.isFinal ? bestAlt(r) : r[0].transcript).trim();
        if (r.isFinal) finals.push(tr); else interim += ' ' + tr;
      }
      // أندرويد: النتيجة النهائية قد تكون تراكمية (تحوي ما قبلها) — نُبقي الأطول
      const ded = [];
      for (const f of finals) { const l = ded[ded.length - 1]; const nf = normAr(f), nl = l && normAr(l); if (l && nf.startsWith(nl)) ded[ded.length - 1] = f; else if (!l || !nl.startsWith(nf)) ded.push(f); }
      curFinal = ded.join(' ');
      const lastF = ded[ded.length - 1];
      if (lastF && normAr(interim).startsWith(normAr(lastF))) interim = interim.trim().slice(lastF.length);
      update(interim);
    };
    recog.onerror = (e) => {
      if (e.error === 'not-allowed' || e.error === 'service-not-allowed') { stop(); cb.onState?.(false, (native() || iPhone) && e.error !== 'not-allowed' ? noSR : `اسمح بالوصول إلى الميكروفون من إعدادات ${native() ? 'الجوال' : 'المتصفح'}`); }
      else if (e.error === 'network') cb.onState?.(listening, 'التعرّف على الكلام يحتاج اتصالاً بالإنترنت');
    };
    recog.onend = () => {
      if (curFinal) { sessions.push(curFinal); curFinal = ''; }
      if (listening) setTimeout(() => { if (listening) try { begin(); } catch {} }, 150); // المتصفح ينهي الجلسة بعد الصمت؛ نستأنف
    };
    try { recog.start(); } catch {}
  }
  function start() {
    if (!SR) return false;
    unlockAudio();
    listening = true; doneFired = false;
    cb.onState?.(true, 'أستمع… اتلُ الآن');
    begin();
    return true;
  }
  function stop() {
    if (!listening) return;
    listening = false;
    try { recog?.stop(); } catch {}
    cb.onState?.(false, 'توقف الاستماع');
  }
  function reset() { sessions = []; curFinal = ''; lastPtr = 0; errors.clear(); doneFired = false; }
  return { start, stop, reset, get listening() { return listening; }, errors, exp, align: (txt) => align(exp, normText(txt), true, cb.loose) };
}
