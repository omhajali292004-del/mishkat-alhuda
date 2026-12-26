// =====================================================================
//  المحاكاة ثلاثية الأبعاد — للصلاة والعمرة والحج فقط
//  المجسمات الرئيسية ملفات GLB منفصلة عن الكود (assets/models، مبنية في Blender عبر tools/blender):
//   person.glb (الشخص بالإحرام أو الثوب + هيكل عظمي)، mosque.glb (المسجد)، kaaba.glb (الكعبة والمطاف)
//  تُحمَّل بـ GLTFLoader/DRACOLoader مع شاشة تحميل، وتُحرَّك الشخصيات بـ AnimationMixer.
//  ما تبقى (المسعى والأروقة ومشاهد المشاعر) مشاهد إجرائية خفيفة:
//   • الصلاة: مصلٍّ داخل مسجد يؤدي ركعتين بحركات دقيقة + منظور المصلي نفسه
//   • العمرة: المسجد الحرام والكعبة والمطاف والمسعى، وحاج يطوف ويسعى
//   • الحج: خريطة المشاعر (منى، مزدلفة، عرفات) ومحطات تفصيلية لكل نسك
//  أوضاع الكاميرا: جولة موجّهة، مدار حر، الدخول إلى المشهد (منظور الشخص الأول)
//  الأداء: InstancedMesh للحشود، تقليل دقة العرض تلقائياً للحفاظ على 60 إطاراً
// =====================================================================
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/OrbitControls.js';
import { $, $$, esc, arNum, store, modal, centerIn } from '../core/util.js';
import { t } from '../core/i18n.js';
import * as N from '../core/narrator.js';
import * as PL from '../core/player.js';
import * as AS from './sim3d-assets.js';
import { fetchPack, gate } from '../core/packs.js';
import { report } from '../core/files.js';
import { A, P, walkPose } from './sim3d-poses.js';
import { makeMusalli } from './sim3d-musalli.js';
import { PRAYERS, prayerSteps } from './sim3d-prayer.js';
import * as FX from './sim3d-fx.js';
import * as RT from './sim3d-rites.js';
import * as ARC from './sim3d-arch.js';
import { buildCity, mountExplore, ICON } from './sim3d-explore.js';
import { wuduScene } from './sim3d-wudu.js';
import { readMoves } from './sim3d-moves.js';
import { tayammumScene } from './sim3d-tayammum.js';
import { janazahScene } from './sim3d-janazah.js';
import { salahScene } from './sim3d-salah.js';
import { Sister } from './sim3d-sisters.js';
import { loadCloth } from '../core/cloth.js';
import { loadDress } from '../core/dress.js';
import { Pilgrim } from './sim3d-pilgrim.js';
import { openCrowd, realCrowd, setCrowdCam, setCrowdHero } from './sim3d-crowd.js';
import { RULES, FEM as FTXT, rulesText } from '../data/ihram-rules.js';

// المجسمات المحمّلة (تُملأ قبل بناء المشاهد؛ إن تعذّر التحميل تُستخدم البدائل الإجرائية)
let WHOIS = 'm';   // من يؤدّي العبادة في المشهد: رجل أو امرأة
const GL = { torso: null, dress_ihram: null, dress_idtiba: null, dress_thobe: null, dress_fem: null, crowd: null, khuff_f: null, salah: null, human: null, human_f: null, human_row: null, khuff: null, moves: null, moves_f: null, wudu: null, wuduLM: null, person: null, mosque: null, kaaba: null, haram_env: null, masa: null, mashaer: null, makkah: null, makkah_city: null, haram: null, haramLayout: null, makkahReal: null, mashaer_real: null, mashaerReal: null };
const MREAL = () => (GL.mashaer_real && GL.mashaerReal ? GL.mashaerReal : null);
const REAL = () => (GL.makkah_city && GL.makkahReal ? GL.makkahReal : null);
let RENDERER = null;
// ---------- مستويات جودة الرسومات (تلقائي أو يدوي) ----------
// منخفضة: بلا ظلال حيّة ودقة أقل وحشود أخف — للجوالات الضعيفة
const QPROF = {
  low: { dpr: 1.5, aa: false, shadow: 0, crowd: .35, env: .8 },
  med: { dpr: 2, aa: true, shadow: 2048, crowd: .8, env: 1 },
  high: { dpr: 2, aa: true, shadow: 4096, crowd: 1.5, env: 1 },
};
// المنخفضة هي الأصل للجميع. ومن رفعها ثم تعطّلت الصفحة قبل أن تستقر أُعيد إلى المنخفضة تلقائياً
const QBACK = !!store.get('simTry'); if (QBACK) { store.set('simQ2', 'low'); store.del('simTry'); }
const QSET = QPROF[store.get('simQ2', 'low')] ? store.get('simQ2', 'low') : 'low';
const QLEVEL = QSET;
const QP = QPROF[QLEVEL] || QPROF.med;  // لإضاءة HDRI داخل دوال البناء
// إضاءة محيطية من صورة HDRI حرة (CC0) — تُطبَّق حين تجهز دون تعطيل المشهد
function useHDR(scene, file, k = .5) {
  k *= QP.env;
  scene.userData.envFile = file; scene.environmentIntensity = k;
  if (!RENDERER) return;
  AS.hdrEnvironment(RENDERER, file).then(t => { if (scene.userData.envFile === file) scene.environment = t; }).catch(() => {});
}
// يدير اللوحة بحيث يقرأها من يقف عند viewer (وجه القراءة نحو ‎-Z المحلي)
function faceTo(o, vx, vz) { o.rotation.y = Math.atan2(-(vx - o.position.x), -(vz - o.position.z)); return o; }

// خطوات نصّ ما يُقال فيها يُعرض مكتوباً ولا يدخل في الشرح الصوتي
const SILENT = /قراءة الفاتحة|القيام للركعة الثانية|ركعتا الطواف|الرقيّ على الصفا|السعي بين|النفرة إلى مزدلفة|المبيت بمزدلفة|طواف الإفاضة/;
const RUKN = 'رَبَّنَا آتِنَا فِي الدُّنْيَا حَسَنَةً وَفِي الْآخِرَةِ حَسَنَةً وَقِنَا عَذَابَ النَّارِ';
// الحديث يُعرض وحده منسوباً إلى قائله ﷺ بتخريجه، ولا يُدمج في كلامنا
// خبر عن فعل النبي ﷺ يرويه صحابي: يُنسب إلى راويه ولا يُكتب «قال النبي»
const atharOf = (s) => s.athar ? `<div class="sim-hd"><b>${s.athar[0]}</b><p>«${s.athar[1]}»</p><small>${s.athar[2]}</small></div>` : '';
const hadithOf = (s) => atharOf(s) + (s.hadith ? `<div class="sim-hd"><b>قال النبي صلى الله عليه وسلم:</b><p>«${s.hadith[0]}»</p><small>${s.hadith[1]}</small></div>` : '');
const mamum = (s) => s.mm ? `<div class="sim-mm"><b>${WHOIS === 'f' ? 'المأمومة' : 'المأموم'}:</b> ${s.mm}</div>` : '';

const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const ease = (k) => k < .5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2;
const lerp = THREE.MathUtils.lerp;

// ---------------------------------------------------------------------
//  المحرّك
// ---------------------------------------------------------------------
class Engine {
  constructor(host) {
    this.host = host;
    this.renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
    this.dprMax = Math.min(devicePixelRatio || 1, QP.dpr);
    this.dpr = this.dprMax;
    this.renderer.setPixelRatio(this.dpr);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.shadowMap.enabled = QP.shadow > 0;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    // المعالجة السينمائية (تتطلب أهدافاً عائمة؛ وإلا يُستخدم العرض المباشر)
    if (QLEVEL !== 'low' && this.renderer.extensions.has('EXT_color_buffer_float')) this.post = new FX.Post(this.renderer, QLEVEL);
    this.slow = 0;
    host.prepend(this.renderer.domElement);
    // إضاءة محيطية واقعية (PMREM + RoomEnvironment) لانعكاسات الذهب والرخام والقماش
    this.envMap = AS.roomEnvironment(this.renderer);
    this.camera = new THREE.PerspectiveCamera(55, 1, 0.05, 6000);
    AS.setCrowdCamera(this.camera); setCrowdCam(this.camera);
    this.scene = new THREE.Scene();
    this.clock = { last: performance.now(), paused: false, getDelta() { const n = performance.now(), d = (n - this.last) / 1000; this.last = n; return this.paused ? 0 : d; }, stop() { this.paused = true; }, start() { this.paused = false; this.last = performance.now(); } };
    this.orbit = new OrbitControls(this.camera, this.renderer.domElement);
    this.orbit.enableDamping = true; this.orbit.dampingFactor = .08;
    this.orbit.maxPolarAngle = Math.PI * .495;
    this.mode = 'guided';
    this.subject = null; this.camView = 'near';   // «أنت»: كاميرا خلف الكتف تتبع الشخصية
    this.fp = new FirstPerson(this);
    this.fly = null;
    this.updaters = new Set();
    this.frames = 0; this.fpsT = 0; this.fps = 60;
    this.ro = new ResizeObserver(() => this.resize()); this.ro.observe(host);
    this.resize();
    this.running = true;
    const loop = () => { if (!this.running) return; this.raf = requestAnimationFrame(loop); this.tick(); };
    loop();
  }
  resize() {
    const w = this.host.clientWidth, h = this.host.clientHeight;
    this.renderer.setSize(w, h, false); this.post?.setSize(w, h, this.dpr);
    this.camera.aspect = w / Math.max(1, h); this.camera.updateProjectionMatrix();
  }
  tick() {
    const dt = Math.min(this.clock.getDelta(), .1);
    const far = this.scene.userData.far || 6000;   // المدينة الحقيقية تحتاج مدى رؤية أبعد
    if (this.camera.far !== far) { this.camera.far = far; this.camera.near = far > 6000 ? .12 : .05; this.camera.updateProjectionMatrix(); }
    for (const u of this.updaters) u(dt);
    if (this.fly) {
      const f = this.fly; f.t += dt / f.dur; const k = ease(Math.min(1, f.t));
      this.camera.position.lerpVectors(f.p0, f.p1, k);
      this.orbit.target.lerpVectors(f.t0, f.t1, k);
      if (f.t >= 1) this.fly = null;
    }
    if (this.mode === 'fp') this.fp.update(dt);
    else if (this.mode === 'eyes' && this.eyes) this.eyes(this.camera);
    else {
      const near = this.mode === 'guided' && !this.hold && this.camView === 'near' && this.subject?.root?.visible && !this.fly;
      if (near) this.shoulder(dt); else if (this.follow && this.mode === 'guided') this.follow();
      this.orbit.update(); if (this.mode !== 'orbit' || this.fly) this.camera.lookAt(this.orbit.target);
    }
    this.post ? this.post.render(this.scene, this.camera) : this.renderer.render(this.scene, this.camera);
    // قياس الإطارات وتكييف الدقة
    this.frames++; this.fpsT += dt;
    if (this.fpsT >= 1) {
      this.fps = Math.round(this.frames / this.fpsT); this.frames = 0; this.fpsT = 0;
      const lo = QLEVEL === 'low' ? .6 : .8;
      if (this.fps < 42 && this.dpr > lo) { this.dpr = Math.max(lo, this.dpr - .2); this.renderer.setPixelRatio(this.dpr); this.resize(); }
      else if (this.fps > 58 && this.dpr < this.dprMax) { this.dpr = Math.min(this.dprMax, this.dpr + .1); this.renderer.setPixelRatio(this.dpr); this.resize(); }
      // بطء مستمر رغم أقل دقة: أطفئ أثقل المؤثرات تباعاً
      this.slow = this.fps < 30 && this.dpr <= lo + .01 ? this.slow + 1 : 0;
      if (this.slow >= 3 && this.post) { this.slow = 0; this.post.degrade(); }
      this.onFps?.(this.fps);
    }
  }
  // منظور خلف الكتف الأيمن مع تخميد ناعم؛ يتكيّف مع ارتفاع الرأس (قيام/ركوع/جلوس)
  shoulder(dt) {
    const s = this.subject, r = s.root, yaw = r.rotation.y, up = this._up ||= new THREE.Vector3(0, 1, 0);
    const head = (this._hp ||= new THREE.Vector3()); (s.J?.head || r).getWorldPosition(head);
    const hy = Math.max(.6, head.y - r.position.y);
    const back = (this._bk ||= new THREE.Vector3()).set(.42, hy + .34, 2.4).applyAxisAngle(up, yaw).add(r.position);
    const tgt = (this._tg ||= new THREE.Vector3()).set(0, hy - .15, -2.4).applyAxisAngle(up, yaw).add(r.position);
    const k = 1 - Math.exp(-dt * 3.2 * Math.max(1, this.pace || 1));
    this.camera.position.lerp(back, k); this.orbit.target.lerp(tgt, k);
  }
  flyTo(pos, target, dur = 1.6) {
    this.fly = { p0: this.camera.position.clone(), p1: pos.clone(), t0: this.orbit.target.clone(), t1: target.clone(), t: 0, dur };
  }
  setMode(m) {
    this.mode = m;
    this.orbit.enabled = m === 'orbit' || m === 'guided';
    this.orbit.enableRotate = this.orbit.enablePan = m === 'orbit' || !!this.freeDrag;   // في الجولة الموجّهة: السحب يمنة ويسرة للتنقل بين الخطوات
    this.fp.enable(m === 'fp');
    this.host.classList.toggle('fp', m === 'fp');
  }
  // المشاهد الصغيرة (الوضوء والتيمم والجنازة): ظلال حيّة ودقة أعلى على كل الأجهزة
  studio(on) { if (!!this._st === !!on) return; this._st = on; this.renderer.shadowMap.enabled = on || QP.shadow > 0; this.dprMax = this.dpr = Math.min(devicePixelRatio || 1, on ? 2 : QP.dpr); this.renderer.setPixelRatio(this.dpr); this.resize(); }
  clear() {
    (this.trash || []).forEach(f => f()); this.trash = []; this.studio(false);
    this.updaters.clear(); this.follow = null; this.eyes = null; this.subject = null;
    this.scene.traverse(o => { o.geometry?.dispose?.(); const m = o.material; (Array.isArray(m) ? m : m ? [m] : []).forEach(x => { x.map?.dispose?.(); x.dispose?.(); }); });
    this.scene.clear();
    this.scene.fog = null; this.scene.userData.gloss = null; this.scene.userData.hero = null; this.scene.userData.roadY = null;
    this.scene.environment = this.envMap; this.scene.environmentIntensity = .18; this.scene.userData.envFile = null;
  }
  dispose() {
    this.running = false; cancelAnimationFrame(this.raf); this.ro.disconnect(); this.fp.enable(false);
    this.clear(); this.post?.dispose(); this.renderer.dispose(); this.renderer.forceContextLoss(); this.renderer.domElement.remove();
  }
}

// منظور الشخص الأول: سحب للنظر، WASD/الأسهم للحركة، عصا تحكم للمس
class FirstPerson {
  constructor(eng) {
    this.e = eng; this.yaw = 0; this.pitch = 0; this.keys = new Set(); this.joy = { x: 0, y: 0 }; this.speed = 2.2; this.eye = 1.65;
    this.ground = () => 0; this.bounds = 1e9;
    const el = eng.renderer.domElement;
    let drag = null;
    this.onDown = (e) => { if (!this.on) return; drag = { x: e.clientX, y: e.clientY }; el.setPointerCapture?.(e.pointerId); };
    this.onMove = (e) => {
      if (!this.on) return;
      if (document.pointerLockElement === el) { this.look(e.movementX, e.movementY); return; }
      if (!drag) return; this.look(e.clientX - drag.x, e.clientY - drag.y); drag = { x: e.clientX, y: e.clientY };
    };
    this.onUp = () => { drag = null; };
    this.onKey = (e) => { if (!this.on || /INPUT|SELECT|TEXTAREA/.test(document.activeElement?.tagName)) return; const k = e.key.toLowerCase(); e.type === 'keydown' ? this.keys.add(k) : this.keys.delete(k); if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault(); };
    this.onDbl = () => { if (this.on) el.requestPointerLock?.(); };
    el.addEventListener('pointerdown', this.onDown); addEventListener('pointermove', this.onMove); addEventListener('pointerup', this.onUp);
    addEventListener('keydown', this.onKey); addEventListener('keyup', this.onKey); el.addEventListener('dblclick', this.onDbl);
    this.cleanup = () => { el.removeEventListener('pointerdown', this.onDown); removeEventListener('pointermove', this.onMove); removeEventListener('pointerup', this.onUp); removeEventListener('keydown', this.onKey); removeEventListener('keyup', this.onKey); };
  }
  look(dx, dy) { this.yaw -= dx * .0035; this.pitch = THREE.MathUtils.clamp(this.pitch - dy * .0035, -1.4, 1.4); }
  enable(on) {
    this.on = on;
    if (on) { const c = this.e.camera, d = new THREE.Vector3(); c.getWorldDirection(d); this.yaw = Math.atan2(-d.x, -d.z); this.pitch = Math.asin(THREE.MathUtils.clamp(d.y, -1, 1)); }
    else if (document.pointerLockElement) document.exitPointerLock?.();
  }
  update(dt) {
    const c = this.e.camera, k = this.keys;
    let f = (k.has('w') || k.has('arrowup') ? 1 : 0) - (k.has('s') || k.has('arrowdown') ? 1 : 0) - this.joy.y;
    let s = (k.has('d') ? 1 : 0) - (k.has('a') ? 1 : 0) + this.joy.x;
    if (k.has('arrowleft')) this.yaw += dt * 1.6; if (k.has('arrowright')) this.yaw -= dt * 1.6;
    const run = k.has('shift') ? 2.5 : 1;
    const sp = this.speed * run * dt;
    const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw);
    c.position.x += (fx * f + -fz * s) * sp; c.position.z += (fz * f + fx * s) * sp;
    const r = Math.hypot(c.position.x - (this.center?.x || 0), c.position.z - (this.center?.z || 0));
    if (r > this.bounds) { const a = Math.atan2(c.position.z - (this.center?.z || 0), c.position.x - (this.center?.x || 0)); c.position.x = (this.center?.x || 0) + Math.cos(a) * this.bounds; c.position.z = (this.center?.z || 0) + Math.sin(a) * this.bounds; }
    c.position.y = lerp(c.position.y, this.ground(c.position.x, c.position.z) + this.eye, Math.min(1, dt * 8));
    c.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
  }
}

// ---------------------------------------------------------------------
//  أدوات البناء: خامات، نصوص عائمة، إضاءة
// ---------------------------------------------------------------------
const M = {
  std: (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: .8, metalness: 0, ...o }),
  lam: (color, o = {}) => new THREE.MeshLambertMaterial({ color, ...o }),
};
function canvasTex(w, h, draw, repeat) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 4;
  if (repeat) { tx.wrapS = tx.wrapT = THREE.RepeatWrapping; tx.repeat.set(...repeat); }
  return tx;
}
function label(text, { size = 1, color = '#fff', bg = 'rgba(6,30,22,.78)' } = {}) {
  const tx = canvasTex(512, 128, (g, w, h) => {
    g.fillStyle = bg; g.beginPath(); g.roundRect(4, 4, w - 8, h - 8, 26); g.fill();
    g.strokeStyle = '#c9a227'; g.lineWidth = 4; g.stroke();
    g.fillStyle = color; g.font = "bold 62px 'Amiri','Noto Naskh Arabic',serif"; g.textAlign = 'center'; g.textBaseline = 'middle'; g.direction = 'rtl';
    g.fillText(text, w / 2, h / 2 + 4);
  });
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tx, depthTest: false, transparent: true }));
  s.material.toneMapped = false; s.layers.enable(1);   // تُعاد فوق الصورة النهائية فلا تعتمها المؤثرات
  s.scale.set(4 * size, 1 * size, 1); s.renderOrder = 10;
  return s;
}
// كلمة «أنت» فوق شخصيتك: تتبعها دائماً وتبقى مقروءة من بعيد
function youTag(me) {
  const tx = canvasTex(256, 176, (g, w) => {
    g.beginPath(); g.moveTo(w / 2 - 20, 118); g.lineTo(w / 2 + 20, 118); g.lineTo(w / 2, 166); g.closePath(); g.fillStyle = '#f3dc9c'; g.fill();
    g.beginPath(); g.roundRect(18, 10, w - 36, 112, 40); g.fillStyle = '#0b0d0c'; g.fill(); g.lineWidth = 8; g.strokeStyle = '#f3dc9c'; g.stroke();
    g.fillStyle = '#f3dc9c'; g.font = "bold 70px 'Amiri','Noto Naskh Arabic',serif"; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.direction = 'rtl'; const tw = me.fem ? 'أنتِ' : 'أنت'; let mt = g.measureText(tw); const hh = (mt.actualBoundingBoxAscent || 60) + (mt.actualBoundingBoxDescent || 20); if (hh > 82) { g.font = g.font.replace(/\d+px/, Math.floor(70 * 82 / hh) + 'px'); mt = g.measureText(tw); } const up = mt.actualBoundingBoxAscent || 60, dn = mt.actualBoundingBoxDescent || 20; g.fillText(tw, w / 2, 66 + (up - dn) / 2);
  });
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tx, depthTest: false, transparent: true })); s.material.toneMapped = false; s.layers.enable(1); s.center.set(.5, 0); s.renderOrder = 22; s.position.y = 1.98; me.root.add(s);
  const v = new THREE.Vector3();
  s.onBeforeRender = (r, sc, cam) => { me.root.getWorldPosition(v); const d = cam.position.distanceTo(v), k = Math.min(9, Math.max(.62, d * .085)); if (Math.abs(s.scale.x - k) > .01) s.scale.set(k, k * .6875, 1); };
  s.scale.set(.62, .43, 1); return s;
}
function lights(scene, { sun = 1.6, sky = 0xbfd8ff, ground = 0x6b5a44, hemi = .9, shadow = true, sunPos = [30, 60, 20], size = 40, sunColor = 0xfff2dd } = {}) {
  const h = new THREE.HemisphereLight(sky, ground, hemi); scene.add(h);
  const d = new THREE.DirectionalLight(sunColor, sun); d.position.set(...sunPos);
  if (shadow && QP.shadow) { d.castShadow = true; d.shadow.mapSize.set(QP.shadow, QP.shadow); d.shadow.radius = 3; Object.assign(d.shadow.camera, { left: -size, right: size, top: size, bottom: -size, near: 1, far: 300 }); d.shadow.bias = -.0005; }
  scene.add(d);
  return { h, d };
}
function skyDome(scene, top = '#7fb2e5', bottom = '#f6e7c8', r = 3000, mid = null, sky = {}) {
  const tx = canvasTex(4, 256, (g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, top); if (mid) gr.addColorStop(.36, mid); gr.addColorStop(mid ? .5 : .55, bottom); gr.addColorStop(1, bottom); g.fillStyle = gr; g.fillRect(0, 0, w, h); });
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, 48, 32), new THREE.MeshBasicMaterial({ map: tx, side: THREE.BackSide, fog: false, depthWrite: false }));
  m.userData.sky = true; scene.add(m);
  const c = new THREE.Color(top), dark = c.r + c.g + c.b < .12;
  return FX.realSky(m, { day: dark ? 0 : 1, sun: [30, 60, 20], ...sky });
}

