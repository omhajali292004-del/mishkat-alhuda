// =====================================================================
//  المؤثرات الواقعية للمحاكاة ثلاثية الأبعاد
//   • Post: عرض HDR بتنعيم حواف، تظليل تلامس (AO)، انعكاس الرخام المصقول (SSR)،
//     توهّج، وتدرّج لوني سينمائي — مع تراجع تلقائي عند بطء الجهاز
//   • realSky: سماء بشمس وسحب ونجوم    • marbleFloor: رخام المطاف
//   • cloth: طيّات القماش              • patch: دمج تعديلات المظلّلات بأمان
// =====================================================================
import * as THREE from 'three';

/** يضيف تعديلاً إلى مظلّل المادة دون إلغاء تعديل سابق (key يميّز البرنامج في الذاكرة). */
export function patch(mat, key, fn) {
  const prev = mat.onBeforeCompile, pk = mat.userData.fxKey || '';
  if (pk.includes(`|${key}`)) return mat;
  mat.userData.fxKey = `${pk}|${key}`;
  mat.onBeforeCompile = function (sh, r) { prev.call(this, sh, r); fn(sh); };
  const full = mat.userData.fxKey;
  mat.customProgramCacheKey = () => full;
  mat.needsUpdate = true;
  return mat;
}

export const NOISE = /* glsl */`
float fxH(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float fxN(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(fxH(i),fxH(i+vec2(1,0)),f.x),mix(fxH(i+vec2(0,1)),fxH(i+vec2(1,1)),f.x),f.y); }
float fxF(vec2 p){ float s=0.,a=.5; for(int i=0;i<4;i++){ s+=a*fxN(p); p=mat2(1.6,1.2,-1.2,1.6)*p; a*=.5; } return s; }
`;

// ---------------------------------------------------------------------
//  السماء
// ---------------------------------------------------------------------
export function realSky(mesh, { sun = [-95, 70, 80], day = 1, glow = 0xffd9a0, clouds = .5 } = {}) {
  const u = { uSun: { value: new THREE.Vector3(...sun).normalize() }, uDay: { value: day }, uGlow: { value: new THREE.Color(glow) }, uCl: { value: clouds } };
  patch(mesh.material, 'sky', (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = 'varying vec3 vSky;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vSky = position;');
    sh.fragmentShader = `varying vec3 vSky; uniform vec3 uSun,uGlow; uniform float uDay,uCl;\n${NOISE}\n` + sh.fragmentShader.replace('#include <map_fragment>', /* glsl */`#include <map_fragment>
      vec3 sd = normalize(vSky); float up = max(sd.y, 0.);
      if (uDay > .5) {
        float c = max(dot(sd, uSun), 0.);
        diffuseColor.rgb += uGlow * (pow(c, 6.) * .16 + pow(c, 60.) * .5);
        vec2 cp = sd.xz / (sd.y + .16) * 1.25;
        float n = fxF(cp * vec2(1., 1.7) + 3.7), wisp = fxF(cp * vec2(3.2, 7.) + n * 2.);
        float cv = smoothstep(.52, .86, n * .72 + wisp * .34) * smoothstep(.02, .22, sd.y) * uCl;
        vec3 cc = mix(vec3(.80,.84,.92), vec3(1.12,1.04,.95), smoothstep(.3,.8,wisp) ) + uGlow * pow(c, 8.) * .5;
        diffuseColor.rgb = mix(diffuseColor.rgb, cc, cv);
        diffuseColor.rgb += uGlow * smoothstep(.99985, .99993, c) * 16.;
      } else {
        vec2 g = vec2(atan(sd.z, sd.x) * 210., asin(sd.y) * 210.); vec2 id = floor(g); float h = fxH(id);
        float st = step(.988, h) * smoothstep(.34, .04, length(fract(g) - .5)) * smoothstep(.03, .3, sd.y);
        diffuseColor.rgb += vec3(.9,.95,1.) * st * (.3 + 1.2 * fract(h * 917.));
      }`);
  });
  mesh.userData.fx = u;
  return mesh;
}

