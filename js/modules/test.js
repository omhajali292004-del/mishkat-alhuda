// =====================================================================
//  اختبار الحفظ التفاعلي بالصوت — يقرأ المستخدم بصوته عبر الميكروفون
//  فيتعرّف النظام على التلاوة ويطابقها كلمةً كلمة مع نص المصحف، وينبّه
//  عند التوقف أو الخطأ، وينتقل بين الأسئلة بسلاسة. طول السؤال ≈ نصف وجه.
// =====================================================================
import { Q, store, $, $$, esc, arNum, normAr, toast, clamp } from '../core/util.js';
import { t } from '../core/i18n.js';
import * as P from '../core/player.js';

import { SR, createReciter, tick, unlockAudio } from '../core/recite.js';
import { icon } from '../core/icons.js';

export async function mount(view) {
  const [meta, pages, pj, uth, simple] = await Promise.all([Q.meta(), Q.pages(), Q.pagejuz(), Q.uthmani(), Q.simple()]);
  const cfg = Object.assign({ jFrom: 30, jTo: 30, dir: 'fromNas', count: 5, hidden: true, autoNext: true }, store.get('testCfg', {}));
  // ترقية الإعداد القديم (عدد الأجزاء) إلى نطاق من جزء إلى جزء
  if (cfg.juz && !store.get('testCfg', {}).jFrom) { if (cfg.dir === 'fromNas') { cfg.jFrom = 31 - cfg.juz; cfg.jTo = 30; } else { cfg.jFrom = 1; cfg.jTo = cfg.juz; } delete cfg.juz; }
  let quiz = null, listening = false;

  // ---------- بناء الأسئلة: كل سؤال = آيات تبدأ في نصف صفحة ----------
  function halfSegments(pFrom, pTo) {
    const segs = [];
    for (let p = pFrom; p <= pTo; p++) {
      const first = new Map();
      pages[p - 1].l.forEach(([ln, ws]) => ws.forEach(w => { if (w[0] === 0) { const k = `${w[2]}:${w[3]}`; if (!first.has(k)) first.set(k, ln); } }));
      const starts = [...first.entries()].filter(([k]) => { const [s, a] = k.split(':').map(Number); return pj[s - 1][a - 1][0] === p; });
      for (const half of [0, 1]) {
        const keys = starts.filter(([, ln]) => half ? ln > 8 : ln <= 8).map(([k]) => k.split(':').map(Number));
        if (keys.length) segs.push({ page: p, half, keys });
      }
    }
    return segs;
  }
  function makeQuiz() {
    // النطاق: من الجزء jFrom إلى الجزء jTo (شاملاً)، بأي ترتيب أدخله المستخدم
    const j1 = Math.min(cfg.jFrom, cfg.jTo), j2 = Math.max(cfg.jFrom, cfg.jTo);
    const pFrom = meta.juz[j1 - 1][2];
    const pTo = j2 === 30 ? 604 : meta.juz[j2][2] - 1;
    let segs = halfSegments(pFrom, pTo);
    // اختيار موزّع على النطاق كله (طبقي) مع عشوائية داخل كل طبقة
    const n = clamp(cfg.count, 1, segs.length);
    const chosen = [];
    for (let i = 0; i < n; i++) {
      const a = Math.floor(i * segs.length / n), b = Math.floor((i + 1) * segs.length / n);
      chosen.push(segs[a + Math.floor(Math.random() * Math.max(1, b - a))]);
    }
    // الاتجاه: من البقرة = تصاعدياً مع ترتيب المصحف، ومن الناس = تنازلياً
    chosen.sort((a, b) => cfg.dir === 'fromNas' ? b.page - a.page || b.half - a.half : a.page - b.page || a.half - b.half);
    return chosen.map(seg => {
      // ضمان حدّ أدنى من الكلمات (للآيات القصيرة) — نكمل بالآيات التالية
      const keys = [...seg.keys];
      let words = keys.flatMap(([s, a]) => normAr(simple[s - 1][a - 1]).split(' '));
      while (words.length < 14) {
        let [s, a] = keys[keys.length - 1];
        if (a < meta.surahs[s - 1].ayahs) a++; else if (s < 114) { s++; a = 1; } else break;
        keys.push([s, a]); words = words.concat(normAr(simple[s - 1][a - 1]).split(' '));
      }
      const display = keys.flatMap(([s, a]) => uth[s - 1][a - 1].split(/\s+/).map(w => ({ w, s, a })));
      return { page: seg.page, half: seg.half, keys, words, display, ptr: 0, marks: [], errSet: new Set(), hints: 0, score: null };
    });
  }

  // ---------- الشاشات ----------
  function renderSetup() {
    view.innerHTML = `
    <div class="page-head"><h1>${esc(t('test'))}</h1><p>حدّد نطاق الحفظ واتجاهه وعدد الأسئلة، ثم اقرأ بصوتك؛ يتابع النظام تلاوتك كلمةً كلمة وينبّهك عند الخطأ أو التوقف. طول كل سؤال قرابة نصف وجه.</p></div>
    ${SR ? '' : `<div class="warn">متصفحك لا يدعم التعرّف على الكلام. استخدم Chrome أو Edge على الحاسوب أو Android للتقييم الآلي، أو تابع بوضع التسميع الذاتي (تسجيل صوتك ثم مقارنته بالنص).</div>`}
    <div class="grid two" style="margin-top:12px">
      <div class="card">
        <div class="field">نطاق الاختبار
          <div class="t-range"><label>من الجزء<select id="tFrom">${Array.from({ length: 30 }, (_, i) => `<option value="${i + 1}">${arNum(i + 1)}</option>`).join('')}</select></label>
          <label>إلى الجزء<select id="tTo">${Array.from({ length: 30 }, (_, i) => `<option value="${i + 1}">${arNum(i + 1)}</option>`).join('')}</select></label></div>
          <div class="chips small" id="tPre"><button class="chip" data-r="30-30">جزء عمّ</button><button class="chip" data-r="29-30">آخر جزأين</button><button class="chip" data-r="26-30">آخر خمسة</button><button class="chip" data-r="1-5">أول خمسة</button><button class="chip" data-r="10-20">من ١٠ إلى ٢٠</button><button class="chip" data-r="1-30">القرآن كاملاً</button></div>
          <b id="tJuzV" class="small"></b></div>
        <div class="field" style="margin-top:10px">اتجاه الحفظ
          <div class="chips"><button class="chip" data-dir="fromNas">من سورة الناس</button><button class="chip" data-dir="fromBaqara">من سورة البقرة</button></div></div>
        <label class="field" style="margin-top:10px">عدد الأسئلة<input type="number" id="tCount" min="1" max="50" value="${cfg.count}"></label>
        <label class="row small" style="margin-top:10px"><input type="checkbox" id="tHidden" ${cfg.hidden ? 'checked' : ''}> إخفاء النص حتى أتلوه (اختبار حقيقي)</label>
        <label class="row small"><input type="checkbox" id="tAuto" ${cfg.autoNext ? 'checked' : ''}> الانتقال التلقائي للسؤال التالي</label>
        <button class="btn primary" id="tGo" style="margin-top:12px;width:100%">${esc(t('start'))}</button>
      </div>
      <div class="card"><h3>كيف يعمل؟</h3><ol>
        <li>يظهر لك مطلع المقطع (أول كلمات الآية)، ويمكنك سماعه بصوت القارئ.</li>
        <li>اضغط زر الميكروفون واتلُ من حفظك بتؤدة وصوت واضح.</li>
        <li>تتلوّن الكلمات بالأخضر عند صحتها، وبالأحمر عند تجاوزها أو الخطأ فيها.</li>
        <li>إن توقفت أكثر من 5 ثوانٍ ظهر تنبيه بالكلمة التالية.</li>
        <li>في النهاية تحصل على تقرير بالدرجة ومواضع الضعف مع روابط مراجعتها في المصحف.</li></ol>
        <p class="small muted">التعرّف على التلاوة يعتمد على خدمة الكلام في متصفحك؛ قد لا يلتقط بعض أحكام التجويد، فالغرض ضبط الحفظ والترتيب لا الحكم على الأداء.</p></div>
    </div>`;
    $('#tFrom').value = cfg.jFrom; $('#tTo').value = cfg.jTo;
    const upd = () => {
      cfg.jFrom = +$('#tFrom').value; cfg.jTo = +$('#tTo').value;
      cfg.count = +$('#tCount').value || 5; cfg.hidden = $('#tHidden').checked; cfg.autoNext = $('#tAuto').checked;
      const j1 = Math.min(cfg.jFrom, cfg.jTo), j2 = Math.max(cfg.jFrom, cfg.jTo), n = j2 - j1 + 1;
      $('#tJuzV').textContent = `${n === 1 ? 'جزء واحد' : n === 2 ? 'جزآن' : arNum(n) + (n <= 10 ? ' أجزاء' : ' جزءاً')}: من الجزء ${arNum(j1)} إلى الجزء ${arNum(j2)} — ترتيب الأسئلة ${cfg.dir === 'fromNas' ? 'من آخر النطاق إلى أوله' : 'من أول النطاق إلى آخره'}`;
      $$('#tPre [data-r]').forEach(b => b.classList.toggle('on', b.dataset.r === `${j1}-${j2}`));
      $$('[data-dir]').forEach(b => b.classList.toggle('on', b.dataset.dir === cfg.dir));
      store.set('testCfg', cfg);
    };
    $$('[data-dir]').forEach(b => b.onclick = () => { cfg.dir = b.dataset.dir; upd(); });
    ['#tFrom', '#tTo', '#tCount', '#tHidden', '#tAuto'].forEach(s => { $(s).oninput = upd; $(s).onchange = upd; });
    $$('#tPre [data-r]').forEach(b => b.onclick = () => { const [a, z] = b.dataset.r.split('-'); $('#tFrom').value = a; $('#tTo').value = z; upd(); });
    upd();
    $('#tGo').onclick = () => { quiz = { qs: makeQuiz(), i: 0 }; renderQ(); };
  }

  let stallTimer = null, lastProgress = 0, recorder = null, chunks = [];
  function renderQ() {
    const q = quiz.qs[quiz.i];
    const [s0, a0] = q.keys[0];
    const sur = meta.surahs[s0 - 1];
    const lead = q.display.slice(0, Math.min(4, q.display.length)).map((d, i) => esc(d.w) + (i < 3 ? endOf(q, i) : '')).join(' ');
    view.innerHTML = `
    <div class="tq">
      <header class="tq-head">
        <div><div class="tq-kicker">السؤال ${arNum(quiz.i + 1)} من ${arNum(quiz.qs.length)}</div>
          <div class="tq-where">${esc(sur.ar)} • ${esc(t('page'))} ${arNum(q.page)} • ${q.half ? 'النصف الثاني' : 'النصف الأول'}</div></div>
        <div class="tq-stats"><span class="tq-pill ok" id="qScore"></span><span class="tq-pill" id="qErr"></span></div>
      </header>
      <div class="tq-dots" aria-hidden="true">${quiz.qs.map((_, i) => `<i class="${i < quiz.i ? 'done' : i === quiz.i ? 'now' : ''}"></i>`).join('')}</div>
      <section class="tq-prompt">
        <div class="tq-label">ابدأ من قوله تعالى</div>
        <div class="tq-lead quran">${lead} …</div>
        <button class="btn sm ghost" id="qHear">${icon('play')}<span>اسمع المطلع</span></button>
      </section>
      <section class="tq-mic">
        <button class="mic-btn" id="qMic" aria-label="ابدأ أو أوقف الاستماع"><svg viewBox="0 0 24 24" width="38" height="38" aria-hidden="true"><path fill="currentColor" d="M12 15a3.5 3.5 0 0 0 3.5-3.5v-6a3.5 3.5 0 1 0-7 0v6A3.5 3.5 0 0 0 12 15Zm6-3.5a.9.9 0 1 0-1.8 0 4.2 4.2 0 0 1-8.4 0 .9.9 0 1 0-1.8 0 6 6 0 0 0 5.1 5.93V20H8.6a.9.9 0 1 0 0 1.8h6.8a.9.9 0 1 0 0-1.8h-2.5v-2.57A6 6 0 0 0 18 11.5Z"/></svg></button>
        <span class="tq-state" id="qState">${SR ? 'اضغط وابدأ التلاوة' : 'اضغط للتسجيل (تسميع ذاتي)'}</span>
      </section>
      <div class="tq-hint" id="qHint" hidden></div>
      <section class="tq-paper"><div class="recite" id="qText"></div></section>
      <div class="tq-legend small"><span><i class="lg ok"></i>صحيحة</span><span><i class="lg bad"></i>خطأ أو تجاوز</span><span><i class="lg cur"></i>موضعك الآن</span></div>
      <footer class="tq-actions">
        <button class="btn" id="qReveal">إظهار النص</button>
        <button class="btn" id="qSkip">تخطَّ</button>
        <span class="spacer"></span>
        <button class="btn primary" id="qNext"><span>${quiz.i < quiz.qs.length - 1 ? t('next') : 'النتيجة'}</span>${icon('next')}</button>
      </footer>
      <div id="qSelf" class="row" style="margin-top:10px" hidden>
        <span class="muted small">قيّم تسميعك:</span><button class="btn sm" data-self="1">أتقنت</button><button class="btn sm" data-self="0.7">أخطاء يسيرة</button><button class="btn sm" data-self="0.3">لم أحفظ جيداً</button>
      </div>
      <audio id="qRec" controls hidden style="width:100%;margin-top:10px"></audio>
    </div>`;
    paint(q);
    $('#qHear').onclick = () => P.playRange(s0, a0, a0);
    $('#qMic').onclick = () => listening ? stopListen() : startListen(q);
    $('#qReveal').onclick = () => { q.revealed = true; paint(q); if (!SR) $('#qSelf').hidden = false; };
    $('#qSkip').onclick = () => { q.score = 0; q.err = q.display.length - q.marks.filter(x => x === 1).length; q.done = true; next(); };
    $('#qNext').onclick = () => { finishQ(q); next(); };
    $$('[data-self]').forEach(b => b.onclick = () => { q.score = +b.dataset.self; q.err = b.dataset.self === '1' ? 0 : b.dataset.self === '0.7' ? 2 : 5; q.done = true; next(); });
  }

  // فاصل الآية برقمها بعد آخر كلمة منها، وعنوان السورة عند الانتقال إلى سورة جديدة
  const lastOf = (q, i) => { const d = q.display[i], n = q.display[i + 1]; return !n || n.a !== d.a || n.s !== d.s; };
  const endOf = (q, i) => lastOf(q, i) ? ` <span class="aya-end" aria-label="نهاية الآية ${arNum(q.display[i].a)}">${arNum(q.display[i].a)}</span>` : '';
  const headOf = (q, i) => { const d = q.display[i]; return i && d.s !== q.display[i - 1].s ? `<span class="aya-sura">سورة ${esc(meta.surahs[d.s - 1].ar)}</span>` : ''; };
  function paint(q) {
    $('#qText').innerHTML = q.display.map((d, i) => {
      const m = q.marks[i];
      const cls = m === 1 ? 'ok' : m === -1 ? 'bad' : (cfg.hidden && !q.revealed && i >= 4 ? 'hidden' : '');
      return `<span class="w ${cls} ${i === q.ptr && listening ? 'cur' : ''}">${esc(d.w)}</span>${endOf(q, i)}`.replace(/^/, () => headOf(q, i));
    }).join(' ');
    const ok = q.marks.filter(x => x === 1).length;
    $('#qScore').textContent = `صحيح ${arNum(ok)} / ${arNum(q.display.length)}`;
    const err = mistakesOf(q);
    const e = $('#qErr'); e.textContent = `الأخطاء ${arNum(err)}`; e.classList.toggle('bad', err > 0);
  }
  const mistakesOf = (q) => (q.errSet?.size || 0) + (q.hints || 0);

  async function startListen(q) {
    unlockAudio();
    q.errSet = q.errSet || new Set(); q.hints = q.hints || 0;
    if (!SR) {
      // وضع التسميع الذاتي: تسجيل للاستماع ثم التقييم
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        recorder = new MediaRecorder(stream); chunks = [];
        recorder.ondataavailable = e => chunks.push(e.data);
        recorder.onstop = () => { stream.getTracks().forEach(t => t.stop()); const a = $('#qRec'); if (a) { a.src = URL.createObjectURL(new Blob(chunks)); a.hidden = false; } };
        recorder.start();
      } catch { return toast('لا يمكن الوصول إلى الميكروفون'); }
      listening = true; $('#qMic').classList.add('rec'); $('#qState').textContent = 'أسجّل… اتلُ الآن';
      return;
    }
    // ملاحظة: لا نفتح getUserMedia مع التعرّف الصوتي؛ فعلى أندرويد يستحوذ المسجّل على الميكروفون فلا يصل للتعرّف أي صوت.
    // مستمع واحد لكل سؤال يبقى عبر الإيقاف والاستئناف، فلا تُفقد الكلمات المقروءة قبل التوقف (كان ذلك يجعل ما بعد الاستئناف يُطابَق من أول السؤال فتُتجاهل كلمات صحيحة).
    if (!q.rec) q.rec = createReciter(q.display.map(d => d.w), {
      onNewError: (i) => { q.errSet.add(i); tick(); },
      onUpdate: ({ marks, ptr }) => {
        if (ptr > q.ptr) { lastProgress = Date.now(); $('#qHint').hidden = true; }
        q.marks = marks; q.ptr = Math.max(q.ptr, ptr); paint(q);
      },
      onDone: () => { listening = false; clearInterval(stallTimer); finishQ(q); paint(q); $('#qMic')?.classList.remove('rec'); $('#qState') && ($('#qState').textContent = 'أحسنت — اكتمل المقطع'); if (cfg.autoNext) setTimeout(next, 1800); },
      onState: (on, msg) => { if (msg && !on && /اسمح|اتصال/.test(msg)) toast(msg); },
    });
    listening = true;
    $('#qMic').classList.add('rec'); $('#qState').textContent = 'أستمع… اتلُ الآن';
    q.rec.start();
    lastProgress = Date.now();
    clearInterval(stallTimer);
    stallTimer = setInterval(() => {
      if (!listening) return;
      if (Date.now() - lastProgress > 5000 && q.ptr < q.display.length) {
        const h = $('#qHint'); h.hidden = false;
        h.innerHTML = `الكلمة التالية: <b class="quran">${esc(q.display[q.ptr].w)}</b> <span class="muted small">(تُحسب تنبيهاً)</span>`;
        q.hints++; tick(); paint(q); lastProgress = Date.now();
      }
    }, 1000);
  }
  function stopListen() {
    const was = listening;
    listening = false; clearInterval(stallTimer);
    try { quiz?.qs[quiz.i]?.rec?.stop(); } catch {}
    try { recorder?.state === 'recording' && recorder.stop(); } catch {}
    const mic = $('#qMic'); if (mic) { mic.classList.remove('rec'); $('#qState').textContent = SR ? 'توقف الاستماع — اضغط للمتابعة' : 'انتهى التسجيل — أظهر النص وقيّم نفسك'; }
    if (!SR && was) $('#qSelf').hidden = false;
  }
  function finishQ(q) {
    if (!SR) { q.done = true; return; }
    const total = q.display.length;
    const ok = q.marks.filter(x => x === 1).length;
    q.err = mistakesOf(q);
    // الدرجة: نسبة الكلمات الصحيحة، ويُخصم نصف كلمة عن كل تنبيه مساعدة
    q.score = Math.max(0, Math.min(1, (ok - (q.hints || 0) * 0.5) / total));
    q.done = true;
  }
  function next() {
    stopListen(); P.stop();
    const q = quiz.qs[quiz.i];
    if (!q.done) finishQ(q);
    if (quiz.i < quiz.qs.length - 1) { quiz.i++; renderQ(); } else renderResult();
  }
  function renderResult() {
    const qs = quiz.qs;
    const avg = qs.reduce((a, q) => a + (q.score || 0), 0) / qs.length;
    const final = Math.round(avg * 100);
    const errs = qs.reduce((a, q) => a + (q.err ?? mistakesOf(q)), 0);
    const grade = final >= 95 ? 'ممتاز — ما شاء الله تبارك الله' : final >= 85 ? 'جيد جداً' : final >= 70 ? 'جيد' : 'يحتاج إلى مراجعة';
    const hist = store.get('testHist', []); hist.unshift({ at: Date.now(), avg, errs, n: qs.length, range: [cfg.jFrom, cfg.jTo], dir: cfg.dir }); store.set('testHist', hist.slice(0, 30));
    view.innerHTML = `
    <div class="page-head"><h1>${esc(t('score'))}</h1><p>${esc(grade)}</p></div>
    <div class="grid">
      <div class="card result-big"><div class="muted">الدرجة النهائية</div><div class="stat-big">${arNum(final)} <small>/ ١٠٠</small></div><div class="meter"><i style="width:${final}%"></i></div></div>
      <div class="card result-big"><div class="muted">عدد الأخطاء</div><div class="stat-big ${errs ? 'bad-num' : ''}">${arNum(errs)}</div><div class="muted small">كلمات متجاوزة أو مبدلة + تنبيهات المساعدة</div></div>
      <div class="card result-big"><div class="muted">${esc(t('questions'))}</div><div class="stat-big">${arNum(qs.length)}</div></div>
    </div>
    <div class="scroll card" style="margin-top:14px"><table><thead><tr><th>#</th><th>الموضع</th><th>الدرجة</th><th>الأخطاء</th><th>الكلمات الخاطئة</th><th></th></tr></thead><tbody>
    ${qs.map((q, i) => { const [s, a] = q.keys[0]; const wrong = [...(q.errSet || [])].sort((x, y) => x - y).map(j => q.display[j]?.w).filter(Boolean);
      return `<tr><td>${arNum(i + 1)}</td><td>${esc(meta.surahs[s - 1].ar)} ${arNum(a)} — ص ${arNum(q.page)}</td><td>${arNum(Math.round((q.score || 0) * 100))}</td><td>${arNum(q.err ?? mistakesOf(q))}</td><td class="quran" style="font-size:18px">${esc(wrong.join('، ')) || '—'}</td><td><a class="btn sm" href="#mushaf-${s}:${a}">راجع</a></td></tr>`; }).join('')}
    </tbody></table></div>
    <div class="row" style="margin-top:14px"><button class="btn primary" id="rAgain">اختبار جديد</button><button class="btn" id="rSame">إعادة نفس الأسئلة</button></div>`;
    $('#rAgain').onclick = renderSetup;
    $('#rSame').onclick = () => { quiz.qs.forEach(q => Object.assign(q, { ptr: 0, marks: [], errSet: new Set(), hints: 0, err: 0, score: null, revealed: false, done: false, rec: null })); quiz.i = 0; renderQ(); };
  }

  renderSetup();
  return () => { stopListen(); };
}
