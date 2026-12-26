// =====================================================================
//  صفحة المتن: ورد اليوم وحده أمامك، وثلاثة أقسام (الحفظ، المراجعة، الإنجاز)،
//  والضغط على البيت أو الحديث يُظهر أدواته، وعدّاد للتكرار، وزر إتمام الورد.
// =====================================================================
import { uiLoc } from '../core/i18n.js';
import { tr } from '../core/tr.js';
import { store, $, $$, esc, arNum, normAr, toast, modal, copy, todayKey } from '../core/util.js';
import * as P from '../core/player.js';
import { playing, ended } from '../core/media.js';
import { icon } from '../core/icons.js';
import { mountRecite } from './mutun-recite.js';
import { planOf, todayTasks, markPlan, newPlan, quickPlan, dropPlan, setToday, setPer, endDate, planDone, amount, addDays, isHadith } from './mutun-plan.js';

const DIA = { full: 'مشكول', part: 'مشكول جزئياً', none: 'غير مشكول' };
const SITE = 'مشكاة الهدى';

export function renderMatn(view, m, startMode, at = 0, to = 0, index = [], X = {}) {
  P.stop();
  const poem = m.kind === 'poem', hasAudio = !!m.audio?.length, one = poem ? 'البيت' : isHadith(m) ? 'الحديث' : 'الفقرة', many = poem ? 'الأبيات' : isHadith(m) ? 'الأحاديث' : 'الفقرات', synth = window.speechSynthesis;
  const items = []; m.sections.forEach((s, si) => (s.verses || s.paras).forEach(v => items.push({ i: items.length + 1, si, p: Array.isArray(v) ? v : [v] })));
  const N = items.length, M = { ...m, count: N };
  const st = Object.assign({ hide: 0, size: 22, cur: 0, reader: 0, track: 0, rate: 1, loop: false, full: false, noPlayer: false, dev: false, rep: 1, cOpen: true }, store.get('matn:' + m.id, {}));
  if (!m.audio?.[st.reader]) st.reader = 0;
  if (!hasAudio) st.dev = true;
  const save = () => { store.set('matn:' + m.id, st); store.set('matnLast', { id: m.id, v: st.cur }); }; save();
  const notes = store.get('matnNotes:' + m.id, {});
  const text = (it) => it.p.join(poem ? ' * ' : ' '), cite = (it) => `${m.title}، ${one} ${arNum(it.i)}`;
  let tab = startMode === 'review' ? 'rev' : 'hifz', custom = at && to ? [at, to] : null, alive = true, recCleanup = null, player = null, sel = 0, pick = false;
  const plan = () => planOf(m.id);
  const range = () => {   // المعروض الآن في قسم الحفظ
    if (custom) return custom;
    const p = plan(); if (st.full || !p || p.type !== 'hifz' || at) return [1, N];
    const t = todayTasks(M).find(x => x.k === 'new'); return t ? t.r : [Math.max(1, N - p.per + 1), N];
  };

  document.body.classList.add('mr-on');
  view.innerHTML = `
  <div class="mr">
    <header class="mr-top">
      <div class="mr-bar"><a href="#mutun${m.f >= 0 ? `-f:${m.f}` : ''}" class="mr-back" aria-label="رجوع">${icon('back')}</a><h1>${esc(m.title)}</h1><button class="mr-r" data-a="pdf" aria-label="حفظ المتن PDF">PDF</button><button class="mr-r" data-a="menu" aria-label="خيارات">${icon('more')}</button></div>
      <div class="mr-tabs" role="tablist"><button role="tab" data-t="hifz">الحفظ</button><button role="tab" data-t="rev">المراجعة</button><button role="tab" data-t="done">الإنجاز</button></div>
    </header>
    <div class="mr-main" id="mrMain"></div>
    <div id="mtRecite" hidden></div>
    <div class="mr-tool" id="mrTool" hidden role="toolbar" aria-label="أدوات ${one}"><button data-v="play" aria-label="تشغيل">${icon('play')}</button><button data-v="note" aria-label="ملاحظة">${NOTE}</button><button data-v="copy" aria-label="نسخ">${COPY}</button><button data-v="pdf" aria-label="PDF" class="tx">PDF</button><button data-v="share" aria-label="مشاركة">${icon('share')}</button><i></i></div>
    <div class="mr-float" id="mrFloat">
      <div class="mr-cnt ${st.cOpen ? '' : 'shut'}" id="mrCnt"><button data-c="inc" aria-label="كررته مرة">${icon('plus')}</button><b id="mrN" aria-live="polite">٠</b><button data-c="zero" aria-label="تصفير">${icon('reset')}</button><button data-c="fold" class="fold" aria-label="إخفاء العدّاد أو إظهاره">${icon('next')}</button></div>
      <button class="mr-ok" id="mrOk" aria-label="أتممت الورد">${icon('check')}<span>أتممت</span></button>
    </div>
    <footer class="mr-play" id="mrPlay"><button class="mr-pp" data-a="play" aria-label="تشغيل">${icon('play')}</button><button class="mr-rd" data-a="readers"><span id="mrRd"></span>${icon('caret')}</button><button class="mr-pp mic" data-a="recite" aria-label="سمّع بصوتك">${icon('mic')}</button></footer>
    <div class="mr-shade" id="mrShade" hidden></div>
    <section class="mr-sheet" id="mrAudio" hidden aria-label="المشغّل الصوتي"><div class="mr-grab"></div>
      ${hasAudio ? `<h3>القارئ</h3><div class="chips" id="mpReaders">${m.audio.map((a, i) => `<button class="chip" data-r="${i}">${esc(a.reader)}</button>`).join('')}${synth ? '<button class="chip" id="mrDev">صوت الجهاز</button>' : ''}</div>
      <div id="mrTracks"><select id="mpTrack" aria-label="المقطع"></select>
        <div class="mp-ctrl"><button class="mb-btn" id="mpPrev" aria-label="المقطع السابق">${icon('skipPrev')}</button><button class="mb-btn primary mp-main" id="mpPlay" aria-label="تشغيل">${icon('play')}</button><button class="mb-btn" id="mpNext" aria-label="المقطع التالي">${icon('skipNext')}</button><button class="mb-btn" id="mpLoop" aria-label="تكرار المقطع" aria-pressed="false">${icon('repeat')}</button><select id="mpRate" aria-label="السرعة" style="width:auto"><option value=".75">×0.75</option><option value="1">×1</option><option value="1.25">×1.25</option><option value="1.5">×1.5</option></select></div>
        <div class="mp-prog"><span id="mpCur">0:00</span><input type="range" id="mpSeek" min="0" max="1000" value="0" aria-label="الموضع"><span id="mpDur">0:00</span></div>
        <div class="mp-ab"><button class="btn sm" id="mpA">بداية التكرار</button><button class="btn sm" id="mpB">نهاية التكرار</button><button class="btn sm ghost" id="mpAx" hidden>إلغاء</button></div><p class="small muted" id="mpAb"></p><p class="small muted" id="mpStatus"></p></div>` : ''}
      <div id="mrDevBox">${hasAudio ? '' : '<h3>الاستماع</h3>'}<p class="small muted">${hasAudio ? '' : 'لا يوجد تسجيل لهذا المتن بعد. '}صوت الجهاز آلي، يقرأ ${poem ? 'بيتاً بيتاً' : isHadith(m) ? 'حديثاً حديثاً' : 'فقرة فقرة'}؛ فاعتمد في الضبط على النص المكتوب.</p><div class="mr-rep"><span>كرّر كل ${poem ? 'بيت' : isHadith(m) ? 'حديث' : 'فقرة'}</span>${[1, 3, 5, 10].map(n => `<button class="chip" data-rep="${n}">${arNum(n)}</button>`).join('')}</div></div>
    </section>
  </div>`;
  const main = $('#mrMain'), tool = $('#mrTool'), shade = $('#mrShade');

  // ---------- عرض النص ----------
  const pill = (t) => `<div class="mr-pill"><span>${esc(t)}</span></div>`;
  const block = ([a, b]) => { let h = '', si = -1; for (let i = a; i <= b; i++) { const it = items[i - 1]; if (it.si !== si) { if (si >= 0) h += '</div>'; si = it.si; h += `<section id="sec${si}">${pill(m.sections[si].title)}</section><div class="mr-text" data-sec="${si}">`; }
    h += `<div class="mr-v ${poem ? 'poem' : ''}" data-i="${i}" tabindex="0" role="button"><span class="n">${arNum(i)}</span><span class="tx">${poem ? `<span class="h1">${esc(it.p[0])}</span><span class="h2">${esc(it.p[1] || '')}</span>` : esc(it.p[0])}</span></div>${notes[i] ? `<div class="mr-note" data-note="${i}">${NOTE}<span>${esc(notes[i])}</span></div>` : ''}${m.sharh?.v?.[i] ? `<details class="mr-sharh"><summary>الشرح</summary><p>${esc(m.sharh.v[i])}</p></details>` : ''}`; } return h + (si >= 0 ? '</div>' : ''); };
  const hideBar = () => poem ? `<div class="seg mr-hide" id="mtHide"><button data-h="0">كامل</button><button data-h="2">أخفِ العجز</button><button data-h="1">أخفِ الصدر</button></div>` : `<div class="seg mr-hide" id="mtHide"><button data-h="0">كامل</button><button data-h="2">أخفِ النص</button></div>`;
  const applyHide = () => { $$('#mtHide button').forEach(c => c.classList.toggle('on', +c.dataset.h === st.hide)); $$('.mr-v', main).forEach(v => { v.classList.toggle('hide', st.hide === 2); v.classList.toggle('hide1', st.hide === 1); }); };
  const applySize = () => main.style.setProperty('--mt', st.size + 'px');
  const U = (n) => amount(m, n), spanTx = ([a, b]) => a === b ? `${one} ${arNum(a)}` : `${many} ${arNum(a)} إلى ${arNum(b)}`;

  // شريط الخطة: المقدار ظاهر دائماً ويتغير بضغطة، والتبديل بين ورد اليوم والمتن كاملاً
  const AM = poem ? [1, 2, 3, 5, 10, 15, 20] : [1, 2, 3, 4, 5, 7, 10];
  const planBar = (p) => `<section class="mr-plan"><div class="seg"><button data-w="day" class="${!st.full && !custom && !at ? 'on' : ''}">ورد اليوم</button><button data-w="all" class="${st.full && !custom || (at && !custom) ? 'on' : ''}">المتن كاملاً</button></div>
    <button class="mr-amt" data-w="pick" aria-expanded="${pick}"><span>أحفظ كل يوم</span><b>${U(p.per)}</b><i>${pick ? 'إغلاق' : 'تغيير'}</i></button>
    ${pick ? `<div class="mr-pick" role="group" aria-label="المقدار اليومي">${AM.map(n => `<button data-amt="${n}" class="${n === p.per ? 'on' : ''}" aria-label="${U(n)}">${arNum(n)}</button>`).join('')}<button data-a="edit" class="tx">غيره</button></div>` : ''}</section>`;
  function paint() {
    shutTool(); stopDev(); const p = plan(), T = todayTasks(M);
    $$('.mr-tabs button').forEach(b => { const on = b.dataset.t === tab; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); });
    let ok = false, showCnt = tab !== 'done';
    if (tab === 'hifz') {
      const R = range(), t = T.find(x => x.k === 'new'), whole = R[0] === 1 && R[1] === N && !(p && !st.full && !custom && p.per >= N);
      if (!p && !custom) main.innerHTML = `<section class="mr-start"><h2>كم تحفظ كل يوم؟</h2><p>اختر المقدار فيظهر لك ورد اليوم وحده، وتأتيك المراجعة من نفسها.</p><div>${(poem ? [2, 3, 5, 10] : [1, 2, 3, 5]).map(n => `<button data-per="${n}">${U(n)}</button>`).join('')}</div><button class="mr-lnk" data-a="plan">خطة بأيام ومقدار آخر</button></section>${X.rumuzPanel && m.id === 'shatibiyya' ? X.rumuzPanel() : ''}${block(R)}`;
      else if (p?.type === 'hifz' && t?.done && !st.full && !custom) main.innerHTML = `${planBar(p)}<section class="mr-fin"><span>${icon('check')}</span><h2>أتممت ورد اليوم</h2><p>حفظت ${spanTx(t.r)}. بارك الله لك فيه.</p><div><button class="btn primary" data-a="reciteR" data-r="${t.r.join(',')}">${icon('mic')}<span>سمّع ما حفظت</span></button>${T.some(x => x.k !== 'new' && !x.done) ? '<button class="btn" data-a="goRev">راجع القديم</button>' : ''}${p.next <= N ? '<button class="btn" data-a="more">ورد إضافي</button>' : ''}<button class="btn ghost" data-a="undo">تراجع</button></div></section>${block(t.r)}`;
      else { main.innerHTML = `${p?.type === 'hifz' ? planBar(p) : ''}${custom ? `<p class="mr-cap">${spanTx(custom)} <button class="mr-lnk" data-a="uncustom">${p ? 'عد إلى ورد اليوم' : 'عد إلى المتن'}</button></p>` : p?.type === 'rev' ? '<p class="mr-cap">خطتك على هذا المتن مراجعة، ووردها في قسم «المراجعة».</p>' : ''}${block(R)}`; ok = !!t && !t.done && !whole && p?.type === 'hifz' && !custom && !st.full; }
      if ($('#rz')) X.bindRumuz?.(main);
    } else if (tab === 'rev') {
      const L = custom ? [{ k: '', t: 'مقطع محدد', r: custom }] : p?.type === 'rev' ? T : T.filter(x => x.k !== 'new');
      const cur = L.find(x => !x.done) || L[0];
      main.innerHTML = !L.length ? `<div class="empty">${p ? 'لا مراجعة اليوم. تظهر هنا بعد أن تحفظ أول ورد.' : 'تظهر المراجعة هنا بعد أن تبدأ الحفظ.'}</div>${p ? '' : '<p class="mr-c"><button class="btn primary" data-a="plan">ابدأ خطة حفظ أو مراجعة</button></p>'}`
        : `<div class="mr-rev">${L.map(x => `<button data-rv="${x.k}" class="${x === cur ? 'on' : ''} ${x.done ? 'ok' : ''}">${x.done ? icon('check') : ''}<b>${x.t}</b><small>${spanTx(x.r)}</small></button>`).join('')}</div>${hideBar()}${block(cur.r)}`;
      main.dataset.rv = cur?.k || ''; ok = !!cur && !!cur.k && !cur.done;
    } else renderDone(p);
    applySize(); if (tab === 'rev') applyHide();
    $('#mrFloat').hidden = !showCnt || !$('.mr-v', main); $('#mrOk').hidden = !ok; paintCnt(); paintPlay();
  }

  // ---------- الإنجاز ----------
  function renderDone(p) {
    const best = store.get('matnBest:' + m.id) || {}, next = p?.type === 'hifz' ? p.next - 1 : 0, pct = Math.round(next / N * 100), now = new Date(), logs = p?.log || {};
    let streak = 0; for (let i = logs[todayKey()]?.new ? 0 : 1; i < 400; i++) { const d = addDays(now, -i); if (logs[todayKey(d)]?.new) streak++; else if (!p || p.days.includes(d.getDay())) break; }
    const days = [...Array(35)].map((_, i) => addDays(now, i - 34)), e = p && endDate(p, M), reps = store.get('matnRepAll:' + m.id, 0);
    main.innerHTML = `<section class="mr-ring" style="--p:${pct}"><div><b>${arNum(pct)}٪</b><small>${arNum(next)} من ${arNum(N)}</small></div></section>
      <div class="mr-stats"><div><b>${arNum(N - next)}</b><small>بقي عليك</small></div><div><b>${arNum(streak)}</b><small>أيام متتابعة</small></div><div><b>${arNum(reps)}</b><small>مرات التكرار</small></div></div>
      ${p ? `<p class="mr-c">${p.type === 'hifz' ? (next >= N ? 'أتممت حفظ المتن، والحمد لله.' : 'تختمه بإذن الله في') : 'تُتمّ دورة المراجعة في'} ${next >= N && p.type === 'hifz' ? '' : e ? `<b>${new Intl.DateTimeFormat(uiLoc('ar-SA-u-ca-islamic-umalqura'), { day: 'numeric', month: 'long', year: 'numeric' }).format(e)}</b>` : ''}</p>` : `<p class="mr-c"><button class="btn primary" data-a="plan">ابدأ خطة ليُحسب إنجازك</button></p>`}
      <h2 class="mr-h">آخر خمسة أسابيع</h2><div class="mr-cal">${days.map(d => { const l = logs[todayKey(d)]; return `<i class="${l?.new ? 'ok' : l ? 'half' : ''} ${todayKey(d) === todayKey() ? 'now' : ''}" title="${todayKey(d)}">${arNum(d.getDate())}</i>`; }).join('')}</div>
      <h2 class="mr-h">الأبواب</h2><div class="mr-secs">${m.sections.map((s, i) => { const L = items.filter(x => x.si === i), a = L[0]?.i || 1, z = L.at(-1)?.i || 1, k = Math.max(0, Math.min(z, next) - a + 1), q = L.filter(x => best[x.i]).length; return `<button data-sec="${a},${z}"><span><b>${esc(s.title)}</b><small>${U(L.length)}${q ? `، سمّعت ${arNum(q)}` : ''}</small></span><i style="--w:${Math.round(k / Math.max(1, L.length) * 100)}%"></i>${k >= L.length ? icon('check') : ''}</button>`; }).join('')}</div>`;
  }

  // ---------- العدّاد ----------
  const repK = 'matnRep:' + m.id, rep = () => { const x = store.get(repK, {}); return x.d === todayKey() ? x.n : 0; };
  const paintCnt = () => { $('#mrN').textContent = arNum(rep()); $('#mrCnt').classList.toggle('shut', !st.cOpen); };
  $('#mrCnt').onclick = (e) => { const c = e.target.closest('[data-c]')?.dataset.c; if (!c) return; if (c === 'inc') { store.set(repK, { d: todayKey(), n: rep() + 1 }); store.set('matnRepAll:' + m.id, store.get('matnRepAll:' + m.id, 0) + 1); navigator.vibrate?.(12); } if (c === 'zero') store.set(repK, { d: todayKey(), n: 0 }); if (c === 'fold') { st.cOpen = !st.cOpen; save(); } paintCnt(); };
  $('#mrOk').onclick = () => { const k = tab === 'hifz' ? 'new' : main.dataset.rv; markPlan(M, k); store.set(repK, { d: todayKey(), n: 0 }); navigator.vibrate?.([15, 40, 15]); paint(); scrollTo({ top: 0, behavior: 'smooth' }); };

  // ---------- أدوات البيت ----------
  const shutTool = () => { tool.hidden = true; $('.mr-v.sel', main)?.classList.remove('sel'); sel = 0; };
  const openTool = (el) => {
    const i = +el.dataset.i; if (sel === i) { shutTool(); return; } $('.mr-v.sel', main)?.classList.remove('sel'); el.classList.add('sel'); sel = i; st.cur = i; save();
    tool.hidden = false; const r = el.getBoundingClientRect(), h = tool.offsetHeight + 12, top = r.top - h > ($('.mr-top').getBoundingClientRect().bottom - 60) && r.top - h > 4; tool.classList.toggle('below', !top); tool.style.top = `${scrollY + (top ? r.top - h : Math.min(r.bottom, innerHeight - 150) + 12)}px`;
  };
  tool.onclick = (e) => {
    const v = e.target.closest('[data-v]')?.dataset.v, it = items[sel - 1]; if (!v || !it) return;
    if (v === 'copy') copy(`${text(it)}\n(${cite(it)})`);
    if (v === 'share') { const t = `${text(it)}\n\n${cite(it)}\n${SITE}`; navigator.share ? navigator.share({ text: t }).catch(() => {}) : copy(t); }
    if (v === 'pdf') printDoc([it.i, it.i]);
    if (v === 'play') { if (!st.dev && player.has(it.si)) { player.section(it.si); toast('التسجيل للباب كاملاً، فيبدأ من أوله'); } else speakFrom(it.i, it.i); }
    if (v === 'note') { const d = modal(`ملاحظة على ${one} ${arNum(it.i)}`, `<textarea id="mrNt" rows="5" placeholder="اكتب فائدة أو ضبط كلمة أو شرحاً مختصراً">${esc(notes[it.i] || '')}</textarea><div class="q-acts"><button class="btn primary" id="mrNs">${icon('check')}<span>احفظ</span></button></div>`); $('#mrNt').focus(); $('#mrNs').onclick = () => { const x = $('#mrNt').value.trim(); if (x) notes[it.i] = x; else delete notes[it.i]; store.set('matnNotes:' + m.id, notes); d.close(); const y = scrollY; paint(); scrollTo(0, y); toast(x ? 'حُفظت الملاحظة' : 'حُذفت الملاحظة'); }; return; }
    shutTool();
  };
  main.addEventListener('click', (e) => {
    const b = e.target.closest('button'), h = e.target.closest('[data-h]');
    if (h) { st.hide = +h.dataset.h; save(); applyHide(); return; }
    if (b?.dataset.w) { const w = b.dataset.w; if (w === 'pick') pick = !pick; else { st.full = w === 'all'; custom = null; at = 0; save(); } paint(); if (w !== 'pick') scrollTo(0, 0); return; }
    if (b?.dataset.amt) { const n = +b.dataset.amt, fin = planDone(plan(), todayKey()); setPer(m.id, n); pick = false; st.full = false; custom = null; at = 0; save(); paint(); scrollTo(0, 0); toast(fin ? `صار مقدارك ${U(n)}، من وردك القادم` : `صار وردك اليوم ${U(n)}`); return; }
    if (b?.dataset.per) { quickPlan(M, +b.dataset.per); st.full = false; save(); paint(); scrollTo(0, 0); toast('بدأت خطتك. هذا وردك اليوم'); return; }
    if (b?.dataset.rv != null && b.dataset.rv !== undefined && 'rv' in b.dataset) { const t = todayTasks(M).find(x => x.k === b.dataset.rv); if (t) { $$('.mr-rev button').forEach(x => x.classList.toggle('on', x === b)); $$('.mr-text, .mr-pill', main).forEach(x => x.remove()); $$('section[id^=sec]', main).forEach(x => x.remove()); main.insertAdjacentHTML('beforeend', block(t.r)); main.dataset.rv = t.k; $('#mrOk').hidden = t.done; applyHide(); } return; }
    if (b?.dataset.sec) { custom = b.dataset.sec.split(',').map(Number); tab = 'hifz'; paint(); scrollTo(0, 0); return; }
    if (b?.dataset.a) return act(b.dataset.a, b);
    if (e.target.closest('details, .rz')) return;
    const v = e.target.closest('.mr-v'); if (!v) { shutTool(); return; }
    if ((v.classList.contains('hide') || v.classList.contains('hide1'))) { v.classList.remove('hide', 'hide1'); setTimeout(() => alive && applyHide(), 4000); return; }
    openTool(v);
  });
  main.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.classList.contains('mr-v')) { e.preventDefault(); openTool(e.target); } });

  // ---------- الصوت ----------
  let dev = null;
  const stopDev = () => { if (!dev) return; dev = null; synth?.cancel(); $('.mr-v.say', main)?.classList.remove('say'); paintPlay(); };
  function speakFrom(a, b) {
    if (!synth) { toast('جهازك لا يدعم القراءة الصوتية'); return; } player?.pause(); synth.cancel(); const me = dev = { i: a, b, k: 0 };
    const go = () => { if (dev !== me || !alive) return; if (me.i > me.b) { stopDev(); return; } const it = items[me.i - 1]; $('.mr-v.say', main)?.classList.remove('say'); const el = $(`.mr-v[data-i="${me.i}"]`, main); el?.classList.add('say'); if (!me.k) el?.scrollIntoView({ block: 'center', behavior: 'smooth' });
      const u = new SpeechSynthesisUtterance(it.p.join('، ')); u.lang = 'ar-SA'; u.rate = .82 * st.rate; const V = synth.getVoices().filter(v => /^ar/i.test(v.lang)); if (V.length) u.voice = V.find(v => /majed|maged|naayf|hamed/i.test(v.name)) || V[0]; let fin = false; const nx = () => { if (fin) return; fin = true; if (++me.k >= st.rep) { me.k = 0; me.i++; } setTimeout(go, 350); }; u.onend = nx; u.onerror = (e) => { if (/interrupted|canceled/.test(e.error)) return; if (dev === me) { stopDev(); toast('تعذّر صوت الجهاز. قد لا يكون فيه صوت عربي.'); } }; synth.speak(u); };
    go(); paintPlay();
  }
  function paintPlay() {
    const on = dev || (!st.dev && player?.playing()); $('.mr-pp[data-a="play"]').innerHTML = icon(on ? 'pause' : 'play');
    $('#mrRd').textContent = st.dev ? 'صوت الجهاز' : player?.name() || ''; $('#mrPlay').classList.toggle('off', st.noPlayer); $('.mr').classList.toggle('noplay', st.noPlayer);
    $('#mrDev')?.classList.toggle('on', st.dev); if ($('#mrTracks')) $('#mrTracks').hidden = st.dev; $('#mrDevBox').hidden = !st.dev; $$('[data-rep]').forEach(b => b.classList.toggle('on', +b.dataset.rep === st.rep)); if (st.dev) $$('#mpReaders [data-r]').forEach(b => b.classList.remove('on'));
  }
  if (hasAudio) { player = mountPlayer(m, st, save, main, () => alive, () => paintPlay()); }
  $('#mrDev')?.addEventListener('click', (e) => { e.stopPropagation(); player.pause(); st.dev = true; save(); paintPlay(); });
  $('#mpReaders')?.addEventListener('click', (e) => { if (e.target.closest('[data-r]')) { stopDev(); st.dev = false; save(); paintPlay(); } }, true);
  $('#mrAudio').addEventListener('click', (e) => { const b = e.target.closest('[data-rep]'); if (b) { st.rep = +b.dataset.rep; save(); paintPlay(); } });
  const sheet = (el, on) => { $$('.mr-sheet').forEach(x => { if (x.id === 'mrAudio') x.hidden = true; else x.remove(); }); if (on) el.hidden = false; shade.hidden = !on; };
  shade.onclick = () => sheet(null, false);

  // ---------- القائمة والأوامر ----------
  function menu() {
    const p = plan(), el = document.createElement('section'); el.className = 'mr-sheet mr-menu';
    const tile = ([a, t, ic]) => `<button data-a="${a}">${ic.startsWith('<') ? ic : icon(ic)}<span>${t}</span></button>`, set = (h, L) => `<h3>${h}</h3><div class="mr-tiles">${L.map(tile).join('')}</div>`;
    el.innerHTML = `<div class="mr-grab"></div>
      ${set('خطتي', p ? [['today', 'ورد اليوم', 'book'], ['edit', 'تعديل الخطة', NOTE], ['drop', 'حذف الخطة', 'trash']] : [['plan', 'إنشاء خطة', 'plus']])}
      ${set('المتن', [['find', 'بحث', 'search'], ['info', 'عن المتن', 'info'], ['hidePlayer', st.noPlayer ? 'إظهار الصوت' : 'إخفاء الصوت', 'music']])}
      <h3>حجم الخط</h3><div class="mt-size big"><span>أ</span><input type="range" id="mtSize" min="16" max="38" value="${st.size}" aria-label="حجم الخط"><b>أ</b></div>`;
    sheet(null, false); $('.mr').append(el); shade.hidden = false; $('#mtSize').oninput = (e) => { st.size = +e.target.value; save(); applySize(); };
    el.onclick = (e) => { const b = e.target.closest('[data-a]'); if (b) { sheet(null, false); act(b.dataset.a, b); } };
  }
  function act(a, b) {
    const p = plan();
    if (a === 'menu') menu();
    else if (a === 'pdf') printDoc(tab === 'hifz' ? range() : [1, N]);
    else if (a === 'play') { if (st.dev) { if (dev) stopDev(); else { const V = $$('.mr-v', main).map(x => +x.dataset.i); if (V.length) speakFrom(sel || V[0], V.at(-1)); } } else { const si = $('.mr-text', main)?.dataset.sec; if (!player.playing() && player.fresh() && si != null && player.has(+si)) player.section(+si); else player.toggle(); } }
    else if (a === 'readers') sheet($('#mrAudio'), true);
    else if (a === 'recite') recite(tab === 'done' ? [1, Math.min(N, 5)] : (() => { const V = $$('.mr-v', main).map(x => +x.dataset.i); return V.length && V.length <= 40 ? [V[0], V.at(-1)] : [st.cur || 1, Math.min(N, (st.cur || 1) + (poem ? 9 : 2))]; })());
    else if (a === 'reciteR') recite(b.dataset.r.split(',').map(Number));
    else if (a === 'hidePlayer') { st.noPlayer = !st.noPlayer; player?.pause(); stopDev(); save(); paintPlay(); }
    else if (a === 'uncustom') { custom = null; at = 0; paint(); scrollTo(0, 0); }
    else if (a === 'goRev') { tab = 'rev'; paint(); scrollTo(0, 0); }
    else if (a === 'more') { setToday(M, p.next, p.per); paint(); scrollTo(0, 0); }
    else if (a === 'undo') { markPlan(M, 'new'); paint(); }
    else if (a === 'plan') newPlan(index, m.id, () => { st.full = false; save(); custom = null; at = 0; if (plan()?.type === 'rev') tab = 'rev'; paint(); scrollTo(0, 0); });
    else if (a === 'edit') newPlan(index, m.id, () => { st.full = false; save(); custom = null; at = 0; pick = false; tab = plan()?.type === 'rev' ? 'rev' : 'hifz'; paint(); scrollTo(0, 0); }, p);
    else if (a === 'drop') { if (confirm(tr(`حذف خطة «${m.title}» وسجلّها؟`))) { dropPlan(m.id); st.full = false; save(); custom = null; at = 0; tab = 'hifz'; paint(); scrollTo(0, 0); toast('حُذفت الخطة'); } }
    else if (a === 'today') { let n = p.tmp?.d === todayKey() ? p.tmp.n : p.per; const d = modal('تغيير ورد اليوم', `<form id="mrTd" class="pl-form"><label>أبدأ من رقم<input type="text" data-num autocomplete="off" id="mrTf" min="1" max="${N}" value="${Math.min(N, p.type === 'hifz' && planDone(p, todayKey()) ? p.log[todayKey()].new[0] : p.next)}" inputmode="numeric"></label><div class="pl-step"><span>مقدار اليوم</span><button type="button" class="btn sm" data-s="-1" aria-label="أقل">${icon('minus')}</button><b id="mrTn">${U(n)}</b><button type="button" class="btn sm" data-s="1" aria-label="أكثر">${icon('plus')}</button></div><p class="small muted">التغيير لهذا اليوم وحده، وتبقى خطتك كما هي.</p><button class="btn primary" type="submit">${icon('check')}<span>غيّر</span></button></form>`); $('#mrTd').onclick = (e) => { const s = e.target.closest('[data-s]'); if (s) { n = Math.max(1, Math.min(100, n + +s.dataset.s)); $('#mrTn').textContent = U(n); } }; $('#mrTd').onsubmit = (e) => { e.preventDefault(); setToday(M, +$('#mrTf').value || 1, n); d.close(); st.full = false; custom = null; at = 0; save(); tab = p.type === 'rev' ? 'rev' : 'hifz'; paint(); scrollTo(0, 0); }; }
    else if (a === 'find') { const d = modal('بحث داخل المتن', `<label class="mt-search">${icon('search')}<input type="search" id="mtFind" placeholder="كلمة أو أكثر"></label><div class="mr-find" id="mrF"></div><h4>الأبواب</h4><div class="mr-find">${m.sections.map((s, i) => { const L = items.filter(x => x.si === i); return L.length ? `<button data-go="${L[0].i},${L.at(-1).i}"><b>${esc(s.title)}</b></button>` : ''; }).join('')}</div>`); $('#mtFind').oninput = (e) => { const q = normAr(e.target.value).trim(); $('#mrF').innerHTML = q.length < 2 ? '' : items.filter(x => normAr(x.p.join(' ')).includes(q)).slice(0, 30).map(x => `<button data-go="${x.i},${x.i}"><small>${arNum(x.i)}</small><span>${esc(x.p.join(' * ').slice(0, 130))}</span></button>`).join('') || '<p class="muted">لا نتيجة.</p>'; }; d.body.onclick = (e) => { const g = e.target.closest('[data-go]'); if (g) { const [x, y] = g.dataset.go.split(',').map(Number); custom = x === y ? [Math.max(1, x - 2), Math.min(N, x + 2)] : [x, y]; tab = 'hifz'; d.close(); paint(); scrollTo(0, 0); if (x === y) $(`.mr-v[data-i="${x}"]`, main)?.classList.add('say'); } }; }
    else if (a === 'info') modal(m.title, `<p>${esc(m.full)}</p><p>${esc(arNum(m.author))}</p><p class="muted">${U(N)}، ${arNum(m.sections.length)} باباً، ${DIA[m.dia] || ''}</p><p class="small muted">المصدر: ${esc(m.source)}.${hasAudio ? ' التسجيلات بأصوات قرّائها من أرشيف الإنترنت والألوكة، وتُشغَّل من مصادرها.' : ''}${m.sharh ? `<br>الشرح: ${esc(m.sharh.scope)}` : ''}</p>`);
  }
  $('.mr-top').onclick = (e) => { const t = e.target.closest('[data-t]'), a = e.target.closest('[data-a]'); if (t) { closeRec(); if (tab !== t.dataset.t) custom = null; tab = t.dataset.t; paint(); scrollTo(0, 0); } if (a) act(a.dataset.a, a); };
  $('#mrPlay').onclick = (e) => { const a = e.target.closest('[data-a]'); if (a) act(a.dataset.a, a); };

  // ---------- التسميع ----------
  const closeRec = () => { if (!recCleanup) return; recCleanup(); recCleanup = null; $('#mtRecite').hidden = true; main.hidden = false; $('.mr').classList.remove('rec'); };
  function recite([a, b]) { shutTool(); stopDev(); player?.pause(); closeRec(); main.hidden = true; $('#mtRecite').hidden = false; $('.mr').classList.add('rec'); recCleanup = mountRecite($('#mtRecite'), m, { sec: items[a - 1].si, from: a, n: b - a + 1, onExit: () => { closeRec(); paint(); } }) || (() => {}); scrollTo(0, 0); }

  // ---------- PDF ----------
  function printDoc([a, b]) {
    const d = document.createElement('div'); d.className = 'print-doc'; d.innerHTML = `<h1>${esc(m.title)}</h1><p class="by">${esc(arNum(m.author))}</p>${block([a, b]).replace(/ tabindex="0" role="button"/g, '')}<p class="ft">${SITE}</p>`; document.body.append(d); document.documentElement.classList.add('printing');
    const end = () => { d.remove(); document.documentElement.classList.remove('printing'); removeEventListener('afterprint', end); }; addEventListener('afterprint', end); toast('من نافذة الطباعة اختر «حفظ PDF»'); setTimeout(() => { print(); setTimeout(end, 60000); }, 350);
  }

  paint();
  if (startMode === 'recite') recite(at ? [at, to || Math.min(N, at + 4)] : range()[1] - range()[0] < 40 ? range() : [1, Math.min(N, poem ? 10 : 3)]);
  else if (startMode === 'listen' && !st.noPlayer) sheet($('#mrAudio'), true);
  else if (at && !to) requestAnimationFrame(() => { const v = $(`.mr-v[data-i="${at}"]`, main); v?.scrollIntoView({ block: 'center' }); v?.classList.add('say'); });
  else scrollTo(0, 0);
  return () => { alive = false; document.body.classList.remove('mr-on'); recCleanup?.(); stopDev(); player?.destroy(); $$('.print-doc').forEach(x => x.remove()); };
}
const SVG = (d) => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
const NOTE = SVG('<path d="M13 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-6"/><path d="M18.4 3.6a2 2 0 0 1 2.9 2.9L13 14.8l-3.8 1 1-3.8z"/>');
const COPY = SVG('<rect x="8" y="8" width="12" height="13" rx="2"/><path d="M16 5a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2"/>');

