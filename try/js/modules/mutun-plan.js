// =====================================================================
//  خطط المتون والورد اليومي: تختار المتن ومقدارك وأيامك، فيُقسَّم لك الحفظ،
//  ويُضاف إليه مراجعة قريبة (آخر ما حفظت) وبعيدة (دورة على القديم).
// =====================================================================
import { uiLoc } from '../core/i18n.js';
import { tr } from '../core/tr.js';
import { store, $, $$, esc, arNum, modal, toast, todayKey } from '../core/util.js';
import { icon } from '../core/icons.js';

const DAYS = ['الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
const KEY = 'matnPlans';
export const plans = () => store.get(KEY, []);
const put = (L) => store.set(KEY, L);
export const isHadith = (m) => m.kind === 'hadith' || m.id === 'umdat_ahkam';
const one = (m) => m.kind === 'poem' ? ['بيت', 'أبيات', 'بيتاً'] : isHadith(m) ? ['حديث', 'أحاديث', 'حديثاً'] : ['فقرة', 'فقرات', 'فقرة'];
const amount = (m, n) => { const u = one(m); return n === 1 ? `${u[0]} ${u[0] === 'فقرة' ? 'واحدة' : 'واحد'}` : n === 2 ? `${u[0].replace(/ة$/, 'ت')}ان` : `${arNum(n)} ${n <= 10 ? u[1] : u[2]}`; };
const span = (a, b) => a === b ? arNum(a) : `${arNum(a)} – ${arNum(b)}`;
const day0 = (d) => { const x = new Date(d); x.setHours(12, 0, 0, 0); return x; };
const add = (d, n) => { const x = day0(d); x.setDate(x.getDate() + n); return x; };

// ورد يوم واحد: ما أُنجز يُقرأ من السجل، وما بقي يُحسب من موضع الخطة
function tasks(p0, m, key, today) {
  const p = p0, log = p.log?.[key] || {}, out = [], per = p.tmp?.d === key ? p.tmp.n : p.per;   // tmp: مقدار غُيّر لهذا اليوم وحده
  const total = m.count, before = today ? p.next - 1 - (log.new ? log.new[1] - log.new[0] + 1 : 0) : 0;
  if (p.type === 'hifz') {
    const r = log.new || (today && p.next <= total ? [p.next, Math.min(total, p.next + per - 1)] : null);
    if (r) out.push({ k: 'new', t: 'الحفظ الجديد', r, done: !!log.new });
    if (before > 0 || log.near) { const r2 = log.near || [Math.max(1, before - p.per * 5 + 1), before]; out.push({ k: 'near', t: 'مراجعة القريب', r: r2, done: !!log.near }); }
    const old = before - p.per * 5;
    if (old > 0 || log.far) { const sz = Math.max(p.per * 4, Math.ceil(old / 7)), s = ((p.rev || 1) - 1) % Math.max(1, old) + 1; out.push({ k: 'far', t: 'مراجعة البعيد', r: log.far || [s, Math.min(old, s + sz - 1)], done: !!log.far }); }
  } else {
    const s = ((p.next || 1) - 1) % total + 1; out.push({ k: 'new', t: 'المراجعة', r: log.new || [s, Math.min(total, s + per - 1)], done: !!log.new });
  }
  return out;
}
const doneAll = (p, key) => { const l = p.log?.[key]; return !!l?.new; };

// تعليم مهمة اليوم (حفظ جديد، قريب، بعيد) أو التراجع عنها
export function markPlan(m, k) {
  const L = plans(), p = L.find(x => x.id === m.id), tk = todayKey(); if (!p) return false;
  p.log = p.log || {}; const T = tasks(p, m, tk, true), t = T.find(x => x.k === k), log = p.log[tk] = p.log[tk] || {}; if (!t) return false;
  if (log[k]) { if (k === 'new') { p.next = log.new[0]; if (p.type === 'rev' && log.wrap) { p.round = Math.max(0, (p.round || 1) - 1); delete log.wrap; } } if (k === 'far') p.rev = log.far[0]; delete log[k]; }
  else { log[k] = t.r; if (k === 'new') { p.next = t.r[1] + 1; if (p.type === 'rev' && p.next > m.count) { p.next = 1; p.round = (p.round || 0) + 1; log.wrap = 1; } } if (k === 'far') { const old = p.next - 1 - (log.new ? log.new[1] - log.new[0] + 1 : 0) - p.per * 5; p.rev = t.r[1] >= old ? 1 : t.r[1] + 1; } if (T.every(x => x.done || x.k === k)) toast('أتممت ورد هذا المتن اليوم'); }
  const ks = Object.keys(p.log).sort(); while (ks.length > 120) delete p.log[ks.shift()];
  put(L); return !!log[k];
}
export const planOf = (id) => plans().find(p => p.id === id);
export const todayTasks = (m) => { const p = planOf(m.id); return p ? tasks(p, m, todayKey(), true) : []; };
export const quickPlan = (m, per) => put([{ id: m.id, type: 'hifz', per, days: [0, 1, 2, 3, 4, 5, 6], next: 1, rev: 1, round: 0, made: Date.now(), log: {} }, ...plans().filter(p => p.id !== m.id)]);
export const dropPlan = (id) => put(plans().filter(p => p.id !== id));
/** تغيير ورد اليوم: من رقم كذا، وعدد كذا لهذا اليوم وحده. وإن كان ورد اليوم قد أُنجز بدأ ورداً إضافياً. */
export function setToday(m, from, n) {
  const L = plans(), p = L.find(x => x.id === m.id), k = todayKey(); if (!p) return;
  if (p.log?.[k]?.new) delete p.log[k].new;
  p.next = Math.max(1, Math.min(m.count, from)); p.tmp = { d: k, n: Math.max(1, n) }; put(L);
}
/** تغيير المقدار اليومي لخطة قائمة، ويسري على ورد اليوم إن لم يُنجز بعد */
export function setPer(id, n) { const L = plans(), p = L.find(x => x.id === id); if (!p) return; p.per = Math.max(1, Math.min(100, n)); delete p.tmp; put(L); }
export const planDone = (p, key) => !!p?.log?.[key]?.new;
/** تاريخ الختام المتوقع بحسب المقدار والأيام */
export function endDate(p, m) {
  const n = Math.ceil((p.type === 'hifz' ? Math.max(0, m.count - p.next + 1) : m.count) / p.per); let d = new Date(), k = planDone(p, todayKey()) ? -1 : 0, g = 0;
  if (!p.days.length) return null; while (g++ < 9000) { if (p.days.includes(d.getDay()) && ++k >= n) break; d = add(d, 1); } return d;
}
export { amount, one, add as addDays, DAYS };

export function mountPlans(box, index, arg) {
  const byId = (id) => index.find(m => m.id === id), tk = todayKey(); let sel = tk;
  function render() {
    const L = plans().filter(p => byId(p.id)), now = new Date(), wk = [...Array(7)].map((_, i) => add(now, i - now.getDay()));
    const streak = (() => { let n = 0; for (let i = L.some(p => doneAll(p, tk)) ? 0 : 1; i < 400; i++) { const d = add(now, -i), k = todayKey(d); if (L.some(p => doneAll(p, k))) n++; else if (L.some(p => p.days.includes(d.getDay()) && todayKey(new Date(p.made)) <= k)) break; else if (i > 7) break; } return n; })();
    const cards = L.map(p => {
      const m = byId(p.id), d = new Date(sel + 'T12:00:00'), isT = sel === tk, on = p.days.includes(d.getDay()), T = on || p.log?.[sel] ? tasks(p, m, sel, isT) : [];
      const fin = p.type === 'hifz' && p.next > m.count, pct = p.type === 'hifz' ? Math.min(100, Math.round((p.next - 1) / m.count * 100)) : Math.round(((p.next - 1) % m.count) / m.count * 100);
      return `<article class="card pl" data-p="${p.id}">
        <header><a href="#mutun-${p.id}${p.type === 'rev' ? ':review' : ''}"><b>${esc(m.title)}</b></a><small>${p.type === 'hifz' ? 'خطة حفظ' : 'خطة مراجعة'}، ${amount(m, p.per)} في اليوم</small><button class="btn sm ghost" data-del="${p.id}" aria-label="حذف خطة ${esc(m.title)}">${icon('trash')}</button></header>
        <div class="pl-bar" role="img" aria-label="${arNum(pct)}٪"><i style="width:${pct}%"></i></div><p class="pl-pct">${fin ? 'أتممت حفظه، والحمد لله' : p.type === 'hifz' ? `حفظت ${arNum(p.next - 1)} من ${arNum(m.count)}` : `الدورة ${arNum((p.round || 0) + 1)}`}</p>
        ${T.length ? T.map(t => `<div class="pl-t ${t.done ? 'done' : ''}"><button class="pl-ck" data-ck="${t.k}" ${isT ? '' : 'disabled'} aria-pressed="${t.done}" aria-label="${t.done ? 'أُنجز' : 'علّم أنه أُنجز'}">${icon('check')}</button><span><b>${t.t}</b><small>${m.kind === 'poem' ? 'الأبيات' : isHadith(m) ? 'الأحاديث' : 'الفقرات'} ${span(...t.r)}</small></span>${m.kind === 'hadith' ? `<a class="btn sm" href="#hadith">اقرأ</a>` : `<a class="btn sm" href="#mutun-${p.id}:read:${t.r[0]}:${t.r[1]}">اقرأ</a><a class="btn sm primary" href="#mutun-${p.id}:recite:${t.r[0]}:${t.r[1]}">سمّع</a>`}</div>`).join('') : `<p class="muted small">${sel < tk ? 'لم يُسجَّل شيء في هذا اليوم.' : sel > tk && on ? `وردك: ${amount(m, p.per)}، ومعها المراجعة.` : 'لا ورد في هذا اليوم.'}</p>`}
      </article>`; }).join('');
    box.innerHTML = `
      <div class="pl-week" role="group" aria-label="أيام الأسبوع">${wk.map(d => { const k = todayKey(d), any = L.some(p => doneAll(p, k)); return `<button data-d="${k}" class="${k === sel ? 'on' : ''} ${k === tk ? 'now' : ''} ${any ? 'ok' : ''}" aria-label="${DAYS[d.getDay()]} ${arNum(d.getDate())}${any ? '، أُنجز' : ''}"><small>${DAYS[d.getDay()].replace('ال', '')}</small><b>${arNum(d.getDate())}</b></button>`; }).join('')}</div>
      ${streak > 1 ? `<p class="pl-streak">${icon('flame')} ${arNum(streak)} ${streak <= 10 ? 'أيام' : 'يوماً'} متتابعة، بارك الله فيك</p>` : ''}
      ${cards || '<div class="empty">لا خطة لك بعد. اختر متناً ومقداراً يناسبك، ونرتّب لك الحفظ والمراجعة كل يوم.</div>'}
      <button class="btn primary pl-new" id="plNew">${icon('plus')}<span>خطة جديدة</span></button>`;
  }
  const mark = (id, k) => { markPlan(byId(id), k); render(); };
  box.onclick = (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.d) { sel = b.dataset.d; render(); }
    if (b.id === 'plNew') newPlan(index, null, () => render());
    if (b.dataset.ck) mark(b.closest('[data-p]').dataset.p, b.dataset.ck);
    if (b.dataset.del) { const id = b.dataset.del, L = plans(); if (!confirm(tr(`حذف خطة «${byId(id).title}» وسجلّها؟`))) return; put(L.filter(p => p.id !== id)); render(); toast(`حُذفت خطة «${byId(id).title}»`); }
  };
  render(); if (arg) newPlan(index, arg, () => render());
  return () => { box.onclick = null; };
}

