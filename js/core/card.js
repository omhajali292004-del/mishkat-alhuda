// =====================================================================
//  بطاقات المشاركة: آية أو حديث أو حكاية على صورة جاهزة للواتساب والحالة.
//  أربعة تصاميم ومقاسان، تُرسم على الجهاز نفسه فتعمل دون إنترنت.
// =====================================================================
import { $, $$, esc, store, modal, copy, toast } from './util.js';
import { icon } from './icons.js';
import { giveFile } from './files.js';

const T = Math.PI * 2;
const star = (g, x, y, r, k = .72) => { g.beginPath(); for (let i = 0; i < 16; i++) { const a = i * T / 16 - Math.PI / 2, q = i % 2 ? r * k : r; g[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * q, y + Math.sin(a) * q); } g.closePath(); };
const rnd = (s) => () => (s = s * 16807 % 2147483647) / 2147483647;
const lin = (g, x0, y0, x1, y1, st) => { const q = g.createLinearGradient(x0, y0, x1, y1); st.forEach(([p, c]) => q.addColorStop(p, c)); return q; };
const gold = (g, y0, y1) => lin(g, 0, y0, 0, y1, [[0, '#fff1c4'], [.45, '#e2bd69'], [.8, '#a97e2c'], [1, '#e9cb84']]);
function weave(g, W, H, col, s = 108) { g.save(); g.strokeStyle = col; g.lineWidth = 1.6; for (let y = 0; y < H + s; y += s) for (let x = 0; x < W + s; x += s) { star(g, x, y, s * .5, .78); g.stroke(); g.beginPath(); g.arc(x, y, s * .14, 0, T); g.stroke(); } g.restore(); }
// قوس محراب مدبّب
function mihrab(g, x, y, w, h) { const r = w / 2; g.beginPath(); g.moveTo(x, y + h); g.lineTo(x, y + r * 1.05); g.bezierCurveTo(x, y + r * .42, x + r * .55, y + r * .22, x + r, y); g.bezierCurveTo(x + w - r * .55, y + r * .22, x + w, y + r * .42, x + w, y + r * 1.05); g.lineTo(x + w, y + h); g.closePath(); }
function hizam(g, y, W, h) { g.save(); g.strokeStyle = '#d9b566'; g.fillStyle = '#d9b566'; g.lineWidth = 2.4; g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.moveTo(0, y + h); g.lineTo(W, y + h); g.stroke(); const s = h * 1.5; for (let x = s / 2; x < W; x += s) { g.beginPath(); g.moveTo(x, y + h * .18); g.lineTo(x + h * .3, y + h / 2); g.lineTo(x, y + h * .82); g.lineTo(x - h * .3, y + h / 2); g.closePath(); g.stroke(); g.beginPath(); g.arc(x, y + h / 2, 3.4, 0, T); g.fill(); g.beginPath(); g.arc(x + s / 2, y + h / 2, 3, 0, T); g.fill(); } g.restore(); }

