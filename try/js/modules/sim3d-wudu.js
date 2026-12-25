// =====================================================================
//  محاكاة الوضوء: مَيضأة رخامية بإضاءة مخبوزة، وشخص واقعي يغسل كل عضو،
//  والماء يجري عند أخذ الغرفة فقط ثم يقف، والبلل يظهر بقدر ما بلغه الغسل.
// =====================================================================
import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { Human } from './sim3d-human.js';

const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp = THREE.MathUtils.clamp, lerp = THREE.MathUtils.lerp;
const ss = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const OUT = V3(0, .992, -.64), WATER_Y = -.108;   // فوهة الصنبور وسطح القناة

// ---------------------------------------------------------------------
//  الماء: خيط الصنبور، وما ينساب من الأعضاء، والرذاذ، وسطح القناة، وصوته
// ---------------------------------------------------------------------
const STREAM_V = `varying vec3 vN, vV; varying float vH; uniform float uT, uL, uR0;
void main() { vec3 p = position; float h = -p.y; float r = mix(1., .70, smoothstep(0., 1., h)); float a = atan(p.z, p.x);
  float w = sin(h * uL * 62. - uT * 38. + a * 2.) * .10 + sin(h * uL * 27. - uT * 23. + a) * .07; p.xz *= r * (1. + w * smoothstep(.02, .5, h));
  p.x += sin(h * uL * 15. - uT * 8.) * .16 * h; p.z += cos(h * uL * 12. - uT * 7.) * .12 * h;
  vec4 mv = modelViewMatrix * vec4(p, 1.); vN = normalize(normalMatrix * vec3(normal.x, 0., normal.z)); vV = -mv.xyz; vH = h; gl_Position = projectionMatrix * mv; }`;
