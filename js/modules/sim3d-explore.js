// =====================================================================
//  «استكشف مكة» — وضع داخل المحاكاة ثلاثية الأبعاد
//   • طبقة المدينة حول المسجد الحرام: سطح الحرم، الواجهة والأبواب المرقمة، التوسعة الشمالية،
//     الأبراج والشوارع وأبراج البيت وجبل أبي قبيس وحلقة جبال مكة (makkah.glb + بناء إجرائي)
//   • المعالم بتصنيفات وبحث، شرح صوتي، خريطة علوية، دليل العمرة، تدريب الطواف والسعي،
//     عدّاد أشواط يدوي، نقطة لقاء محفوظة محلياً، جولة «أول زيارة؟»، ليل/نهار، ملء الشاشة
//  المواقع والمسافات تمثيلية تقريبية لغرض التعليم.
// =====================================================================
import * as THREE from 'three';
import * as ARC from './sim3d-arch.js';
import { cityGround } from './sim3d-fx.js';
import { crowdFrom } from './sim3d-assets.js';
import { realCrowd } from './sim3d-crowd.js';
import { sites } from './sim3d-sites.js';
import { CATS, PLACES, GATES, STREETS, SERVICES, UMRAH, TOUR, FLOORS, MASA, WALKS, CINE, QUIZ, FAQ, CHECK, LINKS } from '../data/makkah.js';

const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const D = Math.PI / 180;
const dirXZ = (ang) => [Math.cos(ang * D), -Math.sin(ang * D)];
const angOf = (x, z) => ((Math.atan2(-z, x) / D) + 360) % 360;
function rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

// ---------------------------------------------------------------------
//  الأيقونات (SVG بخط رفيع — بلا رموز تعبيرية)
// ---------------------------------------------------------------------
import { I as CORE_I } from '../core/icons.js';
const ic = (d, extra = '') => `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" ${extra}>${d}</svg>`;
export const ICON = {
  ...CORE_I,
  places: ic('<path d="M12 21s-6.5-5.6-6.5-11A6.5 6.5 0 0 1 18.5 10c0 5.4-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.4"/>'),
  map: ic('<path d="M9 4 3.5 6v14L9 18l6 2 5.5-2V4L15 6 9 4z"/><path d="M9 4v14M15 6v14"/>'),
  guide: ic('<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5v-15z"/><path d="M4 20.5A2.5 2.5 0 0 0 6.5 23H20v-5"/><path d="M9 8h7M9 12h5"/>'),
  walk: ic('<path d="M8.5 3.5c1.7 0 2.6 1.9 2.6 4.3 0 1.8-.5 3.2-.9 4.5H6.9c-.5-1.3-1-2.7-1-4.5 0-2.4.9-4.3 2.6-4.3zM6.9 14.6h3.3v1.2a1.65 1.65 0 0 1-3.3 0zM15.5 7.5c1.7 0 2.6 1.9 2.6 4.3 0 1.8-.5 3.2-.9 4.5h-3.3c-.5-1.3-1-2.7-1-4.5 0-2.4.9-4.3 2.6-4.3zM13.9 18.6h3.3v1.2a1.65 1.65 0 0 1-3.3 0z"/>'),
  tours: ic('<path d="M5 20c0-6 14-4 14-10a3 3 0 0 0-3-3H8"/><circle cx="5" cy="20" r="1.6"/><path d="m10.5 4-3 3 3 3"/>'),
  services: ic('<path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1"/><circle cx="12" cy="12" r="3.5"/>'),
  search: ic('<circle cx="11" cy="11" r="6.5"/><path d="m20 20-4.2-4.2"/>'),
  x: ic('<path d="M6 6l12 12M18 6 6 18"/>'),
  play: ic('<path d="M8 5.5v13l10.5-6.5L8 5.5z" fill="currentColor"/>'),
  pause: ic('<path d="M8 5v14M16 5v14" stroke-width="3"/>'),
  stop: ic('<rect x="6.5" y="6.5" width="11" height="11" rx="1.5" fill="currentColor"/>'),
  next: ic('<path d="m14 6-6 6 6 6"/>'),
  prev: ic('<path d="m10 6 6 6-6 6"/>'),
  moon: ic('<path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/>'),
  sun: ic('<circle cx="12" cy="12" r="4"/><path d="M12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22M4.9 4.9l1.8 1.8M17.3 17.3l1.8 1.8M4.9 19.1l1.8-1.8M17.3 6.7l1.8-1.8"/>'),
  expand: ic('<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>'),
  compress: ic('<path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5"/>'),
  home: ic('<path d="M4 11 12 4l8 7"/><path d="M6 9.5V20h12V9.5"/>'),
  share: ic('<circle cx="6" cy="12" r="2.5"/><circle cx="17.5" cy="6" r="2.5"/><circle cx="17.5" cy="18" r="2.5"/><path d="m8.3 10.8 7-3.6M8.3 13.2l7 3.6"/>'),
  trash: ic('<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>'),
  eye: ic('<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.8"/>'),
  flag: ic('<path d="M5 21V4M5 4h11l-2 4 2 4H5"/>'),
  drop: ic('<path d="M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z"/>'),
  cart: ic('<circle cx="9" cy="17" r="3.2"/><path d="M9 13.8V6.5a2 2 0 0 1 2-2h1M12 10h5l2 6.5"/><circle cx="18.5" cy="18" r="1.6"/>'),
  tap: ic('<path d="M4 9h10a4 4 0 0 1 4 4v1"/><path d="M8 9V6h4v3"/><path d="M18 17.5c0 1.2-.8 2-1.5 2s-1.5-.8-1.5-2 1.5-3 1.5-3 1.5 1.8 1.5 3z"/>'),
  help: ic('<circle cx="12" cy="12" r="9"/><path d="M9.5 9.3a2.6 2.6 0 0 1 5 .9c0 1.8-2.5 2.2-2.5 4"/><circle cx="12" cy="17.3" r=".4" fill="currentColor"/>'),
  aid: ic('<rect x="3.5" y="6.5" width="17" height="13" rx="2"/><path d="M9 6.5V4.5h6v2M12 10v6M9 13h6"/>'),
  pray: ic('<path d="M4 20h16M6 20V11a6 6 0 0 1 12 0v9"/><path d="M12 5V3M10 20v-5a2 2 0 0 1 4 0v5"/>'),
  gate: ic('<path d="M4 21V10a8 8 0 0 1 16 0v11"/><path d="M8 21v-9a4 4 0 0 1 8 0v9M2.5 21h19"/>'),
  plus: ic('<path d="M12 5v14M5 12h14"/>'),
  undo: ic('<path d="M9 7 5 11l4 4"/><path d="M5 11h9a5 5 0 0 1 0 10h-2"/>'),
  reset: ic('<path d="M4 12a8 8 0 1 0 2.4-5.7L4 8.5"/><path d="M4 4v4.5h4.5"/>'),
  voice: ic('<path d="M4 9.5h3.5L12 6v12l-4.5-3.5H4z"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"/>'),
  mute: ic('<path d="M4 9.5h3.5L12 6v12l-4.5-3.5H4z"/><path d="m16 9.5 5 5M21 9.5l-5 5"/>'),
  target: ic('<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/>'),
  kaaba: ic('<path d="M4 8.5 12 5l8 3.5v9L12 21l-8-3.5z"/><path d="M4 8.5 12 12l8-3.5M12 12v9"/><path d="M4 11l8 3.5 8-3.5"/>'),
  route: ic('<circle cx="6" cy="18" r="2.2"/><circle cx="18" cy="6" r="2.2"/><path d="M8 18h6a3.5 3.5 0 0 0 0-7h-4a3.5 3.5 0 0 1 0-7h6"/>'),
  check: ic('<path d="m5 12.5 4.5 4.5L19 7.5"/>'),
  clock: ic('<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>'),
  layers: ic('<path d="m12 3 9 5-9 5-9-5z"/><path d="m3 13 9 5 9-5"/>'),
  street: ic('<path d="M7 3 4 21M17 3l3 18M12 4v3M12 10v3M12 16v3"/>'),
};

// ---------------------------------------------------------------------
//  طبقة المدينة (تُستخدم أيضاً خلفيةً لمشاهد العمرة والحج)
// ---------------------------------------------------------------------
export function gatePlace(g) {
  if (g.at) { const [dx, dz] = dirXZ(g.face || 0); return { x: g.at[0], z: g.at[1], dx, dz }; }
  const [dx, dz] = dirXZ(g.ang); return { x: dx * (g.r + .9), z: dz * (g.r + .9), dx, dz };
}
const ABRAJ = { x: -40, z: 330, hw: 100, hd: 56 };
const QUBAIS = { x: 265, z: 40 };
const EXP = { r0: 150.4, r1: 250, a0: 100, a1: 170, h: 28 };
const RING1 = 288, RING2 = 560;

