// =====================================================================
//  أصول المحاكاة ثلاثية الأبعاد: تحميل مجسمات GLB المنفصلة عن الكود
//  (assets/models/*.glb — مبنية في Blender عبر tools/blender ومضغوطة بـ Draco)
//   • loadModel: تحميل مع ذاكرة مؤقتة وتقدّم ومعالجة أخطاء
//   • Person: شخص مُحرّك بهيكل عظمي، ملابس الإحرام أو ثوب الصلاة،
//     ووضعيات الصلاة والنسك تُشغَّل عبر AnimationMixer بانتقالات ناعمة
//   • groundAlign: توحيد المقياس والمحاور حتى لا تطير المجسمات أو تغوص
// =====================================================================
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { clone as skClone } from 'three/addons/utils/SkeletonUtils.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { patch, cloth } from './sim3d-fx.js';
import { dressIhram } from './sim3d-ihram.js';
import { fetchPack } from '../core/packs.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

export const VER = '9';
let loader = null;
const cache = new Map();

function getLoader() {
  if (loader) return loader;
  const draco = new DRACOLoader();
  draco.setDecoderPath(new URL('../../vendor/three/addons/libs/draco/gltf/', import.meta.url).href);
  loader = new GLTFLoader();
  loader.setDRACOLoader(draco);
  return loader;
}

/** تحميل ملف GLB مرة واحدة؛ onProgress(نسبة 0..1). يرمي خطأ واضحاً عند الفشل. */
export function loadModel(name, onProgress) {
  if (cache.has(name)) { onProgress?.(1); return cache.get(name); }
  const p = new Promise((res, rej) => {
    fetchPack(`assets/models/${name}`, k => onProgress?.(k * .96)).then(r => r.arrayBuffer()).then(buf => getLoader().parse(buf, '', (g) => { if (name === 'person.glb') { try { dressIhram(g); } catch (e) { console.warn('ihram', e); } } onProgress?.(1); res(g); },
      (err) => { cache.delete(name); rej(new Error(`تعذّر تحميل المجسم ${name}: ${err?.message || err}`)); })).catch(err => { cache.delete(name); rej(new Error(`تعذّر تحميل ${name}: ${err?.message || err}`)); });
  });
  cache.set(name, p);
  return p;
}

/** تحميل عدة مجسمات مع نسبة تقدّم إجمالية. */
export async function loadAll(names, onProgress) {
  const prog = Object.fromEntries(names.map(n => [n, 0]));
  const tick = () => onProgress?.(Object.values(prog).reduce((a, b) => a + b, 0) / names.length);
  const out = await Promise.all(names.map(n => loadModel(n, (k) => { prog[n] = k; tick(); })));
  return Object.fromEntries(names.map((n, i) => [n, out[i]]));
}

/** بيئة إضاءة محيطية (انعكاسات واقعية) من غرفة إجرائية عبر PMREM — تُنشأ مرة لكل مُصيِّر. */
const envCache = new WeakMap();
export function roomEnvironment(renderer) {
  if (envCache.has(renderer)) return envCache.get(renderer);
  const pm = new THREE.PMREMGenerator(renderer);
  const tex = pm.fromScene(new RoomEnvironment(), 0.04).texture;
  pm.dispose();
  envCache.set(renderer, tex);
  return tex;
}

/** يضع المجسم على الأرض (أدنى نقطة = y0) ويوسّطه أفقياً إن طُلب، ويُفعّل الظلال. */
export function groundAlign(obj, { y0 = 0, center = false, shadows = true } = {}) {
  obj.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(obj);
  if (isFinite(box.min.y)) obj.position.y += y0 - box.min.y;
  if (center) { const c = box.getCenter(new THREE.Vector3()); obj.position.x -= c.x; obj.position.z -= c.z; }
  if (shadows) obj.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return obj;
}

/** نسخة مستقلة من مشهد GLB (تشارك الهندسة والأنسجة لتوفير الذاكرة). */
export function instance(gltf, name) {
  const src = name ? gltf.scene.getObjectByName(name) : gltf.scene;
  if (!src) throw new Error(`لا يوجد عنصر باسم ${name}`);
  const o = src.clone(true);
  o.position.set(0, 0, 0);
  return o;
}

/** هندسة ومادة عنصر واحد — لبناء InstancedMesh للحشود والأعمدة. */
export function meshPart(gltf, name) {
  let mesh = null;
  gltf.scene.getObjectByName(name)?.traverse(o => { if (!mesh && o.isMesh) mesh = o; });
  if (!mesh) throw new Error(`لا توجد هندسة باسم ${name}`);
  mesh.updateWorldMatrix(true, false);
  const geo = mesh.geometry.clone().applyMatrix4(mesh.matrixWorld);
  return { geo, mat: mesh.material };
}

