// =====================================================================
//  الموسوعة الإسلامية — الخريطة التاريخية التفاعلية
//  شريط زمني هجري (مع ما يقابله ميلادياً) يحرّك الخريطة: تظهر الدول بامتدادها
//  التقريبي في كل حقبة، والأعلام الأحياء في تلك السنة، والمعارك والأحداث القريبة.
//  النقر على دولة أو علَم أو معركة أو حدث يفتح بطاقة تفصيلية.
// =====================================================================
import { local, store, $, $$, esc, arNum, normAr, debounce } from '../core/util.js';
import { STATES, ITEMS, ERAS, CITIES, MOVES, TIMED, WORKS_Y } from '../data/atlas.js';
import { icon } from '../core/icons.js';
// موضع العنصر في سنة معينة (للأعلام: مكان إقامتهم حينها)
// اسم مكان الإقامة التقريبي في سنة معينة (أقرب مدينة مرجعية)
export const placeNow = (it, y) => { const [lon, lat] = posAt(it, y); let best = it.place, d0 = 1.2; for (const [n, x, yy] of CITIES) { const d = Math.hypot(x - lon, yy - lat); if (d < d0) { d0 = d; best = n; } } return best; };
export const posAt = (it, y) => { const mv = MOVES[it.id]; if (it.type !== 'person' || !mv) return it.at; let p = it.at; for (const [yr, lon, lat] of mv) if (yr <= y) p = [lon, lat]; return p; };

const MIN = -53, MAX = 1342;
const LAT0 = 33, KX = 10 * Math.cos(LAT0 * Math.PI / 180), KY = 10;
export const proj = (lon, lat) => [(lon + 20) * KX, (60 - lat) * KY];
export const gYear = (h) => h > 0 ? Math.floor(621.5774 + 0.970224 * h) : Math.round(622 + h * 0.970224);
export const hLabel = (h) => h > 0 ? `${arNum(h)} هـ` : `${arNum(-h)} ق.هـ`;
export const yearsTxt = (a, b) => `${hLabel(a)} – ${hLabel(b)} (${arNum(gYear(a))}–${arNum(gYear(b))} م)`;
const CATS = [
  ['state', 'الدول'], ['sahabi', 'الصحابة'], ['ruler', 'الحكام'], ['commander', 'القادة'], ['scholar', 'العلماء'], ['battle', 'الغزوات والمعارك'], ['event', 'الأحداث'],
];
export const catOf = (it) => it.type === 'person' ? it.cat : it.type;

// قص مضلع بمستطيل (Sutherland–Hodgman) بالإحداثيات الجغرافية
export function clipRing(flat, [w, s, e, n]) {
  let pts = []; for (let i = 0; i < flat.length; i += 2) pts.push([flat[i], flat[i + 1]]);
  const edges = [[p => p[0] >= w, (a, b) => { const t = (w - a[0]) / (b[0] - a[0]); return [w, a[1] + t * (b[1] - a[1])]; }],
    [p => p[0] <= e, (a, b) => { const t = (e - a[0]) / (b[0] - a[0]); return [e, a[1] + t * (b[1] - a[1])]; }],
    [p => p[1] >= s, (a, b) => { const t = (s - a[1]) / (b[1] - a[1]); return [a[0] + t * (b[0] - a[0]), s]; }],
    [p => p[1] <= n, (a, b) => { const t = (n - a[1]) / (b[1] - a[1]); return [a[0] + t * (b[0] - a[0]), n]; }]];
  for (const [inside, cut] of edges) {
    const out = [];
    for (let i = 0; i < pts.length; i++) {
      const cur = pts[i], prev = pts[(i + pts.length - 1) % pts.length];
      const ci = inside(cur), pi = inside(prev);
      if (ci) { if (!pi) out.push(cut(prev, cur)); out.push(cur); } else if (pi) out.push(cut(prev, cur));
    }
    pts = out; if (!pts.length) break;
  }
  return pts;
}
export const ringPath = (pts) => pts.length < 3 ? '' : 'M' + pts.map(([x, y]) => proj(x, y).map(v => v.toFixed(1)).join(',')).join('L') + 'Z';