const SK = {
  kiswah: { n: 'الكسوة', ink: '#fbf6e6', src: '#e2bd69', br: '#cfc7b0', bg(g, W, H) { g.fillStyle = '#0b0d0c'; g.fillRect(0, 0, W, H); weave(g, W, H, 'rgba(255,255,255,.055)'); hizam(g, H * .075, W, 62); hizam(g, H * .925 - 62, W, 62); } },
  night: { n: 'ليل مكة', ink: '#ffffff', src: '#f3dc9c', br: '#b9cbe4', bg(g, W, H) {
    g.fillStyle = lin(g, 0, 0, 0, H, [[0, '#070d1c'], [.55, '#142c4d'], [1, '#3a4a63']]); g.fillRect(0, 0, W, H); const r = rnd(11); for (let i = 0; i < 190; i++) { g.globalAlpha = .15 + r() * .8; g.fillStyle = '#fff'; g.beginPath(); g.arc(r() * W, r() * H * .75, .7 + r() * 2.1, 0, T); g.fill(); } g.globalAlpha = 1;
    g.save(); g.shadowColor = '#ffe9ae'; g.shadowBlur = 60; g.fillStyle = '#fdf3d0'; g.beginPath(); g.arc(W * .82, H * .115, 54, 0, T); g.fill(); g.restore(); g.fillStyle = '#101f39'; g.beginPath(); g.arc(W * .82 - 24, H * .115 - 12, 46, 0, T); g.fill();
    const B = H, c = '#081020'; g.fillStyle = c; const min = (x, w, h) => { g.fillRect(x - w / 2, B - h, w, h); g.fillRect(x - w * .85, B - h * .62, w * 1.7, 12); g.fillRect(x - w * .8, B - h * .86, w * 1.6, 10); g.beginPath(); g.moveTo(x - w * .5, B - h); g.quadraticCurveTo(x - w * .5, B - h - w * 1.1, x, B - h - w * 1.9); g.quadraticCurveTo(x + w * .5, B - h - w * 1.1, x + w * .5, B - h); g.fill(); g.fillRect(x - 1.5, B - h - w * 2.7, 3, w); };
    min(W * .08, 26, 235); min(W * .2, 22, 185); min(W * .8, 22, 185); min(W * .92, 26, 235); g.fillRect(0, B - 66, W, 66); for (let x = 0; x < W; x += 54) { g.beginPath(); g.arc(x + 27, B - 66, 24, Math.PI, 0); g.fill(); } } },
  paper: { n: 'ورق المصحف', ink: '#1c1a14', src: '#8a6420', br: '#7a6a48', bg(g, W, H) { g.fillStyle = '#fbf5e4'; g.fillRect(0, 0, W, H); weave(g, W, H, 'rgba(168,127,47,.10)'); g.strokeStyle = '#b28a3a'; g.lineWidth = 5; g.strokeRect(40, 40, W - 80, H - 80); g.lineWidth = 1.6; g.strokeRect(56, 56, W - 112, H - 112); for (const [x, y] of [[40, 40], [W - 40, 40], [40, H - 40], [W - 40, H - 40]]) { g.fillStyle = '#fbf5e4'; star(g, x, y, 46); g.fill(); g.strokeStyle = '#b28a3a'; g.lineWidth = 3; g.stroke(); g.fillStyle = '#1f5b46'; star(g, x, y, 22); g.fill(); } } },
  rawda: { n: 'الروضة', ink: '#fffdf4', src: '#f7e2a4', br: '#d5e6da', bg(g, W, H) { g.fillStyle = '#0b3a2c'; g.fillRect(0, 0, W, H); weave(g, W, H, 'rgba(255,255,255,.07)'); g.save(); mihrab(g, 78, H * .055, W - 156, H * .89); g.fillStyle = lin(g, 0, 0, 0, H, [[0, '#1d6b51'], [1, '#0c4433']]); g.fill(); g.strokeStyle = gold(g, 0, H); g.lineWidth = 7; g.stroke(); mihrab(g, 98, H * .055 + 26, W - 196, H * .89 - 46); g.lineWidth = 1.8; g.stroke(); g.restore(); } },
};
const wrap = (g, text, w) => { const L = []; for (const para of text.split('\n')) { let c = ''; for (const x of para.split(/\s+/)) { const k = c ? c + ' ' + x : x; if (c && g.measureText(k).width > w) { L.push(c); c = x; } else c = k; } if (c) L.push(c); } return L; };