// ---------------------------------------------------------------------
//  الشخص المُحرّك
// ---------------------------------------------------------------------
const JOINTS = ['spine', 'neck', 'armL', 'armR', 'foreL', 'foreR', 'thighL', 'thighR', 'shinL', 'shinR', 'footL', 'footR'];
const PARENT = { spine: 'hips', neck: 'spine', armL: 'spine', armR: 'spine', foreL: 'armL', foreR: 'armR', thighL: 'hips', thighR: 'hips', shinL: 'thighL', shinR: 'thighR', footL: 'shinL', footR: 'shinR' };
// ما يظهر من الملابس وأجزاء الجسم مع كل لباس (الأجزاء المغطاة تُخفى حتى لا تبرز من القماش)
const BODY = ['B_Neck', 'B_Torso', 'B_UpperArmL', 'B_UpperArmR', 'B_Forearms', 'B_Hands', 'B_Thighs', 'B_Shins', 'B_Feet'];
const OUTFITS = {
  ihram: ['Izar', 'Rida', 'Sandals', 'B_Neck', 'B_Torso', 'B_Forearms', 'B_Hands', 'B_Shins', 'B_Feet'],
  idtiba: ['Izar', 'RidaIdtiba', 'Sandals', 'B_Neck', 'B_Torso', 'B_UpperArmR', 'B_Forearms', 'B_Hands', 'B_Shins', 'B_Feet'],
  thobe: ['Thobe', 'Taqiyah', 'B_Neck', 'B_Hands', 'B_Feet'],
};
const CLOTHES = ['Izar', 'Rida', 'RidaIdtiba', 'Sandals', 'Thobe', 'Taqiyah', ...BODY];

// ---------------------------------------------------------------------
//  حركات Mixamo (ممثلون حقيقيون) مُعاد توجيهها إلى هيكل الشخص
//  البيانات: assets/data/mixamo.json من tools/blender/extract_mixamo.py
// ---------------------------------------------------------------------
let MX_ = null;
export const MIX = () => MX_;
export function setMixamo(d) { MX_ = d; }
export const hasMixamo = (n) => !!MX_?.[n];
const _Y = new THREE.Vector3(0, 1, 0);
const _BAX = new THREE.Vector3(0, 0, -1), _I = new THREE.Quaternion();
const _FLIP = new THREE.Quaternion().setFromAxisAngle(_Y, Math.PI);   // Mixamo يواجه +Z والشخص يواجه -Z
// خريطة أنماط المشي إلى حركات Mixamo
const GAIT_MIX = { walk: 'walk1', raml: 'walk1', hurry: 'walk1' };

