// =====================================================================
//  زاد يومي — خطة الطاعات اليومية: مهام مقترحة ومخصصة، علامة إنجاز،
//  ونسبة الإتمام، وسلسلة الأيام المتتالية، وسجل الأسبوع. (اسم أصلي لمشكاة الهدى)
// =====================================================================
import { uiLoc } from '../core/i18n.js';
import { store, $, $$, esc, arNum, todayKey, toast, modal } from '../core/util.js';
import { icon } from '../core/icons.js';

const SLOTS = [['fajr', 'الفجر والصباح', 'sunrise'], ['day', 'النهار', 'sun'], ['eve', 'المساء', 'sunset'], ['night', 'الليل', 'moon'], ['any', 'في أي وقت', 'sparkle']];
const SUGGESTED = [
  { id: 'fajr', s: 'fajr', t: 'صلاة الفجر في وقتها', d: 'قال النبي صلى الله عليه وسلم: «من صلى الصبح فهو في ذمة الله» (مسلم).', link: '#times' },
  { id: 'sabah', s: 'fajr', t: 'أذكار الصباح', d: 'من حين يطلع الفجر إلى ارتفاع الشمس.', link: '#azkar-sabah' },
  { id: 'wird', s: 'fajr', t: 'وردي من القرآن', d: 'تابع خطة ختمتك اليومية.', link: '#khatma' },
  { id: 'duha', s: 'day', t: 'صلاة الضحى', d: 'ركعتان تجزئان عن صدقة كل سُلامى من البدن (مسلم).' },
  { id: 'five', s: 'day', t: 'الصلوات الخمس في أوقاتها', d: 'سُئل النبي صلى الله عليه وسلم: أي العمل أحب إلى الله؟ قال: «الصلاة على وقتها» (البخاري ومسلم).', link: '#times' },
  { id: 'rawatib', s: 'day', t: 'السنن الرواتب (١٢ ركعة)', d: 'قال النبي صلى الله عليه وسلم: «من صلى اثنتي عشرة ركعة في يوم وليلة بُني له بهن بيت في الجنة» (مسلم).' },
  { id: 'after', s: 'day', t: 'الأذكار بعد الصلوات', d: 'التسبيح والتحميد والتكبير ثلاثاً وثلاثين.', link: '#azkar-salah' },
  { id: 'masa', s: 'eve', t: 'أذكار المساء', d: 'من العصر إلى غروب الشمس، أو أول الليل.', link: '#azkar-masa' },
  { id: 'istighfar', s: 'any', t: 'الاستغفار مئة مرة', d: 'كان النبي صلى الله عليه وسلم يتوب إلى الله في اليوم مئة مرة (مسلم).', link: '#tasbih' },
  { id: 'subhan', s: 'any', t: 'سبحان الله وبحمده مئة مرة', d: 'قال النبي صلى الله عليه وسلم: «من قال سبحان الله وبحمده في يوم مئة مرة حُطّت خطاياه وإن كانت مثل زبد البحر» (البخاري).', link: '#tasbih' },
  { id: 'salat', s: 'any', t: 'الصلاة على النبي ﷺ', d: 'قال النبي صلى الله عليه وسلم: «من صلى عليّ واحدة صلى الله عليه عشراً» (مسلم).' },
  { id: 'sadaqa', s: 'any', t: 'صدقة ولو يسيرة', d: 'قال النبي صلى الله عليه وسلم: «اتقوا النار ولو بشق تمرة» (البخاري ومسلم).' },
  { id: 'birr', s: 'any', t: 'بر الوالدين وصلة الرحم', d: 'اتصال أو زيارة أو دعاء.' },
  { id: 'learn', s: 'any', t: 'تعلّم حديث أو آية مع معناها', d: 'قال النبي صلى الله عليه وسلم: «من سلك طريقاً يلتمس فيه علماً سهّل الله له به طريقاً إلى الجنة» (مسلم).', link: '#hadith' },
  { id: 'review', s: 'any', t: 'مراجعة الحفظ', d: 'اختبر حفظك بالتسميع الصوتي.', link: '#test' },
  { id: 'nawm', s: 'night', t: 'أذكار النوم', d: 'آية الكرسي والمعوذات وغيرها.', link: '#azkar-nawm' },
  { id: 'witr', s: 'night', t: 'صلاة الوتر', d: 'قال النبي صلى الله عليه وسلم: «اجعلوا آخر صلاتكم بالليل وتراً» (البخاري ومسلم).' },
  { id: 'qiyam', s: 'night', t: 'قيام الليل ولو ركعتين', d: 'قال النبي صلى الله عليه وسلم: «أفضل الصلاة بعد الفريضة صلاة الليل» (مسلم).' },
  { id: 'sahar', s: 'night', t: 'الدعاء والاستغفار وقت السحر', d: 'ينزل ربنا كل ليلة إلى السماء الدنيا حين يبقى ثلث الليل الآخر (البخاري ومسلم).' },
];
const DEFAULT_ON = ['fajr', 'sabah', 'wird', 'five', 'after', 'masa', 'istighfar', 'salat', 'nawm', 'witr'];