// ---------------------------------------------------------------------
//  مدينة مكة الحقيقية: تضاريس وصورة قمر صناعي ومبانٍ من OpenStreetMap (makkah_city.glb + makkah_real.json)
// ---------------------------------------------------------------------
const AR_NUM_RE = /(\d+)/;
const sideOf = (x, z, phi) => {   // الجهة الحقيقية من الكعبة
  const b = ((Math.atan2(x, -z) - phi) / D + 360) % 360;
  return ['الشمال', 'الشمال الشرقي', 'الشرق', 'الجنوب الشرقي', 'الجنوب', 'الجنوب الغربي', 'الغرب', 'الشمال الغربي'][Math.round(b / 45) % 8];
};
// أرقام الأبواب الرئيسية الخمسة كما أعلنتها الهيئة العامة للعناية بشؤون الحرمين (1، 45، 62، 79، 100)؛
// وأرقام OpenStreetMap للفتح (30) والعمرة (40) قديمة. ما لم يُتحقَّق من رقمه يُعرض باسمه فقط.
const GATE_INFO = [
  [/عبد ?العزيز/, 'باب الملك عبدالعزيز', 'King Abdulaziz Gate', 1, true], [/فهد/, 'باب الملك فهد', 'King Fahd Gate', 79, true], [/عبد ?الله/, 'باب الملك عبدالله', 'King Abdullah Gate', 100, true],
  [/العمرة/, 'باب العمرة', 'Umrah Gate', 62, true], [/الفتح/, 'باب الفتح', 'Al-Fath Gate', 45, true],
  [/أجياد/, 'باب أجياد', 'Ajyad Gate', 5, false], [/القدس/, 'باب القدس', 'Al-Quds Gate', 55, false], [/المروة/, 'باب المروة', 'Al-Marwah Gate', null, false], [/الصفا/, 'باب الصفا', 'As-Safa Gate', 11, false], [/السلام/, 'باب السلام', 'As-Salam Gate', 19, false],
];
// أقصى نقطة شرقية من جدار المسجد عند z
function eastWall(real, z) { let m = -1e9; for (const part of real.haram) { const o = part.outer; for (let i = 0; i < o.length; i++) { const [x0, z0] = o[i], [x1, z1] = o[(i + 1) % o.length]; if ((z0 - z) * (z1 - z) <= 0 && z0 !== z1) m = Math.max(m, x0 + (x1 - x0) * (z - z0) / (z1 - z0)); } } return m; }
export function realGates(real) {
  const seen = new Set(), out = [];
  const extra = real.haram ? [['باب الصفا', 58], ['باب السلام', -70]].map(([name, z]) => ({ name, x: eastWall(real, z), z, dx: 1, dz: 0, approx: true })) : [];
  for (const g of [...(real.gates || []), ...extra]) {
    const raw = (g.name || g.en || '').replace(/ی/g, 'ي').replace(/ھ/g, 'ه');
    const m = (g.ref || '').match(AR_NUM_RE) || raw.match(AR_NUM_RE) || (g.en || '').match(AR_NUM_RE);
    const info = GATE_INFO.find(i => i[0].test(raw)), n = info ? info[3] : m ? +m[1] : null;
    const name = info ? info[1] : raw.replace(/[-–(）)(]*\s*\d+\s*\)?/g, '').replace(/ی/g, 'ي').replace(/ھ/g, 'ه').replace(/\s+/g, ' ').trim() || 'باب';
    const key = name + n; if (seen.has(key)) continue; seen.add(key);
    const side = sideOf(g.x, g.z, real.phi);
    out.push({ en: info?.[2] || g.en || '', big: !!info?.[4], approx: !!g.approx, n: n ?? out.length + 900, num: n, name, side, x: g.x, z: g.z, dx: g.dx, dz: g.dz,
      text: `من أبواب المسجد الحرام الرئيسية في جهة ${side}${g.approx ? ' (موضعه على الجدار تقريبي)' : ''}${/عبد ?العزيز/.test(name) ? '، ويقابل أبراج البيت وبرج الساعة' : /عبد ?الله/.test(name) ? '، وهو مدخل التوسعة السعودية الثالثة' : /المروة/.test(name) ? '، قرب نهاية المسعى عند المروة' : ''}. الموقع والرقم من بيانات OpenStreetMap.` });
  }
  return out.sort((a, b) => (a.num ?? 999) - (b.num ?? 999));
}
function heightOf(mesh) {
  const p = mesh.geometry.attributes.position, tri = (mesh.geometry.index?.count || p.count) / 3, n = Math.round(Math.sqrt(tri / 2)) + 1, v = new THREE.Vector3(); mesh.updateWorldMatrix(true, false);
  let R = 0; for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(mesh.matrixWorld); R = Math.max(R, Math.abs(v.x)); }
  const st = 2 * R / (n - 1), a = new Float32Array(n * n); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(mesh.matrixWorld); a[Math.round((v.z + R) / st) * n + Math.round((v.x + R) / st)] = v.y; }
  return (x, z) => { const u = Math.max(0, Math.min(n - 1.001, (x + R) / st)), w = Math.max(0, Math.min(n - 1.001, (z + R) / st)), i = Math.floor(u), j = Math.floor(w), f = u - i, g = w - j; return (a[j * n + i] * (1 - f) + a[j * n + i + 1] * f) * (1 - g) + (a[(j + 1) * n + i] * (1 - f) + a[(j + 1) * n + i + 1] * f) * g; };
}
const inPoly = (parts, x, z, pad = 6) => parts.some(({ outer: o }) => { let c = false; for (let i = 0, j = o.length - 1; i < o.length; j = i++) { const [a, b] = o[i], [d, e] = o[j]; if (Math.hypot(a - x, b - z) < pad) return true; if ((b > z) !== (e > z) && x < (d - a) * (z - b) / (e - b) + a) c = !c; } return c; });
function dense(pts, step) { const o = []; for (let i = 0; i + 1 < pts.length; i++) { const [x0, z0] = pts[i], [x1, z1] = pts[i + 1], n = Math.max(1, Math.round(Math.hypot(x1 - x0, z1 - z0) / step)); for (let k = 0; k < n; k++) o.push([x0 + (x1 - x0) * k / n, z0 + (z1 - z0) * k / n]); } o.push(pts[pts.length - 1]); return o; }
function buildRealCity(scene, K) {
  const { GL, AS, label, arcadeTex, arNum, real, MASA: MS } = K;
  const out = { real: true, gates: [], towers: [] };
  if (scene.fog) { scene.fog.near = 650; scene.fog.far = 7800; scene.fog.color.set(0xe8d8bc); }
  scene.userData.far = 14000;
  const city = AS.instance(GL.makkah_city);
  const facades = new Set(), glows = new Set(), grounds = new Set();
  // تسوية الأرض حول جدار المسجد: دقة الارتفاعات (خلايا واسعة) كانت ترفع تلالاً أمام الأبواب
  const T0 = city.getObjectByName('TerrainCore'), H0 = heightOf(T0), wallD = (x, z) => { let m = 1e9; for (const { outer: o } of real.haram) for (let i = 0; i < o.length; i++) { const [a, b] = o[i], [c, d] = o[(i + 1) % o.length], l = (c - a) ** 2 + (d - b) ** 2 || 1, t = Math.max(0, Math.min(1, ((x - a) * (c - a) + (z - b) * (d - b)) / l)); m = Math.min(m, Math.hypot(x - a - (c - a) * t, z - b - (d - b) * t)); } return m; };
  const flat = (x, z) => { if (x < -760 || x > 340 || z < -860 || z > 360) return 1; const d = inPoly(real.haram, x, z, 0) ? 0 : wallD(x, z), k = Math.max(0, Math.min(1, (d - 62) / 95)); return k * k * (3 - 2 * k); };
  const sink = (x, z) => { const k = flat(x, z), h = H0(x, z); return k < 1 && h > 0 ? h * (k - 1) : 0; };
  if (!T0.geometry.userData.flat) { T0.geometry.userData.flat = true; const p = T0.geometry.attributes.position, pz = new Float32Array(p.count), v = new THREE.Vector3(), inv = T0.matrixWorld.clone().invert(); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(T0.matrixWorld); const k = flat(v.x, v.z); pz[i] = 1 - k; if (k < 1 && v.y > -.3) { v.y = v.y * k - .06 * (1 - k); v.applyMatrix4(inv); p.setXYZ(i, v.x, v.y, v.z); } } p.needsUpdate = true; T0.geometry.setAttribute('aPz', new THREE.BufferAttribute(pz, 1)); T0.geometry.computeVertexNormals(); }
  const inAbr = (x, z) => real.abraj && inPoly([{ outer: real.abraj.poly }], x, z, 14);
  city.traverse(o => {
    if (!o.isMesh) return;
    if (o.name === 'BldRoof' && !o.geometry.attributes.aB) ARC.tagBuildings(o, inAbr, sink);
    if (o.name === 'HaramRoof' && !o.material.userData.dim) { o.material.userData.dim = 1; o.material.color.multiplyScalar(.66); }
    o.castShadow = false; o.receiveShadow = /^Terrain|HaramFloor/.test(o.name);
    if (GL.haram && o.name === 'HaramFacade') { o.visible = false; return; }   // تحل محلها الواجهة المنحوتة في haram.glb
    const m = o.material;
    if (/^Facade/.test(m.name)) facades.add(m);
    if (/HaramArcade/.test(m.name)) glows.add(m);
    if (/GroundCity/.test(m.name)) { grounds.add(m); cityGround(m); }
    if (/GroundFar/.test(m.name)) cityGround(m, { plaza: false });
    if (/^Bld(Low|Mid|Tower)$/.test(o.name)) { ARC.tagBuildings(o, inAbr, sink); ARC.facade(m); }
    if (/^Terrain/.test(o.name)) { o.frustumCulled = false; m.roughness = 1; }
  });
  scene.add(city);
  // الحزام العلوي لصحن المطاف وأدوار المسعى العليا (بارتفاعها الحقيقي نحو 30 م)
  const band = arcadeTex('#e9e0cd', '#7f705a'); band.repeat.set(9, 1);
  if (!GL.haram) { const inner = new THREE.Mesh(new THREE.CylinderGeometry(76.25, 76.25, 7.6, 128, 1, true), new THREE.MeshStandardMaterial({ map: band, roughness: .8, side: THREE.BackSide }));
  inner.position.y = 19.8; scene.add(inner); }
  const mLen = MS.SAFA - MS.MARWA + 40, mz = (MS.SAFA + MS.MARWA) / 2;
  const mt = arcadeTex('#ece4d2', '#857660'); mt.repeat.set(mLen / 22, 1.4);
  const roofM = new THREE.MeshStandardMaterial({ color: 0xaaa59b, roughness: .8 });
  const masaUp = new THREE.Mesh(new THREE.BoxGeometry(28.4, 20.4, mLen), [new THREE.MeshStandardMaterial({ map: mt, roughness: .8 }), new THREE.MeshStandardMaterial({ map: mt, roughness: .8 }), roofM, roofM, roofM, roofM]);
  masaUp.position.set(MS.MX, 9.6 + 10.2, mz); scene.add(masaUp);
  // أبراج البيت وبرج الساعة في موضعها الحقيقي جنوب المسجد
  let ab = null;
  if (real.abraj) { ab = ARC.abraj(scene, real.abraj); out.abraj = { x: ab.x, z: ab.z }; }
  // الأبواب الرئيسية من بيانات OSM
  const gates = realGates(real);
  for (const g of gates) {
    const rot = Math.atan2(g.dx, g.dz);
    const A = ARC.mats(), gg = ARC.grandGate(A, { name: g.name, en: g.en, num: g.num, big: g.big }), k = /عبدالله/.test(g.name) ? 1.35 : 1;
    gg.position.set(g.x, 0, g.z); gg.rotation.y = rot; gg.scale.setScalar(k); scene.add(gg);
    const lb = label(g.num ? `${g.name.replace('الملك ', '')} ${arNum(g.num)}` : g.name, { size: 1.9 }); lb.position.set(g.x + g.dx * 9, (g.big ? 36 : 25) * k, g.z + g.dz * 9); scene.add(lb);
    out.gates.push(g);
  }
  // المآذن: من OSM إن وُجدت، وإلا زوج عند كل باب رئيسي ومئذنة عند الصفا وأخرى عند المروة
  const mins = [];
  for (const g of gates) {
    if (!g.big) continue;
    const k = /عبدالله/.test(g.name) ? 1.4 : 1, o = 27.5 * (k > 1 ? 1.35 : 1);
    for (const s of [-1, 1]) mins.push([g.x - g.dz * s * o + g.dx * 1.5, 0, g.z + g.dx * s * o + g.dz * 1.5, Math.atan2(g.dx, g.dz), k]);
  }
  const sg = gates.find(g => /الصفا/.test(g.name)); if (sg) mins.push([sg.x - 1, 0, sg.z + 16, 0, 1]);
  scene.add(ARC.minarets(ARC.mats(), mins));
  // ارتفاع الأرض من شبكة التضاريس
  const T = city.getObjectByName('TerrainCore'), H = heightOf(T);
  out.ground = (x, z) => { const h = H(x, z); return Math.abs(h) < .4 ? 0 : h; };
  // الشوارع الرئيسية بمسارها الحقيقي، وأعمدة إنارتها
  const inHaram = (x, z) => Math.hypot((x + 55) / 262, (z + 70) / 322) < 1, inAb = (x, z) => real.abraj && x > -250 && x < -14 && z > 268 && z < 515;
  const paths = []; for (const st of real.streets || []) { let cur = []; const P = dense(st.pts, 25); for (const [x, z] of P) { if (Math.abs(x) > 1500 || Math.abs(z) > 1500 || inHaram(x, z) || inAb(x, z)) { if (cur.length > 3) paths.push(cur); cur = []; } else cur.push([x, z]); } if (cur.length > 3) paths.push(cur); }
  const kids = scene.children.length, line = ARC.ribbons(scene, paths, H, { w: 17 }); out.walkable = [T, ...scene.children.slice(kids)];
  const lp = []; line.forEach(([x, y, z, nx, nz], i) => { if (i % 5 === 0 && Math.hypot(x, z) < 1300) lp.push([x + nx * 7.9, y, z + nz * 7.9, Math.atan2(-nz, nx), 1]); });
  for (let i = 0; i < 64; i++) { const a = i / 64 * Math.PI * 2, x = -55 + Math.cos(a) * 248, z = -70 + Math.sin(a) * 300, y = H(x, z); if (Math.abs(y) < 4 && !inPoly(real.haram, x, z) && !gates.some(g => Math.hypot(g.x - x, g.z - z) < 30)) lp.push([x, y, z, a, 1.25]); }
  const lamps = ARC.lampPosts(scene, lp);
  // حركة المصلين في الساحات أمام الأبواب
  if (K.crowd) {
    const n = K.plazaN || 260, C = K.crowd(scene, n, { mixed: true, walk: true, mix: { mi: .34, f: .38, th: .28 } }), big = gates.filter(g => g.big), r = rng(11);
    const pp = Array.from({ length: n }, (_, i) => { const g = big[i % big.length]; return { g, d: 10 + r() * 70, s: (r() - .5) * 62, v: (r() < .6 ? -1 : 1) * (.9 + r() * .5) }; });
    out.upd = (dt) => { pp.forEach((p, i) => { p.d += p.v * dt; if (p.d < 9) { p.d = 9; p.v *= -1; } if (p.d > 82) { p.d = 82; p.v *= -1; } const { g } = p, k = Math.min(1, p.d / 40), s = p.s * (.35 + .65 * k), x = g.x + g.dx * p.d - g.dz * s, z = g.z + g.dz * p.d + g.dx * s, w = Math.sign(p.v); C.set(i, x, H(x, z) + .02, z, Math.atan2(-g.dx * w, -g.dz * w)); }); C.commit(); };
  }
  out.minarets = mins;
  out.setNight = (on) => {
    facades.forEach(m => { m.emissiveIntensity = on ? 1.35 : 0; });
    glows.forEach(m => { m.emissiveIntensity = on ? 1.1 : 0; });
    grounds.forEach(m => { m.emissive?.setRGB(1, .72, .38); m.emissiveIntensity = on ? .35 : 0; });
    ab?.setNight(on); lamps.glow.emissiveIntensity = on ? 5 : .12;
  };
  out.setNight(false);
  return out;
}

export function buildCity(scene, K) {
  if (K.real && K.GL.makkah_city) return buildRealCity(scene, K);
  const { GL, AS, label, canvasTex, arcadeTex, arNum } = K;
  const G = GL.makkah;
  const out = { towers: [], gates: [] };
  if (scene.fog) { scene.fog.near = 420; scene.fog.far = 3300; scene.fog.color.set(0xead9bb); }
  const R = 1900;
  // الأرض: ساحات رخامية حول الحرم ثم أحياء مكة وشوارعها
  const groundTex = canvasTex(2048, 2048, (g, S) => {
    const k = S / (2 * R), c = S / 2, P = (x, z) => [(x + R) * k, (z + R) * k], r = rng(3);
    g.fillStyle = '#b09b74'; g.fillRect(0, 0, S, S);
    for (let i = 0; i < 14000; i++) { const s = 2 + r() * 7; g.fillStyle = r() < .55 ? `rgba(255,248,232,${.05 + r() * .09})` : `rgba(80,64,44,${.05 + r() * .08})`; g.fillRect(r() * S, r() * S, s, s); }
    g.fillStyle = '#e4dccb'; g.beginPath(); g.arc(c, c, 276 * k, 0, Math.PI * 2); g.fill(); g.strokeStyle = '#cfc4ad'; g.lineWidth = 3; g.stroke();
    g.fillStyle = '#e7dfcf'; g.fillRect(...P(ABRAJ.x - ABRAJ.hw - 20, ABRAJ.z - ABRAJ.hd - 30), (ABRAJ.hw * 2 + 40) * k, (ABRAJ.hd * 2 + 50) * k);
    g.lineCap = 'butt';
    const road = (w, path) => { g.strokeStyle = '#5a554d'; g.lineWidth = w * k; path(); g.stroke(); g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = 1.2; g.setLineDash([7, 9]); path(); g.stroke(); g.setLineDash([]); };
    road(24, () => { g.beginPath(); g.arc(c, c, RING1 * k, -78 * D, -245 * D, true); });
    road(24, () => { g.beginPath(); g.arc(c, c, RING1 * k, -285 * D, -422 * D, true); });
    road(30, () => { g.beginPath(); g.arc(c, c, RING2 * k, 0, Math.PI * 2); });
    STREETS.forEach(s => road(26, () => { const [dx, dz] = dirXZ(s.ang); g.beginPath(); g.moveTo(...P(dx * RING1, dz * RING1)); g.lineTo(...P(dx * 1700, dz * 1700)); }));
  });
  groundTex.anisotropy = 8;
  const ground = new THREE.Mesh(new THREE.RingGeometry(262, R, 120, 1), new THREE.MeshLambertMaterial({ map: groundTex }));
  ground.rotation.x = -Math.PI / 2; ground.position.y = .04; ground.receiveShadow = false; scene.add(ground);

  // سطح المسجد وواجهته الخارجية بأقواس (فتحة للمسعى في الجهة الشمالية الشرقية)
  scene.add(AS.place(G, 'HaramRoof', 0, 0, 0, 0, 1, { shadows: false }));
  const fac = arcadeTex('#efe7d6', '#8a7b60'); fac.repeat.set(15.5, 1);
  const wallM = new THREE.MeshStandardMaterial({ map: fac, roughness: .8, side: THREE.DoubleSide });
  const wall = new THREE.Mesh(new THREE.CylinderGeometry(150.4, 150.4, 23.6, 180, 1, true, (64 + 90) * D, 332 * D), wallM);
  wall.position.y = 11.8; scene.add(wall);
  const band = arcadeTex('#e9e0cd', '#7f705a'); band.repeat.set(9, 1);
  const inner = new THREE.Mesh(new THREE.CylinderGeometry(76.25, 76.25, 7.6, 128, 1, true), new THREE.MeshStandardMaterial({ map: band, roughness: .8, side: THREE.BackSide }));
  inner.position.y = 19.8; scene.add(inner);
  // أدوار المسعى العليا فوق ممر السعي (لا تُرى من داخل الممر)
  const mLen = MASA.SAFA - MASA.MARWA + 14, mz = (MASA.SAFA + MASA.MARWA) / 2 - 3;
  const mt = arcadeTex('#ece4d2', '#857660'); mt.repeat.set(mLen / 22, 1);
  const roofM = new THREE.MeshStandardMaterial({ color: 0xeeeae2, roughness: .5 });
  const masaUp = new THREE.Mesh(new THREE.BoxGeometry(28, 15, mLen), [new THREE.MeshStandardMaterial({ map: mt, roughness: .8 }), new THREE.MeshStandardMaterial({ map: mt, roughness: .8 }), roofM, roofM, roofM, roofM]);
  masaUp.position.set(MASA.MX, 9.2 + 7.5, mz); scene.add(masaUp);
  // التوسعة الشمالية (قطاع حلقي) بواجهة أقواس وسطح
  const exT = arcadeTex('#efe7d6', '#8a7b60'); exT.repeat.set(5.5, 1);
  const exG = new THREE.Group();
  const exWall = new THREE.Mesh(new THREE.CylinderGeometry(EXP.r1, EXP.r1, EXP.h, 60, 1, true, (EXP.a0 + 90) * D, (EXP.a1 - EXP.a0) * D), new THREE.MeshStandardMaterial({ map: exT, roughness: .8 }));
  exWall.position.y = EXP.h / 2; exG.add(exWall);
  const exRoofG = new THREE.RingGeometry(EXP.r0, EXP.r1, 60, 1, EXP.a0 * D, (EXP.a1 - EXP.a0) * D); exRoofG.rotateX(-Math.PI / 2);
  const exRoof = new THREE.Mesh(exRoofG, roofM); exRoof.position.y = EXP.h; exG.add(exRoof);
  for (const a of [EXP.a0, EXP.a1]) {
    const sw = new THREE.Mesh(new THREE.BoxGeometry(EXP.r1 - EXP.r0, EXP.h, 1.2), new THREE.MeshStandardMaterial({ map: (() => { const t = arcadeTex('#efe7d6', '#8a7b60'); t.repeat.set(1.8, 1); return t; })(), roughness: .8 }));
    const [dx, dz] = dirXZ(a), rm = (EXP.r0 + EXP.r1) / 2; sw.position.set(dx * rm, EXP.h / 2, dz * rm); sw.rotation.y = a * D; exG.add(sw);
  }
  for (let i = 0; i < 7; i++) { const a = EXP.a0 + 6 + i * 9.6, [dx, dz] = dirXZ(a); const dm = new THREE.Mesh(new THREE.SphereGeometry(5, 18, 9, 0, Math.PI * 2, 0, Math.PI / 2), roofM); dm.position.set(dx * 205, EXP.h, dz * 205); exG.add(dm); }
  scene.add(exG);
  // الأبواب الرئيسية المرقمة
  for (const g of GATES) {
    const p = gatePlace(g), rot = Math.atan2(p.dx, p.dz);
    scene.add(AS.place(G, 'GatePortal', p.x, 0, p.z, rot, 1, { shadows: false }));
    const lb = label(`باب ${arNum(g.n)}`, { size: 1.7 }); lb.position.set(p.x + p.dx * 1.5, 24.5, p.z + p.dz * 1.5); scene.add(lb);
    out.gates.push({ ...g, ...p, num: g.n });
  }
  // أبراج البيت حول برج الساعة
  scene.add(AS.place(G, 'AbrajAlBait', ABRAJ.x, 0, ABRAJ.z, 0, .65, { shadows: false }));
  // جبل أبي قبيس شرق الصفا
  const hg = new THREE.PlaneGeometry(360, 360, 60, 60); hg.rotateX(-Math.PI / 2);
  const hp = hg.attributes.position;
  for (let i = 0; i < hp.count; i++) { const x = hp.getX(i), z = hp.getZ(i), d = Math.hypot(x, z * 1.2); const h = 118 * Math.exp(-((d / 74) ** 2)) + (Math.sin(x * .07) * Math.cos(z * .09) * 6 + Math.sin(x * .21 + z * .17) * 2) * Math.exp(-((d / 120) ** 2)); hp.setY(i, h - .6); }
  hg.computeVertexNormals();
  const hill = new THREE.Mesh(hg, AS.materialOf(G, 'Mountains', 6) || new THREE.MeshLambertMaterial({ color: 0x8b7258 }));
  hill.position.set(QUBAIS.x, 0, QUBAIS.z); scene.add(hill);
  scene.add(AS.place(G, 'Mountains', 0, 0, 0, 0, 1, { shadows: false }));

  // أبراج الفنادق: توزيع ثابت بعيداً عن الشوارع والساحات والمسعى
  const blocked = (x, z, rad) => {
    const r = Math.hypot(x, z), th = angOf(x, z);
    if (r < 312 + rad) return true;
    if (Math.abs(x - ABRAJ.x) < ABRAJ.hw + rad + 10 && Math.abs(z - ABRAJ.z) < ABRAJ.hd + rad + 10) return true;
    if (x > 40 && x < 150 && z < -60 && z > -330) return true;
    if (Math.hypot(x - QUBAIS.x, z - QUBAIS.z) < 150 + rad) return true;
    if (Math.abs(r - RING2) < 15 + rad + 4) return true;
    if (r < 330 + rad && th > 95 && th < 175) return true;
    for (const s of STREETS) { const [dx, dz] = dirXZ(s.ang), along = x * dx + z * dz, perp = Math.abs(x * dz - z * dx); if (along > 250 && perp < 13 + rad + 5) return true; }
    return false;
  };
  const rnd = rng(17), placed = [];
  const fits = (x, z, rad) => !blocked(x, z, rad) && placed.every(p => (p.x - x) ** 2 + (p.z - z) ** 2 > (p.rad + rad + 7) ** 2);
  const add = (x, z, style, h, sc) => { const rad = (h >= 150 ? 21 : 16) * sc; if (!fits(x, z, rad)) return false; placed.push({ x, z, rad, style, h, sc }); return true; };
  // أبراج جبل عمر غرب الحرم
  for (let t = 0; t < 400 && placed.length < 11; t++) { const a = 198 + rnd() * 34, r = 320 + rnd() * 110, [dx, dz] = dirXZ(a); add(dx * r, dz * r, rnd() < .6 ? 'D' : 'C', rnd() < .55 ? 170 : 110, .95 + rnd() * .15); }
  for (let t = 0; t < 6000 && placed.length < 165; t++) {
    const r = 320 + Math.sqrt(rnd()) * 380, a = rnd() * 360, [dx, dz] = dirXZ(a);
    if (a > 196 && a < 234 && r < 440) continue;
    const near = r < 420, u = rnd();
    const h = near ? (u < .45 ? 170 : 110) : r < 560 ? (u < .2 ? 170 : u < .65 ? 110 : 60) : (u < .45 ? 110 : 60);
    add(dx * r, dz * r, 'ABCD'[Math.floor(rnd() * 4)], h, .85 + rnd() * .25);
  }
  const byType = {};
  placed.forEach(p => (byType[`${p.style}_${p.h}`] ||= []).push(p));
  for (const [key, list] of Object.entries(byType)) {
    const ip = AS.instancedParts(G, `Tower${key}`, list.length, { shadows: false });
    list.forEach((p, i) => ip.set(i, p.x, 0, p.z, Math.atan2(-p.x, -p.z), p.sc));
    ip.commit(); scene.add(ip.group);
  }
  out.towers = placed.map(p => ({ x: p.x, z: p.z, s: p.rad * 1.3, h: p.h }));
  // أعمدة إنارة حول الساحات
  const lampPts = [];
  for (let i = 0; i < 90; i++) { const a = i * 4; if ((a > 56 && a < 82) || (a > 240 && a < 290) || (a > 96 && a < 174)) continue; const [dx, dz] = dirXZ(a); lampPts.push([dx * 272, dz * 272, Math.atan2(dx, dz)]); }
  const lamps = AS.instancedParts(G, 'StreetLamp', lampPts.length, { shadows: false });
  lampPts.forEach(([x, z, r], i) => lamps.set(i, x, 0, z, r, 1)); lamps.commit(); scene.add(lamps.group);

  // الإضاءة الليلية: نوافذ الأبراج ومصابيح الشوارع
  const facades = new Set(), glows = new Set();
  G.scene.traverse(o => { if (!o.isMesh) return; const m = o.material; if (/^Facade/.test(m.name)) facades.add(m); if (m.name === 'LampGlow') glows.add(m); });
  out.setNight = (on) => { facades.forEach(m => { m.emissiveIntensity = on ? 1.3 : 0; }); glows.forEach(m => { m.emissiveIntensity = on ? 3 : .2; }); };
  out.setNight(false);
  return out;
}