export class Person {
  /**
   * @param gltf  نتيجة تحميل person.glb
   * @param opts  { outfit: 'ihram'|'idtiba'|'thobe', skin: لون البشرة, robe: لون الثوب }
   */
  constructor(gltf, { outfit = 'thobe', skin = null, robe = null, beard = true } = {}) {
    const root = skClone(gltf.scene);
    ['CrowdIhram', 'CrowdThobe', 'ZamzamCup'].forEach(n => { const o = root.getObjectByName(n); o?.parent?.remove(o); });
    this.gltf = gltf;
    this.root = new THREE.Group();
    this.root.add(root);
    this.model = root;
    this.bones = {};
    root.traverse(o => {
      if (o.isBone) this.bones[o.name] = o;
      if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false; if (/^(Ihram|Thobe)/.test(o.material?.name || '')) cloth(o.material); }
    });
    // ألوان مخصّصة لكل شخص (تنويع الحشد والصفوف)
    root.traverse(o => {
      if (!o.isMesh) return;
      const m = o.material; if (!m) return;
      if (skin != null && /Skin/.test(m.name)) { o.material = m.clone(); o.material.color.set(skin); }
      if (robe != null && /Thobe/.test(m.name)) { o.material = m.clone(); o.material.userData = {}; cloth(o.material); o.material.color.set(robe); }
    });
    this.beard = beard;
    this.setOutfit(outfit);
    // الاتجاهات المرجعية لكل عظمة (في فضاء الشخص) لتحويل زوايا المفاصل
    root.updateMatrixWorld(true);
    const rootInv = new THREE.Quaternion();
    this.A = {};
    for (const [n, b] of Object.entries(this.bones)) { const q = new THREE.Quaternion(); b.getWorldQuaternion(q); this.A[n] = rootInv.clone().multiply(q); }
    this.restQ = Object.fromEntries(Object.entries(this.bones).map(([n, b]) => [n, b.quaternion.clone()]));
    const hips = this.bones.hips;
    this.hipsRest = hips.position.clone();
    this.hipsParentInv = new THREE.Matrix4().copy(hips.parent.matrixWorld).invert();
    // نقطة الرأس بإطار المفاصل الأصلي (لمنظور المصلّي)
    const head = new THREE.Object3D();
    const invN = this.A.neck.clone().invert();
    head.quaternion.copy(invN);
    head.position.copy(new THREE.Vector3(0, 0.13, 0).applyQuaternion(invN));
    this.bones.neck.add(head);
    this.J = { head, hips };
    this.mixer = new THREE.AnimationMixer(root);
    this.clips = new Map();
    this.cur = null;
    this.walk = null;
    this.root.add(blobShadow());
    // حالة الحركة الثانوية (فيزياء مبسطة): ميلان الجسم، التنفس، وتأرجح القماش بنابض مُخمَّد
    this.phys = { last: null, yaw: null, v: 0, vs: 0, yawRate: 0, lean: 0, pitch: 0, skirt: 0, skirtV: 0, t: Math.random() * 10, phase: 0, walking: 0 };
    this.skirtRest = { F: this.bones.skirtF?.quaternion.clone(), B: this.bones.skirtB?.quaternion.clone() };
  }

  /** يثبّت عنصراً في مفصل بإحداثيات إطار المحاكاة الأصلي (مثل اليد عند ‎-0.30 من المرفق). */
  attach(obj, joint, pos = [0, 0, 0], euler = [0, 0, 0]) {
    const b = this.bones[joint]; if (!b) return null;
    const w = new THREE.Object3D(), inv = this.A[joint].clone().invert();
    w.quaternion.copy(inv);
    w.position.copy(new THREE.Vector3(...pos).applyQuaternion(inv));
    obj.rotation.set(...euler);
    w.add(obj); b.add(w);
    return w;
  }

  /** كوب ماء زمزم من المجسم نفسه. */
  makeCup() {
    const src = this.gltf.scene.getObjectByName('ZamzamCup'); if (!src) return null;
    const c = src.clone(true); c.position.set(0, 0, 0);
    c.traverse(o => { if (o.isMesh) { o.geometry = o.geometry.clone(); o.geometry.computeBoundingBox(); const bb = o.geometry.boundingBox; o.geometry.translate(-(bb.min.x + bb.max.x) / 2, -bb.min.y, -(bb.min.z + bb.max.z) / 2); o.castShadow = true; } });
    return c;
  }

  setOutfit(outfit) {
    const show = new Set(OUTFITS[outfit] || OUTFITS.thobe);
    if (this.beard) show.add('Beard');
    this.model.traverse(o => { if (CLOTHES.includes(o.name) || o.name === 'Beard') o.visible = show.has(o.name); });
    this.outfit = outfit;
  }

  /** حساب دوران العظمة المحلي من زوايا المفصل (أويلر XYZ في إطار الأب كما في المحاكاة الأصلية). */
  localQuat(n, euler, out = new THREE.Quaternion()) {
    const R = new THREE.Quaternion().setFromEuler(new THREE.Euler(euler[0], euler[1], euler[2], 'XYZ'));
    return out.copy(this.A[PARENT[n]]).invert().multiply(R).multiply(this.A[n]);
  }

  hipsPos(y, z, out = new THREE.Vector3()) {
    return out.set(0, y, z).applyMatrix4(this.hipsParentInv);
  }

  /** مقطع حركة من وضعية واحدة (أو عدة إطارات) — تُشغَّل بـ AnimationMixer. */
  clipFor(pose) {
    if (this.clips.has(pose)) return this.clips.get(pose);
    const tracks = [];
    const hp = this.hipsPos(pose.y, pose.z);
    tracks.push(new THREE.VectorKeyframeTrack('hips.position', [0], hp.toArray()));
    for (const n of JOINTS) {
      if (!this.bones[n]) continue;
      tracks.push(new THREE.QuaternionKeyframeTrack(`${n}.quaternion`, [0], this.localQuat(n, pose[n]).toArray()));
    }
    const clip = new THREE.AnimationClip(pose.name || 'pose', 0.001, tracks);
    this.clips.set(pose, clip);
    return clip;
  }

  /** مقطع من حركة Mixamo: G = دوران عالمي نسبي لكل عظمة، يُصحَّح باختلاف وضع الراحة (T-pose مقابل اليدين للأسفل). */
  mixClip(name, { norm = true, loop = true } = {}) {
    const d = MX_?.[name]; if (!d) return null;
    const key = 'mix_' + name;
    if (this.clips.has(key)) return this.clips.get(key);
    const n = d.n, dur = norm ? 1 : n / d.fps, times = [], tr = {}, hp = [];
    const q = new THREE.Quaternion(), r = new THREE.Quaternion(), rest = {}, C = {}, G = {};
    for (const j of JOINTS) {
      rest[j] = new THREE.Quaternion(...d.rest[j]);
      const dm = _BAX.clone().applyQuaternion(rest[j]).applyQuaternion(_FLIP);   // اتجاه العظمة في وضع راحة Mixamo (محور Y في Blender = ‎-Z هنا)
      const dO = _Y.clone().applyQuaternion(this.A[j]);                          // اتجاهها في وضع راحة شخصنا
      // الجذع والرأس والساقان والقدمان: وضع الراحة متطابق تقريباً (واقف مستقيم) فلا تصحيح؛ الذراعان فقط (T-pose مقابل للأسفل)
      C[j] = /^(arm|fore)/.test(j) ? new THREE.Quaternion().setFromUnitVectors(dO.normalize(), dm.normalize()) : new THREE.Quaternion();
      G[j] = new THREE.Quaternion();
    }
    const flipInv = _FLIP.clone().invert(), k = .955 / (d.height || 1.04);
    for (let i = 0; i < n; i++) {
      times.push(norm ? i / (n - (loop ? 0 : 1)) : i / d.fps);
      for (const j of JOINTS) {
        q.fromArray(d.q[j], i * 4);
        // الدوران النسبي من وضع الراحة، مقلوباً لاتجاه شخصنا، ثم تصحيح الراحة
        G[j].copy(_FLIP).multiply(q).multiply(r.copy(rest[j]).invert()).multiply(flipInv).multiply(C[j]);
      }
      for (const j of JOINTS) {
        const p = PARENT[j], Gp = p === 'hips' ? null : G[p];
        const R = Gp ? Gp.clone().invert().multiply(G[j]) : G[j].clone();
        if (j === 'neck') R.slerp(_I, .3);
        const L = this.A[p].clone().invert().multiply(R).multiply(this.A[j]);
        (tr[j] ||= []).push(L.x, L.y, L.z, L.w);
      }
      hp.push(...this.hipsPos(.955 + d.hy[i] * k, 0).toArray());
    }
    if (loop && norm) {   // إغلاق الحلقة بإطار البداية
      times.push(1);
      for (const j of JOINTS) tr[j].push(...tr[j].slice(0, 4));
      hp.push(...hp.slice(0, 3));
    }
    const tracks = [new THREE.VectorKeyframeTrack('hips.position', times, hp), ...JOINTS.map(j => new THREE.QuaternionKeyframeTrack(`${j}.quaternion`, times, tr[j]))];
    const a = this.mixer.clipAction(new THREE.AnimationClip(key, dur, tracks));
    this.clips.set(key, a);
    return a;
  }

  /** وقفة طبيعية من Mixamo (تنفّس وتحويل خفيف للوزن) بدل الوضعية الثابتة. */
  idle(d = 0.6) {
    const a = this.mixClip('idle', { norm: false }); if (!a) return false;
    if (a === this.cur && a.isRunning()) return true;
    a.reset(); a.setLoop(THREE.LoopRepeat, Infinity); a.timeScale = 1; a.enabled = true; a.setEffectiveWeight(1); a.time = Math.random() * 4; a.play();
    const from = this.cur || (this.walkCur?.isRunning() ? this.walkCur : null);
    if (from && from !== a) from.crossFadeTo(a, d, false);
    this.cur = a;
    return true;
  }

  /** حركة كاملة تُشغَّل مرة واحدة (مثل الشرب). */
  playOnce(name, d = 0.4) {
    const a = this.mixClip(name, { norm: false, loop: false }); if (!a) return false;
    a.reset(); a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true; a.timeScale = 1; a.enabled = true; a.setEffectiveWeight(1); a.play();
    const from = this.cur || (this.walkCur?.isRunning() ? this.walkCur : null);
    if (from && from !== a) from.crossFadeTo(a, d, false);
    this.cur = a;
    return true;
  }

  walkClip(walkFn, style = 'walk') {
    this.walks ||= {};
    if (this.walks[style]) return this.walks[style];
    const mix = this.mixClip(GAIT_MIX[style]);
    if (mix) { if (style === 'walk') this.walk = mix; return (this.walks[style] = mix); }
    const N = 24, times = [], tr = {};
    const hp = [];
    for (let i = 0; i <= N; i++) {
      const ph = i / N * Math.PI * 2, p = walkFn(ph, style);
      times.push(i / N);
      hp.push(...this.hipsPos(p.y, p.z).toArray());
      for (const n of JOINTS) (tr[n] ||= []).push(...this.localQuat(n, p[n]).toArray());
    }
    const tracks = [new THREE.VectorKeyframeTrack('hips.position', times, hp), ...JOINTS.map(n => new THREE.QuaternionKeyframeTrack(`${n}.quaternion`, times, tr[n]))];
    const a = this.mixer.clipAction(new THREE.AnimationClip('walk_' + style, 1, tracks));
    a.timeScale = 1e-6;
    if (style === 'walk') this.walk = a;
    return (this.walks[style] = a);
  }

  /** انتقال ناعم إلى وضعية (مدة d ثانية). */
  pose(p, d = 0.8) {
    const a = this.mixer.clipAction(this.clipFor(p));
    if (a === this.cur && a.isRunning()) return;
    a.reset(); a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true; a.enabled = true; a.setEffectiveWeight(1); a.play();
    if (this.cur && this.cur !== a) this.cur.crossFadeTo(a, Math.max(0.01, d), false);
    else if (this.walkCur?.isRunning()) this.walkCur.crossFadeTo(a, Math.max(0.01, d), false);
    this.cur = a;
  }

  /** وضعية فورية بلا انتقال. */
  now(p) {
    this.mixer.stopAllAction();
    const a = this.mixer.clipAction(this.clipFor(p));
    a.reset(); a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true; a.setEffectiveWeight(1); a.play();
    this.cur = a;
    this.mixer.update(0);
  }

  /** دورة المشي عند الطور phase (بالراديان). */
  walkAt(phase, walkFn, style = 'walk') {
    const w = this.walkClip(walkFn, style);
    const t = ((phase / (Math.PI * 2)) % 1 + 1) % 1;
    if (!w.isRunning()) {
      w.reset(); w.timeScale = 1e-6;   // ليس صفراً: isRunning() تعيد false عند الصفر فيُعاد المقطع إلى بدايته كل إطار وتتجمّد الساقان
      w.setEffectiveWeight(1); w.play();
      const from = this.cur || (this.walkCur && this.walkCur !== w && this.walkCur.isRunning() ? this.walkCur : null);
      if (from) from.crossFadeTo(w, this.cur ? 0.25 : 0.35, false);
      this.cur = null;
    }
    this.walkCur = w;
    // كل أنماط المشي متزامنة الطور حتى يكون الانتقال بينها سلساً
    for (const k in this.walks) if (this.walks[k].isRunning()) this.walks[k].time = t;
  }

  /** طول الدورة الكاملة (خطوتان) بالمتر — قِيس بأقل انزلاق للقدم أثناء ملامسة الأرض في مقطع المشي. */
  strideLength() { return (this._stride = MX_?.walk1 ? 1.45 : 1.35); }

  update(dt) {
    this.mixer.update(dt);
    this.secondary(dt);
  }

  /** حركة ثانوية بعد الأنيميشن: ميلان نحو المنعطف، ميل أمامي مع التسارع، تنفس خفيف، وتأرجح القماش. */
  secondary(dt) {
    if (!dt) return;
    const ph = this.phys, p = this.root.position, yaw = this.root.rotation.y;
    if (ph.last) {
      const d = Math.hypot(p.x - ph.last.x, p.z - ph.last.z);
      const v = Math.min(6, d / dt);
      const acc = (v - ph.v) / dt;
      ph.v += (v - ph.v) * Math.min(1, dt * 6);
      let dy = yaw - ph.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
      ph.yawRate += (dy / dt - ph.yawRate) * Math.min(1, dt * 4);
      // ميلان جانبي نحو مركز الدوران (كما في الطواف) وميل أمامي خفيف عند التسارع
      const leanT = THREE.MathUtils.clamp(-ph.yawRate * ph.v * 0.035, -0.09, 0.09);
      const pitchT = THREE.MathUtils.clamp(ph.v * 0.018 + acc * 0.01, -0.04, 0.08);
      ph.lean += (leanT - ph.lean) * Math.min(1, dt * 3);
      ph.pitch += (pitchT - ph.pitch) * Math.min(1, dt * 3);
      // نابض القماش: يتأخر للخلف مع السرعة ويتأرجح مع الخطوات
      ph.phase += dt * (2 + ph.v * 3.2);
      const target = -Math.min(0.32, ph.v * 0.11) + Math.sin(ph.phase * 2) * 0.035 * Math.min(1, ph.v);
      const k = 60, c = 9;
      ph.skirtV += ((target - ph.skirt) * k - ph.skirtV * c) * dt;
      ph.skirt += ph.skirtV * dt;
    }
    ph.last = p.clone(); ph.yaw = yaw; ph.t += dt;
    const breathe = this.calm ? 0 : Math.sin(ph.t * 1.6) * 0.006 * (1 - Math.min(1, ph.v));
    this.model.rotation.set(ph.pitch + breathe, 0, ph.lean);
    if (this.bones.skirtF) {
      const qx = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), ph.skirt);
      // الدوران في إطار الأب (الوركان) حول المحور الجانبي
      const toLocal = (rest, n) => { const a = this.A[n], ap = this.A.hips; return ap.clone().invert().multiply(qx).multiply(a); };
      this.bones.skirtF.quaternion.copy(toLocal(this.skirtRest.F, 'skirtF'));
      this.bones.skirtB.quaternion.copy(toLocal(this.skirtRest.B, 'skirtB'));
    }
  }
}