export function zadToday() {
  const st = load(); const day = todayKey(); const on = st.tasks.filter(t => t.on);
  const done = (st.days[day] || []).filter(id => on.some(t => t.id === id)).length;
  return { done, total: on.length, pct: on.length ? Math.round(done / on.length * 100) : 0 };
}
function load() {
  const st = store.get('zad', null) || { tasks: SUGGESTED.map(t => ({ id: t.id, on: DEFAULT_ON.includes(t.id) })), days: {} };
  // دمج أي مهام مقترحة جديدة
  for (const t of SUGGESTED) if (!st.tasks.some(x => x.id === t.id)) st.tasks.push({ id: t.id, on: false });
  st.tasks = st.tasks.map(x => ({ ...SUGGESTED.find(t => t.id === x.id), ...x }));
  return st;
}

export async function mount(view) {
  const st = load();
  const save = () => { const keep = Object.keys(st.days).sort().slice(-60); st.days = Object.fromEntries(keep.map(k => [k, st.days[k]])); store.set('zad', { tasks: st.tasks.map(({ id, on, custom, t, d, s }) => custom ? { id, on, custom, t, d, s } : { id, on }), days: st.days }); };
  const day = todayKey();
  if (!st.days[day]) st.days[day] = [];

  function streak() {
    let n = 0; const d = new Date();
    for (let i = 0; i < 60; i++) {
      const k = todayKey(d), done = (st.days[k] || []).length;
      if (done > 0) n++; else if (i > 0) break;
      d.setDate(d.getDate() - 1);
    }
    return n;
  }
  function week() {
    const out = []; const d = new Date(); d.setDate(d.getDate() - 6);
    const total = st.tasks.filter(t => t.on).length || 1;
    for (let i = 0; i < 7; i++) { const k = todayKey(d); out.push({ k, label: new Intl.DateTimeFormat(uiLoc('ar'), { weekday: 'short' }).format(d), pct: Math.min(100, Math.round((st.days[k] || []).length / total * 100)) }); d.setDate(d.getDate() + 1); }
    return out;
  }
  function render() {
    const on = st.tasks.filter(t => t.on), done = st.days[day];
    const n = on.filter(t => done.includes(t.id)).length, pct = on.length ? Math.round(n / on.length * 100) : 0;
    const C = 2 * Math.PI * 52;
    view.innerHTML = `
    <div class="page-head"><h1>زاد يومي</h1><p>خطتك اليومية من الطاعات: ضع علامة على ما أنجزت، وتابع تقدّمك يوماً بعد يوم.</p></div>
    <section class="zd-top card">
      <div class="zd-ring"><svg viewBox="0 0 120 120"><circle cx="60" cy="60" r="52" class="trk"/><circle cx="60" cy="60" r="52" class="prg" style="stroke-dasharray:${C};stroke-dashoffset:${C * (1 - pct / 100)}"/></svg><div><b>${arNum(pct)}٪</b><small>${arNum(n)} من ${arNum(on.length)}</small></div></div>
      <div class="zd-meta">
        <div class="zd-streak">${icon('flame')} <b>${arNum(streak())}</b> ${streak() === 1 ? 'يوم' : 'أيام'} متتالية</div>
        <div class="zd-week">${week().map(w => `<div class="zd-day ${w.k === day ? 'today' : ''}"><i style="height:${Math.max(4, w.pct)}%"></i><small>${esc(w.label)}</small></div>`).join('')}</div>
        <p class="small muted">${pct === 100 ? 'أتممت خطة اليوم — تقبّل الله منك.' : pct >= 50 ? 'أحسنت، واصل.' : 'قال النبي صلى الله عليه وسلم: «أحب الأعمال إلى الله أدومها وإن قلّ» (البخاري ومسلم).'}</p>
      </div>
    </section>
    ${SLOTS.map(([sid, sname, ic]) => { const list = on.filter(t => (t.s || 'any') === sid); return list.length ? `
      <section class="zd-slot"><h3><span>${icon(ic)}</span> ${esc(sname)}</h3>
        ${list.map(t => { const ok = done.includes(t.id); return `<label class="zd-task ${ok ? 'done' : ''}">
          <input type="checkbox" data-id="${esc(t.id)}" ${ok ? 'checked' : ''}><span class="zd-check" aria-hidden="true">${icon('check')}</span>
          <span class="zd-txt"><b>${esc(t.t)}</b>${t.d ? `<small>${esc(t.d)}</small>` : ''}</span>
          ${t.link ? `<a class="btn sm ghost" href="${t.link}">فتح</a>` : ''}</label>`; }).join('')}
      </section>` : ''; }).join('')}
    <div class="row" style="margin-top:14px"><button class="btn primary" id="zdAdd">${icon('plus')}<span>أضف مهمة</span></button><button class="btn" id="zdManage">تخصيص المهام</button></div>`;
    $$('input[data-id]', view).forEach(cb => cb.onchange = () => {
      const id = cb.dataset.id, arr = st.days[day];
      if (cb.checked) { if (!arr.includes(id)) arr.push(id); try { navigator.vibrate?.(15); } catch {} } else st.days[day] = arr.filter(x => x !== id);
      save(); render();
    });
    $('#zdAdd').onclick = addTask;
    $('#zdManage').onclick = manage;
  }
  function addTask() {
    const m = modal('مهمة جديدة', `<label class="field">المهمة<input id="ntT" maxlength="80" placeholder="مثال: قراءة سورة الكهف يوم الجمعة"></label>
      <label class="field">ملاحظة (اختياري)<input id="ntD" maxlength="140"></label>
      <label class="field">الوقت<select id="ntS">${SLOTS.map(([id, n]) => `<option value="${id}">${esc(n)}</option>`).join('')}</select></label>
      <div class="row" style="margin-top:10px"><button class="btn primary" id="ntOk">إضافة</button></div>`);
    $('#ntOk', m.body).onclick = () => {
      const t = $('#ntT', m.body).value.trim(); if (!t) return toast('اكتب اسم المهمة');
      st.tasks.push({ id: 'c' + Date.now().toString(36), t, d: $('#ntD', m.body).value.trim(), s: $('#ntS', m.body).value, on: true, custom: true });
      save(); m.close(); render();
    };
  }
  function manage() {
    const m = modal('تخصيص المهام', `<p class="small muted">اختر المهام التي تظهر في خطتك اليومية.</p>
      <div class="zd-man">${st.tasks.map(t => `<label class="row"><input type="checkbox" data-on="${esc(t.id)}" ${t.on ? 'checked' : ''}> <span style="flex:1">${esc(t.t)}</span>${t.custom ? `<button class="btn sm ghost" data-del="${esc(t.id)}">حذف</button>` : ''}</label>`).join('')}</div>`, { wide: true });
    m.body.addEventListener('change', (e) => { const c = e.target.closest('[data-on]'); if (!c) return; const t = st.tasks.find(x => x.id === c.dataset.on); t.on = c.checked; save(); render(); });
    m.body.addEventListener('click', (e) => { const b = e.target.closest('[data-del]'); if (!b) return; st.tasks = st.tasks.filter(x => x.id !== b.dataset.del); save(); b.closest('label').remove(); render(); });
  }
  render();
}
