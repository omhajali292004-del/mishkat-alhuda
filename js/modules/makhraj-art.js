// =====================================================================
//  لوحة المخارج: صورة تشريحية واقعية يتحرك فيها اللسان والشفتان والحنك الرخو.
//  الصورة ثابتة، والمتحرك يُرسم فوقها على canvas بتشويه شبكي (mesh warp)،
//  والتسميات وتيار الهواء طبقة SVG بالإحداثيات نفسها.
// =====================================================================
const W = 1232, H = 1098;
// سطح اللسان من تحت الطرف إلى الجذر، وقاعدته الثابتة (بإحداثيات الصورة)
const U = [[478, 580], [445, 544], [417, 502], [430, 484], [474, 461], [530, 446], [590, 441], [645, 450], [692, 476], [720, 518], [727, 558], [746, 584], [726, 652]];
const L = [[488, 594], [492, 607], [496, 620], [506, 634], [526, 648], [554, 658], [584, 664], [612, 670], [637, 674], [656, 676], [674, 676], [692, 674], [712, 668]];
const SPR = [380, 392, 400, 300];
// هيئة كل مخرج: موضعه المضيء، وإزاحات نقاط اللسان، وشكل الشفتين، وموضع التسمية
const POSE = {
  jawf: { at: [600, 420], d: { 4: [0, 4], 5: [0, 12], 6: [0, 14], 7: [0, 10] }, call: [880, 60], big: 1.9 },
  aqsa: { at: [775, 832], d: {}, call: [1046, 752] },
  wasat: { at: [808, 602], d: { 9: [14, 6], 10: [26, 2], 11: [36, 6], 12: [12, 0] }, call: [1046, 652] },
  adna: { at: [784, 500], d: { 7: [6, -14], 8: [18, -36], 9: [36, -44], 10: [28, -24], 11: [14, -8] }, call: [1046, 512] },
  qaf: { at: [728, 440], d: { 6: [4, -8], 7: [14, -30], 8: [26, -60], 9: [34, -66], 10: [18, -30] }, call: [890, 60] },
  kaf: { at: [684, 402], d: { 5: [0, -10], 6: [2, -30], 7: [8, -57], 8: [6, -66], 9: [6, -36], 10: [2, -10] }, call: [890, 60] },
  wast: { at: [552, 388], d: { 2: [0, 8], 3: [0, -4], 4: [0, -34], 5: [0, -56], 6: [0, -52], 7: [0, -30], 8: [0, -10] }, call: [890, 60] },
  dad: { at: [492, 408], d: { 2: [2, -34], 3: [8, -44], 4: [6, -46], 5: [0, -42], 6: [0, -30], 7: [0, -34], 8: [4, -36], 9: [4, -16] }, call: [890, 60] },
  lam: { at: [436, 418], d: { 0: [6, -10], 1: [12, -52], 2: [18, -80], 3: [26, -60], 4: [12, -26], 5: [0, -6] }, call: [152, 288] },
  nun: { at: [428, 424], d: { 0: [4, -10], 1: [8, -50], 2: [11, -75], 3: [20, -54], 4: [6, -20] }, call: [152, 288] },
  ra: { at: [452, 410], d: { 0: [10, -12], 1: [22, -58], 2: [36, -86], 3: [38, -68], 4: [20, -34], 5: [2, -8] }, call: [152, 288] },
  nit: { at: [408, 440], d: { 0: [2, -6], 1: [-2, -40], 2: [-7, -60], 3: [6, -44], 4: [4, -18] }, call: [152, 288] },
  asl: { at: [404, 490], d: { 1: [-4, -2], 2: [-9, -8], 3: [-8, -24], 4: [-8, -26], 5: [0, -10] }, call: [152, 288] },
  lith: { at: [376, 484], d: { 0: [-8, -10], 1: [-30, -22], 2: [-46, -17], 3: [-30, -12], 4: [-14, -8] }, call: [152, 288] },
  fa: { at: [350, 480], d: {}, lips: 'fa', call: [152, 288] },
  shafa: { at: [334, 490], d: {}, lips: 'closed', call: [152, 288] },
  khay: { at: [560, 244], d: {}, lips: 'closed', call: [140, 62], big: 1.6 },
};
const LIPS = { open: [0, 0, 0, 0], near: [0, 1, 0, -9], fa: [0, 0, 11, -25], closed: [0, 10, 0, -30], round: [-12, 5, -15, -19] };
const NASAL = new Set(['ن', 'م', 'غنة']), HAMS = new Set([...'فحثهشخصسكت', 'هـ']), ITBAQ = new Set(['ص', 'ض', 'ط', 'ظ']);

