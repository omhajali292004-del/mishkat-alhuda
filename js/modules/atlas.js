// =====================================================================
//  الموسوعة التاريخية — قصة في ثمانية فصول
//  الفكرة: لا يحتاج القارئ إلى فهم أي أداة. يختار فصلاً فتُحكى له الأحداث
//  واحداً بعد الآخر، ومع كل حدث خريطة صغيرة تبيّن مكانه.
//  الروابط: #atlas ، #atlas-c1 ، #atlas-c1:3 ، #atlas-list:people ، #atlas-map ، #atlas-<معرّف>
// =====================================================================
import { local, store, $, $$, esc, arNum, normAr, debounce } from '../core/util.js';
import { STATES, ITEMS } from '../data/atlas.js';
import { icon } from '../core/icons.js';
import * as N from '../core/narrator.js';
import { proj, clipRing, ringPath, gYear, hLabel, yearsTxt, catOf } from './atlas-map.js';

const CH = [
  { n: 'السيرة النبوية', y: [-53, 11], at: 'مكة والمدينة', sum: 'من مولد النبي ﷺ إلى وفاته: كيف بدأ الإسلام وانتشر في جزيرة العرب.', out: 'توفي النبي ﷺ وقد دخلت جزيرة العرب في الإسلام، واختار المسلمون أبا بكر الصديق خليفة.' },
  { n: 'الخلفاء الراشدون', y: [11, 40], at: 'المدينة ثم الكوفة', sum: 'أبو بكر وعمر وعثمان وعلي رضي الله عنهم: جُمع القرآن، وفُتحت الشام والعراق ومصر.', out: 'استُشهد علي رضي الله عنه، وتنازل الحسن لمعاوية رضي الله عنهما فاجتمعت الكلمة، وبدأت الدولة الأموية.' },
  { n: 'الدولة الأموية', y: [41, 132], at: 'دمشق', sum: 'اتسعت الدولة من الأندلس غرباً إلى السند وبلاد ما وراء النهر شرقاً.', out: 'هُزم آخر خلفاء بني أمية في معركة الزاب، وقامت الدولة العباسية، ونجا عبد الرحمن الداخل فأقام دولة في الأندلس.' },
  { n: 'العباسيون وعصر العلم', y: [132, 430], at: 'بغداد', sum: 'بُنيت بغداد، وعاش الأئمة الأربعة والبخاري ومسلم، وازدهرت العلوم والترجمة.', out: 'ضعفت سلطة الخليفة وظهرت دول كثيرة، ثم دخل السلاجقة بغداد فأعادوا للدولة قوتها.' },
  { n: 'السلاجقة وصلاح الدين', y: [430, 648], at: 'الشام ومصر والمغرب', sum: 'صدّ السلاجقة الروم، وثبّت المرابطون الأندلس، واستعاد صلاح الدين بيت المقدس.', out: 'انتهت الدولة الأيوبية في مصر وقام المماليك، والمغول يقتربون من الشرق.' },
  { n: 'المغول والمماليك', y: [648, 850], at: 'القاهرة ودمشق', sum: 'سقطت بغداد بيد المغول، ثم انكسروا في عين جالوت، وعاش النووي وابن تيمية وابن كثير.', out: 'ضعف المماليك شيئاً فشيئاً، وصعد العثمانيون في الأناضول والبلقان.' },
  { n: 'الدولة العثمانية', y: [850, 1000], at: 'إسطنبول', sum: 'فُتحت القسطنطينية، وسقطت غرناطة، وضمّ العثمانيون الشام ومصر والحجاز.', out: 'بلغت الدولة ذروتها أيام سليمان القانوني، ثم بدأت تتراجع ببطء.' },
  { n: 'أواخر العثمانيين', y: [1000, 1342], at: 'إسطنبول والحجاز', sum: 'سكة حديد الحجاز، ثم الحرب العالمية الأولى، ثم إلغاء الخلافة.', out: 'أُلغيت الخلافة العثمانية سنة ١٣٤٢ هـ (١٩٢٤ م)، وهنا تقف قصتنا.' },
];
const CATN = { sahabi: 'صحابي', ruler: 'حاكم', commander: 'قائد', scholar: 'عالم', battle: 'معركة', event: 'حدث' };
const inCh = (y) => { for (let i = 0; i < CH.length; i++) if (y <= CH[i].y[1]) return i; return CH.length - 1; };
const chOf = (it) => it.type === 'person' ? inCh(it.id === 'khadija' ? -3 : Math.min(it.y, Math.round((it.y0 + it.y) / 2) + 14)) : it.id === 'ridda' ? 1 : inCh(it.y);
const STEPS = CH.map((_, i) => ITEMS.filter(x => x.type !== 'person' && chOf(x) === i).sort((a, b) => a.y - b.y));
const PEOPLE = CH.map((_, i) => ITEMS.filter(x => x.type === 'person' && chOf(x) === i).sort((a, b) => a.y - b.y));
const LANDS = CH.map((c) => STATES.filter(s => s.y0 < c.y[1] && s.y1 > c.y[0]));
const short = (n) => n.replace(/ رضي الله عن(?:هما|ها|ه)| عليه السلام/g, '');
const span = (c) => `${hLabel(c.y[0])} – ${hLabel(c.y[1])}`;

