// =====================================================================
//  ذاكرة الأيام — ما وقع في مثل هذا اليوم والشهر من التاريخ الإسلامي (بالتقويم الهجري)
//  اسم القسم أصلي خاص بمشكاة الهدى.
// =====================================================================
import { $, esc, arNum } from '../core/util.js';
import { DAYS, MONTHS } from '../data/ayyam.js';
import { icon } from '../core/icons.js';

// اليوم والشهر والسنة الهجرية (تقويم أم القرى) لتاريخ ميلادي
export function hijriParts(date = new Date()) {
  try {
    const parts = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura-nu-latn', { day: 'numeric', month: 'numeric', year: 'numeric' }).formatToParts(date);
    const g = (t) => +parts.find(p => p.type === t)?.value;
    return { d: g('day'), m: g('month'), y: g('year') };
  } catch { return { d: 1, m: 1, y: 1448 }; }
}
const gYear = (h) => h > 0 ? Math.floor(621.5774 + 0.970224 * h) : Math.round(622 + h * 0.970224);
const yLabel = (y) => y == null ? 'كل عام' : y > 0 ? `${arNum(y)} هـ (نحو ${arNum(gYear(y))} م)` : `${arNum(-y)} ق.هـ (نحو ${arNum(gYear(y))} م)`;
/** أحداث يوم بعينه + أحداث الشهر غير المحددة باليوم */
export function eventsFor(m, d) {
  const exact = DAYS.filter(e => e.m === m && e.d === d).sort((a, b) => (a.y ?? -1e4) - (b.y ?? -1e4));
  const month = DAYS.filter(e => e.m === m && e.d == null).sort((a, b) => a.y - b.y);
  return { exact, month };
}

export async function mount(view) {
  const today = hijriParts();
  let cur = { m: today.m, d: today.d };

  view.innerHTML = `
  <div class="page-head"><h1>ذاكرة الأيام</h1><p>ما وقع في مثل هذا اليوم والشهر من أحداث السيرة والتاريخ الإسلامي، بالتقويم الهجري.</p></div>
  <div class="ay-bar card">
    <button class="mb-btn" id="ayPrev" aria-label="اليوم السابق">${icon('prev')}</button>
    <div class="ay-date"><b id="ayDate"></b><small id="ayToday"></small></div>
    <button class="mb-btn" id="ayNext" aria-label="اليوم التالي">${icon('next')}</button>
    <select id="ayMonth" aria-label="الشهر">${MONTHS.map((n, i) => `<option value="${i + 1}">${esc(n)}</option>`).join('')}</select>
    <button class="btn sm" id="ayNow">اليوم</button>
  </div>
  <div id="ayBody"></div>`;

  function card(e) {
    const ago = e.y != null ? today.y - e.y : null;
    return `<article class="ay-card ${e.y == null ? 'yearly' : ''}">
      <div class="ay-year">${e.y == null ? '<span>مناسبة سنوية</span>' : `<b>${yLabel(e.y)}</b>${ago > 0 ? `<small>قبل ${arNum(ago)} سنة هجرية</small>` : ''}`}</div>
      <h3>${esc(e.t)}</h3><p>${esc(e.x)}</p>
      ${e.note ? `<p class="ay-note">${esc(e.note)}</p>` : ''}
      ${e.ref ? `<a class="btn sm ghost" href="#atlas-${e.ref}">${icon('atlas')}<span>عرض على الخريطة التاريخية</span></a>` : ''}
    </article>`;
  }
  function render() {
    const { exact, month } = eventsFor(cur.m, cur.d);
    const isToday = cur.m === today.m && cur.d === today.d;
    $('#ayDate').textContent = `${arNum(cur.d)} ${MONTHS[cur.m - 1]}`;
    $('#ayToday').textContent = isToday ? `اليوم — ${arNum(today.d)} ${MONTHS[today.m - 1]} ${arNum(today.y)} هـ` : `اليوم الحقيقي: ${arNum(today.d)} ${MONTHS[today.m - 1]}`;
    $('#ayMonth').value = cur.m;
    // أقرب الأيام التي لها أحداث محددة في هذا الشهر
    const days = [...new Set(DAYS.filter(e => e.m === cur.m && e.d).map(e => e.d))].sort((a, b) => a - b);
    $('#ayBody').innerHTML = `
      <h2>${isToday ? 'في مثل هذا اليوم' : `في ${arNum(cur.d)} ${MONTHS[cur.m - 1]}`}</h2>
      ${exact.length ? `<div class="ay-list">${exact.map(card).join('')}</div>` : `<p class="muted">لا نعرف حدثاً مشهوراً مضبوط التاريخ في هذا اليوم.${days.length ? ' أيام هذا الشهر التي لها أحداث:' : ''}</p>`}
      ${days.length ? `<div class="chips">${days.map(d => `<button class="chip ${d === cur.d ? 'on' : ''}" data-d="${d}">${arNum(d)} ${MONTHS[cur.m - 1]}</button>`).join('')}</div>` : ''}
      ${month.length ? `<h2>وفي شهر ${MONTHS[cur.m - 1]}</h2><div class="ay-list">${month.map(card).join('')}</div>` : ''}`;
  }
  const shift = (k) => { let { m, d } = cur; d += k; if (d < 1) { m = m === 1 ? 12 : m - 1; d = 30; } if (d > 30) { m = m === 12 ? 1 : m + 1; d = 1; } cur = { m, d }; render(); };
  $('#ayPrev').onclick = () => shift(-1);
  $('#ayNext').onclick = () => shift(1);
  $('#ayNow').onclick = () => { cur = { m: today.m, d: today.d }; render(); };
  $('#ayMonth').onchange = (e) => { cur = { m: +e.target.value, d: 1 }; const ds = DAYS.filter(x => x.m === cur.m && x.d).map(x => x.d).sort((a, b) => a - b); if (ds.length) cur.d = ds[0]; render(); };
  $('#ayBody').addEventListener('click', (e) => { const b = e.target.closest('[data-d]'); if (b) { cur.d = +b.dataset.d; render(); } });
  render();
}