// ---------- زخارف وتفاصيل بصرية مشتركة ----------
// ظل تلامس ناعم تحت الأشخاص يثبّتهم على الأرض ويوضح المسافات
let _blobTex = null;
function blobShadow(r = .45) {
  _blobTex = _blobTex || canvasTex(128, 128, (g, w, h) => { const gr = g.createRadialGradient(w / 2, h / 2, 2, w / 2, h / 2, w / 2); gr.addColorStop(0, 'rgba(0,0,0,.45)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h); });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(r * 2, r * 2.4), new THREE.MeshBasicMaterial({ map: _blobTex, transparent: true, depthWrite: false }));
  m.rotation.x = -Math.PI / 2; m.position.y = .012; m.renderOrder = 1; return m;
}
// نقش هندسي (نجمة ثمانية) لبلاط الجدران
function zelligeTex(c1 = '#0f5b45', c2 = '#f3ead6', c3 = '#c9a227') {
  return canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = c2; g.fillRect(0, 0, w, h);
    const star = (cx, cy, r) => { g.beginPath(); for (let i = 0; i < 16; i++) { const a = i * Math.PI / 8, rr = i % 2 ? r * .55 : r; g.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr); } g.closePath(); };
    for (const [x, y] of [[0, 0], [w, 0], [0, h], [w, h], [w / 2, h / 2]]) { star(x, y, 70); g.fillStyle = c1; g.fill(); star(x, y, 40); g.fillStyle = c3; g.fill(); }
    g.strokeStyle = 'rgba(0,0,0,.18)'; g.lineWidth = 2;
    for (const [x, y] of [[w / 2, 0], [0, h / 2], [w, h / 2], [w / 2, h]]) { star(x, y, 36); g.stroke(); }
  });
}
// زجاج معشّق لنافذة مقوسة
function stainedTex() {
  return canvasTex(128, 256, (g, w, h) => {
    const cols = ['#f7d774', '#7fc4e8', '#e9927a', '#8fd19e', '#fff1c9'];
    for (let y = 0; y < h; y += 32) for (let x = 0; x < w; x += 32) { g.fillStyle = cols[(x / 32 + y / 32) % cols.length]; g.fillRect(x, y, 32, 32); }
    g.strokeStyle = '#3b2a1a'; g.lineWidth = 4;
    for (let y = 0; y < h; y += 32) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
    for (let x = 0; x < w; x += 32) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
  });
}
function archedPane(w, h, mat) {
  const sh = new THREE.Shape(); sh.moveTo(-w / 2, 0); sh.lineTo(-w / 2, h - w / 2); sh.absarc(0, h - w / 2, w / 2, Math.PI, 0, true); sh.lineTo(w / 2, 0); sh.lineTo(-w / 2, 0);
  const geo = new THREE.ShapeGeometry(sh, 16);
  // إحداثيات UV من الموضع
  const pos = geo.attributes.position, uv = [];
  for (let i = 0; i < pos.count; i++) uv.push((pos.getX(i) + w / 2) / w, pos.getY(i) / h);
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return new THREE.Mesh(geo, mat);
}
// شريط أقواس الأروقة (نسيج)
function arcadeTex(stone = '#efe7d6', shade = '#8f8064') {
  return canvasTex(512, 128, (g, w, h) => {
    g.fillStyle = stone; g.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 64) {
      g.fillStyle = shade; g.beginPath(); g.moveTo(x + 8, h); g.lineTo(x + 8, 56); g.arc(x + 32, 56, 24, Math.PI, 0); g.lineTo(x + 56, h); g.fill();
      g.strokeStyle = '#c9a227'; g.lineWidth = 3; g.beginPath(); g.arc(x + 32, 56, 27, Math.PI, 0); g.stroke();
    }
    g.fillStyle = '#d9cdb2'; g.fillRect(0, 0, w, 14);
  }, [24, 1]);
}
// سحب خفيفة في السماء
function clouds(scene, n = 14, r = 1400, y = 420) {
  const tx = canvasTex(256, 128, (g, w, h) => { for (let i = 0; i < 9; i++) { const x = 40 + Math.random() * 176, yy = 50 + Math.random() * 30, rr = 22 + Math.random() * 26; const gr = g.createRadialGradient(x, yy, 2, x, yy, rr); gr.addColorStop(0, 'rgba(255,255,255,.9)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h); } });
  for (let i = 0; i < n; i++) {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tx, transparent: true, opacity: .75, depthWrite: false, fog: false }));
    const a = Math.random() * Math.PI * 2, d = r * (.5 + Math.random() * .5);
    sp.position.set(Math.cos(a) * d, y + Math.random() * 120, Math.sin(a) * d); sp.scale.set(420, 180, 1); scene.add(sp);
  }
}

// ---------------------------------------------------------------------
//  الشخص (هيكل مفصلي) ووضعيات الصلاة
// ---------------------------------------------------------------------
// الشخص: من مجسم GLB إن توفّر (هيكل عظمي + ملابس واقعية)، وإلا البديل الإجرائي
function makePerson(opts = {}) {
  if (opts.ihram && GL.torso && (WHOIS === 'f' ? GL.human_f && GL.dress_fem : GL.human && GL.dress_ihram)) { const p = new Pilgrim(GL, { who: WHOIS, outfit: 'ihram', low: QLEVEL === 'low' }); if (WHOIS === 'f') p.root.scale.setScalar(.94); return p; }
  if (GL.person) {
    const { ihram = false, robe = null, skin = null } = opts;
    // لون البشرة يُضرب في نسيج الجلد الفاتح، فنخففه حتى لا يغمق كثيراً
    const sk = skin == null ? null : new THREE.Color(skin).lerp(new THREE.Color(0xffffff), .42);
    const p = new AS.Person(GL.person, { outfit: ihram ? 'ihram' : 'thobe', skin: sk, robe: robe === 0xf4f1ea || robe === 0xf7f5ef ? null : robe });
    p.isGLB = true;
    return p;
  }
  return makeProcPerson(opts);
}
function makeProcPerson({ ihram = false, robe = 0xf4f1ea, skin = 0xc99a6e, scale = 1 } = {}) {
  const root = new THREE.Group(), J = {};
  const mSkin = M.std(skin, { roughness: .7 }), mRobe = M.std(robe, { roughness: .95 });
  const bone = (len, rad, mat) => { const m = new THREE.Mesh(new THREE.CapsuleGeometry(rad, len, 4, 10), mat); m.castShadow = true; return m; };
  const hips = new THREE.Group(); root.add(hips); J.hips = hips;
  const pelvis = new THREE.Mesh(new THREE.SphereGeometry(.17, 14, 10), ihram ? mRobe : mRobe); pelvis.scale.set(1.15, .8, .9); pelvis.castShadow = true; hips.add(pelvis);
  const spine = new THREE.Group(); hips.add(spine); J.spine = spine;
  const torso = bone(.36, .16, ihram ? mSkin : mRobe); torso.position.y = .3; torso.scale.set(1.15, 1, .8); spine.add(torso);
  if (ihram) { // الرداء على الكتف الأيسر مع الاضطباع
    const rida = new THREE.Mesh(new THREE.CylinderGeometry(.2, .19, .5, 14, 1, true), M.std(0xffffff, { side: THREE.DoubleSide, roughness: 1 }));
    rida.position.set(-.02, .33, 0); rida.rotation.z = .5; rida.scale.set(1.12, 1, .85); rida.castShadow = true; spine.add(rida);
  }
  const neck = new THREE.Group(); neck.position.y = .6; spine.add(neck); J.neck = neck;
  const head = new THREE.Mesh(new THREE.SphereGeometry(.115, 18, 14), mSkin); head.position.y = .13; head.castShadow = true; neck.add(head);
  if (!ihram) { const cap = new THREE.Mesh(new THREE.SphereGeometry(.118, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2.2), M.std(0xffffff)); cap.position.y = .14; neck.add(cap); }
  const nose = new THREE.Mesh(new THREE.ConeGeometry(.02, .05, 6), mSkin); nose.position.set(0, .12, -.115); nose.rotation.x = -Math.PI / 2; neck.add(nose);
  J.head = head;
  for (const [side, sx] of [['L', -1], ['R', 1]]) {
    const sh = new THREE.Group(); sh.position.set(.22 * sx, .52, 0); spine.add(sh); J['arm' + side] = sh;
    const ua = bone(.22, .055, ihram && side === 'L' ? mRobe : (ihram ? mSkin : mRobe)); ua.position.y = -.15; sh.add(ua);
    const el = new THREE.Group(); el.position.y = -.3; sh.add(el); J['fore' + side] = el;
    const fa = bone(.2, .045, ihram ? mSkin : mRobe); fa.position.y = -.14; el.add(fa);
    const hand = new THREE.Mesh(new THREE.SphereGeometry(.05, 10, 8), mSkin); hand.position.y = -.3; hand.scale.set(.8, 1.2, .5); el.add(hand);
    const th = new THREE.Group(); th.position.set(.1 * sx, -.02, 0); hips.add(th); J['thigh' + side] = th;
    const tm = bone(.34, .075, mRobe); tm.position.y = -.22; th.add(tm);
    const kn = new THREE.Group(); kn.position.y = -.45; th.add(kn); J['shin' + side] = kn;
    const sm = bone(.34, .06, ihram ? mSkin : mRobe); sm.position.y = -.22; kn.add(sm);
    const ft = new THREE.Group(); ft.position.y = -.45; kn.add(ft); J['foot' + side] = ft;
    const fm = new THREE.Mesh(new THREE.BoxGeometry(.09, .05, .22), mSkin); fm.position.set(0, -.02, -.07); fm.castShadow = true; ft.add(fm);
  }
  if (ihram) { const izar = new THREE.Mesh(new THREE.CylinderGeometry(.2, .26, .55, 16, 1, true), M.std(0xffffff, { side: THREE.DoubleSide, roughness: 1 })); izar.position.y = -.22; izar.castShadow = true; hips.add(izar); J.izar = izar; }
  root.add(blobShadow());
  root.scale.setScalar(scale);
  return { root, J, pose: null };
}
const JOINTS = ['spine', 'neck', 'armL', 'armR', 'foreL', 'foreR', 'thighL', 'thighR', 'shinL', 'shinR', 'footL', 'footR'];
function applyPose(person, a, b = a, k = 1) {
  const { J } = person;
  J.hips.position.y = lerp(a.y, b.y, k); J.hips.position.z = lerp(a.z, b.z, k);
  for (const j of JOINTS) { const pa = a[j], pb = b[j]; J[j].rotation.set(lerp(pa[0], pb[0], k), lerp(pa[1], pb[1], k), lerp(pa[2], pb[2], k)); }
  if (J.izar) J.izar.visible = true;
}
// مشغّل تسلسل الوضعيات بانتقالات ناعمة
function poser(person) {
  if (person.isGLB) {  // AnimationMixer: انتقالات ناعمة بين مقاطع الوضعيات
    let target = P.stand;
    return { set(p, d = .8) { target = p; if (!(p === P.stand && person.idle?.(d))) person.pose(p, d); }, now(p) { target = p; person.now(p); }, update(dt) { person.update(dt); }, get target() { return target; } };
  }
  let from = P.stand, to = P.stand, k = 1, dur = .8;
  return {
    set(p, d = .8) { from = snap(); to = p; k = 0; dur = d; },
    now(p) { from = to = p; k = 1; applyPose(person, p); },
    update(dt) { if (k < 1) { k = Math.min(1, k + dt / dur); applyPose(person, from, to, ease(k)); } },
    get target() { return to; },
  };
  function snap() { // التقاط الوضعية الحالية كنقطة بداية
    const { J } = person, o = { y: J.hips.position.y, z: J.hips.position.z };
    for (const j of JOINTS) o[j] = [J[j].rotation.x, J[j].rotation.y, J[j].rotation.z];
    return o;
  }
}
function walkCycle(person, phase, style = 'walk') {
  if (person.isGLB) { person.walkAt(phase, walkPose, style); return; }
  applyPose(person, walkPose(phase, style));
}

// حشود: InstancedMesh لأجساد ورؤوس مبسّطة
function crowd(scene, n, opts = {}) {
  if (GL.crowd) { const c = realCrowd(GL.crowd, n, { mix: opts.mix, walk: opts.walk, quality: QLEVEL }); scene.add(c.mesh); return c; }
  if (GL.person) { const c = AS.crowdFrom(GL.person, n, { kind: opts.kind || 'CrowdIhram', mixed: opts.mixed, walk: opts.walk, quality: QLEVEL }); scene.add(c.mesh, ...c.extra); return c; }
  return procCrowd(scene, n, opts);
}
function procCrowd(scene, n, { color = 0xffffff, mixed = false } = {}) {
  const body = new THREE.InstancedMesh(new THREE.CapsuleGeometry(.2, .9, 2, 8), M.lam(color), n);
  const head = new THREE.InstancedMesh(new THREE.SphereGeometry(.12, 8, 6), M.lam(0xc49a6c), n);
  if (mixed) { const c = new THREE.Color(); for (let i = 0; i < n; i++) { c.set(Math.random() < .7 ? 0xffffff : [0x222222, 0x2b3a55, 0x6b4e3d][i % 3]); body.setColorAt(i, c); } }
  body.frustumCulled = head.frustumCulled = false;
  scene.add(body, head);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = V3(1, 1, 1), p = V3();
  return {
    body, head, n,
    set(i, x, y, z, rot = 0, sc = 1) {
      q.setFromAxisAngle(V3(0, 1, 0), rot); s.setScalar(sc);
      p.set(x, y + .65 * sc, z); m.compose(p, q, s); body.setMatrixAt(i, m);
      p.set(x, y + 1.33 * sc, z); m.compose(p, q, s); head.setMatrixAt(i, m);
    },
    commit() { body.instanceMatrix.needsUpdate = head.instanceMatrix.needsUpdate = true; },
  };
}

// ---------------------------------------------------------------------
//  المشاهد
// ---------------------------------------------------------------------
function buildMosque(scene) {
  if (GL.mosque) return buildMosqueGLB(scene);
  scene.background = new THREE.Color(0x1a1410);
  lights(scene, { sun: .5, hemi: .55, sky: 0xffe9c4, ground: 0x3b2a1a, sunPos: [6, 12, 8], size: 12 });
  const carpet = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#7a1f2b'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#5a1420'; for (let i = 0; i < 4; i++) g.fillRect(0, i * 64 + 52, w, 12);
    g.strokeStyle = '#c9a227'; g.lineWidth = 3; for (let x = 0; x < w; x += 64) { g.beginPath(); g.moveTo(x + 8, 50); g.quadraticCurveTo(x + 32, 4, x + 56, 50); g.stroke(); }
    g.fillStyle = '#1f4d3a'; for (let x = 0; x < w; x += 64) for (let y = 0; y < h; y += 64) { g.beginPath(); g.arc(x + 32, y + 30, 5, 0, 7); g.fill(); }
  }, [10, 14]);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(20, 28), M.std(0xffffff, { map: carpet }));
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
  const wallM = M.std(0xefe6d2, { roughness: .9 });
  const walls = [[0, 4, -14, 20, 8, .4], [0, 4, 14, 20, 8, .4], [-10, 4, 0, .4, 8, 28], [10, 4, 0, .4, 8, 28]];
  walls.forEach(([x, y, z, w, h, d]) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallM); m.position.set(x, y, z); m.receiveShadow = true; scene.add(m); });
  // المحراب
  const sh = new THREE.Shape(); sh.moveTo(-1.1, 0); sh.lineTo(-1.1, 2.6); sh.absarc(0, 2.6, 1.1, Math.PI, 0, true); sh.lineTo(1.1, 0); sh.lineTo(-1.1, 0);
  const mihrab = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: .5, bevelEnabled: false }), M.std(0x0f5b45, { roughness: .5 }));
  mihrab.position.set(0, 0, -13.85); scene.add(mihrab);
  const frame = new THREE.Mesh(new THREE.TorusGeometry(1.25, .08, 8, 32, Math.PI), M.std(0xc9a227, { metalness: .7, roughness: .3 }));
  frame.position.set(0, 2.6, -13.55); scene.add(frame);
  const mimbar = new THREE.Mesh(new THREE.BoxGeometry(1, 2.4, 2.6), M.std(0x6b4423)); mimbar.position.set(2.4, 1.2, -12.3); mimbar.castShadow = true; scene.add(mimbar);
  // أعمدة وأقواس
  const colM = M.std(0xf7f1e3), arcM = M.std(0xd9c9a3);
  for (const x of [-6, 6]) for (let z = -10; z <= 10; z += 5) {
    const c = new THREE.Mesh(new THREE.CylinderGeometry(.28, .32, 5.2, 16), colM); c.position.set(x, 2.6, z); c.castShadow = true; scene.add(c);
    if (z < 10) { const a = new THREE.Mesh(new THREE.TorusGeometry(2.5, .2, 8, 24, Math.PI), arcM); a.position.set(x, 5.2, z + 2.5); a.rotation.y = Math.PI / 2; scene.add(a); }
  }
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(20, 28), M.std(0xe8dcc0, { side: THREE.DoubleSide })); ceil.rotation.x = Math.PI / 2; ceil.position.y = 8; scene.add(ceil);
  // ثريات ونوافذ مضيئة
  for (const z of [-8, 0, 8]) {
    const l = new THREE.PointLight(0xffd59a, 18, 14, 2); l.position.set(0, 6, z); scene.add(l);
    const ch = new THREE.Mesh(new THREE.TorusGeometry(.8, .05, 6, 24), M.std(0xc9a227, { emissive: 0x6a4a10, metalness: .8 })); ch.rotation.x = Math.PI / 2; ch.position.set(0, 6, z); scene.add(ch);
  }
  for (const z of [-9, -3, 3, 9]) for (const x of [-9.78, 9.78]) {
    const w = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 2.4), new THREE.MeshBasicMaterial({ color: 0xfff1c9 }));
    w.position.set(x, 4.5, z); w.rotation.y = x < 0 ? Math.PI / 2 : -Math.PI / 2; scene.add(w);
  }
  // إزار من البلاط المزخرف على الجدران
  const zt = zelligeTex(); zt.wrapS = zt.wrapT = THREE.RepeatWrapping;
  for (const [x, z, w, ry] of [[0, -13.78, 20, 0], [0, 13.78, 20, Math.PI], [-9.78, 0, 28, Math.PI / 2], [9.78, 0, 28, -Math.PI / 2]]) {
    const t2 = zt.clone(); t2.needsUpdate = true; t2.repeat.set(w / 1.4, 1);
    const dado = new THREE.Mesh(new THREE.PlaneGeometry(w, 1.4), M.std(0xffffff, { map: t2, roughness: .45 }));
    dado.position.set(x, .7, z); dado.rotation.y = ry; scene.add(dado);
    const trim = new THREE.Mesh(new THREE.BoxGeometry(ry % Math.PI ? .06 : w, .08, ry % Math.PI ? w : .06), M.std(0xc9a227, { metalness: .6, roughness: .35 }));
    trim.position.set(x, 1.44, z); scene.add(trim);
  }
  // نوافذ مقوسة بزجاج معشّق (بدل المستطيلات)
  const glass = new THREE.MeshBasicMaterial({ map: stainedTex(), side: THREE.DoubleSide });
  scene.children.filter(o => o.isMesh && o.geometry?.type === 'PlaneGeometry' && o.geometry.parameters.width === 1.2).forEach(o => { const pn = archedPane(1.3, 2.8, glass); pn.position.copy(o.position).setY(3.2); pn.rotation.copy(o.rotation); scene.remove(o); scene.add(pn); });
  // قبة مركزية مزخرفة فوق الصف الأول
  const domeT = canvasTex(512, 256, (g, w, h) => { g.fillStyle = '#e9dcc0'; g.fillRect(0, 0, w, h); g.strokeStyle = '#0f5b45'; g.lineWidth = 6; for (let x = 0; x < w; x += 32) { g.beginPath(); g.moveTo(x, h); g.lineTo(w / 2, 0); g.stroke(); } g.fillStyle = '#c9a227'; for (let y = 40; y < h; y += 60) for (let x = 0; x < w; x += 32) { g.beginPath(); g.arc(x + 16, y, 5, 0, 7); g.fill(); } });
  const dm = new THREE.Mesh(new THREE.SphereGeometry(3.6, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), M.std(0xffffff, { map: domeT, side: THREE.BackSide, roughness: .7 }));
  dm.position.set(0, 7.98, -4); scene.add(dm);
  const drum = new THREE.Mesh(new THREE.TorusGeometry(3.6, .12, 8, 48), M.std(0xc9a227, { metalness: .6 })); drum.rotation.x = Math.PI / 2; drum.position.set(0, 7.95, -4); scene.add(drum);
  // رفّ مصاحف وكرسي (رحل) أمام الصف
  const shelf = new THREE.Mesh(new THREE.BoxGeometry(3, 1.6, .45), M.std(0x6b4423)); shelf.position.set(-6.5, .8, -13.5); shelf.castShadow = true; scene.add(shelf);
  for (let i = 0; i < 14; i++) { const bk = new THREE.Mesh(new THREE.BoxGeometry(.16, .32, .3), M.std([0x0f5b45, 0x7a1f2b, 0x1f3a5a][i % 3])); bk.position.set(-7.85 + i * .2, 1.3, -13.45); scene.add(bk); }
  const rehal = new THREE.Group(); rehal.position.set(-1.4, 0, -2.2); scene.add(rehal);
  for (const sx of [-1, 1]) { const w = new THREE.Mesh(new THREE.BoxGeometry(.5, .02, .36), M.std(0x8a5a2b)); w.position.set(sx * .12, .3, 0); w.rotation.z = sx * .6; rehal.add(w); }
  const book = new THREE.Mesh(new THREE.BoxGeometry(.4, .03, .3), M.std(0x0f5b45)); book.position.set(0, .4, 0); rehal.add(book);
  const qibla = label('القبلة ↑', { size: .55 }); qibla.position.set(0, 4.46, -13.7); scene.add(qibla);
}

// مسجد من mosque.glb: أضواء نقطية عند العناصر الفارغة Light_* + ضوء موجّه للظلال
function buildMosqueGLB(scene) {
  scene.background = new THREE.Color(0x15110d);
  scene.environmentIntensity = .32;
  const m = AS.instance(GL.mosque);
  // لوحة الآية فوق المحراب: كانت كتابتها معكوسة في الملف
  m.traverse(o => { if (o.isMesh && /Calligraphy/.test(o.material?.name) && !o.geometry.userData.fix) { const g = o.geometry, u = g.attributes.uv.clone(), P = g.attributes.position, N = g.attributes.normal; for (let i = 0; i < u.count; i++) if (N.getZ(i) > .5) u.setX(i, (P.getX(i) + 2.6) / 5.2); g.setAttribute('uv', u); g.userData.fix = 1; } });
  m.traverse(o => { if (o.isMesh) { o.receiveShadow = true; o.castShadow = false; if (o.material?.emissive && o.material.emissiveIntensity > 0) o.material.toneMapped = true; } });
  scene.add(m);
  scene.add(new THREE.HemisphereLight(0xffe7c2, 0x3b2a1a, .55));
  m.updateMatrixWorld(true);
  const pos = new THREE.Vector3();
  m.traverse(o => {
    if (o.name.startsWith('Light_')) {
      o.getWorldPosition(pos);
      const main = o.name === 'Light_Chandelier';
      const l = new THREE.PointLight(0xffd59a, main ? 26 : 12, main ? 16 : 11, 1.6); l.position.copy(pos); scene.add(l);
    }
    if (o.name.startsWith('Window_')) { o.getWorldPosition(pos); const l = new THREE.PointLight(0xfff0d0, 3.2, 6, 2); l.position.copy(pos); scene.add(l); }
  });
  // ضوء علوي من الثريا يُسقط ظلال المصلين على السجاد
  const sp = new THREE.SpotLight(0xffe2b0, 60, 14, .75, .6, 1.4); sp.position.set(0, 6.5, -1.5); sp.target.position.set(0, 0, 1);
  sp.castShadow = true; sp.shadow.mapSize.set(1024, 1024); sp.shadow.bias = -.0004; scene.add(sp, sp.target);
  const qibla = label('القبلة ↑', { size: .8 }); qibla.position.set(0, 4.4, -13.2); scene.add(qibla);
}

// البديل الإجرائي للكعبة (عند تعذّر تحميل المجسم)
function buildKaabaProc(K, W, D, H) {
  const kiswa = canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = '#0b0b0d'; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(40,40,46,.9)'; g.lineWidth = 2;
    for (let y = 0; y < h; y += 32) for (let x = 0; x < w; x += 32) { g.beginPath(); g.arc(x + 16, y + 16, 9, 0, 7); g.stroke(); }
  }, [2, 2]);
  const kb = new THREE.Mesh(new THREE.BoxGeometry(W, H, D), M.std(0xffffff, { map: kiswa, roughness: .85 }));
  kb.position.y = H / 2; kb.castShadow = true; kb.receiveShadow = true; K.add(kb);
  const band = canvasTex(1024, 64, (g, w, h) => { g.fillStyle = '#16120a'; g.fillRect(0, 0, w, h); g.fillStyle = '#d8b35a'; g.font = "bold 44px 'Amiri',serif"; g.textAlign = 'center'; g.textBaseline = 'middle'; g.direction = 'rtl'; for (let i = 0; i < 3; i++) g.fillText('لا إله إلا الله محمد رسول الله', w * (i + .5) / 3, h / 2 + 2); g.fillRect(0, 2, w, 3); g.fillRect(0, h - 5, w, 3); });
  const hz = new THREE.Mesh(new THREE.BoxGeometry(W + .06, .95, D + .06), M.std(0xffffff, { map: band, metalness: .3, roughness: .5 }));
  hz.position.y = H * .72; K.add(hz);
  // لوحات مطرّزة تحت الحزام وستارة الباب (تفاصيل الكسوة)
  const panel = canvasTex(256, 256, (g, w, h) => { g.fillStyle = '#0b0b0d'; g.fillRect(0, 0, w, h); g.strokeStyle = '#d8b35a'; g.lineWidth = 6; g.strokeRect(20, 20, w - 40, h - 40); g.beginPath(); g.arc(w / 2, h / 2, 70, 0, 7); g.stroke(); g.fillStyle = '#d8b35a'; g.font = "bold 46px 'Amiri',serif"; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('الله', w / 2, h / 2); });
  for (const [x, z, ry] of [[-W / 4, -D / 2 - .04, Math.PI], [W / 4 + .5, D / 2 + .04, 0], [-W / 2 - .04, 0, -Math.PI / 2], [W / 2 + .04, 1.5, Math.PI / 2]]) {
    const pn = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 1.6), M.std(0xffffff, { map: panel, metalness: .25, roughness: .6 }));
    pn.position.set(x, H * .72 - 1.5, z); pn.rotation.y = ry; K.add(pn);
  }
  // الميزاب الذهبي فوق حجر إسماعيل
  const mizab = new THREE.Mesh(new THREE.BoxGeometry(2.2, .25, .4), M.std(0xd4af37, { metalness: .9, roughness: .25 })); mizab.position.set(-W / 2 - 1, H - .3, 0); K.add(mizab);
  const door = new THREE.Mesh(new THREE.BoxGeometry(1.9, 3.1, .12), M.std(0xd4af37, { metalness: .9, roughness: .25 }));
  door.position.set(W / 2 - 2.4, 2.2 + 1.55, -D / 2 - .05); K.add(door);
  const curtain = new THREE.Mesh(new THREE.BoxGeometry(2.4, 4, .06), M.std(0x101010)); curtain.position.set(W / 2 - 2.4, 4.1, -D / 2 - .03); K.add(curtain);
  const stone = new THREE.Group(); stone.position.set(W / 2 + .02, 1.5, -D / 2 - .02); K.add(stone);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(.32, .07, 8, 24), M.std(0xdfe3e8, { metalness: 1, roughness: .2 })); ring.rotation.y = Math.PI / 4; stone.add(ring);
  const bs = new THREE.Mesh(new THREE.SphereGeometry(.24, 12, 10), M.std(0x2a1a14, { roughness: .4 })); bs.scale.z = .5; bs.rotation.y = Math.PI / 4; stone.add(bs);
  const base = new THREE.Mesh(new THREE.BoxGeometry(W + .7, .3, D + .7), M.std(0xe8e2d6)); base.position.y = .15; K.add(base);
  // حجر إسماعيل (الحطيم) على الجهة الشمالية الغربية
  const hijr = new THREE.Mesh(new THREE.TorusGeometry(7.5, .4, 8, 40, Math.PI), M.std(0xf2efe8, { roughness: .4 }));
  hijr.position.set(-W / 2 - .2, .4, 0); hijr.rotation.set(Math.PI / 2, 0, Math.PI / 2); hijr.scale.z = 3; K.add(hijr);
  // مقام إبراهيم
  const maqam = new THREE.Group(); maqam.position.set(W / 2 - 3, 0, -D / 2 - 11); K.add(maqam);
  const mq = new THREE.Mesh(new THREE.CylinderGeometry(.75, .9, 2.2, 8), M.std(0xd4af37, { metalness: .85, roughness: .3, transparent: true, opacity: .9 })); mq.position.y = 1.1; maqam.add(mq);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(.75, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), M.std(0xd4af37, { metalness: .9, roughness: .25 })); dome.position.y = 2.2; maqam.add(dome);
}

