// =====================================================================
//  رفيق العمرة: يُستعمل في الحرم نفسه. عدّاد أشواط بزر كبير، وما يُقال في كل موضع،
//  ويحفظ تقدّمه فلا يضيع إن أُغلق الهاتف، ويعمل دون إنترنت، ويُبقي الشاشة مضاءة.
// =====================================================================
import { uiLoc } from '../core/i18n.js';
import { store, $, $$, esc, arNum, toast, modal } from '../core/util.js';
import { icon } from '../core/icons.js';
import * as N from '../core/narrator.js';
import { report } from '../core/files.js';

const ORD = ['', 'الأول', 'الثاني', 'الثالث', 'الرابع', 'الخامس', 'السادس', 'السابع'];
const TALB = 'لَبَّيْكَ اللَّهُمَّ لَبَّيْكَ، لَبَّيْكَ لَا شَرِيكَ لَكَ لَبَّيْكَ، إِنَّ الْحَمْدَ وَالنِّعْمَةَ لَكَ وَالْمُلْكَ، لَا شَرِيكَ لَكَ';
const SAFA = 'اللهُ أَكْبَرُ، اللهُ أَكْبَرُ، اللهُ أَكْبَرُ، لَا إِلَهَ إِلَّا اللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ، لَهُ الْمُلْكُ وَلَهُ الْحَمْدُ وَهُوَ عَلَى كُلِّ شَيْءٍ قَدِيرٌ، لَا إِلَهَ إِلَّا اللَّهُ وَحْدَهُ، أَنْجَزَ وَعْدَهُ، وَنَصَرَ عَبْدَهُ، وَهَزَمَ الْأَحْزَابَ وَحْدَهُ';
const ENTER = 'بِسْمِ اللَّهِ، وَالصَّلَاةُ وَالسَّلَامُ عَلَى رَسُولِ اللَّهِ، اللَّهُمَّ افْتَحْ لِي أَبْوَابَ رَحْمَتِكَ';
const GREEN = 'رَبِّ اغْفِرْ وَارْحَمْ، إِنَّكَ أَنْتَ الْأَعَزُّ الْأَكْرَمُ';
const Q = { maqam: 'وَٱتَّخِذُواْ مِن مَّقَامِ إِبۡرَٰهِـۧمَ مُصَلࣰّى', safa: 'إِنَّ ٱلصَّفَا وَٱلۡمَرۡوَةَ مِن شَعَآئِرِ ٱللَّهِ', rukn: 'رَبَّنَآ ءَاتِنَا فِي ٱلدُّنۡيَا حَسَنَةࣰ وَفِي ٱلۡأٓخِرَةِ حَسَنَةࣰ وَقِنَا عَذَابَ ٱلنَّارِ', qabul: 'رَبَّنَا تَقَبَّلۡ مِنَّآۖ إِنَّكَ أَنتَ ٱلسَّمِيعُ ٱلۡعَلِيمُ' };
export const RAFIQ_SAY = [TALB, ENTER, SAFA, GREEN, 'رَبَّنَا آتِنَا فِي الدُّنْيَا حَسَنَةً وَفِي الْآخِرَةِ حَسَنَةً وَقِنَا عَذَابَ النَّارِ'];

