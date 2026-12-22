// =====================================================================
//  ذاكرة الأيام — ما وقع في مثل هذا اليوم والشهر من التاريخ الإسلامي (بالتقويم الهجري)
//  اسم القسم أصلي خاص بمشكاة الهدى.
// =====================================================================
import { $, $$, esc, arNum, store, copy, toast } from '../core/util.js';
import { DAYS as D1, MONTHS } from '../data/ayyam.js';
import { DAYS2, STORIES, SUNAN, QUIZ } from '../data/ayyam-more.js';
import { icon } from '../core/icons.js';

// الوقائع التي عُرف يومها تُغني عن نظيرتها المذكورة على مستوى الشهر
const DAYS = [...D1.filter(e => e.d || !DAYS2.some(x => x.m === e.m && x.y === e.y && x.ref && x.ref === e.ref)), ...DAYS2];
const nth = (m, d) => (m - 1) * 30 + d - 1;
export const storyOf = (m, d) => STORIES[(nth(m, d) + m * 3) % STORIES.length];

// اليوم والشهر والسنة الهجرية (تقويم أم القرى) لتاريخ ميلادي
export function hijriParts(date = new Date()) {
  try {
    const parts = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura-nu-latn', { day: 'numeric', month: 'numeric', year: 'numeric' }).formatToParts(date);
    const g = (t) => +parts.find(p => p.type === t)?.value;
    return { d: g('day'), m: g('month'), y: g('year') };
  } catch { return { d: 1, m: 1, y: 1448 }; }
}
/** أحداث يوم بعينه + أحداث الشهر غير المحددة باليوم */
export function eventsFor(m, d) {
  const exact = DAYS.filter(e => e.m === m && e.d === d).sort((a, b) => (a.y ?? -1e4) - (b.y ?? -1e4));
  const month = DAYS.filter(e => e.m === m && e.d == null).sort((a, b) => a.y - b.y);
  return { exact, month };
}

// ما يُشرع في هذا اليوم خاصة (بحسب التاريخ الهجري واليوم من الأسبوع)
function season(m, d, wd) {
  const L = [];
  if (m === 9) L.push(d >= 21 ? ['العشر الأواخر', 'التمس ليلة القدر، وأحيِ الليل، وأيقظ أهلك.'] : ['رمضان', 'صيام وقيام وقرآن.']);
  if (m === 12 && d < 9) L.push(['عشر ذي الحجة', '«ما من أيام العمل الصالح فيها أحب إلى الله من هذه الأيام» (البخاري).']);
  if (m === 12 && d === 9) L.push(['يوم عرفة', 'صيامه لغير الحاج يكفّر السنة الماضية والباقية (مسلم).']);
  if (m === 12 && d >= 11 && d <= 13) L.push(['أيام التشريق', 'أيام أكل وشرب وذكر لله، ولا تُصام.']);
  if (m === 1 && (d === 9 || d === 10)) L.push([d === 9 ? 'تاسوعاء' : 'عاشوراء', 'صم اليوم. عاشوراء يكفّر السنة الماضية (مسلم).']);
  if (m === 10 && d > 1) L.push(['ست من شوال', 'من صام رمضان ثم أتبعه ستاً من شوال كان كصيام الدهر (مسلم).']);
  if (m === 8) L.push(['شعبان', 'كان النبي ﷺ يصوم أكثره (متفق عليه).']);
  if ([1, 7, 11, 12].includes(m)) L.push(['شهر حرام', '﴿فلا تظلموا فيهن أنفسكم﴾، عظّم فيه الطاعة واحذر الذنب.']);
  if (d >= 13 && d <= 15 && m !== 9 && !(m === 12 && d === 13)) L.push(['الأيام البيض', 'صيام ثلاثة أيام من كل شهر كصيام الدهر (متفق عليه).']);
  if (m !== 9 && !(m === 12 && d >= 10 && d <= 13) && !(m === 10 && d === 1)) { if (wd === 1) L.push(['الاثنين', 'يُستحب صيامه، فيه وُلد النبي ﷺ وفيه أُنزل عليه (مسلم).']); if (wd === 4) L.push(['الخميس', 'تُعرض فيه الأعمال، ويُستحب صيامه (الترمذي).']); }
  if (wd === 5) L.push(['الجمعة', 'اقرأ سورة الكهف، وأكثر الصلاة على النبي ﷺ، وتحرَّ ساعة الإجابة.']);
  return L.slice(0, 2);
}