let _blob = null;
function blobShadow(r = 0.45) {
  if (!_blob) {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const g = c.getContext('2d'), gr = g.createRadialGradient(64, 64, 2, 64, 64, 64);
    gr.addColorStop(0, 'rgba(0,0,0,.42)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    _blob = new THREE.CanvasTexture(c);
  }
  const m = new THREE.Mesh(new THREE.PlaneGeometry(r * 2, r * 2.4), new THREE.MeshBasicMaterial({ map: _blob, transparent: true, depthWrite: false }));
  m.rotation.x = -Math.PI / 2; m.position.y = 0.012; m.renderOrder = 1;
  return m;
}

/**
 * مشي الحشود على كرت الشاشة: تتأرجح الساقان والذراعان بطور مختلف لكل شخص، مع ارتداد خفيف.
 * الحشد مجسم ثابت بلا هيكل، فتُحرَّك رؤوسه داخل المظلل (vertex shader) دون كلفة على المعالج.
 */
function walkShader(mesh, mats, H) {
  const uT = { value: 0 };
  mesh.onBeforeRender = () => { uT.value = performance.now() / 1000; };
  const k = H / 1.84;   // نسب الجسم بالنسبة لطول 1.84 م
  for (const m of mats) {
    patch(m, `walk${k.toFixed(3)}`, (sh) => {
      sh.uniforms.uT = uT;
      sh.vertexShader = 'uniform float uT; attribute float aId;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      {
        float id = aId;
        float ph = uT * 6.6 + fract(sin(id * 12.9898) * 43758.5453) * 6.2832;
        float hipY = ${(.95).toFixed(2)} * ${k.toFixed(3)}, shY = 1.42 * ${k.toFixed(3)};
        float side = smoothstep(-0.13, 0.13, transformed.x) * 2.0 - 1.0;          // يسار/يمين بلا تمزق في المنتصف
        // الساقان: دوران حول الورك مع وزن يزيد نزولاً
        float lw = smoothstep(hipY, hipY - 0.45, transformed.y);
        float la = 0.36 * sin(ph) * side * lw;
        vec2 d = vec2(transformed.y - hipY, transformed.z);
        transformed.y = hipY + d.x * cos(la) - d.y * sin(la);
        transformed.z = d.x * sin(la) + d.y * cos(la);
        // الذراعان: عكس الساق في الجهة نفسها
        float aw = smoothstep(0.16, 0.24, abs(transformed.x)) * smoothstep(shY + 0.02, shY - 0.15, transformed.y) * step(hipY - 0.35, transformed.y);
        float aa = -0.2 * sin(ph) * sign(transformed.x) * aw;
        vec2 e = vec2(transformed.y - shY, transformed.z);
        transformed.y = shY + e.x * cos(aa) - e.y * sin(aa);
        transformed.z = e.x * sin(aa) + e.y * cos(aa);
        transformed.y += 0.022 * abs(cos(ph)) - 0.011;
      }`);
    });
  }
}

// ألوان ثياب وبشرة متفاوتة لكل فرد في الحشد (يُميَّز القماش من الجلد بتشبّع اللون)
function tintShader(m) {
  return patch(m, 'tint', (sh) => {
    sh.vertexShader = 'attribute vec4 aTint; varying vec4 vTint;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vTint = aTint;');
    sh.fragmentShader = 'varying vec4 vTint;\n' + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      { float hi = max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b)), lo = min(diffuseColor.r, min(diffuseColor.g, diffuseColor.b));
        float cl = smoothstep(.55, .72, lo / max(hi, .001)) * smoothstep(.2, .4, hi);
        diffuseColor.rgb *= mix(vec3(vTint.a, vTint.a * .94, vTint.a * .9), vTint.rgb, cl); }`);
  });
}