export async function mount(view, ctx = {}) {
  const arg = decodeURIComponent(ctx.arg || '');
  if (arg === 'map' || arg.startsWith('map:')) { const m = await import('./atlas-map.js'); return m.mount(view, { ...ctx, item: arg.slice(4) }); }
  const world = await local('atlas/world.json');
  if (/^c\d/.test(arg)) { const [c, s] = arg.slice(1).split(':').map(Number); if (CH[c - 1]) return chapter(view, world, c - 1, s || 0); }
  if (arg.startsWith('list:')) return list(view, arg.slice(5));
  const it = ITEMS.find(x => x.id === arg); if (it) { if (it.type !== 'person') return chapter(view, world, chOf(it), STEPS[chOf(it)].indexOf(it) + 1); return single(view, world, it); }
  const stt = STATES.find(x => x.id === arg); if (stt) return land(view, world, stt);
  return home(view);
}

// ---------- الخريطة الصغيرة ----------
const byName = (w) => w._by || (w._by = new Map(w.countries.map(c => [c.n, c])));
function miniMap(w, { at, y, label, wide = 11, state, dots = [] }) {
  const st = state || STATES.filter(s => y >= s.y0 && y <= s.y1);
  const [cx, cy] = proj(...at), W = wide * 8.4, H = W * .56, box = [at[0] - wide * .75, at[1] - wide * .6, at[0] + wide * .75, at[1] + wide * .6];
  const land = w.countries.map(c => c.r.map(r => ringPath(clipRing(r, box))).join('')).join('');
  const areas = (Array.isArray(st) ? st : [st]).map(s => {
    let sn = s.snaps[0]; for (const x of s.snaps) if (x[0] <= y) sn = x;
    return `<path class="at-state" style="--c:${s.color}" d="${sn[1].map(reg => { const [n, b] = Array.isArray(reg) ? reg : [reg, null], c = byName(w).get(n); return c ? c.r.map(r => ringPath(b ? clipRing(r, [Math.max(b[0], box[0]), Math.max(b[1], box[1]), Math.min(b[2], box[2]), Math.min(b[3], box[3])]) : clipRing(r, box))).join('') : ''; }).join('')}"/>`;
  }).join('');
  const u = W / 390, cities = [['مكة', 39.83, 21.42], ['المدينة', 39.61, 24.47], ['القدس', 35.23, 31.78], ['دمشق', 36.29, 33.51], ['بغداد', 44.36, 33.31], ['القاهرة', 31.24, 30.04], ['قرطبة', -4.78, 37.88], ['إسطنبول', 28.98, 41.01]]
    .filter(([n, a, b]) => Math.hypot(a - at[0], b - at[1]) > wide * .1 && Math.abs(a - at[0]) < wide * .4 && Math.abs(b - at[1]) < wide * .24 && !(n === 'القاهرة' && y < 358));
  return `<svg class="ah-map" viewBox="${cx - W / 2} ${cy - H / 2} ${W} ${H}" role="img" aria-label="موضع ${esc(label)} على الخريطة"><rect x="${cx - W}" y="${cy - H}" width="${W * 2}" height="${H * 2}" class="at-sea"/><path d="${land}" class="at-land"/>${areas}
    ${cities.map(([n, a, b]) => { const [x, yy] = proj(a, b); return `<g class="ah-city"><circle cx="${x}" cy="${yy}" r="${2.4 * u}"/><text x="${x}" y="${yy - 7 * u}" style="font-size:${13 * u}px">${n}</text></g>`; }).join('')}
    ${dots.map(([a, b]) => { const [x, yy] = proj(a, b); return `<circle class="ah-dot" cx="${x}" cy="${yy}" r="${3 * u}"/>`; }).join('')}
    <g class="ah-pin"><circle class="pulse" cx="${cx}" cy="${cy}" r="${9 * u}"/><path d="M${cx} ${cy}c${-3 * u} ${-7 * u} ${-9 * u} ${-10 * u} ${-9 * u} ${-17 * u}a${9 * u} ${9 * u} 0 0 1 ${18 * u} 0c0 ${7 * u} ${-6 * u} ${10 * u} ${-9 * u} ${17 * u}z"/><circle cx="${cx}" cy="${cy - 17 * u}" r="${3.3 * u}" class="eye"/></g></svg>`;
}

