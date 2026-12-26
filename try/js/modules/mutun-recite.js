// =====================================================================
//  تسميع المتون: يُخفى النص، وتقرأ من حفظك، فتنكشف الكلمات التي أصبت فيها
//  وتُعلَّم الأخطاء بالأحمر. وحيث لا يدعم المتصفح التعرّف على الصوت يوجد
//  «التسميع الذاتي»: تكشف بنفسك وتحكم على كل بيت.
// =====================================================================
import { store, $, $$, esc, arNum, toast } from '../core/util.js';
import { icon } from '../core/icons.js';
import { creditPlan } from './mutun-plan.js';
import { SR, createReciter, tick, unlockAudio } from '../core/recite.js';

const LET = /[\u0621-\u064A]/;
export function mountRecite(box, m, { sec = 0, from: from0 = 0, n: n0 = 0, onExit }) {
  const poem = m.kind === 'poem', ones = poem ? 'أبيات' : 'فقرات';
  const items = []; m.sections.forEach((s, si) => (s.verses || s.paras).forEach(v => items.push({ si, i: items.length + 1, parts: Array.isArray(v) ? v : [v] })));
  const st = Object.assign({ n: poem ? 10 : 3, mode: SR ? 'voice' : 'self', easy: true }, store.get('matnRec', {}));
  if (!SR) st.mode = 'self';
  if (n0) st.n = n0;
  const first = items.find(x => x.si === sec) || items[0];
  let from = from0 || first.i, rec = null, words = [], state = null, lastSay = 0, hintT = null;

  box.innerHTML = `<div class="card rc">
    <div class="rc-set">
      <label>الباب<select id="rcSec">${m.sections.map((s, i) => `<option value="${i}" ${i === sec ? 'selected' : ''}>${esc(s.title)}</option>`).join('')}</select></label>
      <label>من ${poem ? 'البيت' : 'الفقرة'}<input type="text" data-num autocomplete="off" id="rcFrom" min="1" max="${items.length}" value="${from}" inputmode="numeric"></label>
      <label>عدد ال${ones}<select id="rcN">${[...new Set([1, 3, 5, 10, 15, 20, 30, st.n])].sort((a, b) => a - b).map(x => `<option value="${x}" ${x === st.n ? 'selected' : ''}>${arNum(x)}</option>`).join('')}</select></label>
    </div>
    <div class="seg rc-mode"><button data-m="voice" ${SR ? '' : 'disabled'}>${icon('mic')}بصوتي</button><button data-m="self">${icon('eye')}تسميع ذاتي</button></div>
    <p class="small muted" id="rcNote"></p>
    <div class="rc-text" id="rcText"></div>
    <div class="rc-live" id="rcLive" aria-live="polite"></div>
    <div class="rc-ctl" id="rcCtl"></div>
    <div id="rcRes"></div>
  </div>`;
  const range = () => items.slice(from - 1, from - 1 + st.n);
  const save = () => store.set('matnRec', st);

  function build() {
    rec?.stop(); rec = null; clearTimeout(hintT); state = { marks: [], ptr: 0, errs: new Set(), hints: new Set(), done: false, open: 0, bad: new Set() };
    words = []; $('#rcRes', box).innerHTML = ''; $('#rcLive', box).textContent = '';
    $('#rcFrom', box).value = from; $('#rcSec', box).value = items[from - 1].si;
    $$('.rc-mode button', box).forEach(b => b.classList.toggle('on', b.dataset.m === st.mode));
    $('#rcNote', box).textContent = st.mode === 'voice' ? 'اضغط «ابدأ» ثم اقرأ من حفظك بصوت واضح؛ تنكشف الكلمات التي أصبت فيها.' : SR ? 'اقرأ من حفظك، ثم اكشف واحكم على نفسك.' : 'متصفحك لا يدعم التعرّف على الصوت (على الآيفون استخدم Safari وفعّل Siri). اقرأ من حفظك، ثم اكشف واحكم على نفسك.';
    $('#rcText', box).innerHTML = range().map(it => `<div class="rc-v ${poem ? 'poem' : ''}" data-i="${it.i}"><span class="n">${arNum(it.i)}</span>${it.parts.map(p => `<span class="rc-h">${p.split(/\s+/).filter(Boolean).map(w => { if (!LET.test(w)) return `<i class="p">${esc(w)}</i>`; words.push({ w, i: it.i }); return `<b data-w="${words.length - 1}">${esc(w)}</b>`; }).join(' ')}</span>`).join('')}</div>`).join('');
    ctl();
  }
  const W = (i) => box.querySelector(`[data-w="${i}"]`);
  function ctl() {
    const on = rec?.listening;
    $('#rcCtl', box).innerHTML = st.mode === 'voice'
      ? `<button class="btn primary rcx-mic ${on ? 'on' : ''}" data-a="mic">${icon(on ? 'pause' : 'mic')}<span>${on ? 'إيقاف' : state.ptr ? 'متابعة' : 'ابدأ'}</span></button><button class="btn" data-a="hint" ${on || state.ptr ? '' : 'disabled'}>${icon('eye')}<span>ذكّرني بكلمة</span></button><button class="btn" data-a="finish" ${state.ptr ? '' : 'disabled'}>${icon('check')}<span>النتيجة</span></button><button class="btn ghost" data-a="again">${icon('refresh')}<span>من جديد</span></button>`
      : state.open < range().length ? `<button class="btn primary" data-a="open">${icon('eye')}<span>اكشف ${poem ? 'البيت' : 'الفقرة'} ${arNum(from + state.open)}</span></button><button class="btn" data-a="word">${icon('next')}<span>كلمة واحدة</span></button>` : '';
  }
  function paint() {
    words.forEach((_, i) => { const el = W(i); if (!el) return; el.className = state.hints.has(i) ? 'hint' : state.errs.has(i) ? 'bad' : state.marks[i] === 1 ? 'ok' : i === state.ptr ? 'next' : ''; });
    const el = W(Math.min(state.ptr, words.length - 1)); const r = el?.getBoundingClientRect();
    if (r && (r.bottom > innerHeight - 200 || r.top < 120)) el.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }
  function startVoice() {
    unlockAudio();
    if (!rec) rec = createReciter(words.map(x => x.w), {
      loose: st.easy ? 1 : 0,
      onUpdate: ({ marks, ptr, errors, interim }) => {
        state.marks = marks; if (ptr > state.ptr) { state.ptr = ptr; lastSay = Date.now(); }
        errors.forEach(e => state.errs.add(e)); $('#rcLive', box).textContent = interim ? `أسمع: ${interim}` : ''; paint();
      },
      onNewError: () => tick(),
      onDone: () => finish(),
      onState: (l, msg) => { $('#rcLive', box).textContent = msg || ''; ctl(); },
    });
    lastSay = Date.now(); rec.start(); ctl();
  }
  function finish() {
    if (state.done) return; state.done = true; rec?.stop();
    const byV = new Map(range().map(it => [it.i, 0]));
    if (st.mode === 'voice') { words.forEach((w, i) => { if (state.errs.has(i) || state.hints.has(i) || i >= state.ptr) byV.set(w.i, byV.get(w.i) + 1); }); words.forEach((_, i) => { const el = W(i); if (el && !el.className) el.className = i >= state.ptr ? 'miss' : 'ok'; }); }
    else state.bad.forEach(i => byV.set(i, 1));
    const wrong = [...byV].filter(([, e]) => e).map(([i]) => i), total = st.mode === 'voice' ? words.length : byV.size, bad = [...byV.values()].reduce((a, b) => a + b, 0), pct = Math.max(0, Math.round((total - bad) / total * 100));
    const best = store.get('matnBest:' + m.id, {}); best._n = items.length + 1; byV.forEach((e, i) => { if (!e) best[i] = 1; }); store.set('matnBest:' + m.id, best);
    if (pct >= 80 && creditPlan(m.id, from, Math.min(items.length, from + st.n - 1))) toast('حُسب لك ورد الحفظ اليوم');
    const next = from + st.n;
    $('#rcRes', box).innerHTML = `<div class="rc-res"><div class="rc-pct" style="--p:${pct}"><b>${arNum(pct)}٪</b></div><div><strong>${pct >= 95 ? 'ما شاء الله، حفظ متقن' : pct >= 80 ? 'حفظ جيد، راجع ما احمرّ' : pct >= 50 ? 'يحتاج مراجعة' : 'أعد الحفظ ثم سمّع'}</strong>
      <p>${wrong.length ? `راجع ${poem ? 'الأبيات' : 'الفقرات'}: ${wrong.map(i => `<button class="chip sm" data-go="${i}">${arNum(i)}</button>`).join(' ')}` : 'لا أخطاء في هذا المقطع.'}</p>
      <div class="rc-ctl"><button class="btn" data-a="again">${icon('refresh')}<span>أعد التسميع</span></button>${next <= items.length ? `<button class="btn primary" data-a="nextR"><span>المقطع التالي</span>${icon('next')}</button>` : ''}</div></div></div>`;
    $('#rcRes', box).scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    if (st.mode === 'self') $('#rcCtl', box).innerHTML = '';
  }
  function reveal(all) {   // التسميع الذاتي
    const it = range()[state.open]; if (!it) return;
    const el = box.querySelector(`.rc-v[data-i="${it.i}"]`), hid = $$('b', el).filter(b => !b.className);
    (all ? hid : hid.slice(0, 1)).forEach(b => { b.className = 'ok'; });
    if (all || hid.length <= 1) { el.insertAdjacentHTML('beforeend', `<span class="rc-judge"><button class="btn sm primary" data-j="1">${icon('check')}<span>أصبت</span></button><button class="btn sm" data-j="0">${icon('x')}<span>أخطأت</span></button></span>`); $('#rcCtl', box).innerHTML = ''; el.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }
  }
  const onClick = (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.m && !b.disabled) { st.mode = b.dataset.m; save(); build(); return; }
    if (b.dataset.go) { from = +b.dataset.go; build(); return; }
    if (b.dataset.j != null) { const v = b.closest('.rc-v'); if (b.dataset.j === '0') { state.bad.add(+v.dataset.i); v.classList.add('bad'); } b.closest('.rc-judge').remove(); state.open++; if (state.open >= range().length) finish(); else ctl(); return; }
    const a = b.dataset.a;
    if (a === 'mic') { if (rec?.listening) rec.stop(); else startVoice(); ctl(); }
    if (a === 'hint' && state.ptr < words.length) { const i = state.ptr; state.hints.add(i); const el = W(i); if (el) { el.className = 'hint'; el.classList.add('show'); } toast(words[i].w); }
    if (a === 'finish') finish();
    if (a === 'again') build();
    if (a === 'nextR') { from = Math.min(items.length, from + st.n); build(); box.scrollIntoView({ behavior: 'smooth' }); }
    if (a === 'open') reveal(true);
    if (a === 'word') reveal(false);
  };
  box.addEventListener('click', onClick);
  $('#rcSec', box).onchange = (e) => { from = items.find(x => x.si === +e.target.value).i; build(); };
  $('#rcFrom', box).onchange = (e) => { from = Math.max(1, Math.min(items.length, +e.target.value || 1)); build(); };
  $('#rcN', box).onchange = (e) => { st.n = +e.target.value; save(); build(); };
  build(); void onExit; void lastSay;
  return () => { rec?.stop(); rec = null; clearTimeout(hintT); box.removeEventListener('click', onClick); box.innerHTML = ''; };
}