let crowdCam = null;
/** كاميرا المشهد: يُستبدل أقرب أفراد الحشد إليها بمجسم مفصّل. */
export function setCrowdCamera(c) { crowdCam = c; }

// مجسم مفصّل ساكن (واقف بالإحرام أو الثوب) من هيكل الشخص، بألوان في الرؤوس — يُبنى مرة واحدة
const hdCache = new WeakMap();
function bakeStanding(gltf, outfit) {
  const byOutfit = hdCache.get(gltf) || hdCache.set(gltf, {}).get(gltf);
  if (byOutfit[outfit]) return byOutfit[outfit];
  const p = new Person(gltf, { outfit });
  p.root.updateMatrixWorld(true);
  const parts = [], v = new THREE.Vector3(), COL = { Ihram: [.86, .85, .82], Thobe: [.86, .85, .82], Taqiyah: [.88, .88, .86], Hair: [.035, .028, .024], Sandal: [.12, .07, .04], Skin: [.60, .36, .23] };
  p.model.traverse(o => {
    if (!o.isMesh) return;
    for (let q = o; q; q = q.parent) if (!q.visible) return;
    const src = o.geometry, n = src.attributes.position.count, g = new THREE.BufferGeometry(), pos = new Float32Array(n * 3), col = new Float32Array(n * 3);
    const c = COL[Object.keys(COL).find(k => (o.material?.name || '').startsWith(k))] || [.6, .5, .4];
    if (o.isSkinnedMesh) o.skeleton.update();
    for (let i = 0; i < n; i++) { v.fromBufferAttribute(src.attributes.position, i); if (o.isSkinnedMesh) o.applyBoneTransform(i, v); v.applyMatrix4(o.matrixWorld); v.toArray(pos, i * 3); col.set(c, i * 3); }
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setIndex(src.index ? Array.from(src.index.array) : Array.from({ length: n }, (_, i) => i));
    g.computeVertexNormals(); parts.push(g);
  });
  return (byOutfit[outfit] = mergeGeometries(parts));
}

