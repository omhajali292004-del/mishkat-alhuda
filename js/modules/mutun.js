// =====================================================================
//  المتون العلمية — مكتبة متون مصنّفة: قراءة وحفظ، واستماع، وتسميع بالصوت.
//  النصوص تُحمّل عند فتح المتن فقط، والفهرس خفيف.
// =====================================================================
import { local, store, $, $$, esc, arNum, normAr, debounce, toast } from '../core/util.js';
import * as P from '../core/player.js';
import { icon } from '../core/icons.js';
import { mountRecite } from './mutun-recite.js';
import { mountPlans, newPlan, plans } from './mutun-plan.js';

const FIELDS = [
  ['العقيدة', 'star'], ['التجويد', 'tajweed'], ['القراءات', 'mushaf'], ['علوم القرآن', 'qmap'], ['الحديث', 'hadith'], ['المصطلح', 'search'], ['الفقه', 'salah'],
  ['أصول الفقه', 'compass'], ['الفرائض', 'mirath'], ['النحو', 'mutun'], ['الصرف', 'mutun'], ['البلاغة', 'quote'], ['اللغة', 'book'], ['السيرة', 'atlas'], ['الآداب', 'zad'], ['المنطق', 'info'],
];
const LEVELS = ['', 'مبتدئ', 'متوسط', 'متقدم', 'منتهٍ'];
const DIA = { full: 'مشكول', part: 'مشكول جزئياً', none: 'غير مشكول' };
// متون طالب العلم: ترتيب متدرّج، يُتقن كل مستوى قبل الذي يليه
const STAGES = [
  ['التمهيدي', 'قصار يسيرة لمن يبدأ، وتصلح للصغار', ['hidayat_sibyan', 'riyadat_sibyan', 'miiyya', 'unwan_hikam']],
  ['الأول', 'أصول الاعتقاد وجوامع الحديث', ['nawaqid', 'qawaid4', 'usul', 'nawawi40']],
  ['الثاني', 'التوحيد وشروط الصلاة والتجويد', ['tuhfa', 'shurut_salat', 'tawhid']],
  ['الثالث', 'مفاتيح العلوم', ['bayquniyya', 'ajurrumiyya', 'jazariyya', 'wasitiyya']],
  ['الرابع', 'الأصول والفرائض وأحاديث الأحكام', ['waraqat', 'rahbiyya', 'umdat_ahkam', 'bulugh']],
  ['الخامس', 'المتون الكبار', ['zad', 'alfiyyat_malik', 'shatibiyya']],
];
const unit = (m) => m.kind === 'poem' ? 'بيتاً' : m.kind === 'hadith' ? 'حديثاً' : 'فقرة';
const href = (m) => m.id === 'nawawi40' ? '#hadith' : '#mutun-' + m.id;

export async function mount(view, ctx) {
  const index = await local('mutun/index.json');
  if (!ctx.arg || /^(levels|plans)(:|$)/.test(ctx.arg)) return renderIndex(view, index, ctx.arg || '');
  if (ctx.arg === 'nawawi40') { location.hash = 'hadith'; return; }
  const [id, mode, at, to] = ctx.arg.split(':');
  const info = index.find(m => m.id === id);
  if (!info) { location.hash = 'mutun'; return; }
  const m = await local(`mutun/${id}.json`);
  m.sharh = ['jazariyya', 'tuhfa', 'shatibiyya'].includes(id) ? await local(`mutun/sharh-${id}.json`).catch(() => null) : null;
  return renderMatn(view, { ...m, sections: m.sections || [{ title: 'المتن', paras: m.paras }], dia: info.dia, level: info.level, count: info.count }, mode, +at || 0, +to || 0, index);
}

