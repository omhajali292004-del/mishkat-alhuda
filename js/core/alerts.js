// =====================================================================
//  التنبيهات في تطبيق الجوال: وقت الصلاة، وأذكار الصباح والمساء، والورد اليومي.
//  لكل واحد زرّه، وكلها مغلقة حتى يختارها المستخدم.
// =====================================================================
import { store, $, $$, esc, arNum, toast, todayKey } from './util.js';
import { icon } from './icons.js';
import { lang } from './i18n.js';
import { tr } from './tr.js';
import { native } from './packs.js';
import { MUEZZINS, files, sample, hush, check } from './adhan.js';
import { AYAT } from '../data/ayat-day.js';

// في الموقع لا يوجد جوال نكلّمه، فلا يُحمَّل ما يخص التطبيق
const N = native() ? await import('./native.js') : { phone: { notify: 'granted', exact: true, widgets: 0 }, refresh: async () => {}, plan: async () => {}, M: {} }, { M } = N, phone = () => N.phone;
const OFF = { pray: [0, 0, 0, 0, 0], mz: 'mulla', before: 0, am: 0, pm: 0, wird: 0, at: '21:00' };
export const alerts = () => ({ ...OFF, ...store.get('alerts', {}) });
const FIVE = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'], AR = ['الفجر', 'الظهر', 'العصر', 'المغرب', 'العشاء', 'الجمعة'], EN = ['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha', 'Jumu’ah'];
const AFTER = 30;   // الأذكار بعد الصلاة بنصف ساعة

/** ما يُرسل إلى الجوال: أوقات أربعمئة يوم بالدقائق، والاختيارات، والنصوص */
export async function build() {
  const [{ getLocation, compute }, { wirdAhead }] = await Promise.all([import('../modules/times.js'), import('../modules/khatma.js')]);
  const loc = getLocation(), a = alerts(), ar = lang() === 'ar', t = [], d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() - 1);
  for (let i = 0; i < 400; i++) {
    const pt = compute(loc, d), row = FIVE.map(k => Math.round(pt[k].getTime() / 60000)); if (row.some(x => !isFinite(x))) { if (!t.length) return null; row.splice(0, 5, ...t.slice(-5).map(x => x + 1440)); }
    t.push(...row); d.setDate(d.getDate() + 1); if (i % 40 === 39) await new Promise(r => setTimeout(r));
  }
  const W = wirdAhead(60), w = {}; for (const [k, [f, to]] of Object.entries(W.days)) w[k] = [ar ? (f === to ? `صفحة ${arNum(f)}` : `من صفحة ${arNum(f)} إلى ${arNum(to)}`) : `Pages ${f}–${to}`, `mushaf-p${f}`];
  const last = store.get('lastPage', 1), [hh, mm] = a.at.split(':').map(Number);
  return {
    v: 1, t, tz: loc.tz, city: tr(loc.name), names: ar ? AR : EN, ar, pray: a.pray, mz: files(a.mz), before: a.before, am: a.am ? AFTER : -1, pm: a.pm ? AFTER : -1, wird: a.wird ? hh * 60 + mm : -1, w, done: W.done ? todayKey() : '', ay: AYAT,
    words: ar ? {
      now: 'حان وقت صلاة %s', soon: 'اقتربت صلاة %s', soonB: 'تدخل %s', amT: 'أذكار الصباح', amB: 'دقائق قليلة تحفظ بها يومك', pmT: 'أذكار المساء', pmB: 'دقائق قليلة تحفظ بها ليلتك', wirdT: 'وردك اليوم', wirdB: `أكمل من صفحة ${arNum(last)}`,
      next: `الصلاة القادمة، ${loc.name}`, left: 'باقي %s', amS: 'ص', pmS: 'م', stop: 'إيقاف الأذان', chAdhan: 'الأذان', chPrayer: 'وقت الصلاة', chAzkar: 'أذكار الصباح والمساء', chWird: 'الورد اليومي',
    } : {
      now: 'Time for %s', soon: '%s is near', soonB: 'At %s', amT: 'Morning adhkar', amB: 'A few minutes to guard your day', pmT: 'Evening adhkar', pmB: 'A few minutes to guard your night', wirdT: 'Your daily reading', wirdB: `Continue from page ${last}`,
      next: `Next prayer, ${tr(loc.name)}`, left: 'in %s', amS: 'AM', pmS: 'PM', stop: 'Stop adhan', chAdhan: 'Adhan', chPrayer: 'Prayer times', chAzkar: 'Morning and evening adhkar', chWird: 'Daily reading',
    },
  };
}

/** يطلب الإذن عند أول تفعيل فقط */
async function allow() {
  if (!native()) { if (globalThis.Notification?.permission === 'default') Notification.requestPermission?.().catch?.(() => {}); return true; }
  if (phone().notify !== 'granted') Object.assign(phone(), await M.allowNotify().catch(() => ({})));
  if (phone().notify !== 'granted') { toast('اسمح بالتنبيهات من إعدادات الجوال ثم فعّلها'); return false; } return true;
}

