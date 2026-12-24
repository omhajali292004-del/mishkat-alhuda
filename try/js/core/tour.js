// =====================================================================
//  شرح قصير لكل قسم عند أول دخول: بطاقة صغيرة فيها «التالي» و«تخطي».
//  يظهر مرة واحدة لكل قسم، ويعاد من الإعدادات. بلا صوت.
// =====================================================================
import { store, $, esc, arNum, toast } from './util.js';
import { lang } from './i18n.js';

// كل خطوة: [العنصر المقصود أو null، العنوان، الشرح]
const T = {
  home: [
    ['#homeNext', 'الصلاة القادمة', 'اضغطها لتفتح المواقيت، وتختار مدينتك وتنبيه الأذان.'],
    ['.hm', 'أكمل من مكانك', 'وردك من القرآن، وأذكار وقتك، وحكاية اليوم. كلها بضغطة.'],
    ['#bnMenu, #menuBtn', 'كل الأقسام', 'من هنا تصل إلى كل شيء: المحاكاة، والمتون، والقبلة، وغيرها.'],
    ['#settingsBtn', 'الإعدادات', 'غيّر اللون والخط، واحفظ نسخة من تقدّمك، وأعد هذه الشروحات متى شئت.'],
  ],
  mushaf: [
    [null, 'المصحف', 'اسحب الصفحة لتقلبها. والمس وسط الصفحة لتظهر الأزرار أو تختفي.'],
    ['#mPlayPage', 'استماع', 'يبدأ من الصفحة التي أمامك. وأثناء التلاوة اضغط اسم القارئ لتغيّره.'],
    ['#mRecite', 'تسميع', 'اقرأ من حفظك، والمصحف يتابعك ويبيّن لك الخطأ.'],
    ['#mIndex', 'الفهرس', 'انتقل إلى أي سورة أو جزء أو صفحة.'],
    [null, 'الآية نفسها', 'اضغط على أي آية مطوّلاً ليظهر لك التفسير، والاستماع، والعلامة، والمشاركة.'],
  ],
  khatma: [
    [null, 'الختمة', 'اختر في كم تختم، ويُقسَّم القرآن على أيامك.'],
    ['#kStart', 'ابدأ', 'بعدها يظهر وردك كل يوم في الصفحة الرئيسية، وتعلّم عليه إذا أتممته.'],
  ],
  test: [
    ['#tFrom', 'اختر ما تحفظ', 'حدّد الأجزاء، أو اضغط واحداً من الاختيارات الجاهزة.'],
    ['#tGo', 'ابدأ', 'يظهر لك أول الموضع، وتكمل أنت من حفظك.'],
  ],
  mutun: [
    ['#mtQ', 'المتون', 'ابحث باسم المتن أو مؤلفه، أو اختر الفن من القائمة.'],
    [null, 'داخل المتن', 'تقرأ وتستمع، وتضيفه إلى وردك اليومي لتحفظه شيئاً فشيئاً.'],
  ],
  tajweed: [[null, 'التجويد', 'دروس مرتّبة من أولها إلى آخرها. اضغط الدرس لتفتحه، وفي آخره أسئلة قصيرة.']],
  salah: [
    ['.tabs', 'الصلاة', 'اختر من الأعلى: صفة الصلاة، أو أركانها، أو السنن، أو الوتر والجمعة وغيرها.'],
    [null, 'المحاكاة', 'في آخر الصفحة زر يفتح لك الصلاة بمشهد ثلاثي الأبعاد خطوة بخطوة.'],
  ],
  hajj: [
    ['.tabs', 'العمرة والحج', 'اختر من الأعلى: الإحرام، أو محظوراته، أو صفة العمرة، أو صفة الحج يوماً بيوم.'],
    [null, 'المحاكاة', 'في آخر الصفحة زر يفتح لك المناسك بمشهد ثلاثي الأبعاد.'],
  ],
  sim3d: [
    ['.sn-a, #sNext', 'التالي والسابق', 'انتقل بين الخطوات بالسهمين على جانبي المشهد.'],
    ['.sn-c', 'أزرار المشهد', 'شغّل الشرح الصوتي، أو أوقف الحركة، أو أعد الخطوة، أو غيّر السرعة.'],
    ['#simOpts', 'الاختيارات', 'غيّر من هنا: رجل أو امرأة، وما يناسب كل مشهد.'],
    ['#simModes', 'طريقة النظر', 'جولة موجّهة، أو تدير المشهد بإصبعك، أو تدخل وتمشي فيه.'],
  ],
  explore: [[null, 'استكشف مكة', 'اسحب لتنظر حولك، وقرّب بإصبعين، واضغط أسماء الأماكن لتنتقل إليها.']],
  rafiq: [[null, 'رفيق العمرة', 'يمشي معك وأنت في الحرم: يقول لك الخطوة التي أنت فيها، ويعدّ معك الأشواط.'], ['#rfGo', 'ابدأ', 'اختر رجل أو امرأة، ثم ابدأ. وإن خرجت يحفظ لك مكانك.']],
  times: [
    ['#tCity', 'مدينتك', 'اختر دولتك ومدينتك، أو اضغط «تحديد موقعي».'],
    ['#tAl', 'تنبيه الأذان', 'اختر الصلوات التي تريد التنبيه لها، والمؤذن الذي تحبه.'],
  ],
  qibla: [['#qCompass', 'القبلة', 'فعّل البوصلة، وضع الجوال مستوياً بعيداً عن المعدن، ثم در حتى يتجه السهم إلى الكعبة.']],
  azkar: [[null, 'الأذكار', 'اختر الباب، ثم اضغط الذكر كلما قلته ليعدّ لك. ويُحفظ ما أنجزته اليوم.'], ['#zSearch', 'بحث', 'اكتب كلمة من الذكر لتصل إليه بسرعة.']],
  tasbih: [['#tBead', 'المسبحة', 'اضغط هنا مع كل تسبيحة. والهدف والذكر تختارهما من الأسفل.']],
  zad: [[null, 'زاد يومي', 'قائمة أعمال صغيرة كل يوم. علّم على ما أتممته، وأضف ما تريد.']],
  search: [['#sQ', 'البحث', 'ابحث في القرآن والأحاديث معاً. وكتب الحديث الكبيرة تحمّلها مرة واحدة ثم تعمل بدون نت.']],
  zakat: [[null, 'الزكاة', 'اكتب سعر الذهب والفضة اليوم، ثم ما عندك، والحساب يظهر مباشرة.']],
  mirath: [[null, 'المواريث', 'اكتب التركة وما عليها، ثم أضف الورثة بعلامة الزائد، ويظهر نصيب كل واحد وسببه.']],
  atlas: [['#ahQ', 'التاريخ', 'ابحث عن شخص أو معركة أو دولة، أو ابدأ القصة من أولها.']],
  ayyam: [[null, 'ذاكرة الأيام', 'لكل يوم حكاية وسنّة وعَلَم. تنقّل بالسهمين، أو اختر اليوم من الأسفل.']],
};

