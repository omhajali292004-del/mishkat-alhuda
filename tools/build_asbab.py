#!/usr/bin/env python3
"""
يبني «أسباب النزول» بالعربية للإمام الواحدي (ت ٤٦٨هـ) من نص OpenITI (مشروع مفتوح)،
ويربط كل فقرة بآياتها عبر عناوين الكتاب: «قوله تعالى: {...} [السورة: رقم]».
الاستخدام: python3 tools/build_asbab.py <wahidi.txt>
الإخراج: data/quran/asbab-ar.json  { "2:214": {"to": 214, "h": "نص الآية كما في العنوان", "t": "النص"} }
"""
import json, re, sys, os
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
meta = json.load(open(os.path.join(ROOT, 'data/quran/meta.json')))
DIAC = re.compile('[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640]')
def norm(s): return re.sub('[إأآٱا]', 'ا', DIAC.sub('', s.replace('\u0670', 'ا'))).replace('ى', 'ي').replace('ة', 'ه').strip()
names = {}
for su in meta['surahs']:
    names[norm(su['ar'])] = su['n']; names[norm(su['ar']).replace('ال', '', 1)] = su['n']
EXTRA = {'التوبه': 9, 'براءه': 9, 'الاسراء': 17, 'بني اسراييل': 17, 'المومنون': 23, 'المومن': 40, 'غافر': 40, 'فصلت': 41, 'حم السجده': 41, 'السجده': 32, 'محمد': 47, 'القتال': 47,
         'الدهر': 76, 'الانسان': 76, 'المجادله': 58, 'الممتحنه': 60, 'المنافقون': 63, 'التحريم': 66, 'عبس': 80, 'الملايكه': 35, 'فاطر': 35, 'الطلاق': 65, 'التغابن': 64, 'الصف': 61, 'الجمعه': 62}
EXTRA.update({'ال عمران': 3, 'الشوري': 42, 'يس': 36, 'الضحي': 93, 'الزلزله': 99, 'تبت': 111, 'المسد': 111, 'الليل': 92, 'طه': 20})
names.update(EXTRA)
simple = json.load(open(os.path.join(ROOT, 'data/quran/simple.json')))
NS = [[norm(a) for a in su] for su in simple]
def find_ayah(s, quote):
    q = norm(re.sub(r'\.\.\.|…|الآية|الآيات', ' ', quote)); q = re.sub(r'\s+', ' ', q).strip()
    if not s or len(q) < 6: return None
    for i, a in enumerate(NS[s - 1]):
        if q in a or a.startswith(q[:40]): return i + 1
    return None
def surah_no(name):
    n = norm(name).replace('سوره ', '')
    if n in names: return names[n]
    for k, v in names.items():
        if len(k) > 2 and (n.startswith(k) or k.startswith(n)): return v
    return None

raw = open(sys.argv[1], encoding='utf-8').read()
# ضم الأسطر المكسورة (~~) إلى ما قبلها
lines = []
for ln in raw.split('\n'):
    if ln.startswith('~~') and lines: lines[-1] += ' ' + ln[2:]
    else: lines.append(ln)
HEAD = re.compile(r'^#\s*(?:قوله|وقوله)[^{]{0,40}\{(.+?)\}[\s.]*(?:\(\d+\))?\s*\[?\s*([^:\]\[{}]+?)\s*:\s*(?:ms\d+\s*)?(\d+)(?:\s*[-–]\s*(\d+))?\s*\]')
HEAD2 = re.compile(r'^#\s*(?:قوله|وقوله)[^{]{0,40}\{(.+?)\}')
def clean(t):
    t = re.sub(r'PageV\d+P\d+', '', t); t = re.sub(r'ms\d+', '', t); t = re.sub(r'/\d+[أب]?/', '', t)
    t = re.sub(r'\(\d+\)', '', t); t = re.sub(r'^#\s*', '', t)
    t = re.sub(r'\s+', ' ', t).replace(' ،', '،').replace(' .', '.').replace(' :', ':').strip()
    return t
out, cur, unk, curS = {}, None, 0, None
for ln in lines:
    ms_ = re.match(r'^#\s*(?:-\s*في\s*)?سورة\s+([^\s(]+(?:\s+[^\s(]+)?)', ln)
    if ms_ and not HEAD2.match(ln):
        n_ = surah_no(re.sub(r'ms\d+', '', ms_.group(1)))
        if n_: curS = n_
    m = HEAD.match(ln)
    if not m:
        m2 = HEAD2.match(ln)
        if m2 and curS:
            a1 = find_ayah(curS, m2.group(1))
            if a1:
                cur = out.setdefault(f'{curS}:{a1}', {'to': a1, 'h': clean(m2.group(1)), 't': []}); continue
    if m:
        s = surah_no(re.sub(r'ms\d+', '', m.group(2))); a1 = int(m.group(3)); a2 = int(m.group(4) or a1)
        if s: curS = s
        if s and 1 <= a1 <= meta['surahs'][s - 1]['ayahs']:
            key = f'{s}:{a1}'
            cur = out.setdefault(key, {'to': a2, 'h': clean(m.group(1)), 't': []})
        else: cur = None; unk += 1
        continue
    if re.match(r'^#\s*\(\d+\)', ln): continue          # حواشي المحقق (التخريج) — تُستبعد من النص
    if ln.startswith('#') and cur is not None:
        if re.match(r'^#\s*(سورة|القول في)', ln): cur = None; continue
        c = clean(ln)
        if c and not c.startswith('|'): cur['t'].append(c)
for v in out.values(): v['t'] = '\n'.join(v['t'])
out = {k: v for k, v in out.items() if v['t']}
path = os.path.join(ROOT, 'data/quran/asbab-ar.json')
json.dump(out, open(path, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
print('entries', len(out), 'unmatched headers', unk, 'KB', os.path.getsize(path) // 1024)