export async function mount(view, ctx = {}) {
  const world = await local('atlas/world.json');
  const byName = new Map(world.countries.map(c => [c.n, c]));
  const st = Object.assign({ y: 1, cats: CATS.map(c => c[0]) }, store.get('atlas', {}));
  const save = () => store.set('atlas', st);

  view.innerHTML = `
  <div class="page-head"><h1>الخريطة الزمنية</h1><p>للمتوسّع: حرّك السنة لترى الدول والأعلام والأحداث على الخريطة. <a href="#atlas">ارجع إلى القصة المبسّطة</a></p></div>
  <div class="card at-time">
    <div class="at-year"><b id="atH"></b><span id="atG" class="muted"></span></div>
    <input type="range" id="atRange" min="${MIN}" max="${MAX}" step="1" aria-label="السنة الهجرية">
    <div class="row at-ctrl">
      <button class="btn sm" data-d="-10">−١٠</button><button class="btn sm" data-d="-1">−١</button>
      <button class="btn sm primary" id="atPlay">${icon('play')}<span>تشغيل الزمن</span></button>
      <button class="btn sm" data-d="1">+١</button><button class="btn sm" data-d="10">+١٠</button>
      <label class="row small">السنة <input type="text" data-num autocomplete="off" inputmode="text" id="atYin" min="${MIN}" max="${MAX}" style="width:90px"></label>
      <span class="spacer"></span>
      <input type="search" id="atFind" placeholder="ابحث: البخاري، بدر، عمر بن عبد العزيز…" style="width:240px">
    </div>
    <div class="chips at-eras">${ERAS.map(([n, a]) => `<button class="chip" data-era="${a}">${esc(n)}</button>`).join('')}</div>
    <div class="at-find" id="atFindRes" hidden></div>
  </div>
  <div class="at">
    <div class="card at-stage">
      <svg id="atSvg" role="img" aria-label="خريطة تاريخية"></svg>
      <div class="qm-zoom"><button class="mb-btn" data-z="1.25" aria-label="تكبير">+</button><button class="mb-btn" data-z="0.8" aria-label="تصغير">${icon('minus')}</button><button class="mb-btn" data-z="0" aria-label="إعادة الضبط">${icon('reset')}</button></div>
      <div class="chips at-cats" id="atCats">${CATS.map(([k, n]) => `<button class="chip" data-cat="${k}">${esc(n)}</button>`).join('')}</div>
    </div>
    <aside class="card at-panel" id="atPanel"></aside>
  </div>
  <p class="small muted">الحدود تقريبية لأغراض تعليمية، وتتغير الدول في الحقيقة تدريجياً. الأعداد في المعارك على أشهر الروايات وكثير منها تقديري. الخريطة الأساس من Natural Earth (ملكية عامة).</p>`;

  const svg = $('#atSvg');
  const [x0, y0] = proj(-20, 60), [x1, y1] = proj(100, -2);
  const VB0 = { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  let vb = { ...VB0 };
  // --z = عدد البكسلات لكل وحدة؛ تُقسم عليه أحجام الخطوط والعلامات فتبقى ثابتة الحجم على الشاشة
  const updZ = () => {
    const r = svg.getBoundingClientRect(); if (!r.width) return;
    svg.style.setProperty('--z', Math.min(r.width / vb.w, r.height / vb.h).toFixed(3));
    svg.classList.toggle('at-zoomed-out', vb.w > VB0.w * .55); // تُخفى أسماء العلامات عند التصغير وتظهر بالمرور أو التكبير
    svg.classList.toggle('at-mid', vb.w > VB0.w * .16);       // أسماء الأعلام تظهر عند التكبير الكافي فقط لكثرتها
  };
  const setVB = () => { svg.setAttribute('viewBox', `${vb.x} ${vb.y} ${vb.w} ${vb.h}`); updZ(); };
  const ro = new ResizeObserver(updZ); ro.observe(svg);
  // طبقة الأرض الثابتة
  const landD = world.countries.map(c => c.r.map(r => ringPath(clipRing(r, [-25, -5, 110, 65]))).join('')).join('');
  const grid = []; for (let lon = -20; lon <= 100; lon += 10) { const [a, b] = proj(lon, 60), [, d] = proj(lon, -2); grid.push(`M${a},${b}V${d}`); } for (let lat = 0; lat <= 60; lat += 10) { const [a, b] = proj(-20, lat), [c] = proj(100, lat); grid.push(`M${a},${b}H${c}`); }
  svg.innerHTML = `<defs><filter id="atGlow"><feGaussianBlur stdDeviation="2"/></filter></defs>
    <rect x="${x0 - 200}" y="${y0 - 200}" width="${x1 - x0 + 400}" height="${y1 - y0 + 400}" class="at-sea"/>
    <path d="${grid.join('')}" class="at-grid"/>
    <path d="${landD}" class="at-land"/>
    <g id="atStates"></g><g id="atCities"></g><g id="atItems"></g>`;
  setVB();

  // مسار كل لقطة من لقطات الدول (يُحسب مرة)
  const snapCache = new Map();
  function snapPath(stt, si) {
    const key = stt.id + si;
    if (snapCache.has(key)) return snapCache.get(key);
    const regions = stt.snaps[si][1];
    let d = '';
    for (const reg of regions) {
      const [name, box] = Array.isArray(reg) ? reg : [reg, null];
      const c = byName.get(name); if (!c) continue;
      for (const r of c.r) d += ringPath(box ? clipRing(r, box) : clipRing(r, [-25, -5, 110, 65]));
    }
    snapCache.set(key, d); return d;
  }
  const activeStates = (y) => STATES.filter(s => y >= s.y0 && y <= s.y1).map(s => {
    let si = 0; s.snaps.forEach((sn, i) => { if (sn[0] <= y) si = i; });
    return { s, si, opt: s.snaps[si][2] || {} };
  });
  const itemsAt = (y) => ITEMS.filter(it => {
    if (!st.cats.includes(catOf(it))) return false;
    if (it.type === 'person') return y >= it.y0 && y <= it.y;
    return it.y <= y && it.y >= y - 25;
  });

  let sel = null;
  function render() {
    const y = st.y;
    $('#atH').textContent = hLabel(y);
    $('#atG').textContent = `يوافق تقريباً سنة ${arNum(gYear(y))} م`;
    $('#atRange').value = y; $('#atYin').value = y;
    const sts = st.cats.includes('state') ? activeStates(y) : [];
    $('#atStates').innerHTML = sts.map(({ s, si, opt }) => `<path d="${snapPath(s, si)}" class="at-state ${opt.faint ? 'faint' : ''} ${sel?.kind === 'state' && sel.id === s.id ? 'sel' : ''}" data-state="${s.id}" style="--c:${s.color}"><title>${esc(s.name)}</title></path>`).join('');
    // تسميات الدول في مركز تقريبي
    $('#atCities').innerHTML = CITIES.filter(c => y >= c[3]).map(([n, lon, lat]) => { const [x, yy] = proj(lon, lat); return `<g class="at-city" transform="translate(${x},${yy})"><g class="mk"><circle r="2.6"/><text x="-5" y="-4">${esc(n)}</text></g></g>`; }).join('');
    const its = itemsAt(y);
    // توزيع العناصر المتقاربة في الموضع نفسه حلقياً حتى لا تتطابق
    const seen = new Map();
    $('#atItems').innerHTML = its.map(it => {
      const at = posAt(it, y);
      const k = at.map(v => v.toFixed(1)).join(','), n = seen.get(k) || 0; seen.set(k, n + 1);
      let [x, yy] = proj(...at); if (n) { const a = n * 2.1; x += Math.cos(a) * (6 + n * 2.5); yy += Math.sin(a) * (6 + n * 2.5); }
      const age = it.type === 'person' ? 0 : (y - it.y) / 25;
      const op = it.type === 'person' ? 1 : Math.max(.35, 1 - age * .65);
      const ic = it.type === 'battle' ? 'B' : it.type === 'event' ? 'E' : '';
      return `<g class="at-it t-${catOf(it)} ${it.type === 'person' ? 'person' : ''} ${sel?.kind === 'item' && sel.id === it.id ? 'sel' : ''}" data-item="${it.id}" transform="translate(${x.toFixed(1)},${yy.toFixed(1)})" style="opacity:${op.toFixed(2)}" tabindex="0" role="button" aria-label="${esc(it.name)}">
        <g class="mk"><circle r="${it.type === 'person' ? 6 : 8.5}"/>${ic === 'B' ? '<path class="ic-p" d="M-4 -4 4 4M4 -4 -4 4M-4 -4h2M-4 -4v2M4 -4h-2M4 -4v2"/>' : ic === 'E' ? '<path class="ic-p star" d="M0 -4.6 1.35 -1.4 4.4 -1.4 2 .7 2.9 3.9 0 2 -2.9 3.9 -2 .7 -4.4 -1.4 -1.35 -1.4Z"/>' : ''}<text class="lb" x="-11" y="4">${esc(shortName(it.name))}</text></g><title>${esc(it.name)}</title></g>`;
    }).join('');
    if (!sel) panelOverview(y, sts, its);
  }
  const shortName = (n) => n.replace(/ رضي الله عن(?:هما|ها|ه)| عليه السلام/g, '').replace(/^الإمام |^الحافظ |^شيخ الإسلام |^السلطان /, '').slice(0, 26);

  // ---------- اللوحة الجانبية ----------
  const panel = $('#atPanel');
  // اللوحة لا تعرض قوائم مسبقة: كل العناصر داخل الخريطة، والتفاصيل تظهر هنا عند النقر على عنصر
  function panelOverview(y, sts, its) {
    const n = (t) => its.filter(i => i.type === t).length;
    panel.innerHTML = `<div class="at-hint"><h3>سنة ${hLabel(y)}</h3>
      <p class="muted">انقر على أي علامة داخل الخريطة — دولة أو علَم أو غزوة أو حدث — لتظهر تفاصيلها هنا.</p>
      <ul class="at-legend">
        <li><i class="lg st"></i>الدول القائمة الآن: <b>${arNum(sts.length)}</b></li>
        <li><i class="lg pe"></i>أعلام أحياء في هذه السنة: <b>${arNum(n('person'))}</b></li>
        <li><i class="lg ba">${icon('battle')}</i>غزوات ومعارك (حتى هذه السنة): <b>${arNum(n('battle'))}</b></li>
        <li><i class="lg ev">${icon('star')}</i>أحداث (حتى هذه السنة): <b>${arNum(n('event'))}</b></li>
      </ul>
      <p class="small muted">لا يظهر أي حدث أو امتداد أو علَم قبل أن يبلغ الشريط سنته.</p></div>`;
  }
  function openState(id) {
    const s = STATES.find(x => x.id === id); if (!s) return;
    sel = { kind: 'state', id };
    const y = st.y, T = TIMED[id] || {};
    const ended = y >= s.y1;
    const cap = (T.cap || []).filter(c => c[1] <= y).pop()?.[0] || s.capital;
    const rulers = (T.rul || []).filter(r => r[1] <= y);
    const ach = (s.achievements || []).map((a, i) => [a, T.ach?.[i] ?? s.y1]).filter(a => a[1] <= y);
    panel.innerHTML = `<button class="btn sm ghost" data-back>${icon('back')}<span>عودة</span></button>
      <h3><i class="sw" style="--c:${s.color}"></i> ${esc(s.name)}</h3>
      <div class="at-facts"><div><span>${ended ? 'المدة' : 'قامت سنة'}</span><b>${ended ? yearsTxt(s.y0, s.y1) : `${hLabel(s.y0)} (${arNum(gYear(s.y0))} م) — مضى ${arNum(y - s.y0)} سنة`}</b></div>
        <div><span>${ended ? 'العاصمة' : 'العاصمة الآن'}</span><b>${esc(cap)}</b></div><div><span>المؤسس</span><b>${esc(s.founder)}</b></div></div>
      ${ended ? `<p>${esc(s.desc)}</p>` : ''}
      ${rulers.length ? `<h4>${ended ? 'أبرز الحكام' : 'الحكام حتى الآن'}</h4><ul>${rulers.map(([r, f], i) => `<li>${esc(r)} <small class="muted">من ${hLabel(f)}${i === rulers.length - 1 && !ended ? ' — الحاكم الآن' : ''}</small></li>`).join('')}</ul>` : ''}
      ${ach.length ? `<h4>${ended ? 'أبرز الإنجازات' : 'إنجازات حتى هذه السنة'}</h4><ul>${ach.map(([a, yy]) => `<li>${esc(a.replace(/\s*[٠-٩]+\s*[–-]\s*[٠-٩]+\s*هـ|\s*[٠-٩]+\s*هـ/g, ''))} <small class="muted">(${hLabel(yy)})</small></li>`).join('')}</ul>` : ''}
      ${ended ? `<h4>النهاية</h4><p>${esc(s.end)}</p>` : '<p class="small muted">تظهر بقية تاريخها كلما تقدّم الشريط الزمني.</p>'}
      <div class="row"><button class="btn sm" data-goto="${s.y0}">انتقل إلى سنة قيامها</button></div>`;
    render(); revealPanel();
  }
  // على الجوال تكون اللوحة تحت الخريطة: ننتقل إليها عند فتح تفاصيل
  const revealPanel = () => { if (matchMedia('(max-width: 1000px)').matches) panel.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
  function openItem(id, jump = false) {
    const it = ITEMS.find(x => x.id === id); if (!it) return;
    if (jump) { st.y = it.type === 'person' ? (st.y >= it.y0 && st.y <= it.y ? st.y : it.y) : it.y; if (!st.cats.includes(catOf(it))) st.cats.push(catOf(it)); save(); syncCats(); }
    sel = { kind: 'item', id };
    let body = '';
    if (it.type === 'person') {
      const y = st.y, dead = y >= it.y, wy = WORKS_Y[it.id] || [];
      const works = it.works.map((w, i) => [w, wy[i] ?? it.y]).filter(([, yy]) => dead || yy <= y);
      const age = y - it.y0 - (it.y0 < 0 && y > 0 ? 1 : 0); // لا توجد سنة صفر بين ق.هـ وهـ
      body = `<div class="at-facts"><div><span>${dead ? 'الحياة' : 'العمر في هذه السنة'}</span><b>${dead ? yearsTxt(it.y0, it.y) : `نحو ${arNum(Math.max(0, age))} سنة قمرية (وُلد ${hLabel(it.y0)})`}</b></div><div><span>${dead ? 'الموطن' : 'يقيم الآن'}</span><b>${esc(dead ? it.place : placeNow(it, y))}</b></div></div>
        <h4>نبذة</h4><p>${esc(it.bio)}</p>
        <h4>${dead ? 'أبرز الأعمال والإنجازات' : 'ما أنجزه حتى هذه السنة'}</h4>${works.length ? `<ul>${works.map(([w, yy]) => `<li>${esc(w)} <small class="muted">(${hLabel(yy)})</small></li>`).join('')}</ul>` : '<p class="muted small">لم تبدأ إنجازاته المشهورة بعد في هذه السنة.</p>'}
        ${dead ? `<h4>الوفاة</h4><p>${esc(it.death)}</p>` : '<p class="small muted">تظهر بقية سيرته كلما تقدّم الشريط الزمني.</p>'}`;
    } else if (it.type === 'battle') {
      body = `<div class="at-facts"><div><span>التاريخ</span><b>${esc(it.date)}</b></div><div><span>المكان</span><b>${esc(it.place)}</b></div></div>
        <div class="at-vs"><div><span class="muted small">الطرف الأول</span><b>${esc(it.sides[0])}</b><span class="num">${esc(it.numbers[0])}</span></div><div class="mid">${icon('battle')}</div><div><span class="muted small">الطرف الثاني</span><b>${esc(it.sides[1])}</b><span class="num">${esc(it.numbers[1])}</span></div></div>
        <h4>سير المعركة</h4>${it.text.map(p => `<p>${esc(p)}</p>`).join('')}
        <h4>النتيجة</h4><p>${esc(it.result)}</p>`;
    } else {
      body = `<div class="at-facts"><div><span>التاريخ</span><b>${esc(it.date)}</b></div><div><span>المكان</span><b>${esc(it.place)}</b></div></div>
        ${it.text.map(p => `<p>${esc(p)}</p>`).join('')}`;
    }
    const label = { sahabi: 'صحابي', ruler: 'حاكم', commander: 'قائد', scholar: 'عالم', battle: 'غزوة / معركة', event: 'حدث' }[catOf(it)];
    panel.innerHTML = `<button class="btn sm ghost" data-back>${icon('back')}<span>عودة</span></button><div class="badge">${label}</div><h3>${esc(it.name)}</h3>${body}`;
    panel.scrollTop = 0;
    render(); revealPanel();
    // تركيز الخريطة على العنصر
    const [x, y] = proj(...posAt(it, st.y));
    const tw = Math.min(vb.w, VB0.w / 3); vb = { x: x - tw / 2, y: y - tw * VB0.h / VB0.w / 2, w: tw, h: tw * VB0.h / VB0.w }; setVB();
  }

  // ---------- التفاعل ----------
  const setYear = (y) => { y = Math.round(Math.max(MIN, Math.min(MAX, y))); if (y === 0) y = st.y < 0 ? 1 : -1; st.y = y; save(); sel = null; render(); };
  $('#atRange').addEventListener('input', (e) => setYear(+e.target.value));
  $('#atYin').addEventListener('change', (e) => setYear(+e.target.value));
  $$('[data-d]').forEach(b => b.onclick = () => setYear(st.y + +b.dataset.d));
  $$('[data-era]').forEach(b => b.onclick = () => setYear(+b.dataset.era));
  let timer = null;
  $('#atPlay').onclick = (e) => {
    if (timer) { clearInterval(timer); timer = null; e.currentTarget.innerHTML = `${icon('play')}<span>تشغيل الزمن</span>`; return; }
    e.currentTarget.innerHTML = `${icon('pause')}<span>إيقاف</span>`;
    timer = setInterval(() => { if (st.y >= MAX) { clearInterval(timer); timer = null; $('#atPlay').innerHTML = `${icon('play')}<span>تشغيل الزمن</span>`; return; } setYear(st.y + (st.y < 40 ? 1 : 3)); }, 220);
  };
  const syncCats = () => $$('#atCats [data-cat]').forEach(b => b.classList.toggle('on', st.cats.includes(b.dataset.cat)));
  $('#atCats').onclick = (e) => { const b = e.target.closest('[data-cat]'); if (!b) return; const k = b.dataset.cat; st.cats = st.cats.includes(k) ? st.cats.filter(x => x !== k) : [...st.cats, k]; save(); syncCats(); render(); };
  svg.addEventListener('click', (e) => {
    if (moved) return;
    const it = e.target.closest('[data-item]'); if (it) return openItem(it.dataset.item);
    const sp = e.target.closest('[data-state]'); if (sp) return openState(sp.dataset.state);
  });
  svg.addEventListener('keydown', (e) => { if (e.key === 'Enter') { const it = e.target.closest('[data-item]'); if (it) openItem(it.dataset.item); } });
  panel.addEventListener('click', (e) => {
    const o = e.target.closest('[data-open]'); if (o) return openItem(o.dataset.open);
    const s = e.target.closest('[data-open-state]'); if (s) return openState(s.dataset.openState);
    const g = e.target.closest('[data-goto]'); if (g) { const id = sel?.id; st.y = +g.dataset.goto; save(); render(); if (id) openState(id); return; }
    if (e.target.closest('[data-back]')) { sel = null; render(); }
  });
  // البحث في الموسوعة
  const findBox = $('#atFindRes');
  $('#atFind').addEventListener('input', debounce((e) => {
    const q = normAr(e.target.value);
    if (!q) { findBox.hidden = true; return; }
    const res = [...STATES.map(s => ({ k: 'state', id: s.id, name: s.name, y: s.y0 })), ...ITEMS.map(i => ({ k: 'item', id: i.id, name: i.name, y: i.y }))]
      .filter(r => normAr(r.name).includes(q)).slice(0, 12);
    findBox.hidden = false;
    findBox.innerHTML = res.length ? res.map(r => `<button class="chip" data-fk="${r.k}" data-fid="${r.id}">${esc(r.name)} <small>${hLabel(r.y)}</small></button>`).join('') : '<span class="muted small">لا نتائج</span>';
  }, 200));
  findBox.addEventListener('click', (e) => {
    const b = e.target.closest('[data-fid]'); if (!b) return;
    if (b.dataset.fk === 'state') { const s = STATES.find(x => x.id === b.dataset.fid); st.y = Math.max(...s.snaps.map(x => x[0])); save(); openState(s.id); }
    else openItem(b.dataset.fid, true);
    findBox.hidden = true;
  });
  // تكبير وتحريك
  let drag = null, moved = false;
  const zoom = (f, px = vb.x + vb.w / 2, py = vb.y + vb.h / 2) => {
    if (!f) { vb = { ...VB0 }; return setVB(); }
    const nw = Math.min(VB0.w * 1.4, Math.max(VB0.w * .12, vb.w / f)), k = nw / vb.w;
    vb = { x: px - (px - vb.x) * k, y: py - (py - vb.y) * k, w: nw, h: vb.h * k }; setVB();
  };
  $$('.at-stage [data-z]').forEach(b => b.onclick = () => zoom(+b.dataset.z));
  const toSvg = (e) => { const r = svg.getBoundingClientRect(); return { x: vb.x + (e.clientX - r.left) / r.width * vb.w, y: vb.y + (e.clientY - r.top) / r.height * vb.h }; };
  svg.addEventListener('wheel', (e) => { e.preventDefault(); const p = toSvg(e); zoom(e.deltaY < 0 ? 1.15 : 1 / 1.15, p.x, p.y); }, { passive: false });
  svg.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY, vx: vb.x, vy: vb.y }; moved = false; });
  svg.addEventListener('pointermove', (e) => {
    if (!drag) return; const r = svg.getBoundingClientRect();
    if (Math.abs(e.clientX - drag.x) + Math.abs(e.clientY - drag.y) > 6) { moved = true; svg.setPointerCapture(e.pointerId); }
    if (moved) { vb.x = drag.vx - (e.clientX - drag.x) / r.width * vb.w; vb.y = drag.vy - (e.clientY - drag.y) / r.height * vb.h; setVB(); }
  });
  const end = () => { drag = null; setTimeout(() => { moved = false; }, 0); };
  svg.addEventListener('pointerup', end); svg.addEventListener('pointercancel', end);
  // تكبير أولي على المنطقة المناسبة للسنة الأولى (الجزيرة العربية) لوضوح البداية
  if (st.y < 15) zoom(2.2, ...proj(41, 26));
  syncCats(); render();
  // فتح عنصر من رابط (#atlas-badr) — مثلاً من «ذاكرة الأيام»
  if (ctx.item) { const id = ctx.item; if (ITEMS.some(i => i.id === id)) openItem(id, true); else if (STATES.some(s => s.id === id)) { st.y = STATES.find(s => s.id === id).y0; openState(id); } }
  return () => { clearInterval(timer); ro.disconnect(); };
}