const STREAM_F = `varying vec3 vN, vV; varying float vH; uniform float uT, uL, uA; uniform vec3 uK;
void main() { vec3 V = normalize(vV); float n = sin(vH * uL * 130. - uT * 62. + vN.x * 5.) * .5 + .5; vec3 N = normalize(vN + vec3((n - .5) * .7, (n - .5) * .25, 0.));
  float nv = abs(dot(N, V)), f = pow(1. - nv, 1.8); vec3 R = reflect(-V, N); float s = pow(max(dot(R, normalize(vec3(-.35, .75, .55))), 0.), 26.) + .7 * pow(max(dot(R, normalize(vec3(.5, .6, .6))), 0.), 40.);
  vec3 c = mix(vec3(.42, .54, .58), vec3(1.05, 1.08, 1.1), f) * uK + s * 2.2; float a = .30 + f * .62 + s * .9 + n * .14; gl_FragColor = vec4(c, clamp(a, 0., .94) * uA);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
class Stream {
  constructor(S, r) {
    this.r = r; this.a = 0; const g = new THREE.CylinderGeometry(1, 1, 1, 12, 22, true).translate(0, -.5, 0);
    this.U = { uT: { value: 0 }, uL: { value: .3 }, uA: { value: 1 }, uR0: { value: r }, uK: { value: new THREE.Color(1, 1, 1) } };
    this.m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: this.U, vertexShader: STREAM_V, fragmentShader: STREAM_F, transparent: true, depthWrite: false })); this.m.renderOrder = 4; this.m.frustumCulled = false; S.add(this.m);
  }
  set(p, y1, a, t) { this.m.visible = a > .02 && p.y - y1 > .004; if (!this.m.visible) return; const L = p.y - y1; this.m.position.copy(p); this.m.scale.set(this.r * (.55 + .45 * a), L, this.r * (.55 + .45 * a)); this.U.uL.value = L; this.U.uT.value = t; this.U.uA.value = a; }
}
export class Drops {   // قطرات بفيزياء بسيطة
  constructor(S, n = 200, col = 0xe8f4f6) {
    this.n = n; this.i = 0; const g = new THREE.IcosahedronGeometry(1, 1), m = new THREE.MeshStandardMaterial({ color: col, roughness: .04, metalness: 0, transparent: true, opacity: .72, envMapIntensity: 1.6 });
    this.m = new THREE.InstancedMesh(g, m, n); this.m.frustumCulled = false; this.m.renderOrder = 5; this.m.castShadow = false; S.add(this.m); this.p = Array.from({ length: n }, () => ({ l: 0, p: V3(), v: V3(), r: 0, y: WATER_Y })); this.M = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.s = V3(); this.up = V3(0, 1, 0); this.d = V3();
    for (let i = 0; i < n; i++) this.m.setMatrixAt(i, this.M.makeScale(0, 0, 0));
  }
  add(p, v, r, y = WATER_Y) { const q = this.p[this.i = (this.i + 1) % this.n]; q.l = 1.4; q.p.copy(p); q.v.copy(v); q.r = r; q.y = y; }
  update(dt, onHit) {
    for (let i = 0; i < this.n; i++) { const q = this.p[i]; if (q.l <= 0) { if (q.r) { q.r = 0; this.m.setMatrixAt(i, this.M.makeScale(0, 0, 0)); } continue; }
      q.l -= dt; q.v.y -= 9.8 * dt; q.p.addScaledVector(q.v, dt); if (q.p.y < q.y) { onHit?.(q); q.l = 0; continue; }
      const sp = q.v.length(), st = 1 + Math.min(1.8, sp * .42); this.d.copy(q.v).multiplyScalar(1 / Math.max(sp, 1e-4)); this.q.setFromUnitVectors(this.up, this.d); this.s.set(q.r / Math.sqrt(st), q.r * st, q.r / Math.sqrt(st)); this.m.setMatrixAt(i, this.M.compose(q.p, this.q, this.s)); }
    this.m.instanceMatrix.needsUpdate = true;
  }
}
class Channel {   // سطح ماء القناة
  constructor(S) {
    this.i = 0; this.U = { uT: { value: 0 }, uR: { value: Array.from({ length: 10 }, () => new THREE.Vector4(0, 0, 99, 0)) } };
    const m = this.mat = new THREE.MeshStandardMaterial({ color: 0x5f8f90, roughness: .05, metalness: 0, transparent: true, opacity: .52 });
    m.onBeforeCompile = (s) => { Object.assign(s.uniforms, this.U); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = (modelMatrix * vec4(position, 1.)).xyz;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vW; uniform float uT; uniform vec4 uR[10];').replace('#include <normal_fragment_maps>', `
        { vec2 g = vec2(sin(vW.x * 23. + uT * 1.7 + vW.z * 9.) + sin(vW.x * 51. - uT * 2.6 + vW.z * 31.) * .6, cos(vW.z * 41. - uT * 2.1 + vW.x * 13.) + sin(vW.z * 67. + uT * 3.1) * .5) * .035;
          for (int i = 0; i < 10; i++) { vec2 d = vW.xz - uR[i].xy; float l = length(d), a = uR[i].z; float w = cos((l - a * .42) * 150.) * exp(-abs(l - a * .42) * 34.) * exp(-a * 2.3) * uR[i].w; g += d / max(l, .004) * w; }
          normal = normalize(normal + (viewMatrix * vec4(g.x, 0., g.y, 0.)).xyz); }`); };
    this.m = new THREE.Mesh(new THREE.PlaneGeometry(9.2, .36, 1, 1).rotateX(-Math.PI / 2), m); this.m.position.set(0, WATER_Y, -.57); this.m.renderOrder = 2; S.add(this.m);
  }
  ring(x, z, k = 1) { const r = this.U.uR.value[this.i = (this.i + 1) % 10]; r.set(x, z, 0, k); }
  update(dt, t) { this.U.uT.value = t; for (const r of this.U.uR.value) r.z += dt; }
}
class Sound {   // خرير الماء: ضجيج مرشّح يتغيّر مع موضع سقوط الماء
  constructor(get) { this.get = get; }
  start() {
    if (this.c || !(window.AudioContext || window.webkitAudioContext)) return; const c = this.c = new (window.AudioContext || window.webkitAudioContext)(), n = c.sampleRate * 3, b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0); let l = 0; for (let i = 0; i < n; i++) { const w = Math.random() * 2 - 1; l = l * .93 + w * .07; d[i] = w * .45 + l * 2.2; } for (let i = 0; i < 4000; i++) { const k = i / 4000; d[i] = d[i] * k + d[n - 4000 + i] * (1 - k); }
    const s = c.createBufferSource(); s.buffer = b; s.loop = true; const f1 = this.f = c.createBiquadFilter(); f1.type = 'bandpass'; f1.frequency.value = 1500; f1.Q.value = .55; const f2 = c.createBiquadFilter(); f2.type = 'highpass'; f2.frequency.value = 340; const g = this.g = c.createGain(); g.gain.value = 0; const lf = c.createOscillator(), lg = c.createGain(); lf.frequency.value = 6.3; lg.gain.value = 260; lf.connect(lg).connect(f1.frequency); lf.start(); s.connect(f1).connect(f2).connect(g).connect(c.destination); s.start();
  }
  update(on, y) { if (!this.c) return; const v = this.get() ? on * (.055 + .05 * ss(.9, 0, y)) : 0; this.g.gain.setTargetAtTime(v, this.c.currentTime, .12); this.f.frequency.setTargetAtTime(1150 + 900 * clamp(y, 0, 1), this.c.currentTime, .15); }
  stop() { this.c?.close().catch(() => {}); this.c = null; }
}

// ---------------------------------------------------------------------
//  الخطوات. الحركة نفسها مخبوزة في moves.bin (انظر sim3d-moves.js)
// ---------------------------------------------------------------------
const NTH = ['الأولى', 'الثانية', 'الثالثة'];
const CLIP = { niyyah: ['niyyah'], hands: ['hands'], mouth: ['mouth'], face: ['face'], armR: ['arm'], armL: ['arm', true], head: ['head'], ears: ['ears'], footR: ['footR'], footL: ['footL', true], mash: ['mash'], rules: ['dhikr'], dhikr: ['dhikr'] };
const DHIKR = 'أَشْهَدُ أَنْ لَا إِلَهَ إِلَّا اللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ، وَأَشْهَدُ أَنَّ مُحَمَّدًا عَبْدُهُ وَرَسُولُهُ';
const MASH = (n, f) => ({ id: 'mash', reg: 'mash', t: `المسح على ${n}`, d: f ? `تبلّ يديها، ثم تضع أصابعها مفرّجة على أصابع رجليها، وتمرّها على ظاهر ${n} إلى أول الساق مرة واحدة: اليمنى باليمنى، واليسرى باليسرى.` : `يبلّ يديه، ثم يضع أصابعه مفرّجة على أصابع رجليه، ويمرّها على ظاهر ${n} إلى أول الساق مرة واحدة: اليمنى باليمنى، واليسرى باليسرى.`, note: 'لا يُمسح أسفل القدم ولا عقبها. قال علي رضي الله عنه: «لو كان الدين بالرأي لكان أسفل الخف أولى بالمسح من أعلاه، وقد رأيت رسول الله ﷺ يمسح على ظاهر خفيه» (رواه أبو داود).' });
const RULES = (n, sock) => ({ id: 'rules', t: `متى يصحّ المسح على ${n}؟`, d: `يصحّ بأربعة شروط: أن يُلبسا على طهارة كاملة بالماء، وأن يكونا طاهرين ساترين للقدم مع الكعبين، وأن يكون المسح في الحدث الأصغر لا في الجنابة، وأن يكون في مدّته: يوم وليلة للمقيم، وثلاثة أيام بلياليها للمسافر.`, note: `تبدأ المدة من الحدث بعد اللبس. ويبطل المسح إذا تمّت المدة، أو ظهر بعض القدم، أو وجب الغسل. ومن تمام الشروط أن يكونا مباحين يثبتان بأنفسهما.${sock ? ' ويُشترط في الجورب أن يكون صفيقاً، أي ثخيناً ساتراً.' : ''}` });
/** نصوص الخطوات. f: للمرأة، feet: bare | khuff | sock */
export function wuduSteps(f = false, feet = 'bare') {
  const g = (m, w) => (f ? w : m), N = feet === 'khuff' ? 'الخفين' : 'الجوربين';
  return [
    { id: 'niyyah', t: 'النية والتسمية', d: g('ينوي بقلبه رفع الحدث دون أن يتلفّظ بالنية، ثم يسمّي الله، ويفتح الماء عند كل غرفة ثم يوقفه.', 'تنوي بقلبها رفع الحدث دون أن تتلفّظ بالنية، ثم تسمّي الله، وتفتح الماء عند كل غرفة ثم توقفه.'), say: 'بِسْمِ اللَّهِ', note: 'النية شرط، و<b>التسمية واجبة مع الذكر</b>، وتسقط بالنسيان. وكان النبي صلى الله عليه وسلم يتوضأ بالمُدّ (متفق عليه)، والمُدّ ملء الكفين المعتدلتين.' },
    { id: 'hands', n: 3, reg: 'hands', t: 'غسل الكفين ثلاثاً', d: g('يغسل كفيه إلى الرسغين ثلاث مرات، ويدلكهما، ويخلّل بين الأصابع.', 'تغسل كفيها إلى الرسغين ثلاث مرات، وتدلكهما، وتخلّل بين الأصابع، وتزيل ما يمنع وصول الماء كطلاء الأظافر.'), note: 'الواجب في أعضاء الوضوء غسلة واحدة تعمّ العضو، والثلاث سنّة. ومن قام من نوم الليل وجب عليه غسل كفيه ثلاثاً. ويُشترط للوضوء إزالة ما يمنع وصول الماء.' },
    { id: 'mouth', n: 3, t: 'المضمضة والاستنشاق', d: g('يأخذ الماء بكفه اليمنى فيتمضمض ويستنشق من غرفة واحدة، ثم يستنثر بيده اليسرى، يفعل ذلك ثلاثاً.', 'تأخذ الماء بكفها اليمنى فتتمضمض وتستنشق من غرفة واحدة، ثم تستنثر بيدها اليسرى، تفعل ذلك ثلاثاً.'), note: '<b>المضمضة والاستنشاق واجبان</b>، فالفم والأنف من الوجه. ' + g('ويبالغ فيهما إلا أن يكون صائماً.', 'وتبالغ فيهما إلا أن تكون صائمة.') },
    { id: 'face', n: 3, reg: 'face', t: 'غسل الوجه ثلاثاً', d: g('يغسل وجهه كله ثلاثاً: من منابت شعر الرأس إلى أسفل الذقن، ومن الأذن إلى الأذن، ويخلّل لحيته إن كانت كثيفة.', 'تغسل وجهها كله ثلاثاً: من منابت شعر الرأس إلى أسفل الذقن، ومن الأذن إلى الأذن.'), note: 'الموضع المضيء هو حدّ الوجه الواجب غسله.' },
    { id: 'armR', n: 3, reg: 'foreR', t: 'غسل اليد اليمنى إلى المرفق', d: g('يغسل يده اليمنى ثلاثاً، من أطراف الأصابع حتى يُدخل المرفق في الغسل، ويدلكها.', 'تغسل يدها اليمنى ثلاثاً، من أطراف الأصابع حتى تُدخل المرفق في الغسل.'), note: 'الكف داخلة في غسل اليد هنا، ولا يكفي غسلها أول الوضوء.' },
    { id: 'armL', n: 3, reg: 'foreL', t: 'غسل اليد اليسرى إلى المرفق', d: g('ثم يغسل يده اليسرى كذلك ثلاثاً، من أطراف الأصابع إلى المرفق.', 'ثم تغسل يدها اليسرى كذلك ثلاثاً، من أطراف الأصابع إلى المرفق.') },
    { id: 'head', reg: 'head', t: 'مسح الرأس', d: g('يبلّ يديه ثم يمسح رأسه مرة واحدة: يبدأ بمقدّم رأسه إلى قفاه، ثم يردّهما إلى الموضع الذي بدأ منه.', 'تبلّ يديها ثم تمسح رأسها من تحت خمارها مرة واحدة: تبدأ بمقدّم رأسها إلى قفاها، ثم تردّهما إلى الموضع الذي بدأت منه.'), note: g('<b>يجب مسح الرأس كله</b>، والأذنان منه. ويُمسح مرة واحدة لا ثلاثاً.', '<b>يجب مسح الرأس كله</b>، والأذنان منه. ولا يلزمها أن تمسح ما نزل من شعرها عن رأسها.') },
    { id: 'ears', reg: 'ears', t: 'مسح الأذنين', d: g('يمسح أذنيه مرة واحدة مع الرأس: يُدخل سبّابتيه في أذنيه، ويمسح ظاهرهما بإبهاميه.', 'تمسح أذنيها مرة واحدة مع الرأس: تُدخل سبّابتيها في أذنيها، وتمسح ظاهرهما بإبهاميها.'), note: 'مسح الأذنين واجب لأنهما من الرأس، ويُسنّ أن يؤخذ لهما ماء جديد.' },
    ...(feet === 'bare' ? [
      { id: 'footR', n: 3, reg: 'footR', t: 'غسل الرجل اليمنى إلى الكعبين', d: g('يغسل رجله اليمنى كلها ثلاثاً بيده اليسرى: يخلّل بين أصابعها بخنصره، ثم ظاهرها والكعبين والعقب وباطنها.', 'تغسل رجلها اليمنى كلها ثلاثاً بيدها اليسرى: تخلّل بين أصابعها بخنصرها، ثم ظاهرها والكعبين والعقب وباطنها.'), hadith: ['ويلٌ للأعقاب من النار', 'متفق عليه'], note: 'لا يُترك موضع لم يصبه الماء.' },
      { id: 'footL', n: 3, reg: 'footL', t: 'غسل الرجل اليسرى إلى الكعبين', d: g('ثم يغسل رجله اليسرى كذلك ثلاثاً، وبها يتم الوضوء مرتّباً متوالياً.', 'ثم تغسل رجلها اليسرى كذلك ثلاثاً، وبها يتم الوضوء مرتّباً متوالياً.'), note: '<b>الترتيب والموالاة فرضان</b>: لا يقدّم عضواً على آخر، ولا يؤخّر غسل عضو حتى يجفّ الذي قبله.' },
    ] : [MASH(N, f), RULES(N, feet === 'sock')]),
    { id: 'dhikr', t: 'الذكر بعد الوضوء', d: g('يقول بعد فراغه الذكر الوارد.', 'تقول بعد فراغها الذكر الوارد.'), say: DHIKR, hadith: ['ما منكم من أحد يتوضأ فيُحسن الوضوء، ثم يقول حين يفرغ من وضوئه: أشهد أن لا إله إلا الله وحده لا شريك له، وأن محمداً عبده ورسوله، إلا فُتحت له أبواب الجنة الثمانية يدخل من أيها شاء', 'رواه أبو داود (١٦٩)، وأصله في صحيح مسلم (٢٣٤)'] },
  ];
}
// الكاميرا لكل خطوة: [موضع، هدف] للجوال الطولي
const CAM = {
  niyyah: [[1.30, 1.42, -1.95], [.02, .74, -.24]], hands: [[.46, 1.16, -1.50], [0, .74, -.54]], mouth: [[.66, 1.18, -1.52], [0, .94, -.38]], face: [[.52, 1.12, -1.52], [0, .96, -.34]],
  armR: [[.78, 1.22, -1.46], [.05, .78, -.44]], armL: [[-.78, 1.22, -1.46], [-.05, .78, -.44]], head: [[.86, 1.46, -1.42], [0, 1.03, -.24]], ears: [[1.10, 1.24, -.98], [0, 1.06, -.20]],
  footR: [[-.98, .70, -.74], [.03, .36, -.57]], footL: [[-.98, .74, -.78], [-.03, .35, -.55]], mash: [[1.02, .74, -.80], [.04, .31, -.37]], rules: [[1.02, .98, -.76], [0, .48, -.20]],   // القدمان: من جانب القناة حتى لا يحجبهما الحوض
  dhikr: [[1.30, 1.42, -1.95], [.02, .74, -.24]],
};

/** يرفع المشهد قليلاً حتى لا تغطي لوحةُ الشرح اليدين والماء */
export function liftView(eng) {
  let v = 0; eng.updaters.add((dt) => {
    const c = eng.camera, cv = eng.renderer.domElement, h = cv.clientHeight, w = cv.clientWidth, el = document.getElementById('snCard'), on = eng.mode === 'guided' && el && el.offsetParent !== null;
    const to = on && h ? Math.min(.17, el.offsetHeight / h * .42) : 0; v += (to - v) * Math.min(1, dt * 3); if (Math.abs(to - v) < .001) v = to;
    if (v > .002) c.setViewOffset(w, h, 0, v * h, w, h); else if (c.view?.enabled) c.clearViewOffset();
  }); eng.trash.push(() => eng.camera.clearViewOffset());
}
/** يبني المشهد ويعيد خطواته. k: {eng, GL, ctl:{playing,speed,mode}, soundOn} */
export function wuduScene(k) {
  const { eng, GL, ctl } = k, S = eng.scene; eng.studio(true);
  // ---------- القاعة ----------
  const hall = GL.wudu.scene; hall.traverse(o => { if (!o.isMesh) return; const m = o.material, n = m.name; o.castShadow = false; o.receiveShadow = false;
    if (!m.userData.done) { m.userData.done = 1; if (o.geometry.attributes.uv1 && GL.wuduLM) { m.lightMap = GL.wuduLM; m.lightMapIntensity = 4 * Math.PI; const q = m.onBeforeCompile; m.onBeforeCompile = (s, r) => { q?.(s, r); s.fragmentShader = s.fragmentShader.replace('#include <lights_fragment_maps>', '#include <lights_fragment_maps>\n iblIrradiance = vec3(0.);'); }; m.customProgramCacheKey = () => 'lm'; }
      else if (n === 'Floor') o.material = new THREE.MeshBasicMaterial({ map: m.map, color: new THREE.Color(1.5, 1.38, 1.16) });
      if (m.map) m.map.anisotropy = 8; } });
  S.add(hall); S.background = new THREE.Color(0xe8e2d4);
  // ---------- الشخص ----------
  const fem = k.who === 'f', KH = fem ? GL.khuff_f : GL.khuff, feet = KH && k.feet || 'bare', MV = fem ? GL.moves_f : GL.moves, me = new Human(fem ? GL.human_f : GL.human, 'sit', cloneSkinned, { shells: k.low ? 6 : 9, robe: 0xffffff, fem }); if (feet !== 'bare') me.wear(KH, (feet === 'khuff' ? 'Khuff' : 'Sock')); S.add(me.root); me.root.visible = false;
  // انعكاسات القاعة نفسها على الجلد والماء والنحاس
  const pm = new THREE.PMREMGenerator(eng.renderer), sh = eng.renderer.shadowMap.enabled; S.environmentIntensity = .3; const rt = pm.fromScene(S, .015, .05, 40, { size: 256, position: V3(.1, 1.15, -.5) }); pm.dispose(); S.environment = rt.texture; S.environmentIntensity = 1; eng.trash.push(() => rt.dispose()); me.root.visible = true; void sh;
  // شمس الصحن من خلفه، وضوء القاعة من أمامه
  const mk = (c, i, p, sz, r) => { const l = new THREE.DirectionalLight(c, i); l.position.set(...p); l.target.position.set(0, .7, -.2); l.castShadow = true; l.shadow.mapSize.set(sz, sz); Object.assign(l.shadow.camera, { left: -.95, right: .95, top: 1.0, bottom: -1.0, near: .5, far: 9 }); l.shadow.bias = -.0004; l.shadow.normalBias = .006; l.shadow.radius = r; S.add(l, l.target); return l; };
  const sun = mk(0xffd9a6, 3.4, [.52, 2.42, 4.5], 1024, 2.2), key = mk(0xfff4e4, 1.35, [-1.5, 3.4, -2.3], 1024, 7); key.shadow.intensity = .5;
  const fl = new THREE.Mesh(new THREE.PlaneGeometry(4, 2.4).rotateX(-Math.PI / 2), new THREE.ShadowMaterial({ opacity: .5 })); fl.position.set(0, .002, .84); fl.receiveShadow = true; fl.renderOrder = 1; S.add(fl);
  // ---------- الماء ----------
  const main = new Stream(S, .0092), riv = [0, 1, 2].map(i => new Stream(S, [.0060, .0042, .0034][i])), drops = new Drops(S, k.low ? 150 : 260), ch = new Channel(S), snd = new Sound(() => k.soundOn() && !document.hidden && ctl.playing()); eng.trash.push(() => snd.stop());
  const pool = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 12), new THREE.MeshStandardMaterial({ color: 0xcfe6ea, roughness: .03, transparent: true, opacity: .55, envMapIntensity: 1.5 })); pool.renderOrder = 3; pool.visible = false; S.add(pool);
  let on = 0, onT = 0, flow = { y: .8 }, wetT = {}, T = 0, poolK = 0, poolT = 0, cur = null, faceSpill = 0; const tmp = V3(), v = V3(), rnd = (a) => (Math.random() - .5) * 2 * a;
  // الأعضاء التي قد يصيبها الخيط: كبسولات بين المفاصل
  const caps = () => { const p = me.rig.p, g = me.rig, L = []; for (const s of ['R', 'L']) { const pc = V3(...[0, 0, 0]).copy(g.H[s].c).applyQuaternion(g.q['hand' + s]).add(p['hand' + s]), ft = g.at('f32' + s); L.push(['hand' + s, p['hand' + s], pc, .042], ['hand' + s, pc, ft, .046], ['arm' + s, p['hand' + s], p['fore' + s], .036], ['foot' + s, p['foot' + s], g.pt('toes' + s, [s === 'R' ? .205 : -.205, .03, -.19]), .040]); } { const a = g0.pt('head', [0, 1.80, -.02]), b = g0.pt('head', [0, 1.72, -.10]); L.push(['headT', a, b, .095]); } return L; };
  const g0 = me.rig, hit = () => { let best = null; for (const [n, a, b, r] of caps()) { const dx = b.x - a.x, dz = b.z - a.z, q = dx * dx + dz * dz, u = clamp(q > 1e-8 ? ((OUT.x - a.x) * dx + (OUT.z - a.z) * dz) / q : 0, 0, 1), x = a.x + dx * u, z = a.z + dz * u, d = Math.hypot(x - OUT.x, z - OUT.z); if (d > r) continue; const y = a.y + (b.y - a.y) * u, yt = y + Math.sqrt(r * r - d * d) * .72; if (yt < OUT.y - .01 && (!best || yt > best.y)) best = { n, y: yt, p: V3(x, y - r * .75, z), a, b, r }; } return best; };
  function water(dt) {
    T += dt; on += clamp(onT - on, -dt * 4, dt * 4); const h = on > .05 ? hit() : null, y1 = h ? h.y : WATER_Y; flow.y = y1; main.set(OUT, y1, on, T);
    if (h) { wetT[h.n] = 2.6; const lo = h.a.y < h.b.y ? h.a : h.b; for (let i = 0; i < 3; i++) { const q = i === 0 ? tmp.copy(h.p) : tmp.copy(h.p).lerp(lo, i === 1 ? .55 : .9).setY(lerp(h.p.y, lo.y - h.r * .6, i === 1 ? .55 : .9)); q.x += Math.sin(T * (2 + i) + i * 2) * .006 + (i - 1) * .010; q.z += Math.cos(T * 1.7 + i) * .005; riv[i].set(q, WATER_Y, on * [.95, .8, .7][i] * (i && lo.distanceTo(h.p) < .05 ? .0 : 1), T + i); }
      const n = on * dt * (k.low ? 60 : 110); for (let i = 0; i < n || Math.random() < n - i; i++) { const a = Math.random() * 6.28, sp = .25 + Math.random() * .75; v.set(Math.cos(a) * sp, .25 + Math.random() * .8, Math.sin(a) * sp * .8); drops.add(tmp.set(rnd(.008), y1 + .004, OUT.z + rnd(.008)), v, .0008 + Math.random() ** 2 * .0020); if (i > 8) break; } }
    else { riv.forEach(r => { r.m.visible = false; }); if (on > .3 && Math.random() < dt * 26) { ch.ring(rnd(.01), OUT.z + rnd(.01), .55); } if (on > .3) for (let i = 0; i < 2; i++) if (Math.random() < dt * 40) { const a = Math.random() * 6.28; drops.add(tmp.set(rnd(.01), WATER_Y + .006, OUT.z + rnd(.01)), v.set(Math.cos(a) * .35, .5 + Math.random() * .7, Math.sin(a) * .3), .0012 + Math.random() * .0018); } }
    if (h && Math.random() < dt * 14) ch.ring(h.p.x + rnd(.03), clamp(h.p.z + rnd(.03), -.72, -.42), .4);
    // ما بقي على العضو يقطر
    for (const [n, a, b, r] of caps()) { const w = wetT[n] || 0; if (w <= 0) continue; if (Math.random() < dt * w * 5) { const lo = a.y < b.y ? a : b; tmp.copy(lo).add(v.set(rnd(.012), -r * .75, rnd(.012))); drops.add(tmp, v.set(rnd(.05), -.05, rnd(.05)), .0013 + Math.random() * .0014, tmp.z > -.4 ? .004 : WATER_Y); } } for (const n in wetT) wetT[n] = Math.max(0, wetT[n] - dt);
    if (faceSpill > 0) { const n = faceSpill * dt * 120; for (let i = 0; i < n || Math.random() < n - i; i++) { const s = Math.random() < .5 ? 1 : -1; me.rig.pt('head', [s * Math.random() * .055, 1.60 + Math.random() * .05, -.150 + Math.random() * .03]).toArray(tmpA); drops.add(tmp.fromArray(tmpA), v.set(rnd(.16), -.1 - Math.random() * .3, -.12 + rnd(.14)), .0011 + Math.random() * .0018, tmp.z > -.4 ? .60 : WATER_Y); if (i > 6) break; } }
    // ماء في الكف
    poolK += clamp(poolT - poolK, -dt * 5, dt * 3); pool.visible = poolK > .03; if (pool.visible) { const g = me.rig, a = palmC('R'), both = cur?.id !== 'mouth'; if (both) a.lerp(palmC('L'), .5); const up = both ? 0 : .006; pool.position.copy(a).add(v.set(0, up - .004, 0)); pool.scale.set((both ? .052 : .034) * poolK, .010 * poolK, .036 * poolK); void g; }
    drops.update(dt, (q) => { if (q.y < 0 && q.p.z < -.4 && q.p.z > -.76 && q.r > .0016) ch.ring(q.p.x, q.p.z, .28); }); ch.update(dt, T); snd.update(on, y1);
  }
  const tmpA = []; const palmC = (s) => V3().copy(me.rig.H[s].c).applyQuaternion(me.rig.q['hand' + s]).add(me.rig.p['hand' + s]);
  // ---------- الخطوات ----------
  const REG = ['hands', 'face', 'foreR', 'foreL', 'head', 'ears', 'footR', 'footL'];
  const cam = (id) => () => { const [p, t] = CAM[id], wide = innerWidth > innerHeight, q = V3(...p), g = V3(...t); if (wide) q.lerp(g, .22); return [q, g]; };
  const LEAD = .5, W = wuduSteps(fem, feet).map(w => { const [c, m] = CLIP[w.id], q = MV[c], per = w.n ? q.d : 0; return { ...w, clip: q, mir: !!m, per, dur: w.n ? LEAD + w.n * per : (w.reg ? LEAD : 0) + q.d + .2 }; });
  // كل مقطع مكرّر يبدأ وينتهي عند الماء، فتتصل الغسلات بلا قفزة
  const calm_ = (w) => w.id === 'niyyah' || w.id === 'dhikr' || w.id === 'rules', poseAt = (w, t) => { const c = calm_(w), u = t - (c ? 0 : LEAD), p = w.clip.at(w.n ? clamp(u, 0, w.n * w.per - .001) : u, w.mir); p.still = !c; return p; };
  let wk = null, st = 0, uk = 0; const steps = W.map((w, i) => ({ ...w, hold: true, cam: cam(w.id), run: (cap) => {
    cur = wk = w; me.ease(); st = 0; snd.start(); const done = {}; W.slice(0, i).forEach(x => { if (x.reg) done[x.reg] = 1; }); if (i > 4) done.hands = 1; for (const r of [...REG, 'mash']) { me.wet[r] = done[r] || 0; me.glow[r] = 0; } onT = 0; faceSpill = 0; poolT = 0; const calm = calm_(w), lead = calm ? 0 : LEAD;
    return (t) => { st = t; const v = Math.max(0, t - lead), K = w.n ? Math.min(w.n - 1, Math.floor(v / w.per)) : 0, u = w.n ? v - K * w.per : v, run = !calm && t > .12 && w.clip.water(t < lead ? 0 : w.n ? Math.min(v, w.n * w.per - .001) : v); onT = run ? 1 : 0;
      const tag = `<span class="wtr${run ? ' on' : ''}">${run ? 'الماء يجري' : 'الماء واقف'}</span>`; if (w.n) cap(`<span class="badge" style="background:#c9a227;color:#1b1405">الغسلة ${NTH[K]} من ثلاث</span> ${tag}`); else if (!calm) cap(tag);
      const r = w.reg; if (r) me.glow[r] = 1 - ss(1.5, 3.0, t); const prog = (a, b) => K > 0 ? 1.1 : ss(a, b, u) * 1.1;
      if (w.id === 'hands') me.wet.hands = K > 0 ? 1.1 : ss(0, 2.6, u) * 1.1;
      if (w.id === 'mouth') { me.wet.hands = 1; poolT = u > .25 && u < 3.0 ? 1 - .5 * ss(1.45, 2.05, u) : 0; faceSpill = u > 1.5 && u < 2.1 ? .25 : u > 3.8 && u < 4.55 ? .9 : 0; }
      if (w.id === 'face') { poolT = u > .2 && u < 1.25 ? 1 : 0; me.wet.face = prog(1.25, 3.2); faceSpill = u > 1.35 && u < 3.7 ? .9 : u >= 3.7 ? .3 : 0; }
      if (w.id === 'armR' || w.id === 'armL') me.wet[r] = K > 0 ? 1.1 : Math.max(.48 * ss(0, .6, u), ss(1.4, 3.1, u) * 1.1);
      if (w.id === 'head') { me.wet.head = ss(1.7, 3.6, v) * 1.05; me.wet.hands = 1; } if (w.id === 'ears') me.wet.ears = ss(1.0, 2.8, v) * 1.05;
      if (w.id === 'footR' || w.id === 'footL') me.wet[r] = prog(.1, 5.4); if (w.id === 'mash') me.wet.mash = ss(2.6, 4.75, v) * 1.08; };
  } }));
  const hide = (h) => me.root.traverse(o => { if (o.isMesh && (/^(Head|Hair|Beard|Khimar)/.test(o.name) || o.userData.shell)) o.visible = !h; }); let hid = false;
  eng.updaters.add((dt) => { const d = ctl.playing() ? dt * Math.min(ctl.speed(), 4) : 0; if (!wk) return; const e = eng.mode === 'eyes'; if (e !== hid) hide(hid = e); me.step(poseAt(wk, st), dt, T); me.sync(T); if (fem) me.under(uk += clamp((wk.id === 'head' || wk.id === 'ears' ? 1 : 0) - uk, -dt * 3, dt * 3)); water(d || dt * .0001); });
  eng.eyes = (c) => { const p = me.rig.pt('head', [0, 1.715, -.135]), t = me.rig.pt('head', [0, 1.45, -.60]); c.position.copy(p); c.lookAt(t); };
  eng.fp.ground = () => 0; eng.fp.bounds = 3.3; eng.fp.center = V3(0, 0, 1.2); eng.fp.speed = 1.3; eng.fp.eye = 1.6; eng.camera.position.set(1.9, 1.7, -2.2); eng.orbit.target.set(0, .8, -.2);
  liftView(eng); void sun; void key; return steps;
}