function mountPlayer(m, st, save, bodyEl, alive, onState) {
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
    onState();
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
  audio.addEventListener('play', () => { $('#mpPlay').innerHTML = icon('pause'); onState(true); });
  audio.addEventListener('pause', () => { if (alive()) { $('#mpPlay').innerHTML = icon('play'); onState(false); } });
  audio.addEventListener('timeupdate', () => {
    if (!alive()) return;
    if (ab.b != null && audio.currentTime >= ab.b) audio.currentTime = ab.a;
    $('#mpCur').textContent = fmt(audio.currentTime); $('#mpDur').textContent = fmt(audio.duration);
    if (audio.duration) $('#mpSeek').value = Math.round(audio.currentTime / audio.duration * 1000);
  });
  audio.addEventListener('waiting', () => { if (alive()) $('#mpStatus').textContent = 'جارٍ التحميل…'; });
  // شاشة القفل
  let quiet = 0; const keys = { play: () => audio.play().catch(() => {}), pause: () => audio.pause(), next: () => load(st.track + 1, true), prev: () => load(st.track - 1, true), stop: () => { audio.pause(); clearTimeout(quiet); ended(keys); } };
  const tell = (on) => { const tr = tracks()[st.track]; playing({ title: tracks().length > 1 ? `${m.title}، ${tr.t}` : m.title, sub: reader().reader, on }, keys); };
  audio.addEventListener('playing', () => { const tr = tracks()[st.track]; if ($('#mpStatus')) $('#mpStatus').textContent = `${reader().reader} — ${tr.t}`; clearTimeout(quiet); tell(true); });
  audio.addEventListener('pause', () => { clearTimeout(quiet); quiet = setTimeout(() => { if (alive() && audio.paused) tell(false); }, 900); });
  audio.addEventListener('ended', () => { if (st.loop) { audio.currentTime = 0; audio.play(); } else if (st.track < tracks().length - 1) load(st.track + 1, true); });
  audio.addEventListener('error', () => {
    if (!alive() || !audio.src) return;
    $('#mpPlay').innerHTML = icon('play');
    $('#mpStatus').innerHTML = `تعذّر تشغيل هذا المقطع من مصدره الآن. <a href="${esc(tracks()[st.track].u)}" target="_blank" rel="noopener">افتح الملف مباشرة ${icon('external')}</a>`;
  });
  fillTracks();
  return {
    name: () => reader().reader, fresh: () => !audio.src, playing: () => !audio.paused, toggle: () => $('#mpPlay').click(), has: (sec) => tracks().some(tr => tr.sec === sec),
    pause: () => audio.pause(),
    section: (s) => { const i = tracks().findIndex(tr => tr.sec === s); if (i >= 0) load(i, true); },
    destroy: () => { audio.pause(); clearTimeout(quiet); ended(keys); audio.removeAttribute('src'); audio.load(); },
  };
}

