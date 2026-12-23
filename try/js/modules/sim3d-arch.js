// =====================================================================
//  عمارة المشاهد (هندسة إجرائية بلا ملفات إضافية)
//   • grandGate / minaret / masaHall / hillRocks: أبواب الحرم ومآذنه والمسعى
//   • abraj: أبراج البيت وبرج الساعة     • facadeCity: واجهات المباني
//   • mosque: مسجد نمرة والمشعر الحرام والخيف   • tents / trees / ribbon: المشاعر والطرق
//  الأشكال تقريبية للتعليم وليست رفعاً هندسياً.
// =====================================================================
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { patch, NOISE } from './sim3d-fx.js';

const V2 = (x, y) => new THREE.Vector2(x, y);
const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: .7, ...o });
const M4 = (x = 0, y = 0, z = 0, ry = 0, s = 1) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), ry), typeof s === 'number' ? new THREE.Vector3(s, s, s) : new THREE.Vector3(...s));
export const rng = (seed) => () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

/** يجمع القطع حسب الخامة ثم يدمج كل خامة في مجسم واحد (استدعاء رسم واحد). */
class Bag {
  constructor() { this.m = new Map(); }
  add(mat, geo, mtx) {
    let g = geo.index ? geo.toNonIndexed() : geo.clone();
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
    g.morphAttributes = {}; g.clearGroups?.();
    if (mtx) g.applyMatrix4(mtx);
    (this.m.get(mat) || this.m.set(mat, []).get(mat)).push(g); return this;
  }
  box(mat, w, h, d, x, y, z, ry = 0) { return this.add(mat, new THREE.BoxGeometry(w, h, d), M4(x, y + h / 2, z, ry)); }
  parts() { return [...this.m].map(([mat, gs]) => { const g = mergeGeometries(gs); gs.forEach(x => x.dispose()); return [mat, g]; }); }
  group({ cast = true, receive = true } = {}) {
    const G = new THREE.Group();
    for (const [mat, g] of this.parts()) { const o = new THREE.Mesh(g, mat); o.castShadow = cast && !mat.userData.noCast; o.receiveShadow = receive; G.add(o); }
    return G;
  }
  /** نسخ متكررة: قائمة [x, y, z, ry, s]. */
  instances(list, { cast = true } = {}) {
    const G = new THREE.Group();
    for (const [mat, g] of this.parts()) { const o = new THREE.InstancedMesh(g, mat, list.length); list.forEach((p, i) => o.setMatrixAt(i, M4(...p))); o.castShadow = cast && !mat.userData.noCast; o.receiveShadow = true; o.computeBoundingSphere(); G.add(o); }
    return G;
  }
}

