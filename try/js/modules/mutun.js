// =====================================================================
//  المتون العلمية — مكتبة متون مصنّفة: قراءة وحفظ، واستماع، وتسميع بالصوت.
//  النصوص تُحمّل عند فتح المتن فقط، والفهرس خفيف.
// =====================================================================
import { gate, has, native } from '../core/packs.js';
import { local, store, $, $$, esc, arNum, normAr, debounce } from '../core/util.js';
import { icon } from '../core/icons.js';
import { renderMatn } from './mutun-page.js';
import { mountPlans, plans } from './mutun-plan.js';

const FIELDS = [
  ['العقيدة', 'star'], ['التجويد', 'tajweed'], ['القراءات', 'mushaf'], ['علوم القرآن', 'scroll'], ['الحديث', 'hadith'], ['المصطلح', 'search'], ['الفقه', 'salah'],
  ['أصول الفقه', 'compass'], ['الفرائض', 'mirath'], ['النحو', 'mutun'], ['الصرف', 'mutun'], ['البلاغة', 'quote'], ['اللغة', 'book'], ['السيرة', 'atlas'], ['الآداب', 'zad'], ['المنطق', 'info'],
];
// ترتيب الفنون في الصفحة الأولى: مجموعات متقاربة (الأرقام مواضعها في FIELDS)
const FAMS = [['القرآن وعلومه', [1, 2, 3]], ['العقيدة والحديث', [0, 4, 5]], ['الفقه وأصوله', [6, 7, 8]], ['اللغة العربية', [9, 10, 11, 12]], ['السيرة والآداب والمنطق', [13, 14, 15]]];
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
const unit = (m) => m.kind === 'poem' ? 'بيتاً' : m.kind === 'hadith' || m.id === 'umdat_ahkam' ? 'حديثاً' : 'فقرة';
const href = (m) => m.id === 'nawawi40' ? '#hadith' : '#mutun-' + m.id;

export async function mount(view, ctx) {
  const index = await local('mutun/index.json');
  if (!ctx.arg || /^(levels|plans|f)(:|$)/.test(ctx.arg)) return renderIndex(view, index, ctx.arg || '');
  if (ctx.arg === 'nawawi40') { location.hash = 'hadith'; return; }
  const [id, mode, at, to] = ctx.arg.split(':');
  const info = index.find(m => m.id === id);
  if (!info) { location.hash = 'mutun'; return; }
  const m = await local(`mutun/${id}.json`);
  m.sharh = ['jazariyya', 'tuhfa', 'shatibiyya'].includes(id) ? await local(`mutun/sharh-${id}.json`).catch(() => null) : null;
  return renderMatn(view, { ...m, sections: m.sections || [{ title: 'المتن', paras: m.paras }], dia: info.dia, level: info.level, count: info.count, f: FIELDS.findIndex(x => x[0] === info.field) }, mode, +at || 0, +to || 0, index, { rumuzPanel, bindRumuz, unit });
}

