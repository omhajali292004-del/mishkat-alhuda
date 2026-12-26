// =====================================================================
//  الشرح الصوتي — قراءة نص الخطوات بصوت عربي ذكوري عبر Web Speech (speechSynthesis)
//  لا يُختار صوت أنثوي تلقائياً أبداً: يُعتمد صوت معروف أنه ذكوري، أو يختاره المستخدم.
// =====================================================================
import { store, local } from './util.js';
import { gate, blobUrl, urlOf } from './packs.js';

// ---------- الراوي المسجّل ----------
// صوت عربي ذكوري عصبي (Supertonic 3) سُجّلت به شروح الموقع مسبقاً، فيسمعه الجميع بالجودة نفسها
// على أي جهاز. ما ليس له تسجيل يُقرأ بصوت الجهاز.
const strip = (t) => String(t).replace(/[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g, '').replace(/[^\u0621-\u064A0-9\u0660-\u0669\uFDFA]/g, '');
export function keyOf(text) {
  let a = 0x811c9dc5, b = 0x1000193; const s = strip(text);
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 16777619) >>> 0; b = Math.imul(b + c, 2654435761) >>> 0; b ^= b >>> 13; }
  return (a >>> 0).toString(36) + (b >>> 0).toString(36);
}
const saved = new Map();   // تسجيلات محمّلة على الجهاز
let bank = null; const player = typeof Audio !== 'undefined' ? new Audio() : null; if (player) player.preload = 'auto';
export const ready = local('voice.json').then(d => { bank = new Set(d.keys); }).catch(() => { bank = new Set(); });
export const hasRecorded = (text) => !!bank?.has(keyOf(text));
export const useDevice = () => store.get('narratorSrc') === 'device';
function playRecorded(text, onend) {
  const my = ++token; current = player;
  player.onended = () => { if (my === token) { current = null; onend?.(); } };
  player.onerror = () => { if (my === token) { current = null; if (!speakDevice(text, { onend })) onend?.(); } };
  const f = `assets/voice/${keyOf(text)}.mp3`, go = (src) => { if (my !== token) return; player.src = src; player.playbackRate = store.get('narratorRate', 1); player.play().catch(e => { if (my === token && e.name === 'NotAllowedError') { current = null; onend?.(); } }); };
  if (saved.has(f)) go(saved.get(f)); else blobUrl(f).then(b => { if (b) saved.set(f, b); go(b || urlOf(f)); });
  return true;
}
/** يقرأ الشرح: التسجيل إن وُجد، وإلا صوت الجهاز */
export function speak(text, opt = {}) { stop(); return !useDevice() && hasRecorded(text) ? playRecorded(text, opt.onend) : speakDevice(text, opt); }

const MALE = /(maged|majed|hamed|naayf|shakir|fahed|hamdan|omar|tarik|tariq|hassan|bassel|moaz|rami|saleh|taim|khalid|ahmad|male|ذكر|رجل)/i;
const FEMALE = /(zariyah|hoda|salma|laila|layla|amina|amna|rana|mouna|mona|sana|fatima|hala|noura|nora|female|zeina|mariam|sara|lana|aisha|iman|dalia|reem)/i;
const synth = () => 'speechSynthesis' in window;
export const supported = () => true;
export function arabicVoices() {
  if (!synth()) return [];
  return speechSynthesis.getVoices().filter(v => /^ar/i.test(v.lang));
}
export const isMale = (v) => MALE.test(v.name) && !FEMALE.test(v.name);
export const isFemale = (v) => FEMALE.test(v.name);
// جودة الصوت: الأصوات العصبية/المحسّنة أوضح بكثير، ثم لهجة السعودية/الخليج، ثم الصوت المحلي (يعمل بلا إنترنت)
function score(v) {
  let s = 0;
  if (/(neural|natural|enhanced|premium|siri|online|wavenet|studio)/i.test(v.name)) s += 40;
  if (/^ar[-_]SA/i.test(v.lang)) s += 14; else if (/^ar[-_](AE|KW|QA|BH|OM)/i.test(v.lang)) s += 10; else if (/^ar[-_]EG/i.test(v.lang)) s += 4;
  if (/(google|microsoft)/i.test(v.name)) s += 6;
  if (v.localService) s += 3;
  return s;
}
/** الصوت المعتمد: اختيار المستخدم، أو أوضح صوت عربي معروف أنه ذكوري؛ وإلا null */
export function pickVoice() {
  const vs = arabicVoices();
  const saved = store.get('narratorVoice');
  if (saved) { const v = vs.find(x => x.voiceURI === saved || x.name === saved); if (v) return v; }
  return vs.filter(isMale).sort((a, b) => score(b) - score(a))[0] || null;
}
export function onVoices(cb) { if (!synth()) return; speechSynthesis.addEventListener?.('voiceschanged', cb); setTimeout(cb, 400); }
let current = null, token = 0;
// تقسيم النص إلى جمل قصيرة: بعض المتصفحات تقطع القراءة الطويلة فجأة، والجمل القصيرة أوضح وقفاتها
function chunks(text) {
  const parts = String(text).replace(/\s+/g, ' ').split(/(?<=[.!؟?:؛،])\s+/);
  const out = []; let cur = '';
  for (const p of parts) { if ((cur + ' ' + p).length > 170 && cur) { out.push(cur); cur = p; } else cur = cur ? cur + ' ' + p : p; }
  if (cur) out.push(cur);
  return out.filter(Boolean);
}
function speakDevice(text, { onend } = {}) {
  if (!synth()) return false;
  const v = pickVoice();
  if (!v) return false;
  const my = ++token, list = chunks(text);
  let i = 0;
  const next = () => {
    if (my !== token) return;
    if (i >= list.length) { current = null; onend?.(); return; }
    const u = new SpeechSynthesisUtterance(list[i++]);
    u.voice = v; u.lang = v.lang; u.rate = score(v) >= 40 ? 0.98 : 0.92; u.pitch = 0.92;
    u.onend = () => { if (current === u) setTimeout(next, 120); };
    u.onerror = () => { if (current === u) current = null; };
    current = u;
    speechSynthesis.speak(u);
  };
  next();
  return true;
}
export function stop() { token++; current = null; if (player && !player.paused) player.pause(); if (synth()) speechSynthesis.cancel(); }

/** يسأل مرة عن تحميل تسجيلات القسم. يعيد true إن حُمّلت أو اختار تشغيلها من النت، وfalse إن أغلق النافذة */
export async function gateVoice(id, title, texts) {
  await ready; const paths = [...new Set(texts.filter(hasRecorded).map(t => `assets/voice/${keyOf(t)}.mp3`))]; if (!paths.length) return true;
  if (store.get('voiceNet', {})[id] && navigator.onLine) return true;
  const r = await gate({ id: 'voice-' + id, title, paths, alt: 'شغّله من النت', note: 'حمّله ليعمل بدون نت، أو شغّله مباشرة من النت.' });
  if (r === 'alt') { store.set('voiceNet', { ...store.get('voiceNet', {}), [id]: 1 }); return true; }
  if (r) await Promise.all(paths.map(async p => { if (!saved.has(p)) { const b = await blobUrl(p); if (b) saved.set(p, b); } }));
  return r;
}
