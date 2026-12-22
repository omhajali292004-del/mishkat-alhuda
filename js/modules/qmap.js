// =====================================================================
//  محرك اكتشاف العلاقات القرآنية — خريطة بصرية تفاعلية
//  اكتب أي كلمة ← يُستخرج جذرها من المعجم الصرفي للقرآن ← تُجمع آياتها ←
//  تُحسب العلاقات آلياً بتقاطع الآيات مع: القصص، والموضوعات، والإيمانيات،
//  والكلمات المقترنة بها (أكثر الجذور وروداً معها مرجّحة بندرتها).
//  العرض: شجرة بسيطة واضحة — الكلمة في المركز تتفرع منها أربعة فروع كبيرة
//  (الآيات، القصص، الموضوعات، الإيمانيات)، وكل عنصر زر كبير يفتح تفاصيله.
// =====================================================================
import { local, Q, store, $, $$, esc, arNum, normAr, toast } from '../core/util.js';
import { STORIES, TOPICS } from '../data/quranmap.js';
import { icon } from '../core/icons.js';

let DB = null; // يُبنى مرة واحدة
async function loadDB() {
  if (DB) return DB;
  const [R, meta, uth, simple] = await Promise.all([local('quran/roots.json'), Q.meta(), Q.uthmani(), Q.simple()]);
  const offs = []; let n = 0; meta.surahs.forEach(s => { offs.push(n); n += s.ayahs; });
  const keyOf = []; meta.surahs.forEach((s, i) => { for (let a = 1; a <= s.ayahs; a++) keyOf.push([i + 1, a]); });
  const idx = (s, a) => offs[s - 1] + a - 1;
  const N = keyOf.length;
  // فهرس عكسي: آية ← جذورها
  const ayahRoots = Array.from({ length: N }, () => []);
  for (const [r, list] of Object.entries(R.roots)) for (const i of list) ayahRoots[i].push(r);
  const normWords = keyOf.map(([s, a]) => normAr(simple[s - 1][a - 1]).split(' '));
  const parseAt = (spec) => { const [s, rg] = spec.split(':'); const [a1, a2] = rg.split('-').map(Number); const out = []; for (let a = a1; a <= (a2 || a1); a++) out.push(idx(+s, a)); return out; };
  const stories = STORIES.map(st => ({ ...st, kind: 'story', set: new Set(st.at.flatMap(parseAt)) }));
  const topics = TOPICS.map(tp => {
    const set = new Set();
    (tp.roots || []).forEach(r => (R.roots[r] || []).forEach(i => set.add(i)));
    if (tp.re) normWords.forEach((ws, i) => { if (ws.some(w => tp.re.test(w))) set.add(i); });
    return { ...tp, kind: 'topic', set };
  });
  return (DB = { R, meta, uth, simple, keyOf, idx, N, ayahRoots, normWords, stories, topics });
}

// عدد الآيات بصيغة عربية سليمة
export const ayatN = (n) => n === 1 ? 'آية واحدة' : n === 2 ? 'آيتان' : n <= 10 ? `${arNum(n)} آيات` : `${arNum(n)} آية`;
// استخراج الجذر (واللُّمَة إن أمكن) من كلمة يكتبها المستخدم بأي صيغة
function findRoot(db, input) {
  const w = normAr(input).replace(/\s+/g, '').replace(/ء/g, '');
  if (!w) return null;
  const { lex, roots, lexLem, lemRoot } = db.R;
  const cands = [w, w.replace(/^(?:و|ف)/, ''), w.replace(/^(?:و|ف)?(?:ب|ل|ك)?ال/, ''), 'ال' + w, w.replace(/ه$/, 'ة'), w + 'ه', 'ا' + w];
  for (const c of cands) if (lex[c]) { const L = lexLem[c]; return { root: lex[c], lemma: L && lemRoot[L] === lex[c] ? L : null }; }
  if (roots[w]) return { root: w, lemma: null };   // كُتب الجذر مباشرة
  return null;
}

