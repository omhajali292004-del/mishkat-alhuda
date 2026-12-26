// =====================================================================
//  أزرار شاشة القفل: ما يُتلى الآن، وتشغيله وإيقافه والتنقل فيه والجوال مقفل.
//  في المتصفح عبر Media Session، وفي التطبيق عبر خدمة التشغيل في الخلفية.
// =====================================================================
import { native } from './packs.js';

let now = null;   // { play, pause, next, prev, stop }
let app = null;   // قناة التطبيق، يضبطها native.js
export const setApp = (fn) => { app = fn; };
export const act = (a) => now?.[a]?.();

/** يُستدعى عند كل تغيّر: المقطع الجاري، أو الإيقاف المؤقت. h: الأزرار المتاحة */
export function playing({ title, sub = '', on = true }, h) {
  now = h;
  if (native()) return app?.({ title, sub, on });
  const S = navigator.mediaSession; if (!S || typeof MediaMetadata === 'undefined') return;
  S.metadata = new MediaMetadata({ title, artist: sub, album: 'مشكاة الهدى', artwork: [{ src: new URL('assets/icon-512.png', document.baseURI).href, sizes: '512x512', type: 'image/png' }] });
  S.playbackState = on ? 'playing' : 'paused';
  for (const [k, f] of [['play', 'play'], ['pause', 'pause'], ['nexttrack', 'next'], ['previoustrack', 'prev'], ['stop', 'stop']]) try { S.setActionHandler(k, h[f] ? () => h[f]() : null); } catch { /* زر لا يعرفه هذا المتصفح */ }
}
/** انتهى التشغيل. h: صاحب التشغيل، فلا يُنهي أحد تشغيل غيره */
export function ended(h) {
  if (h && now !== h) return; now = null;
  if (native()) return app?.({ stop: true });
  const S = navigator.mediaSession; if (!S) return; S.metadata = null; S.playbackState = 'none';
}