export async function draw(cv, { text, src, quran, title }, { skin = 'kiswah', tall = false } = {}) {
  const W = 1080, H = tall ? 1920 : 1080, S = SK[skin] || SK.kiswah, g = cv.getContext('2d'); cv.width = W; cv.height = H; const body = quran ? "'Amiri Quran','Amiri',serif" : "'Amiri',serif";
  await Promise.all([document.fonts.load(`40px ${quran ? "'Amiri Quran'" : "'Amiri'"}`, 'ا'), document.fonts.load("60px 'Mishkat Thuluth'", 'ا'), document.fonts.load("700 30px 'Tajawal'", 'ا')]).catch(() => {});
  S.bg(g, W, H); g.direction = 'rtl'; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
  const top = tall ? H * .2 : skin === 'rawda' ? 205 : 170, bot = H - (tall ? H * .2 : skin === 'night' ? 285 : skin === 'kiswah' ? 330 : 215), w = W - (skin === 'rawda' ? 290 : 220); let y0 = top;
  if (title) { g.fillStyle = S.src; g.font = "66px 'Mishkat Thuluth','Amiri',serif"; g.fillText(title, W / 2, top + 40, w); y0 += 100; }
  let f = tall ? 78 : 70, L; const lh = quran ? 2.05 : 1.72; do { f -= 2; g.font = `${f}px ${body}`; L = wrap(g, text, w); } while (L.length * f * lh > bot - y0 && f > 25);
  const h = L.length * f * lh; let y = y0 + (bot - y0 - h) / 2 + f * (quran ? 1.3 : 1.12); g.fillStyle = S.ink; for (const l of L) { g.fillText(l, W / 2, y); y += f * lh; }
  g.strokeStyle = S.src; g.globalAlpha = .7; g.lineWidth = 2; g.beginPath(); g.moveTo(W / 2 - 120, bot + 26); g.lineTo(W / 2 - 22, bot + 26); g.moveTo(W / 2 + 22, bot + 26); g.lineTo(W / 2 + 120, bot + 26); g.stroke(); g.fillStyle = S.src; star(g, W / 2, bot + 26, 10); g.fill(); g.globalAlpha = 1;
  g.font = "700 33px 'Tajawal',sans-serif"; g.fillText(src, W / 2, bot + 78, w); g.fillStyle = S.br; g.font = "36px 'Mishkat Thuluth','Amiri',serif"; g.fillText('مشكاة الهدى', W / 2, bot + 128);
}

export async function shareCard(o) {
  const st = Object.assign({ skin: 'kiswah', tall: false }, store.get('card', {})), m = modal('بطاقة مشاركة', `<div class="cd-pv"><canvas id="cdC"></canvas></div><div class="cd-sk">${Object.entries(SK).map(([k, v]) => `<button data-k="${k}"><canvas width="96" height="96"></canvas><small>${v.n}</small></button>`).join('')}</div>
    <div class="seg" id="cdT"><button data-t="0">مربّع</button><button data-t="1">حالة</button></div><div class="cd-act"><button class="btn primary" id="cdS">${icon('share')}<span>شارك الصورة</span></button><button class="btn" id="cdD" aria-label="حفظ الصورة">${icon('download')}</button><button class="btn" id="cdX" aria-label="نسخ النص">${icon('quote')}</button></div>`);
  m.el.classList.add('cd-w'); const cv = $('#cdC', m.el); let blob = null;
  const paint = async () => { $$('[data-k]', m.el).forEach(b => b.classList.toggle('on', b.dataset.k === st.skin)); $$('#cdT button', m.el).forEach(b => b.classList.toggle('on', !!+b.dataset.t === st.tall)); store.set('card', st); await draw(cv, o, st); blob = await new Promise(r => cv.toBlob(r, 'image/jpeg', .93)); };
  await paint(); for (const b of $$('.cd-sk [data-k]', m.el)) { const c = document.createElement('canvas'); c.width = c.height = 1080; SK[b.dataset.k].bg(c.getContext('2d'), 1080, 1080); b.querySelector('canvas').getContext('2d').drawImage(c, 0, 0, 96, 96); }
  $('.cd-sk', m.el).onclick = (e) => { const b = e.target.closest('[data-k]'); if (b) { st.skin = b.dataset.k; paint(); } }; $('#cdT', m.el).onclick = (e) => { const b = e.target.closest('[data-t]'); if (b) { st.tall = !!+b.dataset.t; paint(); } };
  const save = async () => { if (await giveFile(blob, 'mishkat-card.jpg', { image: true }) === 'saved') toast('حُفظت الصورة'); };
  $('#cdD', m.el).onclick = save; $('#cdX', m.el).onclick = () => copy(`${o.title ? o.title + '\n\n' : ''}${o.text}\n— ${o.src}`);
  $('#cdS', m.el).onclick = async () => { const f = new File([blob], 'mishkat-card.jpg', { type: 'image/jpeg' }); if (navigator.canShare?.({ files: [f] })) { try { await navigator.share({ files: [f] }); } catch {} } else if (await giveFile(blob, 'mishkat-card.jpg', { image: true }) === 'saved') toast('حُفظت الصورة، فأرسلها من الاستوديو'); };
}
