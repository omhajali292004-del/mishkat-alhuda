import { runCloth } from '../core/cloth.js';
const want = [];
self.onmessage = (e) => { const m = e.data; if (m.want) want.unshift(m.want); else runCloth(m.buf, (head) => self.postMessage({ head }), (clip) => self.postMessage({ clip }, [clip.data.buffer]), want).then(() => self.postMessage({ end: 1 })); };