// ---------------------------------------------------------------------
//  الخامات: زخرفة ورخام وواجهات (في المظلّل، فلا أنسجة تُحمَّل)
// ---------------------------------------------------------------------
const SURF_V = (sh) => { sh.vertexShader = 'varying vec3 vWP; varying vec3 vWN;\n' + sh.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
  { vec4 wp = vec4(transformed, 1.); vec3 wn = objectNormal;
  #ifdef USE_INSTANCING
    wp = instanceMatrix * wp; wn = mat3(instanceMatrix) * wn;
  #endif
  vWP = (modelMatrix * wp).xyz; vWN = mat3(modelMatrix) * wn; }`); };
const SURF_F = `varying vec3 vWP; varying vec3 vWN;\n${NOISE}
vec2 fxUV(){ vec3 n = normalize(vWN); if (abs(n.y) > .7) return vWP.xz; vec2 h = normalize(n.xz); return vec2(dot(vWP.xz, vec2(-h.y, h.x)), vWP.y); }
float fxStar(vec2 p){ p = abs(fract(p) - .5); return min(max(p.x, p.y), (p.x + p.y) * .7071); }
float fxLine(float d, float w){ float a = fwidth(d) + 1e-4; return 1. - smoothstep(w, w + a * 1.5, abs(d)); }
`;
/** حجر فاتح بعروق وفواصل، ومعه (اختيارياً) زخرفة نجمة ثمانية محفورة. */
export function carved(mat, { scale = 1.6, depth = .5, joints = 1, gold = 0 } = {}) {
  return patch(mat, `carved${scale}_${depth}_${joints}_${gold}`, (sh) => {
    SURF_V(sh);
    sh.fragmentShader = SURF_F + sh.fragmentShader.replace('#include <map_fragment>', /* glsl */`#include <map_fragment>
      { vec2 p = fxUV(); float fw = length(fwidth(p)), near = 1. - smoothstep(.12, .7, fw / ${scale.toFixed(2)});
        diffuseColor.rgb *= .93 + .11 * fxF(p * .7);
        ${joints ? `{ vec2 b = vec2(p.x / 1.6 + .5 * mod(floor(p.y / .8), 2.), p.y / .8); vec2 f = min(fract(b), 1. - fract(b)) * vec2(1.6, .8); diffuseColor.rgb *= 1. - .20 * (1. - smoothstep(.006, .02 + fw, min(f.x, f.y))) * (1. - smoothstep(.05, .3, fw)); diffuseColor.rgb *= .965 + .06 * fxH(floor(b)); }` : ''}
        ${depth > 0 ? `float s = fxStar(p / ${scale.toFixed(2)}), s2 = fxStar(p / ${scale.toFixed(2)} + .5);
        float L = max(max(fxLine(s - .30, .022), fxLine(s - .17, .016)), max(fxLine(s2 - .30, .022), fxLine(s2 - .12, .014)));
        float fill = 1. - smoothstep(.16, .18, s);
        ${gold ? `diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.62,.43,.13), max(L, fill * .8) * near);` : `diffuseColor.rgb *= mix(1., 1. - ${depth.toFixed(2)} * L + .10 * fill, near);`}` : ''}
      }`);
  });
}
/** شبك خشبي/معدني (مشربية). */
const mashrabiya = () => patch(std(0x4a3a22, { roughness: .5, metalness: .35 }), 'mashr', (sh) => {
  SURF_V(sh);
  sh.fragmentShader = SURF_F + sh.fragmentShader.replace('#include <map_fragment>', /* glsl */`
    { vec2 p = fxUV() / .42; float n = 1. - smoothstep(.25, 1.1, length(fwidth(p))); float s = fxStar(p), s2 = fxStar(p + .5);
      float L = max(max(fxLine(s - .33, .05), fxLine(s2 - .33, .05)), fxLine(s - .15, .04));
      diffuseColor.rgb = mix(vec3(.17,.125,.07), mix(vec3(.035,.03,.028), vec3(.36,.255,.12), L), n); }`);
});
function gateDoorTex() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 512; const g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 256, 0); gr.addColorStop(0, '#5b3a17'); gr.addColorStop(.5, '#7a5122'); gr.addColorStop(1, '#4f3213'); g.fillStyle = gr; g.fillRect(0, 0, 256, 512);
  g.strokeStyle = '#d9ae4e'; g.lineWidth = 7; g.strokeRect(8, 8, 240, 496); g.lineWidth = 3;
  const star = (x, y, r) => { for (const a of [0, Math.PI / 4]) { g.save(); g.translate(x, y); g.rotate(a); g.strokeRect(-r, -r, r * 2, r * 2); g.restore(); } g.beginPath(); g.arc(x, y, r * .55, 0, 7); g.fillStyle = '#e4bd62'; g.fill(); };
  for (const y of [96, 256, 416]) { g.strokeRect(26, y - 70, 204, 140); star(128, y, 38); for (const [dx, dy] of [[-78, -46], [78, -46], [-78, 46], [78, 46]]) star(128 + dx, y + dy, 11); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
const AR = (n) => String(n).replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[d]);
function textTex(lines, { w = 1024, h = 256, bg = '#0d4a37', fg = '#f2d58a', border = '#c9a227' } = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d');
  g.fillStyle = bg; g.fillRect(0, 0, w, h); g.strokeStyle = border; g.lineWidth = 10; g.strokeRect(10, 10, w - 20, h - 20); g.lineWidth = 3; g.strokeRect(24, 24, w - 48, h - 48);
  g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
  for (const [t, y, size, dir] of lines) { g.direction = dir || 'rtl'; let s = size; do { g.font = `bold ${s}px 'Amiri','Noto Naskh Arabic','Tajawal',sans-serif`; s -= 4; } while (g.measureText(t).width > w - 90 && s > 20); g.fillText(t, w / 2, h * y); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

let MAT = null;
/** الخامات المشتركة تُنشأ لكل مشهد (المحرك يتخلص من خامات المشهد عند مغادرته). */
export function mats() {
  return (MAT = {
    stone: carved(std(0xd9d4c9, { roughness: .62 }), { depth: 0 }),
    carve: carved(std(0xcfc8ba, { roughness: .7 }), { scale: 1.5, depth: .42, joints: 0 }),
    carveBig: carved(std(0xd6d0c3, { roughness: .7 }), { scale: 3.2, depth: .34, joints: 0 }),
    dark: carved(std(0x8d948f, { roughness: .5 }), { depth: 0 }),
    goldCarve: carved(std(0xe2d9c4, { roughness: .5 }), { scale: 1.1, depth: .5, joints: 0, gold: 1 }),
    gold: std(0xd2a23a, { metalness: 1, roughness: .26 }),
    screen: mashrabiya(),
    marble: carved(std(0xe6e3dc, { roughness: .3 }), { depth: 0, joints: 0 }),
    green: std(0x4f8672, { roughness: .45 }),
    glow: Object.assign(std(0xfff0cf, { emissive: 0xffdf9e, emissiveIntensity: 1.6 }), { userData: { noCast: true } }),
    door: std(0xffffff, { map: gateDoorTex(), metalness: .45, roughness: .42 }),
  });
}

/** خامة داخلية: لا تصلها الشمس (المسعى مسقوف) فلا يتسرب ضوؤها عبر السقف. */
export const indoor = (mat) => patch(mat, 'indoor', (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <lights_fragment_begin>', THREE.ShaderChunk.lights_fragment_begin.replace(/NUM_DIR_LIGHTS > 0/g, 'NUM_DIR_LIGHTS > 99')).replace('#include <lights_fragment_maps>', '#include <lights_fragment_maps>\n#if defined( RE_IndirectSpecular )\n radiance *= .14;\n#endif'); });
const ico = (d) => { const g = new THREE.IcosahedronGeometry(1, d); g.deleteAttribute('uv'); g.deleteAttribute('normal'); const m = mergeVertices(g, 1e-3); m.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(m.attributes.position.count * 2), 2)); m.computeVertexNormals(); return m; };

// ---------- أقواس ----------
function archPath(P, cx, y0, w, h, point = .22) {   // قوس مدبّب ثنائي المركز
  const r = w / 2, s = h - r * (1 + point);
  P.moveTo(cx - r, y0); P.lineTo(cx - r, y0 + s);
  P.bezierCurveTo(cx - r, y0 + s + r * .62, cx - r * .48, y0 + h - r * .18, cx, y0 + h);
  P.bezierCurveTo(cx + r * .48, y0 + h - r * .18, cx + r, y0 + s + r * .62, cx + r, y0 + s);
  P.lineTo(cx + r, y0); P.lineTo(cx - r, y0); return P;
}
// منحنى القوس وحده من قدمه اليسرى إلى اليمنى (rev: بالعكس) — لرسم فتحات تبدأ من الأرض ضمن الإطار نفسه
function archEdge(P, cx, y0, w, h, rev = false, point = .22) {
  const r = w / 2, s = y0 + h - r * (1 + point), k = rev ? -1 : 1;
  P.lineTo(cx - r * k, y0); P.lineTo(cx - r * k, s);
  P.bezierCurveTo(cx - r * k, s + r * .62, cx - r * .48 * k, y0 + h - r * .18, cx, y0 + h);
  P.bezierCurveTo(cx + r * .48 * k, y0 + h - r * .18, cx + r * k, s + r * .62, cx + r * k, s);
  P.lineTo(cx + r * k, y0);
}
const slab = (w, h, holes, depth, seg = 10) => {
  const S = new THREE.Shape(); S.moveTo(-w / 2, 0);
  for (const [cx, y0, aw, ah] of holes.filter(q => q[1] <= 0).sort((a, b) => a[0] - b[0])) archEdge(S, cx, 0, aw, ah);
  S.lineTo(w / 2, 0); S.lineTo(w / 2, h); S.lineTo(-w / 2, h); S.lineTo(-w / 2, 0);
  for (const [cx, y0, aw, ah] of holes) if (y0 > 0) S.holes.push(archPath(new THREE.Path(), cx, y0, aw, ah));
  return new THREE.ExtrudeGeometry(S, { depth, bevelEnabled: false, curveSegments: seg });
};
const archBand = (w, h, t, depth, seg = 14) => { const S = new THREE.Shape(); S.moveTo(-w / 2 - t, 0); archEdge(S, 0, 0, w + t * 2, h + t * 1.15); archEdge(S, 0, 0, w, h, true); S.lineTo(-w / 2 - t, 0); return new THREE.ExtrudeGeometry(S, { depth, bevelEnabled: false, curveSegments: seg }); };
const archPane = (w, h, seg = 12) => new THREE.ShapeGeometry(archPath(new THREE.Shape(), 0, 0, w, h), seg);
const lathe = (pts, seg = 24) => new THREE.LatheGeometry(pts.map(p => V2(...p)), seg);
function crescent(bag, mat, x, y, z, s) {
  bag.add(mat, lathe([[.01, 0], [.34, .3], [.1, .62], [.24, .9], [.07, 1.15], [.05, 1.7]], 10), M4(x, y, z, 0, s));
  const S = new THREE.Shape(); S.absarc(0, 0, .8, -Math.PI * .5 + .5, Math.PI * 1.5 - .5, false); S.absarc(0, .22, .62, Math.PI * 1.5 - .62, -Math.PI * .5 + .62, true);
  bag.add(mat, new THREE.ExtrudeGeometry(S, { depth: .14, bevelEnabled: false, curveSegments: 16 }), M4(x, y + 2.45 * s, z - .07 * s, 0, s));
}
const merlons = (bag, mat, w, y, z, step = 1.5, h = 1.3) => { const n = Math.floor(w / step), S = new THREE.Shape(); S.moveTo(-.5, 0); S.lineTo(.5, 0); S.lineTo(.5, .5); S.lineTo(.28, .5); S.lineTo(.28, .8); S.lineTo(0, 1.15); S.lineTo(-.28, .8); S.lineTo(-.28, .5); S.lineTo(-.5, .5); const g = new THREE.ExtrudeGeometry(S, { depth: .4, bevelEnabled: false }); for (let i = 0; i < n; i++) bag.add(mat, g, M4((i - (n - 1) / 2) * step, y, z, 0, [h * .9, h, 1])); };

// ---------------------------------------------------------------------
//  أبواب الحرم
// ---------------------------------------------------------------------
/** باب كبير: بوابة مرخّمة بثلاثة عقود متدرجة الغور، وأبواب مذهّبة، وشبابيك مشربية، ولوحة الاسم والرقم. الواجهة نحو ‎+Z. */
export function grandGate(A, { name, en, num, big = true }) {
  const B = new Bag(), W = big ? 46 : 17, H = big ? 31 : 20, cw = big ? 11 : 7, ch = big ? 21 : 13.5, Z = 7;
  const side = big ? [-15.4, 15.4] : [], sw = 7.4, sh = 13;
  const arches = [[0, cw, ch], ...side.map(x => [x, sw, sh])];
  // ثلاث طبقات متراجعة تعطي عمق المدخل
  [[0, 1.5, A.stone, 0], [.75, 1.5, A.dark, 1.5], [1.4, 1.6, A.stone, 3]].forEach(([inset, d, mt, back]) => B.add(mt, slab(W, inset ? H - 3.5 : H, arches.map(([x, w, h]) => [x, -.01, w - inset * 2, h - inset * 1.25]), d), M4(0, 0, Z - d - back)));
  B.box(A.stone, W, H - .6, 3.2, 0, 0, -1);
  for (const [x, w, h] of arches) {
    const iw = w - 2.8, ih = h - 1.75, dh = Math.min(7.2, ih * .5);
    B.add(A.goldCarve, archBand(w, h, .75, .35), M4(x, 0, Z)); B.add(A.dark, archBand(w + 1.5, h + .85, .4, .6), M4(x, 0, Z));
    B.add(A.screen, archPane(iw, ih), M4(x, 0, .75));
    B.box(A.carve, iw + .1, .9, .5, x, dh, .75); B.box(A.gold, iw + .1, .14, .56, x, dh + .9, .78);
    const n = big && w === cw ? 4 : 2, lw = iw / n;
    for (let i = 0; i < n; i++) B.add(A.door, new THREE.BoxGeometry(lw - .14, dh, .22), M4(x - iw / 2 + lw * (i + .5), dh / 2, .95));
    // فانوس معلّق
    B.box(A.gold, .06, h * .2, .06, x, h * .72, 3.6); B.add(A.glow, lathe([[.05, 0], [.55, .35], [.62, 1.2], [.35, 1.6], [.08, 1.9]], 8), M4(x, h * .72 - 1.9, 3.6, 0, big ? 1 : .7));
  }
  // أكتاف وأعمدة ملتصقة وتيجان
  const px = big ? [-22.2, -8.6, 8.6, 22.2] : [-7.6, 7.6];
  for (const x of px) { B.box(A.stone, 1.7, H - 4.5, .9, x, 0, Z + .3); B.box(A.dark, 2.1, 1.4, 1.2, x, 0, Z + .35); B.box(A.goldCarve, 2.1, 1.1, 1.2, x, H - 5.2, Z + .35); }
  // شبابيك علوية فوق العقدين الجانبيين، ولوحات زخرفية
  for (const x of side) { for (const dx of [-2.3, 0, 2.3]) { B.add(A.screen, archPane(1.7, 5.2), M4(x + dx, 15.6, Z + .04)); B.add(A.carve, archBand(1.7, 5.2, .28, .28), M4(x + dx, 15.6, Z)); } B.box(A.carveBig, 11, .7, .3, x, 14.4, Z + .1); }
  if (big) for (const x of [-7, 7]) B.add(A.carve, new THREE.CylinderGeometry(1, 1, .3, 8).rotateX(Math.PI / 2), M4(x * .93, ch - .8, Z + .12));
  // الأفاريز والشرّافات
  B.box(A.carveBig, W - .6, 2.6, .35, 0, H - 4.1, Z + .1); B.box(A.dark, W + .8, .5, 1.4, 0, H - 1.5, Z - .2); B.box(A.stone, W + 1.4, .7, 2, 0, H - 1, Z - .3);
  merlons(B, A.stone, W + 1, H - .3, Z - .4, big ? 1.55 : 1.4, big ? 1.35 : 1.1);
  // درجات المدخل
  B.box(A.marble, W + 2, .16, 5, 0, 0, Z + 2.2);
  const G = B.group();
  // اسم الباب (عربي/إنجليزي) ورقمه المضيء على الجانبين
  const nw = big ? 13 : 9, sign = new THREE.Mesh(new THREE.BoxGeometry(nw, nw / 4.6, .3), [A.gold, A.gold, A.gold, A.gold, new THREE.MeshStandardMaterial({ map: textTex([[name, .38, 118], [en, .78, 54, 'ltr']], { h: 224 }), emissive: 0xffffff, emissiveIntensity: .18, roughness: .5 }), A.gold]);
  sign.material[4].emissiveMap = sign.material[4].map; sign.position.set(0, big ? H - 6.4 + .3 : H - 5.2, Z + .75); G.add(sign);
  if (num) {
    const t = textTex([[AR(num), .36, 150], [String(num), .76, 96, 'ltr']], { w: 256, h: 256, bg: '#f6f4ea', fg: '#0d4a37' }), m = new THREE.MeshStandardMaterial({ map: t, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: .55 });
    for (const x of big ? [-8.6, 8.6] : [-5.3, 5.3]) { const o = new THREE.Mesh(new THREE.BoxGeometry(1.9, 1.9, .24), m); o.position.set(x, 4.6, Z + .95); G.add(o); }
  }
  return G;
}

/** مئذنة: قاعدة مربعة، بدن مثمّن بحنايا، شرفتان مقرنستان، جوسق بأعمدة، وهلال. الارتفاع نحو 89 م. */
export function minaretBag(A) {
  const B = new Bag();
  B.box(A.stone, 7.6, 27, 7.6, 0, 0, 0); B.box(A.dark, 8.4, .9, 8.4, 0, 26.4, 0); B.box(A.carve, 7.9, 2.4, 7.9, 0, 23.4, 0);
  for (let i = 0; i < 4; i++) { const m = new THREE.Matrix4().makeRotationY(i * Math.PI / 2); B.add(A.screen, archPane(2.2, 9), m.clone().multiply(M4(0, 9, 3.84))); B.add(A.carve, archBand(2.2, 9, .4, .3), m.clone().multiply(M4(0, 9, 3.8))); }
  const oct = (r0, r1, y0, y1, mt = A.stone, seg = 8) => { const g = new THREE.CylinderGeometry(r1, r0, y1 - y0, seg); g.rotateY(Math.PI / 8); B.add(mt, g.toNonIndexed(), M4(0, (y0 + y1) / 2, 0)); };
  const flat = (g) => { const q = g.toNonIndexed(); q.computeVertexNormals(); return q; };
  oct(3.5, 3.3, 27.3, 47); oct(3.5, 3.5, 44, 45.6, A.carve);
  for (let i = 0; i < 8; i++) { const m = new THREE.Matrix4().makeRotationY(i * Math.PI / 4); B.add(A.dark, archBand(1.35, 10.5, .22, .2), m.clone().multiply(M4(0, 30.5, 3.08))); }
  const balcony = (r, y) => { B.add(A.carve, flat(lathe([[r, 0], [r + .5, .7], [r + .55, 1], [r + 1.1, 1.7], [r + 1.15, 2], [r + 1.75, 2.7], [r + 1.75, 3], [r * .6, 3]], 16)), M4(0, y, 0)); B.add(A.stone, flat(lathe([[r + 1.7, 0], [r + 1.7, 1.1], [r + 1.5, 1.1], [r + 1.5, 0]], 16)), M4(0, y + 3, 0)); B.add(A.gold, lathe([[r + 1.74, 0], [r + 1.74, .14], [r + 1.46, .14]], 16), M4(0, y + 4.1, 0)); };
  balcony(3.2, 47);
  oct(2.7, 2.5, 50, 64, A.stone, 16); for (const y of [54, 58.5, 63]) oct(2.72, 2.72, y, y + .5, A.dark, 16);
  balcony(2.45, 64);
  for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; B.add(A.marble, new THREE.CylinderGeometry(.2, .24, 6, 8), M4(Math.cos(a) * 1.8, 70, Math.sin(a) * 1.8)); }
  B.add(A.glow, new THREE.CylinderGeometry(1.1, 1.1, 5.4, 12), M4(0, 69.8, 0)); oct(2.5, 2.5, 73, 74, A.carve, 16);
  B.add(A.green, lathe([[2.45, 0], [2.5, 1], [2.1, 2.6], [1.4, 4.6], [.9, 6.6], [.5, 8.4], [.3, 9.4]], 16), M4(0, 74, 0));
  crescent(B, A.gold, 0, 83.2, 0, 1.75);
  return B;
}
export const minarets = (A, list) => minaretBag(A).instances(list);

// ---------------------------------------------------------------------
//  المسعى والصفا والمروة
// ---------------------------------------------------------------------
/** بهو المسعى: ممران بعرض 13 م، عقود رخامية، سقف بزخرفة نجمية، شرائط خضراء بين العلمين، ومنحدران يرقيان إلى الصفا والمروة. */
export function masaHall(scene, { MX, SAFA, MARWA, G1, G2, rampY }) {
  const A = mats(), BAY = 9.2, H = 9.1, HW = 13.4, z0 = SAFA + 3, n = Math.round((z0 - (MARWA - 3)) / BAY), L = (z0 - (MARWA - 3)) / n;
  const wall = carved(std(0xd8d2c6, { roughness: .45, envMapIntensity: .5 }), { depth: 0 }), ceil = carved(std(0xe4e0d6, { roughness: .85, envMapIntensity: .4 }), { scale: 2.3, depth: .5, joints: 0 });
  const col = carved(std(0xded9cf, { roughness: .22, envMapIntensity: .6 }), { depth: 0, joints: 0 }), carve = carved(std(0xcdc5b4, { roughness: .6, envMapIntensity: .5 }), { scale: 1.15, depth: .5, joints: 0 });
  const base = std(0x6d7a72, { roughness: .3 }), led = Object.assign(std(0xffffff, { emissive: 0xfff1d6, emissiveIntensity: 2 }), { userData: { noCast: true } }), green = Object.assign(std(0x0c5a35, { emissive: 0x12e07a, emissiveIntensity: 2.1 }), { userData: { noCast: true } });
  const bay = (isGreen) => {
    const B = new Bag();
    // الجداران: عقد عميق فيه شبك، وحزام زخرفي ووزرة
    for (const s of [-1, 1]) {
      const R = new THREE.Matrix4().makeRotationY(-s * Math.PI / 2).setPosition(s * HW, 0, 0);
      const add = (m, g, x, y, z) => B.add(m, g, R.clone().multiply(M4(x, y, z)));
      add(wall, slab(L, H, [[0, 1.1, 5.6, 6.3]], .7), 0, 0, 0);
      add(A.screen, archPane(5.6, 6.3), 0, 1.1, -.05); add(carve, archBand(5.6, 6.3, .5, .22), 0, 1.1, .62);
      add(base, new THREE.BoxGeometry(L, 1.1, .16), 0, .55, .76); add(A.gold, new THREE.BoxGeometry(L, .08, .2), 0, 1.13, .78);
      add(carve, new THREE.BoxGeometry(L, .8, .14), 0, H - .55, .74);
      if (isGreen) { add(green, new THREE.BoxGeometry(L, .16, .1), 0, H - 1.15, .8); }
    }
    // عقد عرضي فوق كل ممر
    for (const s of [-1, 1]) {
      const S = new THREE.Shape(); const hw = HW / 2; S.moveTo(-hw, 5.4); S.lineTo(-hw, H); S.lineTo(hw, H); S.lineTo(hw, 5.4); S.lineTo(hw - .8, 5.4); S.bezierCurveTo(hw - .9, 7.3, hw * .55, 8.05, 0, 8.25); S.bezierCurveTo(-hw * .55, 8.05, -hw + .9, 7.3, -hw + .8, 5.4); S.lineTo(-hw, 5.4);
      B.add(carve, new THREE.ExtrudeGeometry(S, { depth: .9, bevelEnabled: false, curveSegments: 10 }), M4(s * hw, 0, -L / 2 - .45));
      if (isGreen) { const E = new THREE.CatmullRomCurve3([[-hw + .85, 5.4], [-hw + 1.3, 7.1], [-hw * .5, 8], [0, 8.18], [hw * .5, 8], [hw - 1.3, 7.1], [hw - .85, 5.4]].map(p => new THREE.Vector3(p[0], p[1], 0))); B.add(green, new THREE.TubeGeometry(E, 24, .07, 6), M4(s * hw, 0, -L / 2 + .52)); B.add(green, new THREE.TubeGeometry(E, 24, .07, 6), M4(s * hw, 0, -L / 2 - .52)); }
      // ثريا مسطحة
      B.add(A.gold, lathe([[.2, .5], [1.15, .32], [1.25, 0], [1.1, 0]], 20), M4(s * hw, H - .55, 0)); B.add(isGreen ? green : led, new THREE.CylinderGeometry(1.08, 1.08, .06, 20), M4(s * hw, H - .5, 0));
      // عمود ملتصق
      B.add(col, new THREE.CylinderGeometry(.42, .46, 4.6, 16), M4(s * (HW - .5), 2.9, -L / 2)); B.box(base, 1.15, .62, 1.15, s * (HW - .5), 0, -L / 2); B.add(carve, lathe([[.42, 0], [.5, .15], [.8, .75], [.85, .9], [.2, .9]], 16), M4(s * (HW - .5), 5.1, -L / 2));
    }
    // العمود الأوسط الفاصل بين الممرين بتاج مذهّب
    B.box(base, 1.5, .8, 1.5, 0, 0, -L / 2); B.add(col, new THREE.CylinderGeometry(.55, .6, 4.3, 20), M4(0, 2.95, -L / 2)); B.add(A.gold, new THREE.CylinderGeometry(.62, .62, .16, 20), M4(0, .95, -L / 2)); B.add(carve, lathe([[.55, 0], [.65, .2], [1.1, .85], [1.15, 1.05], [.2, 1.05]], 20), M4(0, 5.05, -L / 2)); B.add(A.gold, new THREE.CylinderGeometry(.6, .6, .12, 20), M4(0, 5.05, -L / 2));
    // حاجز منخفض من الرخام والزجاج
    B.box(base, .5, .5, L - 1.5, 0, 0, 0); B.box(A.gold, .12, .07, L - 1.5, 0, 1.02, 0); for (const dz of [-L * .3, 0, L * .3]) B.box(A.gold, .07, .55, .07, 0, .5, dz);
    B.add(ceil, new THREE.PlaneGeometry(HW * 2, L).rotateX(Math.PI / 2), M4(0, H, 0));
    return B;
  };
  [wall, ceil, col, carve, base, led, green, ...Object.values(A)].forEach(indoor);
  for (const m of [wall, ceil, col, carve, base]) { m.emissive.set(m === base ? 0x2c3028 : 0x8f7a5c); m.emissiveIntensity = m === ceil ? .42 : .2; }
  const nb = [], gb = [];
  for (let i = 0; i < n; i++) { const z = z0 - L * (i + .5); (z < G1 && z > G2 ? gb : nb).push([MX, 0, z]); }
  scene.add(bay(false).instances(nb, { cast: false }), bay(true).instances(gb, { cast: false }));
  // أرضية بعرض الممرين تعلو برفق عند الطرفين
  const fg = new THREE.PlaneGeometry(HW * 2, SAFA - MARWA + 34, 2, 380); fg.rotateX(-Math.PI / 2); fg.translate(MX, 0, (SAFA + MARWA) / 2);
  const p = fg.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, rampY(p.getZ(i)) + .012); fg.computeVertexNormals();
  const floor = new THREE.Mesh(fg, indoor(carved(std(0xd9d2c4, { roughness: .3, envMapIntensity: .1, emissive: 0x8f7a5c, emissiveIntensity: .12 }), { depth: 0 }))); floor.receiveShadow = true; scene.add(floor);
  for (const [z, d] of [[SAFA + 3, 1], [MARWA - 3, -1]]) hillEnd(scene, A, { MX, z, d, HW, H, y: rampY(z), wall, carve, base, col, led });
  return { length: SAFA - MARWA };
}
/** طرف المسعى: صخور الجبل الأصلية خلف حاجز زجاجي، في إيوان نصف دائري تعلوه قبة. */
function hillEnd(scene, A, { MX, z, d, HW, H, y, wall, carve, base, col, led }) {
  const B = new Bag(), g0 = new THREE.Group(); g0.position.set(MX, 0, z); g0.rotation.y = d > 0 ? 0 : Math.PI;
  const R = HW, seg = 9;
  for (let i = 0; i < seg; i++) {   // الجدار المنحني بعقود
    const a = Math.PI * (i + .5) / seg, w = 2 * R * Math.sin(Math.PI / seg / 2) + .05, m = M4(Math.cos(a) * R, 0, Math.sin(a) * R, -a - Math.PI / 2);
    B.add(wall, slab(w, H + .2, [[0, 1.6, 2.9, 5.8]], .6, 8), m); B.add(A.screen, archPane(2.9, 5.8), m.clone().multiply(M4(0, 1.6, -.02)));
    B.add(carve, archBand(2.9, 5.8, .35, .16, 8), m.clone().multiply(M4(0, 1.6, .6))); B.add(carve, new THREE.BoxGeometry(w, .9, .2), m.clone().multiply(M4(0, H - .5, .66))); B.add(base, new THREE.BoxGeometry(w, 1.3, .2), m.clone().multiply(M4(0, 1.4, .66)));
    const b = Math.PI * i / seg; if (i) B.add(col, new THREE.CylinderGeometry(.26, .28, 6, 12), M4(Math.cos(b) * (R - .75), 3.6 + y * .4, Math.sin(b) * (R - .75)));
  }
  // قبة من الداخل على رقبة مضيئة
  const cz = R * .42, r = 6.6; const S = new THREE.Shape(); S.moveTo(-R, -.2); S.absarc(0, 0, R, 0, Math.PI, false); S.lineTo(-R, -.2); const hole = new THREE.Path(); hole.absarc(0, cz, r, 0, Math.PI * 2, true); S.holes.push(hole);
  const cg = new THREE.ShapeGeometry(S, 40); cg.rotateX(Math.PI / 2); const cm = carved(std(0xe4e0d6, { roughness: .85, side: THREE.DoubleSide, envMapIntensity: .4 }), { scale: 2.3, depth: .5, joints: 0 }); B.add(cm, cg, M4(0, H, 0));
  const dome = carved(std(0xe9dfc6, { roughness: .6, side: THREE.DoubleSide, envMapIntensity: .6 }), { scale: 1.4, depth: .5, joints: 0, gold: 1 });
  B.add(dome, lathe([[r, 0], [r, 1.6], [r * .96, 3], [r * .8, 4.9], [r * .5, 6.4], [r * .2, 7.2], [.02, 7.4]], 40), M4(0, H, cz)); B.add(led, lathe([[r - .06, .2], [r - .06, .42]], 40), M4(0, H, cz)); B.add(A.gold, lathe([[r - .05, 1.5], [r - .16, 1.6], [r - .05, 1.72]], 40), M4(0, H, cz));
  B.add(A.gold, new THREE.CylinderGeometry(.05, .05, 5, 6), M4(0, H + 4.8, cz)); B.add(led, lathe([[.1, 0], [1.4, .3], [1.6, .7], [1, 1], [.1, 1.2]], 20), M4(0, H + 1.4, cz)); B.add(A.gold, lathe([[1.5, .2], [1.75, .5], [1.5, .8]], 20), M4(0, H + 1.4, cz));
  indoor(cm); indoor(dome); g0.add(B.group({ cast: false }));
  // الصخور الطبيعية المصقولة
  const rock = patch(std(0x7d6a58, { roughness: .55, envMapIntensity: .6 }), 'rock', (sh) => { SURF_V(sh); sh.fragmentShader = SURF_F + sh.fragmentShader.replace('#include <map_fragment>', `{ vec3 q = vWP * .9; float a = fxF(q.xz + q.y * .7), b = fxF(q.xy * 3.1 + a * 2.); diffuseColor.rgb = mix(vec3(.20,.155,.12), vec3(.50,.41,.32), a * .7 + b * .45) * (.8 + .4 * fxN(q.zy * 14.)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.62,.55,.46), smoothstep(.62,.7,fxF(q.xz*.6+q.yy))*.35); }`); });
  indoor(rock); const rnd = rng(d > 0 ? 5 : 9), RB = new Bag(), nR = d > 0 ? 26 : 19;
  for (let i = 0; i < nR; i++) {
    const g = ico(3), q = g.attributes.position, s = 1 + rnd() * 1.5, o = rnd() * 50, v = new THREE.Vector3();
    for (let j = 0; j < q.count; j++) { v.fromBufferAttribute(q, j); const k = 1 + .22 * Math.sin(v.x * 3.1 + o) * Math.cos(v.y * 2.7 + o * 2) + .1 * Math.sin(v.z * 7 + o) + .05 * Math.sin((v.x + v.y) * 13 + o); q.setXYZ(j, v.x * k, v.y * k * .72, v.z * k); }
    g.computeVertexNormals(); const a = rnd() * Math.PI, rr = Math.sqrt(rnd()) * 6.6; const zz = 3.6 + Math.sin(a) * rr * .85, xx = Math.cos(a) * rr;
    RB.add(rock, g, M4(xx, y + (zz - 3) * .24 + rnd() * .3 - .1, zz, rnd() * 6, s));
  }
  g0.add(RB.group({ cast: true }));
  // حاجز زجاجي
  const glass = new THREE.Mesh(new THREE.BoxGeometry(16, 1.25, .05), new THREE.MeshPhysicalMaterial({ color: 0xcfe6e0, transparent: true, opacity: .2, roughness: .05, depthWrite: false })); glass.position.set(0, y + .75, 1.35); glass.renderOrder = 2; g0.add(glass);
  const rail = new Bag(); rail.box(A.gold, 16.2, .08, .12, 0, y + 1.38, 1.35); rail.box(base, 16.2, .16, .3, 0, y, 1.35); for (let i = 0; i <= 8; i++) rail.box(A.gold, .07, 1.4, .07, -8 + i * 2, y, 1.35); g0.add(rail.group({ cast: false }));
  const l = new THREE.PointLight(0xffe3b4, 95, 30, 1.7); l.position.set(0, H - .6, cz); g0.add(l);
  scene.add(g0);
}

// ---------------------------------------------------------------------
//  واجهات المباني: كل مبنى (جزء متصل) يأخذ طرازاً ولوناً وارتفاعاً
// ---------------------------------------------------------------------
export function tagBuildings(mesh, drop = null, ground = null) {
  let g = mesh.geometry; if (g.attributes.aB) return;
  const p = g.attributes.position, idx = g.index, n = p.count, par = new Int32Array(n), key = new Map();
  const find = (a) => { while (par[a] !== a) { par[a] = par[par[a]]; a = par[a]; } return a; };
  mesh.updateWorldMatrix(true, false); const e = mesh.matrixWorld, v = new THREE.Vector3(), W = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { par[i] = i; v.fromBufferAttribute(p, i).applyMatrix4(e).toArray(W, i * 3); const k = `${Math.round(W[i * 3] * 5)},${Math.round(W[i * 3 + 1] * 5)},${Math.round(W[i * 3 + 2] * 5)}`; if (key.has(k)) par[i] = key.get(k); else key.set(k, i); }
  const T = idx ? idx.count : n, I = (i) => idx ? idx.getX(i) : i;
  for (let i = 0; i < T; i += 3) { const a = find(I(i)), b = find(I(i + 1)); par[b] = a; par[find(I(i + 2))] = find(a); }
  const lo = new Float32Array(n).fill(1e9), hi = new Float32Array(n).fill(-1e9);
  for (let i = 0; i < n; i++) { const r = find(i), y = W[i * 3 + 1]; if (y < lo[r]) lo[r] = y; if (y > hi[r]) hi[r] = y; }
  const out = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { const r = find(i), h = Math.sin(r * 12.9898) * 43758.5453; out[i * 3] = h - Math.floor(h); out[i * 3 + 1] = lo[r]; out[i * 3 + 2] = hi[r]; }
  // إسقاط المباني المتراكبة مع مجمع أبراج البيت، وإنزال ما سُوّيت أرضه
  if (drop || ground) {
    const sx = new Float64Array(n), sz = new Float64Array(n), c = new Int32Array(n), dy = new Float32Array(n), inv = e.clone().invert();
    for (let i = 0; i < n; i++) { const r = find(i); sx[r] += W[i * 3]; sz[r] += W[i * 3 + 2]; c[r]++; }
    for (let i = 0; i < n; i++) if (find(i) === i) { const x = sx[i] / c[i], z = sz[i] / c[i]; dy[i] = drop?.(x, z) ? -5000 : ground ? ground(x, z) : 0; }
    for (let i = 0; i < n; i++) { const d = dy[find(i)]; if (!d) continue; v.set(W[i * 3], W[i * 3 + 1] + d, W[i * 3 + 2]).applyMatrix4(inv); p.setXYZ(i, v.x, v.y, v.z); out[i * 3 + 1] += d; out[i * 3 + 2] += d; }
    p.needsUpdate = true; g.computeBoundingSphere(); g.computeBoundingBox();
  }
  g.setAttribute('aB', new THREE.BufferAttribute(out, 3));
}
export function facade(mat, { style = -1 } = {}) {
  mat.map = null; mat.emissiveMap = null; mat.normalMap = null; mat.roughnessMap = null; mat.metalnessMap = null; mat.color.set(0xffffff); mat.metalness = 0; mat.emissive.set(0xffffff); mat.envMapIntensity = 1.7;
  return patch(mat, `facade${style}`, (sh) => {
    SURF_V(sh);
    sh.vertexShader = 'attribute vec3 aB; varying vec3 vB;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vB = aB;');
    sh.fragmentShader = `varying vec3 vB; float fGl = 0., fLit = 0.;\n${SURF_F}` + sh.fragmentShader.replace('#include <map_fragment>', /* glsl */`
      { vec3 nn = normalize(vWN); vec2 p = fxUV(); float id = vB.x, y = vWP.y - vB.y, H = max(vB.z - vB.y, 3.), top = vB.z - vWP.y;
        float st = ${style >= 0 ? style.toFixed(1) : 'floor(fract(id * 7.31) * 5.)'}, tn = fract(id * 23.7);
        vec3 wall = tn < .22 ? vec3(.66,.58,.46) : tn < .42 ? vec3(.74,.70,.62) : tn < .6 ? vec3(.58,.47,.36) : tn < .8 ? vec3(.70,.63,.52) : vec3(.52,.50,.47);
        wall *= .9 + .16 * fract(id * 91.3);
        float fw = length(fwidth(p)), far = smoothstep(.5, 2.4, fw), W = st == 3. ? 2.4 : st == 1. ? 4.2 : 3.4, F = 3.5;
        vec2 c = vec2(p.x / W, y / F), f = fract(c), ci = floor(c); vec2 a = fwidth(c) + 1e-4;
        vec2 h = st == 2. ? vec2(.46, .44) : st == 3. ? vec2(.30, .40) : st == 1. ? vec2(.36, .31) : vec2(.29, .33);
        vec2 d = abs(f - vec2(.5, .52)); float win = (1. - smoothstep(h.x - a.x, h.x, d.x)) * (1. - smoothstep(h.y - a.y, h.y, d.y));
        if (st == 0. || st == 4.) { vec2 q = vec2((f.x - .5) * W, (f.y - .62) * F); if (q.y > 0.) win *= 1. - smoothstep(h.x * W - .1, h.x * W, length(q * vec2(1., 1.15))); }   // نوافذ معقودة
        float fr = (1. - smoothstep(h.x + .035, h.x + .035 + a.x, d.x)) * (1. - smoothstep(h.y + .035, h.y + .035 + a.y, d.y));
        float r = fxH(ci + id * 57.);
        vec3 sky = mix(vec3(.10,.13,.15), vec3(.34,.43,.50), clamp(f.y * .5 + r * .5, 0., 1.)), gl = mix(sky * .55, vec3(.42,.36,.28), step(.72, r) * .55);
        gl *= .55 + .45 * smoothstep(.0, .22, h.y - (f.y - .52) + -.02);                       // ظل عتبة النافذة
        gl = mix(gl, vec3(.09), step(abs(f.x - .5), .012 + a.x * .5) * .7 * (1. - far));
        wall *= 1.22; vec3 w = wall * (.94 + .08 * fxF(p * .35)) * (.97 + .06 * fxN(p * 6.));
        w = mix(w, wall * 1.18, (fr - win) * .8 * (1. - far));                                 // إطار
        float slab = 1. - smoothstep(.03, .03 + a.y, f.y); w *= 1. - slab * .22;
        if (st == 1.) { float bal = step(f.y, .30) * step(d.x, .42); w = mix(w, wall * 1.1, bal * .7); w *= 1. - .3 * bal * step(.5, fract(p.x * 4.)) * (1. - smoothstep(.02, .12, fw)); }  // شرفات
        if (st == 3.) { float pl = smoothstep(.40, .44, d.x); w *= .86 + .26 * pl; }               // أكتاف رأسية
        if (st == 4.) { float s = fxStar(p / 1.7); w *= 1. - .16 * fxLine(s - .3, .03) * step(.5, fract(ci.y * .25)) * (1. - smoothstep(.08, .4, fw)); }
        w *= 1. - .10 * smoothstep(.5, 1., fxN(vec2(p.x * 1.3, p.y * .07))) ;                     // آثار الطقس
        float ground = step(y, 4.6) * step(0., y);                                                         // دور المحال
        if (ground > .5) { vec2 sc = vec2(p.x / 5.2, y / 4.6), sf = fract(sc); float shp = step(abs(sf.x - .5), .43) * step(sf.y, .70); float rr = fxH(vec2(floor(sc.x), id * 31.));
          win = shp; gl = mix(vec3(.10,.10,.10), vec3(.55,.42,.24), .35 + .4 * rr) * (.7 + .3 * sf.y); w = wall * .82;
          float sg = step(.72, sf.y) * step(sf.y, .92) * step(abs(sf.x - .5), .43); vec3 sgc = rr < .3 ? vec3(.05,.27,.20) : rr < .55 ? vec3(.42,.10,.08) : rr < .8 ? vec3(.10,.18,.34) : vec3(.50,.36,.12); w = mix(w, sgc, sg); }
        float cor = smoothstep(1.7, 1.6, top); w = mix(w, wall * 1.16 * (.8 + .2 * step(.5, fract(p.x / .9))), cor); win *= 1. - cor;
        w *= mix(.62, 1., smoothstep(0., 9., y));                                              // عتمة عند الأرض
        if (abs(nn.y) > .7) { win = 0.; w = vec3(.55,.52,.47) * (.85 + .25 * fxF(vWP.xz * .5)); }
        fGl = win; fLit = win * step(.52, fxH(ci * 1.7 + id * 13.)) * (.5 + .7 * r);
        diffuseColor.rgb = mix(w, gl, win); }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(.86, .16, fGl);')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance *= fLit * vec3(1.,.74,.42);');
  });
}
const tag = (g, id, y0, y1) => { const n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = id; a[i * 3 + 1] = y0; a[i * 3 + 2] = y1; } g.setAttribute('aB', new THREE.BufferAttribute(a, 3)); return g; };