const ss = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const cr = (P, i, t) => { const n = P.length, a = P[Math.max(0, i - 1)], b = P[i], c = P[Math.min(n - 1, i + 1)], d = P[Math.min(n - 1, i + 2)]; return [0, 1].map(k => .5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t ** 3)); };
const NU = 48, NV = 5;
const sample = (P) => Array.from({ length: NU + 1 }, (_, j) => { const s = j / NU * (P.length - 1), i = Math.min(P.length - 2, Math.floor(s)); return cr(P, i, s - i); });
const Us = sample(U), Ls = sample(L);

function tri(g, img, s, d) {   // مثلث من الصورة إلى مثلث في اللوحة
  const [x0, y0, x1, y1, x2, y2] = s, [u0, v0, u1, v1, u2, v2] = d, D = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0); if (Math.abs(D) < 1e-6) return;
  const a = ((u1 - u0) * (y2 - y0) - (u2 - u0) * (y1 - y0)) / D, c = ((u2 - u0) * (x1 - x0) - (u1 - u0) * (x2 - x0)) / D, b = ((v1 - v0) * (y2 - y0) - (v2 - v0) * (y1 - y0)) / D, e = ((v2 - v0) * (x1 - x0) - (v1 - v0) * (x2 - x0)) / D;
  const mx = (u0 + u1 + u2) / 3, my = (v0 + v1 + v2) / 3, ex = (x, y) => { const l = Math.hypot(x - mx, y - my) || 1; return [x + (x - mx) / l * .9, y + (y - my) / l * .9]; };   // توسعة طفيفة تخفي الخطوط بين المثلثات
  g.save(); g.beginPath(); g.moveTo(...ex(u0, v0)); g.lineTo(...ex(u1, v1)); g.lineTo(...ex(u2, v2)); g.closePath(); g.clip(); g.setTransform(a, b, c, e, u0 - a * x0 - c * y0, v0 - b * x0 - e * y0); g.drawImage(img, 0, 0); g.restore();
}
function warp(g, img, x0, y0, x1, y1, n, m, f) {
  const P = []; for (let j = 0; j <= m; j++) for (let i = 0; i <= n; i++) { const x = x0 + (x1 - x0) * i / n, y = y0 + (y1 - y0) * j / m, [dx, dy] = f(x, y); P.push([x, y, x + dx, y + dy]); }
  for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) { const a = P[j * (n + 1) + i], b = P[j * (n + 1) + i + 1], c = P[(j + 1) * (n + 1) + i], d = P[(j + 1) * (n + 1) + i + 1]; for (const [p, q, r] of [[a, b, c], [b, d, c]]) tri(g, img, [p[0], p[1], q[0], q[1], r[0], r[1]], [p[2], p[3], q[2], q[3], r[2], r[3]]); }
}
const VEL = [[640, 372], [690, 380], [740, 405], [775, 450], [787, 482]];
const velD = (x, y) => { let m = 1e9; for (let i = 0; i < VEL.length - 1; i++) { const [a, b] = VEL[i], [c, d] = VEL[i + 1], t = Math.max(0, Math.min(1, ((x - a) * (c - a) + (y - b) * (d - b)) / ((c - a) ** 2 + (d - b) ** 2))); m = Math.min(m, Math.hypot(a + (c - a) * t - x, b + (d - b) * t - y)); } return m; };