function haramSurroundProc(scene, marble, { MX, SAFA, MARWA, G1, G2 }) {
  // الأروقة والمآذن
  const colM = M.std(0xf1ece2), archM = M.std(0xcfc3a8);
  const cols = new THREE.InstancedMesh(new THREE.CylinderGeometry(.5, .55, 8, 10), colM, 96);
  const mm = new THREE.Matrix4();
  for (let i = 0; i < 96; i++) { const a = i / 96 * Math.PI * 2; mm.makeTranslation(Math.cos(a) * 62, 4, Math.sin(a) * 62); cols.setMatrixAt(i, mm); }
  cols.castShadow = true; scene.add(cols);
  const roof = new THREE.Mesh(new THREE.CylinderGeometry(62.6, 62.6, 3.2, 96, 1, true), M.std(0xffffff, { map: arcadeTex(), side: THREE.DoubleSide })); roof.position.y = 7.6; scene.add(roof);
  clouds(scene);
  const roof2 = new THREE.Mesh(new THREE.RingGeometry(62, 78, 64), M.std(0xe3dac6, { side: THREE.DoubleSide })); roof2.rotation.x = -Math.PI / 2; roof2.position.y = 9.3; scene.add(roof2);
  const outer = new THREE.Mesh(new THREE.CylinderGeometry(130, 130, 28, 64, 1, true), M.std(0xe9e1cf, { side: THREE.DoubleSide })); outer.position.y = 14; scene.add(outer);
  for (let i = 0; i < 9; i++) {
    const a = i / 9 * Math.PI * 2 + .2, r = 128;
    const mn = new THREE.Group(); mn.position.set(Math.cos(a) * r, 0, Math.sin(a) * r); scene.add(mn);
    const sh = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.8, 90, 12), M.std(0xf3ede0)); sh.position.y = 45; mn.add(sh);
    const tip = new THREE.Mesh(new THREE.ConeGeometry(2.3, 10, 12), M.std(0x8fa7a0, { metalness: .5 })); tip.position.y = 95; mn.add(tip);
    const cr = new THREE.Mesh(new THREE.SphereGeometry(.9, 8, 8), M.std(0xd4af37, { metalness: 1 })); cr.position.y = 101; mn.add(cr);
  }
  const clock = new THREE.Mesh(new THREE.BoxGeometry(30, 240, 30), M.std(0xd8cfbf)); clock.position.set(-40, 120, 230); scene.add(clock);
  const face = new THREE.Mesh(new THREE.CircleGeometry(12, 32), M.std(0xffffff, { emissive: 0x88aa88, emissiveIntensity: .5 })); face.position.set(-40, 200, 214.9); face.rotation.y = Math.PI; scene.add(face);
  // المسعى: من الصفا (جنوباً) إلى المروة (شمالاً)
  const masa = new THREE.Group(); scene.add(masa);
  const fl = new THREE.Mesh(new THREE.PlaneGeometry(26, SAFA - MARWA + 20), M.std(0xffffff, { map: marble, roughness: .3 }));
  fl.rotation.x = -Math.PI / 2; fl.position.set(MX, .02, (SAFA + MARWA) / 2); masa.add(fl);
  const mc = new THREE.InstancedMesh(new THREE.BoxGeometry(1.2, 9, 1.2), colM, 70);
  for (let i = 0; i < 35; i++) for (const s of [-1, 1]) { mm.makeTranslation(MX + s * 12, 4.5, MARWA + i * (SAFA - MARWA) / 34); mc.setMatrixAt(i * 2 + (s > 0), mm); }
  masa.add(mc);
  const mroof = new THREE.Mesh(new THREE.BoxGeometry(26, .8, SAFA - MARWA + 20), M.std(0xe6ddca)); mroof.position.set(MX, 9.4, (SAFA + MARWA) / 2); masa.add(mroof);
  const rock = (z, name) => {
    const g = new THREE.Group(); g.position.set(MX, 0, z); masa.add(g);
    for (let i = 0; i < 7; i++) { const r = new THREE.Mesh(new THREE.DodecahedronGeometry(1.4 + Math.random() * 1.2, 0), M.std(0x8b7d6b, { roughness: 1 })); r.position.set((Math.random() - .5) * 5, .5 + Math.random(), (Math.random() - .5) * 4); r.castShadow = true; g.add(r); }
    const glass = new THREE.Mesh(new THREE.BoxGeometry(8, 3.2, 7), M.std(0xbfe0f0, { transparent: true, opacity: .25 })); glass.position.y = 1.6; g.add(glass);
    const lb = label(name, { size: 1.6 }); lb.position.y = 6.5; g.add(lb);
  };
  rock(SAFA + 4, 'الصفا'); rock(MARWA - 4, 'المروة');
  for (const z of [G1, G2]) for (const s of [-1, 1]) { const g = new THREE.Mesh(new THREE.BoxGeometry(.6, 8, .6), new THREE.MeshBasicMaterial({ color: 0x19d46a })); g.position.set(MX + s * 11.4, 4.5, z); masa.add(g); }
  const strip = new THREE.Mesh(new THREE.BoxGeometry(24, .15, G1 - G2), new THREE.MeshBasicMaterial({ color: 0x19d46a, transparent: true, opacity: .55 })); strip.position.set(MX, 8.9, (G1 + G2) / 2); masa.add(strip);
  // زمزم
  const zz = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.2, 1.1, 16), M.std(0xbfc8cf, { metalness: .6, roughness: .3 })); zz.position.set(40, .55, -25); scene.add(zz);
  const zl = label('ماء زمزم', { size: 1.1 }); zl.position.set(40, 3, -25); scene.add(zl);
}

// المسجد الحرام من الوحدات: رواقان دائريان بطابقين، مآذن، برج الساعة، المسعى، وموزعات زمزم
function haramSurroundGLB(scene, { MX, SAFA, MARWA, G1, G2, zamzam, zamzams, real }) {
  const H = GL.haram_env, MS = GL.masa;
  const inMasa = (x, z) => Math.abs(x - MX) < 20 && z > MARWA - 20 && z < SAFA + 20;
  const ring = (R, sc) => { const N = Math.round(2 * Math.PI * R / (6.8 * sc)), out = []; for (let i = 0; i < N; i++) { const a = i / N * Math.PI * 2, x = Math.cos(a) * R, z = Math.sin(a) * R; out.push([x, z, Math.atan2(-Math.cos(a), -Math.sin(a))]); } return out; };
  if (real && GL.haram) haramReal(scene);
  else {
  const inner = ring(64, 1), outer = ring(118, 1.35).filter(([x, z]) => !inMasa(x, z));
  const bays = AS.instancedParts(H, 'ArcadeBay', inner.length + outer.length);
  const lamps = AS.instancedParts(H, 'ArcadeLamp', inner.length, { shadows: false });
  let k = 0;
  inner.forEach(([x, z, r], i) => { bays.set(k++, x, 0, z, r, 1); lamps.set(i, x, 0, z, r, 1); });
  outer.forEach(([x, z, r]) => bays.set(k++, x, 0, z, r, 1.35));
  bays.finish(k); lamps.commit();
  scene.add(bays.group, lamps.group);
  }
  // المآذن حول الحرم (تتجنب مبنى المسعى) — في المدينة الحقيقية تُوضع في مواقعها عند الأبواب
  const mins = [];
  if (!real) {
  for (let i = 0; i < 9; i++) { let a = i / 9 * Math.PI * 2 + .2; let x = Math.cos(a) * 150, z = Math.sin(a) * 150; if (inMasa(x, z)) { a += .28; x = Math.cos(a) * 150; z = Math.sin(a) * 150; } mins.push([x, z]); }
  const mn = AS.instancedParts(H, 'Minaret', mins.length);
  mins.forEach(([x, z], i) => mn.set(i, x, 0, z, 0, 1)); mn.commit(); scene.add(mn.group);
  scene.add(AS.place(H, 'ClockTower', -40, 0, 330, 0, .65, { shadows: false }));
  }
  // موزعات ماء زمزم متجهة نحو الكعبة
  for (const zp of zamzams || [zamzam]) {
    const zr = Math.atan2(-zp.x, -zp.z);
    // صف من البرادات متجه نحو الكعبة
    for (const o of [0]) scene.add(AS.place(H, 'ZamzamStation', zp.x + Math.cos(zr) * o, 0, zp.z - Math.sin(zr) * o, zr));
  }
  const zl = label('ماء زمزم', { size: 1.1 }); zl.position.set(zamzam.x, 4, zamzam.z); scene.add(zl);
  // المسعى: مقاطع بطول 10 م من الصفا إلى المروة، والمقاطع الخضراء بين العلمين
  ARC.masaHall(scene, { MX, SAFA, MARWA, G1, G2, rampY: masaY({ SAFA, MARWA }) });
  // لوحات إرشادية تُقرأ في اتجاه السعي
  const sign = (name, x, y, z, vz) => { const o = AS.place(MS, name, x, y, z, 0, 1, { shadows: false }); faceTo(o, x, vz); scene.add(o); };
  sign('SignSafa', MX, 6.9, SAFA - 5, SAFA - 40);
  sign('SignMarwa', MX, 6.9, MARWA + 5, MARWA + 40);
  sign('SignGreenStart', MX + 6.5, 6.6, G1, G1 + 30);
  sign('SignGreenEnd', MX + 6.5, 6.6, G2, G2 + 30);
  [['الصفا', SAFA + 6], ['المروة', MARWA - 6]].forEach(([n, z]) => { const lb = label(n, { size: 1.6 }); lb.position.set(MX, 8.6, z); scene.add(lb); });
  // جدار المسجد الخارجي البعيد خلف الرواق الثاني
  if (!GL.makkah) { const outerWall = new THREE.Mesh(new THREE.CylinderGeometry(150, 150, 34, 96, 1, true), M.std(0xebe4d4, { side: THREE.BackSide, roughness: .8 })); outerWall.position.y = 17; scene.add(outerWall); }
}

// المسجد الحرام بتخطيطه الحقيقي (haram.glb): صحن المطاف، الرواق العثماني بقبابه، ومبنى توسعة المطاف بطوابقه
function haramReal(scene) {
  const g = AS.instance(GL.haram);
  g.getObjectByName('GateGrand')?.removeFromParent();   // وحدة تُوضع عند كل باب من buildRealCity
  g.traverse(o => {
    if (!o.isMesh) return;
    const n = o.name;
    o.receiveShadow = true;
    o.castShadow = QLEVEL === 'high' && /^(Portico|PorticoDomes|MatafBldg)$/.test(n);
    if (/^(Lamps|MatafInterior|PorticoGold)$/.test(n)) o.castShadow = false;
    const ms = Array.isArray(o.material) ? o.material : [o.material];
    ms.forEach(m => { if (m.name === 'CourtMarble') { FX.marbleFloor(m); m.envMapIntensity = 1; } if (m.name === 'LampGlow' || m.name === 'InteriorLit') m.userData.glow = true;
      if (/^(FacadeBand|MatafBand|OttoBand)$/.test(m.name)) ARC.carve(m, { scale: 1.25, depth: .45, joints: 0 }); if (/^(FacadeMarble|MatafStone|OttoStone)$/.test(m.name)) ARC.carve(m, { depth: 0 }); });
  });
  scene.add(g);
  scene.userData.haram = g;
  return g;
}

// الكعبة والمطاف من kaaba.glb (يحلّ محل الصندوق والزخارف الإجرائية)
function addKaabaGLB(K) {
  const k = AS.instance(GL.kaaba);
  k.position.y = .015;
  k.traverse(o => {
    if (!o.isMesh) return;
    o.castShadow = o.name !== 'Mataf'; o.receiveShadow = true;
    // الكسوة: سواد عميق غير لامع حتى لا تبدو بنية تحت الشمس الدافئة
    const ms = Array.isArray(o.material) ? o.material : [o.material];
    ms.forEach(m => { if (m.name === 'Kiswah') { m.color.setScalar(.55); m.roughness = .92; m.envMapIntensity = .25; } });
  });
  // الميزاب المذهّب أعلى جدار الحِجر: يُوضع بحسب حدود الكسوة نفسها
  k.updateMatrixWorld(true); const b = new THREE.Box3(), q = new THREE.Box3();
  k.traverse(o => { if (o.isMesh && [].concat(o.material).some(m => /keswa|kiswah/i.test(m.name))) b.union(q.setFromObject(o)); });
  if (b.isEmpty()) b.setFromObject(k);
  const mz = ARC.mizab(canvasTex); mz.position.set(b.min.x + .04, b.max.y - .62, (b.min.z + b.max.z) / 2); mz.scale.setScalar(1.15); K.add(k, mz);
  return mz;
}

// منحدر لطيف يرقى به الساعي إلى الصفا والمروة
const HILL_H = 1.25, HILL_L = 13;
function masaY({ SAFA, MARWA }) { const e = (k) => { k = THREE.MathUtils.clamp(k, 0, 1); return k * k * (3 - 2 * k) * HILL_H; }; return (z) => Math.max(e(1 - (SAFA - 2.5 - z) / HILL_L), e(1 - (z - MARWA - 2.5) / HILL_L)); }

function buildHaram(scene, { crowdN = 1400 } = {}) {
  scene.background = null;
  // عصرٌ ذهبي: شمس منخفضة دافئة وظلال طويلة وسماء تتدرج إلى الكهرماني
  skyDome(scene, '#2a62b0', '#f2cb95', 3000, '#83b0de', { sun: [-95, 62, 80], clouds: .7 });
  scene.userData.gloss = { y: 0, k: 1, r: 95, mx: REAL() ? 126 : 95, w: 13.2 };
  scene.fog = new THREE.Fog(0xf1d2a6, 260, 1300);
  useHDR(scene, 'quarry_01_1k.hdr', .42);
  const L = lights(scene, { sun: 3.0, hemi: .42, sky: 0xb9d2ff, ground: 0x9a7a58, sunPos: [-95, 62, 80], size: 78, sunColor: 0xffd6a0 });
  L.d.shadow.camera.far = 400; L.d.shadow.bias = -.0004; L.d.shadow.normalBias = .04;
  crowdN = Math.round(crowdN * QP.crowd);
  const marble = canvasTex(256, 256, (g, w, h) => { g.fillStyle = '#f4f2ee'; g.fillRect(0, 0, w, h); g.strokeStyle = 'rgba(160,160,170,.25)'; for (let i = 0; i < 40; i++) { g.beginPath(); g.moveTo(Math.random() * w, Math.random() * h); g.bezierCurveTo(Math.random() * w, Math.random() * h, Math.random() * w, Math.random() * h, Math.random() * w, Math.random() * h); g.stroke(); } g.strokeStyle = 'rgba(120,120,120,.35)'; g.strokeRect(0, 0, w, h); }, [40, 40]);
  const real = REAL();
  const ground = new THREE.Mesh(new THREE.CircleGeometry(real ? 150 : 400, real ? 96 : 64), FX.marbleFloor(M.std(0xffffff, { roughness: .35 })));
  ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);
  // الكعبة المشرفة
  // في المدينة الحقيقية: المشهد مدوّر بزاوية φ ليصطف المسعى على المحور z، فتُدار الكعبة بالقدر نفسه (أركانها نحو الجهات الأصلية)
  const K = new THREE.Group(); K.rotation.y = -Math.PI / 4 - (real ? real.phi : 0); scene.add(K);
  const W = 12, D = 10, H = 13;
  const mzb = GL.kaaba ? addKaabaGLB(K) : null; if (!mzb) buildKaabaProc(K, W, D, H);
  const world = (local) => K.localToWorld(local.clone());
  K.updateMatrixWorld();
  const P = { stone: world(V3(W / 2 + 1.4, 0, -D / 2 - 1.4)), maqam: world(V3(W / 2 - 3, 0, -D / 2 - 11)), yamani: world(V3(W / 2 + 1, 0, D / 2 + 1)), door: world(V3(W / 2 - 2.4, 0, -D / 2 - 3)),
    iraqi: world(V3(-W / 2 - 1.4, 0, -D / 2 - 1.4)), shami: world(V3(-W / 2 - 1.4, 0, D / 2 + 1.4)), hijr: world(V3(-W / 2 - 5, 0, 0)), mizab: mzb ? world(V3(mzb.position.x - 1.1, 0, mzb.position.z)) : world(V3(-W / 2 - .6, 0, 0)), mizabY: mzb ? mzb.position.y : H,
    multazam: world(V3(W / 2 - 1.1, 0, -D / 2 - 1.3)), kaaba: V3(0, 0, 0),
    hijrW: [world(V3(-W / 2, 0, -D / 2 + 1)), world(V3(-W / 2 - 11, 0, -D / 2 + 1)), world(V3(-W / 2 - 11, 0, D / 2 - 1)), world(V3(-W / 2, 0, D / 2 - 1))] };
  // الأروقة والمآذن والمسعى وزمزم: من مجسمات GLB، وإلا البديل الإجرائي
  // المسعى والعلمان الأخضران (المواقع الحقيقية من OpenStreetMap عند توفرها)
  const MX = real ? 126 : 95, SAFA = real ? 84 : 60, MARWA = real ? -283 : -260;
  const G1 = real ? Math.round(SAFA - (SAFA - MARWA) * .25) : -20, G2 = real ? Math.round(SAFA - (SAFA - MARWA) * .484) : -95;
  // برادات زمزم: على أطراف المطاف تحت الرواق، لا في طريق الطائفين
  let zamzam = V3(40, 0, -25), zamzams = null;
  if (real && GL.haram && GL.haramLayout) {
    const court = GL.haramLayout.court;
    const at = (ang) => { let best = court[0], bd = 9; for (const q of court) { const d = Math.abs(Math.atan2(Math.sin(Math.atan2(q[1], q[0]) - ang), Math.cos(Math.atan2(q[1], q[0]) - ang))); if (d < bd) { bd = d; best = q; } } const r = Math.hypot(best[0], best[1]); return V3(best[0] * (r + 2.6) / r, 0, best[1] * (r + 2.6) / r); };
    zamzams = [-.55, .5, 1.6, 2.6, -2.2, -1.4].map(at);
    zamzam = zamzams[0];
  }
  if (GL.haram_env && GL.masa) haramSurroundGLB(scene, { MX, SAFA, MARWA, G1, G2, zamzam, zamzams, real });
  else haramSurroundProc(scene, marble, { MX, SAFA, MARWA, G1, G2 });
  // الحشود حول الكعبة
  const C = crowd(scene, crowdN, { mixed: true, walk: true, mix: { mi: .30, mt: .20, f: .38, th: .12 } });
  const peeps = Array.from({ length: crowdN }, () => ({ r: 16.8 + Math.random() ** 1.7 * 37, a: Math.random() * Math.PI * 2, v: .08 + Math.random() * .06, s: .92 + Math.random() * .14 }));
  // موضع مجسم المقام الفعلي (الزجاج)، وإلا الموضع الحسابي
  const mq = P.maqam.clone();
  K.updateMatrixWorld(true);
  K.traverse(o => { if (o.isMesh && o.material?.name === 'glass2') new THREE.Box3().setFromObject(o).getCenter(mq); });
  {
    // استبدال المجسم القديم للمقام: تُخفى قطعه الواقعة في موضعه ويوضع المجسم الجديد مواجهاً للكعبة
    const bx = new THREE.Box3(), sz = new THREE.Vector3(), ct = new THREE.Vector3();
    K.traverse(o => { if (!o.isMesh) return; bx.setFromObject(o); bx.getSize(sz); bx.getCenter(ct); if (Math.hypot(ct.x - mq.x, ct.z - mq.z) < 1.3 && Math.max(sz.x, sz.z) < 3.2) o.visible = false; });
    const G = ARC.maqamIbrahim(canvasTex); G.position.set(mq.x, 0, mq.z); G.rotation.y = Math.atan2(mq.x, mq.z); scene.add(G);
  }
  P.maqam.set(mq.x, 0, mq.z);   // المواضع والتسميات تتبع المجسم الظاهر
  const aMq = Math.atan2(-mq.z, mq.x), rMq = Math.hypot(mq.x, mq.z);
  const lblS = [];
  const upd = (dt) => {
    const hero = scene.userData.hero, cl0 = scene.userData.clear; lblS.forEach(l => { l.visible = !cl0 || Math.hypot(l.position.x - cl0.x, l.position.z - cl0.z) > cl0.r; });
    for (let i = 0; i < peeps.length; i++) { const p = peeps[i]; p.a += dt * p.v * 14 / p.r; 
      // ينفرج المسار قليلاً حول مقام إبراهيم فلا يمرّ أحد من خلاله
      const da = Math.abs(Math.atan2(Math.sin(p.a - aMq), Math.cos(p.a - aMq))), d = p.r - rMq, r = Math.abs(d) < 2 && da < .3 ? p.r + (Math.sign(d) * 2 - d) * ease(1 - da / .3) : p.r;
      let x = Math.cos(p.a) * r, z = -Math.sin(p.a) * r;
      if (hero) { const dx = x - hero.x, dz = z - hero.z, d2 = dx * dx + dz * dz; const HR = WHOIS === 'f' ? 2.1 : 1.48; if (d2 < HR * HR) { const d = Math.sqrt(d2) || .01, q = (HR - d) / d; x += dx * q; z += dz * q; } }
      const cm = hero && scene.userData.cam?.position; if (cm) { const ux = cm.x - hero.x, uz = cm.z - hero.z, l2 = ux * ux + uz * uz; if (l2 > 1 && l2 < 90 && cm.y < 6) { const t = Math.min(1.12, ((x - hero.x) * ux + (z - hero.z) * uz) / l2); if (t > .05) { const ex = x - hero.x - ux * t, ez = z - hero.z - uz * t, d = Math.hypot(ex, ez) || .01, R = 1.05 + .75 * t; if (d < R) { const q = (R - d) / d; x += ex * q; z += ez * q; } } } }   // لا يحجب أحد الرؤية بين الكاميرا والشخص
      const cl = scene.userData.clear; if (cl) { const dx = x - cl.x, dz = z - cl.z, d2 = dx * dx + dz * dz; if (d2 < cl.r * cl.r) { const d = Math.sqrt(d2) || .01; x = cl.x + dx / d * cl.r; z = cl.z + dz / d * cl.r; } }   // تفسيح مؤقت حول المعلم عند النظر إليه عن قرب
      C.set(i, x, 0, z, p.a, p.s); }
    C.commit();
  };
  const lbls = [['الحجر الأسود', P.stone, 3.2], ['مقام إبراهيم', P.maqam, 4], ['الركن اليماني', P.yamani, 3.2]];
  lbls.forEach(([n, p, y]) => { const l = label(n, { size: .9 }); l.position.copy(p).setY(y); scene.add(l); lblS.push(l); });
  // مدينة مكة حول الحرم: السطح والواجهات والأبواب والأبراج والجبال
  const city = GL.makkah ? buildCity(scene, { GL, AS, label, canvasTex, arcadeTex, arNum, real, MASA: { MX, SAFA, MARWA }, crowd, plazaN: Math.round(260 * QP.crowd) }) : null;
  return { P: { ...P, MX, SAFA, MARWA, G1, G2, zamzam }, upd: (dt) => { upd(dt); city?.upd?.(dt); }, city };
}

// نخلة: جذع مائل قليلاً وسعف مقوّس (هندسة واحدة تُنسخ)
function palms(scene, spots) {
  const pos = [], idx = [], R = (i) => { const v = Math.sin(i * 91.7) * 43758.5; return v - Math.floor(v); };
  for (let f = 0; f < 22; f++) {
    const a = f * 2.39996, lift = .95 - f / 22 * 1.25, L = 3 + R(f) * .7, N = 7;
    for (let i = 0; i <= N; i++) {
      const u = i / N, r = Math.cos(lift * (1 - u * .4)) * L * u + .1, y = Math.sin(lift) * L * u - 2.1 * u * u, w = .46 * Math.sin(Math.PI * Math.min(1, u * .86 + .12));
      const cx = Math.cos(a) * r, cz = Math.sin(a) * r, sx = -Math.sin(a) * w, sz = Math.cos(a) * w;
      pos.push(cx + sx, y - w * .45, cz + sz, cx, y, cz, cx - sx, y - w * .45, cz - sz);
      if (i < N) { const b = (f * (N + 1) + i) * 3; for (const k of [0, 1]) idx.push(b + k, b + k + 1, b + k + 3, b + k + 1, b + k + 4, b + k + 3); }
    }
  }
  const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); lg.setIndex(idx); lg.computeVertexNormals();
  const tg = new THREE.CylinderGeometry(.16, .25, 1, 9, 10); tg.translate(0, .5, 0);
  const tp = tg.attributes.position; for (let i = 0; i < tp.count; i++) { const k = 1 + (Math.round(tp.getY(i) * 10) % 2) * .14; tp.setX(i, tp.getX(i) * k); tp.setZ(i, tp.getZ(i) * k); } tg.computeVertexNormals();
  const T = new THREE.InstancedMesh(tg, M.std(0x7a6248, { roughness: 1 }), spots.length), V = new THREE.InstancedMesh(lg, M.std(0x4f6b2c, { roughness: .75, side: THREE.DoubleSide }), spots.length);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = V3(0, 1, 0);
  spots.forEach(([x, z], i) => { const h = 5.5 + R(i + 50) * 3, s = .9 + R(i + 9) * .35; q.setFromAxisAngle(up, R(i) * 6.28); T.setMatrixAt(i, m.compose(V3(x, 0, z), q, V3(1, h, 1))); V.setMatrixAt(i, m.compose(V3(x, h, z), q, V3(s, s, s))); });
  T.castShadow = V.castShadow = T.receiveShadow = true; T.frustumCulled = V.frustumCulled = false; scene.add(T, V);
}
// الميقات: ساحة رخام، وواجهة مسجد بأروقة وقباب ومئذنة، ونخيل، وحجاج
function miqatGLB(scene, sand) {
  scene.userData.gloss = { y: .02, k: .7 };
  useHDR(scene, 'quarry_01_1k.hdr', .42);
  sand.material.map = canvasTex(256, 256, (g, w, h) => { g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); for (let i = 0; i < 5000; i++) { g.fillStyle = `rgba(${Math.random() < .5 ? '120,90,50' : '255,245,220'},${Math.random() * .22})`; g.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 2, 1 + Math.random() * 2); } }, [120, 120]);
  sand.material.color.set(0xc9a878); sand.material.roughness = 1;
  const plaza = new THREE.Mesh(new THREE.PlaneGeometry(84, 46), FX.marbleFloor(M.std(0xffffff))); plaza.rotation.x = -Math.PI / 2; plaza.position.set(0, .02, -4); plaza.receiveShadow = true; scene.add(plaza);
  const stone = M.std(0xe6dac2, { roughness: .85 }), W = 6.8, n = 11, Z = -22, D = 26;
  const box = (w, h, d, x, y, z, mt = stone) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mt); b.position.set(x, y, z); b.castShadow = b.receiveShadow = true; scene.add(b); return b; };
  const bb = new THREE.Box3().setFromObject(AS.instance(GL.haram_env, 'ArcadeBay')), H = Math.min(14, bb.max.y - bb.min.y);
  const bays = AS.instancedParts(GL.haram_env, 'ArcadeBay', n); for (let i = 0; i < n; i++) bays.set(i, (i - (n - 1) / 2) * W, 0, Z, 0, 1); bays.commit(); scene.add(bays.group);
  const lamps = AS.instancedParts(GL.haram_env, 'ArcadeLamp', n, { shadows: false }); for (let i = 0; i < n; i++) lamps.set(i, (i - (n - 1) / 2) * W, 0, Z, 0, 1); lamps.commit(); scene.add(lamps.group);
  box(n * W, H * .96, D, 0, H * .48, Z - D / 2 - 5);
  const domeM = M.std(0xdcd3bf, { roughness: .55 }), gold = M.std(0xc9a227, { metalness: 1, roughness: .28 });
  for (const [x, r] of [[-24, 3.4], [-12, 3.4], [0, 6], [12, 3.4], [24, 3.4]]) {
    const y = H * .96, z = Z - D / 2 - 5;
    const dr = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.02, r * 1.05, r * .5, 40), stone); dr.position.set(x, y + r * .25, z);
    const pr = [[r, 0], [r * 1.03, r * .28], [r * .93, r * .6], [r * .66, r * .92], [r * .3, r * 1.14], [.02, r * 1.3]].map(p => new THREE.Vector2(...p));
    const d = new THREE.Mesh(new THREE.LatheGeometry(new THREE.SplineCurve(pr).getPoints(24), 40), domeM); d.material.side = THREE.DoubleSide; d.position.set(x, y + r * .5, z);
    const f = new THREE.Mesh(new THREE.LatheGeometry([[.02, 0], [.3, .3], [.06, .6], [.2, .85], [.04, 1.1], [.01, 2]].map(p => new THREE.Vector2(...p)), 12), gold); f.position.set(x, y + r * 1.78, z);
    for (const o of [dr, d, f]) { o.castShadow = o.receiveShadow = true; scene.add(o); }
  }
  for (const x of [-n * W / 2 - 3, n * W / 2 + 3]) scene.add(AS.place(GL.haram_env, 'Minaret', x, 0, Z - 6, 0, .62));
  const sp = []; for (let i = 0; i < 9; i++) sp.push([-44, -24 + i * 6], [44, -24 + i * 6]);
  for (let i = 0; i < 26; i++) { const a = i * 2.4, r = 62 + (i * 37 % 60); sp.push([Math.cos(a) * r, Math.sin(a) * r]); }
  palms(scene, sp);
  const lb = label('ميقات ذي الحليفة (أبيار علي)', { size: 2.2 }); lb.position.set(0, H + 13, Z); scene.add(lb);
  const N = Math.round(70 * QP.crowd), C = crowd(scene, N, { mixed: true });
  for (let i = 0; i < N; i++) { let x, z; do { x = (Math.random() - .5) * 74; z = -17 + Math.random() * 32; } while (Math.hypot(x, z) < 6); C.set(i, x, .02, z, Math.random() * 6.28, .93 + Math.random() * .12); }
  C.commit();
}

