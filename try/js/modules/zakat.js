// =====================================================================
//  حاسبة الزكاة الشرعية — الأثمان (نقد/ذهب/فضة)، عروض التجارة، الأسهم،
//  الزروع والثمار، بهيمة الأنعام. مع بيان النصاب والمقادير ومصدر كل حكم.
// =====================================================================
import { tr } from '../core/tr.js';
import { store, $, $$, esc, arNum } from '../core/util.js';
import { t } from '../core/i18n.js';

const GOLD_NISAB = 85, SILVER_NISAB = 595, CROP_NISAB = 653;
const F = [
  ['cur', 'العملة', 'text', 'ر.س'], ['gp', 'سعر غرام الذهب عيار 24', 'num'], ['sp', 'سعر غرام الفضة الخالصة', 'num'],
  ['cash', 'النقود في اليد والحسابات البنكية', 'num'], ['g24', 'ذهب عيار 24 (غرام)', 'num'], ['g22', 'ذهب عيار 22 (غرام)', 'num'],
  ['g21', 'ذهب عيار 21 (غرام)', 'num'], ['g18', 'ذهب عيار 18 (غرام)', 'num'], ['silver', 'فضة خالصة (غرام)', 'num'],
  ['trade', 'عروض التجارة بسعر البيع الحالي', 'num'], ['recv', 'ديون لك على غيرك (تُزكّى عند قبضها)', 'num'],
  ['stTrade', 'أسهم بنية المتاجرة (القيمة السوقية)', 'num'], ['stInv', 'أسهم بنية الاستثمار: الحصة من الموجودات الزكوية', 'num'],
  ['debts', 'ديون حالّة عليك', 'num'],
];

