// =====================================================================
//  جدول وضعيات الشخص في المحاكاة (زوايا المفاصل بالراديان، أويلر XYZ في إطار الأب)
//  الشخص يتجه نحو ‎-Z (القبلة). y,z = موضع الوركين. يستخدمه sim3d.js وصفحة المعاينة.
// =====================================================================
// زوايا المفاصل بالراديان — الشخص يتجه نحو ‎-Z (القبلة)
import * as THREE from 'three';
export const A = (x = 0, y = 0, z = 0) => [x, y, z];
export const P = {
  stand:  { y: .95, z: 0, spine: A(), neck: A(), armL: A(0, 0, -.08), armR: A(0, 0, .08), foreL: A(.1), foreR: A(.1), thighL: A(), thighR: A(), shinL: A(), shinR: A(), footL: A(), footR: A() },
  takbir: { y: .95, z: 0, spine: A(), neck: A(), armL: A(1.2, 0, -.4), armR: A(1.2, 0, .4), foreL: A(1.95), foreR: A(1.95), thighL: A(), thighR: A(), shinL: A(), shinR: A(), footL: A(), footR: A() },
  qabd:   { y: .95, z: 0, spine: A(), neck: A(.18), armL: A(.45, 0, -.12), armR: A(.45, 0, .12), foreL: A(1.7, 0, .95), foreR: A(1.7, 0, -.95), thighL: A(), thighR: A(), shinL: A(), shinR: A(), footL: A(), footR: A() },
};
P.itidal = P.qabd;
P.walk0 = { ...P.stand, armL: A(.35, 0, -.08), armR: A(-.35, 0, .08), thighL: A(-.35), thighR: A(.35), shinL: A(-.15), shinR: A(-.45) };
P.walk1 = { ...P.stand, armL: A(-.35, 0, -.08), armR: A(.35, 0, .08), thighL: A(.35), thighR: A(-.35), shinL: A(-.45), shinR: A(-.15) };
P.istilam = { ...P.stand, armR: A(1.4, 0, .1), foreR: A(.4) };
P.dua = { ...P.stand, neck: A(-.1), armL: A(.9, 0, -.15), armR: A(.9, 0, .15), foreL: A(1.4, 0, .4), foreR: A(1.4, 0, -.4) };
P.throw0 = { ...P.stand, armR: A(-.6, 0, .2), foreR: A(-1.6) };
P.throw1 = { ...P.stand, armR: A(1.9, 0, .1), foreR: A(.1) };


// دورة مشي طبيعية: تأرجح الفخذين، ثني الركبة في طور الرفع، دحرجة القدم، تمايل الحوض وارتداد خفيف،
// وتأرجح الذراعين بعكس الساقين مع ثني بسيط للمرفق، وثبات الرأس.
// أنماط المشي: walk عادي، raml رَمَل (إسراع مع تقارب الخطى وهزّ المنكبين)، hurry إسراع الساعي بين العلمين
export const GAIT = {
  walk:  { st: .42, knee: .62, arm: .36, fore: .22, foreAmp: .2, bob: .03, lean: -.045, twist: .07, load: .12 },
  raml:  { st: .30, knee: .78, arm: .46, fore: .62, foreAmp: .25, bob: .045, lean: -.09, twist: .1, load: .16 },
  hurry: { st: .56, knee: 1.05, arm: .58, fore: 1.05, foreAmp: .3, bob: .065, lean: -.15, twist: .12, load: .2 },
};
export function walkPose(phase, style = 'walk') {
  const g = GAIT[style] || GAIT.walk;
  const s = Math.sin(phase), c = Math.cos(phase);
  const up = (x) => Math.max(0, x);
  const fL = s, fR = -s;                                   // تقدّم كل ساق (موجب = للأمام)
  // انثناء الركبة لحظة تحمّل الوزن بعد ملامسة الكعب، ثم رفعها في طور التأرجح
  const kneeL = -.06 - g.knee * up(c) ** 1.4 - g.load * up(-c) * up(s);
  const kneeR = -.06 - g.knee * up(-c) ** 1.4 - g.load * up(c) * up(-s);
  const p = {
    ...P.stand,
    spine: A(g.lean, g.twist * s, 0),                      // ميل أمامي ودوران عكسي للجذع
    neck: A(-g.lean * .8, -g.twist * .85 * s, 0),          // الرأس ثابت النظر للأمام
    armL: A(-g.arm * fL, 0, -.08), armR: A(-g.arm * fR, 0, .08),   // الذراع عكس الساق
    foreL: A(g.fore + g.foreAmp * up(-fL), 0, 0), foreR: A(g.fore + g.foreAmp * up(-fR), 0, 0),
    thighL: A(g.st * fL + .04, 0, 0), thighR: A(g.st * fR + .04, 0, 0),
    shinL: A(kneeL, 0, 0), shinR: A(kneeR, 0, 0),
    // القدم: رفع المشط في التأرجح وملامسة الكعب، ثم دفع بالأصابع عند الخلف
    footL: A(-.14 * up(c) + .16 * up(-fL) * up(-c), 0, 0), footR: A(-.14 * up(-c) + .16 * up(-fR) * up(c), 0, 0),
  };
  p.y = .955 - Math.abs(c) * g.bob - (style === 'walk' ? 0 : .02);   // ارتداد مرتين في كل دورة
  p.z = 0;
  return p;
}
// الاستلام بالإشارة: يستقبل الحجر ويرفع يده اليمنى مشيراً إليه ويكبّر
P.ishara = { ...P.stand, neck: A(.02, 0, 0), armR: A(1.55, 0, .25), foreR: A(.25, 0, 0) };
// شرب ماء زمزم: الكوب في اليمنى عند الفم مع ميل خفيف للرأس
P.cupHold = { ...P.stand, armR: A(.55, 0, .12), foreR: A(1.35, 0, -.35) };
P.drink = { ...P.stand, neck: A(-.28, 0, 0), armR: A(1.05, 0, .32), foreR: A(1.95, 0, -.55) };
P.reach = { ...P.stand, spine: A(-.12), armR: A(.95, 0, .05), foreR: A(.35, 0, 0) };