/** حشد من نسخة خفيفة للشخص (InstancedMesh واحد). */
export function crowdFrom(gltf, n, { kind = 'CrowdIhram', mixed = false, walk = false, quality = 'med' } = {}) {
  const { geo, mat } = meshPart(gltf, kind);
  geo.translate(-geo.boundingBox?.getCenter?.(new THREE.Vector3())?.x || 0, 0, 0);
  geo.computeBoundingBox();
  const c = geo.boundingBox.getCenter(new THREE.Vector3());
  geo.translate(-c.x, -geo.boundingBox.min.y, -c.z);
  const m = Array.isArray(mat) ? mat.map(x => x.clone()) : mat.clone();
  const H = geo.boundingBox.max.y - geo.boundingBox.min.y, mats = Array.isArray(m) ? m : [m];
  const ids = new Float32Array(n), tint = new Float32Array(n * 4), col = new THREE.Color();
  for (let i = 0; i < n; i++) {
    ids[i] = i; col.setHSL(.09, .08 + Math.random() * .14, mixed ? .68 + Math.random() * .2 : .85);
    tint.set([col.r * 1.12, col.g * 1.12, col.b * 1.12, mixed ? .45 + Math.random() * .85 : 1], i * 4);
  }
  const attrs = (g, id, tn) => { g.setAttribute('aId', new THREE.InstancedBufferAttribute(id, 1)); g.setAttribute('aTint', new THREE.InstancedBufferAttribute(tn, 4)); };
  attrs(geo, ids, tint);
  mats.forEach(x => { if (walk) x.userData = { ...x.userData, fxKey: '' }; tintShader(x); cloth(x, { amp: .8, whiteOnly: true }); });
  const mesh = new THREE.InstancedMesh(geo, m, n), extra = [];
  const setup = (ms, mt, h) => {
    ms.receiveShadow = true; ms.frustumCulled = false; ms.castShadow = quality === 'high' || (quality === 'med' && ms !== mesh);
    if (!walk) return;
    walkShader(ms, mt, h);
    const dm = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); const keep = ms.onBeforeRender;
    walkShader(ms, [dm], h); const k2 = ms.onBeforeRender; ms.onBeforeRender = () => { keep(); k2(); }; ms.customDepthMaterial = dm;
  };
  setup(mesh, mats, H);
  // أقرب الأفراد إلى الكاميرا بمجسم مفصّل
  const NH = quality === 'high' ? 48 : quality === 'med' ? 18 : 0;
  let hd = null;
  if (NH) {
    const g = bakeStanding(gltf, kind === 'CrowdThobe' ? 'thobe' : 'ihram').clone(); g.computeBoundingBox();
    g.translate(0, -g.boundingBox.min.y, 0); attrs(g, new Float32Array(NH), new Float32Array(NH * 4));
    const hm = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .86, side: THREE.DoubleSide });
    tintShader(hm); cloth(hm, { amp: 1, whiteOnly: true });
    hd = new THREE.InstancedMesh(g, hm, NH); hd.count = 0; setup(hd, [hm], g.boundingBox.max.y - g.boundingBox.min.y); extra.push(hd);
  }
  // ظل تلامس تحت كل فرد حين لا تُسقط الحشود ظلالاً حيّة
  let blob = null;
  if (quality !== 'high') {
    const b = blobShadow(.42); b.geometry.rotateX(-Math.PI / 2);
    blob = new THREE.InstancedMesh(b.geometry, b.material, n); blob.frustumCulled = false; blob.renderOrder = 1; extra.push(blob);
  }
  const M4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), Z = new THREE.Matrix4().makeScale(0, 0, 0);
  const near = [];
  return {
    mesh, n, extra,
    set(i, x, y, z, rot = 0, sc = 1) {
      q.setFromAxisAngle(up, rot); s.setScalar(sc); p.set(x, y, z); M4.compose(p, q, s); mesh.setMatrixAt(i, M4);
      if (blob) { p.y += .025; M4.setPosition(p); blob.setMatrixAt(i, M4); }
      if (hd && crowdCam) { const c = crowdCam.position, d = (c.x - x) ** 2 + (c.y - y - 1) ** 2 + (c.z - z) ** 2; if (d < 900) near.push([d, i]); }
    },
    commit() {
      if (hd) {
        near.sort((a, b) => a[0] - b[0]); hd.count = Math.min(NH, near.length);
        const A = hd.geometry.attributes;
        for (let k = 0; k < hd.count; k++) { const i = near[k][1]; mesh.getMatrixAt(i, M4); hd.setMatrixAt(k, M4); mesh.setMatrixAt(i, Z); A.aId.array[k] = i; for (let j = 0; j < 4; j++) A.aTint.array[k * 4 + j] = tint[i * 4 + j]; }
        near.length = 0; A.aId.needsUpdate = A.aTint.needsUpdate = true; hd.instanceMatrix.needsUpdate = true;
      }
      if (blob) blob.instanceMatrix.needsUpdate = true;
      mesh.instanceMatrix.needsUpdate = true;
    },
  };
}

