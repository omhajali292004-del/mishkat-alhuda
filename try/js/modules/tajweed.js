// =====================================================================
//  دورة التجويد — دروس الكتاب على شكل مسار + محاكاة تشريحية متحركة (SVG)
//  لمقطع جانبي مفصّل للرأس والمسار الصوتي يُظهر مخرج كل حرف: يتحرك اللسان والشفتان
//  إلى موضع النطق، وتجري جزيئات الهواء من الأوتار الصوتية عبر الحلق إلى المخرج ثم تخرج.
// =====================================================================
import { $, $$, esc, arNum, store, normAr } from '../core/util.js';
import { STAGES, REVIEW, SOURCE } from '../data/tajweedCourse.js';
import { icon } from '../core/icons.js';
import { artHTML, mountArt, airOf } from './makhraj-art.js';
import { clipsOf, embed } from '../data/swaid.js';

// المخارج السبعة عشر: [المعرّف، الاسم، الحروف، الوصف] (هيئاتها في makhraj-art.js)
const MAKHARIJ = [
  ['jawf', 'الجوف', 'ا و ي (المدّية)', 'الخلاء الممتد داخل الحلق والفم، تخرج منه حروف المد: الألف، والواو الساكنة المضموم ما قبلها، والياء الساكنة المكسور ما قبلها، وتنتهي بانتهاء الهواء.'],
  ['aqsa', 'أقصى الحلق', 'ء هـ', 'أبعد الحلق مما يلي الصدر: تخرج منه الهمزة ثم الهاء.'],
  ['wasat', 'وسط الحلق', 'ع ح', 'وسط الحلق: تخرج منه العين ثم الحاء.'],
  ['adna', 'أدنى الحلق', 'غ خ', 'أقرب الحلق إلى الفم: تخرج منه الغين ثم الخاء.'],
  ['qaf', 'أقصى اللسان (القاف)', 'ق', 'أقصى اللسان مما يلي الحلق مع ما يحاذيه من الحنك الأعلى (اللحمي).'],
  ['kaf', 'أقصى اللسان (الكاف)', 'ك', 'أسفل من مخرج القاف قليلاً مما يلي الفم، مع ما يحاذيه من الحنك الأعلى.'],
  ['wast', 'وسط اللسان', 'ج ش ي', 'وسط اللسان مع ما يحاذيه من الحنك الأعلى: الجيم ثم الشين ثم الياء غير المدية.'],
  ['dad', 'حافة اللسان (الضاد)', 'ض', 'إحدى حافتي اللسان أو كلتاهما مع ما يحاذيها من الأضراس العليا، ومن اليسرى أيسر وأكثر. (الحافة جانبية فلا تظهر كاملة في هذا المقطع، والموضع المضيء تقريبي.)'],
  ['lam', 'اللام', 'ل', 'أدنى حافتي اللسان إلى منتهى طرفه، مع ما يحاذيها من لثة الأسنان العليا.'],
  ['nun', 'النون', 'ن', 'طرف اللسان تحت مخرج اللام قليلاً، مع لثة الثنايا العليا، ومعها الغنة من الخيشوم.'],
  ['ra', 'الراء', 'ر', 'طرف اللسان مع ظهره مما يلي رأسه، مع لثة الثنايا العليا، وهي أدخل إلى ظهر اللسان من النون.'],
  ['nit', 'النِّطعية', 'ط د ت', 'طرف اللسان مع أصول الثنايا العليا مما يلي الحنك.'],
  ['asl', 'الأسَلية (حروف الصفير)', 'ص ز س', 'طرف اللسان مع ما فوق الثنايا السفلى، مع بقاء فرجة قليلة يخرج منها الصفير.'],
  ['lith', 'اللِّثوية', 'ظ ذ ث', 'طرف اللسان مع أطراف الثنايا العليا.'],
  ['fa', 'الفاء', 'ف', 'بطن الشفة السفلى مع أطراف الثنايا العليا.'],
  ['shafa', 'الشفتان', 'ب م و', 'الشفتان معاً: بانطباقهما في الباء والميم، وانفتاحهما مع استدارتهما في الواو غير المدية.'],
  ['khay', 'الخيشوم', 'الغنّة', 'أقصى الأنف من الداخل: مخرج الغنة في النون والميم، ويتأكد في المشدد والمدغم والمخفى.'],
];
// الصفات
const SIFAT = {
  ء: 'جهر شدة استفال انفتاح إصمات', ب: 'جهر شدة استفال انفتاح إذلاق قلقلة', ت: 'همس شدة استفال انفتاح إصمات', ث: 'همس رخاوة استفال انفتاح إصمات',
  ج: 'جهر شدة استفال انفتاح إصمات قلقلة', ح: 'همس رخاوة استفال انفتاح إصمات', خ: 'همس رخاوة استعلاء انفتاح إصمات', د: 'جهر شدة استفال انفتاح إصمات قلقلة',
  ذ: 'جهر رخاوة استفال انفتاح إصمات', ر: 'جهر توسط استفال انفتاح إذلاق انحراف تكرير', ز: 'جهر رخاوة استفال انفتاح إصمات صفير', س: 'همس رخاوة استفال انفتاح إصمات صفير',
  ش: 'همس رخاوة استفال انفتاح إصمات تفشٍّ', ص: 'همس رخاوة استعلاء إطباق إصمات صفير', ض: 'جهر رخاوة استعلاء إطباق إصمات استطالة', ط: 'جهر شدة استعلاء إطباق إصمات قلقلة',
  ظ: 'جهر رخاوة استعلاء إطباق إصمات', ع: 'جهر توسط استفال انفتاح إصمات', غ: 'جهر رخاوة استعلاء انفتاح إصمات', ف: 'همس رخاوة استفال انفتاح إذلاق',
  ق: 'جهر شدة استعلاء انفتاح إصمات قلقلة', ك: 'همس شدة استفال انفتاح إصمات', ل: 'جهر توسط استفال انفتاح إذلاق انحراف', م: 'جهر توسط استفال انفتاح إذلاق غنة',
  ن: 'جهر توسط استفال انفتاح إذلاق غنة', هـ: 'همس رخاوة استفال انفتاح إصمات', و: 'جهر رخاوة استفال انفتاح إصمات لين (إذا سكنت وانفتح ما قبلها)', ي: 'جهر رخاوة استفال انفتاح إصمات لين (إذا سكنت وانفتح ما قبلها)',
};
const MAKH_OF = { ء: 'aqsa', هـ: 'aqsa', ع: 'wasat', ح: 'wasat', غ: 'adna', خ: 'adna', ق: 'qaf', ك: 'kaf', ج: 'wast', ش: 'wast', ي: 'wast', ض: 'dad', ل: 'lam', ن: 'nun', ر: 'ra', ط: 'nit', د: 'nit', ت: 'nit', ص: 'asl', ز: 'asl', س: 'asl', ظ: 'lith', ذ: 'lith', ث: 'lith', ف: 'fa', ب: 'shafa', م: 'shafa', و: 'shafa' };