// الكلمات المقترنة: أكثر الجذور وروداً مع الآيات المختارة، مرجّحة بندرتها (TF-IDF)
const STOP = new Set(['قول', 'كون', 'أتي', 'جعل', 'شيأ', 'أله', 'ربب', 'علم', 'نفس', 'يوم', 'أرض', 'سمو', 'أهل', 'عند', 'بين']);
function coRoots(db, set, exclude) {
  const tf = new Map();
  for (const i of set) for (const r of db.ayahRoots[i]) if (r !== exclude) tf.set(r, (tf.get(r) || 0) + 1);
  const out = [];
  for (const [r, c] of tf) {
    if (c < 2) continue;
    const df = db.R.roots[r].length;
    const score = c / set.size * Math.log(db.N / df) * (STOP.has(r) ? .35 : 1);
    out.push({ r, c, score });
  }
  return out.sort((a, b) => b.score - a.score).slice(0, 10);
}
function related(db, set, list, skipId) {
  return list.filter(x => x.id !== skipId).map(x => {
    let c = 0; for (const i of set) if (x.set.has(i)) c++;
    return { x, c, score: c / Math.sqrt(x.set.size * set.size || 1) };
  }).filter(o => o.c > 0).sort((a, b) => b.score - a.score).slice(0, 8);
}