// =====================================================================
//  وضعيات الصلاة: تُحسب الذراعان بحركة عكسية (IK) من موضع الكف المطلوب، فتستقر اليد على
//  الركبة أو الفخذ أو الأرض فعلاً. مواضع الكف بإطار الشخص: x يمين، y أعلى، ‎-z القبلة.
// =====================================================================
const V = (a) => new THREE.Vector3(...a), UA = .30, FA = .275;
const SHO = { L: [-.23, .52, 0], R: [.23, .52, 0] };
function arm(p, side, target, pole) {
  const sq = new THREE.Quaternion().setFromEuler(new THREE.Euler(...p.spine, 'XYZ')), S = V(SHO[side]).applyQuaternion(sq).add(new THREE.Vector3(p.x || 0, p.y, p.z)), T = V(target);
  const dir = T.clone().sub(S), d = Math.min(dir.length(), (UA + FA) * .998); dir.normalize();
  const pl = V(pole); pl.addScaledVector(dir, -pl.dot(dir)).normalize();
  const c = (UA * UA + d * d - FA * FA) / (2 * UA * d), k = Math.sqrt(Math.max(0, 1 - c * c));
  const ud = dir.clone().multiplyScalar(c).addScaledVector(pl, k), W = S.clone().addScaledVector(dir, d), E = S.clone().addScaledVector(ud, UA), fd = W.sub(E).normalize();
  const m = fd.clone().addScaledVector(ud, -fd.dot(ud)); if (m.lengthSq() < 1e-6) m.copy(pl).negate(); m.normalize();
  const Y = ud.clone().negate(), Z = m.clone().negate(), X = Y.clone().cross(Z), q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, Y, Z));
  const e = new THREE.Euler().setFromQuaternion(sq.invert().multiply(q), 'XYZ');
  p['arm' + side] = A(e.x, e.y, e.z); p['fore' + side] = A(Math.acos(THREE.MathUtils.clamp(ud.dot(fd), -1, 1)));
}
/** hand: [اتجاه الأصابع، اتجاه باطن الكف، الهيئة] بإطار الشخص */
const pose = (o, L, R, hL, hR) => { const p = { ...P.stand, ...o }; if (L) arm(p, 'L', ...L); if (R) arm(p, 'R', ...R); p.hL = hL; p.hR = hR; return p; };
const mir = ([t, q]) => [[-t[0], t[1], t[2]], [-q[0], q[1], q[2]]], mirH = ([f, q, s]) => [[-f[0], f[1], f[2]], [-q[0], q[1], q[2]], s];
const REL = [[.06, -1, -.05], [-1, 0, -.15], 'rest'];          // يد مرسلة: باطنها إلى الفخذ
P.stand.hR = REL; P.stand.hL = mirH(REL);
{ // تكبيرة الإحرام: الكفان حذو المنكبين، وباطنهما إلى القبلة
  const R = [[.27, 1.4, -.13], [.6, -1, .5]], h = [[-.04, 1, -.1], [0, .1, -1], 'flat'];
  P.takbir = pose({ neck: A(-.02) }, mir(R), R, mirH(h), h);
}
// القبض: اليمنى على ظهر الكف اليسرى والرسغ، على الصدر، والنظر إلى موضع السجود
P.qabd = P.itidal = pose({ neck: A(-.3) }, [[-.035, 1.235, -.185], [-.9, -1, .25]], [[.06, 1.262, -.215], [.9, -1, .25]], [[1, .12, -.1], [0, -.1, 1], 'flat'], [[-1, .02, -.12], [0, -.15, 1], 'grip']);
{ // الركوع: الظهر مستوٍ والرأس بمحاذاته، والكفان قابضتان على الركبتين
  const R = [[.135, .575, -.02], [1, .1, .2]], h = [[-.08, -1, -.3], [-.05, -.25, 1], 'knee'];
  P.ruku = pose({ y: .925, z: .17, spine: A(-1.5), neck: A(.06), thighL: A(.12), thighR: A(.12), shinL: A(-.07), shinR: A(-.07), footL: A(-.05), footR: A(-.05) }, mir(R), R, mirH(h), h);
}
{ // السجود على الأعضاء السبعة: الجبهة والأنف، والكفان حذو المنكبين مضمومتي الأصابع نحو القبلة، والركبتان، وأطراف القدمين
  const R = [[.235, .035, -.31], [1, .95, .55]], h = [[-.05, -.1, -1], [0, -1, .05], 'flat'];
  P.sujud = pose({ y: .535, z: .24, spine: A(-2.27), neck: A(.6), thighL: A(.03, 0, .02), thighR: A(.03, 0, -.02), shinL: A(-1.74), shinR: A(-1.74), footL: A(.5), footR: A(.5) }, mir(R), R, mirH(h), h);
}
{ // الجلسة بين السجدتين: مفترشاً اليسرى ناصباً اليمنى، ويداه على فخذيه
  const R = [[.115, .238, -.15], [.8, -.1, .8]], h = [[.02, -.38, -1], [0, -1, .38], 'flat'];
  const o = { y: .25, z: .16, spine: A(-.03), neck: A(-.3), thighL: A(1.27, .1, 0), thighR: A(1.27, -.14, 0), shinL: A(-2.86, 0, .1), shinR: A(-2.95, 0, 0), footL: A(1.35, 0, -.5), footR: A(.55) };
  P.jalsa = pose(o, mir(R), R, mirH(h), h);
  // التشهد: يقبض الخنصر والبنصر ويحلّق بالإبهام مع الوسطى ويشير بالسبابة نحو القبلة
  P.tashahhud = pose(o, mir(R), [[.115, .262, -.15], [.8, -.1, .8]], mirH(h), [[-.04, -.12, -1], [-.95, -.3, 0], 'point']);
  // التورّك في التشهد الأخير من الصلاة ذات التشهدين
  const t = { ...o, x: 0, y: .2, z: .1, spine: A(-.03, 0, .02), thighL: A(1.4, .16, 0), thighR: A(1.42, -.12, 0), shinL: A(-2.92, 0, -.25), shinR: A(-3.02), footL: A(1.4, 0, -.4), footR: A(.5) };
  const TR = [[.115, .208, -.2], [.8, -.1, .8]];
  P.tawarruk = pose(t, mir(TR), [[.115, .232, -.2], [.8, -.1, .8]], mirH(h), [[-.04, -.12, -1], [-.95, -.3, 0], 'point']);
  for (const [n, b] of [['taslim', P.tashahhud], ['taslimT', P.tawarruk]]) { P[n + 'R'] = { ...b, neck: A(-.06, -1.15) }; P[n + 'L'] = { ...b, neck: A(-.06, 1.15) }; }
}
{ // جاثياً على ركبتيه: وضع انتقالي بين القيام والسجود
  const R = [[.2, .55, .02], [.5, 0, 1]], h = [[0, -1, -.3], [-.4, -.1, .6], 'flat'];
  P.kneel = pose({ y: .535, z: .24, spine: A(-.32), neck: A(-.15), shinL: A(-1.62), shinR: A(-1.62), footL: A(.4), footR: A(.4) }, mir(R), R, mirH(h), h);
}
P.sit = { ...P.jalsa };