// ---------------------------------------------------------------------
//  أبراج البيت وبرج الساعة
// ---------------------------------------------------------------------
function clockTex() {
  const S = 1024, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d'); g.translate(S / 2, S / 2);
  g.fillStyle = '#0c4a38'; g.fillRect(-S / 2, -S / 2, S, S); g.strokeStyle = '#d5ab47'; g.lineWidth = 26; g.strokeRect(-S / 2 + 20, -S / 2 + 20, S - 40, S - 40);
  for (const [x, y] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) for (const a of [0, Math.PI / 4]) { g.save(); g.translate(x * 420, y * 420); g.rotate(a); g.lineWidth = 7; g.strokeRect(-34, -34, 68, 68); g.restore(); }
  g.beginPath(); g.arc(0, 0, 455, 0, 7); g.fillStyle = '#f7f6ef'; g.fill(); g.lineWidth = 30; g.stroke(); g.beginPath(); g.arc(0, 0, 250, 0, 7); g.lineWidth = 5; g.stroke();
  for (let i = 0; i < 60; i++) { g.save(); g.rotate(i * Math.PI / 30); g.fillStyle = '#0c4a38'; i % 5 ? g.fillRect(-4, -425, 8, 26) : g.fillRect(-15, -428, 30, 112); g.restore(); }
  g.lineWidth = 6; for (let i = 0; i < 8; i++) { g.save(); g.rotate(i * Math.PI / 4); g.strokeRect(-70, -70, 140, 140); g.restore(); }
  // الوقت الحقيقي بمكة المكرمة لحظة فتح المشهد
  const now = new Date(Date.now() + 3 * 3600e3), mi = now.getUTCMinutes(), hr = now.getUTCHours() % 12 + mi / 60;
  const hand = (a, l, w) => { g.save(); g.rotate(a); g.fillStyle = '#0b3d2e'; g.beginPath(); g.moveTo(-w, 70); g.lineTo(-w * .7, -l * .82); g.lineTo(0, -l); g.lineTo(w * .7, -l * .82); g.lineTo(w, 70); g.fill(); g.restore(); };
  hand(hr * Math.PI / 6, 265, 24); hand(mi * Math.PI / 30, 390, 16); g.beginPath(); g.arc(0, 0, 34, 0, 7); g.fillStyle = '#d5ab47'; g.fill();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
export function abraj(scene, ab, axis) {
  const A = mats(), G = new THREE.Group(), base = ab.base || 0;
  const fm = facade(std(0xffffff, { emissiveIntensity: 0 }), { style: 3 }), fp = facade(std(0xffffff, { emissiveIntensity: 0 }), { style: 0 });
  const roof = std(0xb9ad98, { roughness: .9 }), trim = carved(std(0xc9b48e, { roughness: .7 }), { scale: 3.4, depth: .4, joints: 0 });
  // المنصّة على المسقط الحقيقي (المجمع التجاري والمواقف)
  const S = new THREE.Shape(ab.poly.map(([x, z]) => V2(x, -z))), PH = 58; const pg = new THREE.ExtrudeGeometry(S, { depth: PH + 25, bevelEnabled: false }); pg.rotateX(-Math.PI / 2); pg.translate(0, base - 25, 0);
  const pod = new THREE.Mesh(tag(pg, .31, base - 2, base + PH), fp); G.add(pod);
  // اتجاه الحرم من المجمع
  const fx = -ab.x / Math.hypot(ab.x, ab.z), fz = -ab.z / Math.hypot(ab.x, ab.z), yaw = Math.atan2(fx, fz), rx = fz, rz = -fx;
  const at = (r, f) => [ab.x + rx * r + fx * f, ab.z + rz * r + fz * f];
  const B = new Bag(), body = [], top = base + PH;
  const tower = (r, f, w, d, h, id) => {
    const [x, z] = at(r, f); const add = (ww, dd, y0, y1) => { const g = new THREE.BoxGeometry(ww, y1 - y0, dd).toNonIndexed(); g.applyMatrix4(M4(x, (y0 + y1) / 2, z, yaw)); body.push(tag(g, id, top - 2, top + h)); };
    add(w, d, top - 2, top + h * .84); add(w * .42, d + 5, top - 2, top + h * .92); add(w + 5, d * .42, top - 2, top + h * .92); add(w * .7, d * .7, top + h * .84, top + h);
    const L = (dx, dy, dz) => M4(x, 0, z, yaw).multiply(M4(dx, dy, dz));
    B.add(trim, new THREE.BoxGeometry(w + 2, 3.5, d + 2), L(0, top + h * .84, 0)); B.add(trim, new THREE.BoxGeometry(w * .74, 3, d * .74), L(0, top + h, 0));
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { B.add(trim, new THREE.CylinderGeometry(2.6, 2.6, 12, 8), L(sx * w * .46, top + h * .84 + 6, sz * d * .46)); B.add(A.green, lathe([[2.7, 0], [2.4, 2.4], [1.2, 5], [.2, 7.5]], 10), L(sx * w * .46, top + h * .84 + 12, sz * d * .46)); }
    B.add(A.green, lathe([[w * .26, 0], [w * .27, 3], [w * .2, 9], [w * .08, 14], [.3, 18]], 20), L(0, top + h + 1.5, 0)); crescent(B, A.gold, x, top + h + 19, z, 2.6);
  };
  // ثلاثة أبراج عن كل جانب، يتوسطها برج الساعة
  [[-82, 14, 36, 32, 170, .12], [-50, 72, 34, 32, 188, .52], [-62, -50, 40, 34, 196, .34], [82, 14, 36, 32, 170, .12], [50, 72, 34, 32, 188, .52], [62, -50, 40, 34, 196, .34]].forEach(t => tower(...t));
  // برج الساعة
  const [cx, cz] = axis || at(0, 6), K = (x, y, z, r = 0) => M4(cx, 0, cz, yaw).multiply(M4(x, y, z, r)), cw = 50, y1 = top + 292, y2 = y1 + 52;
  const box = (w, d, a, b) => { const g = new THREE.BoxGeometry(w, b - a, d).toNonIndexed(); g.applyMatrix4(K(0, (a + b) / 2, 0)); body.push(tag(g, .12, top - 2, y1)); };
  box(cw, cw, top - 2, y1); box(cw * .46, cw + 7, top - 2, y1 - 14); box(cw + 7, cw * .46, top - 2, y1 - 14); box(cw + 26, cw * .7, top - 2, top + 150); box(cw * .7, cw + 20, top - 2, top + 120);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { B.add(trim, new THREE.BoxGeometry(8, y2 + 8 - top, 8), K(sx * (cw / 2), (top + y2 + 8) / 2, sz * (cw / 2))); B.add(A.gold, lathe([[4.6, 0], [4.2, 4], [2, 9], [.2, 15]], 12), K(sx * (cw / 2), y2 + 8, sz * (cw / 2))); }
  B.add(trim, new THREE.BoxGeometry(cw + 6, 6, cw + 6), K(0, y1, 0)); B.add(A.stone, new THREE.BoxGeometry(cw, y2 - y1, cw), K(0, (y1 + y2) / 2, 0)); B.add(A.goldCarve, new THREE.BoxGeometry(cw + 7, 7, cw + 7), K(0, y2 + 1, 0));
  B.add(trim, new THREE.BoxGeometry(cw * .74, 26, cw * .74), K(0, y2 + 17, 0)); for (let i = 0; i < 4; i++) B.add(A.screen, archPane(9, 18), K(0, 0, 0, i * Math.PI / 2).multiply(M4(0, y2 + 7, cw * .37 + .2)));
  B.add(A.goldCarve, new THREE.BoxGeometry(cw * .8, 4, cw * .8), K(0, y2 + 31, 0)); B.add(trim, new THREE.CylinderGeometry(12, 14, 20, 8), K(0, y2 + 43, 0)); B.add(A.gold, lathe([[13, 0], [12.4, 3], [8, 14], [4.4, 34], [2.4, 62], [1.2, 80], [.6, 84]], 16), K(0, y2 + 53, 0));
  { const [gx, gz] = [cx, cz], y = y2 + 136; B.add(A.gold, new THREE.SphereGeometry(3.4, 16, 12), M4(gx, y, gz)); crescent(B, A.gold, gx, y + 1, gz, 9); }
  const fg = mergeGeometries(body.map(g => { for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'aB'].includes(k)) g.deleteAttribute(k); return g; })); G.add(new THREE.Mesh(fg, fm)); G.add(B.group({ cast: false }));
  const ct = clockTex(), cm = new THREE.MeshStandardMaterial({ map: ct, emissive: 0xffffff, emissiveMap: ct, emissiveIntensity: .12, roughness: .4 });
  for (let i = 0; i < 4; i++) { const f = new THREE.Mesh(new THREE.PlaneGeometry(43, 43), cm); f.applyMatrix4(K(0, 0, 0, i * Math.PI / 2).multiply(M4(0, (y1 + y2) / 2, cw / 2 + .35))); G.add(f); }
  G.traverse(o => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; } });
  G.userData.abraj = true; scene.add(G);
  return { group: G, x: cx, z: cz, setNight: (on) => { fm.emissiveIntensity = fp.emissiveIntensity = on ? 1.1 : 0; cm.emissiveIntensity = on ? 1.1 : .12; cm.emissive.set(on ? 0x9dffcf : 0xffffff); } };
}