// ---------------------------------------------------------------------
//  أدوات النص والبحث
// ---------------------------------------------------------------------
const AR_D = '٠١٢٣٤٥٦٧٨٩';
const norm = (s) => String(s || '').replace(/[\u064B-\u065F\u0670\u0640]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/[٠-٩]/g, d => AR_D.indexOf(d)).toLowerCase().trim();

// ---------------------------------------------------------------------
//  التركيب داخل المحاكاة
// ---------------------------------------------------------------------
const ORD = ['الأولى', 'الثانية', 'الثالثة', 'الرابعة', 'الخامسة', 'السادسة', 'السابعة', 'الثامنة', 'التاسعة', 'العاشرة'];
export function mountExplore(k) {
  const { eng, host, GL, buildHaram, makePerson, poser, walkCycle, P, label, canvasTex, toast, setMode, N, store, esc, arNum, $, $$ } = k;
  eng.clear();
  const env = buildHaram(eng.scene, { crowdN: 900 });
  eng.updaters.add(env.upd);
  const H = env.P, city = env.city;
  const real = city?.real ? GL.makkahReal : null;
  const MASA = { MX: H.MX, SAFA: H.SAFA, MARWA: H.MARWA, G1: H.G1, G2: H.G2 };
  const partC = (p) => { let x = 0, z = 0; p.outer.forEach(q => { x += q[0]; z += q[1]; }); return [x / p.outer.length, z / p.outer.length]; };
  const north = real ? real.haram.map(partC).sort((a, b) => a[1] - b[1])[0] : null;
  const pal = real?.marks?.['Al Safa Royal Palace'];
  const EXTRA = {
    safa: V3(MASA.MX, 0, MASA.SAFA + 4), marwa: V3(MASA.MX, 0, MASA.MARWA - 4), green: V3(MASA.MX, 0, (MASA.G1 + MASA.G2) / 2),
    masaMid: V3(MASA.MX, 0, (MASA.SAFA + MASA.MARWA) / 2), carts: V3(MASA.MX, 0, MASA.SAFA * .6 + MASA.MARWA * .4),
    clock: city?.abraj ? V3(city.abraj.x, 0, city.abraj.z) : V3(-40, 0, 330),
    omar: real?.omar ? V3(real.omar[0], 0, real.omar[1]) : V3(-300, 0, 120),
    qubais: pal ? V3(pal[0] + 40, 0, pal[1]) : V3(250, 0, 40),
    expansion: north ? V3(north[0], 0, north[1]) : V3(-110, 0, -175),
  };
  // محطات الحافلات: مواضع تقريبية اختيرت في أقرب بقعة خالية ومستوية [x, z, الارتفاع، الاتجاه]
  const BUS = { 'bus-ali': [215, -110, 0, 4.66], 'bus-amir': [122, -346, 0, 4.37], 'bus-aziz': [-4, 234, 2.06, -2.64], 'bus-jarwal': [-711, -673, 35.8, -.76], 'bus-masafi': [-50, 430, 20.65, -1.16], 'bus-kaaba-e': [-518, -244, 0, -.44], 'bus-kaaba-w': [-604, -328, 0, -4.69], 'bus-bakhsh': [255, 640, 57.1, -.67] };
  {
    for (const [id, [x, z, y, rot]] of Object.entries(BUS)) { const v = V3(x, real ? y : 0, z); EXTRA[id] = v; ARC.busStation(eng.scene, v, byBus(id), { canvasTex, rot }); }
    // منتظرون عند المحطات
    const ids = Object.keys(BUS), per = 12, C = GL.crowd ? realCrowd(GL.crowd, ids.length * per, { mix: { mi: .3, f: .4, th: .3 }, quality: 'low' }) : GL.person ? crowdFrom(GL.person, ids.length * per, { mixed: true, quality: 'low' }) : null;
    if (C) { eng.scene.add(C.mesh, ...C.extra); const r = rng(11); ids.forEach((id, i) => { const v = EXTRA[id], a = BUS[id][3]; for (let j = 0; j < per; j++) { const lx = -14 + r() * 28, lz = -3.9 + r() * 3.2; C.set(i * per + j, v.x + lx * Math.cos(a) + lz * Math.sin(a), v.y + .23, v.z - lx * Math.sin(a) + lz * Math.cos(a), a + Math.PI + (r() - .5) * 2, .93 + r() * .12); } }); C.commit(); }
  }
  function byBus(id) { return PLACES.find(p => p.id === id).name; }
  const STREETS_ = real?.streets?.length ? real.streets.slice(0, 10).map((st, i) => ({ id: 's' + i, name: st.name, pts: st.pts, text: (STREETS.find(o => st.name.includes(o.name.replace(/^(شارع|طريق) /, '')))?.text) || `من الطرق الرئيسية قرب المسجد الحرام، بطول نحو ${arNum(Math.round(st.len / 50) * 50)} متر في نطاق المشهد.` })) : STREETS;
  const groundY = city?.ground || (() => 0); eng.fp.ground = groundY; eng.fp.bounds = 700; eng.fp.center = V3(0, 0, 0); eng.fp.speed = 4; eng.fp.eye = 1.65;
  eng.orbit.maxDistance = 2600; eng.orbit.minDistance = 4;
  const HOME = real ? { cam: V3(520, 560, 900), target: V3(-40, 0, -60) } : { cam: V3(330, 420, 560), target: V3(0, 0, -20) };
  eng.camera.position.copy(HOME.cam); eng.orbit.target.copy(HOME.target);
  setMode('orbit');
  const timers = new Set();
  const later = (fn, ms) => { const id = setTimeout(() => { timers.delete(id); fn(); }, ms); timers.add(id); return id; };

  // ---------- المواضع ----------
  const gateById = Object.fromEntries((city?.gates || GATES.map(g => ({ ...g, ...gatePlace(g), num: g.n }))).map(g => [g.n, g]));
  const byId = Object.fromEntries(PLACES.map(p => [p.id, p]));
  const farOf = (p) => real?.far?.[p.id] || p.far;
  // مواضع مبنية بعيدة (جبل النور، ثور، المعلاة) في مكانها الحقيقي
  const SITE = real ? sites({ scene: eng.scene, GL, canvasTex, ground: groundY, terrain: city.walkable, H: heightOf(eng.scene.getObjectByName('TerrainOuter')) }, k.low) : null;
  const isSite = (p) => !!(p && SITE?.has(p.id));
  const pointOf = (p) => {
    if (p.id === 'maala' && SITE) return V3(610, groundY(610, -700) + 12, -700);
    if (p.far) { const [dx, dz] = dirXZ(farOf(p)[0]); return V3(dx * 1350, 230, dz * 1350); }
    const a = p.at, v = typeof a === 'string' ? (H[a] || EXTRA[a]) : V3(a[0], 0, a[1]);
    return V3(v.x, (p.y ?? 1) + (p.bus ? v.y : 0), v.z);
  };
  let siteNear = false;
  const viewOf = (p) => {
    if (isSite(p)) return SITE.open(p.id)[siteNear ? 'cave' : 'wide'];
    const t = pointOf(p);
    if (p.far) { const [dx, dz] = dirXZ(farOf(p)[0]); return { target: t.clone().setY(120), cam: V3(-dx * 260, 190, -dz * 260) }; }
    if (p.bus) { const a = BUS[p.id][3], s = Math.sin(a), c = Math.cos(a); return { target: t.clone().add(V3(s * 5, .5, c * 5)), cam: V3(t.x + s * 38 + c * 15, t.y + 7, t.z + c * 38 - s * 15) }; }
    const v = p.view || { d: 30, h: 14 };
    if (Array.isArray(v)) return { target: t, cam: t.clone().add(V3(...v)) };
    let dx = t.x, dz = t.z; const l = Math.hypot(dx, dz); if (l < 1) { dx = .55; dz = .83; } else { dx /= l; dz /= l; }
    return { target: t, cam: V3(t.x + dx * v.d - dz * (v.side || 0), t.y + v.h, t.z + dz * v.d + dx * (v.side || 0)) };
  };
  const gateView = (g) => ({ target: V3(g.x, 9, g.z), cam: V3(g.x + g.dx * 55 - g.dz * 18, 22, g.z + g.dz * 55 + g.dx * 18) });
  const streetView = (s) => {
    if (s.pts) { const m = s.pts[Math.floor(s.pts.length / 2)], a = s.pts[0], b = s.pts[s.pts.length - 1]; const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / l, nz = (b[0] - a[0]) / l; return { target: V3(m[0], 0, m[1]), cam: V3(m[0] + nx * 260, 220, m[1] + nz * 260) }; }
    const [dx, dz] = dirXZ(s.ang); return { target: V3(dx * 520, 0, dz * 520), cam: V3(dx * 220 - dz * 160, 230, dz * 220 + dx * 160) }; };
  const gateTitle = (g) => g.num != null ? `باب ${arNum(g.num)} — ${g.name}` : g.name;

  // ---------- العلامات في المشهد ----------
  const pinTexCache = new Map();
  const pinTex = (glyph, gold) => {
    const key = glyph + gold; if (pinTexCache.has(key)) return pinTexCache.get(key);
    const tx = canvasTex(128, 160, (g, w) => {
      g.fillStyle = 'rgba(0,0,0,.28)'; g.beginPath(); g.ellipse(64, 150, 18, 6, 0, 0, Math.PI * 2); g.fill();
      g.beginPath(); g.moveTo(64, 148); g.bezierCurveTo(40, 112, 10, 90, 10, 60); g.arc(64, 60, 54, Math.PI, 0); g.bezierCurveTo(118, 90, 88, 112, 64, 148); g.closePath();
      g.fillStyle = gold ? '#c9a227' : '#0b4d3a'; g.fill(); g.lineWidth = 6; g.strokeStyle = gold ? '#fff3c4' : '#c9a227'; g.stroke();
      g.fillStyle = gold ? '#1b1405' : '#fff'; g.font = `bold ${String(glyph).length > 2 ? 40 : 52}px 'Tajawal',sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(glyph, 64, 64);
    });
    pinTexCache.set(key, tx); return tx;
  };
  const pins = new THREE.Group(); eng.scene.add(pins);
  const makePin = (glyph, pos, data, gold = false) => {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: pinTex(glyph, gold), depthTest: false, transparent: true, sizeAttenuation: false }));
    s.center.set(.5, .02); s.scale.set(.05, .0625, 1); s.position.copy(pos); s.renderOrder = 20; s.userData = data; pins.add(s); return s;
  };
  let selLabel = null;
  const showLabel = (text, pos) => {
    if (selLabel) { selLabel.parent?.remove(selLabel); selLabel = null; }
    if (!text) return;
    selLabel = label(text, { size: 1 }); selLabel.material.sizeAttenuation = false; selLabel.center.set(.5, -1.05);
    selLabel.scale.set(.2, .05, 1); selLabel.position.copy(pos); selLabel.renderOrder = 21; eng.scene.add(selLabel);
  };
  // حلقة وشعاع ذهبي يبيّن المكان المختار
  const hl = new THREE.Group(); hl.visible = false; eng.scene.add(hl);
  const hlRing = new THREE.Mesh(new THREE.RingGeometry(2, 2.6, 48), new THREE.MeshBasicMaterial({ color: 0xffd24a, transparent: true, opacity: .9, depthWrite: false }));
  hlRing.rotation.x = -Math.PI / 2; hlRing.position.y = .06; hl.add(hlRing);
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(.35, .35, 60, 10, 1, true), new THREE.MeshBasicMaterial({ color: 0xffe08a, transparent: true, opacity: .28, depthWrite: false, blending: THREE.AdditiveBlending }));
  beam.position.y = 30; hl.add(beam);
  const highlight = (pos, size = 1) => { if (!pos) { hl.visible = false; return; } hl.visible = true; hl.position.set(pos.x, Math.abs(pos.x) + Math.abs(pos.z) > 260 ? groundY(pos.x, pos.z) : 0, pos.z); hl.scale.setScalar(size); };

  let cat = store.get('xpCat', 'first'); if (!CATS.some(c => c.id === cat)) cat = 'first';
  const placesIn = (c) => PLACES.filter(p => p.cats.includes(c));
  function rebuildPins() {
    pins.clear();
    if (cat === 'gates') (city?.gates || []).forEach(g => makePin(g.num != null ? arNum(g.num) : 'ب', V3(g.x, 22, g.z), { kind: 'gate', id: g.n }, true));
    placesIn(cat).forEach((p, i) => makePin(arNum(i + 1), pointOf(p).add(V3(0, p.far ? 0 : 2.5, 0)), { kind: 'place', id: p.id }));
    if (meet()) { const m = meetPoint(); if (m) makePin('ل', m.clone().setY(m.y + 3), { kind: 'meet' }, true); }
  }

  // ---------- نقطة اللقاء ----------
  const meet = () => store.get('xpMeet', null);
  const meetPoint = () => { const m = meet(); if (!m) return null; if (m.target) return V3(...m.target); const g = gateById[m.gate]; return g ? V3(g.x, 1, g.z) : null; };
  const meetText = (m) => { const g = gateById[m.gate]; const where = g ? gateTitle(g) : (m.other || 'مكان محدد'); return `نقطة اللقاء في المسجد الحرام: ${where}${m.floor ? '، ' + m.floor : ''}${m.time ? '، الساعة ' + m.time : ''}${m.note ? '. ' + m.note : ''}`; };

  // ---------- الكاميرا ----------
  let tour = null, trainer = null, xpStop = () => {};
  const fly = (v, dur = 2.2) => { if (eng.mode !== 'orbit') setMode('orbit');
    // الانتقال بين مكة والجبال البعيدة: قفزة ثم اقتراب، بدل عبور عدة كيلومترات في ثانيتين
    if (v.cam.distanceTo(eng.camera.position) > 2200) { const b = v.cam.clone().sub(v.target).normalize().multiplyScalar(420); eng.camera.position.copy(v.cam).add(b).setY(v.cam.y + 200); eng.orbit.target.copy(v.target); } eng.flyTo(v.cam, v.target, dur); };
  const skyM = eng.scene.children.find(o => o.userData.sky);
  let siteH = null; const atSite = (p) => { siteH = isSite(p) ? SITE.open(p.id).h || groundY : null; };
  // عند الجبال البعيدة تُخفى المدينة والحشود (إلا التضاريس وأبراج البيت) تخفيفاً على الجهاز
  let off = null; const thin = (far) => {
    if (far && !off) { off = []; const hide = (o) => { if (o.visible) { o.visible = false; off.push(o); } };
      eng.scene.children.forEach(o => { if (o.isLight || o.userData.sky || o.name.startsWith('site-') || o.userData.abraj || o === pins) return; let T = false; o.traverse(m => { if (/^Terrain/.test(m.name)) T = true; }); if (!T) hide(o); else o.traverse(m => { if (m.isMesh && !/^Terrain/.test(m.name)) hide(m); }); }); }
    if (!far && off) { off.forEach(o => { o.visible = true; }); off = null; }
  };
  eng.updaters.add(() => { const c = eng.camera.position; thin(Math.hypot(c.x, c.z) > 2600); if (skyM) { const far = Math.hypot(c.x, c.z) > 1500; skyM.position.set(far ? c.x : 0, 0, far ? c.z : 0); } if (siteH && eng.mode === 'orbit' && !eng.fly) { const y = siteH(c.x, c.z) + 1.3; if (c.y < y) c.y = y; } });
  const clearAt = (p) => { eng.scene.userData.clear = p?.clear ? { x: pointOf(p).x, z: pointOf(p).z, r: p.clear } : null; };
  const goHome = () => { clearAt(null); SITE?.hide(); atSite(null); pins.visible = true; stopTrainer(); highlight(null); showLabel(null); fly(HOME, 2.4); };

  // ---------- الشرح الصوتي ----------
  let speakingEl = null;
  const stopSpeak = () => { N.stop(); speakingEl?.classList.remove('on'); speakingEl = null; };
  const speak = (text, el, onend) => {
    stopSpeak();
    if (!N.supported()) { onend?.(false); return false; }
    const ok = N.speak(text, { onend: () => { el?.classList.remove('on'); if (speakingEl === el) speakingEl = null; onend?.(true); } });
    if (ok) { speakingEl = el; el?.classList.add('on'); } else onend?.(false);
    return ok;
  };

  // ---------- الواجهة ----------
  const xp = $('#xp'), over = $('#xpOver'), body = $('#xpBody');
  xp.hidden = false; over.hidden = false;
  let tab = store.get('xpTab', 'places');
  const TABS = [['places', 'المعالم'], ['tours', 'الجولات'], ['map', 'الخريطة'], ['guide', 'العمرة'], ['walk', 'تدرّب'], ['services', 'الخدمات']];
  if (!TABS.some(t => t[0] === tab)) tab = 'places';
  $('#xpBar').innerHTML = TABS.map(([id, n]) => `<button data-tab="${id}" class="${id === tab ? 'on' : ''}">${ICON[id]}<span>${n}</span></button>`).join('');
  let sel = null;   // { kind, id }
  const WAVE = Array.from({ length: 26 }, (_, i) => `<i style="--h:${(30 + Math.abs(Math.sin(i * 1.7) * 55 + Math.sin(i * .6) * 15)).toFixed(0)}%;--d:${(i % 7) * .08}s"></i>`).join('');
  const player = (txt) => `<div class="xp-player" data-say="${esc(txt)}"><button class="xp-play" aria-label="استمع للشرح">${ICON.play}${ICON.stop}</button><div class="xp-wave">${WAVE}</div><span>الشرح الصوتي</span></div>`;

  function cardHTML() {
    if (!sel) return '';
    let h = '', acts = '';
    if (sel.kind === 'place') {
      const p = byId[sel.id], list = placesIn(cat), i = list.indexOf(p);
      h = `<span class="xp-kicker">${p.cats.map(c => esc(CATS.find(x => x.id === c).name)).join(' · ')}</span><h3>${esc(p.name)}</h3><p class="xp-short">${esc(p.short)}</p>${player(p.name + '. ' + p.text)}<p class="xp-text">${esc(p.text)}</p>`;
      if (p.umrah != null) acts += `<button class="btn sm" data-act="umrah" data-i="${p.umrah}">${ICON.guide}<span>الخطوة في جولة العمرة</span></button>`;
      if (p.hajj) { h += `<p class="xp-text muted">العلامة في المشهد تدل على جهة ${esc(p.name)} من المسجد الحرام.</p>`; acts += `<button class="btn sm primary" data-act="hajj" data-i="${p.step || 0}">${ICON.route}<span>ادخل مشهد ${esc(p.name)}</span></button>`; }
      if (isSite(p)) acts += `<button class="btn sm primary" data-act="site" data-n="${siteNear ? 0 : 1}">${ICON.eye}<span>${siteNear ? (p.id === 'maala' ? 'المقبرة كاملة' : 'الجبل كاملاً') : (p.id === 'maala' ? 'انزل إلى المقبرة' : 'اقترب من الغار')}</span></button>`;
      if (p.id === 'mataf') acts += `<button class="btn sm" data-act="train" data-t="tawaf">${ICON.walk}<span>تدريب الطواف</span></button>`;
      if (p.id === 'safa' || p.id === 'green') acts += `<button class="btn sm" data-act="train" data-t="sai">${ICON.walk}<span>تدريب السعي</span></button>`;
      if (i >= 0) acts += `<span class="xp-nav"><button class="btn sm icon" data-act="step" data-d="-1" ${i === 0 ? 'disabled' : ''} aria-label="السابق">${ICON.prev}</button><small>${arNum(i + 1)} من ${arNum(list.length)}</small><button class="btn sm icon" data-act="step" data-d="1" ${i === list.length - 1 ? 'disabled' : ''} aria-label="التالي">${ICON.next}</button></span>`;
    } else if (sel.kind === 'gate') {
      const g = gateById[sel.id];
      h = `<span class="xp-kicker">${esc(g.side)}</span><h3>${esc(gateTitle(g))}</h3><p class="xp-text">${esc(g.text)}${real ? '' : ' الموقع في المشهد تقريبي.'}</p>`;
      acts = `<button class="btn sm" data-act="meetgate" data-n="${g.n}">${ICON.flag}<span>اجعله نقطة اللقاء</span></button>`;
    } else if (sel.kind === 'street') {
      const s = STREETS_.find(x => x.id === sel.id);
      h = `<span class="xp-kicker">${real ? 'الشوارع — من OpenStreetMap' : 'الشوارع (موقع تقريبي)'}</span><h3>${esc(s.name)}</h3><p class="xp-text">${esc(s.text)}</p>`;
    }
    return `<div class="xp-card">${h}<div class="xp-acts">${acts}<button class="btn sm ghost" data-act="close">${ICON.x}<span>إغلاق</span></button></div></div>`;
  }

  function select(kind, id, { flyIt = true, scroll = true } = {}) {
    xpStop();
    stopSpeak(); sel = { kind, id };
    let v, pos, name, size = 1; siteNear = false;
    clearAt(kind === 'place' ? byId[id] : null);
    if (kind === 'place') { const p = byId[id]; v = viewOf(p); pos = p.far ? null : pointOf(p); name = p.name; size = p.id === 'kaaba' ? 4 : p.id === 'clock' ? 30 : p.id === 'omar' || p.id === 'expansion' ? 25 : p.id === 'qubais' ? 20 : p.id === 'mataf' ? 10 : 1; if (!p.cats.includes(cat)) { cat = p.cats[0]; store.set('xpCat', cat); rebuildPins(); } }
    if (kind === 'gate') { const g = gateById[id]; v = gateView(g); pos = V3(g.x, 1, g.z); name = g.num != null ? `باب ${arNum(g.num)}` : g.name; size = 3; }
    if (kind === 'street') { const s = STREETS_.find(x => x.id === id); v = streetView(s); pos = v.target; name = s.name; size = 8; }
    if (flyIt && v) fly(v);
    const P0 = kind === 'place' ? byId[id] : null; if (!isSite(P0)) SITE?.hide(); atSite(P0);
    const close = kind === 'place' && (byId[id].clear || isSite(byId[id]));   // عن قرب: يُعرض المعلم وحده بلا علامات فوقه
    pins.visible = !close;
    if (close) { highlight(null); showLabel(null); } else { highlight(pos, size); showLabel(name, pos ? pos.clone().setY((pos.y || 1) + 3) : v?.target); }
    if (tab !== 'places') setTab('places', false); else render();
    if (scroll) host.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  // ---------- التبويبات ----------
  function setTab(t, r = true) { tab = t; store.set('xpTab', t); $$('#xpBar button').forEach(b => b.classList.toggle('on', b.dataset.tab === t)); if (t !== 'walk' && trainer?.watch) setWatch(false); render(); }
  function render() {
    stopSpeak();
    if (tab === 'places') body.innerHTML = placesHTML();
    else if (tab === 'map') body.innerHTML = mapHTML();
    else if (tab === 'tours') body.innerHTML = toursHTML();
    else if (tab === 'guide') body.innerHTML = guideHTML();
    else if (tab === 'walk') body.innerHTML = walkHTML();
    else body.innerHTML = servicesHTML();
    if (tab === 'walk') paintTrainer();
  }
  function placesHTML() {
    const chips = `<div class="xp-chips" role="tablist">${CATS.map(c => `<button data-cat="${c.id}" class="${c.id === cat ? 'on' : ''}">${esc(c.name)}</button>`).join('')}</div>`;
    const list = placesIn(cat);
    const items = list.map((p, i) => `<button class="xp-item ${sel?.kind === 'place' && sel.id === p.id ? 'on' : ''}" data-place="${p.id}"><b class="xp-num">${arNum(i + 1)}</b><span><strong>${esc(p.name)}</strong><small>${esc(p.short)}</small></span></button>`).join('');
    const gates = cat === 'gates' ? (city?.gates || []).map(g => `<button class="xp-item ${sel?.kind === 'gate' && sel.id === g.n ? 'on' : ''}" data-gate="${g.n}"><b class="xp-num gold">${g.num != null ? arNum(g.num) : ICON.gate}</b><span><strong>${esc(g.name)}</strong><small>${esc(g.side)}</small></span></button>`).join('') : '';
    const streets = cat === 'city' ? STREETS_.map(s => `<button class="xp-item ${sel?.kind === 'street' && sel.id === s.id ? 'on' : ''}" data-street="${s.id}"><b class="xp-num">${ICON.street}</b><span><strong>${esc(s.name)}</strong><small>${esc(s.text)}</small></span></button>`).join('') : '';
    return `${chips}${cardHTML()}<div class="xp-list">${gates}${items}${streets}</div><p class="xp-foot">${arNum(list.length + (cat === 'gates' ? (city?.gates || []).length : 0) + (cat === 'city' ? STREETS_.length : 0))} محطة في هذا التصنيف · المواقع تمثيلية تقريبية</p>`;
  }

  // ---------- الخريطة العلوية ----------
  let mapZoom = store.get('xpZoom', 'haram');
  function realMapHTML() {
    const big = mapZoom !== 'haram', vb = big ? '-1600 -1600 3200 3200' : '-520 -700 860 1120', sw = big ? 6 : 2.2;
    const poly = (p) => p.map(q => q[0].toFixed(0) + ' ' + q[1].toFixed(0)).join(' ');
    const hp = real.haram.map(p => `<path class="m-haram" d="M${poly(p.outer)}Z${p.holes.map(h => 'M' + poly(h) + 'Z').join('')}" fill-rule="evenodd"/>`).join('');
    const bld = real.bld.map(p => `<polygon class="m-tower" points="${poly(p)}"/>`).join('');
    const rd = STREETS_.filter(x => x.pts).map(x => `<polyline class="m-road" points="${poly(x.pts)}" stroke-width="${big ? 22 : 14}" fill="none" data-street="${x.id}"/>`).join('');
    const st = H.stone, ya = H.yamani, mq = H.maqam;
    const gates = (city?.gates || []).map(g => `<g class="m-gate" data-gate="${g.n}" transform="translate(${g.x.toFixed(1)} ${g.z.toFixed(1)}) scale(${sw})"><circle r="11"/><text dy="4">${g.num != null ? arNum(g.num) : 'ب'}</text></g>`).join('');
    const placesM = PLACES.filter(p => !p.far).map(p => { const v = pointOf(p); return `<g class="m-pt ${sel?.kind === 'place' && sel.id === p.id ? 'on' : ''}" data-place="${p.id}" transform="translate(${v.x.toFixed(1)} ${v.z.toFixed(1)}) scale(${sw})"><circle r="5.5"/></g>`; }).join('');
    const mp = meetPoint();
    const meetM = mp ? `<g class="m-meet" transform="translate(${mp.x.toFixed(1)} ${mp.z.toFixed(1)}) scale(${sw})"><path d="M0 -16 L5 -5 L16 -4 L8 4 L10 15 L0 9 L-10 15 L-8 4 L-16 -4 L-5 -5Z"/></g>` : '';
    const ab = real.abraj ? `<rect x="${real.abraj.bounds[0]}" y="${real.abraj.bounds[1]}" width="${real.abraj.bounds[2] - real.abraj.bounds[0]}" height="${real.abraj.bounds[3] - real.abraj.bounds[1]}" class="m-bld abraj" data-place="clock"/>` : '';
    const [nx, ny] = big ? [1450, -1450] : [290, -640];
    return `<div class="xp-maptools"><div class="seg"><button data-zoom="haram" class="${!big ? 'on' : ''}">المسجد الحرام</button><button data-zoom="city" class="${big ? 'on' : ''}">مكة</button></div><small>المخطط والمباني والشوارع من OpenStreetMap</small></div>
    <div class="xp-map"><svg viewBox="${vb}" id="xpSvg" role="img" aria-label="خريطة المسجد الحرام وما حوله من البيانات الحقيقية">
      <rect x="-2000" y="-2000" width="4000" height="4000" class="m-bg"/>
      ${rd}${bld}${ab}${hp}
      <circle r="64" class="m-mataf"/>
      <rect x="${MASA.MX - 14}" y="${MASA.MARWA - 12}" width="28" height="${MASA.SAFA - MASA.MARWA + 22}" class="m-masa" data-place="green"/>
      <rect x="${MASA.MX - 13}" y="${MASA.G2}" width="26" height="${MASA.G1 - MASA.G2}" class="m-green"/>
      <rect x="-6" y="-5" width="12" height="10" class="m-kaaba" transform="rotate(${(45 + real.phi / D).toFixed(1)})" data-place="kaaba"/>
      <circle cx="${st.x}" cy="${st.z}" r="2.4" class="m-stone"/><circle cx="${ya.x}" cy="${ya.z}" r="2" class="m-yam"/><circle cx="${mq.x}" cy="${mq.z}" r="2.2" class="m-maq"/>
      ${placesM}${gates}${meetM}
      <g id="xpCamMk" class="m-cam"><path d="M0 -14 L9 10 L0 5 L-9 10Z"/></g>
      <g class="m-n" transform="translate(${nx} ${ny}) rotate(${(real.phi / D).toFixed(1)}) scale(${sw})"><circle r="16"/><path d="M0 -11 L5 4 L0 1 L-5 4Z"/><text y="-19">ش</text></g>
    </svg></div>
    <div class="xp-legend"><span><i class="lg-k"></i>الكعبة</span><span><i class="lg-g"></i>رقم الباب</span><span><i class="lg-m"></i>المسعى</span><span><i class="lg-c"></i>موقعك في المشهد</span>${mp ? '<span><i class="lg-meet"></i>نقطة اللقاء</span>' : ''}</div>`;
  }
  function mapHTML() {
    if (real) return realMapHTML();
    const vb = mapZoom === 'haram' ? '-300 -330 640 720' : '-1300 -1300 2600 2600';
    const sw = mapZoom === 'haram' ? 1.7 : 5.5;
    const roads = STREETS.map(s => { const [dx, dz] = dirXZ(s.ang); return `<line x1="${dx * RING1}" y1="${dz * RING1}" x2="${dx * 1700}" y2="${dz * 1700}" class="m-road" stroke-width="26"/>`; }).join('')
      + `<circle r="${RING1}" class="m-road" stroke-width="24" fill="none"/><circle r="${RING2}" class="m-road" stroke-width="30" fill="none"/>`;
    const towers = (city?.towers || []).map(t => `<rect x="${(t.x - t.s / 2).toFixed(1)}" y="${(t.z - t.s / 2).toFixed(1)}" width="${t.s.toFixed(1)}" height="${t.s.toFixed(1)}" class="m-tower" transform="rotate(${(-angOf(t.x, t.z)).toFixed(0)} ${t.x.toFixed(1)} ${t.z.toFixed(1)})"/>`).join('');
    const [e0x, e0z] = dirXZ(EXP.a0), [e1x, e1z] = dirXZ(EXP.a1);
    const exp = `<path class="m-bld" d="M${e0x * EXP.r0} ${e0z * EXP.r0} L${e0x * EXP.r1} ${e0z * EXP.r1} A${EXP.r1} ${EXP.r1} 0 0 0 ${e1x * EXP.r1} ${e1z * EXP.r1} L${e1x * EXP.r0} ${e1z * EXP.r0} A${EXP.r0} ${EXP.r0} 0 0 1 ${e0x * EXP.r0} ${e0z * EXP.r0}Z"/>`;
    const st = H.stone, ya = H.yamani, mq = H.maqam;
    const gates = (city?.gates || []).map(g => `<g class="m-gate" data-gate="${g.n}" transform="translate(${g.x.toFixed(1)} ${g.z.toFixed(1)}) scale(${sw})"><circle r="11"/><text dy="4">${arNum(g.n)}</text></g>`).join('');
    const placesM = PLACES.filter(p => !p.far).map(p => { const v = pointOf(p); return `<g class="m-pt ${sel?.kind === 'place' && sel.id === p.id ? 'on' : ''}" data-place="${p.id}" transform="translate(${v.x.toFixed(1)} ${v.z.toFixed(1)}) scale(${sw})"><circle r="5.5"/></g>`; }).join('');
    const mp = meetPoint();
    const meetM = mp ? `<g class="m-meet" transform="translate(${mp.x.toFixed(1)} ${mp.z.toFixed(1)}) scale(${sw})"><path d="M0 -16 L5 -5 L16 -4 L8 4 L10 15 L0 9 L-10 15 L-8 4 L-16 -4 L-5 -5Z"/></g>` : '';
    return `<div class="xp-maptools"><div class="seg"><button data-zoom="haram" class="${mapZoom === 'haram' ? 'on' : ''}">المسجد الحرام</button><button data-zoom="city" class="${mapZoom === 'city' ? 'on' : ''}">مكة والجبال</button></div><small>اضغط على أي علامة للانتقال إليها</small></div>
    <div class="xp-map"><svg viewBox="${vb}" id="xpSvg" role="img" aria-label="خريطة علوية للمسجد الحرام وما حوله">
      <rect x="-2000" y="-2000" width="4000" height="4000" class="m-bg"/>
      <circle r="1700" class="m-mtn"/><circle r="700" class="m-cityb"/>
      ${roads}${towers}
      <rect x="${ABRAJ.x - ABRAJ.hw}" y="${ABRAJ.z - ABRAJ.hd}" width="${ABRAJ.hw * 2}" height="${ABRAJ.hd * 2}" class="m-bld abraj" data-place="clock"/>
      <ellipse cx="${QUBAIS.x}" cy="${QUBAIS.z}" rx="120" ry="100" class="m-hill" data-place="qubais"/>
      <circle r="276" class="m-plaza"/>${exp}
      <circle r="150.4" class="m-haram"/><circle r="76" class="m-ring"/><circle r="64" class="m-mataf"/>
      <rect x="${MASA.MX - 14}" y="${MASA.MARWA - 12}" width="28" height="${MASA.SAFA - MASA.MARWA + 22}" class="m-masa" data-place="green"/>
      <rect x="${MASA.MX - 13}" y="${MASA.G2}" width="26" height="${MASA.G1 - MASA.G2}" class="m-green"/>
      <rect x="-6" y="-5" width="12" height="10" class="m-kaaba" transform="rotate(45)" data-place="kaaba"/>
      <path d="${hijrD()}" class="m-hijr"/>
      <line x1="${st.x}" y1="${st.z}" x2="${st.x * 4.6}" y2="${st.z * 4.6}" class="m-start"/>
      <circle cx="${st.x}" cy="${st.z}" r="2.4" class="m-stone"/><circle cx="${ya.x}" cy="${ya.z}" r="2" class="m-yam"/><circle cx="${mq.x}" cy="${mq.z}" r="2.2" class="m-maq"/>
      ${placesM}${gates}${meetM}
      <g id="xpCamMk" class="m-cam"><path d="M0 -14 L9 10 L0 5 L-9 10Z"/></g>
      <g class="m-n" transform="translate(${mapZoom === 'haram' ? 300 : 1180} ${mapZoom === 'haram' ? -300 : -1180}) scale(${sw})"><circle r="16"/><path d="M0 -11 L5 4 L0 1 L-5 4Z"/><text y="-19">ش</text></g>
    </svg></div>
    <div class="xp-legend"><span><i class="lg-k"></i>الكعبة</span><span><i class="lg-s"></i>بداية الطواف</span><span><i class="lg-g"></i>رقم الباب</span><span><i class="lg-m"></i>المسعى</span><span><i class="lg-c"></i>موقعك في المشهد</span>${mp ? '<span><i class="lg-meet"></i>نقطة اللقاء</span>' : ''}</div>`;
  }
  function hijrD() { const [a, c1, c2, b] = H.hijrW; return `M${a.x.toFixed(2)} ${a.z.toFixed(2)} C${c1.x.toFixed(2)} ${c1.z.toFixed(2)} ${c2.x.toFixed(2)} ${c2.z.toFixed(2)} ${b.x.toFixed(2)} ${b.z.toFixed(2)}`; }
  const camMk = () => {
    const g = $('#xpCamMk'); if (!g) return;
    const c = eng.camera.position, d = V3(); eng.camera.getWorldDirection(d);
    const sc = real ? (mapZoom === 'haram' ? 2.2 : 6) : (mapZoom === 'haram' ? 1.7 : 5.5);
    g.setAttribute('transform', `translate(${c.x.toFixed(1)} ${c.z.toFixed(1)}) rotate(${(Math.atan2(d.x, -d.z) / D).toFixed(0)}) scale(${sc})`);
  };
  const camIv = setInterval(() => { if (tab === 'map') camMk(); }, 350);

  // ---------- الجولات والأدلة الصوتية والاختبار ----------
  let tSub = 'walks', quiz = null;
  const AUDIO = [['المعالم', PLACES.filter(p => !p.bus).map(p => [p.name, `${p.name}. ${p.text}`, p.id])], ['محطات الحافلات', PLACES.filter(p => p.bus).map(p => [p.name, `${p.name}. ${p.text}`, p.id])], ['العمرة خطوة بخطوة', UMRAH.map((s, i) => [s.t, `الخطوة ${ORD[i]}: ${s.t}. ${s.d}`, s.to])], ['جولات المشي', WALKS.flatMap(w => w.s.map(x => [`${w.name}: ${x[1]}`, `${x[1]}. ${x[2]}`, null]))]];
  function toursHTML() {
    const n = AUDIO.reduce((a, g) => a + g[1].length, 0);
    let h = `<div class="xp-chips">${[['walks', 'امشِ معنا'], ['audio', `الأدلة الصوتية (${arNum(n)})`], ['quiz', 'اختبر فهمك']].map(([id, t]) => `<button data-tsub="${id}" class="${id === tSub ? 'on' : ''}">${t}</button>`).join('')}</div>`;
    if (tSub === 'walks') h += `<div class="xp-two"><button class="xp-hero" data-act="first">${ICON.play}<span><b>أول زيارة؟ ابدأ هنا</b><small>أهم المعالم بالترتيب مع شرح صوتي</small></span></button><button class="xp-hero alt" data-act="cine">${ICON.eye}<span><b>الجولة السينمائية</b><small>لقطات هادئة من السماء إلى الكعبة</small></span></button></div>
      <h3 class="xp-h">جولات المشي</h3><p class="xp-short">اختر طريقاً، وستمشي شخصيتك وفوقها كلمة «أنت»، وتتوقف عند كل محطة لتشرحها لك.</p>
      <div class="xp-list">${WALKS.map((w, i) => `<button class="xp-item" data-act="walkgo" data-i="${i}"><b class="xp-num">${ICON.walk}</b><span><strong>${esc(w.name)}</strong><small>${esc(w.note)} · ${arNum(w.s.length)} محطات</small></span></button>`).join('')}</div>`;
    else if (tSub === 'audio') h += AUDIO.map(([g, L]) => `<h3 class="xp-h">${g} <small>${arNum(L.length)}</small></h3><div class="xp-audio">${L.map(([t, say, id]) => `<div class="xp-player mini" data-say="${esc(say)}"><button class="xp-play" aria-label="استمع: ${esc(t)}">${ICON.play}${ICON.stop}</button><span>${esc(t)}</span>${id ? `<button class="btn xs ghost" data-place="${id}">${ICON.eye}<span>المكان</span></button>` : ''}</div>`).join('')}</div>`).join('');
    else {
      if (!quiz) quiz = { i: 0, ok: 0, pick: null };
      const Qs = QUIZ[quiz.i];
      h += !Qs ? `<div class="xp-quiz end"><b>${arNum(quiz.ok)} من ${arNum(QUIZ.length)}</b><p>${quiz.ok === QUIZ.length ? 'ممتاز، أنت جاهز لعمرتك.' : quiz.ok >= QUIZ.length * .6 ? 'جيد. راجع ما أخطأت فيه ثم أعد الاختبار.' : 'ابدأ بجولة «أول زيارة» ثم أعد الاختبار.'}</p><button class="btn primary" data-act="qAgain">${ICON.reset}<span>أعد الاختبار</span></button></div>`
        : `<div class="xp-quiz"><small>السؤال ${arNum(quiz.i + 1)} من ${arNum(QUIZ.length)}</small><h3>${esc(Qs[0])}</h3>${Qs[1].map((o, j) => `<button class="xp-opt ${quiz.pick == null ? '' : j === Qs[2] ? 'ok' : j === quiz.pick ? 'no' : ''}" data-act="qPick" data-j="${j}" ${quiz.pick == null ? '' : 'disabled'}>${esc(o)}</button>`).join('')}${quiz.pick == null ? '' : `<p>${quiz.pick === Qs[2] ? '<b>صحيح.</b> ' : '<b>غير صحيح.</b> '}${esc(Qs[3])}</p><div class="xp-acts"><button class="btn sm" data-place="${Qs[4]}">${ICON.eye}<span>شاهد المكان</span></button><button class="btn sm primary" data-act="qNext"><span>التالي</span>${ICON.next}</button></div>`}</div>`;
    }
    return h;
  }

  // ---------- دليل العمرة ----------
  function guideHTML() {
    return `<div class="xp-guide-h"><h3>دليل العمرة خطوة بخطوة</h3><p>عشر خطوات مرتبة؛ اضغط «شاهد المكان» لتنتقل إليه في المشهد، أو افتح الخطوة في جولة العمرة الموجّهة.</p></div><ol class="xp-steps">${UMRAH.map((s, i) => `<li><b class="xp-num">${arNum(i + 1)}</b><div><strong>${esc(s.t)}</strong><p>${esc(s.d)}</p><div class="xp-acts">${s.to || s.gate ? `<button class="btn sm" data-act="see" data-i="${i}">${ICON.eye}<span>شاهد المكان</span></button>` : ''}<button class="btn sm ghost" data-act="umrah" data-i="${s.step}">${ICON.guide}<span>في الجولة الموجّهة</span></button>${s.train ? `<button class="btn sm ghost" data-act="train" data-t="${s.train}">${ICON.walk}<span>${s.train === 'tawaf' ? 'تدريب الطواف' : 'تدريب السعي'}</span></button>` : ''}</div></div></li>`).join('')}</ol>`;
  }

  // ---------- المشي: تدريب الطواف والسعي وعدّاد الأشواط والتجوّل ----------
  let walkSub = store.get('xpWalk', 'tawaf');
  const me = makePerson({ ihram: true }); eng.scene.add(me.root); me.root.visible = false; k.youTag(me);
  const ps = poser(me); me.strideLength?.((ph) => walkCycle(me, ph, 'walk')); ps.now(P.stand);
  let phase = 0;
  const a0 = Math.atan2(-H.stone.z, H.stone.x);
  const fracOf = (pt) => { let f = (Math.atan2(-pt.z, pt.x) - a0) / (Math.PI * 2); f -= Math.floor(f); return f; };
  const fYam = fracOf(H.yamani);
  const tawafPos = (a, r) => V3(Math.cos(a) * r, 0, -Math.sin(a) * r);
  const facing = (from, to) => Math.atan2(-(to.x - from.x), -(to.z - from.z));
  const LAP = { tawaf: 26, sai: 32 };
  // مع مشاهدة الشخص: السرعة الحقيقية (م/ث) بدل الزمن المختصر للمخطط؛ ويُبطئ عند الحجر الأسود ليشير بهدوء
  function paceOf(tr) {
    const s = trainerState();
    if (tr.kind === 'tawaf') return s.f < .03 ? LAP.tawaf * .03 / 4.2 : LAP.tawaf * (s.lap <= 3 && !me.fem ? 1.9 : 1.2) / (Math.PI * 2 * 16.8);
    const go = Math.floor(s.laps) % 2 === 0, z = THREE.MathUtils.lerp(go ? MASA.SAFA : MASA.MARWA, go ? MASA.MARWA : MASA.SAFA, s.f);
    return LAP.sai * (z < MASA.G1 && z > MASA.G2 && !me.fem ? 2.3 : 1.2) / Math.abs(MASA.SAFA - MASA.MARWA);
  }
  function newTrainer(kind) { trainer = { kind, t: 0, run: false, speed: store.get('xpSpeed', 1), watch: false, lastLap: 1, hint: '' }; }
  const g_ = (m, f) => (me.fem ? f : m);
  function stopTrainer() { if (!trainer) return; trainer.run = false; if (trainer.watch) setWatch(false); }
  function setWatch(on) {
    if (!trainer) return;
    trainer.watch = on;
    me.root.visible = on; eng.subject = on ? me : null; eng.scene.userData.hero = on ? me.root.position : null; eng.scene.userData.cam = eng.camera;
    me.setOutfit?.(trainer.kind === 'tawaf' ? 'idtiba' : 'ihram');
    if (on) { highlight(null); showLabel(null); eng.camView = 'near'; setMode('guided'); placeTrainee(); eng.camera.position.copy(me.root.position).add(V3(3, 3, 6)); eng.orbit.target.copy(me.root.position).setY(1.4); }
    else { setMode('orbit'); fly(trainer.kind === 'tawaf' ? viewOf(byId.mataf) : viewOf(byId['masa-floors']), 1.8); }
    paintTrainer();
  }
  function trainerState() {
    const tr = trainer, laps = Math.min(7, tr.t / LAP[tr.kind]), lap = Math.min(7, Math.floor(laps) + 1), f = laps - Math.floor(laps), done = tr.t >= LAP[tr.kind] * 7;
    return { laps, lap: done ? 7 : lap, f: done ? 1 : f, done };
  }
  function placeTrainee() {
    const s = trainerState();
    if (trainer.kind === 'tawaf') {
      const ish = s.f < .03 && !s.done, g = ish ? 0 : (s.f - .03) / .97;   // يقف أثناء الإشارة
      const a = a0 + (Math.floor(s.laps) + g) * Math.PI * 2, r = 16.8, p = tawafPos(a, r);
      me.root.position.copy(p); me.root.rotation.y = ish ? facing(p, H.stone) : facing(p, tawafPos(a + .05, r));
      return { ish };
    }
    const go = Math.floor(s.laps) % 2 === 0;
    const z = go ? THREE.MathUtils.lerp(MASA.SAFA, MASA.MARWA, s.f) : THREE.MathUtils.lerp(MASA.MARWA, MASA.SAFA, s.f);
    me.root.position.set(MASA.MX + (go ? -3 : 3), 0, s.done ? MASA.MARWA : z); me.root.rotation.y = go ? 0 : Math.PI;
    return { z, go };
  }
  function trainerHint() {
    const s = trainerState(), tr = trainer;
    if (tr.kind === 'tawaf') {
      if (s.done) return ['تمّ الطواف', 'أكملت سبعة أشواط. توجّه إلى مقام إبراهيم لصلاة ركعتي الطواف، ثم اشرب من زمزم.'];
      if (s.f < .035) return ['محاذاة الحجر الأسود', g_('يستقبله ويشير إليه بيده اليمنى ويقول: الله أكبر — ثم يبدأ الشوط.', 'تستقبله وتشير إليه بيدها اليمنى وتقول: الله أكبر — ثم تبدأ الشوط.')];
      if (Math.abs(s.f - fYam) < .03) return ['الركن اليماني', g_('يستلمه بيده إن تيسّر بلا تقبيل، ولا يشير إليه إن لم يتيسّر.', 'تستلمه بيدها إن تيسّر بلا مزاحمة ولا تقبيل، ولا تشير إليه إن لم يتيسّر.')];
      if (s.f > fYam) return ['بين الركنين', 'رَبَّنَا آتِنَا فِي الدُّنْيَا حَسَنَةً وَفِي الْآخِرَةِ حَسَنَةً وَقِنَا عَذَابَ النَّارِ'];
      if (s.f > .3 && s.f < .55) return ['من وراء حجر إسماعيل', g_('يطوف من خارج حجر إسماعيل؛ فهو من الكعبة.', 'تطوف من خارج حجر إسماعيل؛ فهو من الكعبة.')];
      if (me.fem) return ['مشي معتاد', 'لا رَمَل على المرأة: تمشي مشيها المعتاد وتذكر الله وتدعو بما تيسّر.'];
      return [s.lap <= 3 ? 'رَمَل' : 'مشي معتاد', s.lap <= 3 ? 'يُسرع الرجل مع تقارب الخطى في الأشواط الثلاثة الأولى، ويذكر الله ويدعو بما تيسّر.' : 'يمشي مشياً معتاداً ويذكر الله ويدعو بما تيسّر.'];
    }
    if (s.done) return ['تمّ السعي عند المروة', g_('أكملت سبعة أشواط وانتهيت عند المروة. بقي الحلق أو التقصير.', 'أكملتِ سبعة أشواط وانتهيتِ عند المروة. بقي التقصير قدر أنملة.')];
    const go = Math.floor(s.laps) % 2 === 0, z = go ? THREE.MathUtils.lerp(MASA.SAFA, MASA.MARWA, s.f) : THREE.MathUtils.lerp(MASA.MARWA, MASA.SAFA, s.f);
    if (s.f < .04) return [go ? 'على الصفا' : 'على المروة', g_('يستقبل القبلة ويرفع يديه، فيوحّد الله ويكبّره ويدعو.', 'تستقبل القبلة وترفع يديها، فتوحّد الله وتكبّره وتدعو.')];
    if (z < MASA.G1 && z > MASA.G2) return ['بين العلمين الأخضرين', g_('يُسرع الرجل في هذه المسافة، والمرأة تمشي مشياً معتاداً.', 'الإسراع هنا للرجال، والمرأة تمشي مشيها المعتاد.')];
    return [go ? 'من الصفا إلى المروة' : 'من المروة إلى الصفا', g_('يمشي ويذكر الله ويدعو بما تيسّر.', 'تمشي وتذكر الله وتدعو بما تيسّر.')];
  }
  function trainerSVG() {
    const s = trainerState(), tr = trainer;
    if (tr.kind === 'tawaf') {
      const a = a0 + s.laps * Math.PI * 2, p = tawafPos(a, 30), st = H.stone, ya = H.yamani, mq = H.maqam, k = 2.1;
      return `<svg viewBox="-62 -62 124 124" class="xp-tw" role="img" aria-label="مخطط الطواف">
        <circle r="58" class="tw-mataf"/><circle r="30" class="tw-path"/>
        <path d="M ${(Math.cos(a0) * 46).toFixed(1)} ${(-Math.sin(a0) * 46).toFixed(1)} A 46 46 0 ${s.f > .5 ? 1 : 0} 0 ${(Math.cos(a) * 46).toFixed(2)} ${(-Math.sin(a) * 46).toFixed(2)}" class="tw-prog"/>
        <g transform="scale(${k})"><rect x="-6" y="-5" width="12" height="10" class="tw-kaaba" transform="rotate(45)"/>
        <path d="${hijrD()}" class="tw-hijr"/>
        <circle cx="${st.x}" cy="${st.z}" r="1.5" class="tw-stone"/><circle cx="${ya.x}" cy="${ya.z}" r="1.2" class="tw-yam"/><rect x="${mq.x - 1.3}" y="${mq.z - 1.3}" width="2.6" height="2.6" rx=".6" class="tw-maq"/></g>
        <line x1="${(st.x * k).toFixed(1)}" y1="${(st.z * k).toFixed(1)}" x2="${(Math.cos(a0) * 60).toFixed(1)}" y2="${(-Math.sin(a0) * 60).toFixed(1)}" class="tw-start"/>
        <text x="${(Math.cos(a0) * 52).toFixed(1)}" y="${(-Math.sin(a0) * 52 - 4).toFixed(1)}" class="tw-lbl">البداية</text>
        <text x="${(ya.x * k * 1.55).toFixed(1)}" y="${(ya.z * k * 1.55).toFixed(1)}" class="tw-lbl">اليماني</text>
        <text x="${(mq.x * k * 1.35).toFixed(1)}" y="${(mq.z * k * 1.35 + 2).toFixed(1)}" class="tw-lbl">المقام</text>
        <path d="M-12 -40 A 42 42 0 0 0 -40 -12" class="tw-dir" marker-end="url(#twArr)"/><defs><marker id="twArr" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="4" markerHeight="4" orient="auto-start-reverse"><path d="M0 0 10 5 0 10z" fill="currentColor"/></marker></defs>
        <circle cx="${p.x.toFixed(2)}" cy="${p.z.toFixed(2)}" r="4.2" class="tw-me"/></svg>`;
    }
    const W = 320, x0 = 300, x1 = 20, X = (z) => x0 + (z - MASA.SAFA) / (MASA.MARWA - MASA.SAFA) * (x1 - x0);
    const go = Math.floor(s.laps) % 2 === 0, z = s.done ? MASA.MARWA : go ? THREE.MathUtils.lerp(MASA.SAFA, MASA.MARWA, s.f) : THREE.MathUtils.lerp(MASA.MARWA, MASA.SAFA, s.f);
    return `<svg viewBox="0 0 ${W} 96" class="xp-sai" role="img" aria-label="مخطط السعي">
      <rect x="${x1}" y="34" width="${x0 - x1}" height="28" rx="14" class="sa-track"/>
      <rect x="${X(MASA.G1)}" y="34" width="${X(MASA.G2) - X(MASA.G1)}" height="28" class="sa-green" transform="scale(1)"/>
      <circle cx="${x0}" cy="48" r="16" class="sa-end"/><circle cx="${x1}" cy="48" r="16" class="sa-end"/>
      <text x="${x0}" y="20" class="sa-lbl">الصفا</text><text x="${x1}" y="20" class="sa-lbl">المروة</text>
      <text x="${(X(MASA.G1) + X(MASA.G2)) / 2}" y="84" class="sa-lbl sm">بين العلمين: إسراع</text>
      <circle cx="${X(z).toFixed(1)}" cy="48" r="8" class="sa-me"/>
      <path d="M${(X(z) + (go ? -12 : 12)).toFixed(1)} 48 l${go ? -7 : 7} 0" class="sa-dir"/></svg>`;
  }
  function walkHTML() {
    const subs = [['tawaf', 'تدريب الطواف'], ['sai', 'تدريب السعي'], ['count', 'عدّاد الأشواط'], ['free', 'تجوّل بنفسك']];
    if (!subs.some(s => s[0] === walkSub)) walkSub = 'tawaf';
    let h = `<div class="xp-chips">${subs.map(([id, n]) => `<button data-walk="${id}" class="${id === walkSub ? 'on' : ''}">${n}</button>`).join('')}</div>`;
    if (walkSub === 'tawaf' || walkSub === 'sai') {
      if (!trainer || trainer.kind !== walkSub) { stopTrainer(); newTrainer(walkSub); }
      h += `<div class="xp-train" id="xpTrain"></div>`;
    } else if (walkSub === 'count') {
      const c = store.get('xpCount', { kind: 'tawaf', n: 0 });
      const nxt = c.kind === 'sai' ? (c.n % 2 === 0 ? 'الشوط القادم: من الصفا إلى المروة' : 'الشوط القادم: من المروة إلى الصفا') : 'ابدأ كل شوط من محاذاة الحجر الأسود';
      h += `<div class="xp-count"><div class="seg"><button data-ck="tawaf" class="${c.kind === 'tawaf' ? 'on' : ''}">الطواف</button><button data-ck="sai" class="${c.kind === 'sai' ? 'on' : ''}">السعي</button></div>
        <button class="xp-big" data-act="cnt" ${c.n >= 7 ? 'disabled' : ''}><b>${arNum(c.n)}</b><small>من ٧</small><span>${c.n >= 7 ? 'اكتملت الأشواط' : 'اضغط عند إكمال الشوط'}</span></button>
        <div class="xp-pips">${Array.from({ length: 7 }, (_, i) => `<i class="${i < c.n ? 'on' : ''}"></i>`).join('')}</div>
        <p class="xp-short">${c.n >= 7 ? (c.kind === 'tawaf' ? 'أكملت الطواف — توجّه لصلاة ركعتين خلف المقام إن تيسّر.' : 'أكملت السعي عند المروة — بقي الحلق أو التقصير.') : nxt}</p>
        <div class="xp-acts"><button class="btn sm" data-act="cntUndo" ${c.n ? '' : 'disabled'}>${ICON.undo}<span>تراجع</span></button><button class="btn sm ghost" data-act="cntReset">${ICON.reset}<span>تصفير</span></button></div>
        <p class="xp-foot">عدّاد يدوي تستخدمه أثناء طوافك أو سعيك الحقيقي، ويُحفظ في جهازك. عند الشك في عدد الأشواط يبني على الأقل.</p></div>`;
    } else {
      const fp = eng.mode === 'fp';
      h += `<div class="xp-free"><p>ادخل المسجد الحرام وتجوّل فيه بمنظور الشخص الأول: اسحب للنظر، واستخدم عصا التحكم على الجوال أو مفاتيح W A S D والأسهم على الحاسوب.</p>
        <div class="xp-acts">${fp ? `<button class="btn sm primary" data-act="freeOff">${ICON.x}<span>إنهاء التجوّل</span></button>` : `<button class="btn sm primary" data-act="free" data-at="mataf">${ICON.walk}<span>ابدأ من صحن المطاف</span></button><button class="btn sm" data-act="free" data-at="gate1">${ICON.gate}<span>ابدأ من باب الملك عبدالعزيز</span></button><button class="btn sm" data-act="free" data-at="safa">${ICON.flag}<span>ابدأ من الصفا</span></button>`}</div></div>`;
    }
    return h;
  }
  function paintTrainer() {
    const el = $('#xpTrain'); if (!el || !trainer) return;
    const s = trainerState(), [ht, hd] = trainerHint(), tr = trainer;
    el.innerHTML = `<div class="xp-train-v">${trainerSVG()}</div>
      <div class="xp-train-i">${infoHTML(s, [ht, hd])}</div>
      <div class="xp-acts">
        <button class="btn sm primary" data-act="tRun">${tr.run ? ICON.pause + '<span>إيقاف</span>' : ICON.play + `<span>${tr.t > 0 && !s.done ? 'متابعة' : 'ابدأ التدريب'}</span>`}</button>
        <button class="btn sm" data-act="tReset">${ICON.reset}<span>أعد التدريب</span></button>
        <button class="btn sm ${tr.watch ? 'on' : ''}" data-act="tWatch">${ICON.eye}<span>${tr.watch ? 'الخروج من المشهد' : 'شاهد من داخل المشهد'}</span></button>
        <div class="seg sm" aria-label="السرعة">${[1, 2, 4].map(v => `<button data-spd="${v}" class="${tr.speed === v ? 'on' : ''}">×${arNum(v)}</button>`).join('')}</div>
      </div>`;
  }
  let lastPaint = 0, lastHint = '';
  const infoHTML = (s, [ht, hd]) => `<div class="xp-lap"><b>الشوط ${arNum(s.lap)}</b><small>من ٧</small></div><div class="xp-pips">${Array.from({ length: 7 }, (_, j) => `<i class="${j < Math.floor(s.laps) || s.done ? 'on' : j === s.lap - 1 ? 'cur' : ''}"></i>`).join('')}</div><div class="xp-hint"><strong>${esc(ht)}</strong><span>${esc(hd)}</span></div>`;
  eng.updaters.add((dt) => {
    // نبض علامة المكان المختار
    if (hl.visible) { const t = performance.now() / 1000; hlRing.scale.setScalar(1 + Math.sin(t * 3) * .1); beam.material.opacity = .2 + Math.sin(t * 2) * .08; }
    if (tour) tourTick(dt);
    if (!trainer) return;
    const tr = trainer;
    if (tr.run) {
      tr.t = Math.min(LAP[tr.kind] * 7, tr.t + dt * tr.speed * (tr.watch ? paceOf(tr) : 1));
      if (tr.t >= LAP[tr.kind] * 7) { tr.run = false; toast(tr.kind === 'tawaf' ? '<b>أكملت سبعة أشواط</b> — ركعتا الطواف خلف المقام إن تيسّر' : '<b>أكملت السعي عند المروة</b>'); }
    }
    const s = trainerState();
    if (s.lap !== tr.lastLap && tr.run) { tr.lastLap = s.lap; toast(`<b>بداية الشوط ${arNum(s.lap)}</b>`, 1800); }
    if (tr.watch) {
      const r = placeTrainee();
      if (tr.run && !(r.ish)) { phase += dt * tr.speed * (tr.kind === 'tawaf' ? (s.lap <= 3 ? 1.9 : 1.2) : (r.z < MASA.G1 && r.z > MASA.G2 ? 2.3 : 1.2)) / (me._stride || 1.35) * Math.PI * 2; walkCycle(me, phase, tr.kind === 'tawaf' ? (s.lap <= 3 ? 'raml' : 'walk') : (r.z < MASA.G1 && r.z > MASA.G2 ? 'hurry' : 'walk')); me.update?.(dt); }
      else { if (r.ish && tr.run) ps.set(s.f < .021 ? P.ishara : P.stand, 1.1); else ps.set(P.stand, .5); ps.update(dt); }
    }
    if (tab === 'walk') {
      const now = performance.now();
      if (tr.run && now - lastPaint > 120) {
        lastPaint = now;
        const v = $('#xpTrain .xp-train-v'); if (v) v.innerHTML = trainerSVG();
        const hint = trainerHint();
        if (hint[0] !== lastHint || s.lap !== tr._pl) { lastHint = hint[0]; tr._pl = s.lap; const i = $('#xpTrain .xp-train-i'); if (i) i.innerHTML = infoHTML(s, hint); }
      }
      if (tr._wasRun && !tr.run) paintTrainer();
      tr._wasRun = tr.run;
    }
  });

  // ---------- الخدمات ونقطة اللقاء ----------
  function servicesHTML() {
    const m = meet();
    const gOpts = (city?.gates || []).map(g => `<option value="${g.n}" ${m?.gate === g.n ? 'selected' : ''}>${esc(gateTitle(g))}</option>`).join('');
    const saved = m ? `<div class="xp-meet-card"><span class="xp-kicker">${ICON.flag} نقطة اللقاء المحفوظة</span><p>${esc(meetText(m))}</p>
      <div class="xp-acts"><button class="btn sm primary" data-act="meetSee">${ICON.eye}<span>اعرضها في المشهد</span></button><button class="btn sm" data-act="meetShare">${ICON.share}<span>مشاركة</span></button><button class="btn sm ghost" data-act="meetDel">${ICON.trash}<span>حذف</span></button></div></div>` : '';
    return `<section class="xp-meet"><h3>${ICON.flag}<span>نقطة اللقاء</span></h3><p class="xp-short">اتفق مع مرافقيك على مكان واضح تلتقون فيه إن افترقتم. تُحفظ في هذا الجهاز فقط ولا تُرسل إلى أي جهة.</p>${saved}
      <form class="xp-form" id="xpMeetF">
        <label><span>الباب</span><select name="gate"><option value="">— غير ذلك (اكتبه في الملاحظة) —</option>${gOpts}</select></label>
        <label><span>الدور</span><select name="floor">${FLOORS.map(f => `<option ${m?.floor === f ? 'selected' : ''}>${f}</option>`).join('')}</select></label>
        <label><span>الوقت (اختياري)</span><input type="time" name="time" value="${esc(m?.time || '')}"></label>
        <label class="wide"><span>ملاحظة</span><input name="note" maxlength="140" placeholder="مثال: عند حافظات زمزم بجوار السلم الكهربائي" value="${esc(m?.note || '')}"></label>
        <div class="xp-acts wide"><button class="btn sm primary" type="submit">${ICON.check}<span>احفظ نقطة اللقاء</span></button><button class="btn sm" type="button" data-act="meetCam">${ICON.target}<span>استخدم المكان الظاهر في المشهد</span></button></div>
      </form></section>
      <section class="xp-svc"><h3>${ICON.services}<span>خدمات عامة</span></h3><div class="xp-svc-grid">${SERVICES.map(s => `<div class="xp-svc-i"><i>${ICON[s.icon]}</i><div><strong>${esc(s.name)}</strong><p>${esc(s.text)}</p>${s.to ? `<button class="btn xs ghost" data-place="${s.to}">${ICON.eye}<span>شاهد في المشهد</span></button>` : ''}</div></div>`).join('')}</div>
      <h3 class="xp-h">قبل أن تنطلق</h3><div class="xp-check">${CHECK.map((c, i) => `<button data-chk="${i}" class="${store.get('xpCheck', {})[i] ? 'on' : ''}"><i>${ICON.check}</i><span>${esc(c)}</span></button>`).join('')}</div>
      <h3 class="xp-h">أسئلة الزائر</h3>${FAQ.map(([a, b]) => `<details class="xp-faq"><summary>${esc(a)}</summary><p>${esc(b)}</p></details>`).join('')}
      <h3 class="xp-h">روابط رسمية</h3><div class="xp-links">${LINKS.map(([a, u, b]) => `<a href="${u}" target="_blank" rel="noopener"><b>${esc(a)}</b><small>${esc(b)}</small>${CORE_I.external}</a>`).join('')}</div>
      <p class="xp-foot">معلومات إرشادية عامة؛ للاسترشاد الدقيق استعن بالمنظمين واللوحات الإرشادية والتطبيقات الرسمية.</p></section>`;
  }

  // ---------- البحث ----------
  const INDEX = [
    ...PLACES.map(p => ({ type: 'معلم', label: p.name, sub: p.short, terms: norm([p.name, ...(p.alt || []), p.short].join(' ')), run: () => select('place', p.id) })),
    ...(city?.gates || []).map(g => ({ type: 'باب', label: gateTitle(g), sub: g.side, num: g.num, terms: norm(`باب ${g.num ?? ''} ${g.name} ${g.side}`), run: () => { cat = 'gates'; store.set('xpCat', cat); rebuildPins(); select('gate', g.n); } })),
    ...STREETS_.map(s => ({ type: 'شارع', label: s.name, sub: s.text, terms: norm(s.name + ' ' + s.text), run: () => { cat = 'city'; store.set('xpCat', cat); rebuildPins(); select('street', s.id); } })),
    ...SERVICES.map(s => ({ type: 'خدمة', label: s.name, sub: s.text, terms: norm(s.name + ' ' + s.text), run: () => setTab('services') })),
    ...UMRAH.map((s, i) => ({ type: 'دليل العمرة', label: `${arNum(i + 1)}. ${s.t}`, sub: s.d, terms: norm(s.t + ' ' + s.d), run: () => setTab('guide') })),
    { type: 'المشي', label: 'تدريب الطواف', sub: 'سبعة أشواط تفاعلية', terms: norm('تدريب الطواف اشواط'), run: () => { walkSub = 'tawaf'; setTab('walk'); } },
    { type: 'المشي', label: 'تدريب السعي', sub: 'من الصفا إلى المروة', terms: norm('تدريب السعي الصفا المروة'), run: () => { walkSub = 'sai'; setTab('walk'); } },
    { type: 'المشي', label: 'عدّاد الأشواط', sub: 'عدّاد يدوي للطواف والسعي', terms: norm('عداد الاشواط عد'), run: () => { walkSub = 'count'; setTab('walk'); } },
    { type: 'الخدمات', label: 'نقطة اللقاء', sub: 'احفظ مكان الالتقاء بمرافقيك', terms: norm('نقطة اللقاء موعد مرافق ضياع'), run: () => setTab('services') },
  ];
  const q = $('#xpQ'), res = $('#xpRes');
  function search(text) {
    const s = norm(text); if (!s) { res.hidden = true; return; }
    const words = s.split(/\s+/).filter(Boolean), num = /^\d+$/.test(s) ? +s : null;
    const hits = INDEX.map(e => { let sc = 0; if (num != null && e.num === num) sc += 100; if (norm(e.label).startsWith(s)) sc += 20; words.forEach(w => { if (e.terms.includes(w)) sc += 5; }); return [e, sc]; }).filter(([e, sc]) => sc > 0 && (words.every(w => e.terms.includes(w)) || sc >= 100)).sort((a, b) => b[1] - a[1]).slice(0, 12);
    res.hidden = false;
    res.innerHTML = hits.length ? `<small class="xp-res-n">${arNum(hits.length)} نتيجة</small>${hits.map(([e], i) => `<button data-hit="${i}"><span class="xp-tag">${esc(e.type)}</span><strong>${esc(e.label)}</strong><small>${esc(e.sub || '')}</small></button>`).join('')}`
      : `<p class="xp-empty">لا نتائج لـ «${esc(text)}». جرّب اسم معلم، أو رقم باب مثل ٧٩، أو اسم شارع.</p>`;
    res._hits = hits.map(h => h[0]);
  }
  q.addEventListener('input', () => search(q.value));
  q.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); res._hits?.[0]?.run(); res.hidden = true; q.blur(); } if (e.key === 'Escape') { q.value = ''; res.hidden = true; } });
  $('#xpQx').onclick = () => { q.value = ''; res.hidden = true; q.focus(); };
  res.addEventListener('click', (e) => { const b = e.target.closest('[data-hit]'); if (!b) return; res._hits[+b.dataset.hit]?.run(); res.hidden = true; q.blur(); });

  // ---------- أحداث اللوحة ----------
  const umrahStep = (i) => k.openScene('umrah', i);
  body.addEventListener('click', async (e) => {
    const t = e.target.closest('button, [data-place], [data-gate], [data-street]'); if (!t) return;
    const d = t.dataset;
    if (t.closest('.xp-play')) { const pl = t.closest('.xp-player'); if (pl.classList.contains('on')) stopSpeak(); else if (!speak(pl.dataset.say, pl)) toast('تعذّر تشغيل الصوت. الشرح مكتوب أسفل الزر.'); return; }
    if (d.cat) { cat = d.cat; store.set('xpCat', cat); sel = null; highlight(null); showLabel(null); rebuildPins(); render(); return; }
    if (d.place) { select('place', d.place); return; }
    if (d.gate) { cat = 'gates'; store.set('xpCat', cat); rebuildPins(); select('gate', +d.gate); return; }
    if (d.street) { select('street', d.street); return; }
    if (d.tsub) { tSub = d.tsub; render(); return; }
    if (d.chk != null) { const c = store.get('xpCheck', {}); c[d.chk] = !c[d.chk]; store.set('xpCheck', c); t.classList.toggle('on', c[d.chk]); return; }
    if (d.zoom) { mapZoom = d.zoom; store.set('xpZoom', mapZoom); render(); camMk(); return; }
    if (d.walk) { walkSub = d.walk; store.set('xpWalk', walkSub); render(); return; }
    if (d.spd) { trainer.speed = +d.spd; store.set('xpSpeed', trainer.speed); paintTrainer(); return; }
    if (d.ck) { store.set('xpCount', { kind: d.ck, n: 0 }); render(); return; }
    switch (d.act) {
      case 'first': startTour(); break;
      case 'cine': startCine(); break;
      case 'walkgo': startWalk(+d.i); break;
      case 'qPick': quiz.pick = +d.j; if (quiz.pick === QUIZ[quiz.i][2]) quiz.ok++; render(); break;
      case 'qNext': quiz.i++; quiz.pick = null; render(); break;
      case 'qAgain': quiz = null; render(); break;
      case 'close': clearAt(null); atSite(null); pins.visible = true; sel = null; highlight(null); showLabel(null); render(); break;
      case 'step': { const list = placesIn(cat), i = list.findIndex(p => p.id === sel.id) + +d.d; if (list[i]) select('place', list[i].id, { scroll: false }); break; }
      case 'umrah': umrahStep(+d.i); break;
      case 'hajj': k.openScene('hajj', +d.i || 0); break;
      case 'site': siteNear = d.n === '1'; { const p = byId[sel.id]; fly(viewOf(p), 3); atSite(p); render(); host.scrollIntoView({ behavior: 'smooth', block: 'start' }); } break;
      case 'train': walkSub = d.t; store.set('xpWalk', walkSub); setTab('walk'); break;
      case 'see': { const s = UMRAH[+d.i]; if (s.gate) { cat = 'gates'; store.set('xpCat', cat); rebuildPins(); select('gate', s.gate); } else select('place', s.to); break; }
      case 'meetgate': { const m = meet() || { floor: FLOORS[0] }; store.set('xpMeet', { ...m, gate: +d.n, target: null }); rebuildPins(); toast(`حُفظت نقطة اللقاء: <b>${esc(gateTitle(gateById[+d.n]))}</b>`); break; }
      case 'tRun': { if (trainerState().done) trainer.t = 0; trainer.run = !trainer.run; trainer.lastLap = trainerState().lap; paintTrainer(); break; }
      case 'tReset': trainer.t = 0; trainer.run = false; trainer.lastLap = 1; paintTrainer(); if (trainer.watch) placeTrainee(); break;
      case 'tWatch': setWatch(!trainer.watch); break;
      case 'cnt': { const c = store.get('xpCount', { kind: 'tawaf', n: 0 }); c.n = Math.min(7, c.n + 1); store.set('xpCount', c); navigator.vibrate?.(c.n === 7 ? [40, 60, 40] : 25); render(); break; }
      case 'cntUndo': { const c = store.get('xpCount', { kind: 'tawaf', n: 0 }); c.n = Math.max(0, c.n - 1); store.set('xpCount', c); render(); break; }
      case 'cntReset': { const c = store.get('xpCount', { kind: 'tawaf', n: 0 }); store.set('xpCount', { kind: c.kind, n: 0 }); render(); break; }
      case 'free': {
        stopTrainer(); highlight(null); showLabel(null);
        const at = d.at === 'gate1' ? (() => { const g = gateById[1]; return { p: V3(g.x + g.dx * 20, 1.65, g.z + g.dz * 20), look: V3(0, 1.6, 0) }; })() : d.at === 'safa' ? { p: V3(MASA.MX, 1.65, MASA.SAFA - 6), look: V3(MASA.MX, 1.6, MASA.MARWA) } : { p: V3(26, 1.65, 26), look: V3(0, 4, 0) };
        eng.camera.position.copy(at.p); eng.camera.lookAt(at.look); setMode('fp'); host.scrollIntoView({ behavior: 'smooth', block: 'start' }); render(); break;
      }
      case 'freeOff': setMode('orbit'); fly(viewOf(byId.mataf)); render(); break;
      case 'meetSee': { const g = gateById[meet()?.gate]; const mp = meetPoint(); if (meet()?.cam) fly({ cam: V3(...meet().cam), target: V3(...meet().target) }); else if (g) fly(gateView(g)); if (mp) { highlight(mp, 3); showLabel('نقطة اللقاء', mp.clone().setY(mp.y + 3)); } break; }
      case 'meetShare': { const text = meetText(meet()); try { if (navigator.share) await navigator.share({ title: 'نقطة اللقاء', text }); else { await navigator.clipboard.writeText(text); toast('نُسخت نقطة اللقاء — الصقها في رسالة لمرافقيك.'); } } catch { /* أُلغيت المشاركة */ } break; }
      case 'meetDel': store.set('xpMeet', null); rebuildPins(); render(); break;
      case 'meetCam': { const f = $('#xpMeetF'); const m = { gate: +f.gate.value || null, floor: f.floor.value, time: f.time.value, note: f.note.value.trim(), cam: eng.camera.position.toArray().map(v => +v.toFixed(1)), target: eng.orbit.target.toArray().map(v => +v.toFixed(1)) }; store.set('xpMeet', m); rebuildPins(); render(); toast('حُفظ المكان الظاهر في المشهد نقطةً للقاء.'); break; }
    }
  });
  body.addEventListener('submit', (e) => {
    if (e.target.id !== 'xpMeetF') return; e.preventDefault();
    const f = e.target, gate = +f.gate.value || null;
    const m = { gate, floor: f.floor.value, time: f.time.value, note: f.note.value.trim() };
    if (!gate && !m.note) { toast('اختر باباً أو اكتب وصف المكان في الملاحظة.'); return; }
    store.set('xpMeet', m); rebuildPins(); render(); toast('حُفظت نقطة اللقاء في جهازك.');
  });
  $('#xpBar').addEventListener('click', (e) => { const b = e.target.closest('[data-tab]'); if (b) setTab(b.dataset.tab); });

  // النقر على العلامات داخل المشهد
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  const cv = eng.renderer.domElement;
  let down = null;
  const onDown = (e) => { down = { x: e.clientX, y: e.clientY, t: performance.now() }; };
  const onUp = (e) => {
    if (!down || eng.mode === 'fp') return; const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y), dt = performance.now() - down.t; down = null;
    if (moved > 7 || dt > 450) return;
    const r = cv.getBoundingClientRect(); ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, eng.camera);
    const hit = ray.intersectObjects(pins.children, false)[0]; if (!hit) return;
    const u = hit.object.userData;
    if (u.kind === 'place') select('place', u.id, { scroll: false }); else if (u.kind === 'gate') select('gate', u.id, { scroll: false }); else if (u.kind === 'meet') { setTab('services'); }
  };
  cv.addEventListener('pointerdown', onDown); cv.addEventListener('pointerup', onUp);

  // ---------- ليل / نهار ----------
  const sky = eng.scene.children.find(o => o.userData?.sky);
  const daySky = sky?.material.map;
  const nightSky = canvasTex(4, 256, (g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#03060f'); gr.addColorStop(.5, '#0e1630'); gr.addColorStop(1, '#2a2a3a'); g.fillStyle = gr; g.fillRect(0, 0, w, h); });
  let hemi = null, sun = null; eng.scene.traverse(o => { if (o.isHemisphereLight) hemi ||= o; if (o.isDirectionalLight) sun ||= o; });
  const day0 = { h: hemi?.intensity, hc: hemi?.color.clone(), hg: hemi?.groundColor.clone(), s: sun?.intensity, sc: sun?.color.clone(), sp: sun?.position.clone(), fog: eng.scene.fog?.color.clone(), env: eng.scene.environmentIntensity };
  let stars = null, night = false;
  function setNight(on) {
    night = on; store.set('xpNight', on);
    city?.setNight(on);
    if (sky) { sky.material.map = on ? nightSky : daySky; sky.material.needsUpdate = true; if (sky.userData.fx) sky.userData.fx.uDay.value = on ? 0 : 1; }
    if (on && !stars) { const g = new THREE.BufferGeometry(), pts = []; const r = rng(5); for (let i = 0; i < 1400; i++) { const a = r() * Math.PI * 2, el = .15 + r() * 1.3; pts.push(Math.cos(a) * 2800 * Math.cos(el), 2800 * Math.sin(el), Math.sin(a) * 2800 * Math.cos(el)); } g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)); stars = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xffffff, size: 2.2, sizeAttenuation: false, fog: false })); eng.scene.add(stars); }
    if (stars) stars.visible = on;
    if (hemi) { hemi.intensity = on ? .7 : day0.h; hemi.color.set(on ? 0x8895c8 : day0.hc); hemi.groundColor.set(on ? 0x403424 : day0.hg); }
    if (sun) { sun.intensity = on ? 1.15 : day0.s; sun.color.set(on ? 0xfff0d6 : day0.sc); on ? sun.position.set(10, 160, 20) : sun.position.copy(day0.sp); }
    if (eng.scene.fog) eng.scene.fog.color.set(on ? 0x0d1428 : day0.fog);
    eng.scene.environmentIntensity = on ? day0.env * .35 : day0.env;
    eng.renderer.toneMappingExposure = on ? 1.2 : 1.08;
    $('#xpNight').innerHTML = on ? ICON.sun : ICON.moon; $('#xpNight').setAttribute('aria-label', on ? 'وضع النهار' : 'وضع الليل'); $('#xpNight').title = on ? 'وضع النهار' : 'وضع الليل';
  }
  $('#xpNight').onclick = () => setNight(!night);
  setNight(store.get('xpNight', false));

  // ---------- ملء الشاشة ----------
  const fsEl = () => document.fullscreenElement || document.webkitFullscreenElement;
  const paintFs = () => { const on = !!fsEl() || host.classList.contains('sim-max'); $('#xpFull').innerHTML = on ? ICON.compress : ICON.expand; $('#xpFull').title = on ? 'خروج من ملء الشاشة' : 'ملء الشاشة'; };
  $('#xpFull').onclick = async () => {
    if (fsEl()) { (document.exitFullscreen || document.webkitExitFullscreen).call(document); return; }
    if (host.classList.contains('sim-max')) { host.classList.remove('sim-max'); document.body.classList.remove('sim-max-on'); paintFs(); return; }
    try { if (host.requestFullscreen) await host.requestFullscreen(); else if (host.webkitRequestFullscreen) host.webkitRequestFullscreen(); else throw 0; }
    catch { host.classList.add('sim-max'); document.body.classList.add('sim-max-on'); }
    paintFs();
  };
  document.addEventListener('fullscreenchange', paintFs); document.addEventListener('webkitfullscreenchange', paintFs);
  paintFs();
  $('#xpHome').onclick = goHome;

  // ---------- جولة «أول زيارة؟ ابدأ هنا» ----------
  const capEl = $('#xpCap');
  const stops = TOUR.map(s => typeof s === 'string' ? (() => { const p = byId[s]; const v = viewOf(p); return { name: p.name, text: p.text, cam: v.cam, target: v.target, pos: p.far ? null : pointOf(p), size: s === 'kaaba' ? 4 : s === 'clock' ? 30 : 1 }; })() : { name: s.name, text: s.text, cam: V3(...s.cam), target: V3(...s.target), dur: s.dur });
  let voiceOn = store.get('xpVoice', true);
  function tourGo(i) {
    if (!tour) return;
    tour.i = Math.max(0, Math.min(stops.length - 1, i)); tour.t = 0; tour.spoke = 'none'; tour.over = false;
    const s = stops[tour.i];
    eng.flyTo(s.cam, s.target, tour.i === 0 ? 3 : 3.6);
    highlight(s.pos || null, s.size || 1); showLabel(s.pos ? s.name : null, s.pos ? s.pos.clone().setY(s.pos.y + 3) : null);
    tour.wait = Math.max(s.dur || 0, 5 + s.text.length / 14);
    paintCap();
    if (voiceOn && N.supported()) { tour.spoke = 'on'; const me_ = tour.i; const ok = N.speak(`${s.name}. ${s.text}`, { onend: () => { if (tour && tour.i === me_) { tour.spoke = 'done'; tour.doneAt = tour.t; } } }); if (!ok) tour.spoke = 'none'; }
  }
  function tourTick(dt) {
    if (tour.paused || tour.over) return;
    tour.t += dt;
    const ready = tour.t > 4.2 && (tour.spoke === 'done' ? tour.t > tour.doneAt + 1.1 : tour.spoke === 'none' ? tour.t > tour.wait : false);
    if (!ready) return;
    if (tour.i < stops.length - 1) tourGo(tour.i + 1); else { tour.over = true; paintCap(true); }
  }
  function paintCap(end = false) {
    if (!tour) { capEl.hidden = true; return; }
    const s = stops[tour.i];
    capEl.hidden = false;
    capEl.innerHTML = `<div class="xp-cap-h"><small>المحطة ${arNum(tour.i + 1)} من ${arNum(stops.length)}</small><b>${esc(s.name)}</b><div class="xp-cap-bar"><i style="width:${((tour.i + 1) / stops.length * 100).toFixed(1)}%"></i></div></div>
      <p>${esc(end ? s.text + ' — انتهت الجولة. تقبّل الله منك، وتابع استكشاف المعالم من اللوحة أسفل المشهد.' : s.text)}</p>
      <div class="xp-cap-c"><button data-tc="prev" ${tour.i === 0 ? 'disabled' : ''} aria-label="السابق">${ICON.prev}</button><button data-tc="pause" aria-label="${end ? 'أعد الجولة' : tour.paused ? 'متابعة' : 'إيقاف مؤقت'}">${end ? ICON.reset : tour.paused ? ICON.play : ICON.pause}</button><button data-tc="next" ${tour.i === stops.length - 1 ? 'disabled' : ''} aria-label="التالي">${ICON.next}</button><button data-tc="voice" aria-label="الصوت" class="${voiceOn ? 'on' : ''}">${voiceOn ? ICON.voice : ICON.mute}</button><button data-tc="end" class="end">${ICON.x}<span>إنهاء</span></button></div>`;
  }
  capEl.addEventListener('click', (e) => {
    const b = e.target.closest('[data-tc]'); if (!b || !tour) return;
    const c = b.dataset.tc;
    if (c === 'prev') { N.stop(); tourGo(tour.i - 1); }
    if (c === 'next') { N.stop(); tourGo(tour.i + 1); }
    if (c === 'pause') { if (tour.over) { tourGo(0); return; } tour.paused = !tour.paused; if (tour.paused) N.stop(); else { tour.spoke = 'none'; tour.wait = tour.t + 3; } paintCap(); }
    if (c === 'voice') { voiceOn = !voiceOn; store.set('xpVoice', voiceOn); if (!voiceOn) { N.stop(); if (tour.spoke === 'on') { tour.spoke = 'none'; tour.wait = Math.max(tour.wait, tour.t + 2); } } paintCap(); }
    if (c === 'end') endTour();
  });
  function startTour() { xpStop(); stopTrainer(); stopSpeak(); sel = null; if (eng.mode !== 'orbit') setMode('orbit'); tour = { i: 0, paused: false }; $('#xpTour').hidden = true; tourGo(0); host.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
  function endTour() { tour = null; N.stop(); paintCap(); $('#xpTour').hidden = false; highlight(null); showLabel(null); render(); }
  $('#xpTour').onclick = startTour;

  // ---------- الجولة السينمائية ----------
  let cine = null, walk = null;
  function startCine() {
    stopAll(); pins.visible = false; if (eng.mode !== 'orbit') setMode('orbit'); eng.fly = null;
    const cams = CINE.map(c => V3(...c[1])), tg = CINE.map(c => V3(...c[2]));
    cine = { t: 0, a: new THREE.CatmullRomCurve3(cams, false, 'centripetal'), b: new THREE.CatmullRomCurve3(tg, false, 'centripetal'), n: CINE.length - 1, i: -1 };
    $('#xpTour').hidden = true; host.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  function cineTick(dt) {
    cine.t += dt / 6.5; const u = Math.min(1, cine.t / cine.n);
    eng.camera.position.copy(cine.a.getPoint(u)); eng.orbit.target.copy(cine.b.getPoint(u)); eng.camera.lookAt(eng.orbit.target);
    const i = Math.min(cine.n, Math.round(u * cine.n)); if (i !== cine.i) { cine.i = i; capEl.hidden = false; capEl.innerHTML = `<div class="xp-cine"><b>${esc(CINE[i][0])}</b><button data-stopall>${ICON.x}<span>إنهاء</span></button></div>`; }
    if (u >= 1) { stopAll(); toast('انتهت الجولة السينمائية'); }
  }
  // ---------- جولات المشي ----------
  const PACE = [['هادئة', 3], ['سريعة', 7], ['أسرع', 14]];
  const wp = (p) => {
    if (Array.isArray(p)) return V3(p[0], 0, p[1]);
    if (typeof p === 'object') { const g = gateById[p.gate]; return V3(g.x + g.dx * p.out, 0, g.z + g.dz * p.out); }
    if (p === 'g1') return V3(MASA.MX - 3, 0, MASA.G1); if (p === 'g2') return V3(MASA.MX - 3, 0, MASA.G2);
    if (p === 'safa') return V3(MASA.MX - 3, 0, MASA.SAFA - 2); if (p === 'marwa') return V3(MASA.MX - 3, 0, MASA.MARWA + 4);
    if (p.startsWith('bus-')) { const v = EXTRA[p], a = BUS[p][3]; return V3(v.x - Math.sin(a) * 8, 0, v.z - Math.cos(a) * 8); }
    return pointOf(byId[p]).setY(0);
  };
  function startWalk(i) {
    stopAll(); pins.visible = false; const w = WALKS[i], ring = w.p[0] === '@tawaf';
    const pts = ring ? Array.from({ length: 61 }, (_, q) => tawafPos(a0 + q / 60 * Math.PI * 2, 17.6)) : w.p.map(wp);
    const c = new THREE.CatmullRomCurve3(pts, false, 'centripetal'); c.arcLengthDivisions = 400; const L = c.getLength(), lens = c.getLengths(400);
    const at = (q) => { if (ring) return q * L; const u = q / (pts.length - 1); return lens[Math.round(u * 400)]; };
    walk = { w, c, L, stops: w.s.map(x => ({ d: at(x[0]), n: x[1], t: x[2] })), i: 0, d: 0, hold: true, sp: store.get('xpPace', 1), ph: 0, cam: null, y: 0 };
    walk.h = heightsAlong(c);
    me.root.visible = true; eng.scene.userData.cam = eng.camera; me.setOutfit?.(ring ? 'idtiba' : 'ihram'); highlight(null); showLabel(null); clearAt(null);
    setMode('orbit'); eng.fly = null; $('#xpTour').hidden = true; walkPose(0, true); walkStop(); host.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  // ارتفاع الأرض أو الطريق على طول المسار: يُحسب مرة عند بدء الجولة
  function heightsAlong(c) {
    const n = 90, out = new Float32Array(n + 1); if (!city?.walkable) return out;
    const rc = new THREE.Raycaster(); rc.camera = eng.camera; city.walkable.forEach(o => o.updateWorldMatrix(true, true));
    for (let i = 0; i <= n; i++) { const p = c.getPointAt(i / n); if (groundY(p.x, p.z) === 0 && Math.hypot(p.x + 55, p.z + 70) < 260) continue; rc.set(V3(p.x, 400, p.z), V3(0, -1, 0)); const h = rc.intersectObjects(city.walkable, true)[0]; const y = h ? h.point.y : groundY(p.x, p.z); out[i] = Math.abs(y) < .35 ? 0 : y; }
    return out;
  }
  function walkPose(dt, snap) {
    const u = Math.min(1, walk.d / walk.L), p = walk.c.getPointAt(u), q = walk.c.getPointAt(Math.min(1, u + .8 / walk.L)), t = q.clone().sub(p); if (t.lengthSq() < 1e-6) t.copy(walk.dir || V3(0, 0, -1)); t.normalize(); walk.dir = t;
    const hi = u * 90, h0 = Math.floor(hi), gy = THREE.MathUtils.lerp(walk.h[h0], walk.h[Math.min(90, h0 + 1)], hi - h0); walk.y = snap ? gy : walk.y + (gy - walk.y) * Math.min(1, dt * 8); p.y = walk.y;
    me.root.position.copy(p); const yaw = Math.atan2(-t.x, -t.z); let dy = yaw - me.root.rotation.y; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); me.root.rotation.y += snap ? dy : dy * Math.min(1, dt * 6);
    eng.scene.userData.hero = me.root.position;
    const back = walk.sp > 1 ? 7 : 5.4, cam = p.clone().addScaledVector(t, -back).add(V3(-t.z * 1.1, 2.7, t.x * 1.1)) , camY = cam.y = Math.max(cam.y, walk.y + 2.7), look = p.clone().addScaledVector(t, 5).setY(walk.y + (eng.camera.aspect < 1.15 ? (walk.hold ? -1.6 : -.5) : 1.7)), k_ = snap ? 1 : 1 - Math.exp(-dt * 3.2);
    eng.camera.position.lerp(cam, k_); eng.orbit.target.lerp(look, snap ? 1 : 1 - Math.exp(-dt * 4)); eng.camera.lookAt(eng.orbit.target);
  }
  function walkStop() { const s = walk.stops[walk.i]; walk.hold = true; paintWalk(); if (voiceOn) N.speak(`${s.n}. ${s.t}`); }
  function paintWalk() {
    const s = walk.stops[walk.i], last = walk.i === walk.stops.length - 1; capEl.hidden = false;
    const seg = `<div class="seg sm">${PACE.map((p, i) => `<button data-pace="${i}" class="${walk.sp === i ? 'on' : ''}">${p[0]}</button>`).join('')}</div>`;
    capEl.innerHTML = walk.hold ? `<div class="xp-cap-h"><small>${esc(walk.w.name)} · ${arNum(walk.i + 1)} من ${arNum(walk.stops.length)}</small><b>${esc(s.n)}</b></div><p>${esc(s.t)}</p><div class="xp-cap-c"><button data-wk="say" aria-label="استمع" class="wide">${ICON.voice}<span>استمع</span></button><button data-wk="go" class="wide main">${last ? ICON.check : ICON.walk}<span>${last ? 'انتهت الجولة' : 'تابع المشي'}</span></button><button data-wk="end" class="end" aria-label="إنهاء">${ICON.x}</button></div>`
      : `<div class="xp-cap-h"><small>في الطريق إلى</small><b>${esc(walk.stops[walk.i].n)}</b></div><div class="xp-cap-c">${seg}<button data-wk="skip" class="wide">${ICON.next}<span>تخطَّ</span></button><button data-wk="end" class="end" aria-label="إنهاء">${ICON.x}</button></div>`;
  }
  function walkTick(dt) {
    if (walk.hold) { ps.set(P.stand, .5); ps.update(dt); walkPose(dt); return; }
    const goal = walk.stops[walk.i].d, v = PACE[walk.sp][1]; walk.d = Math.min(goal, walk.d + v * dt);
    walk.ph += dt * Math.min(v, 2.6) / (me._stride || 1.35) * Math.PI * 2; walkCycle(me, walk.ph, 'walk'); me.update?.(dt); walkPose(dt);
    if (walk.d >= goal - .01) walkStop();
  }
  capEl.addEventListener('click', (e) => {
    if (e.target.closest('[data-stopall]')) { stopAll(); return; }
    const pc = e.target.closest('[data-pace]'); if (pc && walk) { walk.sp = +pc.dataset.pace; store.set('xpPace', walk.sp); paintWalk(); return; }
    const b = e.target.closest('[data-wk]'); if (!b || !walk) return; const s = walk.stops[walk.i];
    if (b.dataset.wk === 'say') N.speak(`${s.n}. ${s.t}`);
    if (b.dataset.wk === 'go') { N.stop(); if (walk.i === walk.stops.length - 1) { stopAll(); return; } walk.i++; walk.hold = false; paintWalk(); }
    if (b.dataset.wk === 'skip') { walk.d = s.d; walkPose(0, true); walkStop(); }
    if (b.dataset.wk === 'end') stopAll();
  });
  function stopAll() { pins.visible = true; if (tour) endTour(); stopTrainer(); stopSpeak(); if (cine || walk) { if (walk) { me.root.visible = false; eng.scene.userData.hero = null; } cine = walk = null; capEl.hidden = true; $('#xpTour').hidden = false; } }
  eng.updaters.add((dt) => { if (cine) cineTick(dt); if (walk) walkTick(Math.min(dt, .1)); });
  xpStop = stopAll;

  rebuildPins(); render();
  if (!store.get('xpSeen')) { store.set('xpSeen', 1); later(() => toast('جديد: <b>استكشف مكة</b> — ابدأ بجولة «أول زيارة؟» أو اختر معلماً من اللوحة أسفل المشهد.', 5200), 900); }

  return {
    destroy() {
      tour = null; xpStop = () => {}; stopSpeak(); timers.forEach(clearTimeout); clearInterval(camIv);
      cv.removeEventListener('pointerdown', onDown); cv.removeEventListener('pointerup', onUp);
      document.removeEventListener('fullscreenchange', paintFs); document.removeEventListener('webkitfullscreenchange', paintFs);
      if (fsEl()) (document.exitFullscreen || document.webkitExitFullscreen)?.call(document);
      host.classList.remove('sim-max'); document.body.classList.remove('sim-max-on');
      eng.renderer.toneMappingExposure = 1.08; city?.setNight(false);
      eng.orbit.maxDistance = Infinity; eng.orbit.minDistance = 0; eng.subject = null;
      xp.hidden = true; over.hidden = true; capEl.hidden = true; $('#xpTour').hidden = false; res.hidden = true;
    },
  };
}
