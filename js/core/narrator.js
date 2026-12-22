// =====================================================================
//  الشرح الصوتي — قراءة نص الخطوات بصوت عربي ذكوري عبر Web Speech (speechSynthesis)
//  لا يُختار صوت أنثوي تلقائياً أبداً: يُعتمد صوت معروف أنه ذكوري، أو يختاره المستخدم.
// =====================================================================
import { store } from './util.js';

const MALE = /(maged|majed|hamed|naayf|shakir|fahed|hamdan|omar|tarik|tariq|hassan|bassel|moaz|rami|saleh|taim|khalid|ahmad|male|ذكر|رجل)/i;
const FEMALE = /(zariyah|hoda|salma|laila|layla|amina|amna|rana|mouna|mona|sana|fatima|hala|noura|nora|female|zeina|mariam|sara|lana|aisha|iman|dalia|reem)/i;
export const supported = () => 'speechSynthesis' in window;
export function arabicVoices() {
  if (!supported()) return [];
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
export function onVoices(cb) { if (!supported()) return; speechSynthesis.addEventListener?.('voiceschanged', cb); setTimeout(cb, 400); }
let current = null, token = 0;
// تقسيم النص إلى جمل قصيرة: بعض المتصفحات تقطع القراءة الطويلة فجأة، والجمل القصيرة أوضح وقفاتها
function chunks(text) {
  const parts = String(text).replace(/\s+/g, ' ').split(/(?<=[.!؟?:؛،])\s+/);
  const out = []; let cur = '';
  for (const p of parts) { if ((cur + ' ' + p).length > 170 && cur) { out.push(cur); cur = p; } else cur = cur ? cur + ' ' + p : p; }
  if (cur) out.push(cur);
  return out.filter(Boolean);
}
export function speak(text, { onend } = {}) {
  stop();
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
export function stop() { token++; current = null; if (supported()) speechSynthesis.cancel(); }