// ---------- الفهرس ----------
function renderIndex(view, index, arg) {
  const [tab, pre] = (arg || '').split(':');
  const n = plans().length;
  view.innerHTML = `
  <div class="page-head"><h1>المتون العلمية</h1><p>${arNum(index.length)} متون في ${arNum(FIELDS.length)} فناً: اقرأ واحفظ، واستمع، ثم سمّع بصوتك.</p></div>
  <nav class="mt-tabs" aria-label="أقسام المتون"><a href="#mutun" class="${tab ? '' : 'on'}">كل المتون</a><a href="#mutun-levels" class="${tab === 'levels' ? 'on' : ''}">طالب العلم</a><a href="#mutun-plans" class="${tab === 'plans' ? 'on' : ''}">وردي اليومي${n ? ` <i>${arNum(n)}</i>` : ''}</a></nav>
  <div id="mtTab"></div>`.replace(/(\S+) متون في/, (x, k) => { const c = index.length % 100; return `${k} ${c >= 3 && c <= 10 ? 'متون' : c > 10 ? 'متناً' : 'متن'} في`; });
  const box = $('#mtTab');
  if (tab === 'plans') return mountPlans(box, index, pre);
  if (tab === 'levels') return renderLevels(box, index);
  renderAll(box, index);
}
const memorized = (m) => { const best = store.get('matnBest:' + m.id); return best ? Math.min(100, Math.round((Object.keys(best).length - 1) / Math.max(1, m.count) * 100)) : 0; };
function renderLevels(box, index) {
  box.innerHTML = `<p class="muted">ستة مستويات متدرّجة. احفظ متون المستوى ثم انتقل إلى الذي يليه، والدائرة تمتلئ بما سمّعته.</p>` + STAGES.map(([t, d, ids], i) => `<section class="mt-stage"><div class="mt-stage-n">${i ? arNum(i) : icon("star")}</div><div><h2>المستوى ${t}</h2><p class="muted small">${d}</p>
    ${ids.map(id => { const m = index.find(x => x.id === id); if (!m) return ''; const p = memorized(m); return `<div class="mt-st-row"><a href="${href(m)}"><span class="mt-ring" style="--p:${p}">${p >= 100 ? icon('check') : arNum(p) + '٪'}</span><span><b>${esc(m.title)}</b><small>${esc(m.field)}، ${arNum(m.count)} ${unit(m)}</small></span></a><a class="btn sm ghost" href="#mutun-plans:${m.id}">${icon('plus')}<span>خطة</span></a></div>`; }).join('')}</div></section>`).join('');
}
function renderAll(view, index) {
  const st = Object.assign({ f: '', lv: 0, q: '', aud: false, voc: false }, store.get('matnIndex', {}), { q: '' });
  if (st.f && !FIELDS.some(f => f[0] === st.f)) st.f = '';
  const last = store.get('matnLast'), lastM = last && index.find(m => m.id === last.id);
  const row = (m) => { const pct = memorized(m); return `
    <a class="mt-row" href="${href(m)}">
      <span class="mt-seal">${icon(FIELDS.find(f => f[0] === m.field)?.[1] || 'mutun')}</span>
      <span class="mt-main"><b>${esc(m.title)}</b><small>${esc(arNum(m.author))}</small>
        <span class="mt-meta"><i>${arNum(m.count)} ${unit(m)}</i><i>${LEVELS[m.level] || ''}</i>${m.dia && m.dia !== 'full' ? `<i>${DIA[m.dia]}</i>` : ''}${m.readers?.length || m.kind === 'hadith' ? `<i class="snd">${icon('music')}مسموع</i>` : ''}${pct ? `<i class="ok">سمّعت ${arNum(pct)}٪</i>` : ''}</span></span>
      <span class="mt-go">${icon('next')}</span>
    </a>`; };
  view.innerHTML = `
  ${lastM ? `<a class="mt-last" href="${href(lastM)}">${icon('mutun')}<span><small>تابع من حيث وقفت</small><b>${esc(lastM.title)}${last.v ? ` — ${lastM.kind === 'poem' ? 'البيت' : 'الفقرة'} ${arNum(last.v)}` : ''}</b></span>${icon('next')}</a>` : ''}
  <div class="mt-filters">
    <label class="mt-search">${icon('search')}<input type="search" id="mtQ" placeholder="ابحث باسم المتن أو المؤلف" aria-label="بحث في المتون"></label>
    <div class="chips scroll" id="mtF"><button class="chip" data-f="">كل الفنون</button>${FIELDS.map(([f]) => `<button class="chip" data-f="${esc(f)}">${esc(f)} <small>${arNum(index.filter(m => m.field === f).length)}</small></button>`).join('')}</div>
    <div class="chips" id="mtL">${LEVELS.map((l, i) => `<button class="chip sm" data-l="${i}">${l || 'كل المستويات'}</button>`).join('')}<button class="chip sm" id="mtA">${icon('music')} المسموع</button><button class="chip sm" id="mtV">المشكول</button></div>
  </div>
  <div id="mtList"></div>
  <p class="small muted">النصوص التراثية في الملك العام. ما كُتب عليه «غير مشكول» نُقل كما هو في مصدره دون تشكيل آلي؛ لأن الخطأ في ضبط المتن يُفسد الحفظ.</p>`;
  const paint = () => {
    store.set('matnIndex', { f: st.f, lv: st.lv, aud: st.aud, voc: st.voc });
    $$('#mtF .chip').forEach(c => c.classList.toggle('on', c.dataset.f === st.f));
    $$('#mtL [data-l]').forEach(c => c.classList.toggle('on', +c.dataset.l === st.lv));
    $('#mtA').classList.toggle('on', st.aud); $('#mtV').classList.toggle('on', st.voc);
    const q = normAr(st.q);
    const hit = index.filter(m => (!st.f || m.field === st.f) && (!st.lv || m.level === st.lv) && (!st.aud || m.readers?.length || m.kind === 'hadith') && (!st.voc || !m.dia || m.dia === 'full') && (!q || normAr(`${m.title} ${m.full} ${m.author} ${m.field}`).includes(q)));
    $('#mtList').innerHTML = hit.length ? FIELDS.map(([f]) => { const L = hit.filter(m => m.field === f).sort((a, b) => a.level - b.level || a.count - b.count); return L.length ? `<section class="mt-sec"><h2>${esc(f)}</h2><div class="mt-grid">${L.map(row).join('')}</div></section>` : ''; }).join('') : '<div class="empty">لا يوجد متن بهذا الوصف. جرّب كلمة أقصر أو أزل المرشّحات.</div>';
  };
  $('#mtQ').oninput = debounce(e => { st.q = e.target.value; paint(); }, 200);
  $('#mtF').onclick = e => { const c = e.target.closest('[data-f]'); if (c) { st.f = c.dataset.f; paint(); } };
  $('#mtL').onclick = e => { const c = e.target.closest('[data-l]'); if (c) { st.lv = +c.dataset.l; paint(); } };
  $('#mtA').onclick = () => { st.aud = !st.aud; paint(); };
  $('#mtV').onclick = () => { st.voc = !st.voc; paint(); };
  paint();
}