const LESSONS = [
  { id: 'makharij', t: 'مخارج الحروف (رسم تفاعلي)', interactive: true },
  { id: 'sifat', t: 'صفات الحروف', sifat: true },
  { id: 'lam', t: 'اللامات', h: `<p><b>لام «أل»:</b> قمرية تُظهر قبل حروف «ابغِ حجّك وخف عقيمه» مثل ﴿الْقَمَرِ﴾، وشمسية تُدغم في الأربعة عشر الباقية مثل ﴿الشَّمْسِ﴾.</p>
    <p><b>لام لفظ الجلالة:</b> تُفخّم بعد فتح أو ضم ﴿قَالَ اللَّهُ﴾، وتُرقق بعد كسر ﴿بِسْمِ اللَّهِ﴾.</p>
    <p><b>لام الفعل:</b> تُظهر إلا عند اللام والراء: ﴿قُلْ نَعَمْ﴾ (إظهار)، ﴿قُلْ رَبِّ﴾ (إدغام).</p>` },
  { id: 'tafkhim', t: 'التفخيم والترقيق والراءات', h: `<p><b>حروف الاستعلاء</b> «خصّ ضغطٍ قظ» مفخمة دائماً، وأقواها حروف الإطباق ص ض ط ظ.</p>
    <p><b>الألف</b> تتبع ما قبلها تفخيماً وترقيقاً: ﴿قَالَ﴾ (مفخمة) ﴿كَانَ﴾ (مرققة).</p>
    <p><b>الراء تُفخّم:</b> إذا فُتحت أو ضُمّت ﴿رَبَّنَا﴾ ﴿رُزِقُوا﴾، أو سكنت بعد فتح أو ضم ﴿مَرْيَمَ﴾ ﴿الْقُرْآنُ﴾، أو بعد كسر عارض ﴿ارْجِعُوا﴾، أو بعد كسر أصلي وبعدها حرف استعلاء ﴿قِرْطَاسٍ﴾.</p>
    <p><b>وتُرقّق:</b> إذا كُسرت ﴿رِجَالٌ﴾، أو سكنت بعد كسر أصلي وليس بعدها استعلاء ﴿فِرْعَوْنَ﴾.</p>` },
  { id: 'qalqala', t: 'القلقلة', h: `<p>اضطراب المخرج عند النطق بالحرف ساكناً حتى يُسمع له نبرة قوية. حروفها «قطب جد».</p>
    <div class="tj-rules"><div><b>صغرى</b><p>ساكن في وسط الكلمة.</p><p class="ex">﴿يَقْطَعُونَ﴾ ﴿أَبْوَابَ﴾</p></div><div><b>كبرى</b><p>عند الوقف على حرفها.</p><p class="ex">﴿الْفَلَقِ﴾ ﴿أَحَدٌ﴾ (وقفاً)</p></div><div><b>أكبر</b><p>عند الوقف على حرفها المشدد.</p><p class="ex">﴿الْحَقُّ﴾ ﴿وَتَبَّ﴾ (وقفاً)</p></div></div>` },
  { id: 'waqf', t: 'الوقف والابتداء', h: `<div class="tj-rules">
    <div><b>التام</b><p>ما تمّ معناه ولم يتعلق بما بعده لفظاً ولا معنى: يوقف ويبتدأ بما بعده.</p></div>
    <div><b>الكافي</b><p>ما تعلق بما بعده معنى لا لفظاً: يوقف ويبتدأ بما بعده.</p></div>
    <div><b>الحسن</b><p>ما تعلق بما بعده لفظاً: يوقف عليه ولا يبتدأ بما بعده إلا في رؤوس الآي.</p></div>
    <div><b>القبيح</b><p>ما لم يتم معناه أو أوهم معنى فاسداً: لا يوقف عليه إلا اضطراراً.</p></div></div>
    <p><b>علامات المصحف:</b> «م» لازم، «لا» ممنوع، «ج» جائز، «صلى» الوصل أولى، «قلى» الوقف أولى، «∴ ∴» تعانق (يوقف على أحدهما).</p>` },
];

// أسماء الحروف ومقاطع نطقها (حرف ساكن مسبوق بهمزة مفتوحة، وحروف المد بعد حرف متحرك)
const LNAME = { ء: 'Hamzah', هـ: 'Ha', ع: 'Ayn', ح: 'Haa', غ: 'Ghayn', خ: 'Kha', ق: 'Qaf', ك: 'Kaf', ج: 'Jeem', ش: 'Sheen', ي: 'Ya', ض: 'Daad', ل: 'Lam', ن: 'Noon', ر: 'Ra', ط: 'Taa', د: 'Dal', ت: 'Ta', ص: 'Saad', ز: 'Zay', س: 'Seen', ظ: 'Dhaa', ذ: 'Dhal', ث: 'Tha', ف: 'Fa', ب: 'Ba', م: 'Meem', و: 'Waw', ا: 'Alif', 'غنة': 'Ghunnah' };
const ARNAME = { ء: 'الهمزة', هـ: 'الهاء', ع: 'العين', ح: 'الحاء', غ: 'الغين', خ: 'الخاء', ق: 'القاف', ك: 'الكاف', ج: 'الجيم', ش: 'الشين', ي: 'الياء', ض: 'الضاد', ل: 'اللام', ن: 'النون', ر: 'الراء', ط: 'الطاء', د: 'الدال', ت: 'التاء', ص: 'الصاد', ز: 'الزاي', س: 'السين', ظ: 'الظاء', ذ: 'الذال', ث: 'الثاء', ف: 'الفاء', ب: 'الباء', م: 'الميم', و: 'الواو', ا: 'الألف' };
const syllable = (c, mk) => mk === 'jawf' ? ({ ا: 'بَا', و: 'بُو', ي: 'بِي' })[c] : c === 'غنة' ? 'أَنّْ' : 'أَ' + (c === 'هـ' ? 'ه' : c === 'ء' ? 'ءْ' : c + 'ْ');
const lettersOf = (m) => m[0] === 'khay' ? ['غنة'] : m[2].split(' ').filter(x => /^[\u0621-\u064A]+$/.test(x) && x.length <= 2);