const seen = () => store.get('tours', {});
export const resetTours = () => store.set('tours', {});
export const toursOff = () => !!seen().off;
let cur = null, wait = 0;
export function stopTour() { clearTimeout(wait); cur?.(); cur = null; }

/** يُستدعى بعد فتح كل صفحة */
export function tour(id, arg) {
  stopTour();
  const k = id === 'sim3d' && arg === 'explore' ? 'explore' : id;
  if (!T[k] || lang() !== 'ar' || seen().off || seen()[k]) return;
  // ينتظر حتى تهدأ الصفحة، ولا يزاحم نافذة مفتوحة ولا مشهداً لم يُحمَّل بعد
  let n = 0; const look = () => {
    if (n++ > 400) return;
    const busy = document.querySelector('.modal-wrap, .wl') || document.querySelector('#view .spinner') || document.body.matches('.nav-open, .settings-open') || (id === 'sim3d' && (!$('#simLoad') || !$('#simLoad').hidden || !document.querySelector('#simSteps button') && k !== 'explore'));
    if (busy) wait = setTimeout(look, 700); else show(k);
  };
  wait = setTimeout(look, 900);
}

function show(k) {
  const S = T[k], el = document.createElement('div'); let i = 0, raf = 0, dead = false;
  el.className = 'tr'; el.innerHTML = '<div class="tr-h" hidden></div><div class="tr-c" role="dialog" aria-modal="true" aria-label="شرح القسم"></div>'; document.body.append(el);
  const H = el.firstElementChild, C = el.lastElementChild;
  const end = (all) => { if (dead) return; store.set('tours', { ...seen(), [k]: 1, ...(all ? { off: 1 } : {}) }); close(); if (all) toast('توقفت الشروحات. تعيدها من الإعدادات'); };
  const close = () => { dead = true; cancelAnimationFrame(raf); el.remove(); document.removeEventListener('keydown', key); if (cur === close) cur = null; };
  const key = (e) => { if (e.key === 'Escape') end(); };
  const target = () => { for (const s of (S[i][0] || '').split(',')) { const e = s.trim() && [...document.querySelectorAll(s)].find(x => x.getClientRects().length); if (e) return e; } return null; };
  const place = () => {   // الإطار يتبع العنصر إن تحرّكت الصفحة
    if (dead) return; document.querySelector('.mz.bare')?.classList.remove('bare');
    const t = target(), r = t?.getBoundingClientRect(), ok = r && r.width > 4 && r.bottom > 4 && r.top < innerHeight - 4; H.hidden = !ok; el.classList.toggle('dim', !ok);
    if (ok) { const p = 6, x = Math.max(4, r.left - p), y = Math.max(4, r.top - p), b = Math.min(innerHeight - 4, r.bottom + p); H.style.cssText = `left:${x}px;top:${y}px;width:${Math.min(innerWidth - 4, r.right + p) - x}px;height:${b - y}px`; const low = (y + b) / 2 > innerHeight * .5; C.classList.toggle('up', low); C.style.setProperty('--b', low ? Math.max(12, innerHeight - y + 12) + 'px' : ''); if (low) C.style.bottom = Math.min(innerHeight - C.offsetHeight - 12, innerHeight - y + 12) + 'px'; else C.style.bottom = b + C.offsetHeight + 24 > innerHeight ? '' : innerHeight - b - 12 - C.offsetHeight + 'px'; }
    else C.style.bottom = '';
    raf = requestAnimationFrame(place);
  };
  const step = () => {
    const [, t, d] = S[i], last = i === S.length - 1;
    C.innerHTML = `<div class="tr-t"><b>${esc(t)}</b>${S.length > 1 ? `<small>${arNum(i + 1)} من ${arNum(S.length)}</small>` : ''}</div><p>${esc(d)}</p><div class="tr-b"><button type="button" class="btn" data-k="skip">تخطي</button><button type="button" class="btn primary" data-k="next">${last ? 'فهمت' : 'التالي'}</button></div><button type="button" class="tr-o" data-k="off">لا تعرض الشروحات</button>`;
    const e = target(); if (e) { const r = e.getBoundingClientRect(); if (r.top < 70 || r.bottom > innerHeight - 90) e.scrollIntoView({ block: 'center', behavior: 'instant' }); }
    C.querySelector('[data-k=next]').focus({ preventScroll: true });
  };
  el.addEventListener('click', (e) => { e.stopPropagation(); const a = e.target.closest('[data-k]')?.dataset.k; if (!a) return; if (a === 'off') end(true); else if (a === 'skip' || i === S.length - 1) end(); else { i++; step(); } });
  document.addEventListener('keydown', key); cur = close; step(); place();
}