// ---------------------------------------------------------------------
//  الطرق والأشجار وأعمدة الإنارة
// ---------------------------------------------------------------------
function roadTex() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 512; const g = c.getContext('2d'), r = rng(4);
  g.fillStyle = '#4a4846'; g.fillRect(0, 0, 256, 512); for (let i = 0; i < 9000; i++) { g.fillStyle = r() < .5 ? 'rgba(255,255,255,.05)' : 'rgba(0,0,0,.09)'; g.fillRect(r() * 256, r() * 512, 2, 2); }
  g.fillStyle = '#b8ad9b'; g.fillRect(0, 0, 26, 512); g.fillRect(230, 0, 26, 512); g.fillStyle = '#8f8575'; for (let y = 0; y < 512; y += 32) { g.fillRect(0, y, 26, 2); g.fillRect(230, y, 26, 2); }
  for (let y = 0; y < 512; y += 64) { g.fillStyle = (y / 64) % 2 ? '#d8d4c8' : '#2c2b2a'; g.fillRect(26, y, 5, 64); g.fillRect(225, y, 5, 64); }
  g.fillStyle = 'rgba(238,232,214,.85)'; g.fillRect(38, 0, 3, 512); g.fillRect(215, 0, 3, 512); for (let y = 0; y < 512; y += 128) { g.fillRect(84, y, 4, 64); g.fillRect(168, y, 4, 64); } g.fillStyle = 'rgba(225,180,60,.9)'; g.fillRect(124, 0, 3, 512); g.fillRect(130, 0, 3, 512);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t;
}
/** شريط طريق يتبع التضاريس. pts: [[x,z]…]، H(x,z) ارتفاع الأرض. */
export function ribbons(scene, paths, H, { w = 15, lift = .22, step = 7 } = {}) {
  const gs = [], line = [];
  for (const pts of paths) {
    if (pts.length < 2) continue;
    const C = new THREE.CatmullRomCurve3(pts.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'centripetal'), L = C.getLength(), n = Math.max(2, Math.round(L / step)), P = C.getSpacedPoints(n), pos = [], uv = [], ix = [];
    let ys = P.map((p, i) => { const q = P[Math.min(n, i + 1)], o = P[Math.max(0, i - 1)], l = Math.hypot(q.x - o.x, q.z - o.z) || 1, nx = -(q.z - o.z) / l, nz = (q.x - o.x) / l; p.nx = nx; p.nz = nz; return Math.max(H(p.x, p.z), H(p.x + nx * w * .5, p.z + nz * w * .5), H(p.x - nx * w * .5, p.z - nz * w * .5)); });
    for (let k = 0; k < 3; k++) ys = ys.map((y, i) => Math.max(y, (ys[Math.max(0, i - 1)] + y * 2 + ys[Math.min(n, i + 1)]) / 4));
    P.forEach((p, i) => { for (const s of [-1, 1]) { pos.push(p.x + p.nx * s * w / 2, ys[i] + lift, p.z + p.nz * s * w / 2); uv.push((s + 1) / 2, i * (L / n) / (w * 2)); } if (i < n) { const b = i * 2; ix.push(b, b + 1, b + 2, b + 1, b + 3, b + 2); } line.push([p.x, ys[i], p.z, p.nx, p.nz]); });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix); g.computeVertexNormals(); gs.push(g);
  }
  if (!gs.length) return line;
  const m = new THREE.Mesh(mergeGeometries(gs), std(0xffffff, { map: roadTex(), roughness: .92, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })); m.receiveShadow = true; scene.add(m);
  return line;
}
/** أشجار نيم (كما في عرفات): جذع وتاج كثيف. list: [x, y, z, ry, s] */
export function trees(scene, list) {
  const B = new Bag(), bark = std(0x5f4c39, { roughness: 1 }), leaf = patch(std(0x3f5a26, { roughness: .9 }), 'leaf', (sh) => { SURF_V(sh); sh.fragmentShader = SURF_F + sh.fragmentShader.replace('#include <map_fragment>', '{ float a = fxN(vWP.xz * 5. + vWP.y * 3.), b = fxN(vWP.zy * 11.); diffuseColor.rgb *= .45 + .75 * a + .45 * b; }'); });
  B.add(bark, new THREE.CylinderGeometry(.13, .24, 2.6, 7), M4(0, 1.3, 0));
  const r = rng(8), v = new THREE.Vector3();
  for (let i = 0; i < 7; i++) { const g = ico(2), p = g.attributes.position; for (let j = 0; j < p.count; j++) { v.fromBufferAttribute(p, j); const k = 1 + .2 * Math.sin(v.x * 9 + i) * Math.sin(v.y * 8 + i * 2) + .13 * Math.sin(v.z * 15 + i); p.setXYZ(j, v.x * k, v.y * k * .78, v.z * k); } g.computeVertexNormals(); const a = i * 2.4, q = i ? .95 : 0; B.add(leaf, g, M4(Math.cos(a) * q, 3.2 + r() * .9 + (i ? 0 : .7), Math.sin(a) * q, 0, .85 + r() * .4)); }
  const G = B.instances(list); scene.add(G); return G;
}
export function lampPosts(scene, list, { h = 9, on = false } = {}) {
  const B = new Bag(), steel = std(0x8b8f90, { metalness: .7, roughness: .4 }), gl = Object.assign(std(0xf6f0dc, { emissive: 0xffd896, emissiveIntensity: on ? 4 : .15 }), { userData: { noCast: true } });
  B.add(steel, new THREE.CylinderGeometry(.07, .13, h, 8), M4(0, h / 2, 0)); B.box(steel, .5, .5, .5, 0, 0, 0);
  for (const s of [-1, 1]) { const a = new THREE.BoxGeometry(1.7, .07, .07); a.rotateZ(s * .22); B.add(steel, a, M4(s * .8, h - .05, 0)); B.box(steel, .8, .1, .3, s * 1.75, h + .14, 0); B.box(gl, .66, .05, .24, s * 1.75, h + .09, 0); }
  const G = B.instances(list); scene.add(G); return { group: G, glow: gl };
}