function buildMiqat(scene) {
  skyDome(scene, '#3f7cc4', '#ecd6b0', 3000, '#93bbe2', { sun: [-55, 48, 45] }); GL.haram_env || clouds(scene, 10, 600, 160);
  scene.fog = new THREE.Fog(0xf2dfba, 80, 500);
  lights(scene, { sun: 3, hemi: .5, sunPos: [-55, 48, 45], size: 60, sunColor: 0xffe2b8 });
  const g = new THREE.Mesh(new THREE.PlaneGeometry(600, 600), M.std(0xd9c39b)); g.rotation.x = -Math.PI / 2; g.receiveShadow = true; scene.add(g);
  if (GL.haram_env) return miqatGLB(scene, g);
  const plaza = new THREE.Mesh(new THREE.PlaneGeometry(60, 40), M.std(0xf1ece3)); plaza.rotation.x = -Math.PI / 2; plaza.position.set(0, .01, -12); scene.add(plaza);
  const mq = new THREE.Mesh(new THREE.BoxGeometry(40, 10, 18), M.std(0xf4efe6)); mq.position.set(0, 5, -28); mq.castShadow = true; scene.add(mq);
  for (const x of [-12, 0, 12]) { const d = new THREE.Mesh(new THREE.SphereGeometry(4, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), M.std(0xeae2d2)); d.position.set(x, 10, -28); scene.add(d); }
  const mn = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.8, 40, 10), M.std(0xf3ede0)); mn.position.set(22, 20, -22); scene.add(mn);
  const lb = label('ميقات ذي الحليفة (أبيار علي)', { size: 2.2 }); lb.position.set(0, 15, -28); scene.add(lb);
  for (let i = 0; i < 30; i++) { const p = new THREE.Mesh(new THREE.ConeGeometry(.7, 6, 6), M.std(0x2f6d3a)); const tr = new THREE.Mesh(new THREE.CylinderGeometry(.2, .3, 3), M.std(0x6b4e2e)); const a = Math.random() * Math.PI * 2, r = 35 + Math.random() * 60; p.position.set(Math.cos(a) * r, 5, Math.sin(a) * r); tr.position.set(p.position.x, 1.5, p.position.z); scene.add(p, tr); }
}

// خريطة المشاعر (1 وحدة = 10 أمتار)
// خريطة المنطقة الحقيقية: تضاريس وصورة قمر صناعي (1 وحدة = 12 م) مدوّرة ليكون الحرم في الأصل وعرفات على المحور x
function buildMashaerReal(scene, { night = false } = {}) {
  const R = MREAL().region, Pt = R.pts, h = Pt.haram, a = Pt.arafat;
  skyDome(scene, night ? '#070b1c' : '#6aa3dc', night ? '#1c2440' : '#f0dcb4', 5000);
  useHDR(scene, night ? 'moonless_golf_1k.hdr' : 'quarry_01_1k.hdr', night ? .3 : .45);
  scene.fog = new THREE.Fog(night ? 0x0c1226 : 0xead7b4, 900, 4200);
  lights(scene, { sun: night ? 1.1 : 2.4, sunColor: night ? 0x9fb8ff : 0xfff2dd, hemi: night ? 1.5 : .7, shadow: false, sky: night ? 0x334466 : 0xbfd8ff, sunPos: [300, 500, 200] });
  if (night) { const st = new THREE.BufferGeometry(); const pts = []; for (let i = 0; i < 1500; i++) { const an = Math.random() * Math.PI * 2, e = Math.random() * 1.4; pts.push(Math.cos(an) * 4000 * Math.cos(e), 4000 * Math.sin(e), Math.sin(an) * 4000 * Math.cos(e)); } st.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)); scene.add(new THREE.Points(st, new THREE.PointsMaterial({ color: 0xc8d4ff, size: 1.6, sizeAttenuation: false, fog: false }))); }
  scene.userData.far = 9000;
  const al = Math.atan2(a[1] - h[1], a[0] - h[0]), ca = Math.cos(al), sa = Math.sin(al);
  const T = ([x, z]) => { const dx = x - h[0], dz = z - h[1]; return [dx * ca + dz * sa, -dx * sa + dz * ca]; };
  const g = new THREE.Group(); g.rotation.y = al; g.position.set(-(h[0] * ca + h[1] * sa), 0, -(-h[0] * sa + h[1] * ca)); scene.add(g);
  const terr = AS.place(GL.mashaer_real, 'TerrainRegion', 0, 0, 0, 0, 1, { shadows: false }); terr.traverse(o => { if (o.isMesh) o.frustumCulled = false; }); g.add(terr);
  if (night) terr.traverse(o => { if (o.isMesh) { o.material = o.material.clone(); o.material.color.setRGB(.32, .34, .45); } });
  const Hg = heightGrid(R.grid, R.grid.nx, R.grid.nz, R.halfX, R.halfZ);
  const H = (x, z) => { const rx = x * ca - z * sa + h[0], rz = x * sa + z * ca + h[1]; return Hg(rx, rz); };
  const pos = Object.fromEntries(Object.entries(Pt).map(([k, v]) => [k, T(v)]));
  const nam = T([a[0] - 1839 / R.scale, a[1] + 201 / R.scale]);
  // المسار عبر الوادي: الحرم ← الجمرات ← منى ← مزدلفة ← عرفات
  const mid = (p, q, t = .5) => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
  const seq = [pos.haram, mid(pos.haram, pos.jamarat), pos.jamarat, pos.mina, mid(pos.mina, pos.muzdalifah), pos.muzdalifah, mid(pos.muzdalifah, pos.arafat), pos.arafat];
  const curve = new THREE.CatmullRomCurve3(seq.map(([x, z]) => V3(x, 0, z)));
  const N = 400, samp = curve.getSpacedPoints(N);
  const u = {}; for (const k of ['haram', 'jamarat', 'mina', 'muzdalifah', 'arafat']) { let bi = 0, bd = 1e9; samp.forEach((p, i) => { const d = (p.x - pos[k][0]) ** 2 + (p.z - pos[k][1]) ** 2; if (d < bd) { bd = d; bi = i; } }); u[k] = bi / N; }
  const roadC = new THREE.CatmullRomCurve3(samp.map(p => V3(p.x, H(p.x, p.z) + 1.4, p.z)));
  scene.add(new THREE.Mesh(new THREE.TubeGeometry(roadC, 600, 2.4, 5, false), new THREE.MeshBasicMaterial({ color: night ? 0xffd27a : 0xe2bd52, fog: false })));
  // الحرم والكعبة
  const hy = H(0, 0);
  const haram = new THREE.Mesh(new THREE.CylinderGeometry(16, 16, 2.5, 32), M.lam(0xf6f2ea)); haram.position.y = hy + 1.25; scene.add(haram);
  const kb = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.6, 2.6), M.lam(0x111111)); kb.position.y = hy + 3.6; kb.rotation.y = Math.PI / 4; scene.add(kb);
  // خيام منى الحقيقية مصغّرة، ومخيمات عرفات
  if (GL.mashaer) {
    const tp = R.tents.map(T);
    const t1 = AS.instancedParts(GL.mashaer, 'MinaTent', tp.length, { shadows: false }); tp.forEach(([x, z], i) => t1.set(i, x, H(x, z), z, al, .3)); t1.commit(); scene.add(t1.group);
    const ap = []; for (let i = 0; i < 900; i++) { const an = Math.random() * Math.PI * 2, r = 25 + Math.sqrt(Math.random()) * 110; const x = pos.arafat[0] - 60 + Math.cos(an) * r * 1.4, z = pos.arafat[1] + Math.sin(an) * r * .8; ap.push([x, z]); }
    const t2 = AS.instancedParts(GL.mashaer, 'ArafatTent', ap.length, { shadows: false }); ap.forEach(([x, z], i) => t2.set(i, x, H(x, z), z, al, .3)); t2.commit(); scene.add(t2.group);
  }
  const jam = new THREE.Mesh(new THREE.BoxGeometry(34, 3, 6), M.lam(0xe4ddcf)); jam.position.set(pos.jamarat[0], H(...pos.jamarat) + 1.5, pos.jamarat[1]); jam.rotation.y = -.5; scene.add(jam);
  const nm = new THREE.Mesh(new THREE.BoxGeometry(14, 4, 10), M.lam(0xefe8da)); nm.position.set(nam[0], H(...nam) + 2, nam[1]); scene.add(nm);
  const pillar = new THREE.Mesh(new THREE.BoxGeometry(.9, 7, .9), M.lam(0xffffff)); pillar.position.set(pos.arafat[0], H(...pos.arafat) + 6, pos.arafat[1]); scene.add(pillar);
  const mash = new THREE.Mesh(new THREE.BoxGeometry(10, 4, 7), M.lam(0xefe8da)); mash.position.set(pos.muzdalifah[0], H(...pos.muzdalifah) + 2, pos.muzdalifah[1]); scene.add(mash);
  const L = [['المسجد الحرام', pos.haram, 34], ['الجمرات', pos.jamarat, 30], ['منى', pos.mina, 42], ['مزدلفة (المشعر الحرام)', pos.muzdalifah, 38], ['جبل الرحمة — عرفات', pos.arafat, 44], ['مسجد نمرة', nam, 30]];
  L.forEach(([n, [x, z], y]) => { const s_ = label(n, { size: 9 }); s_.position.set(x, H(x, z) + y, z); scene.add(s_); });
  const beacon = new THREE.Mesh(new THREE.SphereGeometry(6, 16, 12), new THREE.MeshBasicMaterial({ color: 0xffd34d })); scene.add(beacon);
  beacon.add(new THREE.PointLight(0xffd34d, 4000, 300, 2));
  const NP = 6000, arr = new Float32Array(NP * 3), pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(arr, 3));
  scene.add(new THREE.Points(pg, new THREE.PointsMaterial({ color: 0xffffff, size: 2.2 })));
  const placeCrowd = (cx, cz, rx, rz) => { for (let i = 0; i < NP; i++) { const an = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()); const x = cx + Math.cos(an) * r * rx, z = cz + Math.sin(an) * r * rz; arr[i * 3] = x; arr[i * 3 + 1] = H(x, z) + 1.2; arr[i * 3 + 2] = z; } pg.attributes.position.needsUpdate = true; };
  const crowdAt = { mina: [...pos.mina, 70, 40], arafat: [pos.arafat[0] - 60, pos.arafat[1], 150, 90], muzdalifah: [...pos.muzdalifah, 70, 45], jamarat: [...pos.jamarat, 40, 18] };
  return { curve, H, beacon, placeCrowd, route: seq, u, pos, crowdAt };
}

function buildMashaer(scene, { night = false } = {}) {
  skyDome(scene, night ? '#070b1c' : '#6aa3dc', night ? '#1c2440' : '#f0dcb4', 5000);
  useHDR(scene, night ? 'moonless_golf_1k.hdr' : 'quarry_01_1k.hdr', night ? .3 : .45);
  scene.fog = new THREE.Fog(night ? 0x0c1226 : 0xead7b4, 600, 3200);
  lights(scene, { sun: night ? 1.1 : 2.4, sunColor: night ? 0x9fb8ff : 0xfff2dd, hemi: night ? 1.5 : .7, shadow: false, sky: night ? 0x334466 : 0xbfd8ff, sunPos: [300, 500, 200] });
  if (night) { const st = new THREE.BufferGeometry(); const pts = []; for (let i = 0; i < 1500; i++) { const a = Math.random() * Math.PI * 2, e = Math.random() * 1.4; pts.push(Math.cos(a) * 4000 * Math.cos(e), 4000 * Math.sin(e) + 200, Math.sin(a) * 4000 * Math.cos(e)); } st.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)); scene.add(new THREE.Points(st, new THREE.PointsMaterial({ color: 0xffffff, size: 6, fog: false }))); }
  const route = [V3(0, 0, 0), V3(380, 0, -30), V3(460, 0, -20), V3(720, 0, 40), V3(820, 0, 70), V3(1050, 0, 100), V3(1450, 0, 140)];
  const curve = new THREE.CatmullRomCurve3(route);
  const samples = curve.getSpacedPoints(200);
  const distToRoute = (x, z) => { let d = 1e9; for (const p of samples) d = Math.min(d, (p.x - x) ** 2 + (p.z - z) ** 2); return Math.sqrt(d); };
  const noise = (x, z) => Math.sin(x * .011) * Math.cos(z * .013) + Math.sin(x * .027 + 1.3) * Math.sin(z * .021) * .6 + Math.sin(x * .061) * Math.cos(z * .057) * .25;
  const H = (x, z) => { const d = distToRoute(x, z); const m = THREE.MathUtils.smoothstep(d, 90, 320); let h = Math.max(0, noise(x, z) + 1) * 55 * m; const jr = Math.hypot(x - 1500, z - 60); if (jr < 40) h = Math.max(h, (1 - jr / 40) * 7); return h; };
  const geo = new THREE.PlaneGeometry(2400, 1400, 160, 96); geo.rotateX(-Math.PI / 2); geo.translate(700, 0, 60);
  const pos = geo.attributes.position, cols = [];
  const c1 = new THREE.Color(0xcdb38a), c2 = new THREE.Color(0x8a6e4f), c3 = new THREE.Color(0x5e4b39);
  for (let i = 0; i < pos.count; i++) { const x = pos.getX(i), z = pos.getZ(i), h = H(x, z); pos.setY(i, h); const c = h < 4 ? c1 : h < 40 ? c1.clone().lerp(c2, (h - 4) / 36) : c2.clone().lerp(c3, Math.min(1, (h - 40) / 40)); cols.push(c.r, c.g, c.b); }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3)); geo.computeVertexNormals();
  const terrain = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true })); scene.add(terrain);
  const road = new THREE.Mesh(new THREE.TubeGeometry(curve, 200, 3, 4, false), M.lam(0x555555)); road.scale.y = .2; road.position.y = .5; scene.add(road);
  // الحرم
  const haram = new THREE.Mesh(new THREE.CylinderGeometry(14, 14, 3, 32), M.lam(0xf3efe7)); haram.position.y = 1.5; scene.add(haram);
  const kb = new THREE.Mesh(new THREE.BoxGeometry(2.5, 2.5, 2.5), M.lam(0x111111)); kb.position.y = 4; kb.rotation.y = Math.PI / 4; scene.add(kb);
  // خيام منى وعرفات
  const tents = (cx, cz, w, d, n, color) => {
    if (GL.mashaer) {  // خيام حقيقية مصغّرة على الخريطة
      const t = AS.instancedParts(GL.mashaer, color === 0xffffff ? 'MinaTent' : 'ArafatTent', n, { shadows: false });
      const cols = Math.ceil(Math.sqrt(n * w / d));
      for (let i = 0; i < n; i++) { const x = cx - w / 2 + (i % cols) / cols * w, z = cz - d / 2 + Math.floor(i / cols) / Math.ceil(n / cols) * d; t.set(i, x, H(x, z), z, 0, .4); }
      t.commit(); scene.add(t.group); return;
    }
    const tm = new THREE.InstancedMesh(new THREE.ConeGeometry(2.2, 2.6, 4), M.lam(color), n), mm = new THREE.Matrix4();
    const cols = Math.ceil(Math.sqrt(n * w / d));
    for (let i = 0; i < n; i++) { const x = cx - w / 2 + (i % cols) / cols * w, z = cz - d / 2 + Math.floor(i / cols) / Math.ceil(n / cols) * d; mm.makeTranslation(x, H(x, z) + 1.3, z); tm.setMatrixAt(i, mm); }
    scene.add(tm);
  };
  tents(590, 10, 260, 110, 2600, 0xffffff);
  tents(1430, 120, 220, 160, 2000, 0xf2f2ea);
  // الجمرات
  const jam = new THREE.Mesh(new THREE.BoxGeometry(60, 4, 10), M.lam(0xd9d2c4)); jam.position.set(420, 2, -26); jam.rotation.y = -.08; scene.add(jam);
  // مسجد نمرة وجبل الرحمة
  const nm = new THREE.Mesh(new THREE.BoxGeometry(34, 6, 20), M.lam(0xefe8da)); nm.position.set(1330, H(1330, 150) + 3, 150); scene.add(nm);
  const pillar = new THREE.Mesh(new THREE.BoxGeometry(.8, 8, .8), M.lam(0xffffff)); pillar.position.set(1500, H(1500, 60) + 4, 60); scene.add(pillar);
  const mash = new THREE.Mesh(new THREE.BoxGeometry(20, 5, 14), M.lam(0xefe8da)); mash.position.set(880, 2.5, 78); scene.add(mash);
  const L = [['المسجد الحرام', 0, 0, 30], ['الجمرات', 420, -26, 28], ['منى', 590, 10, 40], ['مزدلفة (المشعر الحرام)', 900, 80, 36], ['عرفات', 1430, 120, 44], ['جبل الرحمة', 1500, 60, 30], ['مسجد نمرة', 1330, 150, 26]];
  L.forEach(([n, x, z, y]) => { const s = label(n, { size: 9 }); s.position.set(x, H(x, z) + y, z); scene.add(s); });
  // مؤشّر الحجيج المتحرك
  const beacon = new THREE.Mesh(new THREE.SphereGeometry(6, 16, 12), new THREE.MeshBasicMaterial({ color: 0xffd34d })); scene.add(beacon);
  const glow = new THREE.PointLight(0xffd34d, 4000, 300, 2); beacon.add(glow);
  const pts = new THREE.BufferGeometry(); const N = 6000, arr = new Float32Array(N * 3); pts.setAttribute('position', new THREE.BufferAttribute(arr, 3));
  const pilgrims = new THREE.Points(pts, new THREE.PointsMaterial({ color: 0xffffff, size: 2.2 })); scene.add(pilgrims);
  const placeCrowd = (cx, cz, rx, rz) => { for (let i = 0; i < N; i++) { const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()); const x = cx + Math.cos(a) * r * rx, z = cz + Math.sin(a) * r * rz; arr[i * 3] = x; arr[i * 3 + 1] = H(x, z) + 1.2; arr[i * 3 + 2] = z; } pts.attributes.position.needsUpdate = true; };
  return { curve, H, beacon, placeCrowd, route };
}

// الجمرات (محطة تفصيلية بمقياس حقيقي)
function buildJamarat(scene) {
  if (GL.mashaer) return buildJamaratGLB(scene);
  skyDome(scene, '#3f7cc4', '#ecd6b0', 3000, '#93bbe2', { sun: [70, 70, 45] });
  scene.fog = new THREE.Fog(0xf0e0c0, 120, 600);
  lights(scene, { sun: 2, sunPos: [40, 80, 30], size: 70 });
  const g = new THREE.Mesh(new THREE.PlaneGeometry(500, 300), M.std(0xcfc6b5)); g.rotation.x = -Math.PI / 2; g.receiveShadow = true; scene.add(g);
  const deck = new THREE.Mesh(new THREE.BoxGeometry(420, .6, 70), M.std(0xe6e0d4, { roughness: .6 })); deck.position.y = .3; deck.receiveShadow = true; scene.add(deck);
  const roof = new THREE.Mesh(new THREE.BoxGeometry(420, 1, 70), M.std(0xf2eee6)); roof.position.y = 12; scene.add(roof);
  const posts = new THREE.InstancedMesh(new THREE.CylinderGeometry(.7, .7, 11.4), M.std(0xe0d8c8), 40), mm = new THREE.Matrix4();
  for (let i = 0; i < 20; i++) for (const s of [-1, 1]) { mm.makeTranslation(-200 + i * 21, 6.3, s * 30); posts.setMatrixAt(i * 2 + (s > 0), mm); }
  scene.add(posts);
  const J = [['الجمرة الصغرى', -130], ['الجمرة الوسطى', 0], ['جمرة العقبة (الكبرى)', 150]];
  const pits = J.map(([n, x]) => {
    const basin = new THREE.Mesh(new THREE.CylinderGeometry(9, 11, 1.4, 6, 1, true), M.std(0xbfb6a2, { side: THREE.DoubleSide })); basin.scale.z = .45; basin.position.set(x, 1.3, 0); scene.add(basin);
    const wall = new THREE.Mesh(new THREE.BoxGeometry(26, 8, 2.4), M.std(0xd7cfbf, { roughness: .7 })); wall.position.set(x, 4.6, 0); wall.castShadow = true; scene.add(wall);
    const l = label(n, { size: 2.2 }); l.position.set(x, 10, 0); scene.add(l);
    return V3(x, 0, 0);
  });
  const C = crowd(scene, 900, { mixed: true, walk: true, mix: { mi: .5, f: .35, th: .15 } });
  const ppl = Array.from({ length: 900 }, (_, i) => ({ x: -200 + Math.random() * 400, z: (Math.random() < .5 ? -1 : 1) * (6 + Math.random() * 22), v: .85 + Math.random() * .5 }));
  const upd = (dt) => { ppl.forEach((p, i) => { p.x += p.v * dt; if (p.x > 210) p.x = -210; C.set(i, p.x, .6, p.z, -Math.PI / 2); }); C.commit(); };
  return { pits, upd };
}

function buildArafat(scene, { dusk = false } = {}) {
  if (GL.mashaer) return buildArafatGLB(scene, { dusk });
  skyDome(scene, dusk ? '#33407a' : '#3f7cc4', dusk ? '#f0a35e' : '#ecd6b0', 3000, dusk ? '#8d6f8f' : '#93bbe2', { sun: dusk ? [-200, 45, 0] : [105, 90, 60], glow: dusk ? 0xff9a50 : 0xffd9a0 });
  scene.fog = new THREE.Fog(dusk ? 0xd29060 : 0xf0dcb8, 100, 700);
  lights(scene, { sun: dusk ? 1 : 2.2, sunPos: dusk ? [-200, 30, 0] : [40, 120, 30], size: 60 });
  const geo = new THREE.PlaneGeometry(800, 800, 100, 100); geo.rotateX(-Math.PI / 2);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), r = Math.hypot(x - 60, z + 60); p.setY(i, Math.max(0, (1 - r / 70)) ** 1.4 * 55 + (Math.hypot(x, z) > 300 ? (Math.hypot(x, z) - 300) * .3 : 0)); }
  geo.computeVertexNormals();
  const t = new THREE.Mesh(geo, M.std(0xb99c74, { roughness: 1 })); t.receiveShadow = true; scene.add(t);
  const pillar = new THREE.Mesh(new THREE.BoxGeometry(1.6, 8, 1.6), M.std(0xffffff)); pillar.position.set(60, 59, -60); scene.add(pillar);
  const lj = label('جبل الرحمة', { size: 3 }); lj.position.set(60, 70, -60); scene.add(lj);
  const tm = new THREE.InstancedMesh(new THREE.BoxGeometry(6, 3.2, 6), M.std(0xfafafa), 600), mm = new THREE.Matrix4();
  for (let i = 0; i < 600; i++) { const x = -260 + (i % 30) * 14, z = 20 + Math.floor(i / 30) * 12; mm.makeTranslation(x, 1.6, z); tm.setMatrixAt(i, mm); }
  scene.add(tm);
  const C = crowd(scene, 1500, { mixed: false });
  for (let i = 0; i < 1500; i++) { const a = Math.random() * Math.PI * 2, r = 20 + Math.random() * 180; const x = Math.cos(a) * r - 40, z = Math.sin(a) * r * .6 - 10; C.set(i, x, 0, z, Math.random() * 6); }
  C.commit();
  const nm = new THREE.Mesh(new THREE.BoxGeometry(80, 12, 40), M.std(0xeee6d6)); nm.position.set(-200, 6, -120); scene.add(nm);
  for (const x of [-235, -165]) { const m = new THREE.Mesh(new THREE.CylinderGeometry(2, 2.4, 60, 10), M.std(0xf2ece0)); m.position.set(x, 30, -140); scene.add(m); }
  const ln = label('مسجد نمرة', { size: 3 }); ln.position.set(-200, 22, -120); scene.add(ln);
}

function buildMuzdalifah(scene) {
  if (GL.mashaer) return buildMuzdalifahGLB(scene);
  skyDome(scene, '#060914', '#151b33');
  scene.fog = new THREE.Fog(0x0b1020, 80, 500);
  lights(scene, { sun: .5, hemi: .6, sky: 0x5a6a98, ground: 0x1a1410, sunPos: [-30, 60, 20], size: 50 });
  const g = new THREE.Mesh(new THREE.PlaneGeometry(800, 800), M.std(0x6e5c45, { roughness: 1 })); g.rotation.x = -Math.PI / 2; g.receiveShadow = true; scene.add(g);
  const st = new THREE.BufferGeometry(), pts = []; for (let i = 0; i < 1200; i++) { const a = Math.random() * Math.PI * 2, e = .05 + Math.random() * 1.4; pts.push(Math.cos(a) * 900 * Math.cos(e), 900 * Math.sin(e), Math.sin(a) * 900 * Math.cos(e)); }
  st.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)); scene.add(new THREE.Points(st, new THREE.PointsMaterial({ color: 0xc8d4ff, size: 1.6, sizeAttenuation: false, fog: false })));
  const moon = new THREE.Mesh(new THREE.SphereGeometry(14, 20, 14), new THREE.MeshBasicMaterial({ color: 0xfff6dd, fog: false })); moon.position.set(-300, 260, -500); scene.add(moon);
  for (let i = 0; i < 40; i++) { const l = new THREE.Mesh(new THREE.CylinderGeometry(.2, .2, 12), M.std(0x888888)); const x = (i % 8) * 40 - 140, z = Math.floor(i / 8) * 40 - 80; l.position.set(x, 6, z); scene.add(l); const b = new THREE.PointLight(0xffd9a0, 120, 45, 2); b.position.set(x, 12, z); if (i % 3 === 0) scene.add(b); const bulb = new THREE.Mesh(new THREE.SphereGeometry(.5), new THREE.MeshBasicMaterial({ color: 0xffe2b0 })); bulb.position.set(x, 12, z); scene.add(bulb); }
  const C = crowd(scene, 1200, { mixed: false });
  for (let i = 0; i < 1200; i++) { const x = (Math.random() - .5) * 320, z = (Math.random() - .5) * 220; C.set(i, x, -.5, z, Math.random() * 6, .8); }
  C.commit();
  const mash = new THREE.Mesh(new THREE.BoxGeometry(50, 10, 30), M.std(0xe9e2d2, { emissive: 0x332a18 })); mash.position.set(0, 5, -160); scene.add(mash);
  const lb = label('المشعر الحرام', { size: 3 }); lb.position.set(0, 18, -160); scene.add(lb);
}

