// =====================================================================
//  حركة المناسك بسرعة إنسان حقيقية (متر/ثانية) لا بزمن مضغوط
//   • tawaf: كل شوط يبدأ بالوقوف عند الحجر الأسود: يلتفت، يرفع يمناه بهدوء، يكبّر، يُنزلها، ثم يمضي
//   • sai: يرقى الصفا ويستقبل القبلة ويدعو، ثم يمشي ويسرع بين العلمين، ثم المروة… سبعة أشواط
//  الكائن المُعاد: { update(dt) → حالة العرض, skip() شوط, done }
// =====================================================================
export const SPEED = { walk: 1.2, raml: 1.9, hurry: 2.3 };   // م/ث
const TAU = Math.PI * 2;
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const damp = (dt, k) => 1 - Math.exp(-dt * k);

/** محرك الشخص: سرعة تتغيّر تدريجياً، وخطوة طورها محسوب من المسافة فلا تنزلق القدم. */
function mover({ me, ps, P, walkCycle }) {
  const stride = me.strideLength ? me.strideLength((ph) => walkCycle(me, ph, 'walk')) : 1.35;
  let v = 0, phase = 0, walking = false;
  ps.now(P.stand);
  return {
    get v() { return v; },
    /** يقترب من السرعة المطلوبة ويعيد المسافة المقطوعة في هذا الإطار. */
    walk(dt, target, style) {
      v += (target - v) * damp(dt, 2.6);
      const d = v * dt; phase += d / stride * TAU; walking = true;
      walkCycle(me, phase, style); me.update?.(dt);
      return d;
    },
    pose(p, d) { ps.set(p, d); walking = false; },
    stand(dt) { v += (0 - v) * damp(dt, 6); if (walking) { walking = false; ps.set(P.stand, .55); } ps.update(dt); },
    face(dt, yaw, k = 4.5) { const r = me.root.rotation; r.y += wrap(yaw - r.y) * damp(dt, k); return Math.abs(wrap(yaw - r.y)); },
  };
}
const yawTo = (from, x, z) => Math.atan2(-(x - from.x), -(z - from.z));

export function tawaf({ me, ps, P, walkCycle, stone, yamani, ramal = true, R = 17.2 }) {
  const M = mover({ me, ps, P, walkCycle }), pos = me.root.position;
  const a0 = Math.atan2(-stone.z, stone.x), aY = Math.atan2(-yamani.z, yamani.x);
  const span = ((a0 - aY) % TAU + TAU) % TAU || Math.PI / 2;
  const SEQ = [['turn', 1.1], ['raise', 1.3], ['hold', 1.7], ['lower', 1.2], ['go', .5]];
  let lap = 1, prog = 0, st = 0, t = 0, entered = false;
  const at = (g) => { const r = R + Math.sin(g * 5) * .35 * Math.min(1, Math.min(g, TAU - g) * 3); return [Math.cos(a0 + g) * r, -Math.sin(a0 + g) * r]; };
  const put = (g) => { const [x, z] = at(g); pos.set(x, 0, z); };
  put(0); me.root.rotation.y = yawTo(pos, ...at(.05));
  const S = { done: false, laps: 7 };
  S.skip = () => { if (lap >= 7) { S.done = true; M.pose(P.stand, .5); return; } lap++; prog = 0; st = 0; t = 0; entered = false; put(0); };
  S.update = (dt) => {
    S.newLap = false; S.between = false;
    if (S.done) { M.stand(dt); return S; }
    if (st < SEQ.length) {   // عند الحجر الأسود
      const [name, dur] = SEQ[st];
      if (!entered) { entered = true; if (name === 'raise') { M.pose(P.ishara, 1.15); S.newLap = true; } if (name === 'lower') M.pose(P.stand, 1.05); }
      M.stand(dt); t += dt;
      M.face(dt, name === 'go' ? yawTo(pos, ...at(.05)) : yawTo(pos, stone.x, stone.z), 3.6);
      if (t >= dur) { t = 0; st++; entered = false; }
      S.phase = 'stone';
    } else {
      const fast = ramal && lap <= 3, style = fast ? 'raml' : 'walk';
      const left = (TAU - prog) * R, target = Math.min(SPEED[style], .35 + left * .8);   // يتمهّل قبل بلوغ الحجر
      prog += M.walk(dt, target, style) / R;
      put(Math.min(prog, TAU)); M.face(dt, yawTo(pos, ...at(prog + .06)), 7);
      S.phase = fast ? 'raml' : 'walk'; S.between = TAU - prog < span;
      if (prog >= TAU - .004) { if (lap >= 7) S.done = true; else { lap++; prog = 0; st = 0; t = 0; entered = false; } }
    }
    S.lap = lap; S.frac = Math.min(1, prog / TAU); S.a = a0 + prog; S.pos = pos;
    return S;
  };
  return S;
}

export function sai({ me, ps, P, walkCycle, MX, SAFA, MARWA, G1, G2, height = () => 0, hurry = true }) {
  const M = mover({ me, ps, P, walkCycle }), pos = me.root.position, LANE = 4.2;
  let lap = 1, z = SAFA, st = 0, t = 0, entered = false, x = MX;
  const place = () => pos.set(x, height(z), z);
  place(); me.root.rotation.y = yawTo(pos, 0, 0);
  const SEQ = [['face', 1.2], ['dua', 6.5], ['lower', 1.1], ['go', .7]];
  const S = { done: false, laps: 7 };
  S.skip = () => { if (lap >= 7) { z = MARWA; place(); S.done = true; M.pose(P.stand, .5); return; } lap++; z = lap % 2 ? SAFA : MARWA; x = MX; st = 0; t = 0; entered = false; place(); };
  S.update = (dt) => {
    S.newLap = false;
    if (S.done) { M.stand(dt); return S; }
    const go = lap % 2 === 1, dir = go ? -1 : 1, end = go ? MARWA : SAFA;
    if (st < SEQ.length) {
      const [name, dur] = SEQ[st];
      if (!entered) { entered = true; if (name === 'face') S.newLap = true; if (name === 'dua') M.pose(P.dua, 1); if (name === 'lower') M.pose(P.stand, .9); }
      M.stand(dt); t += dt;
      M.face(dt, name === 'go' ? (go ? 0 : Math.PI) : yawTo(pos, 0, 0), 3.4);
      if (t >= dur) { t = 0; st++; entered = false; }
      S.phase = 'hill';
    } else {
      const green = z < G1 && z > G2, style = green && hurry ? 'hurry' : 'walk';
      const left = Math.abs(end - z), d = M.walk(dt, Math.min(SPEED[style], .35 + left * .7), style);
      z += dir * d;
      const tx = MX + (go ? -LANE : LANE) * Math.min(1, left / 14), dx = (tx - x) * damp(dt, 1.1); x += dx;
      place(); M.face(dt, Math.atan2(-dx, -dir * Math.max(d, 1e-4)), 6);
      S.phase = green ? 'green' : 'walk';
      if (left < .06) { z = end; if (lap >= 7) S.done = true; else { lap++; st = 0; t = 0; entered = false; } }
    }
    S.lap = lap; S.go = go; S.frac = Math.min(1, Math.abs(z - (go ? SAFA : MARWA)) / Math.abs(SAFA - MARWA)); S.pos = pos; S.z = z;
    return S;
  };
  return S;
}
