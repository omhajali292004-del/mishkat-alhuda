// =====================================================================
//  بطاقات الدعوة الكبيرة: تتبدّل كلما فُتح التطبيق، في الرئيسية وفي قائمة الأقسام.
//  الصور في assets/ui (مصيّرة لهذا الموقع).
// =====================================================================
import { store, esc } from './util.js';
import { icon } from './icons.js';

// [الرابط، القسم، الصورة، العنوان، السطر، الزر، الأيقونة]
const P = [
  ['sim3d-explore', 'sim3d', 'haram', 'استكشف مكة', 'تجوّل في المسجد الحرام وما حوله، وتدرّب على الطواف والسعي قبل أن تصل.', 'ابدأ الجولة', 'sim3d'],
  ['mutun-f:aud', 'mutun', 'mutun', 'تبغى تسمع متن؟', 'متون العلم بأصوات القرّاء، تسمعها في طريقك وتكرّرها حتى تحفظ.', 'اسمع الآن', 'music'],
  ['test', 'test', 'mic', 'اختبر حفظك', 'اقرأ من حفظك، ويتابعك التطبيق كلمة كلمة.', 'ابدأ الاختبار', 'mic'],
  ['sim3d-wudu', 'sim3d', 'wudu', 'وضوؤك صحيح؟', 'شاهد الوضوء خطوة خطوة من كل زاوية، ثم طبّقه.', 'شاهد الوضوء', 'drop'],
  ['khatma', 'khatma', 'mushaf', 'متى آخر ختمة؟', 'اختر مدتك، ونقسم لك المصحف ورداً لكل يوم.', 'ابدأ ختمتك', 'khatma'],
  ['rafiq', 'rafiq', 'tawaf', 'ناوي عمرة؟', 'رفيقك يعدّ معك الأشواط ويذكّرك بما تقول في كل موضع.', 'جهّز عمرتك', 'locate'],
  ['azkar', 'azkar', 'azkar', 'قلت أذكارك؟', 'أذكار الصباح والمساء والنوم، بعدّاد يحفظ مكانك.', 'ابدأ الأذكار', 'azkar'],
  ['atlas', 'atlas', 'atlas', 'رحلة في التاريخ', 'تاريخ الإسلام في ثمانية فصول قصيرة، ومع كل حدث خريطته.', 'ابدأ الرحلة', 'atlas'],
  ['sim3d-salah', 'sim3d', 'salah', 'كيف صلاتك؟', 'كل حركة من التكبير إلى التسليم، بدليلها وما يُقال فيها.', 'شاهد الصلاة', 'salah'],
  ['tasbih', 'tasbih', 'tasbih', 'سبحان الله وبحمده', 'مسبحة تعدّ لك وتحفظ عددك.', 'سبّح الآن', 'tasbih'],
  ['ayyam', 'ayyam', 'ayyam', 'وش صار مثل اليوم؟', 'حكاية من تاريخ الإسلام لكل يوم من أيام السنة.', 'اقرأ الحكاية', 'ayyam'],
  ['zad', 'zad', 'zad', 'زادك اليوم', 'طاعات يومك أمامك، تعلّم على ما أنجزت وترى تقدّمك.', 'رتّب يومك', 'zad'],
];
export const KIDS = ['kids', 'kids', 'kids', 'ركن الأطفال', 'لأبنائك: يتعلمون الوضوء والصلاة والسور القصيرة باللعب، ويزرعون واحتهم بالنجوم.', 'خلّه يجرّب', 'star'];
export const img = (k, s = '') => `assets/ui/${k}${s}.webp`;

// رقم الفتحة: يزيد مع كل فتح، ومع كل رجوع إلى التطبيق بعد دقيقة فأكثر
let n = (Math.max(-1, Math.floor(+store.get('promoN', -1))) || 0) + 1, left = 0; store.set('promoN', n);
const subs = new Set(); export const onTurn = (f) => { subs.add(f); return () => subs.delete(f); };
document.addEventListener('visibilitychange', () => { if (document.hidden) { left = Date.now(); return; } if (left && Date.now() - left > 60000) { n++; store.set('promoN', n); subs.forEach(f => f()); } });

/** بطاقات هذه الفتحة: k بطاقات تبدأ من موضع مختلف كل مرة */
export const pick = (k, from = 0) => Array.from({ length: k }, (_, i) => P[(n * k + from + i) % P.length]);
export const card = ([h, r, im, t, d, b, ic], { lazy = true, cls = '' } = {}) => `<a class="kw-feature pr ${cls}" href="#${h}" data-route="${r}"><img src="${img(im)}" alt="" ${lazy ? 'loading="lazy"' : ''} decoding="async"><div><h2>${esc(t)}</h2><p>${esc(d)}</p><span class="btn">${icon(ic)}<span>${esc(b)}</span></span></div></a>`;