// ---------- الفهرس ----------
function renderIndex(view, index, arg) {
  const [tab, pre] = (arg || '').split(':');
  if (tab === 'f') return renderField(view, index, pre);
  const n = plans().length;
  view.innerHTML = `
  <div class="page-head"><h1>المتون العلمية</h1><p>${arNum(index.length)} متون في ${arNum(FIELDS.length)} فناً: اقرأ واحفظ، واستمع، ثم سمّع بصوتك.</p></div>
  <nav class="mt-tabs" aria-label="أقسام المتون"><a href="#mutun" class="${tab ? '' : 'on'}">كل المتون</a><a href="#mutun-levels" class="${tab === 'levels' ? 'on' : ''}">طالب العلم</a><a href="#mutun-plans" class="${tab === 'plans' ? 'on' : ''}">وردي اليومي${n ? ` <i>${arNum(n)}</i>` : ''}</a></nav>
  <div id="mtTab"></div>`.replace(/(\S+) متون في/, (x, k) => { const c = index.length % 100; return `${k} ${c >= 3 && c <= 10 ? 'متون' : c > 10 ? 'متناً' : 'متن'} في`; });
  const box = $('#mtTab');
  if (tab === 'plans') return mountPlans(box, index, pre);
  if (tab === 'levels') return renderLevels(box, index);
  renderAll(box, index);
  // قراءة المتون كلها دون إنترنت (داخل التطبيق هي مضمّنة أصلاً)
  if (native()) return; const paths = [...index.filter(m => m.id !== 'nawawi40').map(m => `data/mutun/${m.id}.json`), ...['jazariyya', 'tuhfa', 'shatibiyya'].map(k => `data/mutun/sharh-${k}.json`)];
  has(paths).then(y => { if (!box.isConnected) return; box.insertAdjacentHTML('beforeend', `<button class="btn block mt-off" ${y ? 'disabled' : ''}>${icon(y ? 'check' : 'download')}<span>${y ? 'كل المتون على جهازك، وتعمل بدون نت' : 'حمّل كل المتون للقراءة بدون نت'}</span></button>`); $('.mt-off', box).onclick = async () => { if (await gate({ id: 'mutun', title: 'المتون بدون نت', paths })) renderIndex(view, index, arg); }; });
}
const memorized = (m) => { const best = store.get('matnBest:' + m.id); return best ? Math.min(100, Math.round((Object.keys(best).length - 1) / Math.max(1, m.count) * 100)) : 0; };
function renderLevels(box, index) {
  box.innerHTML = `<p class="muted">ستة مستويات متدرّجة. احفظ متون المستوى ثم انتقل إلى الذي يليه، والدائرة تمتلئ بما سمّعته.</p>` + STAGES.map(([t, d, ids], i) => `<section class="mt-stage"><div class="mt-stage-n">${i ? arNum(i) : icon("star")}</div><div><h2>المستوى ${t}</h2><p class="muted small">${d}</p>
    ${ids.map(id => { const m = index.find(x => x.id === id); if (!m) return ''; const p = memorized(m); return `<div class="mt-st-row"><a href="${href(m)}"><span class="mt-ring" style="--p:${p}">${p >= 100 ? icon('check') : arNum(p) + '٪'}</span><span><b>${esc(m.title)}</b><small>${esc(m.field)}، ${arNum(m.count)} ${unit(m)}</small></span></a><a class="btn sm ghost" href="#mutun-plans:${m.id}">${icon('plus')}<span>خطة</span></a></div>`; }).join('')}</div></section>`).join('');
}
const isAud = (m) => m.readers?.length || m.kind === 'hadith';
const rowOf = (m, field) => { const pct = memorized(m), who = arNum(m.author).replace(/\s*\(ت[^)]*\)/, ''), tag = plans().some(p => p.id === m.id) ? 'في وردك' : pct ? `سمّعت ${arNum(pct)}٪` : ''; return `
    <a class="mt-row" href="${href(m)}">
      <span class="mt-main"><b>${esc(m.title)}</b><small>${esc(field === true ? `${m.field}، ${who}` : who)}</small></span>
      <span class="mt-side">${tag ? `<i class="ok">${tag}</i>` : ''}<i>${isAud(m) ? `<span class="snd" title="مسموع">${icon('music')}</span>` : ''}${arNum(m.count)} ${unit(m)}</i></span>
      <span class="mt-go">${icon('next')}</span>
    </a>`; };