const LABELS = [
  ['التجويف الأنفي', 145, 150, [262, 158, 387, 237]], ['الحنك الصلب', 806, 62, [716, 78, 551, 360]], ['الحنك الرخو', 926, 138, [830, 150, 689, 372]], ['اللهاة', 972, 282, [918, 292, 772, 428]],
  ['تيار الهواء', 132, 418, null], ['الشفتان', 160, 602, [236, 594, 318, 540]], ['البلعوم', 990, 528, [922, 528, 814, 556]], ['الحنجرة', 500, 846, [566, 838, 668, 800]], ['الأوتار الصوتية', 494, 932, [614, 920, 744, 842]], ['مجرى الهواء', 520, 1016, [626, 1004, 790, 930]],
];
export function artHTML() {
  return `<div class="mk-art"><canvas id="mkCv" width="${W}" height="${H}"></canvas>
  <svg class="mk-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="مقطع تشريحي جانبي للرأس يوضح مخرج الحرف وحركة اللسان والشفتين">
    <defs><radialGradient id="mkGlow"><stop offset="0" stop-color="#fffbe6"/><stop offset=".25" stop-color="#ffe08a" stop-opacity=".95"/><stop offset=".6" stop-color="#ffc13d" stop-opacity=".35"/><stop offset="1" stop-color="#ffb000" stop-opacity="0"/></radialGradient>
      <marker id="mkArr" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="3.4" markerHeight="3.4" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 L2.6,5 Z" fill="#8fe0ff"/></marker></defs>
    <path id="tjAir" class="mk-air" d=""/><path id="mkFlow" class="mk-flow" d=""/>
    <g id="tsParts" opacity=".55"></g><g id="tsParts2"></g>
    ${LABELS.map(([t, x, y, l], i) => `<g class="mk-lab" data-i="${i}" data-x="${x}" data-y="${y}">${l ? `<path d="M${l[0]},${l[1]} L${l[2]},${l[3]}"/><circle cx="${l[2]}" cy="${l[3]}" r="8"/>` : ''}<text x="${x}" y="${y + 12}">${t}</text></g>`).join('')}
    <text class="mk-tongue" x="600" y="585">اللسان</text>
    <circle id="tjSpot" class="mk-spot" r="58" fill="url(#mkGlow)"/><circle id="mkRing" class="mk-ring" r="38"/><circle id="tjDot" class="mk-dot" r="9"/>
    <g id="tsCall" class="mk-call"><path/><text class="t1"></text><text class="t2"></text></g>
  </svg>
  <div class="mk-inset"><canvas id="mkCords" width="264" height="264"></canvas><small>الأوتار الصوتية</small></div></div>`;
}
const smooth = (p) => { let d = `M${p[0]}`; for (let i = 0; i < p.length - 1; i++) { const a = p[i - 1] || p[i], b = p[i], c = p[i + 1], e = p[i + 2] || c; d += ` C${b[0] + (c[0] - a[0]) / 6},${b[1] + (c[1] - a[1]) / 6} ${c[0] - (e[0] - b[0]) / 6},${c[1] - (e[1] - b[1]) / 6} ${c}`; } return d; };
const LOW = [[850, 1092], [812, 930], [774, 834], [786, 716], [806, 610]], ORAL = [[786, 506], [740, 440], [680, 416], [606, 408], [530, 412], [466, 430], [414, 468], [368, 490], [326, 494]];
export function airOf(id, nasal) {
  if (nasal) return smooth([...LOW, [824, 510], [822, 410], [780, 344], [690, 330], [560, 326], [430, 322], [330, 318], [286, 346], [240, 420], [150, 480]]);
  const at = POSE[id].at, mouth = !['aqsa', 'wasat', 'jawf'].includes(id);
  const o = ORAL.filter(p => !mouth || Math.hypot(p[0] - at[0], p[1] - at[1]) > 46); if (mouth && id !== 'fa' && id !== 'shafa') { o.push([at[0], at[1] + 6]); o.sort((a, b) => b[0] - a[0]); }
  return smooth([...LOW, ...o, [240, 494], [90, 486]]);
}

