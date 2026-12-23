import { runCloth } from '../core/cloth.js';
import { openDress } from '../core/dress.js';
const want = [];
self.onmessage = (e) => { const m = e.data; if (m.want) want.unshift(m.want); else if (m.dress) { const d = openDress(m.dress); self.postMessage({ dress: d }, [d.frames.buffer, d.ao.buffer]); } else runCloth(m.buf, (head) => self.postMessage({ head }), (clip) => self.postMessage({ clip }, [clip.data.buffer]), want).then(() => self.postMessage({ end: 1 })); };