// m = للرجل، f = للمرأة
const STAGES = [
  { id: 'ihram', n: 'الإحرام', next: 'نويتُ ولبّيت',
    m: ['اغتسل وتطيّب في بدنك، والبس الإزار والرداء.', 'انوِ العمرة بقلبك عند الميقات، ثم لبِّ وارفع صوتك.', 'في الطائرة: انوِ إذا حاذيت الميقات أو قبله بقليل.'],
    f: ['اغتسلي، والبسي ما شئتِ من الثياب الساترة، بلا نقاب ولا قفازين.', 'انوي العمرة بقلبك عند الميقات، ثم لبّي بصوت تسمعينه.', 'في الطائرة: انوي إذا حاذيتِ الميقات أو قبله بقليل.'],
    say: TALB, warn: { m: 'بعد النية لا تأخذ من شعرك ولا أظفارك، ولا تتطيّب، ولا تلبس المخيط، ولا تغطِّ رأسك.', f: 'بعد النية لا تأخذي من شعرك ولا أظفارك، ولا تتطيّبي، ولا تنتقبي.' } },
  { id: 'enter', n: 'دخول المسجد', next: 'أنا عند الحجر الأسود',
    m: ['ادخل برجلك اليمنى، وقل دعاء دخول المسجد.', 'اقصد الحجر الأسود، واقطع التلبية إذا بدأت الطواف.', 'عند الحجر اضطبع قبل أن تبدأ: اجعل وسط ردائك تحت إبطك الأيمن، وطرفيه على كتفك الأيسر.'],
    f: ['ادخلي برجلك اليمنى، وقولي دعاء دخول المسجد.', 'اقصدي الحجر الأسود، واقطعي التلبية إذا بدأتِ الطواف.'], say: ENTER, warn: { m: 'الطواف من وراء حِجر إسماعيل؛ فمن دخل من فتحته لم يصح شوطه.', f: 'الطواف من وراء حِجر إسماعيل؛ فمن دخلت من فتحته لم يصح شوطها.' } },
  { id: 'tawaf', n: 'الطواف', laps: 1 },
  { id: 'maqam', n: 'ركعتا الطواف', next: 'صلّيت الركعتين',
    m: ['غطِّ كتفيك الآن.', 'صلِّ ركعتين خلف مقام إبراهيم إن تيسّر، وإلا ففي أي مكان من المسجد.', 'اقرأ في الأولى «الكافرون»، وفي الثانية «الإخلاص».'],
    f: ['صلّي ركعتين خلف مقام إبراهيم إن تيسّر، وإلا ففي أي مكان من المسجد.', 'اقرئي في الأولى «الكافرون»، وفي الثانية «الإخلاص».'], ayah: Q.maqam, src: 'البقرة: ١٢٥' },
  { id: 'zamzam', n: 'زمزم', next: 'أنا على الصفا',
    m: ['اشرب من ماء زمزم حتى ترتوي، وادعُ بما شئت.', 'ارجع إلى الحجر الأسود فاستلمه إن تيسّر، ثم توجّه إلى الصفا.'],
    f: ['اشربي من ماء زمزم حتى ترتوي، وادعي بما شئتِ.', 'ثم توجّهي إلى الصفا.'], hadith: 'ماءُ زمزمَ لما شُرِبَ له', src: 'رواه ابن ماجه (٣٠٦٢)، وصححه الألباني' },
  { id: 'sai', n: 'السعي', laps: 1 },
  { id: 'halq', n: 'الحلق أو التقصير', next: 'أتممتُ العمرة',
    m: ['احلق رأسك، أو قصّر من جميعه. والحلق أفضل.', 'وبهذا حللتَ من إحرامك.'], f: ['قصّري من أطراف شعرك قدر أنملة.', 'وبهذا حللتِ من إحرامك.'], warn: { m: 'لا يكفي قصّ شعرات من جانب الرأس.', f: '' } },
  { id: 'done', n: 'تمّت العمرة' },
];
const PLACES = {
  tawaf: (l, f) => [
    { id: 'stone', n: 'عند الحجر', act: f ? 'استقبليه وأشيري إليه بيمينك وكبّري، ثم امضي والكعبة عن يسارك.' : 'استقبله وأشر إليه بيمينك وكبّر، ثم امضِ والكعبة عن يسارك.', say: l === 1 ? 'بِسْمِ اللَّهِ، وَاللَّهُ أَكْبَرُ' : 'اللهُ أَكْبَرُ' },
    { id: 'walk', n: 'في الطواف', act: f ? 'اذكري الله، واقرئي القرآن، وادعي بما شئتِ.' : `${l < 4 ? 'أسرع مع تقارب الخطى إن تيسّر (الرَّمَل).' : 'امشِ مشيك المعتاد.'} واذكر الله، واقرأ القرآن، وادعُ بما شئت.`, note: 'لا يثبت دعاء مخصوص لكل شوط.' },
    { id: 'corner', n: 'بين الركنين', act: f ? 'المسي الركن اليماني بيمينك إن تيسّر، وإلا فأشيري إليه.' : 'المس الركن اليماني بيمينك إن تيسّر بلا تقبيل، وإلا فأشر إليه.', ayah: Q.rukn, src: 'البقرة: ٢٠١' }],
  sai: (l, f) => { const hill = l % 2 ? 'الصفا' : 'المروة'; return [
    { id: 'hill', n: `على ${hill}`, act: f ? 'استقبلي القبلة وارفعي يديك، وقولي هذا الذكر ثلاثاً، وادعي بينه.' : 'استقبل القبلة وارفع يديك، وقل هذا الذكر ثلاثاً، وادعُ بينه.', pre: l === 1 ? Q.safa : '', pre2: l === 1 ? 'أَبْدَأُ بِمَا بَدَأَ اللَّهُ بِهِ' : '', say: SAFA },
    { id: 'walk', n: 'في السعي', act: f ? 'امشي واذكري الله وادعي بما شئتِ.' : 'امشِ واذكر الله وادعُ بما شئت.' },
    { id: 'green', n: 'العلمان الأخضران', act: f ? 'امشي مشيك المعتاد، فالإسراع للرجال.' : 'أسرع سعياً شديداً بين العلمين الأخضرين إن تيسّر.', say: GREEN, note: 'أثر عن ابن مسعود وابن عمر رضي الله عنهم.' }]; },
};
const HELP = [
  ['شككتُ في عدد الأشواط', 'ابنِ على الأقل: إن شككت أهي ثلاثة أم أربعة فاجعلها ثلاثة. وإن أخبرك بالعدد عدلان أخذت بقولهما.'],
  ['أُقيمت الصلاة وأنا أطوف أو أسعى', 'صلِّ مع الجماعة، ثم أكمل ما بقي. وابدأ الشوط الذي قطعته من أوله: من الحجر الأسود في الطواف.'],
  ['انتقض وضوئي', 'في الطواف: تتوضأ وتعيده، فلا يصحّ الطواف إلا بطهارة. أما السعي فالطهارة فيه سنّة.'],
  ['تعبتُ', 'اجلس واسترح ثم أكمل، ولا بأس بفاصل يسير. ومن شقّ عليه المشي طاف وسعى راكباً.'],
  ['حاضت المرأة', 'لا تطوف حتى تطهر وتغتسل، وتبقى على إحرامها. وإن كانت قد أتمّت الطواف فلها أن تسعى وتقصّر.'],
  ['نسيتُ شوطاً', 'إن تذكرت قريباً أتيت به. وإن طال الفصل أو انصرفت فاسأل أهل العلم قبل أن تتحلل.'],
];
const blank = () => ({ on: 0, sex: 'm', who: '', stage: 0, tawaf: 0, sai: 0, t0: 0, tt: [], ts: [], end: 0 });
/** سطر يصف أين وصل (للرئيسية) */
export function rafiqLine() { const s = store.get('rafiq'); if (!s?.on) return null; const g = STAGES[s.stage]; return g.laps ? `${g.n}: أتممت ${arNum(s[g.id])} من ٧` : g.n; }