export async function mount(view) {
  const v = Object.assign({ cur: tr('ر.س'), irr: '10', crops: 0, camels: 0, cattle: 0, sheep: 0, jewelryUse: false }, store.get('zakat', {}));
  view.innerHTML = `
  <div class="page-head"><h1>${esc(t('zakat'))}</h1><p>تقدير زكاة المال على مذهب الإمام أحمد. أدخل ما حال عليه الحول الهجري (354 يوماً) من أموالك</p></div>
  <div class="grid two">
    <form class="card" id="zForm" autocomplete="off">
      <h3>الأثمان وعروض التجارة</h3>
      <div class="grid" style="grid-template-columns:repeat(auto-fill,minmax(min(100%,210px),1fr))">
        ${F.map(([k, l, ty, d]) => `<label class="field">${esc(l)}<input id="z_${k}" ${ty === 'num' ? 'type="text" data-num autocomplete="off" min="0" step="any" inputmode="decimal"' : 'type="text"'} value="${esc(v[k] ?? d ?? '')}"></label>`).join('')}
      </div>
      <label class="row small"><input type="checkbox" id="z_jew" ${v.jewelryUse ? 'checked' : ''}> الذهب المذكور حُليّ مُعدّ للاستعمال</label>
      <h3>الزروع والثمار</h3>
      <div class="grid" style="grid-template-columns:1fr 1fr">
        <label class="field">المحصول (كغ)<input id="z_crops" type="text" data-num autocomplete="off" inputmode="numeric" min="0" value="${v.crops}"></label>
        <label class="field">طريقة السقي<select id="z_irr"><option value="10">بلا كلفة (مطر/أنهار): العُشر</option><option value="5">بكلفة (آلات/نضح): نصف العُشر</option><option value="7.5">مختلط مناصفة: ثلاثة أرباع العُشر</option></select></label>
      </div>
      <h3>بهيمة الأنعام السائمة</h3>
      <div class="grid" style="grid-template-columns:repeat(3,1fr)">
        <label class="field">الإبل<input id="z_camels" type="text" data-num autocomplete="off" inputmode="numeric" min="0" value="${v.camels}"></label>
        <label class="field">البقر<input id="z_cattle" type="text" data-num autocomplete="off" inputmode="numeric" min="0" value="${v.cattle}"></label>
        <label class="field">الغنم<input id="z_sheep" type="text" data-num autocomplete="off" inputmode="numeric" min="0" value="${v.sheep}"></label>
      </div>
    </form>
    <div>
      <div class="card" id="zOut" style="position:sticky;top:calc(var(--top-h) + 12px)"></div>
    </div>
  </div>
  <div class="card" style="margin-top:14px">
    <h3>أحكام مختصرة</h3>
    <ul class="list">
      <li><b>المقدار:</b> ربع العُشر (2.5%) في النقدين وعروض التجارة إذا بلغت النصاب وحال عليها الحول.</li>
      <li><b>النصاب:</b> عشرون مثقالاً من الذهب (≈85 غ) ومئتا درهم من الفضة (≈595 غ)، ويُضمّ الذهب إلى الفضة وقيمة العروض إليهما في تكميل النصاب. وتُقوّم العروض بالأحظّ للفقراء من الذهب أو الفضة.</li>
      <li><b>الحليّ:</b> لا زكاة في الحليّ المباح المعدّ للاستعمال أو العارية. فإن أُعدّ للكراء أو النفقة أو كان محرّماً ففيه الزكاة.</li>
      <li><b>الديون:</b> الدين الذي عليك يُخصم من مالك، ولا زكاة إن نقص به النصاب. والدين الذي لك تؤدّي زكاته إذا قبضته لما مضى.</li>
      <li><b>الزروع:</b> تجب يوم الحصاد في الحبوب والثمار المدّخرة إذا بلغت خمسة أوسق (تُقدّر بنحو 612–653 كغ): العُشر فيما سُقي بلا مؤنة، ونصفه بمؤنة.</li>
      <li><b>الأنعام:</b> تجب في السائمة التي ترعى أكثر الحول، بالمقادير الواردة في كتاب الصدقة.</li>
    </ul>
    <p class="small muted">هذه الحاسبة أداة تقريبية للمساعدة؛ للحالات المركّبة (شركات، أوقاف، ديون مشكوك فيها) راجع أهل العلم أو الجهة الرسمية للزكاة في بلدك.</p>
  </div>`;
  $('#z_irr').value = v.irr;

  const num = (k) => parseFloat($('#z_' + k)?.value) || 0;
  function calc() {
    F.forEach(([k, , ty]) => v[k] = ty === 'num' ? num(k) : $('#z_' + k).value);
    v.jewelryUse = $('#z_jew').checked;
    v.irr = $('#z_irr').value; v.crops = num('crops'); v.camels = num('camels'); v.cattle = num('cattle'); v.sheep = num('sheep');
    store.set('zakat', v);

    const cur = v.cur || '';
    const pureGold = v.g24 + v.g22 * 22 / 24 + v.g21 * 21 / 24 + v.g18 * 18 / 24;
    const goldVal = v.jewelryUse ? 0 : pureGold * v.gp, silverVal = v.silver * v.sp;
    let base = v.cash + goldVal + silverVal + v.trade + v.recv + v.stTrade + v.stInv;
    base = Math.max(0, base - v.debts);   // الدين يمنع الزكاة بقدره
    const N2 = [GOLD_NISAB * v.gp, SILVER_NISAB * v.sp].filter(x => x > 0), nisab = N2.length ? Math.min(...N2) : 0;   // الأحظّ للفقراء
    const priced = N2.length > 0;
    // ما أُدخل وزنه بلا سعر لا يُحسب، فننبّه ولا نحكم على مال ناقص
    const need = [!v.jewelryUse && pureGold > 0 && !v.gp && 'الذهب', v.silver > 0 && !v.sp && 'الفضة'].filter(Boolean);
    const due = priced && !need.length && base >= nisab ? base * 0.025 : 0;
    const f = (n) => arNum(n.toLocaleString('en', { maximumFractionDigits: 2 }));

    const cropDue = v.crops >= CROP_NISAB ? v.crops * (+v.irr) / 100 : 0;
    const live = [camels(v.camels), cattle(v.cattle), sheep(v.sheep)];

    $('#zOut').innerHTML = `
      <h3>النتيجة</h3>
      ${need.length ? `<div class="warn">${need.length > 1 ? 'أدخل سعر غرام الذهب وسعر غرام الفضة' : need[0] === 'الذهب' ? 'أدخل سعر غرام الذهب' : 'أدخل سعر غرام الفضة'} حتى تُحسب قيمة ما أدخلته.</div>` : !priced ? `<div class="warn">أدخل سعر غرام الذهب أو الفضة لحساب النصاب.</div>` : ''}
      <table><tbody>
        <tr><td>وعاء الزكاة النقدي</td><td><b>${f(base)}</b> ${esc(cur)}</td></tr>
        <tr><td>منه: قيمة الذهب الخالص (${f(pureGold)} غ)</td><td>${f(goldVal)}</td></tr>
        <tr><td>النصاب الحالي</td><td>${f(nisab)} ${esc(cur)}</td></tr>
        <tr><td>بلغ النصاب؟</td><td>${priced && !need.length ? (base >= nisab ? 'نعم' : 'لا') : '—'}</td></tr>
      </tbody></table>
      <div class="stat-big" style="margin:12px 0">${need.length ? '—' : `${f(due)} <small style="font-size:18px">${esc(cur)}</small>`}</div>
      <p class="muted small">زكاة الأثمان وعروض التجارة (2.5%)</p>
      ${v.jewelryUse ? `<p class="note small">الذهب المذكور حُليّ مباح معدّ للاستعمال، فلا زكاة فيه، ولم يدخل في الحساب.</p>` : ''}
      <h3>الزروع</h3><p>${v.crops ? (cropDue ? `الواجب: <b>${f(cropDue)} كغ</b> (${arNum(v.irr)}%)` : `لم يبلغ النصاب (≈${arNum(CROP_NISAB)} كغ)`) : '—'}</p>
      <h3>الأنعام</h3><ul class="list">${live.map(x => `<li>${esc(x)}</li>`).join('')}</ul>`;
  }
  $('#zForm').addEventListener('input', calc);
  $('#zForm').addEventListener('change', calc);
  calc();
}

