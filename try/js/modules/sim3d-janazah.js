// =====================================================================
//  محاكاة صلاة الجنازة: إمام وثلاثة صفوف في مسجد، والجنازة أمامهم على نعشها.
//  أربع تكبيرات قياماً بلا ركوع ولا سجود، ثم التسليم.
// =====================================================================
import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { Human, track } from './sim3d-human.js';

const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp = THREE.MathUtils.clamp;
const mirV = (v) => [-v[0], v[1], v[2]], mir = (h) => { const o = { ...h }; for (const k of ['c', 'w', 'f', 'p', 'e']) if (o[k]) o[k] = mirV(o[k]); return o; };

// ---------- الوضعيات ----------
const LR = { a: [.105, .075, .0], f: [.12, 0, -1], k: [.08, 0, -1] }, LL = { a: [-.105, .075, .0], f: [-.12, 0, -1], k: [-.08, 0, -1] };
const DOWN = { w: [.285, .905, -.04], f: [-.02, -1, -.10], p: [-1, .02, -.18], s: 'rest', e: [.9, -.3, .8] };
const Lq = { c: [.026, 1.226, -.226], f: [1, -.14, -.05], p: [-.06, -.02, 1], s: 'soft', e: [-.75, -1, .30] };
const Rq = { c: [-.046, 1.258, -.264], f: [-1, -.02, .06], p: [.10, -.04, 1], s: 'wrap', e: [.75, -1, .30] };
const UPR = { c: [.250, 1.520, -.165], f: [-.03, 1, -.06], p: [-.05, .04, -1], s: 'flat', e: [.95, -1, .15] };
const BASE = { hips: [0, .99, .02], hipsR: [0, 0, 0], spine: [0, 0, 0], neck: [-.10, 0, 0], legR: LR, legL: LL, R: DOWN, L: mir(DOWN), first: 'L' };
const QABD = { neck: [-.30, 0, 0], R: Rq, L: Lq }, TAK = { neck: [-.10, 0, 0], R: UPR, L: mir(UPR) };
const takbir = (from) => [[0, { ...BASE, ...from }], [.5, from], [1.35, TAK], [1.75, TAK], [2.75, QABD]];
const KEYS = {
  place: [[0, BASE], [9, { ...BASE, neck: [-.16, 0, 0] }]],
  t1: takbir({ neck: [-.14, 0, 0], R: DOWN, L: mir(DOWN) }), t2: takbir(QABD), t3: takbir(QABD), t4: takbir(QABD),
  salam: [[0, { ...BASE, ...QABD }], [.7, QABD], [1.7, { neck: [-.10, -1.12, 0] }], [3.6, { neck: [-.10, -1.12, 0] }], [4.7, { neck: [-.16, 0, 0], R: DOWN, L: mir(DOWN) }]],
  after: [[0, BASE], [9, { ...BASE, neck: [-.18, 0, 0] }]],
};
const SALAT = 'اللَّهُمَّ صَلِّ عَلَى مُحَمَّدٍ وَعَلَى آلِ مُحَمَّدٍ، كَمَا صَلَّيْتَ عَلَى إِبْرَاهِيمَ وَعَلَى آلِ إِبْرَاهِيمَ، إِنَّكَ حَمِيدٌ مَجِيدٌ، اللَّهُمَّ بَارِكْ عَلَى مُحَمَّدٍ وَعَلَى آلِ مُحَمَّدٍ، كَمَا بَارَكْتَ عَلَى إِبْرَاهِيمَ وَعَلَى آلِ إِبْرَاهِيمَ، إِنَّكَ حَمِيدٌ مَجِيدٌ';
const DUA = 'اللَّهُمَّ اغْفِرْ لَهُ وَارْحَمْهُ، وَعَافِهِ وَاعْفُ عَنْهُ، وَأَكْرِمْ نُزُلَهُ، وَوَسِّعْ مُدْخَلَهُ، وَاغْسِلْهُ بِالْمَاءِ وَالثَّلْجِ وَالْبَرَدِ، وَنَقِّهِ مِنَ الْخَطَايَا كَمَا نَقَّيْتَ الثَّوْبَ الْأَبْيَضَ مِنَ الدَّنَسِ، وَأَبْدِلْهُ دَارًا خَيْرًا مِنْ دَارِهِ، وَأَهْلًا خَيْرًا مِنْ أَهْلِهِ، وَزَوْجًا خَيْرًا مِنْ زَوْجِهِ، وَأَدْخِلْهُ الْجَنَّةَ، وَأَعِذْهُ مِنْ عَذَابِ الْقَبْرِ وَعَذَابِ النَّارِ';
export const JANAZAH = [
  { id: 'place', t: 'تقديم الجنازة وترتيب الصفوف', d: 'توضع الجنازة أمام الإمام جهة القبلة، فيقف عند رأس الرجل، وعند وسط المرأة، ويصفّ الناس خلفه. ولا أذان لها ولا إقامة.', dur: 8, note: 'من شهدها حتى يُصلّى عليها فله قيراط، ومن شهدها حتى تُدفن فله قيراطان، مثل الجبلين العظيمين (متفق عليه).' },
  { id: 't1', t: 'التكبيرة الأولى والفاتحة', d: 'يكبّر رافعاً يديه، ثم يضع اليمنى على اليسرى على صدره، ويستعيذ ويسمّي ويقرأ الفاتحة سراً.', say: 'اللهُ أَكْبَرُ', dur: 5.5, note: 'لا ركوع في صلاة الجنازة ولا سجود، ولا يُقرأ فيها دعاء الاستفتاح.' },
  { id: 't2', t: 'التكبيرة الثانية والصلاة على النبي ﷺ', d: 'يكبّر الثانية، ثم يصلي على النبي ﷺ كما في التشهد.', say: SALAT, dur: 5.5 },
  { id: 't3', t: 'التكبيرة الثالثة والدعاء للميت', d: 'يكبّر الثالثة، ثم يدعو للميت بإخلاص.', say: DUA, dur: 5.5, note: 'رواه مسلم. ويؤنّث الضمير إن كان الميت امرأة، فيقول: اللهم اغفر لها.' },
  { id: 't4', t: 'التكبيرة الرابعة', d: 'يكبّر الرابعة، ثم يقف قليلاً قبل السلام.', say: 'اللهُ أَكْبَرُ', dur: 5 },
  { id: 'salam', t: 'التسليم', d: 'يسلّم تسليمة واحدة عن يمينه، وإن سلّم الثانية عن يساره جاز.', say: 'السَّلَامُ عَلَيْكُمْ وَرَحْمَةُ اللَّهِ', dur: 5.4, note: 'من فاته بعض التكبيرات كبّر مع الإمام، ثم قضى ما فاته بعد سلامه.' },
  { id: 'after', t: 'بعد الصلاة', d: 'تُحمل الجنازة إلى المقبرة بسكينة، ويُسنّ اتباعها حتى تُدفن، ثم يُدعى للميت بالمغفرة والتثبيت.', say: 'اللَّهُمَّ اغْفِرْ لَهُ، اللَّهُمَّ ثَبِّتْهُ', dur: 8 },
];
const CAM = {
  place: [[-3.0, 2.15, -4.3], [-.15, .92, -.2]], t1: [[1.05, 1.62, -2.75], [.02, 1.18, -.1]], t2: [[1.05, 1.62, -2.75], [.02, 1.18, -.1]], t3: [[-1.9, 1.75, -3.0], [-.05, 1.05, -.3]], t4: [[1.05, 1.62, -2.75], [.02, 1.18, -.1]], salam: [[1.35, 1.66, -2.2], [.05, 1.30, .1]], after: [[-3.0, 2.15, -4.3], [-.15, .92, -.2]],
};
// ---------- الأنسجة ----------
function shemagh() {   // نقش الشماغ الأحمر
  const c = document.createElement('canvas'); c.width = c.height = 96; const g = c.getContext('2d'); g.fillStyle = '#f3efe9'; g.fillRect(0, 0, 96, 96); g.fillStyle = '#b3181f'; for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { const X = x * 12, Y = y * 12; if ((x + y) % 2 === 0) { g.fillRect(X, Y, 12, 12); g.fillStyle = '#f3efe9'; g.fillRect(X + 4, Y + 4, 4, 4); g.fillStyle = '#b3181f'; } else { g.beginPath(); g.moveTo(X, Y + 12); g.lineTo(X + 5, Y + 12); g.lineTo(X + 12, Y + 5); g.lineTo(X + 12, Y); g.lineTo(X + 7, Y); g.lineTo(X, Y + 7); g.fill(); } }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(13, 13); t.anisotropy = 8; return t;
}
function coverTex() {   // غطاء النعش: مخمل أخضر بحافة ذهبية ونجوم هندسية
  const W = 1024, Hh = 564, c = document.createElement('canvas'); c.width = W; c.height = Hh; const g = c.getContext('2d'); g.fillStyle = '#0d3b2a'; g.fillRect(0, 0, W, Hh); const st = (x, y, r, col, lw) => { g.beginPath(); for (let i = 0; i < 16; i++) { const a = i * Math.PI / 8, q = i % 2 ? r * .72 : r; g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } g.closePath(); if (lw) { g.strokeStyle = col; g.lineWidth = lw; g.stroke(); } else { g.fillStyle = col; g.fill(); } };
  g.globalAlpha = .16; for (let y = 40; y < Hh; y += 60) for (let x = 40 + (y / 60 % 2 < 1 ? 0 : 30); x < W; x += 60) st(x, y, 17, '#e0b760', 1.6); g.globalAlpha = 1;
  g.strokeStyle = '#c99b3f'; g.lineWidth = 9; g.strokeRect(15, 15, W - 30, Hh - 30); g.lineWidth = 2.5; g.strokeRect(27, 27, W - 54, Hh - 54); g.lineWidth = 3; g.strokeRect(70, 70, W - 140, Hh - 140); for (let x = 49; x < W; x += 42.1) { st(x, 49, 12, '#d8ae55', 2); st(x, Hh - 49, 12, '#d8ae55', 2); } for (let y = 91; y < Hh - 60; y += 42.4) { st(49, y, 12, '#d8ae55', 2); st(W - 49, y, 12, '#d8ae55', 2); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.repeat.set(1 / 2.343, 1 / 1.29); return t;
}
/** k: {eng, GL, buildMosque, ctl} */
export function janazahScene(k) {
  const { eng, GL, ctl } = k, S = eng.scene; eng.studio(true);
  const G = new THREE.Group(); G.position.z = 7.4; S.add(G); k.buildMosque(G); S.background = new THREE.Color(0x15110d); S.updateMatrixWorld(true);
  // ---------- النعش ----------
  const bier = new THREE.Group(); bier.position.set(-.62, 0, -1.10); S.add(bier); let cover = null; GL.human_row.scene.traverse(o => { if (o.name === 'Cover') cover = o; });
  const cv = new THREE.Mesh(cover.geometry, new THREE.MeshPhysicalMaterial({ map: coverTex(), vertexColors: true, roughness: .82, sheen: 1, sheenRoughness: .42, sheenColor: new THREE.Color(0x2e7d5b), side: THREE.DoubleSide, shadowSide: THREE.BackSide })); cv.castShadow = cv.receiveShadow = true; bier.add(cv);
  const wd = new THREE.MeshStandardMaterial({ color: 0x5a3820, roughness: .5 }), br = new THREE.MeshStandardMaterial({ color: 0xc9a14a, roughness: .28, metalness: 1 }), add = (g, m, x, y, z, r) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); if (r) o.rotation.set(...r); o.castShadow = o.receiveShadow = true; bier.add(o); return o; };
  add(new THREE.BoxGeometry(1.98, .05, .60), wd, 0, .570, 0); for (const z of [-.27, .27]) add(new THREE.CylinderGeometry(.024, .024, 2.62, 16), wd, 0, .53, z, [0, 0, Math.PI / 2]); for (const x of [-.86, .86]) for (const z of [-.27, .27]) { add(new THREE.CylinderGeometry(.026, .019, .53, 14), wd, x, .265, z); add(new THREE.CylinderGeometry(.028, .028, .035, 16), br, x, .02, z); } for (const x of [-.86, .86]) add(new THREE.BoxGeometry(.035, .04, .56), wd, x, .20, 0); for (const x of [-1.315, 1.315]) for (const z of [-.27, .27]) add(new THREE.SphereGeometry(.03, 16, 12), br, x, .53, z);
  // ---------- المصلون ----------
  const red = shemagh(), who = [], mk = (g, o, x, z, sc = 1) => { const h = new Human(g, 'stand', cloneSkinned, o); h.root.position.set(x, 0, z); h.root.scale.setScalar(sc); S.add(h.root); who.push(h); return h; };
  const C = (r, g, b) => new THREE.Color(r, g, b), T1 = C(1.22, 1.20, 1.18), T2 = C(1.02, .96, .92), T3 = C(1.38, 1.38, 1.36), T4 = C(.72, .64, .60);
  const imam = mk(GL.human, { head: 'white', robe: 0xffffff, tint: T1, shells: 5 }, 0, 0);
  const P = [['shemagh', 0xf7f4ee, T1, 1.0], ['white', 0xffffff, T3, .975], ['shemagh', 0xffffff, T2, 1.02], ['cap', 0xe9e3d4, T4, .985], ['white', 0xf3f0e8, T1, 1.01], ['cap', 0xdfe5ea, T2, .96], ['shemagh', 0xffffff, T3, .99], ['white', 0xfafafa, T4, 1.0], ['shemagh', 0xefe9dc, T1, .97], ['cap', 0xffffff, T3, 1.02], ['white', 0xffffff, T2, .98], ['shemagh', 0xf2efe8, T1, 1.01]];
  const rows = k.low ? [[1.28, 4], [2.36, 4], [3.44, 3]] : [[1.28, 5], [2.36, 5], [3.44, 4]]; let n = 0; for (const [z, m] of rows) for (let i = 0; i < m; i++) { const [hd, rb, tn, sc] = P[n % P.length]; mk(GL.human_row, { head: hd, robe: rb, tint: tn, lite: true, red, hair: n % 5 === 3 ? 0x8d8780 : 0x33261e }, (i - (m - 1) / 2) * .64 + (n % 2 ? .012 : -.01), z + (n * 37 % 7 - 3) * .006, sc); n++; }
  // ---------- الإضاءة: تُلتقط من المسجد ثم تُستبدل مصابيحه الكثيرة بضوءين لهما ظلال ----------
  who.forEach(h => { h.root.visible = false; }); S.environmentIntensity = .5; const pm = new THREE.PMREMGenerator(eng.renderer), rt = pm.fromScene(S, .02, .05, 60, { size: 256, position: V3(0, 1.5, .4) }); pm.dispose(); who.forEach(h => { h.root.visible = true; }); eng.trash.push(() => rt.dispose());
  const kill = []; G.traverse(o => { if (o.isSpotLight || o.isHemisphereLight || (o.isPointLight && o.intensity < 5)) kill.push(o); else if (o.isPointLight) o.intensity *= .30; }); kill.forEach(o => o.removeFromParent()); S.environment = rt.texture; S.environmentIntensity = 1.02;
  const mkL = (c, i, p, sz, r) => { const l = new THREE.DirectionalLight(c, i); l.position.set(...p); l.target.position.set(-.1, .8, .8); l.castShadow = true; l.shadow.mapSize.set(sz, sz); Object.assign(l.shadow.camera, { left: -2.9, right: 2.9, top: 3.2, bottom: -3.0, near: .5, far: 15 }); l.shadow.bias = -.0005; l.shadow.normalBias = .012; l.shadow.radius = r; S.add(l, l.target); return l; };
  mkL(0xffe2b8, 1.75, [2.4, 6.4, -4.2], k.low ? 1536 : 2048, 4); const fill = new THREE.DirectionalLight(0xdfe9ff, .28); fill.position.set(-4, 3.4, -3); S.add(fill);
  let trk = null, st = 0, T = 0, fr = 0; const lag = who.map((h, i) => i ? .32 + (i * 53 % 9) * .035 : 0), hist = who.map((h, i) => ({ ph: i * 1.7 })); const poseAt = (h, i, dt) => { const t = Math.max(0, st - lag[i]); h.step(trk(t), dt, T + hist[i].ph); };
  const steps = JANAZAH.map((w, i) => ({ ...w, hold: true, badge: '', cam: () => { const [p, t] = CAM[w.id], q = V3(...p), g = V3(...t); if (innerWidth > innerHeight) q.lerp(g, .16); return [q, g]; }, run: () => { trk = track(KEYS[w.id], BASE); who.forEach(h => h.ease()); st = 0; void i; return (t) => { st = t; }; } }));
  eng.updaters.add((dt) => { const d = ctl.playing() ? dt * Math.min(ctl.speed(), 4) : 0; if (!trk) return; T += d; fr++; who.forEach((h, i) => { if (i && (i + fr) % 2 && h.posed) { h.acc = (h.acc || 0) + dt; return; } poseAt(h, i, dt + (h.acc || 0)); h.acc = 0; }); });
  const hide = (h) => imam.root.traverse(o => { if (o.isMesh && (/^(Head|Cap|Ghutra|Iqal)/.test(o.name) || o.userData.shell)) o.visible = !h; }); let hid = false; eng.eyes = (c) => { if (!hid) { hide(true); hid = true; } c.position.copy(imam.rig.pt('head', [0, 1.715, -.135])); c.lookAt(imam.rig.pt('head', [0, 1.46, -.75])); }; eng.updaters.add(() => { if (hid && eng.mode !== 'eyes') { hide(false); hid = false; } });
  eng.fp.ground = () => 0; eng.fp.bounds = 8; eng.fp.center = V3(0, 0, 1); eng.fp.speed = 1.6; eng.fp.eye = 1.62; eng.camera.position.set(-3.6, 2.6, -5); eng.orbit.target.set(0, .9, 0); void clamp; return steps;
}