function buildMina(scene) {
  if (GL.mashaer) return buildMinaGLB(scene);
  skyDome(scene, '#3f7cc4', '#ecd6b0', 3000, '#93bbe2', { sun: [95, 75, 55] });
  scene.fog = new THREE.Fog(0xf0e0c0, 120, 700);
  lights(scene, { sun: 2, sunPos: [40, 90, 30], size: 60 });
  const g = new THREE.Mesh(new THREE.PlaneGeometry(900, 900), M.std(0xcbb894)); g.rotation.x = -Math.PI / 2; g.receiveShadow = true; scene.add(g);
  const tm = new THREE.InstancedMesh(new THREE.ConeGeometry(5.4, 5, 4), M.std(0xffffff, { roughness: .9 }), 900), mm = new THREE.Matrix4(), q = new THREE.Quaternion().setFromAxisAngle(V3(0, 1, 0), Math.PI / 4);
  const base = new THREE.InstancedMesh(new THREE.BoxGeometry(7.6, 3, 7.6), M.std(0xf4f4f0), 900);
  for (let i = 0; i < 900; i++) { const x = -270 + (i % 30) * 18 + (Math.floor(i / 30) % 6 === 0 ? 6 : 0), z = -270 + Math.floor(i / 30) * 18; if (Math.abs(z) < 10) continue; mm.compose(V3(x, 5.5, z), q, V3(1, 1, 1)); tm.setMatrixAt(i, mm); mm.makeTranslation(x, 1.5, z); base.setMatrixAt(i, mm); }
  scene.add(base, tm);
  for (let i = 0; i < 2; i++) { const h = new THREE.Mesh(new THREE.ConeGeometry(120, 90, 7), M.std(0x8a6f52, { roughness: 1 })); h.position.set(i ? 380 : -380, 45, 0); scene.add(h); }
  const C = crowd(scene, 600, { mixed: true, walk: true, mix: { mi: .55, f: .38, th: .07 } });
  const ppl = Array.from({ length: 600 }, () => ({ x: -250 + Math.random() * 500, z: (Math.random() - .5) * 14, v: (Math.random() < .5 ? -1 : 1) * (.85 + Math.random() * .5) }));
  const upd = (dt) => { ppl.forEach((p, i) => { p.x += p.v * dt; if (p.x > 260) p.x = -260; if (p.x < -260) p.x = 260; C.set(i, p.x, 0, p.z, p.v > 0 ? -Math.PI / 2 : Math.PI / 2); }); C.commit(); };
  const lb = label('منى — مدينة الخيام', { size: 4 }); lb.position.set(0, 26, -40); scene.add(lb);
  return { upd };
}


// ---------------------------------------------------------------------
//  المشاعر من mashaer.glb (خيام، جبل الرحمة، مسجد نمرة، المشعر الحرام، أبراج الإنارة، الجمرات)
// ---------------------------------------------------------------------
// ---------- المشاعر الحقيقية: تضاريس وصور قمر صناعي وخيام منى من OpenStreetMap ----------
function heightGrid(g, nx = g.n, nz = g.n, hx = g.half, hz = g.half) {
  const bin = atob(g.d), a = new Int16Array(bin.length / 2);
  for (let i = 0; i < a.length; i++) { const v = bin.charCodeAt(2 * i) | (bin.charCodeAt(2 * i + 1) << 8); a[i] = v > 32767 ? v - 65536 : v; }
  return (x, z) => {
    let u = (x + hx) / (2 * hx) * (nx - 1), v = (z + hz) / (2 * hz) * (nz - 1);
    u = Math.min(Math.max(u, 0), nx - 1.001); v = Math.min(Math.max(v, 0), nz - 1.001);
    const i = Math.floor(v), j = Math.floor(u), fu = u - j, fv = v - i;
    const q = (r, c) => a[r * nx + c] / 10;
    return q(i, j) * (1 - fu) * (1 - fv) + q(i, j + 1) * fu * (1 - fv) + q(i + 1, j) * (1 - fu) * fv + q(i + 1, j + 1) * fu * fv;
  };
}
/** يستبدل الأرض المسطحة بتضاريس المحطة الحقيقية؛ أصل المشهد عند مركز المحطة على منسوب الأرض */
function realStage(scene, key, names) {
  const R = MREAL(); if (!R) return null;
  const J = R[key], [cx, cz, ch] = J.center;
  scene.children.filter(o => o.userData.ground).forEach(o => scene.remove(o));
  const g = new THREE.Group(); g.position.set(-cx, -ch - .25, -cz); scene.add(g);
  for (const n of names) { if (!GL.mashaer_real.scene.getObjectByName(n)) continue; const o = AS.place(GL.mashaer_real, n, 0, 0, 0, 0, 1, { shadows: false }); o.traverse(m => { if (m.isMesh) { if (/^Ground/.test(m.material.name)) FX.gravel(m.material); else if (m.material.name === 'TentFabric') { m.material.color.setScalar(.72); m.castShadow = QP.shadow > 0; } m.receiveShadow = true; m.frustumCulled = !/^Terrain/.test(m.name); } }); g.add(o); }
  const Hg = heightGrid(J.grid);
  const H = (x, z) => Hg(x + cx, z + cz) - ch;
  if (scene.fog) { scene.fog.near = Math.max(scene.fog.near, 260); scene.fog.far = Math.max(scene.fog.far, 2400); }
  scene.userData.far = 9000;
  return { J, H, group: g };
}

function groundMesh(name, size, repeat, seg = 60, hfn = null) {
  const g = new THREE.PlaneGeometry(size, size, seg, seg); g.rotateX(-Math.PI / 2);
  if (hfn) { const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, hfn(p.getX(i), p.getZ(i))); g.computeVertexNormals(); }
  const m = new THREE.Mesh(g, AS.materialOf(GL.mashaer, name, repeat) || M.std(0xd9c39b)); FX.gravel(m.material); m.receiveShadow = true; m.userData.ground = true; return m;
}
function minaretsAt(scene, pts, sc = .55, y = 0) {
  if (!GL.haram_env) return;
  const mn = AS.instancedParts(GL.haram_env, 'Minaret', pts.length);
  pts.forEach(([x, z], i) => mn.set(i, x, y, z, 0, sc)); mn.commit(); scene.add(mn.group);
}
function signAt(scene, name, x, z, vx, vz, y = 3.2) { const o = AS.place(GL.mashaer, name, x, y, z, 0, 1); faceTo(o, vx, vz); scene.add(o); return o; }

function buildArafatGLB(scene, { dusk = false } = {}) {
  skyDome(scene, dusk ? '#33407a' : '#3f7cc4', dusk ? '#f0a35e' : '#ecd6b0', 3000, dusk ? '#8d6f8f' : '#93bbe2', { sun: dusk ? [-200, 45, 0] : [105, 90, 60], glow: dusk ? 0xff9a50 : 0xffd9a0 });
  scene.fog = new THREE.Fog(dusk ? 0xd29060 : 0xf0dcb8, 160, 900);
  lights(scene, { sun: dusk ? 1.8 : 2.6, hemi: dusk ? .45 : .28, sunPos: dusk ? [-200, 45, 0] : [105, 90, 60], size: 90, sunColor: dusk ? 0xffa766 : 0xffe6c0 });
  useHDR(scene, 'quarry_01_1k.hdr', dusk ? .3 : .55);
  const H = (x, z) => Math.hypot(x, z) > 330 ? (Math.hypot(x, z) - 330) * .35 : Math.sin(x * .02) * Math.cos(z * .025) * .4;
  scene.add(groundMesh('GroundSand', 900, 120, 70, H));
  const rs = realStage(scene, 'arafat', ['TerrainArafat', 'BldArafat']);
  const jr = AS.place(GL.mashaer, 'JabalRahmah', 60, rs ? rs.J.rahmah[2] - rs.J.center[2] - .4 : 0, -60, .3); jr.traverse(o => { if (o.isMesh && o.material.name === 'Granite') ARC.rockFace(o.material); }); scene.add(jr);
  
  const lj = label('جبل الرحمة', { size: 3 }); lj.position.set(60, 44 + (rs ? rs.J.rahmah[2] - rs.J.center[2] : 0), -60); scene.add(lj);
  // مخيمات عرفات
  const pts = [];
  for (let x = -300; x <= 160; x += 15) for (let z = 30; z <= 230; z += 24) if (Math.hypot(x - 60, z + 60) > 80 && !(x > -40 && x < 25 && z < 70)) pts.push([x, z]);
  const tents = AS.instancedParts(GL.mashaer, 'ArafatTent', pts.length);
  const Ha = rs ? rs.H : () => 0;
  pts.forEach(([x, z], i) => tents.set(i, x, Ha(x, z), z, 0, 1)); tents.commit(); scene.add(tents.group);
  // أعمدة الرذاذ على الطرق
  const mp = []; for (let x = -280; x <= 160; x += 32) for (const z of [18, 120]) mp.push([x, z]);
  const mist = AS.instancedParts(GL.mashaer, 'MistPole', mp.length); mp.forEach(([x, z], i) => mist.set(i, x, Ha(x, z), z, 0, 1)); mist.commit(); scene.add(mist.group);
  // مسجد نمرة بمآذنه الست
  // مسجد نمرة: في موضعه الحقيقي غرب جبل الرحمة (نحو 1.8 كم) عند توفر البيانات
  const [nx, nz] = rs ? rs.J.namirah : [-200, -150], ny = rs ? rs.H(nx, nz) : 0;
  if (rs) { const g = groundMesh('GroundSand', 2400, 300, 8); g.position.set(-1290 - 1200 - (rs.J.center[0] || 0), ny - .3, nz); scene.add(g); }
  ARC.mosque(scene, rs ? { x: nx, y: ny, z: nz, W: 300, D: 200, H: 15, bay: 10, domes: [[-70, -60, 11], [0, -60, 14], [70, -60, 11]], mins: [[-155, -105, .67], [155, -105, .67], [-155, 105, .67], [155, 105, .67], [0, 107, .67], [0, -107, .67]] } : { x: nx, y: 0, z: nz, W: 100, D: 60, H: 10, domes: [[0, 0, 8]], mins: [[-50, -30, .5], [50, -30, .5]] });
  const ln = label('مسجد نمرة', { size: rs ? 14 : 3 }); ln.position.set(nx, ny + (rs ? 82 : 34), nz); scene.add(ln);
  // طرق عرفات وأشجار النيم
  const Hr = rs ? rs.H : () => 0;
  ARC.ribbons(scene, [[[-420, 21], [-200, 20], [0, 18], [170, 20], [330, 40]], [[-420, 121], [-200, 120], [0, 119], [170, 122], [330, 140]], [[-12, 240], [-10, 120], [-10, 20], [-20, -120], [-60, -260]]], Hr, { w: 12, lift: .06 });
  { const tl = [], r = ARC.rng(21); for (let i = 0; i < 260; i++) { const x = -330 + r() * 640, z = -230 + r() * 480; if (Math.hypot(x - 60, z + 60) < 78 || Math.hypot(x, z) < 12 || Math.abs(x + 12) < 9 || Math.abs(z - 20) < 8 || Math.abs(z - 120) < 8 || (z > 30 && i % 3)) continue; tl.push([x, Hr(x, z) - .25, z, r() * 6, .95 + r() * .55]); } ARC.trees(scene, tl); }
  signAt(scene, 'SignArafat', -28, 62, -10, 40);
  const C = crowd(scene, 1500, { mixed: false });
  for (let i = 0; i < 1500; i++) { let x, z; do { const a = Math.random() * Math.PI * 2, r = 20 + Math.random() * 180; x = Math.cos(a) * r - 40; z = Math.sin(a) * r * .6 - 10; } while (Math.hypot(x - 60, z + 60) < 46); C.set(i, x, Ha(x, z), z, Math.random() * 6); }
  C.commit();
}

function buildMuzdalifahGLB(scene) {
  skyDome(scene, '#060914', '#151b33');
  scene.fog = new THREE.Fog(0x0b1020, 90, 520);
  lights(scene, { sun: 1, sunColor: 0x9fb8ff, hemi: 1.1, sky: 0x5a6a98, ground: 0x2a2018, sunPos: [-30, 60, 20], size: 50 });
  useHDR(scene, 'moonless_golf_1k.hdr', .5);
  scene.add(groundMesh('GroundGravel', 800, 140));
  const rz = realStage(scene, 'muzdalifah', ['TerrainMuzdalifah']), Hz = rz ? rz.H : () => 0;
  const st = new THREE.BufferGeometry(), pts = []; for (let i = 0; i < 1400; i++) { const a = Math.random() * Math.PI * 2, e = .05 + Math.random() * 1.4; pts.push(Math.cos(a) * 900 * Math.cos(e), 900 * Math.sin(e), Math.sin(a) * 900 * Math.cos(e)); }
  st.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)); scene.add(new THREE.Points(st, new THREE.PointsMaterial({ color: 0xc8d4ff, size: 1.6, sizeAttenuation: false, fog: false })));
  const moon = new THREE.Mesh(new THREE.SphereGeometry(14, 20, 14), new THREE.MeshBasicMaterial({ color: 0xfff6dd, fog: false })); moon.position.set(-300, 260, -500); scene.add(moon);
  // أبراج الإنارة
  const lt = []; for (let i = 0; i < 30; i++) lt.push([(i % 6) * 55 - 140, Math.floor(i / 6) * 55 - 110]);
  const towers = AS.instancedParts(GL.mashaer, 'LightTower', lt.length), glows = AS.instancedParts(GL.mashaer, 'LightTowerGlow', lt.length, { shadows: false });
  lt.forEach(([x, z], i) => { towers.set(i, x, 0, z, Math.PI / 4, 1); glows.set(i, x, 0, z, Math.PI / 4, 1); if (i % 4 === 0) { const l = new THREE.PointLight(0xffe2b0, 900, 70, 2); l.position.set(x, 19, z); scene.add(l); } });
  towers.commit(); glows.commit(); scene.add(towers.group, glows.group);
  const near = new THREE.PointLight(0xffe2b0, 60, 26, 2); near.position.set(3, 9, 4); scene.add(near);
  // المشعر الحرام
  ARC.mosque(scene, { x: 0, y: Hz(0, -160), z: -160, rot: -.386, W: 90, D: 56, H: 10, bay: 6.4, domes: [[0, -12, 6], [-26, -12, 3.6], [26, -12, 3.6]], mins: [[-41, -31, .42], [41, -31, .42]], night: true });
  for (const [x, z] of [[-40, -92], [10, -100], [66, -118]]) { const l = new THREE.PointLight(0xffd9a0, 700, 75, 2); l.position.set(x, Hz(x, z) + 13, z); scene.add(l); }
  ARC.ribbons(scene, [[[-300, -62], [-100, -58], [90, -62], [300, -70]], [[-300, 52], [-100, 50], [90, 54], [300, 60]]], Hz, { w: 14, lift: .06 });
  { const L = []; for (let x = -280; x <= 280; x += 28) L.push([x, Hz(x, -51) - .2, -51, Math.PI / 2, 1], [x, Hz(x, 42) - .2, 42, Math.PI / 2, 1]); ARC.lampPosts(scene, L, { on: true }); }
  const lb = label('المشعر الحرام', { size: 3 }); lb.position.set(0, 30, -160); scene.add(lb);
  // مواضع التقاط الحصى
  for (const [x, z] of [[4, 3], [-5, 6], [7, -5]]) scene.add(AS.place(GL.mashaer, 'PebbleSpot', x, 0, z, Math.random() * 6));
  signAt(scene, 'SignPebbles', 6.5, 5.5, 2, 12, 2.6);
  signAt(scene, 'SignMuzdalifah', 30, -20, 10, 10);
  const C = crowd(scene, 1200, { mixed: false });
  for (let i = 0; i < 1200; i++) { let x, z; do { x = (Math.random() - .5) * 320; z = (Math.random() - .5) * 220; } while (Math.hypot(x, z) < 9); C.set(i, x, Hz(x, z) - .5, z, Math.random() * 6, .8); }
  C.commit();
}

function buildMinaGLB(scene) {
  skyDome(scene, '#3f7cc4', '#ecd6b0', 3000, '#93bbe2', { sun: [95, 75, 55] });
  scene.fog = new THREE.Fog(0xf0e0c0, 160, 800);
  lights(scene, { sun: 2.5, hemi: .28, sunPos: [95, 75, 55], size: 75, sunColor: 0xffe6c0 });
  useHDR(scene, 'quarry_01_1k.hdr', .5);
  scene.add(groundMesh('GroundSand', 900, 130));
  const rs = realStage(scene, 'mina', ['TerrainMina', 'BldMina']);
  if (!rs) {
    const pts = [];
    for (let i = 0; i < 900; i++) { const x = -270 + (i % 30) * 18 + (Math.floor(i / 30) % 6 === 0 ? 6 : 0), z = -270 + Math.floor(i / 30) * 18; if (Math.abs(z) < 12) continue; pts.push([x, z]); }
    const tents = AS.instancedParts(GL.mashaer, 'MinaTent', pts.length); pts.forEach(([x, z], i) => tents.set(i, x, 0, z, 0, 1)); tents.commit(); scene.add(tents.group);
    const hills = new THREE.Mesh(new THREE.ConeGeometry(120, 90, 9), AS.materialOf(GL.mashaer, 'GroundGravel', 30) || M.std(0x8a6f52));
    for (const x of [-380, 380]) { const h = hills.clone(); h.position.set(x, 45, 0); scene.add(h); }
  }
  const Hm = rs ? rs.H : () => 0;
  let roadY = Hm;
  if (rs) {   // خيام 8×8 م موزعة داخل كل مخيّم حقيقي
    const [cx, cz] = rs.J.center, L = [], keep = QLEVEL === 'low' ? 330 : 900;
    for (const [tx, tz, w, d, rot] of rs.J.tents) { const a = Math.max(1, Math.round(w / 8.2)), b = Math.max(1, Math.round(d / 8.2)), c = Math.cos(rot), q = Math.sin(rot); for (let i = 0; i < a; i++) for (let k = 0; k < b; k++) { const u = (i - (a - 1) / 2) * 8, v = (k - (b - 1) / 2) * 8, x = tx - cx + u * c + v * q, z = tz - cz - u * q + v * c; if (Math.abs(z) < 13.5 || Math.hypot(x, z) > keep) continue; L.push([x, Hm(x, z) - .1, z, rot + (k % 2 ? 0 : Math.PI), 1]); } }
    ARC.minaTents(scene, L); scene.userData.tents = L.length;
    const [kx, kz] = [rs.J.khayf[0] - cx, rs.J.khayf[1] - cz]; if (Math.hypot(kx, kz) < 1300) { const y = Hm(kx, kz); ARC.mosque(scene, { x: kx, y, z: kz, W: 150, D: 100, H: 12, bay: 7.5, domes: [[0, 0, 9]], mins: [[-76, -51, .5], [76, -51, .5], [-76, 51, .5], [76, 51, .5]] }); const l = label('مسجد الخيف', { size: 8 }); l.position.set(kx, y + 58, kz); scene.add(l); }
    const RL = ARC.ribbons(scene, [[[-420, 0], [-200, 0], [0, 0], [200, 0], [420, 0]]], Hm, { w: 20, lift: .05 });
    // ارتفاع سطح الطريق عند x ليقف الناس فوقه لا داخله
    roadY = (x, z) => { if (Math.abs(z) > 10) return Hm(x, z); const u = Math.max(0, Math.min(RL.length - 1.001, (x - RL[0][0]) / (RL[RL.length - 1][0] - RL[0][0]) * (RL.length - 1))), i = Math.floor(u); return RL[i][1] + (RL[i + 1][1] - RL[i][1]) * (u - i) + .055; };
    scene.userData.roadY = roadY;
    const P = []; for (let x = -390; x <= 390; x += 26) P.push([x, Hm(x, 10.6) - .1, 10.6, Math.PI / 2, 1], [x + 13, Hm(x + 13, -10.6) - .1, -10.6, Math.PI / 2, 1]); ARC.lampPosts(scene, P);
  }
  signAt(scene, 'SignMina', -14, 14, 0, 30);
  const C = crowd(scene, 600, { mixed: true, walk: true, mix: { mi: .55, f: .38, th: .07 } });
  const ppl = Array.from({ length: 600 }, () => ({ x: -250 + Math.random() * 500, z: (Math.random() - .5) * 16, v: (Math.random() < .5 ? -1 : 1) * (.85 + Math.random() * .5) }));
  const upd = (dt) => { ppl.forEach((p, i) => { p.x += p.v * dt; if (p.x > 260) p.x = -260; if (p.x < -260) p.x = 260; C.set(i, p.x, roadY(p.x, p.z), p.z, p.v > 0 ? -Math.PI / 2 : Math.PI / 2); }); C.commit(); };
  const lb = label('منى — مدينة الخيام', { size: 4 }); lb.position.set(0, 26 + Hm(0, -40), -40); scene.add(lb);
  return { upd, H: Hm };
}

// أبراج الحركة على جانبي المنشأة ومظلات الدور العلوي
function jamaratExtras(scene, PX, x0, n) {
  const B = new ARC.Bag(), st = M.std(0xd3ccbd, { roughness: .8 }), dk = M.std(0x55605f, { roughness: .4 }), fab = M.std(0xf1efe8, { roughness: .7, side: THREE.DoubleSide }), T = 52, x1 = x0 + n * 21;
  for (let x = x0 + 40, i = 0; x < x1 - 20; x += 95, i++) for (const s of [-1, 1]) {
    B.add(st, new THREE.CylinderGeometry(8, 8, T + 9, 28), ARC.mtx(x, (T + 9) / 2, s * 50)); for (let l = 0; l < 4; l++) { B.add(dk, new THREE.CylinderGeometry(8.12, 8.12, 3.4, 28), ARC.mtx(x, l * 13 + 7.6, s * 50)); B.box(st, 9, 1, 14, x, l * 13 + 12.2, s * 39); B.box(dk, .3, 1.2, 14, x - 4.5, l * 13 + 13.2, s * 39); B.box(dk, .3, 1.2, 14, x + 4.5, l * 13 + 13.2, s * 39); }
    B.add(st, new THREE.CylinderGeometry(9, 8, 1.6, 28), ARC.mtx(x, T + 9.8, s * 50));
  }
  const cone = new THREE.LatheGeometry([[15, 0], [11, 1.6], [6, 4.4], [2.4, 8.2], [.5, 12]].map(p => new THREE.Vector2(...p)), 8);
  for (const px of PX) for (let k = -2; k <= 2; k++) for (const z of [-14, 14]) { B.add(fab, cone, ARC.mtx(px + k * 26, T + 7, z, Math.PI / 8)); B.add(dk, new THREE.CylinderGeometry(.3, .4, 19, 8), ARC.mtx(px + k * 26, T + 9.5, z)); }
  scene.add(B.group({ cast: false }));
}

function buildJamaratGLB(scene) {
  skyDome(scene, '#3f7cc4', '#ecd6b0', 3000, '#93bbe2', { sun: [70, 70, 45] });
  scene.fog = new THREE.Fog(0xf0e0c0, 140, 650);
  lights(scene, { sun: 2.5, hemi: .28, sunPos: [70, 70, 45], size: 80, sunColor: 0xffe6c0 });
  useHDR(scene, 'quarry_01_1k.hdr', .6);
  scene.add(groundMesh('GroundSand', 600, 90));
  const rs = realStage(scene, 'jamarat', ['TerrainJamarat']);
  // منشأة الجمرات: طابقان من وحدات بطول 21 م (بطولها الحقيقي بين الجمرات عند توفر البيانات)
  const PX = rs ? rs.J.pits.map(p => p[0]) : [-130, 0, 150];
  const x0 = Math.floor((PX[0] - 110) / 21) * 21, n = Math.ceil((PX[2] + 110 - x0) / 21);
  const lv = AS.instancedParts(GL.mashaer, 'JamaratLevel', n * 4), lg = AS.instancedParts(GL.mashaer, 'JamaratLevelGlow', n * 4, { shadows: false });
  for (let i = 0; i < n; i++) for (let j = 0; j < 4; j++) { const x = x0 + i * 21; lv.set(i * 4 + j, x, j * 13, 0, 0, 1); lg.set(i * 4 + j, x, j * 13, 0, 0, 1); }
  lv.commit(); lg.commit(); scene.add(lv.group, lg.group);
  lv.group.traverse(o => { if (o.isMesh && o.material.name === 'Concrete') { o.material = o.material.clone(); o.material.color.setScalar(.62); ARC.carve(o.material, { depth: 0, joints: 0 }); } });
  const sun2 = new THREE.HemisphereLight(0xffffff, 0x9a8a70, .45); scene.add(sun2);
  jamaratExtras(scene, PX, x0, n);
  const J = [['الجمرة الصغرى', PX[0]], ['الجمرة الوسطى', PX[1]], ['جمرة العقبة (الكبرى)', PX[2]]];
  const pits = J.map(([nm, x]) => {
    const jw = AS.place(GL.mashaer, 'JamrahWall', x, .6, 0, 0); jw.traverse(o => { if (o.isMesh && /^(Concrete|StoneTrim)$/.test(o.material.name)) { o.material = o.material.clone(); ARC.masonry(o.material); } }); scene.add(jw);
    const l = label(nm, { size: 2.2 }); l.position.set(x, 10.5, 0); scene.add(l);
    return V3(x, 0, 0);
  });
  const C = crowd(scene, 900, { mixed: true, walk: true, mix: { mi: .5, f: .35, th: .15 } });
  const xa = x0 + 10, xb = x0 + n * 21 - 10;
  const ppl = Array.from({ length: 900 }, () => ({ x: xa + Math.random() * (xb - xa), z: (Math.random() < .5 ? -1 : 1) * (7 + Math.random() * 24), v: .85 + Math.random() * .5 }));
  const upd = (dt) => { ppl.forEach((p, i) => { p.x += p.v * dt; if (p.x > xb) p.x = xa; C.set(i, p.x, .6, p.z, -Math.PI / 2); }); C.commit(); };
  return { pits, upd };
}

// ---------------------------------------------------------------------
//  السيناريوهات (الخطوات)
// ---------------------------------------------------------------------
// كل خطوة: { t: عنوان، d: شرح، say?: ذكر، dur: ثوانٍ، stage: اسم المحطة، run(ctx) → دالة تحديث (t,k) }

