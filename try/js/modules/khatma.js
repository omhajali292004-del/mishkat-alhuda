// =====================================================================
//  مخطط وعدّاد الختمة اليومي — ورد التلاوة + جدول المراجعة للحفاظ
// =====================================================================
import { uiLoc } from '../core/i18n.js';
import { tr } from '../core/tr.js';
import { Q, store, $, $$, esc, arNum, todayKey, toast, SURAHS } from '../core/util.js';
import { t } from '../core/i18n.js';
import { icon } from '../core/icons.js';

const PRESETS = [[30, 'شهر', 'جزء كل يوم'], [60, 'شهران', 'نصف جزء كل يوم'], [15, '١٥ يوماً', 'جزآن كل يوم'], [10, '١٠ أيام', 'ثلاثة أجزاء كل يوم'], [7, 'أسبوع', 'تحزيب السلف'], [120, 'أربعة أشهر', 'خمس صفحات كل يوم']];
const PRAY = ['الفجر', 'الظهر', 'العصر', 'المغرب', 'العشاء'];
const dayDiff = (a, b) => Math.round((new Date(b + 'T12:00') - new Date(a + 'T12:00')) / 86400000);
const pagesN = (n) => n === 1 ? 'صفحة' : n === 2 ? 'صفحتان' : `${arNum(n)} ${n <= 10 ? 'صفحات' : 'صفحة'}`;
const span = (a, b) => a === b ? `ص ${arNum(a)}` : `ص ${arNum(a)} إلى ${arNum(b)}`;

function schedule(plan) {
  const per = (plan.end - plan.start + 1) / plan.days;
  return Array.from({ length: plan.days }, (_, i) => {
    const from = plan.start + Math.round(i * per), to = Math.min(plan.end, plan.start + Math.round((i + 1) * per) - 1);
    return { from, to: Math.max(from, to) };
  });
}
// الصفحات المقروءة: من الأيام المنجزة، وممّا قُرئ قبل إعادة التوزيع
function readPages(plan, sch = schedule(plan)) {
  const S = new Set(); if (plan.base) for (let i = plan.base[0]; i <= plan.base[1]; i++) S.add(i);
  sch.forEach((d, i) => { if (plan.done[i]) for (let k = d.from; k <= d.to; k++) S.add(k); }); return S;
}
const totalOf = (p) => p.end - (p.base ? p.base[0] : p.start) + 1;

export function summary() {
  const p = store.get('khatma');
  if (!p) return null; // لا تُعرض بطاقة الختمة في الرئيسية إن لم توجد ختمة جارية
  const idx = Math.min(p.days - 1, Math.max(0, dayDiff(p.date, todayKey()))), s = schedule(p)[idx];
  return { title: `${arNum(Math.round(readPages(p).size / totalOf(p) * 100))}%`, sub: `ورد اليوم: ص ${arNum(s.from)}–${arNum(s.to)}` };
}
/** ورد الختمة لليوم: يستعمله المصحف والرئيسية */
export function wirdToday() { const p = store.get('khatma'); if (!p) return null; const i = Math.min(p.days - 1, Math.max(0, dayDiff(p.date, todayKey()))), s = schedule(p)[i]; return { i, from: s.from, to: s.to, done: !!p.done[i], pct: Math.min(100, Math.round(readPages(p).size / totalOf(p) * 100)) }; }
/** أوراد الأيام القادمة لتنبيهات الجوال: { days: { '2026-12-23': [من، إلى] }, done } */
export function wirdAhead(n) { const p = store.get('khatma'), days = {}; if (!p) return { days, done: false }; const S = schedule(p), i0 = dayDiff(p.date, todayKey()), x = new Date(); x.setHours(12, 0, 0, 0); for (let k = 0; k < n; k++) { const d = S[i0 + k]; if (d && !p.done[i0 + k]) days[todayKey(x)] = [d.from, d.to]; x.setDate(x.getDate() + 1); } return { days, done: !!p.done[i0] }; }
export function markWird(i) { const p = store.get('khatma'); if (p) { p.done[i] = Date.now(); store.set('khatma', p); } }
const ring = (pct, inner) => `<div class="kh-ring" role="img" aria-label="${arNum(pct)}٪"><svg viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="52"/><circle class="v" cx="60" cy="60" r="52" pathLength="100" stroke-dasharray="${pct} 100"/></svg><div>${inner}</div></div>`;