// ---------------------------------------------------------------------
//  مساجد المشاعر وخيام منى
// ---------------------------------------------------------------------
/** مسجد مستطيل بأروقة معقودة من جهاته الأربع. domes: [x, z, r]، mins: [x, z, s] بالإحداثيات المحلية. */
export function mosque(scene, { x, y, z, rot = 0, W, D, H = 12, bay = 7, domes = [], mins = [], stripes = true, night = false, name = null }) {
  const A = mats(), B = new Bag(), sides = [[W, D / 2, 0], [W, D / 2, Math.PI], [D, W / 2, Math.PI / 2], [D, W / 2, -Math.PI / 2]];
  if (night) A.glow.emissiveIntensity = 3;
  const lit = night ? patch(std(0x5a4326, { emissive: 0xffb35c, emissiveIntensity: .8 }), 'litscr', (sh) => { SURF_V(sh); sh.fragmentShader = SURF_F + sh.fragmentShader.replace('#include <emissivemap_fragment>', '{ vec2 q = fxUV() / .8; float s = fxStar(q), t = fxStar(q + .5), L = max(max(fxLine(s - .33, .045), fxLine(t - .33, .045)), fxLine(s - .16, .035)); totalEmissiveRadiance *= mix(1., .12, L * (1. - smoothstep(.2, 1., length(fwidth(q)))) ) * (.75 + .4 * fxN(q * .3)); }'); }) : A.screen;
  for (const [len, off, r] of sides) {
    const n = Math.max(1, Math.round(len / bay)), w = len / n, R = M4(0, 0, 0, r);
    const one = slab(w + .02, H, [[0, .5, w * .62, H * .66]], .8, 8), band = archBand(w * .62, H * .66, .4, .18, 8), pane = archPane(w * .62, H * .66, 8);
    for (let i = 0; i < n; i++) { const u = (i - (n - 1) / 2) * w, L = (dy, dz) => R.clone().multiply(M4(u, dy, off + dz)); B.add(A.stone, one, L(0, 0)); B.add(stripes ? A.dark : A.carve, band, L(.5, .8)); B.add(lit, pane, L(.5, -.05)); B.add(A.stone, new THREE.BoxGeometry(.9, H, .5), R.clone().multiply(M4(u - w / 2, H / 2, off + 1))); B.add(A.carve, new THREE.BoxGeometry(w, H * .1, .2), L(H * .84, .85)); }
    const m = new Bag(); merlons(m, A.stone, len, 0, 0, 1.7, 1.2); for (const [mt, g] of m.parts()) B.add(mt, g, R.clone().multiply(M4(0, H + .5, off + .3)));
    B.add(A.dark, new THREE.BoxGeometry(len + 2, .6, 1.8), R.clone().multiply(M4(0, H + .2, off + .4)));
  }
  B.box(std(0xcfc7b6, { roughness: .9 }), W, .5, D, 0, H - .5, 0);
  for (const [dx, dz, r] of domes) { B.add(A.stone, new THREE.CylinderGeometry(r * 1.05, r * 1.1, r * .55, 24), M4(dx, H + r * .27, dz)); for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; B.add(lit, archPane(r * .2, r * .36, 4), M4(dx, H + r * .08, dz, a).multiply(M4(0, 0, r * 1.09))); } B.add(A.marble, lathe([[r, 0], [r * 1.03, r * .28], [r * .94, r * .6], [r * .67, r * .92], [r * .3, r * 1.13], [.02, r * 1.28]], 32), M4(dx, H + r * .55, dz)); crescent(B, A.gold, dx, H + r * 1.8, dz, Math.max(.7, r * .16)); }
  if (W > 200) { const rf = std(0xbdb5a5, { roughness: .9 }); for (let i = 0; i < 9; i++) for (let k = 0; k < 4; k++) { const rx = (i - 4) * W / 10, rz = 8 + k * D / 9; B.box(rf, W / 14, 1.6, D / 16, rx, H, rz); B.box(A.dark, W / 14 + 1, .3, D / 16 + 1, rx, H + 1.6, rz); } B.box(rf, W * .7, 4, D * .26, 0, H, -D * .3); }
  B.box(A.marble, W + 16, .3, D + 16, 0, -.22, 0);
  const G = B.group(); G.position.set(x, y, z); G.rotation.y = rot;
  G.add(minarets(A, mins.map(([mx, mz, s]) => [mx, 0, mz, 0, s])));
  scene.add(G); return G;
}
/** خيمة منى: وحدة 8×8 م بسقف مشدود مدبّب، ومكيف، ومدخل. */
export function minaTents(scene, list) {
  const B = new Bag(), fab = patch(std(0xd9d7d0, { roughness: .8 }), 'tent', (sh) => { SURF_V(sh); sh.fragmentShader = SURF_F + sh.fragmentShader.replace('#include <map_fragment>', '{ diffuseColor.rgb *= .9 + .12 * fxF(vWP.xz * .8 + vWP.y); diffuseColor.rgb *= 1. - .10 * smoothstep(.6, .9, fxN(vec2(vWP.x + vWP.z, vWP.y * .6) * 1.4)); }'); }), grey = std(0x9a9c9b, { roughness: .6, metalness: .3 }), dk = std(0x3f4a49, { roughness: .8 });
  const N = 8, S = 7.7, g = new THREE.PlaneGeometry(S, S, N, N); g.rotateX(-Math.PI / 2); const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const k = 1 - Math.max(Math.abs(p.getX(i)), Math.abs(p.getZ(i))) / (S / 2); p.setY(i, 2.75 + 2.7 * k ** 1.75); } g.computeVertexNormals(); B.add(fab, g);
  B.add(grey, new THREE.CylinderGeometry(.05, .16, .7, 6), M4(0, 5.6, 0));
  for (let i = 0; i < 4; i++) { const R = M4(0, 0, 0, i * Math.PI / 2); B.add(fab, new THREE.PlaneGeometry(S, 3.2), R.clone().multiply(M4(0, 1.15, S / 2))); B.add(grey, new THREE.BoxGeometry(S, .12, .12), R.clone().multiply(M4(0, 2.74, S / 2))); B.add(grey, new THREE.BoxGeometry(.12, 3.2, .12), R.clone().multiply(M4(S / 2, 1.15, S / 2))); }
  B.add(dk, new THREE.PlaneGeometry(1.6, 2.2), M4(0, .95, S / 2 + .03)); B.box(grey, 1.1, .7, .6, 2.5, 1.7, S / 2 + .3);
  const G = B.instances(list); scene.add(G); return G;
}
/** بناء حجري (شواهد الجمرات). */
export const masonry = (mat) => patch(mat, 'masonry', (sh) => { SURF_V(sh); sh.fragmentShader = SURF_F + sh.fragmentShader.replace('#include <map_fragment>', /* glsl */`{ vec2 p = fxUV(), b = vec2(p.x / 1.1 + .5 * mod(floor(p.y / .55), 2.), p.y / .55); vec2 f = min(fract(b), 1. - fract(b)) * vec2(1.1, .55); float r = fxH(floor(b)); diffuseColor.rgb = mix(vec3(.40,.37,.33), vec3(.60,.56,.50), r * .7 + .3 * fxF(p * 3.)) * (1. - .45 * (1. - smoothstep(.012, .05, min(f.x, f.y)))); }`); });
/** ميزاب الكعبة: قناة مذهّبة مكشوفة الأعلى، على حافتيها مسامير، وفي طرفها لسان متدلٍّ («البرقع») ينزل منه الماء.
 *  يمتد في اتجاه ‎-x من الأصل (وجه الجدار)، وطول البارز نحو 1.95 م. */
