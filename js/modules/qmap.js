// =====================================================================
//  محرك اكتشاف العلاقات القرآنية — خريطة بصرية تفاعلية
//  اكتب أي كلمة ← يُستخرج جذرها من المعجم الصرفي للقرآن ← تُجمع آياتها ←
//  تُحسب العلاقات آلياً بتقاطع الآيات مع: القصص، والموضوعات، والإيمانيات،
//  والكلمات المقترنة بها (أكثر الجذور وروداً معها مرجّحة بندرتها).
//  العرض: سماء فيها الكلمة نجم وسط ما يقترن بها، ثم توزيعها على أجزاء المصحف،
//  ثم قائمة واحدة مرتبة: الآيات أو القصص أو الموضوعات أو الإيمانيات.
// =====================================================================
import { local, Q, store, $, $$, esc, arNum, normAr, toast } from '../core/util.js';
import { STORIES, TOPICS } from '../data/quranmap.js';
import { icon } from '../core/icons.js';

let DB = null; // يُبنى مرة واحدة
async function loadDB() {
  if (DB) return DB;
  const [R, meta, uth, simple, pj] = await Promise.all([local('quran/roots.json'), Q.meta(), Q.uthmani(), Q.simple(), Q.pagejuz()]);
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
  return (DB = { R, meta, pj, uth, simple, keyOf, idx, N, ayahRoots, normWords, stories, topics });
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
  <div class="page-head"><h1>العلاقات القرآنية</h1><p>اكتب كلمة، فترى ما يقترن بها، وأين جاءت، وما يتصل بها من قصص ومعانٍ.</p></div>
  <form class="search-in" id="qmForm"><span aria-hidden="true">${icon('search')}</span><input type="search" id="qmQ" placeholder="صبر، تقوى، رحمة…" aria-label="كلمة من القرآن" autocomplete="off" enterkeyhint="search"><button class="btn primary sm">اكتشف</button></form>
  <div class="chips scroll qc-ex" id="qmEx">${['صبر', 'صدقة', 'تقوى', 'رحمة', 'شكر', 'توبة', 'نور', 'ماء', 'علم', 'جنة'].map(w => `<button class="chip" data-w="${w}">${w}</button>`).join('')}</div>
  <section class="qc-sky" id="qmTree" aria-live="polite"><p class="qc-wait">نجمع الآيات…</p></section>
  <section id="qmBody"></section>
  <div class="mr-shade" id="qmShade" hidden></div><section class="mr-sheet qc-sheet" id="qmPanel" hidden></section>`;

  const db = await loadDB();
  const tree = $('#qmTree'), panel = $('#qmPanel');
  let center = null, trail = [];
  const BR = [['ayat', 'الآيات'], ['story', 'القصص'], ['topic', 'الموضوعات'], ['faith', 'الإيمانيات']];
  let tab = 'ayat', juz = 0, shown = 8;
  const shade = $('#qmShade'), shut = () => { panel.hidden = shade.hidden = true; }; shade.onclick = shut;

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
    juz = 0; shown = 8; tab = 'ayat'; $$('#qmEx .chip').forEach(x => x.classList.toggle('on', x.dataset.w === c.label));
    store.set('qmLast', { kind: c.kind, id: c.id, label: c.label });
    shut(); draw();
  }

  // ---------- سماء الكلمة: الكلمة نجم في الوسط، وما يقترن بها نجوم حولها ----------
  let items = {};
  const juzOf = (i) => { const [s, a] = db.keyOf[i]; return db.pj[s - 1][a - 1][1]; };
  function draw() {
    const c = center, skip = c.kind === 'root' ? null : c.id, ay = [...c.set].sort((a, b) => a - b);
    const rel = (L) => related(db, c.set, L, skip).map(o => ({ ref: o.x, label: o.x.title, c: o.c })).sort((a, b) => b.c - a.c);
    items = { ayat: ay, story: rel(db.stories), topic: rel(db.topics.filter(x => x.cat === 'topic')), faith: rel(db.topics.filter(x => x.cat === 'faith')) };
    const co = coRoots(db, c.set, c.root).slice(0, 8), mx = Math.max(1, ...co.map(o => o.c)), nS = new Set(ay.map(i => db.keyOf[i][0])).size;
    // مواضع النجوم: بيضة مناسبة لعرض الجوال، والأقوى أقرب
    const pos = co.map((o, i) => { const a = -Math.PI / 2 + (i + .5) * Math.PI * 2 / co.length, k = 1 - .16 * (o.c / mx); return [50 + Math.cos(a) * 37 * k, 50 + Math.sin(a) * 40 * k]; });
    let sd = 7; const rnd = () => (sd = sd * 16807 % 2147483647) / 2147483647;
    tree.innerHTML = `
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${[...Array(46)].map(() => `<circle cx="${(rnd() * 100).toFixed(1)}" cy="${(rnd() * 100).toFixed(1)}" r="${(.12 + rnd() * .3).toFixed(2)}" fill="#fff" opacity="${(.15 + rnd() * .5).toFixed(2)}"/>`).join('')}
        ${pos.map(([x, y], i) => { const n = pos[(i + 1) % pos.length]; return `<path d="M${x} ${y}L${n[0]} ${n[1]}" class="w"/><path d="M50 50L${x} ${y}" class="l" style="stroke-width:${(1 + co[i].c / mx * 2.6).toFixed(1)}px"/>`; }).join('')}</svg>
      <button class="qc-core" data-allayat><svg viewBox="-50 -50 100 100" aria-hidden="true"><path d="M0-48L14-34H34V-14L48 0 34 14V34H14L0 48-14 34H-34V14L-48 0-34-14V-34H-14Z"/><circle r="31"/></svg><b>${esc(c.label)}</b></button>
      ${co.map((o, i) => `<button class="qc-star" data-root="${esc(o.r)}" style="left:${pos[i][0]}%;top:${pos[i][1]}%;--d:${i * 45}ms;--s:${(9 + o.c / mx * 11).toFixed(0)}px"><i></i><b>${esc(db.R.lem[o.r]?.[0] || o.r)}</b><small>${arNum(o.c)}</small></button>`).join('')}
      ${co.length ? '' : '<p class="qc-none">لا كلمات تقترن بها كثيراً.</p>'}
      ${trail.length > 1 ? `<nav class="qc-trail" aria-label="مسارك">${trail.map((t, i) => `<button data-tr="${i}" class="${t === c ? 'on' : ''}">${esc(t.label)}</button>`).join('')}</nav>` : ''}`;
    tree.classList.remove('in'); void tree.offsetWidth; tree.classList.add('in');
    const J = Array(31).fill(0); ay.forEach(i => J[juzOf(i)]++); const jm = Math.max(...J);
    $('#qmBody').innerHTML = `
      <p class="qc-sub">${esc(c.sub)}${co.length ? '. اضغط أي نجم تنتقل إليه، والرقم عدد الآيات التي تجمعهما.' : ''}</p>
      <div class="mr-stats"><div><b>${arNum(ay.length)}</b><small>${ay.length > 2 && ay.length < 11 ? 'آيات' : 'آية'}</small></div><div><b>${arNum(nS)}</b><small>${nS > 2 && nS < 11 ? 'سور' : 'سورة'}</small></div><div><b>${arNum(J.indexOf(jm))}</b><small>أكثر جزء ذُكرت فيه</small></div></div>
      <h2 class="mt-h">أين جاءت في المصحف؟</h2>
      <div class="qc-juz" id="qcJ">${J.slice(1).map((n, i) => `<button data-j="${i + 1}" ${n ? '' : 'disabled'} aria-label="الجزء ${arNum(i + 1)}: ${ayatN(n)}"><i style="height:${n ? 10 + n / jm * 90 : 3}%"></i>${(i + 1) % 5 === 0 || !i ? `<small>${arNum(i + 1)}</small>` : ''}</button>`).join('')}</div>
      <div class="qc-tabs" id="qcT" role="tablist">${BR.map(([k, n]) => `<button role="tab" data-k="${k}">${n}<small>${arNum(items[k].length)}</small></button>`).join('')}</div>
      <div id="qcL"></div>`;
    list();
  }
  function list() {
    $$('#qcT button').forEach(b => { b.classList.toggle('on', b.dataset.k === tab); b.setAttribute('aria-selected', b.dataset.k === tab); }); $$('#qcJ button').forEach(b => b.classList.toggle('on', +b.dataset.j === juz));
    const box = $('#qcL'), L = items[tab];
    if (tab === 'ayat') {
      const F = juz ? L.filter(i => juzOf(i) === juz) : L;
      box.innerHTML = `${juz ? `<p class="mr-cap">الجزء ${arNum(juz)}: ${ayatN(F.length)}<button class="mr-lnk" data-nj>كل الأجزاء</button></p>` : ''}${ayahList(F, center.root, shown)}`;
    } else { const m = Math.max(1, ...L.map(o => o.c)); box.innerHTML = L.length ? `<div class="qc-rel">${L.map((o, i) => `<button data-i="${i}"><span class="n">${arNum(i + 1)}</span><span><b>${esc(o.label)}</b><small>${ayatN(o.c)} تجمعهما</small><i style="--w:${Math.round(o.c / m * 100)}%"></i></span>${icon('next')}</button>`).join('')}</div>` : '<div class="empty">لا ارتباط واضح في هذا القسم.</div>'; }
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
      <div class="row small"><span class="muted">${esc(db.meta.surahs[s - 1].ar)}</span><span class="spacer"></span><a class="btn sm ghost" href="#mushaf-${s}:${a}">في المصحف</a></div></li>`; }).join('')}</ol>
      ${list.length > limit ? `<button class="btn sm" data-more="${limit}">عرض المزيد (${arNum(list.length - limit)})</button>` : ''}`;
  }
  function showPanel(head, list, root) {
    panelList = list; panelRoot = root;
    panel.hidden = shade.hidden = false; panel.scrollTop = 0;
    panel.innerHTML = `<div class="mr-grab"></div><button class="qc-x" data-close aria-label="إغلاق">${icon('x')}</button>${head}<h4>${ayatN(list.length)}</h4>${ayahList(list, root)}`;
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
    const r = it.ref, both = [...r.set].filter(x => c.set.has(x)).sort((a, b2) => a - b2);
    showPanel(`<h3>${esc(r.title)}</h3><p>${esc(r.d || '')}</p>
      <p class="muted small">يجتمع مع «${esc(c.label)}» في ${ayatN(both.length)}.</p>${placesTxt(r)}
      <button class="btn primary sm" data-go-ref="${r.kind}:${r.id}"><span>اجعله مركز الخريطة</span>${icon('next')}</button>`, both, c.root);
  }

  // ---------- التفاعل ----------
  tree.addEventListener('click', (e) => {
    const rt = e.target.closest('[data-root]'); if (rt) return explore(centerRoot(rt.dataset.root, rt.querySelector('b').textContent.trim()));
    const tr = e.target.closest('[data-tr]'); if (tr) return explore(trail[+tr.dataset.tr], false);
    if (e.target.closest('[data-allayat]')) showAll();
  });
  $('#qmBody').addEventListener('click', (e) => {
    const j = e.target.closest('[data-j]'), k = e.target.closest('[data-k]'), i = e.target.closest('[data-i]'), m = e.target.closest('[data-more]');
    if (j) { juz = juz === +j.dataset.j ? 0 : +j.dataset.j; tab = 'ayat'; shown = 8; list(); } else if (k) { tab = k.dataset.k; list(); } else if (i) showLeaf(tab, +i.dataset.i); else if (m) { shown += 20; list(); } else if (e.target.closest('[data-nj]')) { juz = 0; list(); }
  });
  panel.addEventListener('click', (e) => {
    if (e.target.closest('[data-close]')) { shut(); return; }
    const wd = e.target.closest('[data-widen]'); if (wd) return explore(centerRoot(wd.dataset.widen, db.R.lem[wd.dataset.widen]?.[0] || wd.dataset.widen));
    const lm = e.target.closest('[data-lem]'); if (lm && !lm.disabled) return explore(centerRoot(db.R.lemRoot[lm.dataset.lem], lm.dataset.lem, lm.dataset.lem));
    const gf = e.target.closest('[data-go-ref]'); if (gf) { const [k, id] = gf.dataset.goRef.split(':'); explore(centerOf(refBy(k, id))); scrollTo({ top: 0, behavior: 'smooth' }); return; }
    const mo = e.target.closest('[data-more]');
    if (mo) { const lim = +mo.dataset.more + 30; panel.querySelector('.qm-ayat')?.remove(); mo.insertAdjacentHTML('beforebegin', ayahList(panelList, panelRoot, lim)); mo.remove(); }
  });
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
