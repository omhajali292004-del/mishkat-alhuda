// =====================================================================
//  المصلّي: ثوب (أو إحرام) يُنسج حول الجسم في كل وضعية، وكفّان بأصابع كاملة.
//  القماش سطح واحد يُحسب من مواضع المفاصل: خط أمامي وخط خلفي وعرض، فيلتف على الجسم
//  في الركوع، وينسدل على الساقين في السجود والجلوس، ولا ينزل تحت الأرض أبداً.
// =====================================================================
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { P } from './sim3d-poses.js';

const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), lerp = THREE.MathUtils.lerp, clamp = THREE.MathUtils.clamp;
const ss = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const cr = (P, u, pick) => { const n = P.length, s = u * (n - 1), i = Math.min(n - 2, Math.floor(s)), t = s - i, g = (k) => pick(P[clamp(k, 0, n - 1)]), a = g(i - 1), b = g(i), c = g(i + 1), d = g(i + 2); return .5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t); };

// ---------- الكف ----------
// محورها المحلي: الأصابع نحو ‎-Y، وباطن الكف نحو ‎-Z، والإبهام نحو ‎+X في اليمنى
const SHAPES = {   // انثناء كل إصبع (سبابة، وسطى، بنصر، خنصر) عند مفصليه، ثم الإبهام [انفراج، انثناء]
  flat: [[.04, .04], [.02, .03], [.03, .04], [.05, .06], [.16, .1], .02], rest: [[.3, .35], [.38, .42], [.44, .5], [.5, .55], [.3, .35], .04],
  grip: [[.35, .5], [.4, .55], [.45, .6], [.5, .6], [.5, .3], .03], knee: [[.42, .3], [.4, .3], [.42, .3], [.45, .32], [.75, .2], .16],
  point: [[-.1, .04], [1.05, 1.35], [1.5, 1.6], [1.5, 1.6], [.25, .95], .02],
};
const FING = [[.026, .074, .0088], [.009, .082, .0092], [-.0085, .077, .0088], [-.025, .062, .0076]];   // x عند أصل الإصبع، الطول، نصف القطر
class Hand {
  constructor(side, mat, lite) {
    this.g = new THREE.Group(); this.s = side === 'R' ? 1 : -1; this.f = []; this.cur = SHAPES.rest.map(a => Array.isArray(a) ? [...a] : a);
    const palm = new THREE.SphereGeometry(1, 14, 10).scale(.041, .05, .0165).translate(0, -.046, 0), heel = new THREE.SphereGeometry(1, 10, 8).scale(.03, .035, .02).translate(0, -.012, 0), mound = new THREE.SphereGeometry(1, 10, 8).scale(.017, .032, .016).translate(.024 * this.s, -.036, -.006);
    const mk = (geo, par = this.g) => { const m = new THREE.Mesh(geo, mat); m.castShadow = !lite; par.add(m); return m; };
    mk(mergeGeometries([palm, heel, mound]));
    const seg = (r, l) => new THREE.CapsuleGeometry(r, l, 3, 7).translate(0, -l / 2, 0);
    for (const [x, l, r] of FING) { const a = new THREE.Group(), b = new THREE.Group(); a.position.set(x * this.s, -.085 + Math.abs(x) * .28, 0); a.rotation.z = 0; mk(seg(r, l * .52), a); b.position.y = -l * .52; mk(seg(r * .92, l * .42), b); a.add(b); this.g.add(a); this.f.push([a, b, x]); }
    const t = new THREE.Group(), t2 = new THREE.Group(); t.position.set(.03 * this.s, -.03, -.006); mk(seg(.0105, .036), t); t2.position.y = -.036; mk(seg(.0095, .026), t2); t.add(t2); this.g.add(t); this.t = [t, t2]; this.apply();
  }
  apply() {
    const c = this.cur; this.f.forEach(([a, b, x], i) => { a.rotation.x = c[i][0]; b.rotation.x = c[i][1]; a.rotation.z = x * this.s * c[5] * 26; });
    this.t[0].rotation.set(c[4][1] * .5, 0, this.s * (.25 + c[4][0])); this.t[1].rotation.set(c[4][1], 0, -this.s * c[4][1] * .8);
  }
  toward(shape, k) { const a = SHAPES[shape] || SHAPES.rest; for (let i = 0; i < 5; i++) for (let j = 0; j < 2; j++) this.cur[i][j] = lerp(this.cur[i][j], a[i][j], k); this.cur[5] = lerp(this.cur[5], a[5], k); this.apply(); }
}
const handQuat = ([f, p]) => { const Y = V3(...f).normalize().negate(), Z = V3(...p).negate(); Z.addScaledVector(Y, -Z.dot(Y)).normalize(); return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(Y.clone().cross(Z), Y, Z)); };