/** قسم التنبيهات في لوحة الإعدادات */
export async function panel(box) {
  if (!box) return; await N.refresh(); const W = !native(); const { getLocation } = await import('../modules/times.js');
  const a = alerts(), any = a.pray.some(Boolean), on = any || (!W && (a.am || a.pm || a.wird)), blocked = on && phone().notify !== 'granted';
  const row = (k, n, sub, v) => `<label class="al-r"><span><b>${n}</b><small>${sub}</small></span><input type="checkbox" role="switch" data-k="${k}" ${v ? 'checked' : ''}></label>`;
  box.innerHTML = `<h3>${W ? 'تنبيه الأذان' : 'التنبيهات'}</h3><div class="al">
    ${blocked ? `<div class="al-w"><p>التنبيهات مقفلة لهذا التطبيق في إعدادات الجوال.</p><button class="btn sm" data-a="set">افتح الإعدادات</button></div>` : ''}
    ${on && !blocked && !phone().exact ? `<div class="al-w"><p>ليصلك التنبيه في وقته بالضبط، اسمح للتطبيق بخيار «المنبّهات والتذكيرات».</p><button class="btn sm" data-a="exact">اسمح</button></div>` : ''}
    ${row('pray', W ? 'الأذان وقت الصلاة' : 'وقت الصلاة', `بتوقيت ${esc(getLocation().name)}`, any)}
    ${any ? `<div class="al-p" role="group" aria-label="الصلوات">${AR.slice(0, 5).map((n, i) => `<button type="button" data-p="${i}" class="${a.pray[i] ? 'on' : ''}" aria-pressed="${!!a.pray[i]}">${n}</button>`).join('')}</div>
      <label class="al-s"><span>تنبيه قبل الصلاة</span><select data-b>${[[0, 'بدون'], [5, 'بخمس دقائق'], [10, 'بعشر دقائق'], [15, 'بربع ساعة'], [30, 'بنصف ساعة']].map(([v, n]) => `<option value="${v}" ${v === a.before ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
      <div class="al-m" role="radiogroup" aria-label="المؤذن"><b>المؤذن</b>${MUEZZINS.map(m => `<div class="${m.id === a.mz ? 'on' : ''}"><button type="button" role="radio" aria-checked="${m.id === a.mz}" data-mz="${m.id}"><i></i><span>${m.n}<small>${m.p}</small></span></button>${m.id ? `<button type="button" class="al-pl" data-pl="${m.id}" aria-label="اسمع ${m.n}">${icon('play')}</button>` : ''}</div>`).join('')}
      ${a.pray[0] && files(a.mz) && files(a.mz)[0] !== a.mz + '_f' ? '<p>الفجر يؤذَّن بصوت علي ملا، لأن فيه «الصلاة خير من النوم».</p>' : ''}</div>` : ''}
    ${W ? (any ? '<p class="al-n">في الموقع يؤذّن ما دامت الصفحة مفتوحة. أما وهي مغلقة فيحتاج تطبيق الأندرويد.</p>' : '') : `${row('am', 'أذكار الصباح', 'بعد الفجر بنصف ساعة', a.am)}
    ${row('pm', 'أذكار المساء', 'بعد العصر بنصف ساعة', a.pm)}
    ${row('wird', 'وردي اليومي', a.wird ? 'لا يظهر إن أتممت وردك' : 'تذكير بقراءة القرآن كل يوم', a.wird)}
    ${a.wird ? `<label class="al-s"><span>وقت التذكير</span><input type="time" data-t value="${a.at}"></label>` : ''}`}
    <div class="row al-f">${!W && on && !blocked ? '<button class="btn sm" data-a="try">جرّب التنبيه</button>' : ''}<button class="btn sm" data-a="city">${icon('locate')}<span>غيّر المدينة</span></button></div></div>
    ${W ? '' : `<h3>شاشة الجوال</h3><p class="small muted">الوقت الباقي على الصلاة القادمة، وآية كل يوم، في شاشتك الرئيسية.</p>
    <button class="btn" data-a="pin">${icon('plus')}<span>${phone().widgets ? 'أضف واحدة أخرى' : 'أضفها إلى الشاشة'}</span></button>`}`;
  const save = (x) => { hush(); store.set('alerts', { ...alerts(), ...x }); panel(box); if (W) check().catch(() => {}); };
  $$('[data-mz]', box).forEach(b => b.onclick = () => save({ mz: b.dataset.mz }));
  $$('[data-pl]', box).forEach(b => b.onclick = () => sample(b.dataset.pl, (id) => $$('[data-pl]', box).forEach(x => { x.innerHTML = icon(x.dataset.pl === id ? 'stop' : 'play'); })));
  $$('[data-k]', box).forEach(i => i.onchange = async () => {
    const k = i.dataset.k; if (i.checked && !(await allow())) { i.checked = false; panel(box); return; }
    save(k === 'pray' ? { pray: i.checked ? [1, 1, 1, 1, 1] : [0, 0, 0, 0, 0] } : { [k]: i.checked ? 1 : 0 });
  });
  $$('[data-p]', box).forEach(b => b.onclick = () => { const p = [...alerts().pray]; p[+b.dataset.p] ^= 1; save({ pray: p }); });
  const bf = $('[data-b]', box), tm = $('[data-t]', box); if (bf) bf.onchange = () => save({ before: +bf.value }); if (tm) tm.onchange = () => { if (tm.value) save({ at: tm.value }); };
  box.onclick = async (e) => {
    const k = e.target.closest('[data-a]')?.dataset.a; if (!k) return;
    if (k === 'set') { await M.openSettings().catch(() => {}); panel(box); }
    if (k === 'exact') { await M.allowExact().catch(() => {}); panel(box); }
    if (k === 'try') { await N.plan(); M.tryNotify({ title: tr('هكذا يصلك التنبيه'), body: tr('مشكاة الهدى') }).catch(() => {}); }
    if (k === 'city') { if (location.hash === '#times') { document.querySelector('#tCountry')?.scrollIntoView({ block: 'center' }); document.querySelector('#tCity')?.focus(); } else location.hash = 'times'; }
    if (k === 'pin') { await N.plan(); const r = await M.pin().catch(() => null); if (!r?.ok) toast('اضغط مطوّلاً على شاشة الجوال، ثم اختر الأدوات، ثم مشكاة الهدى', 6000); }
  };
}
