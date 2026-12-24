// =====================================================================
//  الأذان: المؤذنون، وتجربة الصوت، وتشغيله وقت الصلاة والصفحة مفتوحة.
//  في تطبيق الأندرويد يتولاه الجوال نفسه (Alarms.java) وإن كان التطبيق مغلقاً.
// =====================================================================
import { CONFIG } from '../config.js';
import { store, $, esc, toast } from './util.js';
import { icon } from './icons.js';
import { native } from './packs.js';
import { tr } from './tr.js';

// f: له تسجيل لأذان الفجر فيه «الصلاة خير من النوم»
export const MUEZZINS = [
  { id: 'mulla', n: 'علي ملا', p: 'مؤذن المسجد الحرام', f: 1 },
  { id: 'hadrawi', n: 'فاروق حضراوي', p: 'مؤذن المسجد الحرام', f: 1 },
  { id: 'saqqaf', n: 'هاشم السقاف', p: 'مؤذن المسجد الحرام' },
  { id: 'qassas', n: 'محمد قصاص', p: 'مؤذن المسجد النبوي', f: 1 },
  { id: 'qatami', n: 'ناصر القطامي', p: 'الرياض' },
  { id: '', n: 'بدون أذان', p: 'تنبيه فقط' },
];
const FAJR = 'mulla';   // من ليس له أذان فجر مسجّل يؤذَّن الفجر بصوت علي ملا، حتى لا يُترك «الصلاة خير من النوم»
/** ملف كل صلاة: الفجر ثم غيره */
export function files(id) { const m = MUEZZINS.find(x => x.id === id); return !m || !m.id ? null : [(m.f ? m.id : FAJR) + '_f', m.id]; }
export const url = (f) => (native() ? CONFIG.site : '') + `assets/adhan/${f}.mp3`;

let au = null, on = '';
const say = (f) => { au ||= new Audio(); au.src = f; return au.play(); };
/** تجربة صوت المؤذن: ضغطة تشغّل، وضغطة توقف */
export function sample(id, paint) {
  if (on === id && au && !au.paused) { hush(); paint(''); return; }
  const f = files(id); if (!f) return; on = id; paint(id);
  say(url(f[1])).catch(() => { on = ''; paint(''); toast('تعذّر تشغيل الصوت، تأكد من النت'); }); au.onended = () => { on = ''; paint(''); };
}
export function hush() { on = ''; au?.pause(); $('#adhanBar')?.remove(); }

// ---------- في الموقع: يؤذن ما دامت الصفحة مفتوحة ----------
const NAMES = ['الفجر', 'الظهر', 'العصر', 'المغرب', 'العشاء'], KEYS = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'];
let last = '';
export async function check(now = new Date()) {
  const a = store.get('alerts', {}); if (!a.pray?.some(Boolean)) return;
  const { getLocation, compute } = await import('../modules/times.js'), pt = compute(getLocation(), now);
  KEYS.forEach((k, i) => {
    if (!a.pray[i]) return; const d = now - pt[k], tag = k + pt[k].getTime();
    if (d >= 0 && d < 100000 && last !== tag) { last = tag; ring(i, a.mz ?? 'mulla'); }
    const b = (a.before || 0) * 60000, t2 = 'b' + tag; if (b && now - pt[k] + b >= 0 && now - pt[k] + b < 100000 && last !== t2) { last = t2; toast(`اقتربت صلاة ${NAMES[i]}`, 8000); note(`اقتربت صلاة ${NAMES[i]}`); }
  });
}
const note = (t) => { if (document.hidden && globalThis.Notification?.permission === 'granted') navigator.serviceWorker?.ready.then(r => r.showNotification(tr(t), { icon: 'assets/icon.svg', tag: 'adhan' })).catch(() => {}); };
async function ring(i, id) {
  const { isPlaying, _audio } = await import('./player.js'); if (isPlaying()) _audio.pause();
  const fri = i === 1 && new Date().getDay() === 5, f = files(id), t = `حان وقت صلاة ${fri ? 'الجمعة' : NAMES[i]}`; note(t); navigator.vibrate?.([200, 100, 200]);
  $('#adhanBar')?.remove(); const b = document.createElement('div'); b.id = 'adhanBar'; b.setAttribute('role', 'alert');
  b.innerHTML = `<span>${icon('bell')}</span><b>${esc(t)}</b>${f ? '<button type="button" class="btn sm" data-p hidden>اسمع الأذان</button>' : ''}<button type="button" class="btn sm" data-x>${f ? 'إيقاف' : 'إغلاق'}</button>`; document.body.append(b);
  const go = () => say(url(f[i ? 1 : 0])).then(() => { b.querySelector('[data-p]').hidden = true; }).catch(() => { b.querySelector('[data-p]').hidden = false; });
  b.onclick = (e) => { if (e.target.closest('[data-x]')) hush(); else if (e.target.closest('[data-p]')) go(); };
  if (f) { await go(); au.onended = hush; } else setTimeout(() => b.remove(), 60000);
}
export function watch() { if (native()) return; setInterval(() => check().catch(() => {}), 15000); document.addEventListener('visibilitychange', () => { if (!document.hidden) check().catch(() => {}); }); }
export const _ring = ring;   // للاختبار
