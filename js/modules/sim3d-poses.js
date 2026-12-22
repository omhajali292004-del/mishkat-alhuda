// =====================================================================
//  جدول وضعيات الشخص في المحاكاة (زوايا المفاصل بالراديان، أويلر XYZ في إطار الأب)
//  الشخص يتجه نحو ‎-Z (القبلة). y,z = موضع الوركين. يستخدمه sim3d.js وصفحة المعاينة.
// =====================================================================
// زوايا المفاصل بالراديان — الشخص يتجه نحو ‎-Z (القبلة)
export const A = (x = 0, y = 0, z = 0) => [x, y, z];
export const P = {
  stand:  { y: .95, z: 0, spine: A(), neck: A(), armL: A(0, 0, -.08), armR: A(0, 0, .08), foreL: A(.1), foreR: A(.1), thighL: A(), thighR: A(), shinL: A(), shinR: A(), footL: A(), footR: A() },
  takbir: { y: .95, z: 0, spine: A(), neck: A(), armL: A(1.2, 0, -.4), armR: A(1.2, 0, .4), foreL: A(1.95), foreR: A(1.95), thighL: A(), thighR: A(), shinL: A(), shinR: A(), footL: A(), footR: A() },
  qabd:   { y: .95, z: 0, spine: A(), neck: A(.18), armL: A(.45, 0, -.12), armR: A(.45, 0, .12), foreL: A(1.7, 0, .95), foreR: A(1.7, 0, -.95), thighL: A(), thighR: A(), shinL: A(), shinR: A(), footL: A(), footR: A() },
  ruku:   { y: .93, z: .12, spine: A(-1.45), neck: A(.05), armL: A(1.22, 0, -.06), armR: A(1.22, 0, .06), foreL: A(.05), foreR: A(.05), thighL: A(-.05), thighR: A(-.05), shinL: A(.05), shinR: A(.05), footL: A(), footR: A() },
  sujud:  { y: .5, z: .2, spine: A(-2.08), neck: A(-.35), armL: A(2.5, 0, -.55), armR: A(2.5, 0, .55), foreL: A(.35), foreR: A(.35), thighL: A(.3), thighR: A(.3), shinL: A(-1.9), shinR: A(-1.9), footL: A(1.45), footR: A(1.45) },
  jalsa:  { y: .37, z: .1, spine: A(.04), neck: A(.12), armL: A(.3, 0, -.1), armR: A(.3, 0, .1), foreL: A(1.05), foreR: A(1.05), thighL: A(1.18), thighR: A(1.18), shinL: A(-2.6), shinR: A(-2.6), footL: A(1.1), footR: A(1.1) },
};
P.itidal = { ...P.qabd };
P.tashahhud = { ...P.jalsa, foreR: A(1.15, 0, -.05) };
P.taslimR = { ...P.tashahhud, neck: A(.08, -1.05) };
P.taslimL = { ...P.tashahhud, neck: A(.08, 1.05) };
P.walk0 = { ...P.stand, armL: A(.35, 0, -.08), armR: A(-.35, 0, .08), thighL: A(-.35), thighR: A(.35), shinL: A(-.15), shinR: A(-.45) };
P.walk1 = { ...P.stand, armL: A(-.35, 0, -.08), armR: A(.35, 0, .08), thighL: A(.35), thighR: A(-.35), shinL: A(-.45), shinR: A(-.15) };
P.istilam = { ...P.stand, armR: A(1.4, 0, .1), foreR: A(.4) };
P.dua = { ...P.stand, neck: A(-.1), armL: A(.9, 0, -.15), armR: A(.9, 0, .15), foreL: A(1.4, 0, .4), foreR: A(1.4, 0, -.4) };
P.throw0 = { ...P.stand, armR: A(-.6, 0, .2), foreR: A(-1.6) };
P.throw1 = { ...P.stand, armR: A(1.9, 0, .1), foreR: A(.1) };
P.sit = { ...P.jalsa, armL: A(.2, 0, -.1), armR: A(.6, 0, .1), foreR: A(.6) };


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