// ---------- أيقونات المشغّل ----------
const PLAY = '<svg viewBox="0 0 24 24"><path d="M8 5.5v13l11-6.5z" fill="currentColor"/></svg>';
const PAUSE = '<svg viewBox="0 0 24 24"><rect x="6.5" y="5.5" width="4" height="13" rx="1.2" fill="currentColor"/><rect x="13.5" y="5.5" width="4" height="13" rx="1.2" fill="currentColor"/></svg>';
const WAVE = '<svg class="ts-wv" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 10v4M8 7v10M12 4v16M16 8v8M20 10.5v3" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>';
// ---------- دورة الكتاب: عرض الدروس ومحرك التدريبات ----------
const COURSE = STAGES.flatMap(sg => sg.lessons.map(l => ({ ...l, stage: sg.id, course: true })));
const ALL = [...COURSE, ...LESSONS];
const GROUPS = [
  ...STAGES.map(sg => ({ t: sg.t, ids: sg.lessons.map(l => l.id) })),
  { t: 'المخارج والصفات', ids: ['makharij', 'sifat'] },
  { t: 'دروس إضافية', ids: LESSONS.filter(l => !['makharij', 'sifat'].includes(l.id)).map(l => l.id) },
];
const q = (s) => `<span class="tj-qt">﴿${esc(s)}﴾</span>`;
const norm = (s) => normAr(s).replace(/^ال/, '').replace(/ (ال)/g, ' ').replace(/\s+/g, ' ').trim();
function okAnswer(input, answers) {
  const a = norm(input); if (!a) return false;
  return answers.some(x => { const b = norm(x); return a === b || (a.length >= 3 && (b.includes(a) && a.length >= b.length * .6)) || (a.includes(b) && b.length >= 2); });
}
function blockHtml(b) {
  if (b.k === 'p') return `<p class="tj-p">${b.h}</p>`;
  if (b.k === 'list') return `${b.t ? `<h3 class="tj-h">${esc(b.t)}</h3>` : ''}<ul class="tj-ul">${b.items.map(x => `<li>${x}</li>`).join('')}</ul>`;
  if (b.k === 'tip') return `<div class="tj-tip">${b.t ? `<b>${esc(b.t)}</b>` : ''}<div>${b.h}</div></div>`;
  if (b.k === 'eq') return `<div class="tj-eq">${b.parts.map(x => ['أو', '='].includes(x) ? `<i>${esc(x)}</i>` : `<span>${esc(x)}</span>`).join('')}</div>`;
  if (b.k === 'verse') return `<div class="tj-verse"><small>${esc(b.src)}:</small>${b.lines.map(l => { const [a, c] = l.split(' ... '); return `<div><span>${esc(a)}</span><span>${esc(c || '')}</span></div>`; }).join('')}</div>`;
  if (b.k === 'rule') return `<div class="tj-rule"><h3>${esc(b.t)}</h3>
    <p><b>التعريف:</b> ${b.def}</p>
    ${b.letters ? `<p><b>حروفه:</b> <span class="tj-lt">${esc(b.letters)}</span></p>` : ''}
    ${b.how ? `<p><b>التوضيح:</b> ${b.how}</p>` : ''}${b.amount ? `<p><b>المقدار والحكم:</b> ${b.amount}</p>` : ''}
    ${b.ex ? `<div class="tj-exs"><b>الأمثلة:</b><div>${b.ex.map(q).join('')}</div></div>` : ''}
    ${b.note ? `<div class="tj-tip">${b.note}</div>` : ''}
    ${b.verse ? blockHtml({ k: 'verse', src: 'الدليل من تحفة الأطفال للشيخ سليمان الجمزوري', lines: b.verse }) : ''}</div>`;
  return '';
}
const qText = (s) => esc(s).replace(/﴿([^﴾]+)﴾/g, (_, x) => `<span class="tj-qt">﴿${x}﴾</span>`);
function exHtml(e, n) {
  const head = `<h4 class="tj-exh"><span>${arNum(n)}</span>${esc(e.t)}</h4>`;
  if (e.k === 'fill') return `<div class="tj-ex" data-k="fill">${head}${e.items.map((it, i) => `<p class="tj-fill">${esc(it).replace(/\[\[([^\]]+)\]\]/g, (_, a) => `<input class="tj-in" data-a="${a}" size="${Math.max(4, Math.ceil(a.split('|')[0].length * .7))}" autocomplete="off">`)}</p>`).join('')}<div class="row"><button class="btn primary sm" data-act="check">تحقق</button><button class="btn sm ghost" data-act="show">اعرض الإجابات</button><span class="tj-score"></span></div></div>`;
  if (e.k === 'choose') return `<div class="tj-ex" data-k="choose">${head}${e.items.map(([qq, opts, a], i) => `<div class="tj-ch" data-a="${a}"><p>${qText(qq)}</p><div>${opts.map((o, k) => `<button data-o="${k}">${qText(o)}</button>`).join('')}</div></div>`).join('')}<span class="tj-score"></span></div>`;
  if (e.k === 'match') return `<div class="tj-ex" data-k="match">${head}<div class="tj-match">${e.left.map((l, i) => `<label><span>${qText(l)}</span><select data-a="${e.key[i]}"><option value="">— اختر —</option>${e.right.map((r, k) => `<option value="${k}">${esc(r)}</option>`).join('')}</select></label>`).join('')}</div><div class="row"><button class="btn primary sm" data-act="check">تحقق</button><button class="btn sm ghost" data-act="show">اعرض الإجابات</button><span class="tj-score"></span></div></div>`;
  if (e.k === 'table') return `<div class="tj-ex" data-k="table">${head}<div class="tj-tbl"><div class="tj-tr th">${e.cols.map(c => `<span>${esc(c)}</span>`).join('')}</div>${e.rows.map(([w, a, why]) => `<div class="tj-tr"><span class="tj-qt">${esc(w)}</span><span><select data-a="${a}"><option value="">— اختر —</option>${e.opts.map((o, k) => `<option value="${k}">${esc(o)}</option>`).join('')}</select></span><span class="tj-why">${esc(why)}</span></div>`).join('')}</div><div class="row"><button class="btn primary sm" data-act="check">تحقق</button><button class="btn sm ghost" data-act="show">اعرض الإجابات</button><span class="tj-score"></span></div></div>`;
  if (e.k === 'open') return `<div class="tj-ex" data-k="open">${head}${e.items.map(([qq, a]) => `<div class="tj-open"><p>${qText(qq)}</p><textarea rows="2" placeholder="اكتب إجابتك هنا"></textarea><details><summary>الإجابة النموذجية</summary><p>${qText(a)}</p></details></div>`).join('')}</div>`;
  if (e.k === 'task') return `<div class="tj-ex" data-k="task">${head}<p>${esc(e.h)}</p><div class="row">${e.links.map(([t, h]) => `<a class="btn sm" href="${h}">${esc(t)}</a>`).join('')}</div></div>`;
  return '';
}
function wireExercises(root, onAllCorrect) {
  root.querySelectorAll('.tj-ex').forEach(ex => {
    const kind = ex.dataset.k, score = ex.querySelector('.tj-score');
    const report = (ok, total) => { score.textContent = `${arNum(ok)} / ${arNum(total)}`; score.className = 'tj-score ' + (ok === total ? 'good' : 'mid'); if (ok === total) onAllCorrect(); };
    if (kind === 'choose') {
      ex.addEventListener('click', (e) => {
        const b = e.target.closest('[data-o]'); if (!b) return; const box = b.closest('.tj-ch'); if (box.dataset.done) return;
        box.dataset.done = 1; const ok = b.dataset.o === box.dataset.a; box.dataset.ok = ok ? 1 : 0;
        b.classList.add(ok ? 'ok' : 'bad'); if (!ok) box.querySelector(`[data-o="${box.dataset.a}"]`).classList.add('ok');
        const all = [...ex.querySelectorAll('.tj-ch')]; if (all.every(x => x.dataset.done)) report(all.filter(x => x.dataset.ok === '1').length, all.length);
      });
      return;
    }
    ex.addEventListener('click', (e) => {
      const act = e.target.closest('[data-act]')?.dataset.act; if (!act) return;
      const fields = [...ex.querySelectorAll(kind === 'fill' ? 'input' : 'select')];
      if (act === 'show') { fields.forEach(f => { f.value = kind === 'fill' ? f.dataset.a.split('|')[0] : f.dataset.a; f.classList.remove('bad'); f.classList.add('shown'); }); ex.classList.add('revealed'); return; }
      let ok = 0;
      fields.forEach(f => { const good = kind === 'fill' ? okAnswer(f.value, f.dataset.a.split('|')) : f.value === f.dataset.a; f.classList.toggle('ok', good); f.classList.toggle('bad', !good); if (good) ok++; });
      if (kind === 'table') ex.classList.add('revealed');
      report(ok, fields.length);
    });
  });
}