// ---------- صفحة المتن ----------
function renderMatn(view, m, startMode, at = 0, to = 0, index = []) {
  P.stop(); // إيقاف مشغّل القرآن العام حتى لا يتداخل الصوتان
  const poem = m.kind === 'poem', hasAudio = !!m.audio?.length;
  const st = Object.assign({ hide: 0, size: 22, cur: 0, reader: 0, track: 0, rate: 1, loop: false }, store.get('matn:' + m.id, {}));
  if (!m.audio?.[st.reader]) st.reader = 0;
  if (at) st.cur = at;
  const save = () => { store.set('matn:' + m.id, st); store.set('matnLast', { id: m.id, v: st.cur }); };
  save();
  const one = poem ? 'البيت' : 'الفقرة';
  let n = 0;
  const body = m.sections.map((s, si) => `<section id="sec${si}" class="msec" data-sec="${si}" style="--n:${(s.verses || s.paras).length}">
      <div class="msec-head"><h3>${esc(s.title)}</h3><button class="btn sm ghost" data-playsec="${si}" hidden>${icon('play')}<span>استمع</span></button><button class="btn sm ghost" data-recsec="${si}">${icon('mic')}<span>سمّع</span></button></div>
      ${poem ? s.verses.map(([a, b]) => { n++; const sh = m.sharh?.v?.[n]; return `<div class="verse ${sh ? 'has-sharh' : ''}" data-i="${n}" ${sh ? `tabindex="0" role="button" aria-label="البيت ${n} — اضغط لعرض شرحه"` : ''}><span class="n">${arNum(n)}</span><span class="h1">${esc(a)}</span><span class="h2">${esc(b)}</span>${sh ? '<span class="sh-tag" aria-hidden="true">شرح</span>' : ''}</div>${sh ? `<div class="sharh-card" data-for="${n}" hidden><div class="sh-head"><span class="sh-badge">البيت ${arNum(n)}</span></div><div class="sh-verse"><span>${esc(a)}</span><span>${esc(b)}</span></div><div class="sh-body"><span class="sh-lbl">الشرح</span><p>${esc(sh)}</p></div></div>` : ''}`; }).join('')
      : `<div class="prose">${s.paras.map(p => { n++; return `<p class="verse-p" data-i="${n}"><span class="n">${arNum(n)}</span>${esc(p)}</p>`; }).join('')}</div>`}</section>`).join('');

  view.innerHTML = `
  <div class="mt-head">
    <a class="btn sm ghost" href="#mutun">${icon('back')}<span>كل المتون</span></a><button class="btn sm ghost mt-planb" id="mtPlan">${icon('plus')}<span>${plans().some(p => p.id === m.id) ? 'وردي' : 'خطة حفظ'}</span></button>
    <h1>${esc(m.title)}</h1><p>${esc(m.full)}</p><p class="mt-by">${esc(arNum(m.author))}</p>
    <div class="mt-meta"><i>${arNum(m.count)} ${unit(m)}</i><i>${arNum(m.sections.length)} باباً</i><i>${DIA[m.dia] || ''}</i></div>
    <div class="mt-modes" role="tablist"><button role="tab" data-mode="read">${icon('mutun')}<span>اقرأ واحفظ</span></button>${hasAudio ? `<button role="tab" data-mode="listen">${icon('music')}<span>استمع</span></button>` : ''}<button role="tab" data-mode="recite">${icon('mic')}<span>سمّع بصوتك</span></button></div>
  </div>
  ${hasAudio ? `<div class="card mplayer" id="mp" hidden>
    <div class="chips" id="mpReaders">${m.audio.map((a, i) => `<button class="chip" data-r="${i}">${esc(a.reader)}</button>`).join('')}</div>
    <select id="mpTrack" aria-label="المقطع"></select>
    <div class="mp-ctrl">
      <button class="mb-btn" id="mpPrev" title="المقطع السابق" aria-label="المقطع السابق">${icon('skipPrev')}</button>
      <button class="mb-btn primary mp-main" id="mpPlay" aria-label="تشغيل">${icon('play')}</button>
      <button class="mb-btn" id="mpNext" title="المقطع التالي" aria-label="المقطع التالي">${icon('skipNext')}</button>
      <button class="mb-btn" id="mpLoop" title="تكرار المقطع" aria-label="تكرار المقطع" aria-pressed="false">${icon('repeat')}</button>
      <select id="mpRate" aria-label="السرعة" style="width:auto"><option value=".75">×0.75</option><option value="1">×1</option><option value="1.25">×1.25</option><option value="1.5">×1.5</option></select>
    </div>
    <div class="mp-prog"><span id="mpCur">0:00</span><input type="range" id="mpSeek" min="0" max="1000" value="0" aria-label="الموضع"><span id="mpDur">0:00</span></div>
    <div class="mp-ab"><button class="btn sm" id="mpA">بداية التكرار</button><button class="btn sm" id="mpB">نهاية التكرار</button><button class="btn sm ghost" id="mpAx" hidden>إلغاء التكرار</button><span class="small muted" id="mpAb">حدّد مقطعاً قصيراً ليتكرر حتى تحفظه</span></div>
    <div class="small muted" id="mpStatus"></div>
  </div>` : ''}
  <div id="mtRecite" hidden></div>
  <div id="mtRead">
    ${m.sharh ? `<div class="card sharh-bar"><div class="row"><b class="ico-l">${icon('book')}شرح ${esc(m.title)}</b><span class="small muted">${esc(m.sharh.scope)} اضغط على أي بيت يحمل علامة «شرح» لعرض شرحه.</span><span class="spacer"></span>
      <label class="switch"><input type="checkbox" id="shAll"> <span>إظهار الشرح تحت كل بيت</span></label></div></div>` : ''}
    ${m.id === 'shatibiyya' ? rumuzPanel() : ''}
    <div class="mt-bar">
      ${m.sections.length > 1 ? `<select id="mtSec" aria-label="الباب">${m.sections.map((s, i) => `<option value="${i}">${esc(s.title)}</option>`).join('')}</select>` : ''}
      ${poem ? '<div class="seg" id="mtHide"><button data-h="0">كامل</button><button data-h="2">أخفِ العجز</button><button data-h="1">أخفِ الصدر</button></div>' : ''}
      <label class="mt-size" title="حجم الخط"><span>أ</span><input type="range" id="mtSize" min="16" max="36" value="${st.size}" aria-label="حجم الخط"><b>أ</b></label>
      <label class="mt-search sm">${icon('search')}<input type="search" id="mtFind" placeholder="ابحث داخل المتن"></label>
    </div>
    <div class="card mt-body" id="mtBody">${body}</div>
    <div class="mt-step"><button class="btn sm" id="vPrev">${icon('prev')}<span>${one} السابق${poem ? '' : 'ة'}</span></button><button class="btn sm" id="vNext"><span>${one} التالي${poem ? '' : 'ة'}</span>${icon('next')}</button></div>
  </div>
  <p class="small muted">المصدر: ${esc(m.source)}.${hasAudio ? ' التسجيلات بأصوات قرّائها من أرشيف الإنترنت والألوكة، وتُشغَّل من مصادرها.' : ''}</p>`;

  const bodyEl = $('#mtBody');
  let alive = true, recCleanup = null, player = null;
  // ---------- الأوضاع ----------
  const setMode = (mode, sec) => {
    $$('.mt-modes button').forEach(b => { b.classList.toggle('on', b.dataset.mode === mode); b.setAttribute('aria-selected', b.dataset.mode === mode); });
    if ($('#mp')) $('#mp').hidden = mode !== 'listen';
    $('#mtRead').hidden = mode === 'recite'; $('#mtRecite').hidden = mode !== 'recite';
    recCleanup?.(); recCleanup = null;
    if (mode !== 'listen') player?.pause();
    if (mode === 'recite') recCleanup = mountRecite($('#mtRecite'), m, { sec: sec ?? secOf(st.cur), from: sec == null && at ? at : 0, n: sec == null && to ? to - at + 1 : 0, onExit: () => setMode('read') });
  };
  const starts = []; { let k = 1; for (const s of m.sections) { starts.push(k); k += (s.verses || s.paras).length; } }
  const secOf = (v) => { let r = 0; starts.forEach((a, i) => { if (v >= a) r = i; }); return r; };
  $('#mtPlan').onclick = () => { if (plans().some(p => p.id === m.id)) location.hash = 'mutun-plans'; else newPlan(index, m.id, () => { location.hash = 'mutun-plans'; }); };
  $('.mt-modes').onclick = (e) => { const b = e.target.closest('[data-mode]'); if (b) setMode(b.dataset.mode); };

  // ---------- المشغّل ----------
  if (hasAudio) player = mountPlayer(m, st, save, bodyEl, () => alive);
  bodyEl.addEventListener('click', (e) => {
    const r = e.target.closest('[data-recsec]'); if (r) { e.stopPropagation(); setMode('recite', +r.dataset.recsec); window.scrollTo({ top: 0, behavior: 'smooth' }); }
    const b = e.target.closest('[data-playsec]'); if (b) { e.stopPropagation(); setMode('listen'); player.section(+b.dataset.playsec); }
  });

  // ---------- العرض ووضع الحفظ ----------
  const V = $$('.verse, .verse-p', bodyEl);
  const applyHide = () => {
    $$('#mtHide button').forEach(c => c.classList.toggle('on', +c.dataset.h === st.hide));
    if (poem) V.forEach(v => { v.classList.toggle('hide', st.hide === 2); v.classList.toggle('hide1', st.hide === 1); });
  };
  const applySize = () => bodyEl.style.setProperty('--mt', st.size + 'px');
  let curEl = null;
  const setCur = (i, scroll = true) => {
    st.cur = Math.max(1, Math.min(V.length, i)); save();
    curEl?.classList.remove('cur'); curEl = V[st.cur - 1]; curEl?.classList.add('cur');
    if ($('#mtSec')) $('#mtSec').value = secOf(st.cur);
    if (scroll) curEl?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  };
  applyHide(); applySize();
  if (st.cur > 1) requestAnimationFrame(() => setCur(st.cur));
  if (at && to) V.slice(at - 1, to).forEach(v => v.classList.add('wird'));
  $('#mtHide')?.addEventListener('click', e => { const c = e.target.closest('[data-h]'); if (c) { st.hide = +c.dataset.h; save(); applyHide(); } });
  $('#mtSec')?.addEventListener('change', e => $('#sec' + e.target.value)?.scrollIntoView({ behavior: 'smooth' }));
  $('#vPrev').onclick = () => setCur((st.cur || 1) - 1);
  $('#vNext').onclick = () => setCur((st.cur || 0) + 1);
  $('#mtSize').oninput = e => { st.size = +e.target.value; save(); applySize(); };
  bodyEl.addEventListener('click', e => {
    if (e.target.closest('button')) return;
    const v = e.target.closest('.verse, .verse-p'); if (!v) return;
    if (v.classList.contains('hide') || v.classList.contains('hide1')) { v.classList.remove('hide', 'hide1'); setTimeout(applyHide, 4000); }
    setCur(+v.dataset.i, false);
    // النقر على البيت يعرض شرحه مباشرة تحته
    const card = bodyEl.querySelector(`.sharh-card[data-for="${v.dataset.i}"]`);
    if (card && !$('#shAll')?.checked) { const open = card.hidden; $$('.sharh-card', bodyEl).forEach(c => { c.hidden = true; }); card.hidden = !open; v.classList.toggle('sh-open', open); }
  });
  bodyEl.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.classList.contains('verse')) { e.preventDefault(); e.target.click(); } });
  $('#shAll')?.addEventListener('change', (e) => { $$('.sharh-card', bodyEl).forEach(c => { c.hidden = !e.target.checked; }); st.shAll = e.target.checked; save(); });
  if (st.shAll && $('#shAll')) { $('#shAll').checked = true; $$('.sharh-card', bodyEl).forEach(c => { c.hidden = false; }); }
  bindRumuz(view);
  let hitQ = '', hitI = 0;
  $('#mtFind').onkeydown = (e) => { if (e.key === 'Enter') find(e.target.value); };
  $('#mtFind').oninput = debounce(e => find(e.target.value), 450);
  function find(raw) {
    const q = normAr(raw); if (!q) return;
    const hits = V.filter(el => normAr(el.textContent).includes(q)); if (!hits.length) { toast('لا نتيجة'); return; }
    hitI = q === hitQ ? (hitI + 1) % hits.length : 0; hitQ = q;
    setCur(+hits[hitI].dataset.i); toast(`النتيجة ${arNum(hitI + 1)} من ${arNum(hits.length)}`);
  }
  const onKey = (e) => {
    if (/INPUT|SELECT|TEXTAREA/.test(document.activeElement?.tagName) || $('#mtRead').hidden) return;
    if (e.key === 'ArrowDown') { e.preventDefault(); setCur(st.cur + 1); }
    if (e.key === 'ArrowUp') { e.preventDefault(); setCur(st.cur - 1); }
  };
  document.addEventListener('keydown', onKey);
  setMode(['recite', 'listen'].includes(startMode) && (startMode !== 'listen' || hasAudio) ? startMode : 'read');
  return () => { alive = false; recCleanup?.(); document.removeEventListener('keydown', onKey); player?.destroy(); };
}

