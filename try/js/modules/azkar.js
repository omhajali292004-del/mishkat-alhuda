// =====================================================================
//  الأذكار — مرتبة على أبواب «حصن المسلم» للشيخ سعيد بن وهف القحطاني
//  الواجهة: لوحة أبواب ملوّنة (الصباح، المساء، النوم، بعد الصلاة…) ثم الأذكار
//  بالترتيب المأثور، مع عدّاد لكل ذكر يُضغط عليه في أي موضع من البطاقة.
// =====================================================================
import { local, store, $, $$, esc, arNum, todayKey, copy, debounce, normAr, Q } from '../core/util.js';
import { PROPHETIC, QURAN_DUAS } from '../data/duas.js';
import { icon } from '../core/icons.js';

// رسوم خطية بسيطة للأبواب
const I = {
  sun: '<circle cx="32" cy="32" r="11"/><path d="M32 8v8M32 48v8M8 32h8M48 32h8M15 15l6 6M43 43l6 6M15 49l6-6M43 21l6-6"/>',
  moon: '<path d="M40 14a18 18 0 1 0 8 26 14 14 0 0 1-8-26z"/><path d="M10 50h30M16 56h22"/>',
  night: '<path d="M38 12a20 20 0 1 0 14 30 16 16 0 0 1-14-30z"/><path d="M50 12l1.5 3 3 1.5-3 1.5L50 21l-1.5-3-3-1.5 3-1.5zM44 26l1 2 2 1-2 1-1 2-1-2-2-1 2-1z"/>',
  wake: '<path d="M12 44h40M18 50h28"/><path d="M20 44a12 12 0 0 1 24 0"/><path d="M32 18v8M18 24l5 5M46 24l-5 5"/>',
  pray: '<path d="M18 56V22a14 14 0 0 1 28 0v34z"/><path d="M24 50V24a8 8 0 0 1 16 0v26M18 56h28M20 60v-4M26 60v-4M32 60v-4M38 60v-4M44 60v-4M32 9V6"/>',
  mosque: '<path d="M14 54V34h36v20M10 54h44"/><path d="M20 34a12 12 0 0 1 24 0"/><path d="M32 22v-6M48 54V20M48 20l3-6 3 6"/><path d="M28 54v-9a4 4 0 0 1 8 0v9"/>',
  star: '<path d="M32 8l6 9 10-2-2 10 9 7-9 7 2 10-10-2-6 9-6-9-10 2 2-10-9-7 9-7-2-10 10 2z"/><circle cx="32" cy="32" r="8"/>',
  book: '<path d="M10 22l22 6 22-6v26l-22 6-22-6z"/><path d="M32 28v26M18 54l-6 6M46 54l6 6"/>',
  adhan: '<path d="M26 56V24l6-10 6 10v32"/><path d="M22 56h20M26 34h12M29 18h6"/>',
  drop: '<path d="M32 10c10 14 16 22 16 30a16 16 0 0 1-32 0c0-8 6-16 16-30z"/>',
  food: '<circle cx="32" cy="34" r="14"/><path d="M12 22v14M8 22v8a4 4 0 0 0 8 0v-8M52 20v32M52 20c-5 4-5 12 0 14"/>',
  travel: '<path d="M8 40l22-6 14-18 4 2-8 18 16-4 2 4-48 10z"/><path d="M10 54h44"/>',
  heart: '<path d="M32 52S10 38 10 24a11 11 0 0 1 22-4 11 11 0 0 1 22 4c0 14-22 28-22 28z"/>',
  hands: '<path d="M22 54V30l-6-10a4 4 0 0 1 7-4l7 11v27M42 54V30l6-10a4 4 0 0 0-7-4l-7 11"/>',
  beads: '<circle cx="32" cy="12" r="4"/><circle cx="20" cy="18" r="4"/><circle cx="44" cy="18" r="4"/><circle cx="14" cy="30" r="4"/><circle cx="50" cy="30" r="4"/><circle cx="20" cy="42" r="4"/><circle cx="44" cy="42" r="4"/><path d="M32 48v10"/>',
  home: '<path d="M10 30l22-18 22 18M16 26v28h32V26"/><path d="M28 54V40h8v14"/>',
  list: '<path d="M18 16h32M18 32h32M18 48h32"/><circle cx="11" cy="16" r="2"/><circle cx="11" cy="32" r="2"/><circle cx="11" cy="48" r="2"/>',
};
// الأبواب الرئيسية: [المعرّف، الاسم، الأيقونة، التدرّج، أبواب حصن المسلم المكوِّنة]
const TILES = [
  ['sabah', 'أذكار الصباح', 'sun', ['#1aa0e8', '#0b5fb8'], ['أذكار الصباح'], true],
  ['masa', 'أذكار المساء', 'moon', ['#6a2fa3', '#2c1050'], ['أذكار المساء'], true],
  ['nawm', 'أذكار النوم', 'night', ['#b02fa0', '#5d1460'], ['أذكار النوم', 'الدعاء إذا تقلب في الليل', 'دعاء الفزع في النوم و من بلي بالوحشة', 'ما يفعل من رأى الرؤيا أو الحلم في النوم']],
  ['salah', 'بعد الصلاة', 'pray', ['#2fb35a', '#14693a'], ['الأذكار بعد السلام من الصلاة']],
  ['wake', 'الاستيقاظ', 'wake', ['#22b8d6', '#0c6c8a'], ['أذكار الاستيقاظ من النوم', 'من تعار من الليل']],
  ['masjid', 'أذكار المسجد', 'mosque', ['#ee7a1c', '#a3400b'], ['دعاء الذهاب إلى المسجد', 'دعاء دخول المسجد', 'دعاء الخروج من المسجد']],
  ['maathur', 'أدعية مأثورة', 'star', ['#7cc12a', '#3d7a10'], null],
  ['qurani', 'أدعية قرآنية', 'book', ['#e2b51d', '#9a6e08'], null],
  ['adhan', 'الأذان', 'adhan', ['#3a8fd6', '#1c4f8f'], ['أذكار الآذان']],
  ['wudu', 'الوضوء والخلاء', 'drop', ['#26b5a5', '#0e6e64'], ['دعاء دخول الخلاء', 'دعاء الخروج من الخلاء', 'الذكر قبل الوضوء', 'الذكر بعد الفراغ من الوضوء']],
  ['home', 'المنزل واللباس', 'home', ['#c0763a', '#7a3e14'], ['الذكر عند الخروج من المنزل', 'الذكر عند دخول المنزل', 'دعاء لبس الثوب', 'دعاء لبس الثوب الجديد', 'ما يقول إذا وضع الثوب']],
  ['food', 'الطعام والصيام', 'food', ['#d1543a', '#8a2414'], ['الدعاء قبل الطعام', 'الدعاء عند الفراغ من الطعام', 'دعاء الضيف لصاحب الطعام', 'الدعاء عند إفطار الصائم', 'الدعاء إذا أفطر عند أهل بيت', 'دعاء الصائم إذا حضر الطعام ولم يفطر', 'ما يقول الصائم إذا سابه أحد']],
  ['travel', 'السفر', 'travel', ['#4f6bd8', '#26368a'], ['دعاء الركوب', 'دعاء السفر', 'دعاء دخول القرية أو البلدة', 'دعاء دخول السوق', 'دعاء المسافر للمقيم', 'دعاء المقيم للمسافر', 'التكبير و التسبيح في سير السفر', 'الدعاء إذا نزل مترلا في سفر أو غيره', 'ذكر الرجوع من السفر']],
  ['kurb', 'الهم والكرب', 'heart', ['#d6457a', '#871c43'], ['دعاء الهم والحزن', 'دعاء الكرب', 'دعاء من استصعب عليه أمر', 'دعاء قضاء الدين', 'دعاء من أصيب بمصيبة']],
  ['istighfar', 'الاستغفار والتوبة', 'hands', ['#2f9e8f', '#145e54'], ['الاستغفار و التوبة', 'ما يقول ويفعل من أذنب ذنبا']],
  ['tasbih', 'التسبيح والتحميد', 'beads', ['#8e5ad6', '#4b2a8a'], ['التسبيح، التحميد، التهليل، التكبير', 'كيف كان النبي يسبح؟']],
  ['all', 'جميع أبواب الحصن', 'list', ['#5b6b73', '#2d373c'], 'ALL'],
];