// ---------- نسيج القماش ----------
let _weave = null;
const weave = () => { if (_weave) return _weave; const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'); g.fillStyle = '#808080'; g.fillRect(0, 0, 64, 64); for (let y = 0; y < 64; y += 2) for (let x = 0; x < 64; x += 2) { const v = 118 + ((x + y) % 4 ? 0 : 20) + Math.random() * 10; g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(x, y, 2, 2); } _weave = new THREE.CanvasTexture(c); _weave.wrapS = _weave.wrapT = THREE.RepeatWrapping; _weave.repeat.set(9, 14); return _weave; };
class Loft {   // أنبوب مغلق: n حلقة × m نقطة
  constructor(n, m, mat, par) {
    this.n = n; this.m = m; const g = this.geo = new THREE.BufferGeometry(), N = n * m; this.p = new Float32Array(N * 3); this.c = new Float32Array(N * 3).fill(1); const uv = new Float32Array(N * 2), ix = [];
    for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { uv[(i * m + j) * 2] = Math.abs(j / m * 2 - 1); uv[(i * m + j) * 2 + 1] = i / n; if (i < n - 1) { const a = i * m + j, b = i * m + (j + 1) % m, c = a + m, d = b + m; ix.push(a, b, c, b, d, c); } }
    g.setAttribute('position', new THREE.BufferAttribute(this.p, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('color', new THREE.BufferAttribute(this.c, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(ix);
    this.mesh = new THREE.Mesh(g, mat); this.mesh.frustumCulled = false; this.mesh.castShadow = this.mesh.receiveShadow = true; par.add(this.mesh);
  }
  done() { this.geo.attributes.position.needsUpdate = true; this.geo.attributes.color.needsUpdate = true; this.geo.computeVertexNormals(); }
}

/** يضيف إلى شخص GLB ثوباً منسوجاً وكفين؛ يعمل حين يُختار الزي salah أو salahIhram. */
export function makeMusalli(person, { robe = 0xf7f5ef, lite = false } = {}) {
  const root = person.root, G = new THREE.Group(); root.add(G);
  const cloth = new THREE.MeshStandardMaterial({ color: robe, roughness: .92, vertexColors: true, side: THREE.DoubleSide, bumpMap: weave(), bumpScale: .5 });
  let skin = null; person.model.traverse(o => { if (o.isMesh && !skin && /Skin/.test(o.material?.name)) skin = o.material; });
  const skinM = new THREE.MeshStandardMaterial({ color: skin ? skin.color.clone() : new THREE.Color(0xc99a6e), map: skin?.map || null, roughness: .62 }); if (skinM.map) { skinM.map = null; skinM.color.multiply(new THREE.Color(0xd9a27e)); }
  const collarM = new THREE.MeshStandardMaterial({ color: robe, roughness: .9 });
  const RN = lite ? 34 : 52, RM = lite ? 26 : 40, body = new Loft(RN, RM, cloth, G), rida = new Loft(18, RM, cloth, G), slv = { L: new Loft(18, 14, cloth, G), R: new Loft(18, 14, cloth, G) }, cape = { L: new Loft(9, 16, cloth, G), R: new Loft(9, 16, cloth, G) }, legM = ['L', 'R'].map(() => { const m = new THREE.Mesh(new THREE.CylinderGeometry(.047, .034, 1, 12), skinM); m.castShadow = true; G.add(m); return m; }), hand = { L: new Hand('L', skinM, lite), R: new Hand('R', skinM, lite) };
  const collar = new THREE.Mesh(new THREE.TorusGeometry(.056, .009, 8, 24), collarM); G.add(collar, hand.L.g, hand.R.g);
  const inv = new THREE.Matrix4(), B = (n) => V3().setFromMatrixPosition(person.bones[n].matrixWorld).applyMatrix4(inv);
  const hq = { L: handQuat(P.stand.hL), R: handQuat(P.stand.hR) }, ht = { L: hq.L.clone(), R: hq.R.clone() }, hs = { L: 'rest', R: 'rest' }; let rate = 5, on = false, ihram = false, raise = 0, raiseT = 0, act = 2, odd = false;
  const X = V3(1, 0, 0), UP = V3(0, 1, 0);
  function shape() {
    person.root.updateWorldMatrix(true, true); inv.copy(root.matrixWorld).invert();
    const H = B('hips'), N = B('neck'), SL = B('armL'), SR = B('armR'), KL = B('shinL'), KR = B('shinR'), AL = B('footL'), AR = B('footR');
    const u = N.clone().sub(H).normalize(), r = SR.clone().sub(SL).normalize(), f = u.clone().cross(r).normalize();
    const K = KL.clone().add(KR).multiplyScalar(.5), An = AL.clone().add(AR).multiplyScalar(.5), d1 = K.clone().sub(H), d2 = An.clone().sub(K), n1 = X.clone().cross(d1).normalize(), n2 = X.clone().cross(d2).normalize();
    const fold = ss(.12, .75, 1 - d1.clone().normalize().dot(d2.clone().normalize())), bend = ss(.25, 1.1, Math.acos(clamp(u.y, -1, 1)));
    const kw = Math.abs(KR.x - KL.x) / 2 + .085, aw = Math.abs(AR.x - AL.x) / 2 + .085;
    const T = (k, a, b, w) => { const c = N.clone().addScaledVector(u, -k); return [c.clone().addScaledVector(f, a), c.clone().addScaledVector(f, -b), w]; };
    // محطات الجذع ثم الساقين: [أمام، خلف، نصف العرض]
    const st = [T(-.035, .055, .06, .058), T(.022, .07, .08, .105), T(.07, .095, .1, .19), T(.15, .126, .115, .208), T(.29, .136, .108, .2), T(.42, .134, .106, .19)];
    const seat = H.clone().addScaledVector(d1, .12 * (1 - Math.max(bend, fold))).addScaledVector(f, -.02 * bend).addScaledVector(n1, -lerp(.128, .135, bend)).add(V3(0, -.02 * fold, 0)), belly = H.clone().addScaledVector(f, .11).addScaledVector(n1, .03);
    st.push([belly.clone().addScaledVector(u, .05), H.clone().addScaledVector(f, -.12).addScaledVector(u, .07), .189]);
    st.push([H.clone().addScaledVector(d1, .16).addScaledVector(n1, .118), seat, .19]);
    const heel = An.clone().add(V3(0, .055, .06)), hemB = An.clone().add(V3(0, -.05, .1));
    const back = (t, std) => { const c = seat.clone().lerp(heel, t); c.y -= .05 * Math.sin(Math.PI * t); return std.lerp(c, fold); };
    const kn = n1.clone().add(n2).normalize();
    st.push([H.clone().addScaledVector(d1, .55).addScaledVector(n1, .108), back(.35, H.clone().addScaledVector(d1, .55).addScaledVector(n1, -.13)), lerp(.185, Math.max(.185, kw), fold)]);
    st.push([K.clone().addScaledVector(kn, lerp(.1, .078, fold)), back(.68, K.clone().addScaledVector(n1, -.13)), Math.max(kw, lerp(.182, .17, fold))]);
    const len = ihram ? .62 : .93, fl = lerp(1, 0, fold);
    st.push([K.clone().addScaledVector(d2, lerp(len * .5, .12, fold)).addScaledVector(n2, lerp(.115, .07, fold)), back(.92, K.clone().addScaledVector(d2, len * .5).addScaledVector(n2, -.14)), lerp(.19, Math.max(kw, aw), fold)]);
    const e = K.clone().addScaledVector(d2, len); st.push([e.clone().addScaledVector(n2, .135).lerp(K.clone().addScaledVector(d2, .28).add(V3(0, -.05, 0)), fold), e.clone().addScaledVector(n2, -.155).lerp(ihram ? heel.clone().lerp(hemB, .4) : hemB, fold), lerp(.2, aw + .01, fold)]);
    // الجسم
    const lo = ihram ? .47 : 0, n = body.n, m = body.m;
    for (let i = 0; i < n; i++) {
      const v = lerp(lo, 1, i / (n - 1)), F = V3(cr(st, v, a => a[0].x), cr(st, v, a => a[0].y), cr(st, v, a => a[0].z)), Bk = V3(cr(st, v, a => a[1].x), cr(st, v, a => a[1].y), cr(st, v, a => a[1].z)), w = cr(st, v, a => a[2]) * (ihram ? 1.03 : 1);
      const c = F.clone().add(Bk).multiplyScalar(.5), h = F.clone().sub(Bk).multiplyScalar(.5), leg = ss(.52, 1, v), sx = v < .5 ? r : X;
      for (let j = 0; j < m; j++) {
        const a = j / m * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a), q = i * m + j, ex = lerp(.82, .66, fold * leg), sc = Math.sign(ca) * Math.abs(ca) ** ex, sw = Math.sign(sa) * Math.abs(sa) ** ex;
        const fo = Math.sin(a * 7 + .6) * .6 + Math.sin(a * 11 + 2 + v * 3) * .4, pl = 1 + fo * .05 * leg * fl + fo * .018 * (1 - fl) * leg + Math.sin(v * 46 + ca * 3) * .012 * ss(.35, .5, v) * (1 - leg) * (1 + bend * 2);
        const px = c.x + h.x * sc * pl + sx.x * w * sw * pl, py = c.y + h.y * sc * pl + sx.y * w * sw * pl, pz = c.z + h.z * sc * pl + sx.z * w * sw * pl;
        body.p[q * 3] = px; body.p[q * 3 + 1] = Math.max(.008 + .006 * (fo + 1) * leg, py); body.p[q * 3 + 2] = pz;
        let s = 1 - .13 * leg * Math.max(0, -fo) - .1 * (1 - ss(0, .06, py)); if (!ihram && v < .42 && Math.abs(sa) < .1 && ca > 0) s *= .93; if (ihram && i < 3) s *= .86; body.c[q * 3] = s; body.c[q * 3 + 1] = s; body.c[q * 3 + 2] = s * 1.005;
      }
    }
    body.done();
    rida.mesh.visible = ihram;
    if (ihram) { for (let i = 0; i < rida.n; i++) { const v = .06 + i / (rida.n - 1) * .5, w = cr(st, v, a => a[2]) * 1.07, g = 1.12; const F = V3(cr(st, v, a => a[0].x), cr(st, v, a => a[0].y), cr(st, v, a => a[0].z)), Bk = V3(cr(st, v, a => a[1].x), cr(st, v, a => a[1].y), cr(st, v, a => a[1].z)), c = F.clone().add(Bk).multiplyScalar(.5), h = F.clone().sub(Bk).multiplyScalar(.5 * g);
        for (let j = 0; j < m; j++) { const a = j / m * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a), q = i * m + j, fo = Math.sin(v * 34 + sa * 5) * .5 + Math.sin(a * 5 + v * 20) * .5, pl = 1 + fo * .022; rida.p[q * 3] = c.x + (h.x * ca + r.x * w * sa) * pl; rida.p[q * 3 + 1] = Math.max(.01, c.y + (h.y * ca + r.y * w * sa) * pl); rida.p[q * 3 + 2] = c.z + (h.z * ca + r.z * w * sa) * pl; const s = 1 - .1 * Math.max(0, -fo); rida.c.set([s, s, s], q * 3); } } rida.done(); }
    [[KL, AL], [KR, AR]].forEach(([k, a], i) => { const m = legM[i], d = a.clone().sub(k), l = d.length(); m.position.copy(k).addScaledVector(d, .56); m.scale.set(1, l * .84, 1); m.quaternion.setFromUnitVectors(V3(0, -1, 0), d.normalize()); });
    collar.visible = !ihram; collar.position.copy(N).addScaledVector(u, .034); collar.quaternion.setFromUnitVectors(V3(0, 0, 1), u); collar.scale.set(1, 1.05, 1.3);
    // الكمّان والكفان
    for (const [sd, S, sg] of [['L', SL, -1], ['R', SR, 1]]) {
      const E = B('fore' + sd), d = V3(0, -.275, 0), w = person.bones['fore' + sd].localToWorld(d.applyQuaternion(person.A['fore' + sd].clone().invert())).applyMatrix4(inv);
      if (w.y < .04) w.y = .04; const L = slv[sd], fd = w.clone().sub(E).normalize(), ud = E.clone().sub(S).normalize(), in0 = S.clone().addScaledVector(r, -sg * .13).addScaledVector(u, .012);
      const pts = [in0, S.clone().addScaledVector(r, -sg * .035).addScaledVector(ud, .035), S.clone().addScaledVector(ud, .17), E.clone().addScaledVector(ud, -.02).addScaledVector(fd, .01), E.clone().addScaledVector(fd, .13), w.clone().addScaledVector(fd, -.012)], R = ihram ? [.03, .045, .055, .05, .046, .036] : [.055, .08, .072, .066, .063, .058];
      let nx = null; for (let i = 0; i < L.n; i++) { const v = i / (L.n - 1), c = V3(cr(pts, v, a => a.x), cr(pts, v, a => a.y), cr(pts, v, a => a.z)), c2 = V3(cr(pts, Math.min(1, v + .02), a => a.x), cr(pts, Math.min(1, v + .02), a => a.y), cr(pts, Math.min(1, v + .02), a => a.z)), t = v > .97 ? fd : c2.sub(c).normalize(); let R0 = 0; { const x = v * (R.length - 1), k = Math.min(R.length - 2, Math.floor(x)); R0 = lerp(R[k], R[k + 1], x - k); }
        nx = nx ? nx.addScaledVector(t, -nx.dot(t)).normalize() : f.clone().addScaledVector(t, -f.dot(t)).normalize(); const ny = t.clone().cross(nx);
        for (let j = 0; j < L.m; j++) { const a = j / L.m * Math.PI * 2, q = i * L.m + j, k = R0 * (1 + .035 * Math.sin(v * 40 + a * 2) * ss(.25, .5, v)); L.p[q * 3] = c.x + (nx.x * Math.cos(a) + ny.x * Math.sin(a)) * k; L.p[q * 3 + 1] = Math.max(.012, c.y + (nx.y * Math.cos(a) + ny.y * Math.sin(a)) * k); L.p[q * 3 + 2] = c.z + (nx.z * Math.cos(a) + ny.z * Math.sin(a)) * k; const s = i > L.n - 3 && !ihram ? .93 : 1; L.c.set([s, s, s], q * 3); } }
      const C = cape[sd]; C.mesh.visible = ihram;
      if (ihram) { const q0 = [in0, S.clone().addScaledVector(r, -sg * .03).addScaledVector(ud, .03), S.clone().addScaledVector(ud, .13), S.clone().addScaledVector(ud, .235)], RR = [.06, .098, .096, .1]; let nx2 = null;
        for (let i = 0; i < C.n; i++) { const v = i / (C.n - 1), c = V3(cr(q0, v, a => a.x), cr(q0, v, a => a.y), cr(q0, v, a => a.z)), t = i ? ud : ud.clone().addScaledVector(r, sg).normalize(), x = v * 3, k = Math.min(2, Math.floor(x)), R0 = lerp(RR[k], RR[k + 1], x - k); nx2 = nx2 ? nx2.addScaledVector(t, -nx2.dot(t)).normalize() : f.clone().addScaledVector(t, -f.dot(t)).normalize(); const ny = t.clone().cross(nx2);
          for (let j = 0; j < C.m; j++) { const a = j / C.m * Math.PI * 2, q = (i * C.m + j) * 3, k2 = R0 * (1 + .05 * Math.sin(a * 5) * v); C.p[q] = c.x + (nx2.x * Math.cos(a) + ny.x * Math.sin(a)) * k2; C.p[q + 1] = Math.max(.012, c.y + (nx2.y * Math.cos(a) + ny.y * Math.sin(a)) * k2); C.p[q + 2] = c.z + (nx2.z * Math.cos(a) + ny.z * Math.sin(a)) * k2; const sh = i > C.n - 3 ? .92 : 1; C.c.set([sh, sh, sh], q); } } C.done(); }
      L.mesh.material = ihram ? skinM : cloth; L.done(); hand[sd].g.position.copy(w); hand[sd].g.quaternion.copy(hq[sd]);
    }
  }
  const setT = (p) => { for (const s of ['L', 'R']) { const h = p['h' + s] || P.stand['h' + s]; ht[s].copy(handQuat(h)); hs[s] = h[2]; } };
  const now0 = person.now.bind(person), pose0 = person.pose.bind(person), upd0 = person.update.bind(person), out0 = person.setOutfit.bind(person), idle0 = person.idle?.bind(person);
  person.now = (p) => { now0(p); setT(p); for (const s of ['L', 'R']) { hq[s].copy(ht[s]); hand[s].toward(hs[s], 1); } if (on) shape(); };
  person.pose = (p, d = .8) => { pose0(p, d); setT(p); rate = 3.2 / Math.max(.05, d); act = d + 1.6; };
  person.idle = (d) => { if (on) return false; return idle0?.(d); };
  person.update = (dt) => { upd0(dt); if (!on) return; const k = 1 - Math.exp(-dt * rate); for (const s of ['L', 'R']) { hq[s].slerp(ht[s], k); hand[s].toward(hs[s], k); } act -= dt; if (person.calm && act < 0 && Math.abs(raiseT - raise) < .01) return; raise += (raiseT - raise) * Math.min(1, dt * 3); if (lite && (odd = !odd)) return; if (hs.R === 'point') { hand.R.f[0][0].rotation.z += raise * .55; hand.R.f[0][0].rotation.x -= raise * .06; } shape(); };
  person.raiseFinger = (v) => { raiseT = v; act = Math.max(act, 1.5); };
  person.setOutfit = (o) => {
    const was = on; on = o === 'salah' || o === 'salahIhram'; ihram = o === 'salahIhram'; out0(on ? (ihram ? 'ihram' : 'thobe') : o); G.visible = on;
    person.model.traverse(m => { if (/^B_Hands$/.test(m.name)) m.visible = !on; if (on && m.isMesh && !/^(Head|Hair|Beard|Taqiyah|B_Neck|B_Feet|B_Head)/.test(m.name) && !m.userData.isBlob) m.visible = m.name === 'Taqiyah' || false; if (ihram && m.name === 'Taqiyah') m.visible = false; });
    if (on) { cloth.color.set(ihram ? 0xffffff : robe); shape(); } void was;
  };
  person.fingerWorld = (v = V3()) => hand.R.f[0][1].localToWorld(v.set(0, -.03, 0));
  G.visible = false; return person;
}