/**
 * نسخ كثيرة من وحدة GLB متعددة الخامات (أروقة، خيام، أعمدة…) بـ InstancedMesh لكل جزء.
 * يعيد { group, set(i, x, y, z, rotY, scale), commit() } — استدعاء رسم واحد لكل خامة.
 */
export function instancedParts(gltf, name, n, { shadows = true, receive = true } = {}) {
  const src = gltf.scene.getObjectByName(name);
  if (!src) throw new Error(`لا توجد وحدة باسم ${name}`);
  src.updateWorldMatrix(true, true);
  const inv = new THREE.Matrix4().copy(src.matrixWorld).invert();
  const group = new THREE.Group(), meshes = [];
  src.traverse(o => {
    if (!o.isMesh) return;
    const geo = o.geometry.clone().applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld));
    const im = new THREE.InstancedMesh(geo, o.material, n);
    im.castShadow = shadows; im.receiveShadow = receive; im.frustumCulled = false;
    group.add(im); meshes.push(im);
  });
  const M4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  return {
    group, count: n,
    set(i, x, y, z, rot = 0, sc = 1) { q.setFromAxisAngle(up, rot); typeof sc === 'number' ? s.setScalar(sc) : s.set(...sc); p.set(x, y, z); M4.compose(p, q, s); for (const m of meshes) m.setMatrixAt(i, M4); },
    commit() { for (const m of meshes) { m.instanceMatrix.needsUpdate = true; m.computeBoundingSphere(); } },
    finish(k) { for (const m of meshes) m.count = k; this.commit(); },
  };
}