// ---------- الصفحة الأولى ----------
function home(view) {
  const seen = store.get('atlasSeen', {}), last = store.get('atlasLast');
  view.innerHTML = `
  <div class="page-head"><h1>الموسوعة التاريخية</h1><p>تاريخ الإسلام في ثمانية فصول قصيرة. ابدأ من الأول، أو افتح ما يهمّك.</p></div>
  <a class="btn primary ah-start" href="#atlas-c${last ? last.c + 1 : 1}${last?.s ? ':' + last.s : ''}">${icon('play')}<span>${last ? `تابع: ${esc(CH[last.c].n)}` : 'ابدأ القصة من أولها'}</span></a>
  <label class="mt-search">${icon('search')}<input type="search" id="ahQ" placeholder="ابحث عن شخص أو معركة أو دولة" aria-label="بحث في الموسوعة"></label>
  <div id="ahRes" class="ah-res" hidden></div>
  <ol class="ah-ch">${CH.map((c, i) => { const n = STEPS[i].length, d = Math.min(n, seen[i] || 0); return `<li class="${d >= n ? 'done' : ''}"><a href="#atlas-c${i + 1}"><span class="ah-n">${d >= n ? icon('check') : arNum(i + 1)}</span><span class="ah-b"><b>${esc(c.n)}</b><small>${span(c)}</small><span>${esc(c.sum)}</span><i>${n === 1 ? 'حدث واحد' : n === 2 ? 'حدثان' : `${arNum(n)} ${n > 10 ? 'حدثاً' : 'أحداث'}`}${d && d < n ? ` — قرأت ${arNum(d)}` : ''}</i></span></a></li>`; }).join('')}</ol>
  <h2 class="hg-t">تصفّح مباشرة</h2>
  <nav class="ah-more"><a href="#atlas-list:people">${icon('star')}<b>الأعلام</b><small>${arNum(ITEMS.filter(i => i.type === 'person').length)} شخصية</small></a><a href="#atlas-list:battles">${icon('battle')}<b>المعارك</b><small>${arNum(ITEMS.filter(i => i.type === 'battle').length)} معركة</small></a><a href="#atlas-list:states">${icon('home')}<b>الدول</b><small>${arNum(STATES.length)} دولة</small></a><a href="#atlas-map">${icon('atlas')}<b>الخريطة الزمنية</b><small>للمتوسّع</small></a></nav>`;
  $('#ahQ').oninput = debounce(e => {
    const q = normAr(e.target.value), box = $('#ahRes'); box.hidden = !q; if (!q) return;
    const hit = [...ITEMS, ...STATES].filter(x => normAr(x.name).includes(q)).slice(0, 12);
    box.innerHTML = hit.length ? hit.map(row).join('') : '<p class="empty">لا نتيجة. جرّب كلمة أخرى، مثل: بدر، البخاري، الأندلس.</p>';
  }, 180);
}
const kindOf = (x) => x.type === 'person' && /عنها/.test(x.name) ? 'صحابية' : CATN[catOf(x)];
const row = (x) => `<a class="ah-row" href="#atlas-${x.id}"><b>${esc(short(x.name))}</b><small>${x.type ? `${kindOf(x)} — ${x.type === 'person' ? `ت ${hLabel(x.y)}` : hLabel(x.y)}` : `دولة — ${hLabel(x.y0)}`}</small></a>`;

