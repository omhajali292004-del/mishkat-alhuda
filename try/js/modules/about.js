// المصادر والحقوق: كل ما بُني عليه التطبيق، ولمن حقه، وبأي رخصة
import { $, esc } from '../core/util.js';
import { icon } from '../core/icons.js';
import { report } from '../core/files.js';

const L = (u, n) => `<a class="lnk" href="${u}" target="_blank" rel="noopener">${n}</a>`;
// [العنوان، [[الشيء، المصدر، الرخصة أو الملاحظة]]]
const S = [
  ['القرآن الكريم', [
    ['نص صفحات المصحف وخطها', `خط حفص العثماني، الإصدار ٢٠، ونصه المطابق. حقوقه لمجمع الملك فهد لطباعة المصحف الشريف، وأخذناه من ${L('https://quranenc.com', 'QuranEnc.com')}`, 'مجاني للاستعمال والنسخ والتوزيع، ولا يُباع ولا يُعدَّل. وضعناه كما هو بلا أي تعديل.'],
    ['النص في بقية الصفحات', 'النص العثماني برواية حفص، من مشروع quran-api المفتوح', ''],
    ['ترجمات المعاني، والتفسير الميسر، والمختصر', L('https://quranenc.com', 'موسوعة القرآن الكريم QuranEnc.com'), 'بلا تعديل، ويظهر اسم الناشر ورقم الإصدار مع كل ترجمة.'],
    ['بقية التفاسير', 'كتب أهل العلم المعروفة، من مشروع tafsir_api المفتوح', ''],
    ['التلاوات', `بأصوات القرّاء، من ${L('https://everyayah.com', 'EveryAyah')} و${L('https://mp3quran.net', 'MP3Quran')}`, 'تُشغَّل من مواقعها، والحقوق للقرّاء وناشريها.'],
  ]],
  ['الحديث والأذكار والمتون', [
    ['كتب الحديث والأربعون النووية', 'مشروع hadith-api المفتوح', ''],
    ['الأذكار', 'حصن المسلم للشيخ سعيد بن علي القحطاني رحمه الله، من مشروع azkar-db المفتوح', ''],
    ['نصوص المتون', 'محراب العلم، والمكتبة الشاملة عبر OpenITI، ومشاريع mutoon-api وmotoon وqiraat المفتوحة', 'مصدر كل متن مكتوب في صفحته.'],
    ['تسجيلات المتون', `بأصوات المشايخ المذكورة أسماؤهم مع كل تسجيل، من ${L('https://archive.org', 'Archive.org')} و${L('https://www.alukah.net', 'الألوكة')}`, 'تُشغَّل من مواقعها، والحقوق لأصحابها.'],
  ]],
  ['المحاكاة ومكة والمشاعر', [
    ['المباني والطرق والأبواب', `© مساهمو ${L('https://www.openstreetmap.org/copyright', 'OpenStreetMap')}`, 'رخصة ODbL'],
    ['صور الأرض', `${L('https://s2maps.eu', 'Sentinel-2 cloudless 2024')} من EOX IT Services، وفيها بيانات Copernicus Sentinel معدّلة`, `رخصة ${L('https://creativecommons.org/licenses/by-nc-sa/4.0/', 'CC BY-NC-SA 4.0')}، لغير التجارة. قصصنا الصور ولوّنّاها، وما عدّلناه منها منشور بالرخصة نفسها.`],
    ['الارتفاعات والجبال', 'Terrain Tiles من Mapzen وAWS', ''],
    ['الكعبة المشرفة والمقام والحِجر', 'مجسم Masjid al-Haram للفنان Mostafa 1001 على Fab', `رخصة ${L('https://creativecommons.org/licenses/by/4.0/', 'CC BY 4.0')}. عدّلناه ليناسب الجوال.`],
    ['أجسام الأشخاص', L('http://www.makehumancommunity.org', 'MakeHuman'), 'رخصة CC0. الوجوه بلا ملامح، والثياب والحركات من صنعنا.'],
    ['إضاءة السماء', L('https://polyhaven.com', 'Poly Haven'), 'رخصة CC0'],
  ]],
  ['الأصوات والخطوط والبرمجة', [
    ['صوت الشرح', 'مولّد بالحاسوب ببرنامج Supertonic. وصوت ركن الأطفال تسجيل بشري خاص بالتطبيق', ''],
    ['خطوط الواجهة', 'أميري، وتجوال', 'رخصة SIL OFL 1.1'],
    ['خط الثلث في العناوين', 'ae_Tholoth من مشروع عربآيز (Arabeyes)', `رخصة ${L('https://www.gnu.org/licenses/old-licenses/gpl-2.0.html', 'GPL 2')}، و${L('https://packages.ubuntu.com/noble/fonts-arabeyes', 'ملفه الأصلي هنا')}.`],
    ['خريطة الموسوعة التاريخية', 'Natural Earth', 'ملك عام'],
    ['العرض ثلاثي الأبعاد، وحساب المواقيت', 'three.js، وadhan', 'رخصة MIT'],
  ]],
];
export async function mount(view) {
  document.title = 'المصادر والحقوق | مشكاة الهدى';
  view.innerHTML = `<div class="page-head"><h1>المصادر والحقوق</h1><p>مشكاة الهدى مجاني لوجه الله، بلا إعلانات ولا بيع. وهذا ما بُني عليه، ولمن حقه.</p></div>
  <div class="ab">${S.map(([h, r]) => `<section><h2>${esc(h)}</h2><dl>${r.map(([a, b, c]) => `<div><dt>${esc(a)}</dt><dd>${b}${/[.»]$/.test(b) ? '' : '.'}${c ? `<small>${c}</small>` : ''}</dd></div>`).join('')}</dl></section>`).join('')}
  <section><h2>إن كان لك حق</h2><p>ذكر هذه الجهات لا يعني أنها تتبنّى التطبيق أو تشرف عليه. وإن كنت صاحب حق في شيء هنا وتريد تصحيح نسبته أو حذفه، فراسلنا ونستجيب لك.</p><button class="btn" id="abRep">${icon('info')}<span>راسلنا</span></button></section></div>`;
  $('#abRep', view).onclick = () => report('المصادر والحقوق');
}