// ---------------------------------------------------------------------
//  رخام المطاف: بلاطات حلقية حول الكعبة بعروق وفواصل وتفاوت لون
// ---------------------------------------------------------------------
export function marbleFloor(mat) {
  mat.map = null; mat.color.set(0xffffff); mat.roughness = .24; mat.metalness = 0;
  return patch(mat, 'marble', (sh) => {
    sh.vertexShader = 'varying vec3 vMW;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n vMW = (modelMatrix * vec4(transformed, 1.)).xyz;');
    sh.fragmentShader = `varying vec3 vMW; float fxTile = .5;\n${NOISE}\n` + sh.fragmentShader
      .replace('#include <map_fragment>', /* glsl */`
      {
        vec2 p = vMW.xz; float r = length(p), W = 1.2;
        float ri = floor(r / W), rf = fract(r / W);
        float n = max(8., floor(6.28318 * (ri + .5) * W / 1.2));
        float a = (atan(p.y, p.x) / 6.28318 + .5) * n + .5 * mod(ri, 2.);
        float ai = mod(floor(a), n), af = fract(a);
        float aw = max(fwidth(r), 1e-4), al = r * 6.28318 / n;
        float dr = min(rf, 1. - rf) * W, da = min(af, 1. - af) * al;
        float far = smoothstep(.02, .30, aw);
        float j = 1. - smoothstep(.004, .004 + aw * 1.4, min(dr, da));
        j *= mix(1., .12, far);
        fxTile = fxH(vec2(ri, ai) + 7.);
        vec2 q = p * 1.1 + fxTile * 40.;
        float w1 = fxF(q * .8), vein = 1. - abs(fxF(q * 1.5 + w1 * 2.4) * 2. - 1.);
        vein = pow(vein, 9.) * (1. - far);
        vec3 base = mix(vec3(.74,.735,.72), vec3(.84,.835,.82), fxTile);
        base *= .95 + .08 * w1;
        base = mix(base, vec3(.52,.52,.54), vein * .42);
        // حلقات صفوف المصلين
        float band = step(4.5, mod(ri, 6.)) * smoothstep(.40,.40+aw/W,rf) * smoothstep(.60+aw/W,.60,rf);
        base = mix(base, vec3(.40,.36,.32), band * .75);
        base = mix(base, vec3(.42,.40,.38), j * .7);
        diffuseColor.rgb *= base * (.93 + .1 * fxN(p * .11));
      }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = roughness * (.8 + .55 * fxTile);');
  });
}

/** أرض مكة: ساحات مرصوفة حول الحرم، وصخر طبقي على سفوح الجبال، وتفصيل دقيق فوق صورة القمر الصناعي. */
export function cityGround(mat, { plaza = true } = {}) {
  mat.roughness = 1; mat.envMapIntensity = .55;
  return patch(mat, `cityg${plaza}`, (sh) => {
    sh.vertexShader = `varying vec3 vMW; ${plaza ? 'attribute float aPz; varying float vPz;' : ''}\n` + sh.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>\n vMW = (modelMatrix * vec4(transformed, 1.)).xyz; ${plaza ? 'vPz = aPz;' : ''}`);
    sh.fragmentShader = `varying vec3 vMW; ${plaza ? 'varying float vPz;' : ''} float fxPz = 0.;\n${NOISE}\n` + sh.fragmentShader.replace('#include <map_fragment>', /* glsl */`#include <map_fragment>
      { vec3 gn = normalize(cross(dFdx(vMW), dFdy(vMW))); float up = abs(gn.y), d = length(vViewPosition), nr = 1. - smoothstep(60., 420., d); vec2 p = vMW.xz;
        float a = fxF(p * .035), b = fxF(p * .21 + a * 4.), c = fxF(p * 1.7);
        float rk = smoothstep(.95, .80, up + (b - .5) * .10) * smoothstep(2., 14., abs(vMW.y));
        float st = fxN(vec2(vMW.y * .55 + b * 5., a * 9.));
        vec3 rock = mix(vec3(.20,.165,.135), vec3(.50,.415,.325), b * .55 + st * .45) * (.78 + .4 * mix(.5, c, nr));
        float l = dot(diffuseColor.rgb, vec3(.3,.6,.1));
        vec3 dust = mix(vec3(.33,.28,.22), vec3(.58,.51,.41), clamp(l * 1.3 + (b - .5) * .4, 0., 1.)) * (.86 + .28 * c);
        diffuseColor.rgb = mix(diffuseColor.rgb, dust, .55 + .35 * nr);
        diffuseColor.rgb = mix(diffuseColor.rgb, rock, rk);
        ${plaza ? `fxPz = smoothstep(.48, .54, vPz) * smoothstep(.90, .965, up);
        vec2 q = p / 1.2, fq = min(fract(q), 1. - fract(q)); float fw = length(fwidth(q));
        vec3 tile = mix(vec3(.50,.485,.46), vec3(.59,.575,.545), fxH(floor(q))) * (.95 + .08 * fxF(p * .8));
        tile *= 1. - .28 * (1. - smoothstep(.01, .02 + fw, min(fq.x, fq.y))) * (1. - smoothstep(.2, .9, fw));
        vec2 g = abs(fract(p / 14.4) - .5) * 14.4; float bd = step(6.6, max(g.x, g.y)); tile = mix(tile, vec3(.42,.415,.40), bd * .75);
        float dm = 1. - step(1.1, abs(g.x) + abs(g.y)); tile = mix(tile, vec3(.44,.42,.39), dm * .6);
        diffuseColor.rgb = mix(diffuseColor.rgb, tile, fxPz);` : ''}
      }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(1., .74, fxPz);');
  });
}

/** أرض طبيعية: حصى ورمل وتموّج دقيق فوق صورة القمر الصناعي المموّهة عن قرب. */
export function gravel(mat) {
  mat.roughness = 1;
  return patch(mat, 'gravel', (sh) => {
    sh.vertexShader = 'varying vec3 vMW;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n vMW = (modelMatrix * vec4(transformed, 1.)).xyz;');
    sh.fragmentShader = `varying vec3 vMW; float fxG = .5, fxGf = 0.;\n${NOISE}\n` + sh.fragmentShader
      .replace('#include <map_fragment>', /* glsl */`#include <map_fragment>
      {
        vec2 p = vMW.xz; float d = length(vViewPosition); fxGf = 1. - smoothstep(25., 110., d);
        float big = fxF(p * .09), mid = fxF(p * .9 + big * 3.), st = fxN(p * 7.), gr = fxN(p * 34.);
        float peb = smoothstep(.66, .82, st) * smoothstep(.35, .7, mid);
        fxG = mid * .55 + peb * .35 + gr * .14 * (1. - smoothstep(6., 26., d));
        float l = dot(diffuseColor.rgb, vec3(.3,.6,.1));
        vec3 sand = mix(vec3(.36,.27,.18), vec3(.60,.48,.34), mid);
        diffuseColor.rgb = mix(diffuseColor.rgb, sand * clamp(.55 + l * 1.7, .6, 1.25), .62 * (1. - smoothstep(60., 320., d)));
        { vec3 gn = normalize(cross(dFdx(vMW), dFdy(vMW))); float a = fxF(p * .05), b = fxF(p * .3 + a * 4.), rk = smoothstep(.95, .82, abs(gn.y) + (b - .5) * .1), sn = fxN(vec2(vMW.y * .6 + b * 5., a * 9.));
          diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(.21,.175,.145), vec3(.52,.44,.345), b * .55 + sn * .45), rk * .92); }
        diffuseColor.rgb *= mix(1., .72 + .56 * fxG + (peb * (fxH(floor(p * 7.)) - .5)) * .5, 1. - smoothstep(40., 260., d));
      }`)
      .replace('#include <normal_fragment_maps>', /* glsl */`#include <normal_fragment_maps>
      { vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition); vec3 r1 = cross(sy, normal), r2 = cross(normal, sx); float det = dot(sx, r1);
        vec2 dh = vec2(dFdx(fxG), dFdy(fxG)) * .10 * fxGf; normal = normalize(abs(det) * normal - sign(det) * (dh.x * r1 + dh.y * r2)); }`);
  });
}

// ---------------------------------------------------------------------
//  القماش: طيّات طولية ناعمة تُحسب في فضاء الجسم
// ---------------------------------------------------------------------
export function cloth(mat, { amp = 1, whiteOnly = false } = {}) {
  return patch(mat, `cloth${amp}${whiteOnly}`, (sh) => {
    sh.vertexShader = 'varying vec3 vCl;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vCl = position;');
    sh.fragmentShader = `varying vec3 vCl;\n${NOISE}\n
      float fxH3(vec3 p){ p=fract(p*.1031); p+=dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z); }
      float fxN3(vec3 p){ vec3 i=floor(p),f=fract(p); f=f*f*f*(f*(f*6.-15.)+10.);
        return mix(mix(mix(fxH3(i),fxH3(i+vec3(1,0,0)),f.x),mix(fxH3(i+vec3(0,1,0)),fxH3(i+vec3(1,1,0)),f.x),f.y),mix(mix(fxH3(i+vec3(0,0,1)),fxH3(i+vec3(1,0,1)),f.x),mix(fxH3(i+vec3(0,1,1)),fxH3(i+vec3(1,1,1)),f.x),f.y),f.z); }
      float fxFold(vec3 p){ vec3 w = p + .10 * fxN3(p * vec3(3., 2.2, 3.) + 5.);
        return fxN3(w * vec3(9., 1.5, 9.)) * .68 + fxN3(w * vec3(15., 5., 15.) + 9.) * .32; }\n` + sh.fragmentShader
      .replace('#include <normal_fragment_maps>', /* glsl */`#include <normal_fragment_maps>
      {
        float m = ${whiteOnly ? 'smoothstep(.62,.8, min(diffuseColor.r,min(diffuseColor.g,diffuseColor.b)) / max(.001,max(diffuseColor.r,max(diffuseColor.g,diffuseColor.b))))*smoothstep(.2,.45,diffuseColor.g)' : '1.'};
        float h = fxFold(vCl), fd = 1. - smoothstep(12., 38., length(vViewPosition));
        vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition);
        vec3 r1 = cross(sy, normal), r2 = cross(normal, sx); float det = dot(sx, r1);
        vec2 dh = vec2(dFdx(h), dFdy(h)) * ${(.030 * amp).toFixed(4)} * m * fd;
        normal = normalize(abs(det) * normal - sign(det) * (dh.x * r1 + dh.y * r2));
        diffuseColor.rgb *= mix(1., mix(.86, 1.06, h), m * fd);
      }`);
  });
}

// ---------------------------------------------------------------------
//  المعالجة اللاحقة
// ---------------------------------------------------------------------
const VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }';
const DEPTH = /* glsl */`
uniform sampler2D tD; uniform mat4 uPI, uVI; uniform vec2 uNF;
float lin(float d){ float z=d*2.-1.; return 2.*uNF.x*uNF.y/(uNF.y+uNF.x-z*(uNF.y-uNF.x)); }
vec3 vpos(vec2 uv){ float d=texture2D(tD,uv).x; vec4 p=uPI*vec4(uv*2.-1.,d*2.-1.,1.); return p.xyz/p.w; }
float ign(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }
`;
const quad = (fs, uniforms, defines = {}) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: fs, uniforms, defines, depthTest: false, depthWrite: false, toneMapped: false });

export class Post {
  constructor(renderer, level) {
    this.r = renderer; this.high = level === 'high';
    this.on = { ao: true, ssr: true };
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.tri = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.tri.frustumCulled = false;
    this.qs = new THREE.Scene(); this.qs.add(this.tri);
    const D = this.D = { tD: { value: null }, uPI: { value: new THREE.Matrix4() }, uVI: { value: new THREE.Matrix4() }, uNF: { value: new THREE.Vector2() } };
    const hf = { type: THREE.HalfFloatType, depthBuffer: false };
    this.main = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4, depthTexture: new THREE.DepthTexture(4, 4, THREE.UnsignedIntType) });
    this.aoRT = new THREE.WebGLRenderTarget(4, 4, { depthBuffer: false });
    this.ssrRT = new THREE.WebGLRenderTarget(4, 4, hf);
    this.mips = Array.from({ length: 5 }, () => new THREE.WebGLRenderTarget(4, 4, hf));
    this.ups = Array.from({ length: 4 }, () => new THREE.WebGLRenderTarget(4, 4, hf));
    D.tD.value = this.main.depthTexture;

    this.mAO = quad(/* glsl */`varying vec2 vUv; uniform mat4 uP;\n${DEPTH}
      void main(){
        float d0 = texture2D(tD, vUv).x; if (d0 >= .99999) { gl_FragColor = vec4(1.); return; }
        vec3 p = vpos(vUv); float dist = -p.z; if (dist > 260.) { gl_FragColor = vec4(1.); return; }
        vec2 px = 1. / vec2(textureSize(tD, 0));
        vec3 l=vpos(vUv-vec2(px.x,0.)), r=vpos(vUv+vec2(px.x,0.)), b=vpos(vUv-vec2(0.,px.y)), t=vpos(vUv+vec2(0.,px.y));
        vec3 dx = abs(l.z-p.z)<abs(r.z-p.z) ? p-l : r-p, dy = abs(b.z-p.z)<abs(t.z-p.z) ? p-b : t-p;
        vec3 n = normalize(cross(dx, dy));
        float R = clamp(dist * .07, .32, 4.5), phi = ign(gl_FragCoord.xy) * 6.28318, s = 0.;
        vec2 sc = vec2(uP[0][0], uP[1][1]) * .5 * R / dist; sc *= min(1., .16 / max(sc.x, sc.y));
        for (int i = 0; i < NS; i++) {
          float k = (float(i) + .5) / float(NS), a = phi + float(i) * 2.39996;
          vec3 v = vpos(vUv + vec2(cos(a), sin(a)) * sqrt(k) * sc) - p; float L = length(v);
          s += max(dot(n, v) / (L + 1e-4) - .08, 0.) * smoothstep(R * 1.6, R * .3, L);
        }
        float ao = clamp(1. - s * 2.1 / float(NS), 0., 1.);
        gl_FragColor = vec4(mix(ao, 1., smoothstep(160., 260., dist)));
      }`, { ...D, uP: { value: new THREE.Matrix4() } }, { NS: this.high ? 16 : 9 });

    // انعكاس الأرضية المصقولة: تتبّع شعاع في فضاء الشاشة لمستوى أفقي واحد
    this.mSSR = quad(/* glsl */`varying vec2 vUv; uniform sampler2D tC; uniform mat4 uVP; uniform vec3 uCam; uniform float uY; uniform vec3 uReg;\n${DEPTH}
      void main(){
        gl_FragColor = vec4(0.);
        float d0 = texture2D(tD, vUv).x; if (d0 >= .99999) return;
        vec3 p = (uVI * vec4(vpos(vUv), 1.)).xyz; if (abs(p.y - uY) > .07 || (length(p.xz) > uReg.x && abs(p.x - uReg.y) > uReg.z)) return;
        vec3 v = normalize(p - uCam); if (v.y > -.004) return;
        float w = (ign(gl_FragCoord.xy) - .5) * .012;
        vec3 rd = normalize(vec3(v.x + w, -v.y, v.z - w));
        float t = .12 + .1 * ign(gl_FragCoord.yx), st = .22, pt = 0.; vec4 hit = vec4(0.);
        for (int i = 0; i < NS; i++) {
          vec3 q = p + rd * t; vec4 c = uVP * vec4(q, 1.); if (c.w <= 0.) break;
          vec2 s = c.xy / c.w * .5 + .5; if (s.x < 0. || s.x > 1. || s.y > 1. || s.y < 0.) break;
          float sd = lin(texture2D(tD, s).x), df = c.w - sd;
          if (df > 0. && df < st * 1.6 + .5 && (uVI * vec4(vpos(s), 1.)).y > uY + .1) {
            float a = pt, b = t;
            for (int k = 0; k < 4; k++) { float m = (a + b) * .5; vec4 e = uVP * vec4(p + rd * m, 1.); vec2 f = e.xy / e.w * .5 + .5; if (e.w > lin(texture2D(tD, f).x)) { b = m; s = f; } else a = m; }
            vec2 ed = smoothstep(vec2(0.), vec2(.08), s) * smoothstep(vec2(0.), vec2(.08), 1. - s);
            hit = vec4(min(texture2D(tC, s).rgb, vec3(4.)), ed.x * ed.y * smoothstep(110., 50., t)); break;
          }
          pt = t; t += st; st *= GR;
        }
        float fr = .05 + .95 * pow(1. - max(-v.y, 0.), 5.);
        gl_FragColor = vec4(hit.rgb, hit.a * clamp(fr * 1.5 + .06, 0., .72));
      }`, { ...D, tC: { value: this.main.texture }, uVP: { value: new THREE.Matrix4() }, uCam: { value: new THREE.Vector3() }, uY: { value: 0 }, uReg: { value: new THREE.Vector3() } }, { NS: this.high ? 44 : 26, GR: this.high ? '1.085' : '1.17' });

    this.mDown = quad(/* glsl */`varying vec2 vUv; uniform sampler2D tC; uniform vec2 uPx; uniform float uFirst;
      vec3 g(vec2 o){ vec3 c = min(texture2D(tC, vUv + o * uPx).rgb, vec3(12.)); if (uFirst > .5) { float l = max(c.r, max(c.g, c.b)); c *= max(l - .95, 0.) / max(l, 1e-3); } return c; }
      void main(){ gl_FragColor = vec4((g(vec2(-1)) + g(vec2(1,-1)) + g(vec2(-1,1)) + g(vec2(1))) * .175 + g(vec2(0)) * .3, 1.); }`, { tC: { value: null }, uPx: { value: new THREE.Vector2() }, uFirst: { value: 0 } });
    this.mUp = quad(/* glsl */`varying vec2 vUv; uniform sampler2D tC, tB; uniform vec2 uPx;
      void main(){ vec3 s = vec3(0.); for (int x = -1; x < 2; x++) for (int y = -1; y < 2; y++) s += texture2D(tC, vUv + vec2(x, y) * uPx).rgb * float((2 - abs(x)) * (2 - abs(y)));
        gl_FragColor = vec4(texture2D(tB, vUv).rgb + s / 16. * .85, 1.); }`, { tC: { value: null }, tB: { value: null }, uPx: { value: new THREE.Vector2() } });

    this.mOut = quad(/* glsl */`varying vec2 vUv; uniform sampler2D tC, tA, tR, tBl; uniform float uExp, uAO, uSSR, uWarm; uniform vec2 uH;\n${DEPTH}
      vec3 aces(vec3 c){ c *= uExp / .6;
        c = mat3(.59719,.07600,.02840,.35458,.90834,.13383,.04823,.01566,.83777) * c;
        c = (c * (c + .0245786) - .000090537) / (c * (.983729 * c + .4329510) + .238081);
        return clamp(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602) * c, 0., 1.); }
      void main(){
        vec3 c = texture2D(tC, vUv).rgb; float z = lin(texture2D(tD, vUv).x);
        if (uAO + uSSR > 0.) {
          float s = 0., w = 0.; vec4 R = vec4(0.);
          for (int x = -1; x < 3; x++) for (int y = -1; y < 3; y++) {
            vec2 q = vUv + (vec2(x, y) - .5) * uH; float zz = lin(texture2D(tD, q).x), k = exp(-abs(zz - z) / (z * .02 + .02)) + 1e-4;
            s += texture2D(tA, q).r * k; R += texture2D(tR, q) * k; w += k; }
          R /= w; float ao = mix(1., s / w, uAO);
          c = mix(c, R.rgb / max(1e-3, 1.), R.a * uSSR);
          c *= mix(vec3(ao), vec3(1.), .25 * clamp(dot(c, vec3(.33)), 0., 1.)) * mix(vec3(.96,.98,1.04), vec3(1.), ao);
        }
        c += texture2D(tBl, vUv).rgb * .13;
        c = aces(c);
        float l = dot(c, vec3(.2126,.7152,.0722));
        c = mix(vec3(l), c, 1.06);
        c = mix(c, c * c * (3. - 2. * c), .22);
        c *= mix(vec3(.97,1.,1.04), vec3(1.035,1.005,.96), smoothstep(.1,.75,l) );
        vec2 e = vUv - .5; c *= 1. - dot(e, e) * .42;
        c = mix(c * 12.92, 1.055 * pow(max(c, 0.), vec3(1. / 2.4)) - .055, step(.0031308, c));
        c += (ign(gl_FragCoord.xy) - .5) * .008;
        gl_FragColor = vec4(c, 1.);
      }`, { ...D, tC: { value: this.main.texture }, tA: { value: this.aoRT.texture }, tR: { value: this.ssrRT.texture }, tBl: { value: null }, uExp: { value: 1 }, uAO: { value: 1 }, uSSR: { value: 1 }, uH: { value: new THREE.Vector2() } });
  }
  setSize(w, h, dpr) {
    const W = Math.max(2, Math.floor(w * dpr)), H = Math.max(2, Math.floor(h * dpr));
    if (this.W === W && this.H === H) return; this.W = W; this.H = H;
    const h2 = [Math.ceil(W / 2), Math.ceil(H / 2)];
    this.main.setSize(W, H); this.aoRT.setSize(...h2); this.ssrRT.setSize(...h2);
    this.mips.forEach((m, i) => m.setSize(Math.max(2, W >> (i + 1)), Math.max(2, H >> (i + 1))));
    this.ups.forEach((m, i) => m.setSize(Math.max(2, W >> (i + 1)), Math.max(2, H >> (i + 1))));
    this.mOut.uniforms.uH.value.set(1 / h2[0], 1 / h2[1]);
  }
  pass(mat, rt) { this.tri.material = mat; this.r.setRenderTarget(rt); this.r.render(this.qs, this.cam); }
  render(scene, camera) {
    const r = this.r;
    r.setRenderTarget(this.main); r.render(scene, camera);
    const auto = r.shadowMap.autoUpdate; r.shadowMap.autoUpdate = false;
    this.D.uPI.value.copy(camera.projectionMatrixInverse); this.D.uVI.value.copy(camera.matrixWorld); this.D.uNF.value.set(camera.near, camera.far);
    const g = scene.userData.gloss, ssr = this.on.ssr && g;
    if (this.on.ao) { this.mAO.uniforms.uP.value.copy(camera.projectionMatrix); this.pass(this.mAO, this.aoRT); }
    if (ssr) {
      const u = this.mSSR.uniforms; u.uVP.value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      u.uCam.value.setFromMatrixPosition(camera.matrixWorld); u.uY.value = g.y; u.uReg.value.set(g.r || 1e6, g.mx || 0, g.w || 0); this.pass(this.mSSR, this.ssrRT);
    }
    let src = this.main;
    this.mips.forEach((m, i) => { const u = this.mDown.uniforms; u.tC.value = src.texture; u.uPx.value.set(1 / src.width, 1 / src.height); u.uFirst.value = i ? 0 : 1; this.pass(this.mDown, m); src = m; });
    for (let i = 3; i >= 0; i--) { const u = this.mUp.uniforms; u.tC.value = src.texture; u.tB.value = this.mips[i].texture; u.uPx.value.set(1 / src.width, 1 / src.height); this.pass(this.mUp, this.ups[i]); src = this.ups[i]; }
    const o = this.mOut.uniforms; o.tBl.value = src.texture; o.uExp.value = r.toneMappingExposure; o.uAO.value = this.on.ao ? 1 : 0; o.uSSR.value = ssr ? g.k : 0;
    this.pass(this.mOut, null);
    const bg = scene.background, ac = r.autoClear, mask = camera.layers.mask;
    scene.background = null; r.autoClear = false; camera.layers.set(1);
    r.render(scene, camera);
    scene.background = bg; r.autoClear = ac; camera.layers.mask = mask;
    r.shadowMap.autoUpdate = auto;
  }
  /** يطفئ أثقل مؤثر متبقٍّ؛ يعيد false حين لا يبقى ما يُطفأ. */
  degrade() { if (this.on.ssr) this.on.ssr = false; else if (this.on.ao) this.on.ao = false; else return false; return true; }
  dispose() { [this.main, this.aoRT, this.ssrRT, ...this.mips, ...this.ups].forEach(t => t.dispose()); this.main.depthTexture.dispose(); [this.mAO, this.mSSR, this.mDown, this.mUp, this.mOut].forEach(m => m.dispose()); this.tri.geometry.dispose(); }
}