function sheep(n) {
  if (n < 40) return `الغنم (${arNum(n)}): لا زكاة دون الأربعين`;
  const k = n <= 120 ? 1 : n <= 200 ? 2 : n <= 399 ? 3 : Math.floor(n / 100);
  return `الغنم (${arNum(n)}): ${arNum(k)} شاة`;
}
function cattle(n) {
  if (n < 30) return `البقر (${arNum(n)}): لا زكاة دون الثلاثين`;
  // أفضل تركيب من التبيع (كل 30) والمسنّة (كل 40)
  let best = null;
  for (let m = 0; m * 40 <= n; m++) {
    const tb = Math.floor((n - m * 40) / 30), covered = m * 40 + tb * 30;
    if (!best || covered > best.c || (covered === best.c && m > best.m)) best = { m, tb, c: covered };
  }
  const parts = [];
  if (best.tb) parts.push(`${arNum(best.tb)} تبيع (له سنة)`);
  if (best.m) parts.push(`${arNum(best.m)} مسنّة (لها سنتان)`);
  return `البقر (${arNum(n)}): ${parts.join(' و')}`;
}
function camels(n) {
  if (n < 5) return `الإبل (${arNum(n)}): لا زكاة دون الخمس`;
  const tbl = [[9, 'شاة'], [14, 'شاتان'], [19, 'ثلاث شياه'], [24, 'أربع شياه'], [35, 'بنت مخاض (لها سنة)'], [45, 'بنت لبون (لها سنتان)'],
    [60, 'حِقّة (لها ثلاث سنين)'], [75, 'جذعة (لها أربع سنين)'], [90, 'بنتا لبون'], [120, 'حِقّتان']];
  for (const [max, v] of tbl) if (n <= max) return `الإبل (${arNum(n)}): ${v}`;
  let best = null;
  for (let h = 0; h * 50 <= n; h++) {
    const b = Math.floor((n - h * 50) / 40), c = h * 50 + b * 40;
    if (!best || c > best.c) best = { h, b, c };
  }
  const parts = [];
  if (best.b) parts.push(`${arNum(best.b)} بنت لبون`);
  if (best.h) parts.push(`${arNum(best.h)} حِقّة`);
  return `الإبل (${arNum(n)}): ${parts.join(' و')} (في كل أربعين بنت لبون وفي كل خمسين حقة)`;
}