const countWord = (n) => `${arNum(n)} ${n === 1 ? 'متن' : n <= 10 ? 'متون' : 'متناً'}`;
// الصفحة الأولى: الفنون وحدها. تضغط الفن فتظهر متونه.
function renderAll(view, index) {
  const last = store.get('matnLast'), lastM = last && index.find(m => m.id === last.id);
  view.innerHTML = `
  <label class="mt-search">${icon('search')}<input type="search" id="mtQ" placeholder="ابحث باسم المتن أو المؤلف" aria-label="بحث في المتون"></label>
  <div id="mtHome">
    ${lastM ? `<a class="mt-last" href="${href(lastM)}">${icon('mutun')}<span><small>تابع من حيث وقفت</small><b>${esc(lastM.title)}</b></span>${icon('next')}</a>` : ''}
    ${FAMS.map(([t, L]) => `<h2 class="mt-h">${t}</h2><div class="mt-fam" style="--n:${L.length}">${L.map(i => `<a href="#mutun-f:${i}">${icon(FIELDS[i][1])}<b>${esc(FIELDS[i][0])}</b><small>${countWord(index.filter(m => m.field === FIELDS[i][0]).length)}</small></a>`).join('')}</div>`).join('')}
    <div class="mt-fields"><a class="wide" href="#mutun-f:aud"><span class="mt-seal">${icon('music')}</span><span><b>المتون المسموعة</b><small>${countWord(index.filter(isAud).length)} بأصوات القرّاء</small></span></a></div>
  </div>
  <div id="mtList" hidden></div>`;
  $('#mtQ').oninput = debounce(e => {
    const q = normAr(e.target.value).trim(), L = $('#mtList'); $('#mtHome').hidden = !!q; L.hidden = !q; if (!q) return;
    const hit = index.filter(m => normAr(`${m.title} ${m.full} ${m.author} ${m.field}`).includes(q));
    L.innerHTML = hit.length ? `<div class="mt-grid">${hit.map(m => rowOf(m, true)).join('')}</div>` : '<div class="empty">لا يوجد متن بهذا الاسم. جرّب كلمة أقصر.</div>';
  }, 180);
}
function renderField(view, index, key) {
  const aud = key === 'aud', f = aud ? 'المتون المسموعة' : FIELDS[+key]?.[0]; if (!f) { location.hash = 'mutun'; return; }
  const all = index.filter(m => aud ? isAud(m) : m.field === f).sort((a, b) => a.level - b.level || a.count - b.count), lv = [...new Set(all.map(m => m.level))];
  view.innerHTML = `<header class="mt-fh"><a href="#mutun" aria-label="كل الفنون">${icon('back')}</a><span class="mt-seal">${icon(aud ? 'music' : FIELDS[+key][1])}</span><div><h1>${esc(f)}</h1><p>${countWord(all.length)}، من الأسهل إلى الأوسع</p></div></header>
  ${lv.map(l => `${lv.length > 1 && LEVELS[l] ? `<h2 class="mt-lv">${LEVELS[l]}</h2>` : ''}<div class="mt-grid">${all.filter(m => m.level === l).map(m => rowOf(m)).join('')}</div>`).join('')}
  <p class="small muted">النصوص التراثية في الملك العام. وما كان مصدره غير مشكول تركناه كما هو؛ لأن الخطأ في ضبط المتن يُفسد الحفظ.</p>`;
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
export function rumuzPanel() {
  return `<section class="card rz" id="rz">
    <h3 class="rz-title">رموز الشاطبية</h3>
    <div class="rz-tabs" role="tablist">${[['abjad', '١ أبجد'], ['groups', '٢ الحروف الجماعية'], ['words', '٣ الرموز الكلمية'], ['addad', '٤ الأضداد'], ['istilah', '٥ اصطلاحات']].map(([k, n], i) => `<button role="tab" data-rt="${k}" class="${i ? '' : 'on'}">${n}</button>`).join('')}</div>
    <div class="rz-readers">${READERS.map(([id, n, , , c]) => `<button class="rz-r" data-rr="${id}" style="--c:${c}"><i></i>${esc(n)}</button>`).join('')}</div>
    <div class="rz-body" id="rzBody"></div>
  </section>`;
}
export function bindRumuz(view) {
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