export function mizab(canvasTex) {
  const G = new THREE.Group(), L = 1.95, w = .36, h = .3, t = .035;
  const tx = canvasTex(512, 80, (g, W, H) => { g.fillStyle = '#c9982f'; g.fillRect(0, 0, W, H); g.strokeStyle = '#7a5410'; g.lineWidth = 3; g.strokeRect(5, 7, W - 10, H - 14); for (let i = 0; i < 16; i++) { const x = 16 + i * 32; g.beginPath(); g.moveTo(x, H / 2); g.quadraticCurveTo(x + 8, 14, x + 16, H / 2); g.quadraticCurveTo(x + 24, H - 14, x + 32, H / 2); g.moveTo(x, H / 2); g.quadraticCurveTo(x + 8, H - 14, x + 16, H / 2); g.quadraticCurveTo(x + 24, 14, x + 32, H / 2); g.stroke(); g.fillStyle = '#f6da88'; g.beginPath(); g.arc(x + 16, H / 2, 4, 0, 7); g.fill(); } });
  tx.colorSpace = THREE.SRGBColorSpace;
  const gold = std(0xe2b04a, { metalness: .92, roughness: .26, envMapIntensity: 1.5, emissive: 0x4a3208, emissiveIntensity: .55 }), band = std(0xffffff, { map: tx, metalness: .8, roughness: .32, envMapIntensity: 1.4, emissive: 0x4a3208, emissiveIntensity: .45 });
  const add = (g, m, x, y, z) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; G.add(o); return o; };
  add(new THREE.BoxGeometry(L, t, w), gold, -L / 2, 0, 0);
  for (const s of [1, -1]) {
    add(new THREE.BoxGeometry(L, h, t), gold, -L / 2, h / 2, s * (w / 2 - t / 2)); const p = add(new THREE.PlaneGeometry(L * .97, h * .74), band, -L / 2, h * .46, s * (w / 2 + .003)); if (s < 0) p.rotation.y = Math.PI;
    add(new THREE.CylinderGeometry(.026, .026, L, 10).rotateZ(Math.PI / 2), gold, -L / 2, h, s * (w / 2 - t / 2));
    for (let i = 0; i < 9; i++) add(new THREE.ConeGeometry(.02, .1, 8), gold, -.12 - i * (L - .2) / 8, h + .07, s * (w / 2 - t / 2));
  }
  // اللسان المتدلي عند الطرف
  const S = new THREE.Shape(); S.moveTo(-w / 2, .02); S.lineTo(w / 2, .02); S.lineTo(w / 2, -.26); S.quadraticCurveTo(w / 2, -.42, .07, -.46); S.quadraticCurveTo(0, -.6, -.07, -.46); S.quadraticCurveTo(-w / 2, -.42, -w / 2, -.26); S.closePath();
  const tg = add(new THREE.ExtrudeGeometry(S, { depth: .03, bevelEnabled: true, bevelSize: .012, bevelThickness: .012, bevelSegments: 2 }).rotateY(-Math.PI / 2), gold, -L + .02, 0, 0); tg.rotation.z = -.1;
  // إطار التثبيت على الجدار
  add(new THREE.BoxGeometry(.06, h + .3, w + .3), gold, -.03, h / 2 - .02, 0);
  return G;
}
export const rockFace = (mat) => patch(mat, 'rockface', (sh) => { SURF_V(sh); sh.fragmentShader = SURF_F + sh.fragmentShader.replace('#include <map_fragment>', /* glsl */`{ vec3 q = vWP; float a = fxF(q.xz * .35 + q.y * .2), b = fxF(q.xy * 1.4 + a * 3.), c = fxN(q.zy * 9.); diffuseColor.rgb = mix(vec3(.23,.19,.155), vec3(.55,.47,.38), a * .55 + b * .5) * (.82 + .3 * c); }`); });
export { Bag, std, M4 as mtx, carved as carve };


