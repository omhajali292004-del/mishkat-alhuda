// =====================================================================
//  المصلّيات: امرأة يُشرح عليها، ومعها أخريات. حركة واحدة وقماش واحد يُحسبان مرة،
//  ثم يُرسمان في أماكن عدّة، فيبقى المشهد خفيفاً على الجوال.
// =====================================================================
import * as THREE from 'three';
import { Pilgrim } from './sim3d-pilgrim.js';

const ID = new THREE.Matrix4();
export const LOOKS = [{ robe: 0x5b606c, veil: 0xe4dccd }, { robe: 0x34323a, veil: 0x3b3941 }, { robe: 0xcfc7b6, veil: 0xe9e2d4 }];   // المشروح عليها، ثم من معها

export class Sister {
  constructor(GL, S, i = 0, low = true) {
    const p = this.p = new Pilgrim(GL, { who: 'f', low, ...LOOKS[i % LOOKS.length], tint: i === 2 ? new THREE.Color(.98, .90, .84) : i === 1 ? new THREE.Color(1.34, 1.33, 1.30) : undefined }); p.root.children.filter(o => o.isMesh).forEach(o => o.removeFromParent()); this.h = p.h; this.dress = p.cloth; this.root = p.root; this.S = S; this.copies = []; S.add(p.root);
    // ما يحتاجه مشغّل حركات الصلاة من الثوب
    const d = this.dress; this.robe = { mesh: d.mesh, tex: d, T: (n) => d.end(n), from: () => d.mark(), fade: (dt) => { if (d.w < 1) d.w = Math.min(1, d.w + dt / .4); }, set: (n, t) => d.frame(n, t), after: () => this.p.sync() };
  }
  /** يرسمها في مكان آخر بالحركة نفسها؛ ويُخفى الأصل */
  echo(x, z, s = 1) {
    this.root.visible = false; const g = new THREE.Group(); g.position.set(x, 0, z); g.scale.setScalar(s); this.S.add(g); const L = [];
    this.h.root.traverse(o => { if (!o.isMesh) return; let m; if (o.isSkinnedMesh) { m = new THREE.SkinnedMesh(o.geometry, o.material); m.bindMode = THREE.DetachedBindMode; m.bind(o.skeleton, ID); } else m = new THREE.Mesh(o.geometry, o.material); m.frustumCulled = false; m.castShadow = o.castShadow; m.receiveShadow = o.receiveShadow; m.visible = o.visible; g.add(m); L.push([m, o]); }); this.copies.push(L); return g;
  }
  sync() { for (const L of this.copies) for (const [m, o] of L) m.visible = o.visible; }
}
