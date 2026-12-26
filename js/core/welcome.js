// =====================================================================
//  أول دخول: اللون، ثم الخط، ثم القارئ. بلا اسم ولا بريد ولا أي معلومة عن المستخدم.
// =====================================================================
import { store, $, $$, esc } from './util.js';
import { icon } from './icons.js';
import { reciters, currentReciter, setReciter } from './player.js';

export const needWelcome = () => !store.get('welcome');
export function welcome({ settings, commit, themes, themeName, fonts, needFont, langs, setLanguage }) {
  return new Promise((done) => {
    const el = document.createElement('div'); el.className = 'wl'; let i = store.get('wlAt', 0); store.del('wlAt');
    const TH = themes.filter(x => x[1]), W = [
      ['اختر لغتك', () => `<div class="wl-l">${langs.map(l => `<button type="button" data-lg="${l.code}" class="${settings.lang === l.code ? 'on' : ''}"><span class="ntr" dir="${l.dir}"><b>${l.name}</b></span>${icon('check')}</button>`).join('')}</div>`],
      ['اختر لونك المفضل', () => `<div class="wl-g">${TH.map(([id, p, b]) => `<button type="button" data-th="${id}" class="${settings.theme === id ? 'on' : ''}"><i style="background:linear-gradient(135deg, ${p} 50%, ${b} 50%)"></i><span>${esc(themeName(id))}</span></button>`).join('')}</div>`],
      ['اختر الخط', () => `<div class="wl-l">${fonts.map(([f, n]) => `<button type="button" data-ft="${esc(f)}" class="${settings.uiFont === f ? 'on' : ''}" style="font-family:'${f}', system-ui"><span><b>الحمد لله رب العالمين</b><small>${esc(n)}</small></span>${icon('check')}</button>`).join('')}</div><p class="wl-n">صفحات المصحف تبقى بخط مصحف المدينة.</p>`],
      ['اختر القارئ', () => `<div class="wl-l">${reciters.map(r => `<button type="button" data-rc="${r.id}" class="${currentReciter() === r.id ? 'on' : ''}"><span><b>${esc(r.name)}</b></span>${icon('check')}</button>`).join('')}</div>`],
    ];
    const end = () => { store.set('welcome', 1); el.remove(); document.body.classList.remove('wl-on'); done(); };
    const draw = () => {
      if (i === 2) fonts.forEach(([f]) => needFont(f));
      el.innerHTML = `<div class="wl-c" role="dialog" aria-modal="true" aria-label="إعداد أول مرة"><header><div class="wl-d" aria-hidden="true">${W.map((_, k) => `<i class="${k === i ? 'on' : ''}"></i>`).join('')}</div><h2>${W[i][0]}</h2>${i ? '' : '<p>وتستطيع تغييره لاحقاً من الإعدادات.</p>'}</header><div class="wl-s">${W[i][1]()}</div><footer><button type="button" class="btn" data-k="${i ? 'back' : 'skip'}">${i ? 'السابق' : 'تخطي'}</button><button type="button" class="btn primary" data-k="next">${i === W.length - 1 ? 'ابدأ' : 'التالي'}</button></footer></div>`;
    };
    const mark = (b) => $$('.on', $('.wl-s', el)).forEach(x => x.classList.remove('on')) || b.classList.add('on');
    el.onclick = (e) => {
      const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
      if (d.lg) { if (d.lg !== settings.lang) { store.set('wlAt', 1); setLanguage(d.lg); } }
      else if (d.th) { settings.theme = d.th; commit(); mark(b); } else if (d.ft) { settings.uiFont = d.ft; commit(); mark(b); } else if (d.rc) { setReciter(d.rc); mark(b); }
      else if (d.k === 'skip') end(); else if (d.k === 'back') { i--; draw(); } else if (d.k === 'next') { if (++i >= W.length) end(); else draw(); }
    };
    draw(); document.body.append(el); document.body.classList.add('wl-on');
  });
}