/** نسبة ما أُنجز اليوم من باب (للصفحة الرئيسية) */
export async function zikrPct(id) {
  const tl = TILES.find(x => x[0] === id); if (!tl) return null; const data = await local('azkar.json'), pr = store.get('azkarProg', {}), c = pr.day === todayKey() ? pr.c : {}; let a = 0, b = 0;
  for (const n of tl[4]) (data.find(g => g.cat === n)?.items || []).forEach((it, i) => { a += it.c; b += Math.min(it.c, c[`${n}#${i}`] || 0); }); return a ? Math.round(b / a * 100) : 0;
}

export async function mount(view, ctx) {
  const data = await local('azkar.json');
  const byCat = new Map(data.map(g => [g.cat, g]));
  const day = todayKey();
  let prog = store.get('azkarProg', {});
  if (prog.day !== day) prog = { day, c: {} };
  const save = () => store.set('azkarProg', prog);
  const arg = decodeURIComponent(ctx.arg || '');

  // ---------- لوحة الأبواب ----------
  function tilesView() {
    const hour = new Date().getHours();
    const now = hour >= 3 && hour < 12 ? 'sabah' : hour >= 15 && hour < 21 ? 'masa' : hour >= 21 || hour < 3 ? 'nawm' : null;
    const pct = (id) => { const t = TILES.find(x => x[0] === id); const its = itemsOf(t); const tot = its.reduce((a, x) => a + x.it.c, 0); const d = its.reduce((a, x) => a + Math.min(x.it.c, prog.c[x.key] || 0), 0); return tot ? Math.round(d / tot * 100) : 0; };
    view.innerHTML = `
    <div class="page-head"><h1>الأذكار</h1><p>من «حصن المسلم» مرتبة على أبوابه، مع العدد والمصدر. ${now ? `الوقت الآن مناسب لـ<b>${esc(TILES.find(t => t[0] === now)[1])}</b>.` : ''}</p></div>
    <div class="row" style="margin-bottom:12px"><input type="search" id="zSearch" placeholder="ابحث في الأذكار…" style="flex:1"></div>
    <div class="z-tiles" id="zTiles">${TILES.map(([id, name, ic, [c1, c2], , big]) => `
      <a class="z-tile ${big ? 'big' : ''} ${id === now ? 'now' : ''}" href="#azkar-${id}" style="--c1:${c1};--c2:${c2}">
        <svg viewBox="0 0 64 64" aria-hidden="true">${I[ic]}</svg><b>${esc(name)}</b>
        ${big || id === 'nawm' || id === 'salah' ? `<span class="z-pct" title="إنجاز اليوم">${arNum(pct(id))}٪</span>` : ''}
      </a>`).join('')}</div>
    <div id="zResults"></div>`;
    $('#zSearch').oninput = debounce(e => {
      const q = normAr(e.target.value), box = $('#zResults');
      if (!q) { box.innerHTML = ''; $('#zTiles').hidden = false; return; }
      $('#zTiles').hidden = true;
      const list = []; data.forEach(g => g.items.forEach((it, i) => { if (normAr(it.t + ' ' + g.cat).includes(q)) list.push({ it, key: `${g.cat}#${i}`, cat: g.cat }); }));
      box.innerHTML = `<p class="muted small">${arNum(list.length)} نتيجة</p>` + cards(list.slice(0, 60), true);
      bindCards(box, list);
    }, 250);
  }
  function itemsOf(tile) {
    const [, , , , cats] = tile;
    if (cats === 'ALL' || !cats) return [];
    return cats.flatMap(c => (byCat.get(c)?.items || []).map((it, i) => ({ it, key: `${c}#${i}`, cat: c })));
  }
  const cards = (list, showCat = false) => list.map(({ it, key, cat }, idx) => {
    const n = prog.c[key] || 0, done = n >= it.c;
    return `<article class="z-card ${done ? 'done' : ''}" data-key="${esc(key)}" tabindex="0">
      <div class="z-num">${arNum(idx + 1)}</div>
      ${showCat ? `<div class="small muted">${esc(cat)}</div>` : ''}
      <div class="txt">${esc(it.t)}</div>
      ${it.d ? `<p class="z-fadl">${esc(it.d)}</p>` : ''}
      <footer><span class="badge">${esc(it.r || 'حصن المسلم')}</span><span class="badge">التكرار: ${arNum(it.c)}</span><span class="spacer"></span>
        <button class="btn sm ghost" data-copy>نسخ</button>
        <button class="counter ${done ? 'done' : ''}" data-count aria-label="عدّ">${done ? icon('check') : arNum(it.c - n)}</button></footer>
    </article>`;
  }).join('');
  function bindCards(root, list, onStat) {
    root.onclick = (e) => {
      const card = e.target.closest('.z-card'); if (!card) return;
      const entry = list.find(x => x.key === card.dataset.key); if (!entry) return;
      if (e.target.closest('[data-copy]')) return copy(entry.it.t);
      if (e.target.closest('a')) return;
      // الضغط في أي مكان من البطاقة يعدّ
      const n = Math.min(entry.it.c, (prog.c[entry.key] || 0) + 1);
      prog.c[entry.key] = n; save();
      const b = card.querySelector('[data-count]'), done = n >= entry.it.c;
      b.innerHTML = done ? icon('check') : arNum(entry.it.c - n); b.classList.toggle('done', done); card.classList.toggle('done', done);
      b.classList.remove('bump'); void b.offsetWidth; b.classList.add('bump');
      try { navigator.vibrate?.(done ? [30, 50, 30] : 12); } catch {}
      if (done) setTimeout(() => card.nextElementSibling?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 250);
      onStat?.();
    };
  }

  // ---------- باب معيّن ----------
  async function tileView(id) {
    const tile = TILES.find(t => t[0] === id);
    if (!tile) return tilesView();
    const [, name, ic, [c1, c2], cats] = tile;
    let list;
    if (id === 'maathur') list = PROPHETIC.map((d, i) => ({ it: { t: d.ar, r: d.src, c: 1 }, key: `maathur#${i}`, cat: name }));
    else if (id === 'qurani') {
      const [meta, uth] = await Promise.all([Q.meta(), Q.uthmani()]);
      list = QURAN_DUAS.map(([s, a1, a2], i) => { let t = ''; for (let a = a1; a <= a2; a++) t += `${uth[s - 1][a - 1]} ﴿${arNum(a)}﴾ `; return { it: { t: t.trim(), r: `سورة ${meta.surahs[s - 1].ar} ${a1 === a2 ? arNum(a1) : arNum(a1) + '–' + arNum(a2)}`, c: 1 }, key: `qurani#${i}`, cat: name, quran: true }; });
    } else if (cats === 'ALL') {
      view.innerHTML = `<div class="z-head" style="--c1:${c1};--c2:${c2}"><a class="btn sm" href="#azkar">${icon('back')}<span>الأبواب</span></a><h1>${esc(name)}</h1></div>
        <div class="z-index">${data.map(g => `<a class="z-ix" href="#azkar-cat:${encodeURIComponent(g.cat)}"><span>${esc(g.cat)}</span><small>${arNum(g.items.length)}</small></a>`).join('')}</div>`;
      return;
    } else list = itemsOf(tile);
    const stat = () => {
      const tot = list.reduce((a, x) => a + x.it.c, 0), d = list.reduce((a, x) => a + Math.min(x.it.c, prog.c[x.key] || 0), 0);
      $('#zStat').textContent = `${arNum(d)} / ${arNum(tot)}`; $('#zBar').style.width = (tot ? d / tot * 100 : 0) + '%';
    };
    view.innerHTML = `
    <div class="z-head" style="--c1:${c1};--c2:${c2}">
      <a class="btn sm" href="#azkar">${icon('back')}<span>الأبواب</span></a>
      <svg viewBox="0 0 64 64" aria-hidden="true">${I[ic]}</svg>
      <div><h1>${esc(name)}</h1><div class="z-prog"><div class="meter"><i id="zBar"></i></div><span id="zStat"></span></div></div>
      <button class="btn sm" id="zReset">${icon('reset')}<span>تصفير</span></button>
    </div>
    <div class="z-list" id="zList">${cards(list)}</div>`;
    if (id === 'qurani') $$('.z-card .txt', view).forEach(el => el.classList.add('quran'));
    bindCards($('#zList'), list, stat);
    $('#zReset').onclick = () => { list.forEach(({ key }) => delete prog.c[key]); save(); tileView(id); };
    stat();
  }
  function catView(c) {
    const g = byCat.get(c); if (!g) return tilesView();
    const list = g.items.map((it, i) => ({ it, key: `${c}#${i}`, cat: c }));
    view.innerHTML = `<div class="z-head" style="--c1:#5b6b73;--c2:#2d373c"><a class="btn sm" href="#azkar-all">${icon('back')}<span>الفهرس</span></a><div><h1>${esc(c)}</h1><div class="z-prog"><div class="meter"><i id="zBar"></i></div><span id="zStat"></span></div></div></div><div class="z-list" id="zList">${cards(list)}</div>`;
    const stat = () => { const tot = list.reduce((a, x) => a + x.it.c, 0), d = list.reduce((a, x) => a + Math.min(x.it.c, prog.c[x.key] || 0), 0); $('#zStat').textContent = `${arNum(d)} / ${arNum(tot)}`; $('#zBar').style.width = (tot ? d / tot * 100 : 0) + '%'; };
    bindCards($('#zList'), list, stat); stat();
  }

  // التوافق مع الروابط القديمة (#azkar-أذكار الصباح)
  const legacy = TILES.find(t => Array.isArray(t[4]) && t[4][0] === arg);
  if (!arg) tilesView();
  else if (arg.startsWith('cat:')) catView(decodeURIComponent(arg.slice(4)));
  else if (legacy) await tileView(legacy[0]);
  else await tileView(arg);
}
