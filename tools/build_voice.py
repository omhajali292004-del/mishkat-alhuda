#!/usr/bin/env python3
"""
الراوي المسجّل: يحوّل نصوص الشرح إلى MP3 بصوت ذكوري عربي (Supertonic 3 عبر sherpa-onnx، رخصة النموذج في مستودعه).
يقرأ النطق المشكول المُراجَع من tools/voice_tashkeel.json (إن وُجد المفتاح) حتى تُضبط الحركات، ويقف على السكون عند الفواصل.
كل مقطع يُفرَّغ آلياً (Whisper) ويُقارن بنصه، ويُعاد توليده إن قلّ التطابق.
الاستخدام: python3 tools/build_voice.py texts.json  (خريطة: مفتاح → نص، من keyOf في narrator.js)
يتطلب مجلد /home/claude/tts وفيه tts.py والنماذج، و ffmpeg.
"""
import json, os, re, subprocess, sys, unicodedata
sys.path.insert(0, '/home/claude/tts')
from tts import sup, asr, sim, np
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'assets', 'voice'); os.makedirs(OUT, exist_ok=True)
A = str.maketrans('٠١٢٣٤٥٦٧٨٩', '0123456789')
U = ' واحد اثنين ثلاثة أربعة خمسة ستة سبعة ثمانية تسعة عشرة'.split(' '); T = '  عشرين ثلاثين أربعين خمسين ستين سبعين ثمانين تسعين'.split(' ')
H = ['', 'مئة', 'مئتين', 'ثلاثمئة', 'أربعمئة', 'خمسمئة', 'ستمئة', 'سبعمئة', 'ثمانمئة', 'تسعمئة']
def words(n):
    if n >= 1000: k, r = divmod(n, 1000); h = 'ألف' if k == 1 else 'ألفين' if k == 2 else (words(k) + (' آلاف' if k < 11 else ' ألف')); return h + (' و' + words(r) if r else '')
    if n >= 100: k, r = divmod(n, 100); return H[k] + (' و' + words(r) if r else '')
    if n <= 10: return U[n] if n else 'صفر'
    if n < 20: return {11: 'أحد عشر', 12: 'اثنا عشر'}.get(n, U[n - 10] + ' عشر')
    k, r = divmod(n, 10); return (U[r] + ' و' if r else '') + T[k]
def spoken(t):
    t = t.translate(A).replace('ﷺ', ' صلى الله عليه وسلم ').replace('…', '.')
    t = re.sub(r'(\d+)\s*[–-]\s*(\d+)', r'من \1 إلى \2', t); t = re.sub(r'ق\.هـ', 'قبل الهجرة', t); t = re.sub(r'(\d)\s*هـ', r'\1 للهجرة', t); t = re.sub(r'(\d)\s*م(?=[\s.،)]|$)', r'\1 للميلاد', t); t = re.sub(r'(\d)\s*كم', r'\1 كيلومتر', t)
    t = re.sub(r'\d+', lambda m: words(int(m.group())), t)
    t = re.sub(r'[«»"()]', ' ', t); t = re.sub(r'\s*[—–]\s*', '، ', t)
    t = ''.join(c for c in t if not unicodedata.combining(c)); t = re.sub(r'\s+([.،:؛؟!])', r'\1', t); t = re.sub(r'([.،:])[\s.،:]+(?=[.،:])', '', t)
    return re.sub(r'\s+', ' ', t).strip()
def bare(t): return ''.join(c for c in t if not unicodedata.combining(c))
def chunks(t, n=190):
    out, cur = [], ''
    for p in re.split(r'(?<=[.؛؟!])\s+|(?<=،)\s+(?=.{110})', t):
        if cur and len(bare(cur)) + len(bare(p)) > n: out.append(cur); cur = p
        else: cur = (cur + ' ' + p).strip()
    return out + ([cur] if cur else [])
def trim(w, sr):
    e = np.where(np.abs(w) > .006)[0]; return w[max(0, e[0] - int(.05 * sr)):e[-1] + int(.09 * sr)] if len(e) else w
if __name__ == '__main__':
    D = json.load(open(sys.argv[1], encoding='utf-8')); G = {k: sup(k) for k in (12, 16)}; FAST = '--fast' in sys.argv; R = None if FAST else asr(); low = []
    TK = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'voice_tashkeel.json'); TK = json.load(open(TK, encoding='utf-8')) if os.path.exists(TK) else {}
    for n, (k, t) in enumerate(D.items()):
        f = f'{OUT}/{k}.mp3'
        if os.path.exists(f): continue
        parts, sc = [], []
        for c in chunks(TK.get(k) or spoken(t)):
            best = None
            for st, sp in ((12, .96), (16, .96), (12, .9)):
                a = G[st](c, 6, sp); w = trim(np.array(a.samples, dtype=np.float32), a.sample_rate); r = len(bare(c)) / (len(w) / a.sample_rate); s = (1 if 4 < r < 24 else .5) if FAST else sim(bare(c), R(w, a.sample_rate))
                if best is None or s > best[0]: best = (s, w)
                if s >= .86: break
            parts += [best[1], np.zeros(int(a.sample_rate * .38), dtype=np.float32)]; sc.append(best[0])
        w = np.concatenate(parts); m = min(sc); 
        if m < .8: low.append((round(m, 2), t[:70]))
        p = subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'f32le', '-ar', str(a.sample_rate), '-ac', '1', '-i', '-', '-af', 'highpass=f=70,acompressor=threshold=-20dB:ratio=2.2:attack=8:release=120,loudnorm=I=-17:TP=-1.5:LRA=9', '-ar', '24000', '-b:a', '40k', f], input=w.tobytes()); assert p.returncode == 0
        print(n + 1, len(D), round(len(w) / a.sample_rate), round(float(np.mean(sc)), 2), flush=True)
    print('LOW', low)
    json.dump({'keys': sorted(x[:-4] for x in os.listdir(OUT) if x.endswith('.mp3'))}, open(f'{OUT}/../../data/voice.json', 'w'))