/** نسخة واحدة من وحدة مسماة داخل ملف GLB، موضوعة ومدارة. */
export function place(gltf, name, x = 0, y = 0, z = 0, rot = 0, sc = 1, { shadows = true } = {}) {
  const o = instance(gltf, name);
  o.position.set(x, y, z); o.rotation.y = rot;
  typeof sc === 'number' ? o.scale.setScalar(sc) : o.scale.set(...sc);
  o.traverse(m => { if (m.isMesh) { m.castShadow = shadows; m.receiveShadow = true; } });
  return o;
}

/** مادة من ملف GLB (مثل رمل الأرض) مستنسخة بتكرار مختلف للنسيج. */
export function materialOf(gltf, objName, repeat = 1) {
  let mat = null;
  gltf.scene.getObjectByName(objName)?.traverse(o => { if (!mat && o.isMesh) mat = o.material; });
  if (!mat) return null;
  const m = mat.clone();
  for (const k of ['map', 'normalMap', 'roughnessMap']) if (m[k]) { m[k] = m[k].clone(); m[k].wrapS = m[k].wrapT = THREE.RepeatWrapping; m[k].repeat.set(repeat, repeat); m[k].needsUpdate = true; }
  return m;
}

// ---------------------------------------------------------------------
//  إضاءة HDRI (صور بانورامية حرة CC0 من Poly Haven) عبر PMREM
// ---------------------------------------------------------------------
const hdrCache = new Map();
export function hdrEnvironment(renderer, file) {
  const key = file;
  if (hdrCache.has(key)) return hdrCache.get(key);
  const p = Promise.all([import('three/addons/loaders/HDRLoader.js'), fetchPack(`assets/env/${file}`).then(r => r.blob()).then(b => URL.createObjectURL(b))]).then(([{ HDRLoader }, src]) => new Promise((res, rej) => {
    new HDRLoader().load(src, (tex) => { URL.revokeObjectURL(src);
      tex.mapping = THREE.EquirectangularReflectionMapping;
      const pm = new THREE.PMREMGenerator(renderer);
      const env = pm.fromEquirectangular(tex).texture;
      pm.dispose(); tex.dispose();
      res(env);
    }, undefined, rej);
  }));
  hdrCache.set(key, p);
  p.catch(() => hdrCache.delete(key));
  return p;
}