// ---------- فصل: حدث بعد حدث ----------
function chapter(view, world, ci, step) {
  const c = CH[ci], S = STEPS[ci], total = S.length + 1; // الأخيرة: خاتمة الفصل
  let i = Math.max(0, Math.min(total, step));   // 0 = مقدمة الفصل
  view.innerHTML = `<div class="ah-top"><a class="btn sm ghost" href="#atlas">${icon('back')}<span>الفصول</span></a><b>${esc(c.n)}</b><small id="ahC"></small></div><div class="ah-prog" id="ahP">${Array.from({ length: total + 1 }, (_, k) => `<button data-s="${k}" aria-label="${k === 0 ? 'المقدمة' : k === total ? 'الخاتمة' : esc(S[k - 1].name)}"></button>`).join('')}</div>
    <article class="ah-card" id="ahCard"></article>
    <div class="ah-nav"><button class="btn" id="ahPrev">${icon('prev')}<span>السابق</span></button><button class="btn primary" id="ahNext"></button></div>`;
  const cont = [...new Set(LANDS[ci])];
  function paint(scroll) {
    N.stop();
    store.set('atlasLast', { c: ci, s: i }); const seen = store.get('atlasSeen', {}); seen[ci] = Math.max(seen[ci] || 0, Math.min(i, S.length)); store.set('atlasSeen', seen);
    history.replaceState(null, '', `#atlas-c${ci + 1}${i ? ':' + i : ''}`);
    $$('#ahP button').forEach((b, k) => { b.className = k < i ? 'past' : k === i ? 'on' : ''; });
    $('#ahC').textContent = i === 0 ? span(c) : i === total ? 'خاتمة الفصل' : `${arNum(i)} من ${arNum(S.length)}`;
    const card = $('#ahCard');
    if (i === 0) card.innerHTML = `<div class="ah-open"><span>الفصل ${['الأول', 'الثاني', 'الثالث', 'الرابع', 'الخامس', 'السادس', 'السابع', 'الثامن'][ci]}</span><h1>${esc(c.n)}</h1><p>${esc(c.sum)}</p></div><div class="ah-facts"><div><small>المدة</small><b>${yearsTxt(...c.y)}</b></div><div><small>مركز الأحداث</small><b>${esc(c.at)}</b></div></div>
      <h3>في هذا الفصل</h3><ol class="ah-toc">${S.map((x, k) => `<li><button data-s="${k + 1}"><small>${hLabel(x.y)}</small><span>${esc(x.name)}</span></button></li>`).join('')}</ol>`;
    else if (i === total) card.innerHTML = `<div class="ah-open"><span>كيف انتهى الفصل؟</span><p class="big">${esc(c.out)}</p></div>
      ${PEOPLE[ci].length ? `<h3>أعلام هذا العصر</h3><div class="ah-res">${PEOPLE[ci].map(row).join('')}</div>` : ''}<h3>دول هذا العصر</h3><div class="ah-res">${cont.map(row).join('')}</div>`;
    else { const x = S[i - 1]; card.innerHTML = itemHtml(world, x, S.slice(0, i - 1).map(p => p.at)); }
    const last = i === total, nx = CH[ci + 1];
    $('#ahPrev').disabled = i === 0;
    $('#ahNext').innerHTML = `<span>${last ? (nx ? `الفصل التالي: ${esc(nx.n)}` : 'عودة إلى الفصول') : i === 0 ? 'ابدأ' : i === total - 1 ? 'خاتمة الفصل' : 'ماذا حدث بعدها؟'}</span>${icon('next')}`;
    bindSay(card);
    if (scroll) window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  const go = (k) => { if (k > total) { location.hash = CH[ci + 1] ? `atlas-c${ci + 2}` : 'atlas'; return; } i = Math.max(0, k); paint(true); };
  $('#ahPrev').onclick = () => go(i - 1); $('#ahNext').onclick = () => go(i + 1);
  const onClick = (e) => { const b = e.target.closest('[data-s]'); if (b) go(+b.dataset.s); };
  $('#ahP').onclick = onClick; $('#ahCard').addEventListener('click', onClick);
  const onKey = (e) => { if (e.target.closest?.('input,select')) return; if (e.key === 'ArrowLeft') go(i + 1); if (e.key === 'ArrowRight' && i) go(i - 1); };
  document.addEventListener('keydown', onKey);
  let sx = null; const card = $('#ahCard');
  card.addEventListener('touchstart', e => { sx = [e.touches[0].clientX, e.touches[0].clientY]; }, { passive: true });
  card.addEventListener('touchend', e => { if (!sx) return; const dx = e.changedTouches[0].clientX - sx[0], dy = e.changedTouches[0].clientY - sx[1]; sx = null; if (Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(dy) * 2) go(dx > 0 ? i + 1 : i - 1); }, { passive: true });
  paint(false);
  return () => { N.stop(); document.removeEventListener('keydown', onKey); };
}
export const sayOf = (x) => `${short(x.name)}. ${x.type === 'person' ? `${x.bio} ${x.death}` : [...x.text, x.result || ''].join(' ')}`.replace(/﴿[^﴾]*﴾/g, '');
const sayBtn = (x) => `<button class="btn sm" data-say="${esc(sayOf(x))}">${icon('play')}<span>استمع</span></button>`;
function bindSay(root) {
  $$('[data-say]', root).forEach(b => { b.onclick = () => { const on = b.classList.toggle('on'); b.innerHTML = `${icon(on ? 'stop' : 'play')}<span>${on ? 'إيقاف' : 'استمع'}</span>`; const off = () => { b.classList.remove('on'); b.innerHTML = `${icon('play')}<span>استمع</span>`; }; if (!on) { N.stop(); return; } if (!N.speak(b.dataset.say, { onend: off })) off(); }; });
}
function itemHtml(world, x, dots = []) {
  return `${miniMap(world, { at: x.at, y: x.y, label: x.name, dots })}
    <div class="ah-in"><div class="ah-when"><b>${hLabel(x.y)}</b><span>${arNum(gYear(x.y))} م</span><span>${esc(x.place)}</span></div><h1>${esc(x.name)}</h1>
    ${x.text.map(p => `<p>${esc(p)}</p>`).join('')}
    ${x.sides ? `<div class="ah-vs"><div><b>${esc(x.sides[0])}</b><small>${esc(x.numbers[0])}</small></div><i>ضد</i><div><b>${esc(x.sides[1])}</b><small>${esc(x.numbers[1])}</small></div></div>` : ''}
    ${x.result ? `<p class="ah-end"><b>النتيجة:</b> ${esc(x.result)}</p>` : ''}
    <div class="row">${sayBtn(x)}</div></div>`;
}

// ---------- صفحة علَم أو دولة ----------
const backBar = (ci) => `<div class="ah-top"><a class="btn sm ghost" href="#atlas">${icon('back')}<span>الفصول</span></a><a class="btn sm ghost" href="#atlas-c${ci + 1}">${esc(CH[ci].n)}</a></div>`;
function single(view, world, x) {
  const ci = chOf(x), L = PEOPLE[ci], k = L.indexOf(x), nb = (d) => L[k + d];
  view.innerHTML = `${backBar(ci)}<article class="ah-card">${miniMap(world, { at: x.at, y: x.y, label: x.place })}<div class="ah-in"><div class="ah-when"><b>${kindOf(x)}</b><span>${yearsTxt(x.y0, x.y)}</span></div><h1>${esc(x.name)}</h1><p>${esc(x.bio)}</p>
    <h3>أبرز ما عُرف به</h3><ul>${x.works.map(w => `<li>${esc(w)}</li>`).join('')}</ul><h3>وفاته</h3><p>${esc(x.death)}</p><div class="row">${sayBtn(x)}</div></div></article>
    <div class="ah-nav">${nb(-1) ? `<a class="btn" href="#atlas-${nb(-1).id}">${icon('prev')}<span>${esc(short(nb(-1).name))}</span></a>` : '<span></span>'}${nb(1) ? `<a class="btn" href="#atlas-${nb(1).id}"><span>${esc(short(nb(1).name))}</span>${icon('next')}</a>` : ''}</div>`;
  bindSay(view); return () => N.stop();
}
const CENTER = { nabawi: [41, 24, 26], rashidun: [45, 29, 52], umayyad: [32, 31, 86], abbasid: [40, 31, 66], andalus: [-4, 39, 18], fatimid: [27, 29, 46], seljuk: [50, 35, 46], murabit: [-6, 30, 36], muwahhid: [-2, 33, 36], ayyubi: [37, 29, 34], mamluk: [36, 28, 34], ottoman: [31, 35, 62], safavi: [52, 33, 34], mughal: [77, 25, 36] };
function land(view, world, s) {
  const [a, b, wide] = CENTER[s.id] || [40, 30, 50], y = s.snaps.reduce((m, x) => Math.max(m, x[2]?.faint ? m : x[0]), s.snaps[0][0]), mid = s.snaps[Math.floor(s.snaps.length / 2)][0];
  view.innerHTML = `${backBar(inCh(Math.min(s.y1, s.y0 + 60)))}<article class="ah-card">${miniMap(world, { at: [a, b], y: mid, label: s.name, wide, state: s }).replace(/<g class="ah-pin">[\s\S]*?<\/g>/, '')}<div class="ah-in"><div class="ah-when"><b>دولة</b><span>${yearsTxt(s.y0, s.y1)}</span></div><h1>${esc(s.name)}</h1><p>${esc(s.desc)}</p>
    <div class="ah-facts"><div><small>المؤسس</small><b>${esc(s.founder)}</b></div><div><small>العاصمة</small><b>${esc(s.capital)}</b></div></div>
    <h3>أبرز ما أنجزته</h3><ul>${(s.achievements || []).map(x => `<li>${esc(x)}</li>`).join('')}</ul><h3>كيف انتهت؟</h3><p>${esc(s.end)}</p><p class="small muted">الحدود على الخريطة تقريبية للتعليم. <a href="#atlas-map:${s.id}">شاهد امتدادها سنة بسنة</a></p></div></article>`; void y;
}
function list(view, kind) {
  const D = { people: ['الأعلام', 'صحابة وعلماء وقادة وحكام'], battles: ['المعارك', 'من بدر إلى موهاكس'], states: ['الدول', 'بترتيب قيامها'] }[kind] || ['الأعلام', ''];
  let f = '';
  view.innerHTML = `<div class="page-head"><h1>${D[0]}</h1><p>${D[1]}. <a href="#atlas">كل الفصول</a></p></div>${kind === 'people' ? '<div class="chips scroll" id="ahF"><button class="chip" data-f="">الكل</button><button class="chip" data-f="sahabi">الصحابة</button><button class="chip" data-f="scholar">العلماء</button><button class="chip" data-f="commander">القادة</button><button class="chip" data-f="ruler">الحكام</button></div>' : ''}<div id="ahL"></div>`;
  const paint = () => {
    $$('#ahF .chip').forEach(c => c.classList.toggle('on', c.dataset.f === f));
    const src = kind === 'states' ? STATES : ITEMS.filter(i => kind === 'battles' ? i.type === 'battle' : i.type === 'person' && (!f || i.cat === f));
    $('#ahL').innerHTML = kind === 'states' ? `<div class="ah-res">${src.map(row).join('')}</div>` : CH.map((c, i) => { const L = src.filter(x => chOf(x) === i).sort((a, b) => a.y - b.y); return L.length ? `<h2 class="ah-h">${esc(c.n)}</h2><div class="ah-res">${L.map(row).join('')}</div>` : ''; }).join('');
  };
  $('#ahF')?.addEventListener('click', e => { const b = e.target.closest('[data-f]'); if (b) { f = b.dataset.f; paint(); } });
  paint();
}