export function mountArt(root) {
  const cv = root.querySelector('#mkCv'), g = cv.getContext('2d'), cc = root.querySelector('#mkCords').getContext('2d');
  const load = (f) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = new URL('../../assets/art/' + f, import.meta.url).href; });
  let head, tongue, cords, raf = 0, craf = 0, alive = true, speaking = false, hams = false, gap = 60;
  let cur = { d: U.map(() => [0, 0]), lips: [0, 0, 0, 0], vel: 1 }, tgt = cur;
  function draw() {
    if (!head) return; g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(head, 0, 0);
    const [ux, uy, lx, ly] = cur.lips;
    if (Math.abs(ux) + Math.abs(uy) + Math.abs(lx) + Math.abs(ly) > .3) warp(g, head, 262, 410, 396, 690, 9, 18, (x, y) => {
      const f = (1 - ss(358, 390, x)) * ss(262, 282, x), k = ss(474, 514, y), up = ss(410, 452, y), lo = 1 - ss(545, 690, y);
      return [(ux * (1 - k) * up + lx * k * lo) * f, (uy * (1 - k) * up + ly * k * lo) * f]; });
    if (cur.vel > .02) warp(g, head, 610, 318, 842, 516, 14, 12, (x, y) => { const w = ss(655, 787, x) * Math.exp(-((velD(x, y) / 40) ** 2)) * (1 - ss(808, 842, x)) * ss(318, 345, y) * (1 - ss(494, 516, y)) * cur.vel; return [32 * w, -36 * w]; });
    // اللسان
    const Ds = sample(cur.d), [sx, sy] = SPR, V = [];
    for (let j = 0; j <= NU; j++) for (let k = 0; k <= NV; k++) { const t = k / NV, x = Us[j][0] + (Ls[j][0] - Us[j][0]) * t, y = Us[j][1] + (Ls[j][1] - Us[j][1]) * t, w = (1 - t) ** 1.15; V.push([x - sx, y - sy, x + Ds[j][0] * w, y + Ds[j][1] * w]); }
    // الشبكة تتجاوز السطح قليلاً حتى تظهر حافته الناعمة كاملة
    for (let j = 0; j <= NU; j++) { const a = V[j * (NV + 1)], b = Ls[j], l = Math.hypot(a[0] + sx - b[0], a[1] + sy - b[1]) || 1, nx = (a[0] + sx - b[0]) / l * 3, ny = (a[1] + sy - b[1]) / l * 3; a[0] += nx; a[1] += ny; a[2] += nx; a[3] += ny; }
    for (let j = 0; j < NU; j++) for (let k = 0; k < NV; k++) { const a = V[j * (NV + 1) + k], b = V[(j + 1) * (NV + 1) + k], c = V[j * (NV + 1) + k + 1], d = V[(j + 1) * (NV + 1) + k + 1]; for (const [p, q, r] of [[a, b, c], [b, d, c]]) tri(g, tongue, [p[0], p[1], q[0], q[1], r[0], r[1]], [p[2], p[3], q[2], q[3], r[2], r[3]]); }
    root.querySelector('.mk-tongue')?.setAttribute('transform', `translate(${(cur.d[6][0] * .4).toFixed(1)} ${(cur.d[6][1] * .4).toFixed(1)})`);
  }
  function drawCords(w) {   // w: اتساع الفتحة 0..1
    if (!cords) return; const N = 264, c = 134, m = 40, k = 3 + (m * 2 - 3) * w; cc.clearRect(0, 0, N, N); cc.drawImage(cords, 0, 0, c - m, N, 0, 0, c - k / 2, N); cc.drawImage(cords, c + m, 0, N - c - m, N, c + k / 2, 0, N - c - k / 2, N); cc.drawImage(cords, c - m, 0, m * 2, N, c - k / 2, 0, k, N);
  }
  function cordLoop(now) { if (!alive) return; const open = hams ? 1 : speaking ? .16 + .14 * Math.sin(now / 22) : .3; gap += (open - gap) * (speaking ? .55 : .12); drawCords(gap); if (speaking || Math.abs(open - gap) > .01) craf = requestAnimationFrame(cordLoop); else craf = 0; }
  const kick = () => { if (!craf) craf = requestAnimationFrame(cordLoop); };
  function to(t) {
    tgt = t; cancelAnimationFrame(raf); const a = cur, t0 = performance.now(), D = matchMedia('(prefers-reduced-motion: reduce)').matches ? 1 : 480, mix = (x, y, k) => x + (y - x) * k;
    const step = (now) => { if (!alive) return; const k0 = Math.min(1, (now - t0) / D), k = k0 < .5 ? 4 * k0 ** 3 : 1 - (-2 * k0 + 2) ** 3 / 2; cur = { d: a.d.map((p, i) => [mix(p[0], t.d[i][0], k), mix(p[1], t.d[i][1], k)]), lips: a.lips.map((v, i) => mix(v, t.lips[i], k)), vel: mix(a.vel, t.vel, k) }; draw(); if (k0 < 1) raf = requestAnimationFrame(step); };
    raf = requestAnimationFrame(step);
  }
  Promise.all([load('head.webp'), load('tongue.webp'), load('cords.webp')]).then(([a, b, c]) => { if (!alive) return; head = a; tongue = b; cords = c; gap = .3; draw(); drawCords(gap); to(tgt); }).catch(() => { root.classList.add('mk-fail'); });
  return {
    pose(id, letter) {
      const p = POSE[id], d = U.map((_, i) => [...(p.d[i] || [0, 0])]), nasal = NASAL.has(letter);
      if (ITBAQ.has(letter) && id !== 'dad') [[6, -10], [7, -26], [8, -32], [9, -14]].forEach(([i, y]) => { d[i][1] += y; });
      if (letter === 'و') { d[7][1] -= 20; d[8][1] -= 26; } if (id === 'jawf' && letter === 'ي') { d[4][1] = -26; d[5][1] = -38; d[6][1] = -34; d[7][1] = -14; }
      const lips = letter === 'و' ? 'round' : p.lips || (id === 'asl' || id === 'lith' ? 'near' : 'open');
      hams = HAMS.has(letter); kick(); to({ d, lips: LIPS[lips], vel: nasal ? 0 : 1 }); return { ...p, nasal };
    },
    speak(on) { speaking = on; kick(); },
    destroy() { alive = false; cancelAnimationFrame(raf); cancelAnimationFrame(craf); },
  };
}