// ---------- مسار الدورة: الوحدات والأيقونات والرسوم (تصميم خاص) ----------
const STAGE_COLORS = [['#2f9e6e', '#23784f'], ['#2e86c1', '#1f6391'], ['#8e5bb5', '#6c4290'], ['#d9892b', '#a9671b'], ['#c0453a', '#94322a']];
const UNITS = [
  ...STAGES.map((sg, i) => { const [k, t] = sg.t.split(': '); return { k, t, ids: sg.lessons.map(l => l.id), c: STAGE_COLORS[i][0], cd: STAGE_COLORS[i][1] }; }),
  { k: 'وحدة إثرائية', t: 'المخارج والصفات', ids: ['makharij', 'sifat'], c: '#15a08a', cd: '#0f7a69' },
  { k: 'وحدة إثرائية', t: 'دروس إضافية', ids: LESSONS.filter(l => !['makharij', 'sifat'].includes(l.id)).map(l => l.id), c: '#5f7d8c', cd: '#465f6b' },
];
const OFF = [0, 52, 78, 52, 0, -52, -78, -52];
const sv = (d, vb = '0 0 24 24') => `<svg viewBox="${vb}" aria-hidden="true">${d}</svg>`;
const ICON = {
  star: sv('<path d="M12 2.8l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 16.8l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z" fill="currentColor"/>'),
  check: sv('<path d="M4.5 12.5l4.8 4.8L19.5 7" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/>'),
  book: sv('<path d="M12 6.5C9.8 5 7 4.5 3.5 4.8v13c3.5-.3 6.3.2 8.5 1.7 2.2-1.5 5-2 8.5-1.7v-13C17 4.5 14.2 5 12 6.5z" fill="currentColor"/><path d="M12 6.5v13" stroke="rgba(0,0,0,.25)" stroke-width="1.4"/>'),
  crown: sv('<path d="M3.5 8l4.3 3.6L12 5l4.2 6.6L20.5 8l-1.8 10H5.3z" fill="currentColor"/><rect x="5.3" y="19" width="13.4" height="2.2" rx="1" fill="currentColor"/>'),
  mouth: sv('<path d="M3 12c2.5-3.2 5.6-4.6 9-4.6s6.5 1.4 9 4.6c-2.5 3.2-5.6 4.6-9 4.6S5.5 15.2 3 12z" fill="currentColor"/><path d="M6.5 12c1.8.9 3.6 1.3 5.5 1.3s3.7-.4 5.5-1.3" stroke="rgba(0,0,0,.3)" stroke-width="1.5" fill="none" stroke-linecap="round"/>'),
  letter: `<b class="tp-ar">ض</b>`,
  flag: sv('<path d="M6 21V4m0 1h10.5l-2 3.8 2 3.7H6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"/>'),
  bolt: sv('<path d="M13.5 2.5L5 13.5h6l-1.5 8 8.5-11h-6z" fill="currentColor"/>'),
  close: sv('<path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/>'),
};
const ART = [
  // مصحف على حامل
  `<svg viewBox="0 0 120 120"><ellipse cx="60" cy="108" rx="40" ry="6" fill="rgba(0,0,0,.08)"/><path d="M28 104l32-26 32 26" stroke="#9a6b3e" stroke-width="7" stroke-linecap="round" fill="none"/><path d="M60 40c-10-7-22-9-38-8v40c16-1 28 1 38 8z" fill="#fffdf6" stroke="#c79a2e" stroke-width="3"/><path d="M60 40c10-7 22-9 38-8v40c-16-1-28 1-38 8z" fill="#fffdf6" stroke="#c79a2e" stroke-width="3"/><path d="M32 46h20M32 54h20M32 62h16M68 46h20M68 54h20M72 62h16" stroke="var(--c)" stroke-width="2.6" stroke-linecap="round"/></svg>`,
  // فانوس
  `<svg viewBox="0 0 120 120"><path d="M60 6v12" stroke="#7a5a2a" stroke-width="3"/><circle cx="60" cy="8" r="5" fill="none" stroke="#7a5a2a" stroke-width="3"/><path d="M44 26h32l-6-8H50z" fill="var(--cd)"/><path d="M40 30h40l-6 52H46z" fill="#ffe9a8" stroke="var(--cd)" stroke-width="4"/><path d="M60 30v52M50 30l-2 52M70 30l2 52" stroke="var(--cd)" stroke-width="2" opacity=".5"/><circle cx="60" cy="58" r="9" fill="#ffb627"/><path d="M42 82h36l-5 12H47z" fill="var(--cd)"/><ellipse cx="60" cy="110" rx="30" ry="5" fill="rgba(0,0,0,.08)"/></svg>`,
  // قبة وهلال
  `<svg viewBox="0 0 120 120"><path d="M58 8a10 10 0 1 0 8 15 8 8 0 1 1-8-15z" fill="#c79a2e"/><path d="M60 26v8" stroke="#c79a2e" stroke-width="3"/><path d="M26 74c0-22 16-36 34-40 18 4 34 18 34 40z" fill="var(--c)"/><rect x="22" y="74" width="76" height="32" rx="3" fill="var(--cd)"/><path d="M52 106V90a8 8 0 0 1 16 0v16z" fill="#ffe9a8"/><path d="M32 86a5 5 0 0 1 10 0v8H32zM78 86a5 5 0 0 1 10 0v8H78z" fill="#ffe9a8"/><ellipse cx="60" cy="110" rx="44" ry="5" fill="rgba(0,0,0,.08)"/></svg>`,
  // موجة صوت (المد)
  `<svg viewBox="0 0 120 120"><rect x="14" y="30" width="92" height="60" rx="22" fill="var(--c)"/><path d="M42 90l-8 16 20-16z" fill="var(--c)"/><path d="M32 60h6M44 48v24M54 40v40M64 50v20M74 44v32M84 54v12" stroke="#fff" stroke-width="5" stroke-linecap="round"/></svg>`,
  // كأس الإنجاز
  `<svg viewBox="0 0 120 120"><path d="M38 14h44v26a22 22 0 0 1-44 0z" fill="#f2b632"/><path d="M38 22H24a14 14 0 0 0 16 18M82 22h14a14 14 0 0 1-16 18" fill="none" stroke="#f2b632" stroke-width="6"/><rect x="54" y="62" width="12" height="18" fill="#d99b1c"/><rect x="38" y="80" width="44" height="12" rx="4" fill="var(--cd)"/><path d="M60 24l3 6 6.5 1-4.7 4.4 1.2 6.4L60 38.8l-6 3 1.2-6.4-4.7-4.4 6.5-1z" fill="#fff8d8"/><ellipse cx="60" cy="102" rx="32" ry="5" fill="rgba(0,0,0,.08)"/></svg>`,
];