// ---------------------------------------------------------------------
//  مقام إبراهيم كما هو في صحن المطاف اليوم: قاعدة مستديرة من رخام كرارة الأبيض محلّاة
//  بالجرانيت الأخضر، وهيكل نحاسي مذهّب بشبك داخلي، وقبة بلورية (ارتفاعها 1.30 م وقطرها
//  80 سم) فوق الحجر الذي فيه أثر القدمين، وتاج مقبّب مضلّع يعلوه هلال.
// ---------------------------------------------------------------------
export function maqamIbrahim(canvasTex) {
  const G = new THREE.Group(), V2 = (x, y) => new THREE.Vector2(x, y);
  const M = (c, o) => new THREE.MeshStandardMaterial({ color: c, ...o });
  const gold = M(0xffc850, { metalness: .82, roughness: .3, emissive: 0x4a2c00, emissiveIntensity: .55 }), goldD = M(0xa87420, { metalness: 1, roughness: .38 }), marble = M(0xf6f4ef, { roughness: .22 }), green = M(0x1f4a38, { roughness: .2, metalness: .1 });
  const add = (g, m, y = 0, sh = true) => { const o = new THREE.Mesh(g, m); o.position.y = y; o.castShadow = sh; o.receiveShadow = true; G.add(o); return o; };
  const lathe = (pts, m, seg = 64) => add(new THREE.LatheGeometry(pts.map(p => V2(...p)), seg), m);
  // القاعدة
  lathe([[0, 0], [.80, 0], [.80, .07], [.76, .10], [.70, .13], [.665, .17], [.655, .62], [.675, .66], [.72, .70], [.735, .74], [.735, .79], [.70, .82], [.56, .83], [0, .83]], marble);
  lathe([[.803, .025], [.803, .06]], green); lathe([[.662, .215], [.6605, .285]], green); lathe([[.66, .53], [.6585, .60]], green);
  for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2, p = add(new THREE.BoxGeometry(.20, .17, .012), green, .407); p.position.x = Math.sin(a) * .657; p.position.z = Math.cos(a) * .657; p.rotation.y = a; const q = add(new THREE.BoxGeometry(.15, .12, .012), marble, .407); q.position.x = Math.sin(a) * .662; q.position.z = Math.cos(a) * .662; q.rotation.y = a; }
  // الهيكل المذهّب: حلقتان وثمانية أعمدة وعقود
  lathe([[.60, .83], [.615, .86], [.60, .89], [.585, .92], [.555, .925], [.55, .83]], gold);
  const R = .565, y0 = .92, y1 = 2.06;
  for (let i = 0; i < 8; i++) {
    const a = i / 8 * Math.PI * 2, x = Math.sin(a) * R, z = Math.cos(a) * R;
    const c = add(new THREE.LatheGeometry([[.030, 0], [.030, .04], [.019, .07], [.017, .52], [.027, .55], [.017, .58], [.016, 1.0], [.026, 1.05], [.030, 1.14]].map(p => V2(...p)), 10), gold, y0); c.position.x = x; c.position.z = z;
    // عقد بين كل عمودين
    const pts = []; for (let k = 0; k <= 16; k++) { const t = k / 16, b = a + (t * .8 + .1) * Math.PI / 4, s = Math.sin(t * Math.PI), yy = 1.80 + .19 * s ** .55 + (t > .4 && t < .6 ? .035 * (1 - Math.abs(t - .5) * 10) : 0); pts.push(new THREE.Vector3(Math.sin(b) * R, yy, Math.cos(b) * R)); }
    add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 20, .011, 6), gold);
  }
  // الشبك المذهّب أسفل الزجاج وأعلاه
  const lat = canvasTex(1024, 128, (g, w, h) => { g.clearRect(0, 0, w, h); g.strokeStyle = '#f2c55c'; g.lineWidth = 7; for (let x = -128; x < w + 128; x += 32) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x + 64, h); g.moveTo(x + 64, 0); g.lineTo(x, h); g.stroke(); } g.fillStyle = '#f2c55c'; g.fillRect(0, 0, w, 9); g.fillRect(0, h - 9, w, 9); for (let x = 16; x < w; x += 32) for (const y of [32, 96]) { g.beginPath(); g.arc(x, y, 6, 0, 7); g.fill(); } });
  lat.wrapS = THREE.RepeatWrapping; lat.repeat.x = 2;
  const latM = M(0xffffff, { map: lat, alphaTest: .4, metalness: .85, roughness: .3, side: THREE.DoubleSide });
  add(new THREE.CylinderGeometry(.552, .552, .25, 48, 1, true), latM, 1.045);
  // حزام الآية
  const ay = canvasTex(4096, 256, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#0d2a20'); gr.addColorStop(1, '#071a13'); g.fillStyle = gr; g.fillRect(0, 0, w, h); g.fillStyle = '#e9bf58'; g.fillRect(0, 0, w, 16); g.fillRect(0, h - 16, w, 16);
    g.direction = 'rtl'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = "bold 118px 'Amiri','Noto Naskh Arabic',serif";
    for (let i = 0; i < 3; i++) { const x = w * (i + .5) / 3; g.fillText('﴿وَاتَّخِذُوا مِن مَّقَامِ إِبْرَاهِيمَ مُصَلًّى﴾', x, h / 2 + 4); const s = w * (i + 1) / 3 % w; for (const q of [s, s || w]) { g.save(); g.translate(q, h / 2); g.rotate(Math.PI / 4); g.fillRect(-20, -20, 40, 40); g.restore(); } }
  });
  add(new THREE.CylinderGeometry(.612, .60, .17, 64, 1, true), M(0xffffff, { map: ay, metalness: .55, roughness: .36 }), 2.145);
  lathe([[.57, 2.04], [.62, 2.06], [.612, 2.075]], gold); lathe([[.60, 2.225], [.66, 2.245], [.675, 2.27], [.66, 2.295], [.60, 2.31], [0, 2.31]], gold);
  // التاج المقبّب المضلّع
  const prof = [[.60, 0], [.605, .04], [.585, .10], [.545, .17], [.47, .25], [.375, .325], [.28, .38], [.20, .42], [.145, .455], [.12, .49]];
  const dg = new THREE.LatheGeometry(prof.map(p => V2(...p)), 128), dp = dg.attributes.position;
  for (let i = 0; i < dp.count; i++) { const x = dp.getX(i), z = dp.getZ(i), a = Math.atan2(x, z), k = 1 - .055 * Math.abs(Math.sin(a * 8)) ** .7 * Math.min(1, Math.hypot(x, z) / .3); dp.setX(i, x * k); dp.setZ(i, z * k); }
  dg.computeVertexNormals(); add(dg, gold, 2.30);
  for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2, p = add(new THREE.ConeGeometry(.026, .085, 6), gold, 2.345); p.position.x = Math.sin(a) * .645; p.position.z = Math.cos(a) * .645; }
  lathe([[.12, 2.78], [.15, 2.80], [.12, 2.83], [.055, 2.85], [.05, 2.88], [.085, 2.92], [.095, 2.955], [.08, 2.99], [.035, 3.02], [.03, 3.05], [.045, 3.075], [.02, 3.10], [.012, 3.15], [0, 3.15]], gold, 32);
  const cr = new THREE.Shape(); cr.absarc(0, 0, .085, -1.25, Math.PI + 1.25, false); cr.absarc(0, .030, .068, Math.PI + 1.02, -1.02, true);
  const cm = add(new THREE.ExtrudeGeometry(cr, { depth: .016, bevelEnabled: true, bevelSize: .004, bevelThickness: .004, bevelSegments: 2, curveSegments: 24 }), gold, 3.225); cm.position.z = -.008;
  // البلور
  const glass = (o) => { const m = new THREE.MeshPhysicalMaterial({ color: 0xeaf6ff, transparent: true, opacity: o, roughness: .03, metalness: 0, clearcoat: 1, depthWrite: false, side: THREE.DoubleSide }); m.name = 'glassMq'; return m; };
  const g1 = add(new THREE.CylinderGeometry(.535, .535, 1.12, 48, 1, true), glass(.10), 1.48, false); g1.renderOrder = 3;
  const g2 = add(new THREE.LatheGeometry([[.40, 0], [.40, .62], [.39, .80], [.355, .97], [.28, 1.10], [.17, 1.18], [0, 1.21]].map(p => V2(...p)), 48), glass(.16), .84, false); g2.renderOrder = 2;
  // الحجر وأثر القدمين
  add(new THREE.CylinderGeometry(.43, .45, .05, 48), goldD, .855);
  const st = add(new THREE.BoxGeometry(.46, .42, .46, 1, 1, 1), M(0xb98f5d, { roughness: .82 }), 1.09); st.castShadow = false;
  const silver = M(0xd9d7cf, { metalness: .95, roughness: .28 }), foot = canvasTex(512, 512, (g, w) => {
    g.fillStyle = '#d8b06a'; g.fillRect(0, 0, w, w); g.strokeStyle = '#8f6d34'; g.lineWidth = 10; g.strokeRect(14, 14, w - 28, w - 28);
    for (const s of [-1, 1]) { g.save(); g.translate(w / 2 + s * 98, w / 2); g.beginPath(); g.ellipse(0, 0, 66, 176, 0, 0, 7); g.fillStyle = '#e9e6dc'; g.fill(); g.beginPath(); g.ellipse(0, 34, 44, 118, 0, 0, 7); g.ellipse(0, -84, 52, 62, 0, 0, 7); const r = g.createRadialGradient(0, 0, 10, 0, 0, 170); r.addColorStop(0, '#3a2712'); r.addColorStop(1, '#7a5a32'); g.fillStyle = r; g.fill(); g.restore(); }
  });
  const top = add(new THREE.BoxGeometry(.48, .03, .48), [silver, silver, M(0xffffff, { map: foot, metalness: .35, roughness: .4 }), silver, silver, silver], 1.31); top.castShadow = false;
  for (const y of [.89, 1.29]) { const b = add(new THREE.BoxGeometry(.485, .02, .485), silver, y); b.castShadow = false; }
  G.name = 'MaqamIbrahim'; return G;
}