function mountPlayer(m, st, save, bodyEl, alive) {
  const audio = new Audio(); audio.preload = 'metadata';
  const ab = { a: null, b: null };
  const reader = () => m.audio[st.reader], tracks = () => reader().tracks;
  const fmt = (x) => isFinite(x) ? `${Math.floor(x / 60)}:${String(Math.floor(x % 60)).padStart(2, '0')}` : '0:00';
  function fillTracks() {
    $$('#mpReaders .chip').forEach(c => c.classList.toggle('on', +c.dataset.r === st.reader));
    $('#mpTrack').innerHTML = tracks().map((tr, i) => `<option value="${i}">${arNum(i + 1)}. ${esc(tr.t)}</option>`).join('');
    $('#mpTrack').hidden = tracks().length < 2;
    if (st.track >= tracks().length) st.track = 0;
    $('#mpTrack').value = st.track;
    $$('[data-playsec]', bodyEl).forEach(b => { b.hidden = !tracks().some(tr => tr.sec === +b.dataset.playsec); });
  }
  const clearAb = () => { ab.a = ab.b = null; paintAb(); };
  function paintAb() { $('#mpAx').hidden = ab.a == null; $('#mpAb').textContent = ab.a == null ? 'حدّد مقطعاً قصيراً ليتكرر حتى تحفظه' : ab.b == null ? `من ${fmt(ab.a)} — اختر النهاية` : `يتكرر من ${fmt(ab.a)} إلى ${fmt(ab.b)}`; }
  function load(i, autoplay) {
    st.track = (i + tracks().length) % tracks().length; save(); clearAb();
    const tr = tracks()[st.track];
    $('#mpTrack').value = st.track; audio.src = tr.u; audio.playbackRate = st.rate;
    $('#mpStatus').textContent = `${reader().reader} — ${tr.t}`; markSection(tr.sec);
    if (autoplay) audio.play().catch((e) => { if (e.name === 'NotAllowedError') toast('اضغط تشغيل للبدء'); });
  }
  function markSection(sec) {
    $$('.msec', bodyEl).forEach(s => s.classList.toggle('playing', sec != null && +s.dataset.sec === sec));
    if (sec != null && !audio.paused) $('#sec' + sec)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  $('#mpReaders').onclick = (e) => { const c = e.target.closest('[data-r]'); if (!c) return; const was = !audio.paused; st.reader = +c.dataset.r; st.track = 0; save(); fillTracks(); load(0, was); };
  $('#mpTrack').onchange = (e) => load(+e.target.value, true);
  $('#mpPlay').onclick = () => {
    if (!audio.src) load(st.track, false);
    if (audio.paused) audio.play().then(() => markSection(tracks()[st.track].sec)).catch(() => {}); // الخطأ يظهر في سطر الحالة مع رابط بديل
    else audio.pause();
  };
  $('#mpPrev').onclick = () => { if (audio.currentTime > 4) audio.currentTime = 0; else load(st.track - 1, true); };
  $('#mpNext').onclick = () => load(st.track + 1, true);
  $('#mpLoop').onclick = (e) => { st.loop = !st.loop; save(); e.currentTarget.classList.toggle('on', st.loop); e.currentTarget.setAttribute('aria-pressed', String(st.loop)); };
  $('#mpLoop').classList.toggle('on', st.loop);
  $('#mpA').onclick = () => { ab.a = audio.currentTime; ab.b = null; paintAb(); };
  $('#mpB').onclick = () => { if (ab.a == null || audio.currentTime < ab.a + 1) { toast('حدّد البداية أولاً ثم دع القارئ يتقدّم'); return; } ab.b = audio.currentTime; audio.currentTime = ab.a; paintAb(); };
  $('#mpAx').onclick = clearAb;
  $('#mpRate').value = String(st.rate);
  $('#mpRate').onchange = (e) => { st.rate = +e.target.value; audio.playbackRate = st.rate; save(); };
  $('#mpSeek').oninput = (e) => { if (audio.duration) audio.currentTime = audio.duration * e.target.value / 1000; };
  audio.addEventListener('play', () => { $('#mpPlay').innerHTML = icon('pause'); });
  audio.addEventListener('pause', () => { if (alive()) $('#mpPlay').innerHTML = icon('play'); });
  audio.addEventListener('timeupdate', () => {
    if (!alive()) return;
    if (ab.b != null && audio.currentTime >= ab.b) audio.currentTime = ab.a;
    $('#mpCur').textContent = fmt(audio.currentTime); $('#mpDur').textContent = fmt(audio.duration);
    if (audio.duration) $('#mpSeek').value = Math.round(audio.currentTime / audio.duration * 1000);
  });
  audio.addEventListener('waiting', () => { if (alive()) $('#mpStatus').textContent = 'جارٍ التحميل…'; });
  audio.addEventListener('playing', () => { const tr = tracks()[st.track]; $('#mpStatus').textContent = `${reader().reader} — ${tr.t}`; });
  audio.addEventListener('ended', () => { if (st.loop) { audio.currentTime = 0; audio.play(); } else if (st.track < tracks().length - 1) load(st.track + 1, true); });
  audio.addEventListener('error', () => {
    if (!alive() || !audio.src) return;
    $('#mpPlay').innerHTML = icon('play');
    $('#mpStatus').innerHTML = `تعذّر تشغيل هذا المقطع من مصدره الآن. <a href="${esc(tracks()[st.track].u)}" target="_blank" rel="noopener">افتح الملف مباشرة ${icon('external')}</a>`;
  });
  fillTracks();
  return {
    pause: () => audio.pause(),
    section: (s) => { const i = tracks().findIndex(tr => tr.sec === s); if (i >= 0) load(i, true); },
    destroy: () => { audio.pause(); audio.removeAttribute('src'); audio.load(); },
  };
}

// ---------- رموز الشاطبية: لوحة تفاعلية ----------
const READERS = [
  ['nafi', 'نافع', 'أ', [['ب', 'قالون'], ['ج', 'ورش']], '#2e8b57'], ['kathir', 'ابن كثير', 'د', [['هـ', 'البزّي'], ['ز', 'قنبل']], '#2b6cb0'],
  ['amr', 'أبو عمرو', 'ح', [['ط', 'الدوري'], ['ي', 'السوسي']], '#c27c0e'], ['amir', 'ابن عامر', 'ك', [['ل', 'هشام'], ['م', 'ابن ذكوان']], '#7b4fc9'],
  ['asim', 'عاصم', 'ن', [['ص', 'شعبة'], ['ع', 'حفص']], '#c0392b'], ['hamza', 'حمزة', 'ف', [['ض', 'خلف'], ['ق', 'خلّاد']], '#16897a'],
  ['kisai', 'الكسائي', 'ر', [['س', 'أبو الحارث'], ['ت', 'الدوري']], '#8a5a2b'],
];
const GROUPS = [
  ['ث', 'الكوفيون', ['asim', 'hamza', 'kisai']], ['خ', 'السبعة إلا نافعاً', ['kathir', 'amr', 'amir', 'asim', 'hamza', 'kisai']],
  ['ذ', 'الكوفيون وابن عامر', ['asim', 'hamza', 'kisai', 'amir']], ['ظ', 'الكوفيون وابن كثير', ['asim', 'hamza', 'kisai', 'kathir']],
  ['غ', 'الكوفيون وأبو عمرو', ['asim', 'hamza', 'kisai', 'amr']], ['ش', 'حمزة والكسائي', ['hamza', 'kisai']],
];
const WORDS = [
  ['صُحبة', 'حمزة والكسائي وشعبة', ['hamza', 'kisai', 'asim'], 'شعبة عن عاصم'], ['صِحاب', 'حمزة والكسائي وحفص', ['hamza', 'kisai', 'asim'], 'حفص عن عاصم'],
  ['عَمَّ', 'نافع وابن عامر', ['nafi', 'amir']], ['سَما', 'نافع وابن كثير وأبو عمرو', ['nafi', 'kathir', 'amr']], ['حَقّ', 'ابن كثير وأبو عمرو', ['kathir', 'amr']],
  ['نَفَر', 'ابن كثير وأبو عمرو وابن عامر', ['kathir', 'amr', 'amir']], ['حِرْمي', 'نافع وابن كثير', ['nafi', 'kathir']], ['حِصْن', 'الكوفيون ونافع', ['asim', 'hamza', 'kisai', 'nafi']],
];
const ADDAD = [['المد', 'القصر'], ['الإثبات', 'الحذف'], ['الفتح', 'الإمالة'], ['الإدغام', 'الإظهار'], ['الهمز', 'تركه'], ['النقل', 'تركه'], ['الاختلاس', 'الإتمام'], ['الجزم', 'الرفع'], ['التذكير', 'التأنيث'], ['الغيب', 'الخطاب'], ['التخفيف', 'التثقيل'], ['الجمع', 'الإفراد'], ['التنوين', 'تركه'], ['التحريك (= الفتح)', 'الإسكان'], ['النون', 'الياء'], ['الفتح', 'الكسر'], ['النصب', 'الخفض'], ['الضم / الرفع', 'الفتح / النصب']];
function rumuzPanel() {
  return `<section class="card rz" id="rz">
    <h3 class="rz-title">رموز الشاطبية</h3>
    <div class="rz-tabs" role="tablist">${[['abjad', '١ أبجد'], ['groups', '٢ الحروف الجماعية'], ['words', '٣ الرموز الكلمية'], ['addad', '٤ الأضداد'], ['istilah', '٥ اصطلاحات']].map(([k, n], i) => `<button role="tab" data-rt="${k}" class="${i ? '' : 'on'}">${n}</button>`).join('')}</div>
    <div class="rz-readers">${READERS.map(([id, n, , , c]) => `<button class="rz-r" data-rr="${id}" style="--c:${c}"><i></i>${esc(n)}</button>`).join('')}</div>
    <div class="rz-body" id="rzBody"></div>
  </section>`;
}
function bindRumuz(view) {
  const box = view.querySelector('#rz'); if (!box) return;
  let tab = 'abjad', hl = null;
  const body = box.querySelector('#rzBody');
  const tag = (ids) => ids.map(id => { const r = READERS.find(x => x[0] === id); return `<span class="rz-chip" style="--c:${r[4]}">${esc(r[1])}</span>`; }).join(' ');
  const on = (ids) => hl && ids.includes(hl) ? 'hit' : '';
  function paint() {
    box.querySelectorAll('[data-rt]').forEach(b => b.classList.toggle('on', b.dataset.rt === tab));
    box.querySelectorAll('[data-rr]').forEach(b => b.classList.toggle('on', b.dataset.rr === hl));
    if (tab === 'abjad') body.innerHTML = `<p class="rz-ex">«جَعَلْتُ أَبَا جَادٍ عَلَى كُلِّ قَارِئٍ * دَلِيلاً عَلَى الْمَنْظُومِ أَوَّلَ أَوَّلَا» — لكل قارئ ثلاثة أحرف: الأول له، ثم لراوييه بالترتيب.</p>
      <div class="rz-grid">${READERS.map(([id, n, L, raw, c], i) => { const w = ['أبج', 'دهز', 'حطي', 'كلم', 'نصع', 'فضق', 'رست'][i]; return `<div class="rz-row ${hl === id ? 'hit' : ''}" style="--c:${c}"><b class="rz-w">${w}</b><span class="rz-l"><i>${L}</i>${esc(n)}</span>${raw.map(([l, r]) => `<span class="rz-l rawi"><i>${l}</i>${esc(r)}</span>`).join('')}</div>`; }).join('')}</div>`;
    else if (tab === 'groups') body.innerHTML = `<p class="rz-ex">حروف تدل على أكثر من قارئ (الأبيات ٤٩–٥٢):</p><div class="rz-list">${GROUPS.map(([l, d, ids]) => `<div class="rz-item ${on(ids)}"><b class="rz-big">${l}</b><span>${esc(d)}</span><span>${tag(ids)}</span></div>`).join('')}</div>`;
    else if (tab === 'words') body.innerHTML = `<p class="rz-ex">كلمات تدل على جماعة من القراء (الأبيات ٥٢–٥٥):</p><div class="rz-list">${WORDS.map(([w, d, ids, note]) => `<div class="rz-item ${on(ids)}"><b class="rz-big">${w}</b><span>${esc(d)}${note ? ` <small class="muted">(${esc(note)})</small>` : ''}</span><span>${tag(ids)}</span></div>`).join('')}</div>`;
    else if (tab === 'addad') body.innerHTML = `<p class="rz-ex">ما ذُكر لقارئ فللمسكوت عنهم ضدّه (الأبيات ٥٧–٦٣):</p><div class="rz-addad">${ADDAD.map(([a, b]) => `<div><span>${esc(a)}</span><i>${icon('swap')}</i><span>${esc(b)}</span></div>`).join('')}</div>`;
    else body.innerHTML = `<ul class="rz-ist">
      <li><b>الواو الفاصلة:</b> بعد انتهاء رموز المسألة يأتي بالواو ليفصلها عما بعدها (البيت ٤٦ و٥٦).</li>
      <li><b>اللفظ الصريح:</b> يستغني به عن القيد إذا وضح المراد (البيت ٤٧).</li>
      <li><b>موضع الرمز:</b> قد يأتي قبل الكلمة القرآنية أو بعدها (البيت ٦٤).</li>
      <li><b>التسمية:</b> قد يصرّح باسم القارئ حيث يسمح الوزن (البيت ٦٥).</li>
      <li><b>مثال تطبيقي:</b> «وَمَالِكِ يَوْمِ الدِّينِ <u>ر</u>َاوِيهِ <u>ن</u>َاصِرٌ»: الراء = الكسائي، والنون = عاصم: قرآ ﴿مَالِكِ﴾ بالألف، والباقون ﴿مَلِكِ﴾ (البيت ١٠٨).</li></ul>`;
  }
  box.addEventListener('click', (e) => {
    const t = e.target.closest('[data-rt]'); if (t) { tab = t.dataset.rt; paint(); return; }
    const r = e.target.closest('[data-rr]'); if (r) { hl = hl === r.dataset.rr ? null : r.dataset.rr; paint(); }
  });
  paint();
}