export async function mount(view, ctx) {
  view.innerHTML = `
  <div class="page-head"><h1>العلاقات القرآنية</h1><p>اكتب كلمة من القرآن لترى آياتها، والقصص والموضوعات والمعاني الإيمانية المتصلة بها، في خريطة واضحة.</p></div>
  <div class="card qm-search">
    <form class="search-in" id="qmForm"><span aria-hidden="true">${icon('search')}</span><input type="search" id="qmQ" placeholder="مثال: صبر، صدقة، تقوى، رحمة، شكر…" autocomplete="off" enterkeyhint="search"><button class="btn primary sm">اكتشف</button></form>
    <div class="chips" id="qmEx" style="margin-top:8px">${['صبر', 'صدقة', 'تقوى', 'رحمة', 'شكر', 'توبة', 'نور', 'ماء', 'علم', 'جنة'].map(w => `<button class="chip" data-w="${w}">${w}</button>`).join('')}</div>
    <div class="qm-crumbs small" id="qmCrumbs"></div>
  </div>
  <section class="qt" id="qmTree" aria-live="polite"></section>
  <section class="card qm-detail" id="qmPanel" hidden></section>`;

  const db = await loadDB();
  const tree = $('#qmTree'), panel = $('#qmPanel');
  let center = null, trail = [];
  const BR = [
    { k: 'ayat', title: 'الآيات', icon: 'mushaf', sub: 'مواضع الكلمة وجذرها ومشتقاتها' },
    { k: 'story', title: 'القصص القرآنية', icon: 'scroll', sub: 'قصص يتكرر فيها هذا المعنى' },
    { k: 'topic', title: 'الموضوعات القرآنية', icon: 'compass', sub: 'موضوعات تتصل بالكلمة' },
    { k: 'faith', title: 'الإيمانيات', icon: 'sparkle', sub: 'معانٍ إيمانية مرتبطة بها' },
  ];

  // ---------- مراكز الاستكشاف ----------
  function centerRoot(root, label, lemma = null) {
    const list = lemma ? db.R.lemIdx[lemma] : db.R.roots[root];
    return { kind: 'root', id: lemma ? root + '|' + lemma : root, label: label || root, sub: lemma ? `${lemma} — من جذر «${root}»` : `جذر «${root}»`, set: new Set(list || []), root, lemma };
  }
  const centerOf = (x) => ({ kind: x.kind, id: x.id, label: x.title, sub: x.kind === 'story' ? 'قصة قرآنية' : x.cat === 'faith' ? 'موضوع إيماني' : 'موضوع قرآني', set: x.set, ref: x });
  const refBy = (kind, id) => (kind === 'story' ? db.stories : db.topics).find(x => x.id === id);

  function explore(c, push = true) {
    center = c;
    if (push) { trail = trail.filter(t => !(t.kind === c.kind && t.id === c.id)); trail.push(c); if (trail.length > 6) trail.shift(); }
    $('#qmCrumbs').innerHTML = trail.length > 1 ? 'مسار الاستكشاف: ' + trail.map((t, i) => `<button class="link" data-tr="${i}">${esc(t.label)}</button>`).join(' ← ') : '';
    store.set('qmLast', { kind: c.kind, id: c.id, label: c.label });
    draw();
    panel.hidden = true;
  }

  // ---------- الرسم: شجرة بفروع أربعة ----------
  let items = {};
  function draw() {
    const c = center, skip = c.kind === 'root' ? null : c.id;
    const ay = [...c.set].sort((a, b) => a - b);
    const pickAy = ay.length <= 6 ? ay : Array.from({ length: 6 }, (_, i) => ay[Math.floor(i * (ay.length - 1) / 5)]);
    items = {
      ayat: pickAy.map(i => { const [s, a] = db.keyOf[i]; return { type: 'ayah', i, label: `${db.meta.surahs[s - 1].ar.replace(/[\u064B-\u0652\u0670]/g, '')} : ${arNum(a)}`, preview: db.simple[s - 1][a - 1] }; }),
      story: related(db, c.set, db.stories, skip).slice(0, 6).map(o => ({ type: 'ref', ref: o.x, label: o.x.title, c: o.c })),
      topic: related(db, c.set, db.topics.filter(x => x.cat === 'topic'), skip).slice(0, 6).map(o => ({ type: 'ref', ref: o.x, label: o.x.title, c: o.c })),
      faith: related(db, c.set, db.topics.filter(x => x.cat === 'faith'), skip).slice(0, 6).map(o => ({ type: 'ref', ref: o.x, label: o.x.title, c: o.c })),
    };
    const co = c.kind === 'text' ? [] : coRoots(db, c.set, c.root).slice(0, 8);
    const nS = new Set(ay.map(i => db.keyOf[i][0])).size;
    tree.innerHTML = `
      <div class="qt-root">
        <div class="qt-core"><span class="qt-word">${esc(c.label)}</span><span class="qt-sub">${esc(c.sub)}</span>
          <span class="qt-count">${ayatN(c.set.size)} في ${arNum(nS)} ${nS > 2 && nS <= 10 ? 'سور' : 'سورة'}</span></div>
      </div>
      <div class="qt-trunk" aria-hidden="true"></div>
      <div class="qt-branches">${BR.map(b => `
        <article class="qt-br br-${b.k}">
          <header><span class="qt-ic" aria-hidden="true">${icon(b.icon)}</span><div><h3>${esc(b.title)}</h3><small>${esc(b.sub)}</small></div>
            ${b.k === 'ayat' ? `<button class="btn sm ghost" data-allayat>الكل (${arNum(c.set.size)})</button>` : ''}</header>
          <div class="qt-leaves">${items[b.k].length ? items[b.k].map((it, i) => `
            <button class="qt-leaf" data-b="${b.k}" data-i="${i}">
              <b>${esc(it.label)}</b>${it.type === 'ayah' ? `<span class="qt-prev">${esc(it.preview.split(' ').slice(0, 7).join(' '))}…</span>` : `<span class="qt-n">${ayatN(it.c)}</span>`}
            </button>`).join('') : `<p class="muted small">لا يوجد ارتباط واضح في هذا الفرع.</p>`}</div>
        </article>`).join('')}
      </div>
      ${co.length ? `<div class="qt-co"><span class="muted small">كلمات تقترن بها كثيراً — انقر لاستكشافها:</span> ${co.map(o => `<button class="chip" data-root="${esc(o.r)}">${esc(db.R.lem[o.r]?.[0] || o.r)}</button>`).join('')}</div>` : ''}`;
    tree.classList.remove('in'); void tree.offsetWidth; tree.classList.add('in');
  }

  // ---------- التفاصيل ----------
  function rootHighlighter(root, lemma = center?.lemma) {
    if (!root) return (w) => esc(w);
    return (w) => {
      const n1 = normAr(w), n2 = normAr(w.replace(/\u0670/g, 'ا'));
      const hit = lemma ? (db.R.lexLem[n1] === lemma || db.R.lexLem[n2] === lemma) : (db.R.lex[n1] === root || db.R.lex[n2] === root);
      return hit ? `<mark>${esc(w)}</mark>` : esc(w);
    };
  }
  let panelList = [], panelRoot = null;
  function ayahList(list, root, limit = 30) {
    const hl = rootHighlighter(root);
    return `<ol class="qm-ayat">${list.slice(0, limit).map(i => { const [s, a] = db.keyOf[i]; return `<li><p class="quran">${db.uth[s - 1][a - 1].split(' ').map(hl).join(' ')} ﴿${arNum(a)}﴾</p>
      <div class="row small"><span class="muted">${esc(db.meta.surahs[s - 1].ar)} : ${arNum(a)}</span><span class="spacer"></span><a class="btn sm ghost" href="#mushaf-${s}:${a}">افتح في المصحف</a></div></li>`; }).join('')}</ol>
      ${list.length > limit ? `<button class="btn sm" data-more="${limit}">عرض المزيد (${arNum(list.length - limit)})</button>` : ''}`;
  }
  function showPanel(head, list, root) {
    panelList = list; panelRoot = root;
    panel.hidden = false;
    panel.innerHTML = `<div class="row"><span class="spacer"></span><button class="btn sm ghost" data-close aria-label="إغلاق">${icon('x')}<span>إغلاق</span></button></div>${head}<h4>${ayatN(list.length)}</h4>${ayahList(list, root)}`;
    panel.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  const placesTxt = (r) => r.at ? `<p class="small">المواضع: ${r.at.map(x => { const [s, rg] = x.split(':'); return `<a href="#mushaf-${s}:${rg.split('-')[0]}">${esc(db.meta.surahs[s - 1].ar)} ${arNum(rg.replace('-', '–'))}</a>`; }).join('، ')}</p>` : '';
  function showAll() {
    const c = center, sorted = [...c.set].sort((a, b) => a - b);
    if (c.kind === 'root') {
      const lem = db.R.lem[c.root] || [];
      showPanel(`<h3>${esc(c.label)}</h3><p class="muted">${c.lemma ? `الصيغة «${esc(c.lemma)}» من جذر «${esc(c.root)}»` : `جذر «${esc(c.root)}»`}</p>
        ${c.lemma ? `<button class="btn sm" data-widen="${esc(c.root)}">توسيع إلى الجذر كله (${ayatN(db.R.roots[c.root].length)})</button>` : ''}
        ${lem.length > 1 ? `<div class="small" style="margin-top:8px">مشتقات الجذر: ${lem.map(l => `<button class="chip ${l === c.lemma ? 'on' : ''}" data-lem="${esc(l)}" ${db.R.lemIdx[l] ? '' : 'disabled'}>${esc(l)}</button>`).join(' ')}</div>` : ''}`, sorted, c.root);
    } else if (c.kind === 'text') showPanel(`<h3>${esc(c.label)}</h3><p class="muted">بحث نصي (الكلمة علَم أو أداة بلا جذر في المعجم).</p>`, sorted, null);
    else showPanel(`<h3>${esc(c.ref.title)}</h3><p>${esc(c.ref.d || '')}</p>${placesTxt(c.ref)}`, sorted, null);
  }
  function showLeaf(b, i) {
    const it = items[b][i], c = center;
    if (it.type === 'ayah') { const [s, a] = db.keyOf[it.i]; return showPanel(`<h3>${esc(db.meta.surahs[s - 1].ar)} : ${arNum(a)}</h3>`, [it.i], c.root); }
    const r = it.ref, both = [...r.set].filter(x => c.set.has(x)).sort((a, b2) => a - b2);
    showPanel(`<h3>${esc(r.title)}</h3><p>${esc(r.d || '')}</p>
      <p class="muted small">يجتمع مع «${esc(c.label)}» في ${ayatN(both.length)}.</p>${placesTxt(r)}
      <button class="btn primary sm" data-go-ref="${r.kind}:${r.id}"><span>اجعله مركز الخريطة</span>${icon('next')}</button>`, both, c.root);
  }

  // ---------- التفاعل ----------
  tree.addEventListener('click', (e) => {
    const lf = e.target.closest('.qt-leaf'); if (lf) return showLeaf(lf.dataset.b, +lf.dataset.i);
    if (e.target.closest('[data-allayat]') || e.target.closest('.qt-core')) return showAll();
    const rt = e.target.closest('[data-root]'); if (rt) return explore(centerRoot(rt.dataset.root, rt.textContent.trim()));
  });
  panel.addEventListener('click', (e) => {
    if (e.target.closest('[data-close]')) { panel.hidden = true; return; }
    const wd = e.target.closest('[data-widen]'); if (wd) return explore(centerRoot(wd.dataset.widen, db.R.lem[wd.dataset.widen]?.[0] || wd.dataset.widen));
    const lm = e.target.closest('[data-lem]'); if (lm && !lm.disabled) return explore(centerRoot(db.R.lemRoot[lm.dataset.lem], lm.dataset.lem, lm.dataset.lem));
    const gf = e.target.closest('[data-go-ref]'); if (gf) { const [k, id] = gf.dataset.goRef.split(':'); explore(centerOf(refBy(k, id))); tree.scrollIntoView({ behavior: 'smooth' }); return; }
    const mo = e.target.closest('[data-more]');
    if (mo) { const lim = +mo.dataset.more + 30; panel.querySelector('.qm-ayat')?.remove(); mo.insertAdjacentHTML('beforebegin', ayahList(panelList, panelRoot, lim)); mo.remove(); }
  });
  $('#qmCrumbs').addEventListener('click', (e) => { const b = e.target.closest('[data-tr]'); if (b) explore(trail[+b.dataset.tr], false); });
  function search(q) {
    const f = findRoot(db, q);
    if (f) return explore(centerRoot(f.root, q.trim(), f.lemma && db.R.lemIdx[f.lemma] ? f.lemma : null));
    const nq = normAr(q); if (!nq) return;
    const set = new Set(); db.normWords.forEach((ws, i) => { if (ws.join(' ').includes(nq)) set.add(i); });
    if (!set.size) return toast(`لم ترد «${q}» في القرآن الكريم بهذه الصيغة. جرّب صيغة أخرى.`);
    explore({ kind: 'text', id: nq, label: q.trim(), sub: 'بحث نصي', set, root: null });
  }
  $('#qmForm').onsubmit = (e) => { e.preventDefault(); search($('#qmQ').value); };
  $('#qmEx').onclick = (e) => { const b = e.target.closest('[data-w]'); if (b) { $('#qmQ').value = b.dataset.w; search(b.dataset.w); } };

  const arg = ctx.arg ? decodeURIComponent(ctx.arg) : '';
  const last = store.get('qmLast');
  if (arg) { $('#qmQ').value = arg; search(arg); }
  else if (last && (last.kind === 'story' || last.kind === 'topic') && refBy(last.kind, last.id)) explore(centerOf(refBy(last.kind, last.id)));
  else { $('#qmQ').value = last?.label || 'صبر'; search(last?.label || 'صبر'); }
  return () => {};
}
