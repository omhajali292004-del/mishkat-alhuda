// =====================================================================
//  حفظ الملفات ومشاركتها، والنسخة الاحتياطية، وزر البلاغ
// =====================================================================
import { uiLoc } from './i18n.js';
import { CONFIG } from '../config.js';
import { icon } from './icons.js';
import { esc, modal, toast, todayKey } from './util.js';
import { native } from './packs.js';

const b64 = (blob) => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result.split(',')[1]); r.onerror = rej; r.readAsDataURL(blob); });
/** يحفظ ملفاً أو يفتح نافذة المشاركة (share) بحسب الجهاز. يعيد 'saved' أو 'shared' أو 'cancel' */
export async function giveFile(blob, name, { share = false, image = false } = {}) {
  if (native() && image && !share) try { await globalThis.Capacitor.Plugins.Mishkat.saveImage({ name, type: blob.type, data: await b64(blob) }); return 'saved'; } catch { /* جوال قديم: نافذة المشاركة */ }
  const f = new File([blob], name, { type: blob.type }), alone = navigator.standalone === true || native();
  if ((share || alone) && navigator.canShare?.({ files: [f] })) { try { await navigator.share({ files: [f] }); return 'shared'; } catch (e) { if (e.name === 'AbortError') return 'cancel'; } }
  const u = URL.createObjectURL(blob), a = document.createElement('a'); a.href = u; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 8000); return 'saved';
}

// ---------- النسخة الاحتياطية: كل ما في الجهاز من ورد وختمة وعلامات وتقدّم، في ملف واحد ----------
const NS = 'mishkat-try:', SKIP = new Set(['voiceNet', 'simQ2', 'narratorVoice']);
export async function backup() {
  const d = {}; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k.startsWith(NS) && !SKIP.has(k.slice(NS.length))) d[k.slice(NS.length)] = localStorage.getItem(k); }
  const r = await giveFile(new Blob([JSON.stringify({ app: 'mishkat', v: 1, at: new Date().toISOString(), d })], { type: 'application/json' }), `mishkat-${todayKey()}.json`);
  if (r !== 'cancel') toast('حُفظت نسختك. احتفظ بالملف لتسترجعه في جوالك الجديد');
}
export function restore() {
  const i = document.createElement('input'); i.type = 'file'; i.accept = '.json,application/json';
  i.onchange = async () => {
    let o; try { o = JSON.parse(await i.files[0].text()); } catch {} const ok = o?.app === 'mishkat' && o.d && typeof o.d === 'object' && Object.values(o.d).every(v => typeof v === 'string');
    if (!ok) return modal('ملف غير صحيح', '<div class="pk"><p>هذا الملف ليس نسخة من مشكاة الهدى. اختر الملف الذي يبدأ اسمه بكلمة mishkat.</p></div>');
    const when = new Date(o.at); const m = modal('استرجاع النسخة', `<div class="pk"><span class="pk-i">${icon('refresh')}</span><p>نسخة يوم <b>${esc(isNaN(when) ? '—' : new Intl.DateTimeFormat(uiLoc('ar-SA'), { dateStyle: 'long' }).format(when))}</b></p><p class="muted">ستحلّ محلّ ما في هذا الجهاز من ورد وختمة وعلامات.</p><div class="pk-a"><button class="btn primary" data-go>استرجع</button><button class="btn" data-x>إلغاء</button></div></div>`);
    m.el.querySelector('[data-go]').onclick = () => { for (const k of Object.keys(localStorage)) if (k.startsWith(NS) && !SKIP.has(k.slice(NS.length))) localStorage.removeItem(k); for (const [k, v] of Object.entries(o.d)) localStorage.setItem(NS + k, v); location.hash = '#home'; location.reload(); };
  }; i.click();
}

// ---------- بلّغ عن خطأ ----------
export function report(where) {
  const page = where || document.title.split('|')[0].trim();
  const msg = `السلام عليكم، أبلّغ عن خطأ في تطبيق مشكاة الهدى.\nالصفحة: ${page}\n(${decodeURIComponent(location.hash || '#home')} · ${CONFIG.version})\nالخطأ: `;
  window.open(`https://wa.me/${CONFIG.whatsapp}?text=${encodeURIComponent(msg)}`, '_blank', 'noopener');
}