export function newPlan(index, id, done, edit = null) {
  const st = edit ? { type: edit.type, id: edit.id, per: edit.per, days: [...edit.days], from: edit.type === 'hifz' ? edit.next : 1 } : { type: 'hifz', id: id || 'tuhfa', per: 5, days: [0, 1, 2, 3, 4], from: 1 };
  const F = [...new Set(index.map(m => m.field))];
  const el = modal(edit ? 'تعديل الخطة' : 'خطة جديدة', `<form class="pl-form" id="plF">
    <div class="seg" id="plT"><button type="button" data-t="hifz">${icon('book')}حفظ جديد</button><button type="button" data-t="rev">${icon('repeat')}مراجعة</button></div>
    <label>المتن<select id="plM">${F.map(f => `<optgroup label="${esc(f)}">${index.filter(m => m.field === f).sort((a, b) => a.count - b.count).map(m => `<option value="${m.id}">${esc(m.title)} (${arNum(m.count)})</option>`).join('')}</optgroup>`).join('')}</select></label>
    <div class="pl-step"><span>المقدار في اليوم</span><button type="button" class="btn sm" data-s="-1" aria-label="أقل">${icon('minus')}</button><b id="plP"></b><button type="button" class="btn sm" data-s="1" aria-label="أكثر">${icon('plus')}</button></div>
    <label id="plFr">أبدأ من رقم<input type="text" data-num autocomplete="off" id="plS" min="1" value="1" inputmode="numeric"></label>
    <fieldset><legend>أيام الورد</legend><div class="pl-days">${DAYS.map((d, i) => `<button type="button" class="chip sm" data-w="${i}">${d}</button>`).join('')}</div></fieldset>
    <p class="pl-end" id="plE" aria-live="polite"></p>
    <button class="btn primary" type="submit">${icon('check')}<span>${edit ? 'احفظ التعديل' : 'ابدأ الخطة'}</span></button></form>`);
  const root = document, M = () => index.find(m => m.id === st.id);
  const paint = () => {
    const m = M(); $$('#plT button', root).forEach(b => b.classList.toggle('on', b.dataset.t === st.type));
    $$('.pl-days .chip', root).forEach(b => b.classList.toggle('on', st.days.includes(+b.dataset.w)));
    $('#plP').textContent = amount(m, st.per); $('#plS').max = m.count; $('#plFr').hidden = st.type !== 'hifz';
    const left = st.type === 'hifz' ? m.count - st.from + 1 : m.count, n = Math.ceil(left / st.per); let d = new Date(), k = 0, g = 0;
    if (st.days.length) while (g++ < 9000) { if (st.days.includes(d.getDay()) && ++k >= n) break; d = add(d, 1); }
    $('#plE').textContent = !st.days.length ? 'اختر يوماً واحداً على الأقل.' : `${st.type === 'hifz' ? 'تُتمّ الحفظ بإذن الله في' : 'تُتمّ الدورة الأولى في'} ${new Intl.DateTimeFormat(uiLoc('ar-SA-u-ca-islamic-umalqura'), { day: 'numeric', month: 'long', year: 'numeric' }).format(d)} (${arNum(n)} ${n >= 3 && n <= 10 ? 'أيام' : 'يوماً'} من الورد).`;
  };
  $('#plM').value = st.id; $('#plM').disabled = !!edit; $('#plS').value = st.from; $('#plM').onchange = (e) => { st.id = e.target.value; st.from = 1; $('#plS').value = 1; paint(); };
  $('#plS').oninput = (e) => { st.from = Math.max(1, Math.min(M().count, +e.target.value || 1)); paint(); };
  const F2 = $('#plF');
  F2.onclick = (e) => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.t) { st.type = b.dataset.t; st.per = st.type === 'rev' ? 20 : 5; paint(); } if (b.dataset.s) { const s = st.per >= 20 ? 5 : 1; st.per = Math.max(1, Math.min(100, st.per + b.dataset.s * (b.dataset.s < 0 && st.per === 20 ? 1 : s))); paint(); } if (b.dataset.w) { const w = +b.dataset.w; st.days = st.days.includes(w) ? st.days.filter(x => x !== w) : [...st.days, w]; paint(); } };
  F2.onsubmit = (e) => {
    e.preventDefault(); if (!st.days.length) { toast('اختر أيام الورد'); return; }
    if (edit) { const L = plans(), p = L.find(x => x.id === edit.id); if (p) { if (p.type !== st.type) { p.type = st.type; p.next = 1; p.round = 0; } p.per = st.per; p.days = st.days; if (st.type === 'hifz' && st.from !== edit.next) { p.next = st.from; const k = todayKey(); if (p.log?.[k]) delete p.log[k].new; } delete p.tmp; put(L); } el.close(); toast('حُفظ التعديل'); done?.(); return; }
    put([{ id: st.id, type: st.type, per: st.per, days: st.days, next: st.type === 'hifz' ? st.from : 1, rev: 1, round: 0, made: Date.now(), log: {} }, ...plans().filter(p => p.id !== st.id)]);
    el.close(); toast(`بدأت خطة «${M().title}»`); done?.();
  };
  paint();
}
// هل تغطي الخطة هذا المقطع اليوم؟ يُستعمل بعد التسميع لتعليم الورد تلقائياً
export function creditPlan(id, a, b) {
  const L = plans(), p = L.find(x => x.id === id); if (!p || p.type !== 'hifz') return false;
  const k = todayKey(); p.log = p.log || {}; const log = p.log[k] = p.log[k] || {}, per = p.tmp?.d === k ? p.tmp.n : p.per;
  if (log.new || a > p.next || b < p.next + per - 1) return false;
  log.new = [p.next, b]; p.next = b + 1; put(L); return true;
}