// ---------------------------------------------------------------------
//  التركيب
// ---------------------------------------------------------------------
const SCENES = ['wudu', 'tayammum', 'salah', 'janazah', 'umrah', 'hajj', 'explore'];
export async function mount(view, ctx) {
  let dead = false; const scene0 = SCENES.includes(ctx.arg) ? ctx.arg : 'explore';
  view.innerHTML = `
  <div class="page-head"><h1>${esc(t('sim3d'))}</h1><p>اختر العبادة، وتابع خطواتها واحدة واحدة.</p></div>
  <div class="tabs sim-tabs" id="simTabs"><button data-s="wudu" class="new">الوضوء</button><button data-s="tayammum" class="new">التيمم</button><button data-s="salah">الصلاة</button><button data-s="janazah" class="new">الجنازة</button><button data-s="umrah">العمرة</button><button data-s="hajj">الحج</button><button data-s="explore" class="xk">${ICON.kaaba}<span>استكشف مكة</span></button></div>
  <div class="sim-prayers" id="simPrayer" role="tablist" aria-label="اختر الصلاة" hidden>${Object.entries(PRAYERS).map(([k, v]) => `<button role="tab" data-p="${k}"><b>${v.n}</b><small>${v.r === 2 ? 'ركعتان' : `${arNum(v.r)} ركعات`}</small></button>`).join('')}</div>
  <div class="sim-opts" id="simOpts" hidden>
    <div class="seg" role="group" aria-label="من يؤدّي؟" data-o="who"><button data-k="m">رجل</button><button data-k="f">امرأة</button></div>
    <div class="seg" role="group" aria-label="كيف تصلّي؟" data-o="cong"><button data-k="solo">منفرد</button><button data-k="cong">جماعة</button></div>
    <div class="seg" role="group" aria-label="على القدمين" data-o="feet"><button data-k="bare">بلا خفّ</button><button data-k="khuff">خفّان</button><button data-k="sock">جوارب</button></div>
  </div>
  <div class="sim" id="sim">
    <div class="sn" id="simNav" hidden>
      <button class="sn-a sn-p" data-n="-1" aria-label="الخطوة السابقة">${ICON.prev}</button>
      <button class="sn-a sn-n" data-n="1" aria-label="الخطوة التالية">${ICON.next}</button>
      <div class="sn-card" id="snCard">
        <button class="sn-h" data-x2 aria-expanded="false"><small id="snI"></small><b id="snT"></b><span class="sn-ch">${ICON.up || ICON.next}</span></button>
        <i class="sn-bar"><i id="snB"></i></i>
        <div class="sn-x" id="snX"></div>
        <div class="sn-d" id="snD" hidden></div>
        <div class="sn-c"><button data-v aria-label="الشرح الصوتي">${ICON.voice}<span>الشرح</span></button><button data-wt hidden aria-label="صوت الماء">${ICON.tap}</button><button data-pl aria-label="إيقاف الحركة أو متابعتها">${ICON.pause}</button><button data-re aria-label="إعادة الخطوة">${ICON.reset}</button><button data-sp aria-label="السرعة" dir="ltr">×1</button><button data-fs aria-label="ملء الشاشة">${ICON.expand}</button></div>
      </div>
    </div>
    <button class="ih-pill" id="ihPill" hidden>${ICON.info || ''}<span>محظورات الإحرام</span></button>
    <button class="sim-who" id="simWhoB" hidden aria-label="تبديل بين رجل وامرأة"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 8h14l-3-3M20 16H6l3 3"/></svg><span></span></button>
    <div class="ih-card" id="ihCard" role="dialog" aria-label="محظورات الإحرام" hidden></div>
    <span class="sim-fps" id="simFps" ${store.get('fps') ? '' : 'hidden'}>— fps</span>
    <label class="sim-q" title="جودة الرسومات"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/></svg><select id="simQ" aria-label="جودة الرسومات"><option value="low">جودة منخفضة</option><option value="med">جودة متوسطة</option><option value="high">جودة عالية</option></select></label>
    <div class="sim-hint" id="simHint" hidden><span class="th">اسحب الشاشة للنظر، وحرّك الدائرة للمشي</span><span class="kb">اسحب للنظر • W A S D أو الأسهم للتحرك • Shift للإسراع</span></div>
    <div class="joy" id="joy"><i></i></div>
    <button class="sim-chip" id="camNear" hidden></button>
    <div class="sim-toast" id="simToast" hidden></div>
    <div class="xp-over" id="xpOver" hidden>
      <button class="xp-start" id="xpTour">${ICON.play}<span>أول زيارة؟ ابدأ هنا</span></button>
      <div class="xp-tools"><button id="xpNight" aria-label="وضع الليل" title="وضع الليل">${ICON.moon}</button><button id="xpFull" aria-label="ملء الشاشة" title="ملء الشاشة">${ICON.expand}</button><button id="xpHome" aria-label="العودة للمنظر العام" title="المنظر العام">${ICON.home}</button></div>
      <div class="xp-cap" id="xpCap" hidden></div>
    </div>
    <div class="sim-load" id="simLoad" hidden><div class="sim-load-box">
      <b id="simLoadT">جارٍ تحميل المجسمات ثلاثية الأبعاد…</b>
      <div class="sim-load-bar"><i id="simLoadBar"></i></div>
      <small id="simLoadTxt">٠٪</small>
      <div class="sim-load-err" id="simLoadErr" hidden><p id="simLoadMsg"></p><button class="btn sm primary" id="simRetry">إعادة المحاولة</button> <button class="btn sm" id="simSimple">متابعة بالمشهد المبسّط</button></div>
    </div></div>
  </div>
  <!-- لوحة «استكشف مكة» -->
  <div class="xp" id="xp" hidden>
    <div class="xp-search"><span class="xp-search-i">${ICON.search}</span><input id="xpQ" type="search" autocomplete="off" placeholder="ابحث عن معلم، أو رقم باب، أو شارع، أو خدمة…" aria-label="بحث في دليل المنطقة"><button id="xpQx" aria-label="مسح البحث">${ICON.x}</button></div>
    <div class="xp-res" id="xpRes" hidden></div>
    <div class="xp-body" id="xpBody"></div>
    <nav class="xp-bar" id="xpBar" aria-label="أقسام الاستكشاف"></nav>
  </div>
  <details class="sim-credit"><summary>المصادر والرخص</summary><p>مكة والمشاعر من بيانات حقيقية: المباني والطرق والأبواب © مساهمو OpenStreetMap (ODbL) · صور الأرض Sentinel-2 cloudless 2024 من EOX (CC BY-NC-SA 4.0، بيانات Copernicus المعدّلة) · الارتفاعات Terrain Tiles (Mapzen/AWS). الكعبة ومقام إبراهيم وحجر إسماعيل من مجسم «Masjid al-Haram» لـ Mostafa 1001 على Fab (CC BY 4.0). أجسام الأشخاص من MakeHuman (CC0). المواقع تعليمية تقريبية.</p></details>
  <!-- لوحة الشرح والتحكم أسفل المشهد حتى لا تحجب المحاكاة -->
  <div class="sim-panel" id="simPanel">
    <div class="sim-ctrl" id="simModes">
      <button class="btn" data-m="guided">جولة موجّهة</button>
      <button class="btn" data-m="orbit">مدار حر</button>
      <button class="btn" data-m="fp">دخول المشهد</button>
      <button class="btn" data-m="eyes" id="eyesBtn">منظور المصلّي</button>
    </div>
    <div class="sim-voice" id="simVoice">
      <label class="switch"><input type="checkbox" id="vOn"> <span class="ico-l">${ICON.voice}الشرح الصوتي</span></label>
      <select id="vSel" aria-label="صوت الشرح"></select>
      <span class="small muted" id="vNote"></span>
    </div>
    <div class="sim-caption" id="simCap"></div>
    <div class="sim-steps" id="simSteps"></div>
    <div class="sim-ctrl sim-play">
      <button class="btn ico" id="sPrev">${ICON.prev}<span>السابق</span></button>
      <button class="btn ico" id="sReplay" title="إعادة حركة الخطوة">${ICON.reset}<span>إعادة</span></button>
      <button class="btn ico" id="sPlay" title="إيقاف الحركة مؤقتاً">${ICON.pause}<span>إيقاف الحركة</span></button>
      <select id="sSpeed" style="width:auto" aria-label="سرعة الحركة"><option value=".5">×0.5</option><option value="1" selected>×1</option><option value="2">×2</option><option value="4">×4</option><option value="8">×8</option><option value="16">×16</option></select>
      <button class="btn primary ico" id="sNext"><span>التالي</span>${ICON.next}</button>
    </div>
  </div>
  <p class="small muted">المشاهد تعليمية، والمقاسات تقريبية. <button class="lnk" id="simRep">بلّغ عن خطأ</button></p>`;
  $('#simRep').onclick = () => report(`المحاكاة: ${$('#simTabs .on')?.textContent.trim() || ''}${current ? ` / ${current.t}` : ''}`);

  const host = $('#sim');
  let eng;
  try { eng = new Engine(host); }
  catch { host.innerHTML = '<div class="empty" style="color:#fff">متصفحك لا يدعم WebGL اللازم للعرض ثلاثي الأبعاد.</div>'; return; }
  eng.onFps = (f) => { const el = $('#simFps'); if (el) el.textContent = `${f} fps`; };
  const qs = $('#simQ'); qs.value = QSET;
  qs.onchange = () => {
    const v = qs.value; if (v === QSET) return;
    if (v === 'low') { store.set('simQ2', 'low'); location.reload(); return; }
    qs.value = QSET;   // لا تتغير إلا بعد التأكيد
    const name = v === 'high' ? 'العالية' : 'المتوسطة';
    const m = modal('انتبه قبل رفع الجودة', `<div class="q-warn"><p>الجودة ${name} ثقيلة: قد <b>يعلق المشهد</b> أو تُغلق الصفحة، ويسخن الجوال وتنزل البطارية بسرعة.</p><p>${v === 'high' ? 'ننصح بها للحاسوب القوي فقط.' : 'ننصح بها للأجهزة الحديثة فقط.'} وإن علق، فأعد فتح الصفحة وسترجع إلى المنخفضة وحدها.</p><div class="q-acts"><button class="btn primary" data-q="0">خلّها منخفضة</button><button class="btn" data-q="1">ارفعها على مسؤوليتي</button></div></div>`);
    m.body.onclick = (e) => { const b = e.target.closest('[data-q]'); if (!b) return; m.close(); if (b.dataset.q === '1') { const go = () => { store.set('simQ2', v); location.reload(); }; if (v === 'high') gate({ id: 'hd', title: 'تحميل الجودة العالية؟', paths: ['assets/models/haram_hd.glb'], warn: 'تحتاج جوالاً قوياً، وقد تسخّن الجهاز.' }).then(k => { if (k === true) go(); }); else go(); } else if (QSET !== 'low') { store.set('simQ2', 'low'); location.reload(); } };
  };
  // علامة تجربة: إن لم تُمحَ بعد نصف دقيقة أو عند الخروج فقد تعطّل العرض
  const unTry = () => store.del('simTry');
  if (QLEVEL !== 'low') { store.set('simTry', 1); setTimeout(unTry, 30000); addEventListener('pagehide', unTry); document.addEventListener('visibilitychange', () => { if (document.hidden) unTry(); }); }
  if (QBACK && !window.__qBack) { window.__qBack = 1; setTimeout(() => toast('رجعنا الجودة إلى المنخفضة لأن المشهد تعطّل في المرة السابقة.'), 1500); }
  RENDERER = eng.renderer;
  // منظور «أنت» (خلف الكتف) أو المنظور البعيد داخل الجولة الموجّهة
  let camKey = scene0 === 'salah' ? 'simCamSalah' : 'simCamView';
  eng.camView = store.get(camKey, scene0 === 'salah' ? 'far' : 'near');
  const chip = $('#camNear');
  const paintChip = () => { chip.hidden = !(eng.mode === 'guided' && eng.subject?.root?.visible); chip.textContent = eng.camView === 'near' ? 'منظور بعيد' : 'منظور «أنت» خلف الكتف'; chip.classList.toggle('on', eng.camView === 'near'); };
  chip.onclick = () => { eng.camView = eng.camView === 'near' ? 'far' : 'near'; store.set(camKey, eng.camView); eng.hold = camKey === 'simCamSalah' && (current?.finger || eng.camView !== 'near'); steps.forEach(x => { if (x.rk) x.hold = x.finger || eng.camView !== 'near'; }); if (eng.camView === 'far' && current?.cam) { const [p, tg] = current.cam(); eng.flyTo(p, tg, 1.2); } paintChip(); };
  setInterval(() => { if (document.body.contains(chip)) paintChip(); }, 600);
  // تنبيه قصير فوق المشهد
  let toastT = 0;
  const toast = (html, ms = 3800) => { const el = $('#simToast'); if (!el) return; el.innerHTML = html; el.hidden = false; el.classList.remove('in'); void el.offsetWidth; el.classList.add('in'); clearTimeout(toastT); toastT = setTimeout(() => { el.hidden = true; }, ms / speed); };
  // عناصر مؤقتة تخص الخطوة الحالية (علامات، كوب…) تُزال عند الانتقال
  const stepObjs = [];
  const addTemp = (o, parent = eng.scene) => { parent.add(o); stepObjs.push(o); return o; };

  // عصا التحكم للمس
  const joy = $('#joy'), knob = joy.querySelector('i');
  let jid = null;
  joy.addEventListener('pointerdown', e => { jid = e.pointerId; joy.setPointerCapture(jid); });
  joy.addEventListener('pointermove', e => { if (e.pointerId !== jid) return; const r = joy.getBoundingClientRect(); let x = (e.clientX - r.left - 60) / 45, y = (e.clientY - r.top - 60) / 45; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } eng.fp.joy = { x, y }; knob.style.transform = `translate(${x * 35}px, ${y * 35}px)`; });
  const jend = () => { jid = null; eng.fp.joy = { x: 0, y: 0 }; knob.style.transform = ''; };
  joy.addEventListener('pointerup', jend); joy.addEventListener('pointercancel', jend);

  let prayer = PRAYERS[store.get('simPrayer')] ? store.get('simPrayer') : 'fajr';
  let steps = [], si = 0, st = 0, playing = true, speed = 1, current = null, stepUpd = null, stepDone = false;

  // ----- مشهد الصلاة -----
  function loadSalah() {
    eng.clear(); buildMosque(eng.scene);
    const pray = (opts, lite) => { const p = makePerson(opts); if (p.isGLB) { makeMusalli(p, { robe: opts.robe, lite }); p.calm = true; p.setOutfit('salah'); } return p; };
    const me = pray({ robe: 0xf7f5ef }); eng.scene.add(me.root); youTag(me);
    const ps = poser(me); ps.now(P.stand);
    // صفّ من المصلين خلف الإمام يتابعونه
    const row = [-1.3, 1.3, -2.6, 2.6].map((x, i) => { const p = pray({ robe: [0xe9e3d6, 0xdfe6ee, 0xf2efe6, 0xe6e0f0][i], skin: [0xb98a5e, 0xd9b08c, 0x8d5e3c, 0xc69c72][i] }, true); p.root.position.set(x, 0, 1.6); eng.scene.add(p.root); const q = poser(p); q.now(P.stand); return q; });
    eng.updaters.add(dt => { const d = playing ? dt * Math.min(speed, 4) : 0; ps.update(d); row.forEach(r => r.update(d)); });
    // الانتقال بين القيام والأرض يمرّ بالجثوّ على الركبتين كما يفعل الناس
    const low = (p) => p === P.sujud || p === P.jalsa || p === P.tashahhud || p === P.tawarruk;
    let last = P.stand, tok = 0;
    const later = (s, f) => { const my = tok; let t = 0; eng.updaters.add(function w(dt) { if (my !== tok) { eng.updaters.delete(w); return; } if (playing) t += dt * Math.min(speed, 4); if (t >= s) { eng.updaters.delete(w); f(); } }); };
    const take = (p) => {
      tok++; const via = low(p) !== low(last), who = [ps, ...row]; last = p;
      who.forEach((q, i) => { const lag = i ? .3 + i * .05 : 0; const step = (t, pose, d) => (t ? later(t, () => q.set(pose, d)) : q.set(pose, d)); if (via) { step(lag, P.kneel, .75); step(lag + .72, p, .85); } else step(lag, p, .95); });
    };
    eng.fp.ground = () => 0; eng.fp.bounds = 9; eng.fp.center = V3(0, 0, 0); eng.fp.speed = 1.6; eng.fp.eye = 1.62;
    // منظور المصلي: الكاميرا في رأس المصلي وتتبع اتجاه نظره (موضع السجود)
    const hp = V3(), hq = new THREE.Quaternion(), look = V3();
    eng.eyes = (cam) => {
      me.J.head.getWorldPosition(hp); me.J.head.getWorldQuaternion(hq);
      cam.position.copy(hp).add(V3(0, .03, -.06).applyQuaternion(hq));
      look.set(0, -.55, -1).applyQuaternion(hq).add(cam.position);
      cam.lookAt(look);
    };
    $('#eyesBtn').hidden = false;
    const FCAM = () => [V3(.5, .5, -.74), V3(.1, .27, -.28)];
    steps = prayerSteps(prayer).map(s => ({ ...s, hold: s.finger || eng.camView !== 'near', cam: () => camForPose(s.pose), run: () => {
      take(s.pose); me.raiseFinger?.(s.pose === P.tashahhud || s.pose === P.tawarruk ? 1 : 0);
      if (s.finger) later(2.4, () => { if (eng.mode === 'guided') eng.flyTo(...FCAM(), 1.5); });   // تقترب الكاميرا من السبّابة
    } }));
    function camForPose(p) {
      const side = innerWidth < 700 ? 1.12 : 1;   // الجوال أضيق عرضاً
      if (p === P.sujud) return [V3(2.35 * side, 1.05, -.95), V3(0, .3, -.12)];
      if (p === P.jalsa || p === P.tashahhud || p === P.tawarruk) return [V3(1.75 * side, 1.15, -1.5), V3(0, .5, -.05)];
      if (p === P.ruku) return [V3(2.7 * side, 1.35, -.9), V3(0, .72, -.15)];
      if (p === P.taslimR || p === P.taslimL || p === P.taslimTR || p === P.taslimTL) return [V3(0, 1.15, -2.3), V3(0, .62, 0)];
      if (p === P.takbir || p === P.qabd) return [V3(1.5 * side, 1.65, -2.3), V3(0, 1.08, 0)];
      return [V3(2.1 * side, 1.7, -2.6), V3(0, .98, 0)];
    }
    eng.camera.position.set(3, 2, -4); eng.orbit.target.set(0, 1, 0);
  }

  // ----- خطوات الطواف والسعي المشتركة (بسرعة إنسان حقيقية) -----
  const skipBtn = (txt) => `<div><button class="btn sm sim-skip" data-skip>${txt}</button></div>`;
  let rite = null;
  // السرعات العالية تُقسم إلى نبضات صغيرة حتى لا يقفز الشخص عن مساره
  const pump = (r, dt) => { if (!dt) { r.update(0); return; } const n = Math.max(1, Math.ceil(dt / .09)); let lap = false; for (let i = 0; i < n; i++) { r.update(dt / n); lap ||= r.newLap; } r.newLap = lap; };
  cap0().addEventListener('click', (e) => { if (e.target.closest('[data-skip]')) rite?.skip(); });
  function cap0() { return $('#simCap'); }
  const badge = (n, word) => `<span class="badge" style="background:#c9a227;color:#1b1405">${word} ${arNum(n)} / ${arNum(7)}</span>`;
  const lapSkip = (r) => skipBtn(r.lap < 7 ? 'تخطَّ إلى الشوط التالي' : 'إنهاء الشوط الأخير');
  function tawafRun(me, ps, HP, setCap, { umrah = true, outfit = null } = {}) {
    me.setOutfit?.(outfit || (umrah ? 'idtiba' : 'thobe')); me.shave?.(!umrah); eng.follow = null;
    const fem = !!me.fem, r = rite = RT.tawaf({ me, ps, P, walkCycle, stone: HP.stone, yamani: HP.yamani, ramal: umrah && !fem });
    let yam = 0;
    return (dt) => {
      pump(r, dt); eng.scene.userData.hero = me.root.position;
      if (r.newLap) toast(`<b>الشوط ${arNum(r.lap)}:</b> ${fem ? 'تستقبل الحجر الأسود وتشير إليه بيدها اليمنى وتقول' : 'يستقبل الحجر الأسود ويشير إليه بيده اليمنى ويقول'}: «${r.lap === 1 ? 'بسم الله، والله أكبر' : 'الله أكبر'}»، ${fem ? 'ولا تقبّل يدها' : 'ولا يقبّل يده'}`, 4600);
      if (r.between && yam !== r.lap) { yam = r.lap; toast(fem ? '<b>الركن اليماني:</b> تستلمه إن تيسّر بلا مزاحمة، فإن لم يتيسّر مضت <b>ولا تشير إليه</b>' : '<b>الركن اليماني:</b> يستلمه بيمينه إن تيسّر بلا تقبيل، فإن لم يتيسّر مضى <b>ولا يشير إليه</b>', 5000); }
      const txt = r.phase === 'stone' ? ' — <b>عند الحجر الأسود: الإشارة والتكبير</b>' : r.between ? ' — بين الركنين: «رَبَّنَا آتِنَا فِي الدُّنْيَا حَسَنَةً وَفِي الْآخِرَةِ حَسَنَةً وَقِنَا عَذَابَ النَّارِ»' : r.phase === 'raml' ? ' — رَمَل (إسراع مع تقارب الخطى)' : ' — مشي';
      setCap(r.done ? badge(7, 'الشوط') : `${badge(r.lap, 'الشوط')}${txt}${lapSkip(r)}`);
      const p = me.root.position;
      eng.follow = () => { const c = Math.cos(r.a - .32), s = -Math.sin(r.a - .32); const q = Math.min(.5, .06 * eng.pace); eng.orbit.target.lerp(V3(p.x, 1.5, p.z), q); eng.camera.position.lerp(V3(c * 27, 6.5, s * 27), q / 2); };
      return r.done;
    };
  }
  function saiRun(me, ps, HP, setCap, outfit = 'ihram') {
    me.setOutfit?.(outfit); me.shave?.(false); eng.follow = null;
    const fem = !!me.fem, r = rite = RT.sai({ me, ps, P, walkCycle, ...HP, height: masaY(HP), hurry: !fem });
    let g = 0;
    return (dt) => {
      pump(r, dt); eng.scene.userData.hero = me.root.position;
      if (r.newLap) toast(`<b>${r.go ? 'على الصفا' : 'على المروة'}:</b> ${fem ? 'تستقبل القبلة وترفع يديها فتوحّد الله وتكبّره وتدعو' : 'يستقبل القبلة ويرفع يديه فيوحّد الله ويكبّره ويدعو'}`, 5200);
      if (r.phase === 'green' && g !== r.lap) { g = r.lap; toast(fem ? '<b>بين العلمين الأخضرين:</b> الإسراع للرجال، والمرأة تمشي مشيها المعتاد' : '<b>بين العلمين الأخضرين:</b> يُسرع الرجل، والمرأة تمشي مشيها المعتاد', 4200); }
      setCap(r.done ? badge(7, 'الشوط') : `${badge(r.lap, 'الشوط')} ${r.phase === 'hill' ? (r.go ? 'على الصفا: ذكر ودعاء' : 'على المروة: ذكر ودعاء') : r.go ? 'من الصفا إلى المروة' : 'من المروة إلى الصفا'}${r.phase === 'green' ? (fem ? ' — بين العلمين (بلا إسراع)' : ' — <b>إسراع بين العلمين</b>') : ''}${lapSkip(r)}`);
      const p = me.root.position, back = r.go ? 1 : -1;
      eng.follow = () => { const q = Math.min(.5, .08 * eng.pace); eng.orbit.target.lerp(V3(p.x, p.y + 1.4, p.z - back * 3), q); eng.camera.position.lerp(V3(HP.MX + (r.go ? -1.5 : 1.5), p.y + 3.2, p.z + back * 8), q * .62); };
      return r.done;
    };
  }

  // نصوص المرأة حيث تختلف عن الرجل
  const femText = (L) => { if (WHOIS === 'f') L.forEach(s => { const f = FTXT[s.t]; if (f) Object.assign(s, f); }); };
  // ----- مشهد العمرة -----
  function loadUmrah(forHajj = null) {
    eng.clear();
    const env = { haram: null, miqat: null };
    const me = makePerson({ ihram: true }); if (me.isGLB && !me.real) makeMusalli(me); youTag(me);
    const ps = poser(me);
    let mode = 'pose', walk = null, phase = 0;
    const setStage = (name) => {
      eng.clear();
      if (name === 'miqat') { buildMiqat(eng.scene); env.haram = null; }
      else { env.haram = buildHaram(eng.scene); eng.updaters.add(env.haram.upd); }
      eng.scene.userData.cam = eng.camera; eng.scene.userData.hero = me.root.position; setCrowdHero(me.root.position); eng.scene.userData.clear = null; eng.scene.add(me.root); eng.subject = me;
      eng.updaters.add(dt => { if (mode === 'rite') return; if (mode === 'pose' || stepDone) { if (mode !== 'pose') { mode = 'pose'; ps.set(P.stand, .5); } ps.update(dt); } else if (walk) { if (!playing) return; phase += dt * walk.cadence * speed; walkCycle(me, phase, walk.style); me.update?.(dt); } });
      eng.fp.ground = () => 0; eng.fp.bounds = name === 'miqat' ? 120 : 160; eng.fp.center = V3(name === 'miqat' ? 0 : 20, 0, name === 'miqat' ? 0 : -60); eng.fp.speed = 4; eng.fp.eye = 1.65;
      stage = name;
    };
    let stage = null;
    const place = (p, rot) => { me.root.position.copy(p); me.root.rotation.y = rot; };
    const facing = (from, to) => Math.atan2(-(to.x - from.x), -(to.z - from.z));
    const tawafPos = (a, r = 16.8) => V3(Math.cos(a) * r, 0, -Math.sin(a) * r);
    const counter = (n, total, word) => `<span class="badge" style="background:#c9a227;color:#1b1405">${word} ${arNum(n)} / ${arNum(total)}</span>`;
    // الطواف: الكعبة عن اليسار، ويبدأ كل شوط بمحاذاة الحجر الأسود فيتوقف لحظة يستقبله ويشير بيمناه ويكبّر
    // umrah = طواف القدوم/العمرة: اضطباع ورَمَل في الثلاثة الأولى؛ وفي طواف الإفاضة يطوف بثيابه بلا اضطباع ولا رمل
    const tawaf = (label7, note, { umrah = true, say, tip } = {}) => ({
      t: label7, d: note, say, note: tip, dur: 60, stage: 'haram', free: true,
      cam: () => { const p = env.haram.P.stone; return [V3(p.x * 3.6, 7, p.z * 3.6), V3(p.x, 1.6, p.z)]; },
      run: (cap) => { mode = 'rite'; eng.scene.userData.clear = null; return tawafRun(me, ps, env.haram.P, cap, { umrah }); },
    });
    const sai = () => ({
      t: 'السعي بين الصفا والمروة (٧ أشواط)', d: 'يبدأ بالصفا ويختم بالمروة: الذهاب شوط والرجوع شوط، ويسرع الرجل بين العلمين الأخضرين.', dur: 60, stage: 'haram', free: true,
      say: 'قال الله تعالى: ﴿إِنَّ الصَّفَا وَالْمَرْوَةَ مِنْ شَعَائِرِ اللَّهِ﴾',
      cam: () => [V3(env.haram.P.MX + 5, 4.5, env.haram.P.SAFA - 14), V3(env.haram.P.MX, 2.4, env.haram.P.SAFA)],
      run: (cap) => { mode = 'rite'; eng.scene.userData.clear = null; return saiRun(me, ps, env.haram.P, cap); },
    });
    const poseStep = (t, d, stg, at, pose, cam, say, dur = 7, seq = null, x = {}) => ({
      t, d, say, dur: me.real && x.durR || dur, stage: stg, cam, ...x,
      run: (cap) => {
        mode = 'pose'; walk = null; me.setOutfit?.(x.outfit && me.isGLB ? x.outfit : 'ihram'); if (me.real) { me.shave?.(!!x.shave); if (x.seqR) seq = x.seqR; } const p = typeof at === 'function' ? at() : at;
        place(p.pos, p.rot); ps.now(P.stand); { const U = eng.scene.userData, c = x.clear && cam?.()[0]; U.hero = me.root.position; U.clear = c ? { x: (p.pos.x + c.x) / 2, z: (p.pos.z + c.z) / 2, r: Math.hypot(p.pos.x - c.x, p.pos.z - c.z) / 2 + 1.5 } : null; }
        const me_ = current; if (seq) seq.forEach(([time, ps_, bl]) => setTimeout(() => { if (current === me_) ps.set(ps_, bl || .9); }, time * 1000 / speed)); else ps.set(pose, .9);
        eng.follow = null;
        return x.onRun?.(cap) || null;
      },
    });
    // علامة دائرية على الأرض مع تسمية (للتوضيح المرئي)
    const marker = (pos, text, color = 0x19d46a) => {
      const g = new THREE.Group(); g.position.copy(pos).setY(.03);
      const ring = new THREE.Mesh(new THREE.RingGeometry(1.1, 1.45, 48), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: .85, depthWrite: false }));
      ring.rotation.x = -Math.PI / 2; g.add(ring);
      if (text) { const l = label(text, { size: .9 }); l.position.y = 3; g.add(l); }
      const t0 = performance.now(); eng.updaters.add(function pulse() { if (!g.parent) { eng.updaters.delete(pulse); return; } const k = (performance.now() - t0) / 1000; ring.scale.setScalar(1 + Math.sin(k * 3) * .08); });
      return addTemp(g);
    };
    const H = () => env.haram.P;
    // الشرب من زمزم: يتوجه إلى الموزعات، يأخذ كوباً، يسمّي ويشرب على ثلاث، ثم يدعو
    const ADAB = ['يسمّي الله قبل الشرب، ويحمده بعده.', 'يشرب على ثلاثة أنفاس، فقد كان النبي صلى الله عليه وسلم إذا شرب تنفّس ثلاثاً (متفق عليه).', 'له أن يشرب قائماً، فقد شرب النبي صلى الله عليه وسلم من زمزم وهو قائم (متفق عليه).'], mf = (m, f) => (WHOIS === 'f' ? f : m);
    const zamzamStep = () => ({
      t: 'الشرب من ماء زمزم', d: 'يتوجه إلى موزعات ماء زمزم المنتشرة في المسجد، فيأخذ كوباً ويملؤه، ثم يسمّي ويشرب ويدعو بما شاء.', dur: 18, stage: 'haram',
      say: 'بِسْمِ اللَّهِ', hadith: ['مَاءُ زَمْزَمَ لِمَا شُرِبَ لَهُ', 'رواه ابن ماجه (٣٠٦٢)، وصححه الألباني'],
      get html() { const on = store.get('simAdab', true); return `<button class="btn sm sim-adab-btn ${on ? 'on' : ''}" data-adab>آداب الشرب من زمزم</button><ul class="sim-adab" ${on ? '' : 'hidden'}>${ADAB.map(x => `<li>${esc(x)}</li>`).join('')}</ul>`; },
      cam: () => { const z = H().zamzam, d = z.clone().setY(0).normalize().negate(); return [z.clone().add(d.clone().multiplyScalar(9)).add(V3(-d.z, 0, d.x).multiplyScalar(4)).setY(3), z.clone().setY(1.1)]; },
      run: (cap) => {
        me.setOutfit?.('ihram'); eng.follow = null; eng.scene.userData.clear = null;
        const z = H().zamzam, d = z.clone().setY(0).normalize().negate();   // من الموزع نحو الكعبة
        const stand = z.clone().add(d.clone().multiplyScalar(1.05)), start = z.clone().add(d.clone().multiplyScalar(9)).add(V3(-d.z, 0, d.x).multiplyScalar(3));
        let cup = null, stage = -1;
        const seq = [[.0, null, mf('يتوجه إلى الموزع', 'تتوجه إلى الموزع')], [.34, P.reach, mf('يأخذ كوباً ويملؤه من الصنبور', 'تأخذ كوباً وتملؤه من الصنبور')], [.44, P.cupHold, mf('يقول: بسم الله', 'تقول: بسم الله')], [.5, P.drink, mf('يشرب (النفَس الأول)', 'تشرب (النفَس الأول)')], [.58, P.cupHold, ''], [.62, P.drink, 'النفَس الثاني'], [.7, P.cupHold, ''], [.74, P.drink, 'النفَس الثالث'], [.84, P.cupHold, mf('يحمد الله', 'تحمد الله')], [.9, P.dua, mf('يدعو بما شاء', 'تدعو بما شاءت')]];
        mode = 'walk'; walk = { cadence: 7 }; place(start, facing(start, stand));
        return (tt, k) => {
          if (k < .34) { const f = k / .34, p = start.clone().lerp(stand, ease(f)); place(p, facing(p, z)); }
          let i = 0; while (i + 1 < seq.length && k >= seq[i + 1][0]) i++;
          if (i !== stage) {
            stage = i; const [, pose, txt] = seq[i];
            if (pose) { mode = 'pose'; walk = null; ps.set(pose, me.real ? .8 : .5); place(stand, facing(stand, z)); }
            if (i === 1 && me.makeCup && !cup) { cup = me.makeCup(); if (cup) { const w = me.attach(cup, 'foreR', [0, -.27, .035], [Math.PI, 0, 0]); stepObjs.push(w); } }
            if (i === 9 && cup) { cup.visible = false; }
            if (txt) cap(`<span class="badge" style="background:#0f6b55;color:#fff">${txt}</span>`);
          }
        };
      },
    });
    const S = [
      poseStep('الإحرام من الميقات', 'يغتسل ويتطيّب في بدنه، ويلبس الإزار والرداء، وينوي العمرة ويلبّي.', 'miqat', { pos: V3(0, 0, -6), rot: Math.PI }, P.dua, () => [V3(3.5, 2, 1.5), V3(0, 1.4, -8)], 'لَبَّيْكَ اللَّهُمَّ عُمْرَةً — لَبَّيْكَ اللَّهُمَّ لَبَّيْكَ، لَبَّيْكَ لَا شَرِيكَ لَكَ لَبَّيْكَ'),
      poseStep('الوصول إلى المسجد الحرام', 'يدخل المسجد مقدّماً رجله اليمنى قائلاً دعاء الدخول، ويقطع التلبية عند بدء الطواف.', 'haram', () => ({ pos: V3(45, 0, -30), rot: facing(V3(45, 0, -30), V3(0, 0, 0)) }), P.stand, () => [V3(70, 18, -55), V3(0, 6, 0)], 'بِسْمِ اللَّهِ وَالصَّلَاةُ وَالسَّلَامُ عَلَى رَسُولِ اللَّهِ، اللَّهُمَّ افْتَحْ لِي أَبْوَابَ رَحْمَتِكَ', 8, null,
        { note: '<b>لا يضطبع الآن:</b> يبقى الكتفان مستورين حتى يصل إلى الحجر الأسود ويريد بدء الطواف.' }),
      poseStep('استقبال الحجر الأسود والإشارة إليه', 'يبدأ الطواف من محاذاة الحجر الأسود: يستقبله، فإن تيسّر استلمه بيده وقبّله، وإلا أشار إليه بيده اليمنى وكبّر، ولا يزاحم أحداً.', 'haram', () => { const s0 = H().stone, d = s0.clone().setY(0).normalize(); const pos = s0.clone().add(d.multiplyScalar(2.2)); return { pos, rot: facing(pos, s0) }; }, null, () => { const s0 = H().stone, d = s0.clone().setY(0).normalize(), side = V3(-d.z, 0, d.x); return [s0.clone().add(d.clone().multiplyScalar(6.5)).add(side.multiplyScalar(2.5)).setY(2.2), s0.clone().setY(1.4)]; }, 'بِسْمِ اللَّهِ، وَاللَّهُ أَكْبَرُ', 8,
        [[0, P.stand], [1.6, P.ishara, 1.2], [5, P.stand, 1.1]],
        { outfit: 'idtiba', athar: ['عن ابن عباس رضي الله عنهما:', 'أن النبي صلى الله عليه وسلم اضطبع فاستلم وكبّر، ثم رمل ثلاثة أطواف', 'أبو داود (١٨٨٩)، وصححه الألباني'],
          note: '<b>الاضطباع يبدأ من هنا</b>، قبل استلام الحجر أو الإشارة إليه، وهو سنة للرجل: يجعل وسط ردائه تحت إبطه الأيمن، وطرفيه على كتفه الأيسر، فينكشف كتفه الأيمن. ويبقى كذلك في الأشواط السبعة كلها.<br>الإشارة تكون <b>باليد اليمنى مرة واحدة</b> مع التكبير، <b>ولا يقبّل يده</b> بعد الإشارة. وتتكرر عند محاذاته في بداية كل شوط.', onRun: () => { const c0 = current; if (!me.fem) toast('<b>الاضطباع:</b> يكشف كتفه الأيمن قبل أن يبدأ الطواف', 3000); setTimeout(() => { if (current === c0) toast(me.fem ? '<b>الإشارة:</b> ترفع يمناها نحو الحجر الأسود وتقول: «بسم الله، والله أكبر»' : '<b>الإشارة:</b> يرفع يمناه نحو الحجر الأسود ويقول: «بسم الله، والله أكبر»', 4200); }, (me.fem ? 1100 : 3100) / speed); marker(H().stone.clone().add(H().stone.clone().setY(0).normalize().multiplyScalar(2.2)), null, 0xffd24a); } }),
      tawaf('الطواف سبعة أشواط', 'يجعل الكعبة عن يساره، ويطوف سبعة أشواط، يرمل في الثلاثة الأولى، ويستلم الركن اليماني إن تيسّر، ويقول بين الركنين:', { say: RUKN, tip: '<b>الاضطباع:</b> يبقى كتفه الأيمن مكشوفاً في الأشواط السبعة كلها، فإذا أتمّ السابع غطّى كتفيه قبل أن يصلي الركعتين.<br><b>الركن اليماني:</b> إن شقّ عليه استلامه أشار إليه. ولا يصحّ الطواف إلا بطهارة.' }),
      poseStep('ركعتا الطواف خلف المقام', 'إذا انتهى من الطواف غطّى كتفيه، ثم صلى ركعتين خلف مقام إبراهيم، يقرأ فيهما بعد الفاتحة الكافرون في الأولى والإخلاص في الثانية. فإن لم يتيسّر خلف المقام صلّاهما في أي مكان من الحرم.', 'haram', () => { const m = H().maqam, dir = m.clone().normalize(); const pos = m.clone().add(dir.multiplyScalar(4)); return { pos, rot: facing(pos, V3(0, 0, 0)) }; }, null, () => { const m = H().maqam, d = m.clone().setY(0).normalize(), p = m.clone().setY(0).add(d.clone().multiplyScalar(4)), sd = V3(-d.z, 0, d.x); return me.real ? [p.clone().add(sd.multiplyScalar(3.5)).add(d.clone().multiplyScalar(-1.7)).setY(1.35), p.clone().add(d.clone().multiplyScalar(-.38)).setY(.78)] : [p.clone().add(sd.multiplyScalar(2.6)).add(d.clone().multiplyScalar(-1.5)).setY(1.45), p.clone().setY(.72)]; }, 'قال الله تعالى: ﴿وَاتَّخِذُوا مِنْ مَقَامِ إِبْرَاهِيمَ مُصَلًّى﴾', 14,
        [[0, P.takbir], [1, P.qabd], [3.5, P.ruku], [5, P.itidal], [6, P.kneel, .6], [6.6, P.sujud], [8, P.jalsa], [9.2, P.sujud], [10.6, P.tashahhud], [13, P.taslimR], [14, P.taslimL]],
        { vd: 'يصلي ركعتين خلف مقام إبراهيم يقرأ فيهما بعد الفاتحة الكافرون في الأولى والإخلاص في الثانية.', outfit: 'salahIhram', hold: true, clear: 1, durR: 33, seqR: [[.3, P.takbir, .9], [1.9, P.qabd], [6, P.ruku], [10, P.itidal], [13.6, P.sujud], [17.6, P.jalsa], [20.6, P.sujud], [24, P.tashahhud], [28.6, P.taslimR], [30.4, P.taslimL], [32.2, P.tashahhud]], note: 'لا يزاحم الطائفين من أجل الصلاة خلف المقام. العلامة الذهبية: خلف المقام إن تيسّر، والخضراء: مثال لمكان آخر في المسجد.',
          onRun: () => { const m = H().maqam, d = m.clone().normalize(); marker(m.clone().add(d.clone().multiplyScalar(4)), 'خلف المقام إن تيسّر', 0xffd24a); const alt = d.clone().multiplyScalar(58).add(V3(-d.z, 0, d.x).multiplyScalar(14)); marker(alt, 'أو أي مكان في المسجد الحرام'); setTimeout(() => toast('إن لم يتيسّر خلف المقام لشدة الزحام: <b>صلِّ الركعتين في أي مكان من المسجد الحرام</b>', 5200), 1500 / speed); } }),
      zamzamStep(),
      poseStep('الرقيّ على الصفا', 'يرقى الصفا مستقبلاً القبلة رافعاً يديه، فيوحّد الله ويكبّره ويدعو ثلاثاً.', 'haram', () => ({ pos: V3(H().MX, masaY(H())(H().SAFA), H().SAFA), rot: facing(V3(H().MX, 0, H().SAFA), V3(0, 0, 0)) }), P.dua, () => [V3(H().MX - 5, 4.2, H().SAFA - 11), V3(H().MX, 2.6, H().SAFA + 1)], 'أَبْدَأُ بِمَا بَدَأَ اللَّهُ بِهِ — لَا إِلَهَ إِلَّا اللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ…', 9),
      sai(),
      poseStep('الحلق أو التقصير — تمت العمرة', 'يحلق الرجل رأسه أو يقصّر من جميعه، والحلق أفضل، وتقصّر المرأة قدر أنملة. وبذلك يتحلّل من إحرامه. تقبّل الله منا ومنكم.', 'haram', () => ({ pos: V3(H().MX, masaY(H())(H().MARWA), H().MARWA), rot: Math.PI }), P.dua, () => [V3(H().MX + 4, 4, H().MARWA + 10), V3(H().MX, 2.6, H().MARWA)], null, 8, null, { shave: 1 }),
    ];
    steps = forHajj ? forHajj(S, { tawaf, sai, poseStep, H, setStage: (n) => setStage(n) }) : S;
    steps[0].rules = 1; if (!forHajj) steps.forEach((s, i) => { s.ih = i < steps.length - 1; }); femText(steps); steps.forEach(s => { s._setStage = () => { if (s.stage && s.stage !== stage) setStage(s.stage); }; });
    $('#eyesBtn').hidden = true;
  }

  // ----- مشهد الحج -----
  function loadHajj() {
    let cur = null, map = null;
    const me = makePerson({ ihram: true }); if (me.isGLB && !me.real) makeMusalli(me); youTag(me); const ps = poser(me);
    let mode = 'pose', phase = 0;
    const stageBuild = {
      map: () => { map = MREAL() ? buildMashaerReal(eng.scene) : buildMashaer(eng.scene); }, mapNight: () => { map = MREAL() ? buildMashaerReal(eng.scene, { night: true }) : buildMashaer(eng.scene, { night: true }); },
      mina: () => { const m = buildMina(eng.scene); eng.updaters.add(m.upd); },
      arafat: () => buildArafat(eng.scene), arafatDusk: () => buildArafat(eng.scene, { dusk: true }),
      muzdalifah: () => buildMuzdalifah(eng.scene),
      jamarat: () => { const j = buildJamarat(eng.scene); eng.updaters.add(j.upd); cur.jam = j; },
      haram: () => { const h = buildHaram(eng.scene); eng.updaters.add(h.upd); cur.haram = h; },
    };
    cur = {};
    const setStage = (n) => {
      if (cur.name === n) return;
      eng.clear(); cur = { name: n };
      stageBuild[n]();
      eng.scene.add(me.root); me.root.visible = !n.startsWith('map'); eng.subject = me; eng.scene.userData.cam = eng.camera; eng.scene.userData.hero = me.root.position; setCrowdHero(n.startsWith('map') ? null : me.root.position);
      eng.updaters.add(dt => { if (mode === 'rite') return; if (mode === 'pose' || stepDone) { if (mode !== 'pose') { mode = 'pose'; ps.set(P.stand, .5); } ps.update(dt); } else { if (!playing) return; phase += dt * 7 * speed; walkCycle(me, phase); me.update?.(dt); } });
      const big = n.startsWith('map');
      eng.fp.ground = big ? (x, z) => map.H(x, z) : () => 0; eng.fp.bounds = big ? 1400 : 380; eng.fp.center = big ? V3(700, 0, 60) : V3(0, 0, 0); eng.fp.speed = big ? 60 : 4; eng.fp.eye = big ? 3 : 1.65;
    };
    const place = (p, r) => { me.root.position.copy(p); const ry = eng.scene.userData.roadY; if (ry) me.root.position.y = ry(p.x, p.z); me.root.rotation.y = r; };
    // المواقع بالاسم (تُحسب من المسار الحقيقي) أو بالأرقام في الخريطة التقريبية
    const UF = { haram: 0, jamarat: .25, mina: .42, muzdalifah: .63, arafat: 1 }, CF = { mina: [590, 10, 120, 50], arafat: [1430, 120, 180, 120], muzdalifah: [900, 80, 100, 60], jamarat: [430, -26, 70, 25] };
    const U = (v) => typeof v === 'string' ? (map?.u?.[v] ?? UF[v]) : v;
    const mapTravel = (t, d, from, to, night, crowdAt, dur = 14, say, hadith) => ({
      t, d, dur, say, hadith, stage: night ? 'mapNight' : 'map',
      cam: () => { const p = map.curve.getPointAt(lerp(U(from), U(to), .5)); return [V3(p.x - 200, 520, p.z + 560), V3(p.x, 0, p.z)]; },
      run: () => {
        mode = 'pose'; if (crowdAt) map.placeCrowd(...(typeof crowdAt === 'string' ? (map.crowdAt?.[crowdAt] || CF[crowdAt]) : crowdAt));
        return (tt, k) => {
          const u = lerp(U(from), U(to), ease(k)), p = map.curve.getPointAt(u);
          map.beacon.position.set(p.x, map.H(p.x, p.z) + 10, p.z);
          eng.follow = () => { eng.orbit.target.lerp(map.beacon.position, .06); eng.camera.position.lerp(V3(p.x - 160, 260, p.z + 300), .03); };
        };
      },
    });
    const still = (t, d, stg, cam, say, pose, at, dur = 10, seq = null, fn = null) => ({
      t, d, say, dur, stage: stg, cam,
      run: () => {
        mode = 'pose'; eng.follow = null; me.setOutfit?.(pose === P.sit && me.isGLB ? 'salahIhram' : 'ihram'); me.shave?.(/التحلل/.test(t)); if (at) place(at.pos, at.rot); ps.now(P.stand);
        const me_ = current; if (seq) seq.forEach(([tm, p]) => setTimeout(() => { if (current === me_) ps.set(p, .6); }, tm * 1000 / speed)); else if (pose) ps.set(pose, .9);
        return fn ? fn() : null;
      },
    });
    // رمي سبع حصيات مع حركة اليد وعداد
    const stoning = (t, d, which, count = 7) => ({
      t, d, dur: count === 7 ? 16 : 30, stage: 'jamarat', say: 'اللهُ أَكْبَرُ (مع كل حصاة)',
      cam: () => [V3(150, 6, 22), V3(150, 3, 0)],
      run: (cap) => {
        mode = 'pose'; eng.follow = null; me.setOutfit?.(which === 'all' ? 'thobe' : 'ihram'); me.shave?.(which === 'all'); me._th = -1; ps.now(P.stand);
        const seq = which === 'all' ? [0, 1, 2] : [2];
        const pebbles = []; const pg = new THREE.SphereGeometry(.08, 6, 4), pm = M.std(0x555555);
        return (tt, k) => {
          const per = 1 / seq.length, idx = Math.min(seq.length - 1, Math.floor(k / per)), lk = (k - idx * per) / per;
          const pit = cur.jam.pits[seq[idx]];
          const pos = V3(pit.x, .6, 9); place(pos, 0);
          eng.orbit.target.lerp(V3(pit.x, 2, 4), .08); eng.camera.position.lerp(V3(pit.x + 6, 6.5, 19), .05);
          const n = Math.min(7, Math.floor(lk * 7.999) + 1), sub = (lk * 7) % 1;
          if (me.real) { const w = sub < .5 ? 0 : 1; if (w !== me._th) { me._th = w; ps.set(w ? P.throw1 : P.throw0, (w ? .32 : .75) / Math.max(1, speed)); } } else ps.now(sub < .5 ? P.throw0 : P.throw1);
          if (sub > .5 && !pebbles[idx * 7 + n]) {
            const m = new THREE.Mesh(pg, pm); m.position.set(pit.x + .3, 2.2, 8); eng.scene.add(m);
            const v = V3((Math.random() - .5) * 1.2, 4, -7.5); pebbles[idx * 7 + n] = m;
            const life = { t: 0 }; eng.updaters.add(function f(dt) { life.t += dt; m.position.addScaledVector(v, dt); v.y -= 9.8 * dt; if (m.position.y < 1.4) { eng.updaters.delete(f); m.position.y = 1.4; } });
          }
          const names = ['الصغرى', 'الوسطى', 'العقبة الكبرى'];
          cap(`<span class="badge" style="background:#c9a227;color:#1b1405">${names[seq[idx]]} — الحصاة ${arNum(n)} / ٧</span>${which === 'all' && seq[idx] < 2 ? ' ثم يقف مستقبلاً القبلة فيدعو طويلاً' : ''}`);
        };
      },
    });
    const um = { tawaf: null };
    steps = [
      mapTravel('نظرة عامة على المشاعر المقدسة', 'تبدأ رحلة الحج من مكة إلى منى ثم عرفات فمزدلفة ثم العودة إلى منى ومكة. المسافة من المسجد الحرام إلى عرفات نحو 20 كم.', 'haram', 'arafat', false, 'mina', 16),
      still('يوم التروية: الإحرام بالحج', 'في الثامن من ذي الحجة يحرم المتمتع بالحج من مكانه ضحى ويلبّي.', 'haram', () => [V3(30, 6, -30), V3(0, 4, 0)], 'لَبَّيْكَ اللَّهُمَّ حَجًّا', P.dua, { pos: V3(22, 0, -18), rot: Math.atan2(22, 18) }, 8),
      { ...mapTravel('التوجّه إلى منى', 'يتوجه الحجاج إلى منى فيصلون بها الظهر والعصر والمغرب والعشاء والفجر قصراً بلا جمع.', 'haram', 'mina', false, 'mina', 12, 'لَبَّيْكَ اللَّهُمَّ لَبَّيْكَ'), note: 'القصر والجمع في المشاعر للمسافر سفر قصر. أما أهل مكة ونحوهم فيتمّون ولا يجمعون.' },
      still('المبيت بمنى', 'يبيت الحجاج ليلة التاسع في منى مع الإكثار من التلبية والذكر.', 'mina', () => [V3(30, 30, 80), V3(0, 3, 0)], 'لَبَّيْكَ لَا شَرِيكَ لَكَ لَبَّيْكَ', P.stand, { pos: V3(0, 0, 0), rot: 0 }, 9),
      mapTravel('يوم عرفة: المسير إلى عرفات', 'بعد طلوع شمس التاسع يسير الحجاج إلى عرفة؛ والوقوف بها ركن الحج الأعظم.', 'mina', 'arafat', false, 'arafat', 12, null, ['الْحَجُّ عَرَفَةُ', 'رواه الترمذي (٨٨٩) والنسائي وابن ماجه']),
      still('الوقوف بعرفة', 'يصلي الظهر والعصر جمعاً وقصراً، ثم يتفرغ للذكر والدعاء مستقبلاً القبلة رافعاً يديه حتى غروب الشمس.', 'arafat', () => [V3(-60, 40, 160), V3(30, 20, -40)], 'لَا إِلَهَ إِلَّا اللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ، لَهُ الْمُلْكُ وَلَهُ الْحَمْدُ، وَهُوَ عَلَى كُلِّ شَيْءٍ قَدِيرٌ', P.dua, { pos: V3(-10, 0, 40), rot: 0 }, 14),
      mapTravel('النفرة إلى مزدلفة بعد الغروب', 'يدفع الحجاج بعد غروب الشمس إلى مزدلفة بسكينة ووقار.', 'arafat', 'muzdalifah', true, 'muzdalifah', 12),
      still('المبيت بمزدلفة', 'يصلي المغرب والعشاء جمعاً، ويبيت حتى الفجر، ثم يقف عند المشعر الحرام يدعو حتى الإسفار. ويلتقط الحصى من أي مكان.', 'muzdalifah', () => [V3(12, 4, 18), V3(0, .6, 0)], null, P.sit, { pos: V3(0, 0, 0), rot: 0 }, 11),
      mapTravel('الدفع إلى منى يوم النحر', 'يدفع قبل طلوع الشمس إلى منى لرمي جمرة العقبة.', 'muzdalifah', 'jamarat', false, 'jamarat', 10),
      stoning('رمي جمرة العقبة يوم النحر', 'يرمي جمرة العقبة وحدها بسبع حصيات متعاقبات، يكبّر مع كل حصاة، ويقطع التلبية مع أول حصاة.', 'aqaba'),
      still('الهدي والحلق — التحلل الأول', 'يذبح هديه أو يوكّل، ويقول: بسم الله، والله أكبر. ثم يحلق رأسه أو يقصّر؛ فيحلّ له كل شيء إلا النساء.', 'mina', () => [V3(8, 4, 12), V3(0, 1.2, 0)], null, P.dua, { pos: V3(0, 0, 0), rot: 0 }, 9),
      { ...still('طواف الإفاضة والسعي', 'ينزل إلى مكة فيطوف طواف الإفاضة (ركن) سبعة أشواط بلا رمل ولا اضطباع، ويشير إلى الحجر الأسود في بداية كل شوط، ثم يسعى المتمتع بين الصفا والمروة؛ فيتحلل التحلل الثاني.', 'haram', () => [V3(0, 70, 55), V3(0, 0, 0)], null, null, null, 21), free: true, run: (cap) => { mode = 'rite'; return tawafRun(me, ps, cur.haram.P, cap, { umrah: false }); } },
      stoning('أيام التشريق: رمي الجمرات الثلاث', 'في 11 و12 (و13 لمن تأخّر) يرمي بعد الزوال الصغرى ثم الوسطى ثم العقبة، كل واحدة بسبع حصيات، ويقف للدعاء بعد الأوليين.', 'all', 21),
      { ...still('طواف الوداع', 'إذا أراد السفر طاف للوداع سبعة أشواط بلا سعي، ليكون آخر عهده بالبيت. تقبّل الله منا ومنكم.', 'haram', () => [V3(-30, 20, 40), V3(0, 5, 0)], null, null, null, 14), free: true, run: (cap) => { mode = 'rite'; return tawafRun(me, ps, cur.haram.P, cap, { umrah: false }); } },
    ];
    steps[1].rules = 1; steps.forEach((s, i) => { s.ih = i > 0 && i < 10; }); femText(steps); steps.forEach(s => { s._setStage = () => setStage(s.stage); });
    $('#eyesBtn').hidden = true;
  }

  // ----- تشغيل الخطوات -----
  const cap = $('#simCap');
  function renderSteps() {
    $('#simSteps').innerHTML = steps.map((s, i) => `${s.rk && (!i || steps[i - 1].rk !== s.rk) ? `<span class="sim-rk">${s.badge.split(' من')[0]}</span>` : ''}<button data-i="${i}" class="${i === si ? 'on' : ''}">${arNum(i + 1)}. ${esc(s.t)}</button>`).join('');
    $$('#simSteps button').forEach(b => b.onclick = () => go(+b.dataset.i));
    centerIn($('#simSteps button.on'));
  }
  // ---------- محظورات الإحرام: تظهر من نفسها عند الإحرام من الميقات ----------
  let ruT = 0, ruSeen = false; const ruEl = $('#ihCard'), ruPill = $('#ihPill');
  function rules(on, w = WHOIS) {
    clearTimeout(ruT); ruEl.hidden = !on; ruPill.hidden = on || !current?.ih; if (!on) return; ruSeen = true;
    const li = (a, i) => `<li><i>${arNum(i + 1)}</i><div><b>${esc(a[0])}</b><small>${esc(a[1])}</small></div></li>`, n = RULES.both.length;
    ruEl.innerHTML = `<div class="ih-in"><header><div><h3>محظورات الإحرام</h3><p>${esc(RULES.intro[w])}</p></div><button data-x3 aria-label="إغلاق">${ICON.x}</button></header>
      <div class="ih-b"><h4>على الرجل والمرأة</h4><ol>${RULES.both.map(li).join('')}</ol>
      <h4>${w === 'f' ? 'على المرأة خاصة' : 'على الرجل خاصة'}</h4><ol class="own">${RULES[w].map((a, i) => li(a, n + i)).join('')}</ol>
      <h4>من وقع في شيء منها</h4><ul class="fid">${RULES.fid.map(x => `<li><b>${esc(x[0])}:</b> ${esc(x[1])}</li>`).join('')}</ul>
      <p class="ih-src">${esc(RULES.src)}</p></div>
      <footer><button class="main" data-x3>${w === 'f' ? 'فهمتُ، نكمل العمرة'.replace('العمرة', store.get('simScene') === 'hajj' ? 'الحج' : 'العمرة') : 'فهمت، نكمل ' + (store.get('simScene') === 'hajj' ? 'الحج' : 'العمرة')}</button><button data-say3 aria-label="استمع">${ICON.voice}<span>استمع</span></button><button data-w3>${w === 'f' ? 'للرجل' : 'للمرأة'}</button></footer></div>`;
    ruEl.onclick = (e) => { const b = e.target.closest('button'); if (e.target === ruEl || b?.dataset.x3 != null) { N.stop(); rules(false); return; } if (b?.dataset.w3 != null) rules(true, w === 'f' ? 'm' : 'f'); if (b?.dataset.say3 != null) N.speak(rulesText(w)); };
  }
  ruPill.onclick = () => rules(true);
  function rulesFor(s) { clearTimeout(ruT); rules(false); if (s.rules && !ruSeen) { const f = () => { if (current !== s) return; if (document.querySelector('.sim-nt')) ruT = setTimeout(f, 400); else rules(true); }; ruT = setTimeout(f, 1900 / Math.max(1, speed)); } }
  function go(i) {
    // التنقل يدوي فقط: لا تلتف القائمة ولا تنتقل الخطوات من تلقاء نفسها
    si = Math.max(0, Math.min(steps.length - 1, i)); st = 0; stepDone = false;
    stepObjs.forEach(o => o.parent?.remove(o)); stepObjs.length = 0; $('#simToast').hidden = true;
    const s = steps[si];
    if (!s.free && speed > 4) setSpeed(1);   // ×8 و×16 للطواف والسعي فقط
    s._setStage?.();
    let extra = ''; $('#snX').innerHTML = '';
    const setExtra = (h) => { if (h === extra) return; extra = h; paint(); $('#snX').innerHTML = h || ''; };
    const paint = () => { cap.innerHTML = `<div class="sim-count">الخطوة ${arNum(si + 1)} من ${arNum(steps.length)}${s.badge ? ` · ${s.badge}` : ''}</div><b>${esc(s.t)}</b> ${extra}<div>${esc(s.d)}</div>${s.note ? `<div class="sim-note">${s.note}</div>` : ''}${s.say ? `<div class="say">${esc(s.say)}</div>` : ''}${mamum(s)}${hadithOf(s)}${s.html || ''}<div class="sim-done" id="simDone" hidden>اكتملت حركة هذه الخطوة — ${si < steps.length - 1 ? 'اضغط «التالي» للمتابعة' : 'هذه آخر خطوة'}</div>`; };
    paint();
    eng.follow = null; eng.hold = !!s.hold;
    current = s;
    const r = s.run?.(setExtra);
    stepUpd = typeof r === 'function' ? r : null;
    if (s.cam && (eng.mode === 'guided' || eng.mode === 'orbit')) { const [p, tg] = s.cam(); eng.flyTo(p, tg, 1.4); }
    rulesFor(s); renderSteps(); paintNav();
    $('#sPrev').disabled = si === 0; $('#sNext').disabled = si === steps.length - 1;
    narrate(s);
  }
  function paintPrayer() { $$('#simPrayer button').forEach(b => { const on = b.dataset.p === prayer; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); }); }
  function paintNav() {
    const n = $('#simNav'), s = current; n.hidden = !!xp || !s || !['guided', 'orbit'].includes(eng.mode); if (!s) return;
    $('#snI').textContent = `${arNum(si + 1)} / ${arNum(steps.length)}${s.badge ? ` · ${PRAYERS[prayer].n} · ${s.badge}` : ''}`; $('#snT').textContent = s.t; $('#snB').style.width = `${(si + 1) / steps.length * 100}%`;
    $('#snD').innerHTML = `<p>${esc(s.d)}</p>${s.say ? `<p class="sn-s">${esc(s.say)}</p>` : ''}${mamum(s)}${hadithOf(s)}${s.note ? `<p class="sn-n">${s.note}</p>` : ''}`; $('#snD').scrollTop = 0;
    n.querySelector('.sn-p').disabled = si === 0; n.querySelector('.sn-n').disabled = si === steps.length - 1;
    n.querySelector('[data-v]').classList.toggle('on', !!$('#vOn')?.checked); const wt = n.querySelector('[data-wt]'); wt.hidden = store.get('simScene') !== 'wudu'; wt.classList.toggle('on', store.get('simSound', true)); n.querySelector('[data-pl]').innerHTML = playing ? ICON.pause : ICON.play;
  }
  // ---------- الشرح الصوتي ----------
  const sayText = (s) => `${s.t}. ${s.vd || s.d}${s.say && !SILENT.test(s.t) ? (/:$/.test(s.d) ? ' ' : WHOIS === 'f' ? ' وتقول: ' : ' ويقول: ') + s.say.replace(/×[٠-٩0-9]+/g, '').replace(/\s*—?\s*الْحَمْدُ لِلَّهِ رَبِّ.*$/, '') : ''}`;
  function narrate(s) {
    N.stop(); PL.stop();
    if (!$('#vOn')?.checked) return;
    const ok = N.speak(sayText(s));
    if (!ok) { $('#vNote').textContent = 'تعذّر تشغيل الصوت لهذه الخطوة. الشرح مكتوب أعلاه.'; }
  }
  function fillVoices() {
    const sel = $('#vSel'); if (!sel) return;
    const vs = N.arabicVoices().filter(v => !N.isFemale(v)), dev = N.useDevice(), chosen = N.pickVoice();
    sel.innerHTML = `<option value="">صوت الموقع (الأوضح)</option>${vs.map(v => `<option value="${esc(v.voiceURI)}" ${dev && chosen?.voiceURI === v.voiceURI ? 'selected' : ''}>صوت الجهاز: ${esc(v.name)}</option>`).join('')}`;
  }
  cap.addEventListener('click', (e) => { const ad = e.target.closest('[data-adab]'); if (ad) { const l = cap.querySelector('.sim-adab'); if (l) { l.hidden = !l.hidden; store.set('simAdab', !l.hidden); ad.classList.toggle('on', !l.hidden); } return; } });
  N.onVoices(fillVoices);
  $('#vSel')?.addEventListener('change', (e) => { store.set('narratorSrc', e.target.value ? 'device' : 'site'); if (e.target.value) store.set('narratorVoice', e.target.value); $('#vNote').textContent = ''; if ($('#vOn').checked && current) narrate(current); });
  $('#vOn')?.addEventListener('change', async (e) => {
    const el = e.target; if (el.checked && !N.useDevice() && !xp) { const k = await N.gateVoice('sim-' + store.get('simScene'), 'الشرح الصوتي لهذا المشهد', steps.map(sayText)); if (!k) { el.checked = false; paintNav(); } }
    store.set('narratorOn', el.checked); if (el.checked && current) narrate(current); else N.stop();
  });
  if ($('#vOn')) $('#vOn').checked = !!store.get('narratorOn');
  const tickSteps = (dt) => {
    if (!current) return;
    if (current.free) {   // خطوة بزمن حقيقي: تُدير حركتها بنفسها حتى تكتمل
      if (stepUpd?.(playing ? dt * speed : 0) && !stepDone) { stepDone = true; const d = $('#simDone'); if (d) d.hidden = false; }
      return;
    }
    if (playing && !stepDone) st = Math.min(current.dur, st + dt * speed);
    const k = Math.min(1, st / current.dur);
    stepUpd?.(st, k);
    // عند اكتمال حركة الخطوة يبقى المشهد عند آخر وضع وينتظر ضغط المستخدم
    if (!stepDone && st >= current.dur) { stepDone = true; const d = $('#simDone'); if (d) d.hidden = false; }
  };
  // نحافظ على مُحدِّث الخطوات حتى بعد إعادة بناء المحطات
  const origClear = eng.clear.bind(eng);
  eng.clear = () => { origClear(); eng.updaters.add(tickSteps); };

  // ----- تحميل المجسمات المنفصلة قبل بناء المشهد -----
  // المكان ثم من يؤدّي (m رجل، f امرأة). الملفات المنتهية بـ .bin حركات أو أقمشة
  const PLACE = { wudu: ['wudu'], tayammum: [], janazah: ['mosque'], salah: ['mosque'], umrah: ['kaaba', 'haram_env', 'masa', 'makkah', 'makkah_city', 'haram'], hajj: ['kaaba', 'haram_env', 'masa', 'mashaer', 'makkah', 'makkah_city', 'mashaer_real', 'haram'], explore: ['kaaba', 'haram_env', 'masa', 'makkah', 'makkah_city', 'haram'] };
  const HAJI = { m: ['human', 'torso', 'dress_ihram.bin', 'dress_idtiba.bin', 'crowd.bin'], f: ['human_f', 'torso', 'dress_fem.bin', 'crowd.bin'] };
  const PEOPLE = { wudu: { m: ['human', 'khuff', 'moves.bin'], f: ['human_f', 'khuff_f', 'moves_f.bin'] }, tayammum: { m: ['human', 'moves.bin'], f: ['human_f', 'moves_f.bin'] }, salah: { m: ['human', 'human_row', 'salah.bin'], f: ['human_f', 'torso', 'dress_fem.bin'] }, janazah: { m: ['human', 'human_row'], f: ['human', 'human_row', 'human_f', 'torso', 'dress_fem.bin'] }, umrah: HAJI, hajj: { m: [...HAJI.m, 'dress_thobe.bin'], f: HAJI.f }, explore: HAJI };
  const NEED = (n, w) => [...PLACE[n], ...PEOPLE[n][w]], isBin = (k) => k.endsWith('.bin'), glK = (k) => k.replace('.bin', '');
  const BIN = { moves: readMoves, moves_f: readMoves, crowd: openCrowd, salah: async (b) => { const c = loadCloth(b); c.head = await c.head; c.nv = c.head.nv; await c.clips.get('takbir'); return c; } };
  const getBin = async (k) => { const b = await (await fetchPack(`assets/models/${k}`)).arrayBuffer(); GL[glK(k)] = await (BIN[glK(k)] || loadDress)(b); };
  const DATA = { wudu: [], tayammum: [], janazah: [], salah: [],
    umrah: ['haram_layout', 'makkah_real'], hajj: ['haram_layout', 'makkah_real', 'mashaer_real'], explore: ['haram_layout', 'makkah_real'] };
  // من يؤدّي العبادة، وما على قدميه
  const WHO = { wudu: 1, tayammum: 1, salah: 1, janazah: 1, umrah: 1, hajj: 1, explore: 1 }, FEM = { tayammum: 1, salah: 1, janazah: 1, umrah: 1, hajj: 1, explore: 1 }, opt = { get who() { return FEM[store.get('simScene')] && store.get('simWho') === 'f' ? 'f' : 'm'; }, get feet() { const f = store.get('simFeet'); return f === 'khuff' || f === 'sock' ? f : 'bare'; }, get cong() { return store.get('simCong') === 'solo' ? 'solo' : 'cong'; } };
  function paintOpts(name) { const el = $('#simOpts'), wb = $('#simWhoB'); el.hidden = !WHO[name]; wb.hidden = !FEM[name] || name === 'explore'; wb.lastElementChild.textContent = opt.who === 'f' ? 'امرأة' : 'رجل'; $$('.seg', el).forEach(g => { const o = g.dataset.o; g.hidden = o === 'feet' ? name !== 'wudu' : o === 'cong' ? name !== 'salah' : !FEM[name]; g.querySelectorAll('button').forEach(b => { const on = b.dataset.k === opt[o]; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); }); }); }
  $('#simOpts').onclick = async (e) => { const b = e.target.closest('button'); if (!b) return; const o = b.parentNode.dataset.o; if (opt[o] === b.dataset.k) return; store.set({ who: 'simWho', feet: 'simFeet', cong: 'simCong' }[o], b.dataset.k); const n = store.get('simScene'), i = si; await load(n); if (n === 'explore') return; if (o === 'feet') { const m = steps.findIndex(x => x.id === 'mash' || x.id === 'footR'); if (m > 0) go(m); } else go(Math.min(i, steps.length - 1)); };
  $('#simWhoB').onclick = () => $(`#simOpts [data-o=who] [data-k=${opt.who === 'f' ? 'm' : 'f'}]`).click();
  const kit = () => ({ eng, GL, Sister, buildMosque, skyDome, low: QLEVEL === 'low', toast, who: opt.who, feet: opt.feet, soundOn: () => store.get('simSound', true), ctl: { playing: () => playing, speed: () => speed } });
  const NEW = { wudu: () => wuduScene(kit()), tayammum: () => tayammumScene(kit()), janazah: () => janazahScene(kit()), salah: () => salahScene({ ...kit(), prayer, cong: opt.cong === 'cong', cloth: GL.salah }) };
  let xp = null;   // وضع «استكشف مكة» النشط
  let simple = false, loadTok = 0;
  async function ensureModels(name) {
    const need = simple ? [] : NEED(name, opt.who).filter(k => !GL[glK(k)]);
    if (!need.length) return true;
    // أول دخول للمشهد: يُسأل عن تحميل ملفاته، ثم يعمل دون إنترنت
    const FN = (k) => (k === 'haram' && QLEVEL === 'high' ? 'haram_hd' : k === 'kaaba' ? 'kaaba_fab' : k) + '.glb';
    const files = [...new Set([...NEED(name, 'm'), ...(FEM[name] ? NEED(name, 'f') : [])])].map(k => `assets/models/${isBin(k) ? k : FN(k)}`).concat(DATA[name].map(k => `assets/data/${k}.json`), name === 'hajj' ? ['assets/env/quarry_01_1k.hdr', 'assets/env/moonless_golf_1k.hdr'] : name === 'wudu' ? ['assets/models/wudu_lm.jpg'] : PEOPLE[name] === HAJI ? ['assets/env/quarry_01_1k.hdr'] : []);
    const okd = await gate({ id: 'sim-' + name, title: { wudu: 'محاكاة الوضوء', tayammum: 'محاكاة التيمم', janazah: 'محاكاة صلاة الجنازة', salah: 'محاكاة الصلاة', umrah: 'محاكاة العمرة', hajj: 'محاكاة الحج', explore: 'استكشف مكة' }[name] || 'المحاكاة', paths: files });
    if (dead) return false; if (!okd) { if (!location.hash.startsWith('#sim3d')) return false; $('#simLoad').hidden = false; $('#simLoadT').textContent = 'لم تُحمَّل ملفات المشهد'; $('#simLoadErr').hidden = false; $('#simLoadMsg').textContent = navigator.onLine ? 'اضغط لتحميلها متى شئت.' : 'اتصل بالنت لتحميلها مرة واحدة.'; $('#simRetry').textContent = 'حمّل الآن'; $('#simSimple').hidden = true; return new Promise(res => { $('#simRetry').onclick = () => { $('#simLoadErr').hidden = true; res(ensureModels(name)); }; }); }
    const ov = $('#simLoad'), bar = $('#simLoadBar'), txt = $('#simLoadTxt');
    ov.hidden = false; $('#simLoadErr').hidden = true; $('#simLoadT').textContent = 'جارٍ تحميل المجسمات ثلاثية الأبعاد…';
    try {
      const FILE = (k) => (k === 'haram' && QLEVEL === 'high' ? 'haram_hd' : k === 'kaaba' ? 'kaaba_fab' : k) + '.glb';   // الكعبة من مجسم Mostafa 1001 (CC BY 4.0)   // الحرم الفخم للأجهزة القوية
      const mesh = need.filter(k => !isBin(k)), bins = Promise.all(need.filter(isBin).map(getBin)); bins.catch(() => {});
      const got = await AS.loadAll(mesh.map(FILE), (k) => { bar.style.width = `${Math.round(k * 100)}%`; txt.textContent = `${arNum(Math.round(k * 100))}٪`; });
      mesh.forEach(k => { GL[k] = got[FILE(k)]; });
      await bins;
      if (name === 'wudu' && !GL.wuduLM) { const u = URL.createObjectURL(await (await fetchPack('assets/models/wudu_lm.jpg')).blob()); const tx = GL.wuduLM = await new THREE.TextureLoader().loadAsync(u); tx.flipY = false; tx.colorSpace = THREE.SRGBColorSpace; tx.channel = 1; tx.anisotropy = 4; URL.revokeObjectURL(u); }
      if (GL.haram && !GL.haramLayout) GL.haramLayout = await fetchPack('assets/data/haram_layout.json').then(r => r.ok ? r.json() : null).catch(() => null);
      if (GL.makkah_city && !GL.makkahReal) GL.makkahReal = await fetchPack('assets/data/makkah_real.json').then(r => r.ok ? r.json() : null).catch(() => null);
      if (GL.mashaer_real && !GL.mashaerReal) GL.mashaerReal = await fetchPack('assets/data/mashaer_real.json').then(r => r.ok ? r.json() : null).catch(() => null);
      ov.hidden = true;
      return true;
    } catch (e) {
      console.warn(e);
      $('#simLoadT').textContent = 'تعذّر تحميل المجسمات';
      $('#simLoadMsg').textContent = 'تحقق من اتصالك ثم أعد المحاولة، أو تابع بمشهد مبسّط.';
      $('#simLoadErr').hidden = false;
      return new Promise(res => {
        $('#simRetry').onclick = () => res(ensureModels(name));
        $('#simSimple').onclick = () => { simple = true; ov.hidden = true; res(true); };
      });
    }
  }
  // بطاقة أول مرة: المشهد توضيح مبسّط. واحدة لمحاكاة العبادات وواحدة للمناسك ومكة
  const NOTE = { learn: 'هذا توضيح مبسّط يعينك على التعلّم، وقد يختلف عن الواقع في بعض التفاصيل. وما أشكل عليك فاسأل عنه أهل العلم.',
    place: 'هذا توضيح مبسّط، والأماكن والمسافات تقريبية، وقد تختلف الطرق والزحام عمّا تراه هنا. اتبع اللوحات وتعليمات المنظمين هناك، واسأل أهل العلم عمّا أشكل عليك.' };
  function firstNote(name) {
    const k = ['umrah', 'hajj', 'explore'].includes(name) ? 'place' : 'learn', seen = store.get('simNote', {}); if (seen[k] || document.querySelector('.sim-nt')) return;
    const m = modal('قبل أن تبدأ', `<p>${NOTE[k]}</p><button class="btn primary block" data-x>فهمت</button>`); m.el.classList.add('sim-nt');
    m.el.addEventListener('click', (e) => { if (e.target === m.el || e.target.closest('[data-x]')) store.set('simNote', { ...store.get('simNote', {}), [k]: 1 }); });
  }
  async function load(name) {
    store.set('simScene', name);
    $$('#simTabs button').forEach(b => b.classList.toggle('on', b.dataset.s === name));
    // العنوان يتبع المشهد، فتعمل القائمة وزر الرجوع على ما هو مفتوح فعلاً
    if (location.hash.startsWith('#sim3d') && location.hash !== '#sim3d-' + name) history.replaceState(history.state, '', '#sim3d-' + name);
    const tok = ++loadTok; WHOIS = opt.who;
    await ensureModels(name);
    if (dead || tok !== loadTok || !eng.running) return;
    current = null; stepUpd = null; N.stop(); PL.stop(); ruSeen = false; rules(false);
    const fromXp = !!xp; xp?.destroy(); xp = null;
    $('#simPanel').hidden = name === 'explore'; $('#simPrayer').hidden = name !== 'salah'; paintPrayer(); paintOpts(name); $('#simNav').hidden = true;
    camKey = name === 'salah' || NEW[name] ? 'simCamSalah' : 'simCamView'; eng.camView = store.get(camKey, name === 'salah' || NEW[name] ? 'far' : 'near'); eng.hold = false;
    eng.freeDrag = name === 'explore';
    setCrowdHero(null);
    if (name === 'explore') {
      xp = mountExplore({ low: QLEVEL === 'low', eng, host, GL, buildHaram, makePerson, poser, walkCycle, P, label, canvasTex, toast, setMode, N, store, esc, arNum, $, $$, openScene, youTag });
      firstNote(name); return;
    }
    setSpeed(1); $('#eyesBtn').textContent = { wudu: 'بعين المتوضئ', tayammum: 'بعين المتيمم' }[name] || 'منظور المصلّي';
    if (NEW[name] && !simple) { eng.clear(); steps = NEW[name](); $('#eyesBtn').hidden = false; }
    else if (name === 'salah') loadSalah(); else if (name === 'umrah') loadUmrah(); else loadHajj();
    eng.updaters.add(tickSteps);
    setMode(eng.mode === 'eyes' && name !== 'salah' && !NEW[name] ? 'guided' : fromXp || eng.mode === 'fp' ? 'guided' : eng.mode);
    go(0); firstNote(name);
  }
  // فتح خطوة محددة من مشهد آخر (من «استكشف مكة» إلى جولة العمرة مثلاً)
  async function openScene(name, i = 0) { await load(name); if (name !== 'explore') { setMode('guided'); go(i); } host.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
  function setMode(m) {
    // من «بعينيه» إلى دخول المشهد: نقف حيث كانت الكاميرا، لا داخل الشخص
    if (m === 'fp' && eng.mode === 'eyes' && current?.cam) { const [p, tg] = current.cam(); eng.fly = null; eng.camera.position.copy(p); eng.camera.lookAt(tg); }
    eng.setMode(m);
    $$('#simModes [data-m]').forEach(b => b.classList.toggle('on', b.dataset.m === m));
    $('#simHint').hidden = m !== 'fp'; paintNav();
    if (m === 'fp') { const p = eng.camera.position; p.y = eng.fp.ground(p.x, p.z) + eng.fp.eye; }
    if ((m === 'guided' || m === 'orbit') && current?.cam) { const [p, tg] = current.cam(); eng.flyTo(p, tg, 1); }
  }
  $$('#simTabs button').forEach(b => b.onclick = () => load(b.dataset.s));
  $$('#simModes [data-m]').forEach(b => b.onclick = () => setMode(b.dataset.m));
  $('#sPrev').onclick = () => go(si - 1);
  $('#sNext').onclick = () => go(si + 1);
  $('#sPlay').onclick = (e) => { playing = !playing; e.currentTarget.innerHTML = playing ? `${ICON.pause}<span>إيقاف الحركة</span>` : `${ICON.play}<span>متابعة الحركة</span>`; paintNav(); };
  $('#sReplay').onclick = () => go(si);
  // لوحة المفاتيح: الأسهم للتنقل بين الخطوات (عدا وضع دخول المشهد حيث تُستخدم للحركة)
  const onKey = (e) => {
    if (eng.mode === 'fp' || /INPUT|SELECT|TEXTAREA/.test(document.activeElement?.tagName)) return;
    if (e.key === 'ArrowLeft' || e.key === 'PageDown') { e.preventDefault(); go(si + 1); }
    if (e.key === 'ArrowRight' || e.key === 'PageUp') { e.preventDefault(); go(si - 1); }
  };
  document.addEventListener('keydown', onKey);
  // عند الدخول إلى المشهد نُمرّر الصفحة ليظهر المشهد كاملاً
  $('#simModes [data-m="fp"]').addEventListener('click', () => host.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  const setSpeed = (v) => { speed = eng.pace = v; $('#sSpeed').value = String(v).replace('0.5', '.5'); $('#simNav [data-sp]').textContent = `×${v}`; $('#simNav [data-sp]').classList.toggle('on', v !== 1); };
  eng.pace = 1; $('#sSpeed').onchange = (e) => setSpeed(+e.target.value);
  // ----- شريط التنقل داخل المشهد -----
  const nav = $('#simNav');
  nav.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
    if ('skip' in d) rite?.skip();
    else if (d.n) go(si + +d.n);
    else if ('v' in d) { const c = $('#vOn'); c.checked = !c.checked; c.dispatchEvent(new Event('change')); paintNav(); }
    else if ('wt' in d) { const o = !store.get('simSound', true); store.set('simSound', o); toast(o ? 'صوت الماء: يعمل' : 'صوت الماء: مغلق', 1500); paintNav(); }
    else if ('pl' in d) $('#sPlay').click();
    else if ('re' in d) go(si);
    else if ('sp' in d) { const L = current?.free ? [1, 2, 4, 8, 16] : [1, 2, 4, .5]; setSpeed(L[(L.indexOf(speed) + 1) % L.length]); }
    else if ('fs' in d) { const on = host.classList.toggle('sim-max'); document.body.classList.toggle('sim-max-on', on); d.on = on ? 1 : ''; eng.resize(); }
    else if ('x2' in d) { const o = $('#snD'); o.hidden = !o.hidden; b.setAttribute('aria-expanded', !o.hidden); nav.classList.toggle('open', !o.hidden); }
  });
  // سحب الإصبع على المشهد: لليمين = التالي، ولليسار = السابق (كتقليب الكتاب العربي)
  let sw = null;
  const cv = eng.renderer.domElement;
  cv.addEventListener('pointerdown', (e) => { sw = sw ? { bad: 1 } : { x: e.clientX, y: e.clientY, t: performance.now() }; });
  const swEnd = (e) => { const s0 = sw; sw = null; if (!s0 || s0.bad || eng.mode !== 'guided' || xp || !current || e.type === 'pointercancel') return; const dx = e.clientX - s0.x, dy = e.clientY - s0.y; if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.6 && performance.now() - s0.t < 900) go(si + (dx > 0 ? 1 : -1)); };
  cv.addEventListener('pointerup', swEnd); cv.addEventListener('pointercancel', swEnd);
  $$('#simPrayer button').forEach(b => b.onclick = () => { prayer = b.dataset.p; store.set('simPrayer', prayer); paintPrayer(); if (store.get('simScene') === 'salah') load('salah'); });
  const onVis = () => { if (document.hidden) eng.clock.stop(); else eng.clock.start(); };
  document.addEventListener('visibilitychange', onVis);
  // في الجوال يملأ المشهد الشاشة من أول فتحه، فتظهر أزراره كاملة
  load(scene0).then(() => { if (scrollY < 40 && matchMedia('(max-width: 960px), (pointer: coarse)').matches && host.isConnected) host.scrollIntoView({ behavior: 'smooth', block: 'start' }); });
  // واجهة للاختبار الآلي
  window.__sim = { eng, go: (i) => go(i), load, setMode, stop: () => { playing = false; }, get xp() { return xp; }, get said() { return steps.map(sayText); } };
  return () => { dead = true; loadTok++; document.body.classList.remove('sim-max-on'); unTry(); xp?.destroy(); N.stop(); PL.stop(); document.removeEventListener('keydown', onKey); document.removeEventListener('visibilitychange', onVis); eng.fp.cleanup(); eng.dispose(); delete window.__sim; };
}