// ---------------------------------------------------------------------
//  محطة حافلات: مظلة طويلة ومقاعد ولوحة اسم مضيئة وحافلتان
// ---------------------------------------------------------------------
export function busStation(scene, at, name, { canvasTex, rot = 0 } = {}) {
  const G = new THREE.Group(); G.position.copy(at); G.rotation.y = rot; scene.add(G);
  const M = (c, o) => new THREE.MeshStandardMaterial({ color: c, roughness: .6, ...o });
  const white = M(0xf3f4f1, { roughness: .4 }), steel = M(0x8c9496, { metalness: .8, roughness: .35 }), grn = M(0x0f6b4a, { roughness: .4 }), dark = M(0x1c2326, { roughness: .15, metalness: .4 }), road = M(0x4b4e50, { roughness: .95 }), curb = M(0xd9d6cc);
  const box = (w, h, d, m, x, y, z) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; G.add(o); return o; };
  box(58, 5, 26, road, 0, -2.42, 11.6); box(58, 5.2, 6.2, curb, 0, -2.38, -3.4); box(58, .2, .5, curb, 0, .1, 24.8);
  for (let i = -8; i <= 8; i++) box(1.9, .02, .16, white, i * 3.3, .09, 16.4);
  for (const x of [-26, 26]) { box(.16, 6.4, .16, steel, x, 3.2, -5.4); box(1.7, .1, .28, steel, x, 6.4, -4.7); box(1.2, .05, .22, M(0xfff6dc, { emissive: 0xffedb8, emissiveIntensity: .7 }), x, 6.33, -4.6); }
  for (let i = -5; i <= 5; i++) box(1.6, .02, .14, white, i * 3, .09, 8.6);
  // المظلة
  const cv = new THREE.Shape(); cv.moveTo(-2.6, 0); cv.quadraticCurveTo(-.4, 1.0, 3.2, .45); cv.lineTo(3.2, .6); cv.quadraticCurveTo(-.4, 1.2, -2.6, .16); cv.closePath();
  const roof = new THREE.Mesh(new THREE.ExtrudeGeometry(cv, { depth: 30, bevelEnabled: false, curveSegments: 14 }), white); roof.rotation.y = -Math.PI / 2; roof.position.set(15, 3.5, -2.6); roof.castShadow = roof.receiveShadow = true; G.add(roof);
  for (const x of [-13, -6.5, 0, 6.5, 13]) { box(.2, 3.9, .2, steel, x, 1.95, -4.1); box(3.4, .1, .5, M(0xb08a55), x + 1.9 > 14 ? x - 2 : x + 1.9, .66, -3.7); }
  // اللوحة
  const tx = canvasTex(1024, 256, (g, w, h) => { g.fillStyle = '#0c5a3e'; g.fillRect(0, 0, w, h); g.fillStyle = '#e8c263'; g.fillRect(0, h - 16, w, 16); g.fillStyle = '#fff'; g.beginPath(); g.roundRect(850, 62, 118, 118, 22); g.fill(); g.fillStyle = '#0c5a3e'; g.beginPath(); g.roundRect(872, 82, 74, 66, 10); g.fill(); g.fillStyle = '#fff'; g.fillRect(880, 90, 58, 26); g.fillStyle = '#0c5a3e'; g.beginPath(); g.arc(888, 158, 9, 0, 7); g.arc(930, 158, 9, 0, 7); g.fill(); g.fillStyle = '#fff'; g.direction = 'rtl'; g.textAlign = 'right'; g.textBaseline = 'middle'; let s = 112; do { g.font = `bold ${s}px 'Amiri','Noto Naskh Arabic',serif`; s -= 4; } while (g.measureText(name).width > 780); g.fillText(name, 820, 122); });
  const sm = new THREE.MeshStandardMaterial({ map: tx, emissive: 0xffffff, emissiveMap: tx, emissiveIntensity: .35, roughness: .5 });
  const sg = new THREE.Mesh(new THREE.BoxGeometry(11, 2.7, .22), [grn, grn, grn, grn, sm, sm]); sg.position.set(0, 6.0, 0); sg.castShadow = true; G.add(sg); for (const x of [-3.5, 3.5]) box(.16, 1.2, .16, steel, x, 4.5, 0);
  // الحافلات
  const bus = (x, z, dir) => {
    const B = new THREE.Group(); B.position.set(x, .08, z); B.rotation.y = dir; G.add(B); const add = (g, m, a, b, c) => { const o = new THREE.Mesh(g, m); o.position.set(a, b, c); o.castShadow = o.receiveShadow = true; B.add(o); return o; };
    const s = new THREE.Shape(); s.moveTo(-6, .45); s.lineTo(5.9, .45); s.quadraticCurveTo(6.1, 1.6, 5.8, 3.0); s.quadraticCurveTo(5.6, 3.3, 5.1, 3.3); s.lineTo(-5.8, 3.3); s.quadraticCurveTo(-6.1, 3.2, -6.1, 2.8); s.closePath();
    add(new THREE.ExtrudeGeometry(s, { depth: 2.36, bevelEnabled: true, bevelSize: .07, bevelThickness: .07, bevelSegments: 3 }), white, 0, 0, -1.18);
    for (const q of [-1.268, 1.268]) { add(new THREE.BoxGeometry(11.1, 1.15, .02), dark, -.3, 2.25, q); add(new THREE.BoxGeometry(11.9, .26, .022), grn, -.1, 1.1, q); for (let i = -4; i <= 4; i++) add(new THREE.BoxGeometry(.07, 1.15, .03), white, i * 1.25 - .3, 2.25, q); }
    const f = add(new THREE.BoxGeometry(.05, 1.5, 2.2), dark, 6.0, 2.1, 0); f.rotation.z = .04; add(new THREE.BoxGeometry(5.5, .22, 1.7), white, -1.5, 3.46, 0);
    for (const a of [-3.8, 3.7]) for (const q of [-1.12, 1.12]) { const t = add(new THREE.CylinderGeometry(.5, .5, .32, 20), M(0x17191a, { roughness: .9 }), a, .5, q); t.rotation.x = Math.PI / 2; const h = add(new THREE.CylinderGeometry(.24, .24, .34, 14), steel, a, .5, q); h.rotation.x = Math.PI / 2; }
    for (const q of [-.85, .85]) add(new THREE.BoxGeometry(.05, .2, .38), M(0xfff6d8, { emissive: 0xffeeb0, emissiveIntensity: .8 }), 6.12, .95, q);
  };
  bus(-8, 2.6, 0); bus(8.2, 2.6, 0); bus(2, 13, Math.PI);
  G.name = 'BusStation'; return G;
}