export async function mount(view) {
  const [meta, pages] = await Promise.all([Q.meta(), Q.pages()]);
  const surahOfPage = (pg) => { const w = pages[pg - 1].l.flatMap(l => l[1]).find(x => x[0] === 0); return SURAHS[w[2] - 1]; };
  const surahEnd = (pg) => { const L = pages[pg - 1].l.flatMap(l => l[1]).filter(x => x[0] === 0); return SURAHS[L[L.length - 1][2] - 1]; };
  const juzPg = (j) => [meta.juz[j - 1][2], j === 30 ? 604 : meta.juz[j][2] - 1];
  let plan = store.get('khatma'), tab = 'plan', openDay = null;
  let rev = store.get('review', { newPerDay: 1, reviewJuz: 1, memorizedTo: 30, dir: 'fromNas', log: {} });

  function render() {
    view.innerHTML = `
    <div class="page-head"><h1>${esc(t('khatma'))}</h1><p>ورد كل يوم، وخريطة ختمتك، ومراجعة محفوظك</p></div>
    <nav class="mt-tabs" id="kT"><a href="#khatma" data-t="plan">الختمة</a><a href="#khatma" data-t="rev">المراجعة</a><a href="#khatma" data-t="bm">العلامات</a></nav>
    <div id="kBody"></div>`;
    $('#kT').onclick = (e) => { const a = e.target.closest('[data-t]'); if (!a) return; e.preventDefault(); tab = a.dataset.t; go(); };
    go();
  }
  const go = () => { $$('#kT a').forEach(a => a.classList.toggle('on', a.dataset.t === tab)); ({ plan: renderPlan, rev: renderRev, bm: renderBm })[tab](); };

  function renderNew(box) {
    box.innerHTML = `<h2 class="mt-h">في كم تختم؟</h2>
      <div class="kh-pre">${PRESETS.map(([d, a, b]) => `<button data-d="${d}"><b>${a}</b><small>${b}</small></button>`).join('')}</div>
      <details class="card kh-cus"><summary>مدة أو صفحات أخرى</summary><div class="grid">
          <label class="field">عدد الأيام<input type="text" data-num autocomplete="off" id="kDays" min="1" max="365" value="30" inputmode="numeric"></label>
          <label class="field">من صفحة<input type="text" data-num autocomplete="off" id="kFrom" min="1" max="604" value="1" inputmode="numeric"></label>
          <label class="field">إلى صفحة<input type="text" data-num autocomplete="off" id="kTo" min="1" max="604" value="604" inputmode="numeric"></label>
          <label class="field">تاريخ البدء<input type="date" id="kDate" value="${todayKey()}"></label></div>
        <p class="muted" id="kPreview"></p><button class="btn primary" id="kStart">ابدأ الختمة</button></details>
      <p class="small muted">عن عبد الله بن عمرو رضي الله عنهما أن النبي ﷺ قال له: «اقرأ القرآن في كل شهر»، ثم رخّص له فيما هو أسرع من ذلك (متفق عليه).</p>`;
    const start = (days, a = 1, b = 604, date = todayKey()) => { if (b < a) return toast('نطاق الصفحات غير صحيح'); plan = { days: Math.max(1, Math.min(days, b - a + 1)), start: a, end: b, date, done: {} }; store.set('khatma', plan); renderPlan(); scrollTo(0, 0); };
    const prev = () => { const d = +$('#kDays').value || 30, n = +$('#kTo').value - +$('#kFrom').value + 1; $('#kPreview').textContent = `نحو ${pagesN(Math.max(1, Math.round(n / d)))} كل يوم.`; };
    ['#kDays', '#kFrom', '#kTo'].forEach(x => { $(x).oninput = prev; }); prev();
    $('.kh-pre').onclick = (e) => { const b = e.target.closest('[data-d]'); if (b) start(+b.dataset.d); };
    $('#kStart').onclick = () => start(+$('#kDays').value || 30, +$('#kFrom').value || 1, +$('#kTo').value || 604, $('#kDate').value || todayKey());
  }

  function renderPlan() {
    const box = $('#kBody'); if (!plan) return renderNew(box);
    const sch = schedule(plan), raw = dayDiff(plan.date, todayKey()), today = Math.max(0, Math.min(plan.days - 1, raw)), over = raw >= plan.days, R = readPages(plan, sch), tot = totalOf(plan), pct = Math.min(100, Math.round(R.size / tot * 100)), fin = R.size >= tot;
    const missed = sch.map((d, i) => i).filter(i => i < Math.min(raw, plan.days) && !plan.done[i]);
    let streak = 0; for (let i = plan.done[today] ? today : today - 1; i >= 0 && plan.done[i]; i--) streak++;
    const k = openDay ?? today, d = sch[k], isT = k === today, dt = (i) => { const x = new Date(plan.date + 'T12:00'); x.setDate(x.getDate() + i); return x; }, fmt = (x, o) => x.toLocaleDateString(uiLoc('ar-SA-u-ca-islamic-umalqura'), o || { weekday: 'long', day: 'numeric', month: 'long' });
    const n = d.to - d.from + 1, parts = n >= 5 ? PRAY.map((p, i) => [p, d.from + Math.round(i * n / 5), d.from + Math.round((i + 1) * n / 5) - 1]) : null, sA = surahOfPage(d.from), sB = surahEnd(d.to);
    box.innerHTML = `
      <section class="kh-hero">
        ${ring(pct, `<b>${arNum(pct)}٪</b><small>${arNum(R.size)} من ${arNum(tot)} صفحة</small>`)}
        <div class="kh-now"><small>${fin ? 'الحمد لله' : isT ? (over ? 'انتهت المدة وبقي لك' : 'ورد اليوم') : fmt(dt(k))}</small><h2>${fin ? 'أتممت الختمة' : span(d.from, d.to)}</h2><p>${fin ? 'اللهم تقبّل، واجعله حجة لنا.' : sA === sB ? `سورة ${esc(sA)}` : `من ${esc(sA)} إلى ${esc(sB)}`}</p></div>
        ${fin ? `<div class="kh-act"><button class="btn primary" id="kNew">ابدأ ختمة جديدة</button></div>` : `<div class="kh-act"><a class="btn gold" href="#mushaf-p${d.from}">${icon('mushaf')}<span>اقرأ الآن</span></a><button class="btn line ${plan.done[k] ? 'ok' : ''}" data-done="${k}">${icon('check')}<span>${plan.done[k] ? 'تمّ' : 'أتممته'}</span></button></div>`}
      </section>
      ${!isT ? `<p class="mr-c"><button class="mr-lnk" id="kBack">عد إلى ورد اليوم</button></p>` : ''}
      ${missed.length && !fin ? `<div class="kh-late"><span><b>فاتك ${missed.length === 1 ? 'ورد واحد' : missed.length === 2 ? 'وردان' : `${arNum(missed.length)} ${missed.length <= 10 ? 'أوراد' : 'ورداً'}`}</b><small>نوزّع ما بقي على الأيام القادمة فلا يثقل عليك.</small></span><button class="btn primary sm" id="kRe">أعد التوزيع</button></div>` : ''}
      <div class="mr-stats kh-st"><div><b>${arNum(streak)}</b><small>أيام متتابعة</small></div><div><b>${arNum(Math.max(0, plan.days - 1 - raw))}</b><small>أيام باقية</small></div><div><b class="sm">${esc(fmt(dt(plan.days - 1), { day: 'numeric', month: 'long' }))}</b><small>يوم الختم</small></div></div>
      ${parts && !fin ? `<h2 class="mt-h">قسّمه على صلواتك</h2><div class="kh-pr">${parts.map(([p, a, b]) => `<a href="#mushaf-p${a}"><b>${p}</b><small>${arNum(a)}${b > a ? `–${arNum(b)}` : ''}</small></a>`).join('')}</div>` : ''}
      <h2 class="mt-h">خريطة الختمة</h2><p class="muted small kh-hint">ثلاثون جزءاً، يمتلئ كل محراب بما قرأت منه.</p>
      <div class="kh-map">${Array.from({ length: 30 }, (_, j) => { const [a, b] = juzPg(j + 1); let c = 0; for (let x = a; x <= b; x++) if (R.has(x)) c++; const f = Math.round(c / (b - a + 1) * 100), cur = d.from <= b && d.to >= a; return `<a href="#mushaf-p${a}" class="${f >= 100 ? 'full' : ''} ${cur ? 'cur' : ''}" style="--f:${f}%" aria-label="الجزء ${arNum(j + 1)}، ${arNum(f)}٪"><b>${arNum(j + 1)}</b></a>`; }).join('')}</div>
      <h2 class="mt-h">أيام الختمة</h2>
      <div class="kh-days">${sch.map((x, i) => `<button data-day="${i}" class="${plan.done[i] ? 'ok' : i < raw ? 'miss' : ''} ${i === today && !over ? 'now' : ''} ${i === k ? 'sel' : ''}" aria-label="اليوم ${arNum(i + 1)}، ${span(x.from, x.to)}">${arNum(i + 1)}</button>`).join('')}</div>
      <p class="kh-leg small"><i class="ok"></i>تمّ <i class="now"></i>اليوم <i class="miss"></i>فات</p>
      ${fin ? '' : '<p class="mr-c"><button class="mr-lnk" id="kNew">ختمة جديدة بدل هذه</button></p>'}`;
    box.onclick = (e) => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.done) { const i = +b.dataset.done; plan.done[i] ? delete plan.done[i] : (plan.done[i] = Date.now()); store.set('khatma', plan); navigator.vibrate?.(15); if (readPages(plan).size >= tot) toast('أتممت الختمة. اللهم تقبّل'); renderPlan(); }
      else if (b.dataset.day) { openDay = +b.dataset.day === today ? null : +b.dataset.day; renderPlan(); scrollTo({ top: 0, behavior: 'smooth' }); }
      else if (b.id === 'kBack') { openDay = null; renderPlan(); }
      else if (b.id === 'kRe') { const f = sch[missed[0]].from, left = Math.max(1, plan.days - Math.max(0, raw)); plan = { days: Math.min(left, plan.end - f + 1), start: f, end: plan.end, date: todayKey(), done: {}, base: f > (plan.base ? plan.base[0] : plan.start) ? [plan.base ? plan.base[0] : plan.start, f - 1] : null }; openDay = null; store.set('khatma', plan); toast('وُزّع ما بقي على أيامك'); renderPlan(); scrollTo(0, 0); }
      else if (b.id === 'kNew') { if (fin || confirm(tr('تُحذف الختمة الحالية وتبدأ من جديد. هل أنت متأكد؟'))) { plan = null; openDay = null; store.del('khatma'); renderPlan(); scrollTo(0, 0); } }
    };
  }

  function renderRev() {
    const box = $('#kBody'); box.onclick = null; const day = todayKey();
    // تقسيم المحفوظ إلى أجزاء، ومراجعة عدد من الأجزاء يومياً بالتناوب
    const L = rev.dir === 'fromNas' ? Array.from({ length: rev.memorizedTo }, (_, i) => 30 - i) : Array.from({ length: rev.memorizedTo }, (_, i) => i + 1);
    const cycle = Math.max(1, Math.ceil(L.length / rev.reviewJuz)), idx = Math.floor(new Date(day + 'T12:00') / 86400000) % cycle, todays = L.slice(idx * rev.reviewJuz, idx * rev.reviewJuz + rev.reviewJuz);
    const wk = [...Array(14)].map((_, i) => { const x = new Date(); x.setDate(x.getDate() - 13 + i); return x; }), on = !!rev.log[day];
    const step = (k, label, v, a, b) => `<div class="pl-step"><span>${label}</span><button type="button" class="btn sm" data-k="${k}" data-s="-1" aria-label="أقل" ${v <= a ? 'disabled' : ''}>${icon('minus')}</button><b>${arNum(v)}</b><button type="button" class="btn sm" data-k="${k}" data-s="1" aria-label="أكثر" ${v >= b ? 'disabled' : ''}>${icon('plus')}</button></div>`;
    box.innerHTML = `
      <section class="kh-hero rev"><div class="kh-now"><small>مراجعة اليوم</small><h2>${todays.map(j => `الجزء ${arNum(j)}`).join('، ')}</h2><p>تدور على محفوظك كله كل ${arNum(cycle)} ${cycle > 2 && cycle < 11 ? 'أيام' : 'يوماً'}</p></div>
        <div class="kh-act"><a class="btn gold" href="#mushaf-p${meta.juz[todays[0] - 1][2]}">${icon('mushaf')}<span>راجع</span></a><button class="btn line ${on ? 'ok' : ''}" id="rDone">${icon('check')}<span>${on ? 'تمّت' : 'أتممتها'}</span></button></div></section>
      <p class="mr-c"><a class="mr-lnk" href="#test">اختبر نفسك فيها</a></p>
      <h2 class="mt-h">آخر أسبوعين</h2><div class="mr-cal">${wk.map(x => `<i class="${rev.log[todayKey(x)] ? 'ok' : ''} ${todayKey(x) === day ? 'now' : ''}">${arNum(x.getDate())}</i>`).join('')}</div>
      <h2 class="mt-h">محفوظك</h2><div class="kh-map">${Array.from({ length: 30 }, (_, j) => `<button type="button" disabled class="${L.includes(j + 1) ? 'full' : ''} ${todays.includes(j + 1) ? 'cur' : ''}" style="--f:0%"><b>${arNum(j + 1)}</b></button>`).join('')}</div>
      <section class="card kh-set">${step('memorizedTo', 'الأجزاء المحفوظة', rev.memorizedTo, 1, 30)}${step('reviewJuz', 'أجزاء المراجعة كل يوم', rev.reviewJuz, 1, 10)}
        <div class="seg"><button data-dir="fromNas" class="${rev.dir === 'fromNas' ? 'on' : ''}">حفظت من الناس</button><button data-dir="fromBaqara" class="${rev.dir !== 'fromNas' ? 'on' : ''}">حفظت من البقرة</button></div></section>`;
    box.onclick = (e) => { const b = e.target.closest('button'); if (!b) return; const y = scrollY;
      if (b.dataset.k) rev[b.dataset.k] = Math.max(1, Math.min(b.dataset.k === 'reviewJuz' ? 10 : 30, rev[b.dataset.k] + +b.dataset.s)); else if (b.dataset.dir) rev.dir = b.dataset.dir; else if (b.id === 'rDone') { rev.log[day] ? delete rev.log[day] : (rev.log[day] = 1); navigator.vibrate?.(15); } else return;
      store.set('review', rev); renderRev(); scrollTo(0, y); };
  }

  function renderBm() {
    const box = $('#kBody'), bm = store.get('bookmarks', []);
    box.innerHTML = bm.length ? `<div class="mt-grid" style="margin-top:4px">${bm.map((b, i) => `<div class="mt-row"><span class="mt-seal">${icon('bookmark')}</span><a class="mt-main" href="#mushaf-${b.s}:${b.a}"><b>${esc(SURAHS[b.s - 1])}، الآية ${arNum(b.a)}</b><small>${esc(t('page'))} ${arNum(b.page)}</small></a><button class="btn sm ghost" data-del="${i}" aria-label="حذف العلامة">${icon('trash')}</button></div>`).join('')}</div>`
      : `<div class="empty">لا علامات بعد. اضغط «علامة» عند أي آية في المصحف فتجدها هنا.</div><p class="mr-c"><a class="btn primary" href="#mushaf">افتح المصحف</a></p>`;
    box.onclick = (e) => { const b = e.target.closest('[data-del]'); if (b) { bm.splice(+b.dataset.del, 1); store.set('bookmarks', bm); renderBm(); } };
  }
  render();
}