export async function mount(view, ctx) {
  const st = Object.assign({ lesson: 'c1', mk: 'aqsa', done: {} }, store.get('tajweed', {}));
  if (!ALL.some(l => l.id === st.lesson)) st.lesson = 'c1';
  if (ctx.arg && ALL.some(l => l.id === ctx.arg)) st.lesson = ctx.arg;
  const save = () => store.set('tajweed', st);
  st.open = !!ctx.arg;
  const doneCount = () => COURSE.filter(l => st.done[l.id]).length;
  view.innerHTML = `<div id="tjPathView"></div><section class="tj-main tj-lessonview card" id="tjMain" hidden></section>`;
  const refreshNav = () => { if (!st.open) renderPath(); };
  function renderPath() {
    const d = doneCount(), curId = COURSE.find(l => !st.done[l.id])?.id;
    const curStage = STAGES.find(sg => sg.lessons.some(l => l.id === curId)) || STAGES[STAGES.length - 1];
    $('#tjPathView').innerHTML = `
      <div class="tp-stats">
        <span title="الدروس المنجزة">${ICON.check}<b>${arNum(d)}</b><small>/ ${arNum(COURSE.length)}</small></span>
        <span title="المرحلة الحالية">${ICON.flag}<b>${arNum(STAGES.indexOf(curStage) + 1)}</b><small>من ${arNum(STAGES.length)}</small></span>
        <span title="نسبة الإنجاز">${ICON.bolt}<b>${arNum(Math.round(d / COURSE.length * 100))}٪</b></span>
      </div>
      ${UNITS.map((u, ui) => {
        const ls = u.ids.map(id => ALL.find(x => x.id === id));
        const uDone = ls.every(l => st.done[l.id]);
        return `<section class="tp-unit" style="--c:${u.c};--cd:${u.cd}">
          <header class="tp-banner"><div><small>${esc(u.k)}</small><b>${esc(u.t)}</b></div>${uDone ? `<span class="tp-ok">${ICON.check}</span>` : ''}</header>
          <div class="tp-path ${ui % 2 ? 'alt' : ''}">
            ${ls.map((l, i) => {
              const done = st.done[l.id], isCur = l.id === curId, future = l.course && !done && !isCur;
              const ic = done ? ICON.check : l.review ? ICON.crown : l.id === 'makharij' ? ICON.mouth : l.id === 'sifat' ? ICON.letter : i === 0 && l.course ? ICON.book : ICON.star;
              const x = OFF[i % OFF.length] * (ui % 2 ? -1 : 1);
              return `<div class="tp-row" style="--x:${x}px">${isCur ? '<span class="tp-bub">ابدأ</span>' : ''}
                <button class="tp-node ${done ? 'done' : ''} ${isCur ? 'cur' : ''} ${future ? 'future' : ''}" data-l="${l.id}" aria-label="${esc(l.t)}">${ic}</button>
                <span class="tp-lbl">${esc(l.t)}</span></div>`;
            }).join('')}
            <div class="tp-art">${ART[ui % ART.length]}</div>
          </div></section>`;
      }).join('')}
      <p class="small muted tj-src">مرتّب على خطة كتاب: ${esc(SOURCE)}.</p>`;
  }
  let art = null;
  // ---------- جزيئات الهواء وتشغيل النطق ----------
  let partRAF = null, speaking = false, curLetter = null, curMk = null;
  function startParticles() {
    cancelAnimationFrame(partRAF);
    const air = $('#tjAir'), g1 = $('#tsParts'), g2 = $('#tsParts2'); if (!air || !g1) return;
    const N = 26, ns = 'http://www.w3.org/2000/svg';
    g1.innerHTML = ''; g2.innerHTML = '';
    const ps = Array.from({ length: N }, (_, i) => {
      const glow = document.createElementNS(ns, 'circle'), core = document.createElementNS(ns, 'circle');
      const r = 3.6 + (i % 4) * 1.5; glow.setAttribute('r', r * 2.2); core.setAttribute('r', r * .8);
      glow.setAttribute('fill', '#47c8ff'); core.setAttribute('fill', '#e6fbff'); g1.appendChild(glow); g2.appendChild(core);
      return { glow, core, ph: i / N, jit: ((i * 37) % 11 - 5) * 1.9 };
    });
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const tick = (now) => {
      const len = air.getTotalLength(); if (!len) { partRAF = requestAnimationFrame(tick); return; }
      const speed = speaking ? 1500 : 3400;
      ps.forEach(p => {
        const t = reduce ? p.ph : ((now / speed) + p.ph) % 1, pt = air.getPointAtLength(t * len);
        const a = Math.sin(Math.PI * t) * (speaking ? 1 : .7);
        [p.glow, p.core].forEach(c => { c.setAttribute('cx', pt.x + p.jit); c.setAttribute('cy', pt.y + p.jit * .6); c.setAttribute('opacity', a.toFixed(2)); });
      });
      if (!reduce) partRAF = requestAnimationFrame(tick);
    };
    partRAF = requestAnimationFrame(tick);
  }
  function setSpeaking(on) {
    speaking = on; art?.speak(on);
    $('.ts-card')?.classList.toggle('speaking', on);
    $('#tsPlay')?.classList.toggle('on', on);
    $('#tsPlay') && ($('#tsPlay').innerHTML = on ? PAUSE : PLAY);
  }
  // ---------- نطق الشيخ: مشغّل يوتيوب نفسه تحت اللوحة ----------
  const onYT = (e) => { if (!/youtube(-nocookie)?\.com$/.test(new URL(e.origin || location.href).hostname)) return; let d; try { d = JSON.parse(e.data); } catch { return; } const v = d.event === 'onStateChange' ? d.info : d.info?.playerState; if (v === 1) setSpeaking(true); else if (v === 0 || v === 2) setSpeaking(false); };
  function closeClip() { const b = $('#tsVid'); if (b) { b.hidden = true; b.innerHTML = ''; } removeEventListener('message', onYT); $$('.ts-talk button').forEach(x => x.classList.remove('on')); setSpeaking(false); }
  function openClip(kind) {
    const id = clipsOf(curLetter, curMk)[kind], box = $('#tsVid'); if (!id || !box) return; const same = !box.hidden && box.dataset.id === id; closeClip(); if (same) return;
    if (!navigator.onLine) { box.hidden = false; box.dataset.id = ''; box.innerHTML = '<p class="ts-off">يحتاج نطق الشيخ إلى اتصال بالإنترنت.</p>'; return; }
    box.hidden = false; box.dataset.id = id; box.innerHTML = `<iframe src="${embed(id)}" title="الشيخ أيمن سويد" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe>`;
    addEventListener('message', onYT); const f = box.firstChild; f.onload = () => { const p = (o) => f.contentWindow?.postMessage(JSON.stringify(o), '*'); p({ event: 'listening', id: 1, channel: 'widget' }); p({ event: 'command', func: 'addEventListener', args: ['onStateChange'], id: 1, channel: 'widget' }); };
    $(`.ts-talk [data-clip="${kind}"]`)?.classList.add('on'); box.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }
  function selectLetter(c) {
    if (c !== curLetter) closeClip(); curLetter = c; if (art) place(art.pose(curMk, c));
    $$('[data-say]').forEach(b => b.classList.toggle('on', b.dataset.say === c));
    const m = MAKHARIJ.find(x => x[0] === curMk);
    $('#tsName').innerHTML = `<b class="ar">${esc(syllable(c, m[0]))}</b><span>${esc(LNAME[c] || '')}</span>`;
    const k = clipsOf(c, curMk); $('#tsPlay').hidden = !k.say; $('.ts-talk').innerHTML = `${k.say ? `<button class="btn" data-clip="say">${PLAY}<span>نطق الحرف</span></button>` : ''}${k.talk ? `<button class="btn" data-clip="talk">${PLAY}<span>${k.lec ? 'محاضرة الشيخ في المخارج' : 'شرح الشيخ للحرف'}</span></button>` : ''}`;
  }
  // المخرج المضيء وتسميته وتيار الهواء بحسب هيئة الحرف
  function place(p) {
    const m = MAKHARIJ.find(x => x[0] === curMk), [x, y] = p.at, [lx, ly] = p.call, call = $('#tsCall'), t1 = call.querySelector('.t1'), t2 = call.querySelector('.t2'), k = p.big || 1;
    [['#tjSpot', 58 * k], ['#mkRing', 38 * k], ['#tjDot', 9]].forEach(([q, r]) => { const c = $(q); c.setAttribute('cx', x); c.setAttribute('cy', y); c.setAttribute('r', r); });
    ['#tjSpot', '#mkRing'].forEach(q => { const c = $(q); c.classList.remove('pulse'); void c.getBoundingClientRect(); c.classList.add('pulse'); });
    const air = airOf(curMk, p.nasal); $('#tjAir').setAttribute('d', air); $('#mkFlow').setAttribute('d', air);
    const L = lettersOf(m); t1.textContent = m[1].replace(/ \(.*\)/, ''); t2.textContent = curMk === 'khay' ? '(مخرج الغنة)' : curMk === 'jawf' ? '(حروف المد)' : `(${L.length < 2 ? 'مخرج ' : ''}${L.map(l => ARNAME[l] || l).join(' و')})`;
    t1.setAttribute('x', lx); t1.setAttribute('y', ly); t2.setAttribute('x', lx); t2.setAttribute('y', ly + 40);
    const w = Math.max(t1.getBBox().width, 60) / 2 + 12, sx = Math.max(lx - w, Math.min(lx + w, x)), sy = Math.abs(sx - lx) < w - 1 ? (y > ly ? ly + 54 : ly - 44) : ly - 6;
    const left = lx < 200 && y > ly + 60;   // التسمية اليسرى: الخط من أسفلها حتى لا يقطع الكلام
    call.querySelector('path').setAttribute('d', left ? `M${lx + 60},${ly + 56} L${x},${y}` : `M${sx},${sy} L${x},${y}`);
    call.classList.remove('in'); void call.getBoundingClientRect(); call.classList.add('in');
    $$('.mk-lab').forEach(g => g.classList.toggle('dim', Math.abs(+g.dataset.x - lx) < 240 && Math.abs(+g.dataset.y - ly) < 100));
  }
  function showMakhraj(id, letter) {
    const m = MAKHARIJ.find(x => x[0] === id) || MAKHARIJ[0];
    st.mk = m[0]; save(); curMk = m[0];
    const [, name, , desc] = m, letters = lettersOf(m);
    $$('[data-mk]').forEach(b => b.classList.toggle('on', b.dataset.mk === m[0]));
    $('#tsTitle').textContent = name;
    $('#tsKeys').innerHTML = letters.map(c => `<button class="ts-key" data-say="${c}" aria-label="انطق ${esc(c)}"><span class="ar">${esc(c === 'غنة' ? 'نّ' : c)}</span>${WAVE}</button>`).join('');
    $('#tsDesc').innerHTML = `<p>${esc(desc)}</p>`;
    selectLetter(letter && letters.includes(letter) ? letter : letters[0]);
    startParticles();
  }
  function renderCourse(L, main) {
    const stage = STAGES.find(s => s.id === L.stage);
    main.innerHTML = `<div class="tj-kicker">${esc(stage.t)} — الدرس ${arNum(L.n)}</div><h2>${esc(L.t)}</h2>
      <div class="tj-goal"><b>هدف الدرس:</b> ${esc(L.goal)}</div>
      ${L.blocks.map(blockHtml).join('')}
      ${L.ex?.length ? `<h3 class="tj-h tj-exs-title">تدريبات وأنشطة</h3>${L.ex.map((e, i) => exHtml(e, i + 1)).join('')}` : ''}
      ${L.review ? `<h3 class="tj-h tj-exs-title">الاختبار الشامل</h3><div id="tjReview"></div>` : ''}
      <div class="tj-done-row"><button class="btn ${st.done[L.id] ? '' : 'primary'}" id="tjDone">${st.done[L.id] ? 'أتممت هذا الدرس — إلغاء' : 'أتممت هذا الدرس'}</button></div>
      <p class="small muted tj-src">مرتّب على خطة كتاب: ${esc(SOURCE)}. والأصل في التجويد التلقي والمشافهة من شيخ متقن.</p>`;
    const markDone = () => { if (!st.done[L.id]) { st.done[L.id] = true; save(); refreshNav(); const b = $('#tjDone'); if (b) { b.textContent = 'أتممت هذا الدرس — إلغاء'; b.classList.remove('primary'); } } };
    wireExercises(main, () => { const all = [...main.querySelectorAll('.tj-score')]; if (all.length && all.every(s => s.classList.contains('good'))) markDone(); });
    $('#tjDone').onclick = () => { st.done[L.id] = !st.done[L.id]; save(); refreshNav(); renderCourse(L, main); addPager(L, main); topBar(L, main); };
    if (L.review) {
      let score = 0, i = 0; const box = $('#tjReview'); const QZ = [...REVIEW].sort(() => Math.random() - .5);
      const step = () => {
        if (i >= QZ.length) { box.innerHTML = `<div class="tj-result"><b>${arNum(score)} / ${arNum(QZ.length)}</b><p>${score >= QZ.length * .9 ? 'ممتاز — بارك الله فيك، أتممت الدورة.' : score >= QZ.length * .7 ? 'جيد جداً، راجع الأحكام التي أخطأت فيها.' : 'راجع الدروس ثم أعد المحاولة.'}</p><button class="btn primary" id="tjAgain">إعادة الاختبار</button></div>`; if (score >= QZ.length * .7) markDone(); $('#tjAgain').onclick = () => { score = 0; i = 0; QZ.sort(() => Math.random() - .5); step(); }; return; }
        const [qq, opts, ans] = QZ[i]; const order = opts.map((o, k) => [o, k]).sort(() => Math.random() - .5);
        box.innerHTML = `<p class="muted">السؤال ${arNum(i + 1)} من ${arNum(QZ.length)}</p><p class="tj-q">${qText(qq)}</p><div class="tj-opts">${order.map(([o, k]) => `<button data-k="${k}">${qText(o)}</button>`).join('')}</div>`;
        box.onclick = (e) => { const b = e.target.closest('[data-k]'); if (!b || box.dataset.lock) return; box.dataset.lock = 1; const ok = +b.dataset.k === ans; if (ok) score++; b.classList.add(ok ? 'ok' : 'bad'); if (!ok) box.querySelector(`[data-k="${ans}"]`).classList.add('ok'); setTimeout(() => { delete box.dataset.lock; i++; step(); }, 1000); };
      };
      step();
    }
  }
  function addPager(L, main) {
    const idx = ALL.indexOf(L);
    main.insertAdjacentHTML('beforeend', `<div class="row tj-pager"><button class="btn" data-back>${icon('back')}<span>المسار</span></button><span class="spacer"></span>${idx < ALL.length - 1 ? `<button class="btn primary" data-l="${ALL[idx + 1].id}"><span>الدرس التالي</span>${icon('next')}</button>` : ''}</div>`);
  }
  function render() {
    const main = $('#tjMain'); main.onclick = null;
    $('#tjPathView').hidden = st.open; main.hidden = !st.open;
    cancelAnimationFrame(partRAF); art?.destroy(); art = null; closeClip(); speaking = false;
    if (!st.open) { renderPath(); return; }
    const L = ALL.find(l => l.id === st.lesson) || ALL[0];
    if (L.course) { renderCourse(L, main); addPager(L, main); topBar(L, main); return; }
    if (L.interactive) {
      main.innerHTML = `<p class="ts-sub">اختر مخرجاً أو حرفاً لترى موضعه وحركة اللسان والشفتين.</p>
        <div class="ts-card">${artHTML()}</div>
        <div class="ts-ctrl">
          <h3 id="tsTitle"></h3>
          <div class="ts-keyrow"><div id="tsKeys" class="ts-keys"></div><span class="ts-badge">${WAVE}<span>بصوت الشيخ أيمن سويد<br><small>والأصل التلقي من شيخ متقن</small></span></span></div>
          <div class="ts-player"><button id="tsPlay" class="ts-play" aria-label="تشغيل النطق">${PLAY}</button><div class="ts-bars">${Array.from({ length: 34 }, (_, i) => `<i style="--h:${(22 + Math.abs(Math.sin(i * 1.7) * 60 + Math.sin(i * .6) * 18)).toFixed(0)}%;--d:${(i % 7) * .07}s"></i>`).join('')}</div><div id="tsName" class="ts-name"></div></div>
          <div class="ts-talk"></div><div id="tsVid" class="ts-vid" hidden></div>
          <div id="tsDesc" class="ts-desc"></div>
          <h4>المخارج السبعة عشر</h4>
          <div class="tj-mks">${MAKHARIJ.map(([id, n, l]) => `<button data-mk="${id}"><b>${esc(id === 'khay' ? 'الغنّة' : l.replace(' (المدّية)', ''))}</b><small>${esc(n)}</small></button>`).join('')}</div>
          <h4>أو اختر حرفاً:</h4><div class="tj-abc">${Object.keys(MAKH_OF).map(c => `<button data-ch="${c}">${c}</button>`).join('')}<button data-ch="ا">ا</button></div>
        </div>`;
      main.onclick = (e) => {
        const b = e.target.closest('[data-mk]'); if (b) { showMakhraj(b.dataset.mk); $('.ts-card').scrollIntoView({ behavior: 'smooth', block: 'center' }); }
        const c = e.target.closest('[data-ch]'); if (c) { showMakhraj(c.dataset.ch === 'ا' ? 'jawf' : MAKH_OF[c.dataset.ch], c.dataset.ch); $('.ts-card').scrollIntoView({ behavior: 'smooth', block: 'center' }); }
        const k = e.target.closest('[data-say]'); if (k) { closeClip(); selectLetter(k.dataset.say); openClip(clipsOf(k.dataset.say, curMk).say ? 'say' : 'talk'); }
        if (e.target.closest('#tsPlay')) openClip('say');
        const cl = e.target.closest('[data-clip]'); if (cl) openClip(cl.dataset.clip);
      };
      art = mountArt($('.mk-art')); showMakhraj(st.mk);
    } else if (L.sifat) {
      main.innerHTML = `<h2>${esc(L.t)}</h2>
        <div class="tj-rules">
          <div><b>الهمس ↔ الجهر</b><p>الهمس جريان النفَس: «فحثّه شخص سكت»، والباقي مجهور.</p></div>
          <div><b>الشدة ↔ الرخاوة</b><p>الشدة انحباس الصوت: «أجد قط بكت»، والتوسط: «لن عمر»، والباقي رخو.</p></div>
          <div><b>الاستعلاء ↔ الاستفال</b><p>الاستعلاء ارتفاع اللسان: «خصّ ضغط قظ».</p></div>
          <div><b>الإطباق ↔ الانفتاح</b><p>الإطباق: ص ض ط ظ.</p></div>
          <div><b>الإذلاق ↔ الإصمات</b><p>الإذلاق خفة النطق: «فرّ من لُبّ».</p></div>
          <div><b>صفات لا ضد لها</b><p>الصفير (ص ز س)، القلقلة (قطب جد)، اللين، الانحراف (ل ر)، التكرير (ر)، التفشي (ش)، الاستطالة (ض)، الغنة (ن م).</p></div></div>
        <h4>اختر حرفاً لمعرفة صفاته ومخرجه:</h4>
        <div class="tj-abc">${Object.keys(SIFAT).map(c => `<button data-sf="${c}">${c}</button>`).join('')}</div><div id="tjSf" class="tj-sf"></div>`;
      main.onclick = (e) => { const g = e.target.closest('[data-goto-mk]'); if (g) { st.mk = g.dataset.gotoMk; st.lesson = 'makharij'; save(); render(); return; }
        const b = e.target.closest('[data-sf]'); if (!b) return; const c = b.dataset.sf; $$('[data-sf]').forEach(x => x.classList.toggle('on', x === b)); const mk = MAKHARIJ.find(m => m[0] === MAKH_OF[c]);
        $('#tjSf').innerHTML = `<div class="tj-big">${c}</div><div><p><b>المخرج:</b> ${esc(mk ? mk[1] : '—')}</p><div class="tj-tags">${SIFAT[c].split(' ').map(x => `<span>${esc(x)}</span>`).join('')}</div>
          <button class="btn sm" data-goto-mk="${MAKH_OF[c] || 'jawf'}"><span>اعرض مخرجه في الرسم</span>${icon('next')}</button></div>`; };
    } else { main.innerHTML = `<h2>${esc(L.t)}</h2>${L.h}`; }
    addPager(L, main); topBar(L, main);
  }
  function topBar(L, main) {
    const u = UNITS.find(x => x.ids.includes(L.id));
    main.insertAdjacentHTML('afterbegin', `<div class="tp-top" style="--c:${u.c}"><button class="tp-back" data-back aria-label="رجوع إلى المسار">${ICON.close}</button><div class="tp-tbar"><i style="width:${Math.round((u.ids.indexOf(L.id) + 1) / u.ids.length * 100)}%"></i></div><small>${esc(u.k)}</small></div>`);
  }
  view.addEventListener('click', (e) => {
    if (e.target.closest('[data-back]')) { st.open = false; render(); const n = $(`[data-l="${st.lesson}"]`); (n || view).scrollIntoView({ block: 'center' }); return; }
    const b = e.target.closest('[data-l]'); if (b) { st.lesson = b.dataset.l; st.open = true; save(); render(); scrollTo({ top: 0 }); }
  });
  refreshNav(); render();
  return () => { art?.destroy(); cancelAnimationFrame(partRAF); closeClip(); };
}