export async function mount(view) {
  const today = hijriParts(), { ITEMS } = await import('../data/atlas.js'), people = ITEMS.filter(x => x.type === 'person');
  let cur = { m: today.m, d: today.d }, off = 0;
  const yy = (y) => y > 0 ? `${arNum(y)} هـ` : `${arNum(-y)} ق.هـ`;
  view.innerHTML = `
  <div class="page-head"><h1>ذاكرة الأيام</h1><p>كل يوم واقعة وحكاية وسنّة وسؤال</p></div>
  <section class="ad-hero"><button id="ayPrev" aria-label="اليوم السابق">${icon('prev')}</button><div><small id="ayToday"></small><b id="ayDate"></b><span id="ayDay"></span></div><button id="ayNext" aria-label="اليوم التالي">${icon('next')}</button></section>
  <div id="ayBody"></div>
  <h2 class="mt-h">أيام الشهر</h2>
  <div class="ad-ms chips scroll" id="ayM">${MONTHS.map((n, i) => `<button class="chip" data-m="${i + 1}">${esc(n)}</button>`).join('')}</div>
  <div class="ad-cal" id="ayCal"></div><p class="small muted">الأيام المذهّبة فيها وقائع معروفة اليوم. والتواريخ على المشهور عند المؤرخين، وننبّه على الخلاف حيث وُجد.</p>
  <div id="ayMon"></div>`;

  const ev = (e) => `<article class="ad-ev"><div class="y">${e.y == null ? '<b>كل عام</b>' : `<b>${yy(e.y)}</b><small>قبل ${arNum(today.y - e.y)} سنة</small>`}</div><div><h3>${esc(e.t)}</h3><p>${esc(e.x)}</p>${e.note ? `<p class="nt">${esc(e.note)}</p>` : ''}${e.ref ? `<a href="#atlas-${e.ref}">${icon('atlas')}<span>شاهدها على الخريطة</span></a>` : ''}</div></article>`;
  const kSt = () => `${cur.m}-${cur.d}`;
  function render() {
    const { m, d } = cur, { exact, month } = eventsFor(m, d), isT = m === today.m && d === today.d, k = nth(m, d), g = new Date(); g.setDate(g.getDate() + off);
    const st = storyOf(m, d), sn = SUNAN[(k + m) % SUNAN.length], q = QUIZ[k % QUIZ.length], pr = people[(k * 3 + m) % people.length], se = season(m, d, g.getDay()), done = store.get('aySunna', {}), ans = store.get('ayQuiz', {});
    $('#ayDate').textContent = `${arNum(d)} ${MONTHS[m - 1]}`; $('#ayToday').textContent = isT ? 'اليوم' : off > 0 ? (off === 1 ? 'غداً' : `بعد ${arNum(off)} يوماً`) : off === -1 ? 'أمس' : `قبل ${arNum(-off)} يوماً`; $('#ayDay').textContent = new Intl.DateTimeFormat('ar', { weekday: 'long' }).format(g);
    const opt = [0, 1, 2].map(i => (i + k) % 3), a = ans[kSt()], right = Object.values(ans).filter(x => x === 0).length;
    $('#ayBody').innerHTML = `
      ${se.length ? `<div class="ad-se">${se.map(([t, x]) => `<p><b>${esc(t)}</b>${esc(x)}</p>`).join('')}</div>` : ''}
      ${exact.length ? `<h2 class="mt-h">${isT ? 'في مثل هذا اليوم' : 'في هذا اليوم'}</h2>${exact.map(ev).join('')}` : ''}
      <section class="ad-story"><small>حكاية اليوم</small><h2>${esc(st.t)}</h2><p>${esc(st.x)}</p><blockquote>${esc(st.w)}</blockquote><footer><span>${esc(st.src)}</span><button id="ayShare">${icon('share')}<span>شارك</span></button></footer></section>
      <section class="ad-q card"><small>سؤال اليوم${right ? `<i>${arNum(right)} صحيحة</i>` : ''}</small><h3>${esc(q[0])}</h3><div>${opt.map(i => `<button data-o="${i}" ${a != null ? 'disabled' : ''} class="${a != null ? (i === 0 ? 'ok' : i === a ? 'no' : '') : ''}">${esc(q[i + 1])}${a != null && i === 0 ? icon('check') : ''}</button>`).join('')}</div>${a != null ? `<p>${a === 0 ? 'أحسنت، جواب صحيح.' : `الجواب: ${esc(q[1])}.`}</p>` : ''}</section>
      <button class="ad-sn card ${done[kSt()] ? 'ok' : ''}" id="aySn" aria-pressed="${!!done[kSt()]}"><i>${icon('check')}</i><span><small>سنّة اليوم</small><b>${esc(sn.t)}</b><span>${esc(sn.x)}</span><small class="src">${esc(sn.src)}</small></span></button>
      <a class="ad-pr card" href="#atlas-${pr.id}"><span class="mt-seal">${icon('star')}</span><span><small>علَم اليوم</small><b>${esc(pr.name)}</b><span>${esc(pr.bio.split(/(?<=[.؛])\s/)[0])}</span></span>${icon('next')}</a>`;
    $('#ayMon').innerHTML = month.length ? `<h2 class="mt-h">ومن وقائع ${esc(MONTHS[m - 1])}</h2>${month.map(ev).join('')}` : '';
    $$('#ayM .chip').forEach(b => b.classList.toggle('on', +b.dataset.m === m)); $('#ayM .on')?.scrollIntoView({ inline: 'center', block: 'nearest' });
    const has = new Set(DAYS.filter(e => e.m === m && e.d).map(e => e.d));
    $('#ayCal').innerHTML = Array.from({ length: 30 }, (_, i) => `<button data-d="${i + 1}" class="${has.has(i + 1) ? 'has' : ''} ${i + 1 === d ? 'on' : ''} ${m === today.m && i + 1 === today.d ? 'now' : ''}">${arNum(i + 1)}</button>`).join('');
  }
  const goTo = (m, d) => { off += nth(m, d) - nth(cur.m, cur.d); cur = { m, d }; render(); };
  const shift = (k) => { let { m, d } = cur; d += k; if (d < 1) { m = m === 1 ? 12 : m - 1; d = 30; } if (d > 30) { m = m === 12 ? 1 : m + 1; d = 1; } off += k; cur = { m, d }; render(); };
  $('#ayPrev').onclick = () => shift(-1); $('#ayNext').onclick = () => shift(1);
  $('.ad-hero > div').onclick = () => { off = 0; cur = { m: today.m, d: today.d }; render(); };
  $('#ayM').onclick = (e) => { const b = e.target.closest('[data-m]'); if (b) goTo(+b.dataset.m, +b.dataset.m === today.m ? today.d : 1); };
  $('#ayCal').onclick = (e) => { const b = e.target.closest('[data-d]'); if (b) { goTo(cur.m, +b.dataset.d); scrollTo({ top: 0, behavior: 'smooth' }); } };
  $('#ayBody').onclick = (e) => {
    const o = e.target.closest('[data-o]'); const y = scrollY;
    if (o) { const L = store.get('ayQuiz', {}); L[kSt()] = +o.dataset.o; store.set('ayQuiz', L); navigator.vibrate?.(L[kSt()] ? 40 : 12); render(); scrollTo(0, y); }
    else if (e.target.closest('#aySn')) { const L = store.get('aySunna', {}); L[kSt()] ? delete L[kSt()] : (L[kSt()] = 1); store.set('aySunna', L); if (L[kSt()]) toast('تقبّل الله منك'); render(); scrollTo(0, y); }
    else if (e.target.closest('#ayShare')) { const s = storyOf(cur.m, cur.d), t = `${s.t}\n\n${s.x}\n\n${s.w}\n(${s.src})\nمشكاة الهدى`; navigator.share ? navigator.share({ text: t }).catch(() => {}) : copy(t); }
  };
  render();
}