const RING = (n, dir) => { const R = 118, C = 140, out = []; for (let i = 0; i < 7; i++) { const g = .075, a0 = i / 7 * Math.PI * 2 + g, a1 = (i + 1) / 7 * Math.PI * 2 - g, p = (a) => { const t = Math.PI / 2 - dir * a; return `${(C + Math.cos(t) * R).toFixed(1)} ${(C - Math.sin(t) * R).toFixed(1)}`; }; out.push(`<path d="M${p(a0)}A${R} ${R} 0 0 ${dir > 0 ? 1 : 0} ${p(a1)}" class="${i < n ? 'ok' : i === n ? 'now' : ''}"/>`); } return `<svg viewBox="0 0 280 280" class="rf-ring" aria-hidden="true">${out.join('')}</svg>`; };
const min = (ms) => { const m = Math.max(1, Math.round(ms / 60000)); return m < 60 ? `${arNum(m)} دقيقة` : `${arNum(Math.floor(m / 60))} س ${arNum(m % 60)} د`; };

export async function mount(view) {
  let S = Object.assign(blank(), store.get('rafiq', {})), lock = null, place = 0, sure = 0; const save = () => store.set('rafiq', S);
  const intro = () => {
    document.body.classList.remove('rf-on'); lock?.release?.().catch(() => {}); lock = null; const log = store.get('umrahLog', []);
    view.innerHTML = `<div class="page-head"><h1>رفيق العمرة</h1><p>معك في الحرم: يعدّ أشواطك بزر كبير، ويعرض ما يُقال في كل موضع. يعمل بدون نت.</p></div>
    ${S.on ? `<button class="rf-res" id="rfRes"><span class="hm-i">${icon('locate')}</span><span><b>أكمل عمرتك</b><small>${esc(rafiqLine())}</small></span>${icon('next')}</button>` : ''}
    <section class="card rf-set"><div class="seg" id="rfSex"><button data-s="m" class="${S.sex === 'm' ? 'on' : ''}">رجل</button><button data-s="f" class="${S.sex === 'f' ? 'on' : ''}">امرأة</button></div>
      <div class="seg" id="rfFor"><button data-w="0" class="${S.who ? '' : 'on'}">عمرة لنفسي</button><button data-w="1" class="${S.who ? 'on' : ''}">عن غيري</button></div>
      <input id="rfWho" type="text" maxlength="40" placeholder="اسم من تعتمر عنه" value="${esc(S.who)}" ${S.who ? '' : 'hidden'}>
      <button class="btn primary rf-go" id="rfGo">${S.on ? 'ابدأ عمرة جديدة' : 'ابدأ العمرة'}</button></section>
    <div class="row" style="margin-top:12px"><a class="btn" href="#sim3d-umrah">${icon('sim3d')}<span>شاهد محاكاة العمرة</span></a><a class="btn" href="#hajj">${icon('hajj')}<span>صفة العمرة</span></a></div>
    ${log.length ? `<h2 class="hg-t" style="margin-top:24px">عمراتك</h2><div class="card rf-log">${log.slice(-12).reverse().map(l => `<div><b>${esc(new Intl.DateTimeFormat(uiLoc('ar-SA-u-ca-islamic-umalqura'), { dateStyle: 'long' }).format(new Date(l.d)))}</b><small>${l.who ? `عن ${esc(l.who)} · ` : ''}${min(l.ms)}</small></div>`).join('')}</div>` : ''}`;
    $('#rfRes')?.addEventListener('click', run); const pick = (root, f) => { $(root).onclick = (e) => { const b = e.target.closest('button'); if (!b) return; $$('button', $(root)).forEach(x => x.classList.toggle('on', x === b)); f(b); }; };
    pick('#rfSex', b => { S.sex = b.dataset.s; if (S.on) save(); }); pick('#rfFor', b => { const o = b.dataset.w === '1'; $('#rfWho').hidden = !o; if (o) $('#rfWho').focus(); else $('#rfWho').value = ''; });
    $('#rfGo').onclick = () => {
      const who = $('#rfWho').value.trim(), go = () => { S = { ...blank(), on: 1, sex: S.sex, who, t0: Date.now() }; save(); run(); }; if (!S.on) return go();
      const m = modal('عمرة جديدة؟', `<div class="pk"><p>ستُمحى العمرة التي لم تكتمل: <b>${esc(rafiqLine())}</b></p><div class="pk-a"><button class="btn primary" data-go>ابدأ من جديد</button><button class="btn" data-x>رجوع</button></div></div>`); m.el.querySelector('[data-go]').onclick = () => { m.close(); go(); };
    };
  };
  const awake = async () => { try { if (document.body.classList.contains('rf-on') && navigator.wakeLock && !document.hidden) lock = await navigator.wakeLock.request('screen'); } catch {} };
  const say = (d) => {
    const o = []; if (d.pre) o.push(`<p class="rf-q">﴿${d.pre}﴾</p>`); if (d.pre2) o.push(`<p class="rf-d sm">${d.pre2}</p>`); if (d.ayah) o.push(`<p class="rf-q">﴿${d.ayah}﴾</p>`); if (d.say) o.push(`<p class="rf-d ${d.say.length > 120 ? 'long' : ''}">${d.say}</p>`); if (d.hadith) o.push(`<small>قال النبي صلى الله عليه وسلم:</small><p class="rf-d">«${d.hadith}»</p>`);
    if (d.src) o.push(`<small>${d.src}</small>`); if (d.note) o.push(`<small>${d.note}</small>`); const v = d.say && N.hasRecorded(d.say) ? d.say : d.ayah === Q.rukn && N.hasRecorded(RAFIQ_SAY[4]) ? RAFIQ_SAY[4] : ''; if (v) o.push(`<button class="rf-say" data-say="${esc(v)}">${icon('play')}<span>اسمعه</span></button>`); return o.join('');
  };
  function run() {
    document.body.classList.add('rf-on'); awake(); const g = STAGES[S.stage], f = S.sex === 'f', steps = `<div class="rf-st" aria-label="المرحلة ${arNum(S.stage + 1)}">${STAGES.map((x, i) => `<i class="${i < S.stage ? 'ok' : i === S.stage ? 'on' : ''}"></i>`).join('')}</div>`;
    const top = `<header><button data-x2 aria-label="خروج">${icon('x')}</button><b>${g.n}</b><button data-h aria-label="مساعدة">؟</button></header>${steps}`; let body, foot;
    const back = S.stage ? `<button class="rf-u" data-b>${icon('back')}<span>رجوع</span></button>` : '';
    if (g.laps) {
      const n = S[g.id], l = n + 1, L = PLACES[g.id](l, f), pi = L[place] ? place : 0, d = L[pi], where = g.id === 'sai' ? (l % 2 ? 'من الصفا إلى المروة' : 'من المروة إلى الصفا') : '';
      body = `<div class="rf-lap">${RING(n, g.id === 'tawaf' ? -1 : 1)}<div><small>الشوط</small><strong>${arNum(l)}</strong><small>من ٧</small></div></div>${where ? `<p class="rf-w">${where}</p>` : ''}<div class="rf-pl">${L.map((x, i) => `<button data-p="${i}" class="${i === pi ? 'on' : ''}">${x.n}</button>`).join('')}</div><section class="rf-c"><p class="rf-a">${d.act}</p>${say(d)}</section>`;
      foot = `<button class="rf-big" data-lap><b>أتممتُ الشوط ${ORD[l]}</b><small>${g.id === 'tawaf' ? (f ? 'اضغطي إذا حاذيتِ الحجر الأسود' : 'اضغط إذا حاذيت الحجر الأسود') : `${f ? 'اضغطي إذا وصلتِ' : 'اضغط إذا وصلت'} إلى ${l % 2 ? 'المروة' : 'الصفا'}`}</small></button>${n ? `<button class="rf-u" data-u>${icon('undo')}<span>تراجع عن شوط</span></button>` : back}`;
    } else if (g.id === 'done') {
      const ms = (S.end || Date.now()) - S.t0, dt = S.tt.length > 1 ? S.tt.at(-1) - S.tt[0] : 0, ds = S.ts.length > 1 ? S.ts.at(-1) - S.ts[0] : 0;
      body = `<div class="rf-ok">${RING(7, -1)}<div>${icon('check')}</div></div><h2 class="rf-h">تقبّل الله ${f ? 'منكِ' : 'منك'}</h2>${S.who ? `<p class="rf-w">عمرة عن ${esc(S.who)}</p>` : ''}<section class="rf-c">${say({ ayah: Q.qabul, src: 'البقرة: ١٢٧' })}</section><div class="rf-t">${dt ? `<span><small>الطواف</small><b>${min(dt)}</b></span>` : ''}${ds ? `<span><small>السعي</small><b>${min(ds)}</b></span>` : ''}<span><small>المجموع</small><b>${min(ms)}</b></span></div>`;
      foot = `<button class="rf-big" data-end><b>احفظها في عمراتي</b></button>${back}`;
    } else {
      const L = g[S.sex] || g.m, w = g.warn?.[S.sex], pre = g.id === 'ihram' ? { pre2: S.who ? `لَبَّيْكَ عُمْرَةً عن ${esc(S.who)}` : 'لَبَّيْكَ عُمْرَةً' } : {};
      body = `<ol class="rf-l">${L.map((x, i) => `<li><i>${arNum(i + 1)}</i><span>${x}</span></li>`).join('')}</ol>${g.say || g.ayah || g.hadith ? `<section class="rf-c">${say({ ...g, ...pre })}</section>` : ''}${w ? `<p class="rf-n">${icon('info')}<span>${w}</span></p>` : ''}`;
      foot = `<button class="rf-big" data-n><b>${g.next}</b><small>التالي: ${STAGES[S.stage + 1].n}</small></button>${back}`;
    }
    view.innerHTML = `<div class="rf">${top}<main>${body}</main><footer>${foot}</footer></div>`;
  }
  const go = (i) => { S.stage = i; place = 0; save(); N.stop(); run(); $('.rf main', view)?.scrollTo(0, 0); };
  const lap = () => {
    const g = STAGES[S.stage], T = g.id === 'tawaf' ? S.tt : S.ts, now = Date.now(); if (!T.length) T.push(S.lt || now);
    if (now - T.at(-1) < 40000 && now - sure > 6000 && S[g.id] > 0) { sure = now; navigator.vibrate?.([20, 60, 20]); return toast('مرّت ثوانٍ فقط. اضغط مرة ثانية إن أتممت الشوط'); }
    sure = 0; T.push(now); S[g.id]++; place = 0; save(); navigator.vibrate?.(S[g.id] >= 7 ? [60, 80, 60, 80, 140] : 45);
    if (S[g.id] >= 7) { toast(g.id === 'tawaf' ? 'أتممت الطواف سبعة أشواط' : 'أتممت السعي سبعة أشواط'); go(S.stage + 1); } else { run(); $('.rf-lap', view)?.classList.add('pop'); }
  };
  const click = (e) => {
    const b = e.target.closest('button'); if (!b || !document.body.classList.contains('rf-on')) return; const d = b.dataset;
    if ('x2' in d) { N.stop(); return intro(); }
    if ('n' in d) { if (S.stage === 6) S.end = Date.now(); if (STAGES[S.stage + 1]?.laps) S.lt = Date.now(); return go(S.stage + 1); }
    if ('lap' in d) return lap();
    if ('b' in d) { const p = STAGES[S.stage - 1]; if (p?.laps && S[p.id] >= 7) { S[p.id] = 6; (p.id === 'tawaf' ? S.tt : S.ts).pop(); } return go(S.stage - 1); }
    if ('u' in d) { const g = STAGES[S.stage]; S[g.id]--; (g.id === 'tawaf' ? S.tt : S.ts).pop(); save(); return run(); }
    if ('p' in d) { place = +d.p; N.stop(); return run(); }
    if ('say' in d) { const on = b.classList.contains('on'); $$('.rf-say.on', view).forEach(x => x.classList.remove('on')); if (on) return N.stop(); b.classList.add('on'); N.speak(d.say, { onend: () => b.classList.remove('on') }); return; }
    if ('end' in d) { const L = store.get('umrahLog', []); L.push({ d: S.end || Date.now(), ms: (S.end || Date.now()) - S.t0, who: S.who }); store.set('umrahLog', L); S = { ...blank(), sex: S.sex }; save(); intro(); return toast('حُفظت في عمراتك'); }
    if ('h' in d) modal('أسئلة أثناء العمرة', `<div class="rf-hp">${HELP.map(([q, a]) => `<details><summary>${q}</summary><p>${a}</p></details>`).join('')}<p class="muted small">للحالات الخاصة اسأل أهل العلم، أو مراكز إرشاد السائلين في الحرم. <button class="lnk" data-rp>بلّغ عن خطأ</button></p></div>`).el.querySelector('[data-rp]').onclick = () => report('رفيق العمرة');
  };
  view.addEventListener('click', click); const vis = () => { if (!document.hidden) awake(); }; document.addEventListener('visibilitychange', vis);
  await N.ready; intro(); return () => { document.body.classList.remove('rf-on'); view.removeEventListener('click', click); document.removeEventListener('visibilitychange', vis); lock?.release?.().catch(() => {}); N.stop(); };
}
