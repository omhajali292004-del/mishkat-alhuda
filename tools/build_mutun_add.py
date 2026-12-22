#!/usr/bin/env python3
"""
مشكاة الهدى — الدفعة الثانية من المتون (نصوص تراثية في الملك العام من OpenITI: المكتبة الشاملة والجامع الكبير).
يقرأ الفهرس الحالي ويضيف إليه أو يستبدل، ثم يعيد تصنيف الفنون. يستعمل دوال التنظيف وضبط الآيات من build_mutun_more.
الاستخدام: python3 tools/build_mutun_add.py <مجلد المصادر>   (وفيه t2/)
"""
import sys, os, re, json
HERE = os.path.dirname(os.path.abspath(__file__)); G = {'__file__': os.path.join(HERE, 'build_mutun_more.py'), '__name__': 'lib'}
code = open(G['__file__'], encoding='utf-8').read(); exec(compile(code[:code.index("AR = str.maketrans")], 'build_mutun_more', 'exec'), G)   # الدوال فقط دون البناء
clean, norm, LET, ratio, fam, verses_in, audio, OUT, SRC = (G[k] for k in ('clean', 'norm', 'LET', 'ratio', 'fam', 'verses_in', 'audio', 'OUT', 'SRC'))
A = str.maketrans('٠١٢٣٤٥٦٧٨٩', '0123456789')
def raw(f): return open(f'{SRC}/t2/{f}', encoding='utf-8').read().split('#META#Header#End#')[1].translate(A)
SEP = re.compile(r'\s*(?:\.{2,}(?:\s*\.{2,})*|\*{1,3}|%)\s*')
def tidy(h):
    h = re.sub(r'\(\s*¬?\s*\d+\s*\)|«\s*\d+\s*»|\[\s*\d+\s*\]|\bms\d+\b|أ/\d+|ب/\d+|ج/\d+', ' ', h); h = re.sub(r'^\s*\d+\s*[-–.)]*\s*', '', h)
    h = re.sub(r'[()\[\]{}•]', '', h); h = re.sub(r'\s+([،,.؛;:؟!])', r'\1', clean(h)).replace(',', '،').replace(';', '؛'); return h.strip(' .،:؛-|"')
def verses(f, start=None, stop=None, alt=False, skip=()):
    t = raw(f); 
    if start: t = t[t.index(start):]
    if stop: t = t[:t.index(stop)]
    t = re.sub(r'(PageV\d+P\d+)[^\n]*\n~~', r'\n# ', t); t = re.sub(r'PageV\d+P\d+', ' ', t)
    L = []
    for ln in t.split('\n'):
        if ln.startswith('~~') and not SEP.search(ln[2:]) and L and not L[-1].startswith('###'): L[-1] += ' ' + ln[2:]
        else: L.append(ln)
    secs, ch, pend = [], 'المقدمة', None
    def put(a, b):
        if not secs or secs[-1]['title'] != ch: secs.append({'title': ch, 'verses': []})
        secs[-1]['verses'].append([a, b])
    for ln in L:
        head = ln.startswith('###'); x = re.sub(r'^[#|~\s]+(?:AUTO|CHECK)?\s*|^#+\s*', '', ln).strip()
        p = [tidy(q) for q in SEP.split(x)]; p = [q for q in p if len(LET.findall(q)) > 1]
        if any(s in x for s in skip): continue
        if len(p) >= 2 and not head: put(p[0], ' '.join(p[1:])); continue
        if not p or len(LET.findall(p[0])) < 3: continue
        if alt and not head and not x.startswith('باب '):
            if pend: put(pend, p[0]); pend = None
            else: pend = p[0]
            continue
        if head or len(p[0]) < 70: 
            if len(p[0]) < 90 and not re.match(r'^(أبياتها|بسم الله|أجاب|نونية|منظومة|نخبة الفكر|كمال الدين|المورث|الحمة اسم)', p[0]): ch = re.sub(r'^لباب', 'الباب', p[0].split(' أبياتها')[0]).replace('مقدمة المؤلف', 'المقدمة'); ch = re.sub(r'^و(?=نواقض|الحيض)', '', ch)
    return secs
def cut(f, a, b, name):  # يقتطع متناً من مجموع ويكتبه بصيغة prose
    t = raw(f); i = t.index(a); t = t[i:t.index(b, i)]; t = re.sub(r'@QB@\s*(.*?)\s*@QE@', r'{\1}', t.replace('\n~~', ' ').replace('^', '')); t = re.sub(r'\n# \|', '\n# ', t).replace(' | ', '\n# ')
    t = re.sub(r'PageV\d+P\d+', ' ', t); open(f'{SRC}/t/{name}', 'w', encoding='utf-8').write('#META#Header#End#\n# ' + t)
SA, SB = 'نص المكتبة الشاملة عبر OpenITI', 'نص المكتبة الشاملة عبر OpenITI، والآيات من نص المصحف'
V = [
 ('nuniyyat_qahtani', dict(f='qahtani.0'), 'نونية القحطاني', 'نونية القحطاني في السنة والآداب', 'أبو محمد عبد الله بن محمد القحطاني الأندلسي', 'العقيدة', 3, []),
 ('taiyya_qadar', dict(f='taiyya.1', skip=('نص السؤال',)), 'التائية في القدر', 'التائية في الرد على من احتج بالقدر', 'شيخ الإسلام ابن تيمية (ت 728هـ)', 'العقيدة', 3, []),
 ('kabair_nazm', dict(f='kabair.0'), 'منظومة الكبائر', 'منظومة في عدّ الكبائر', 'شرف الدين موسى الحجاوي (ت 968هـ)', 'الآداب', 1, ['060-Mandhumat_alkabaer.mp3']),
 ('qasab_sukkar', dict(f='qasab.0'), 'قصب السكر', 'قصب السكر نظم نخبة الفكر', 'الأمير محمد بن إسماعيل الصنعاني (ت 1182هـ)', 'المصطلح', 3, []),
 ('rutba', dict(f='rutba.0', skip=('نسخة مصححة', 'عدد الأبيات')), 'الرتبة', 'الرتبة في نظم النخبة', 'كمال الدين الشمني (ت 821هـ)', 'المصطلح', 3, []),
 ('nazm_bulugh', dict(f='nbulugh.0', skip=('تم بحمد الله',)), 'نظم بلوغ المرام', 'منظومة بلوغ المرام (كتاب الطهارة)', 'الأمير محمد بن إسماعيل الصنعاني (ت 1182هـ)', 'الحديث', 3, []),
 ('alfiyyat_sira', dict(f='alfsira.1'), 'ألفية السيرة', 'ألفية السيرة النبوية (الدرر السنية)', 'الحافظ زين الدين العراقي (ت 806هـ)', 'السيرة', 4, []),
 ('riyadat_sibyan', dict(f='riyada.0', skip=('للفقيه',)), 'رياضة الصبيان', 'منظومة رياضة الصبيان في آداب التربية', 'شمس الدين محمد الرملي (ت 1004هـ)', 'الآداب', 1, []),
 ('unwan_hikam', dict(f='busti.0'), 'عنوان الحكم', 'نونية أبي الفتح البستي (عنوان الحكم)', 'أبو الفتح علي بن محمد البستي (ت 400هـ)', 'الآداب', 1, []),
 ('qawaid_irab', dict(f='qawaidirab.0', skip=('وكتبه', 'فلا تنسوه', 'رحمه الله تعالى', 'للإمام')), 'نظم قواعد الإعراب', 'نظم قواعد الإعراب', 'منسوب إلى الإمام ابن مالك (ت 672هـ)', 'النحو', 2, []),
 ('lamiyyat_afal', dict(f='lamiyyat.0', start='### | AUTO مقدمة', alt=True), 'لامية الأفعال', 'لامية الأفعال في الصرف', 'الإمام محمد بن مالك (ت 672هـ)', 'الصرف', 3, []),
 ('miat_maani', dict(f='shihna.1'), 'مائة المعاني والبيان', 'منظومة ابن الشحنة في المعاني والبيان والبديع', 'محب الدين ابن الشحنة (ت 815هـ)', 'البلاغة', 2, []),
 ('istiara', dict(f='isticara.0', skip=('لمنصور', 'المتوفي')), 'منظومة الاستعارة', 'منظومة الطبلاوي في الاستعارة', 'منصور الطبلاوي (ت 1014هـ)', 'البلاغة', 3, []),
 ('muwatta_fasih', dict(f='muwatta.1', start='# حمد الإله واجب'), 'موطأة الفصيح', 'موطأة الفصيح نظم فصيح ثعلب', 'مالك بن المرحّل (ت 699هـ)', 'اللغة', 4, []),
 ('muthallath_qutrub', dict(f='qutrub.0', skip=('بسم الله',)), 'نظم مثلث قطرب', 'المورث لمشكل المثلث', 'عبد العزيز المغربي المكناسي (ت 964هـ)', 'اللغة', 2, []),
]
cut('rasail.0', 'اعلم أن نواقض الإسلام', '# | 2 ( الرسالة العاشرة', 'nawaqid')
O = [
 ('nawaqid', 'nawaqid', 'نواقض الإسلام', 'نواقض الإسلام العشرة', 'الشيخ محمد بن عبد الوهاب (ت 1206هـ)', 'العقيدة', 1, ['010-Nawaqid_alislam.mp3']),
 ('jahiliyya', 'jahiliyya.2', 'مسائل الجاهلية', 'مسائل الجاهلية التي خالف فيها رسول الله ﷺ أهل الجاهلية', 'الشيخ محمد بن عبد الوهاب (ت 1206هـ)', 'العقيدة', 2, []),
 ('muzani', 'muzani.1', 'شرح السنة للمزني', 'شرح السنة', 'الإمام إسماعيل بن يحيى المزني (ت 264هـ)', 'العقيدة', 2, []),
 ('taqrib_nawawi', 'taqrib.1', 'التقريب والتيسير', 'التقريب والتيسير لمعرفة سنن البشير النذير', 'الإمام النووي (ت 676هـ)', 'المصطلح', 4, []),
 ('safina', 'safina.0', 'سفينة النجاة', 'سفينة النجاة في الفقه الشافعي', 'سالم بن سمير الحضرمي (ت 1271هـ)', 'الفقه', 1, []),
 ('abu_shuja', 'shuja.0', 'متن أبي شجاع', 'الغاية والتقريب في الفقه الشافعي', 'القاضي أبو شجاع الأصفهاني (ت 593هـ)', 'الفقه', 2, []),
 ('ashmawiyya', 'ashmawi.0', 'العشماوية', 'المقدمة العشماوية في الفقه المالكي', 'عبد الباري العشماوي (ت نحو 1000هـ)', 'الفقه', 1, []),
 ('akhdari', 'akhdari.0', 'مختصر الأخضري', 'مختصر الأخضري في العبادات (الفقه المالكي)', 'عبد الرحمن الأخضري (ت 983هـ)', 'الفقه', 1, []),
 ('nur_idah', 'nuridah.0', 'نور الإيضاح', 'نور الإيضاح ونجاة الأرواح (الفقه الحنفي)', 'حسن بن عمار الشرنبلالي (ت 1069هـ)', 'الفقه', 2, []),
 ('quduri', 'quduri.0', 'مختصر القدوري', 'مختصر القدوري في الفقه الحنفي', 'أبو الحسين أحمد القدوري (ت 428هـ)', 'الفقه', 3, []),
 ('kanz', 'kanz.0', 'كنز الدقائق', 'كنز الدقائق في الفقه الحنفي', 'أبو البركات النسفي (ت 710هـ)', 'الفقه', 4, []),
 ('khiraqi', 'khiraqi.1', 'مختصر الخرقي', 'مختصر الخرقي في الفقه الحنبلي', 'أبو القاسم الخرقي (ت 334هـ)', 'الفقه', 3, []),
 ('minhaj_wusul', 'minhajwusul.0', 'منهاج الوصول', 'منهاج الوصول إلى علم الأصول', 'القاضي ناصر الدين البيضاوي (ت 685هـ)', 'أصول الفقه', 4, []),
 ('taqrib_wusul', 'juzayy.0', 'تقريب الوصول', 'تقريب الوصول إلى علم الأصول', 'أبو القاسم ابن جزي الغرناطي (ت 741هـ)', 'أصول الفقه', 3, []),
 ('kafiya', 'kafiya.0', 'الكافية', 'الكافية في علم النحو', 'جمال الدين ابن الحاجب (ت 646هـ)', 'النحو', 4, []),
 ('shafiya', 'shafiya.1', 'الشافية', 'الشافية في علم التصريف', 'جمال الدين ابن الحاجب (ت 646هـ)', 'الصرف', 4, []),
 ('talkhis', 'talkhis.1', 'تلخيص المفتاح', 'تلخيص المفتاح في المعاني والبيان والبديع', 'الخطيب جلال الدين القزويني (ت 739هـ)', 'البلاغة', 4, []),
 ('fasih', 'fasih.0', 'فصيح ثعلب', 'كتاب الفصيح', 'أبو العباس أحمد بن يحيى ثعلب (ت 291هـ)', 'اللغة', 3, []),
]
def ttl(h): return re.sub(r'\s+', ' ', re.sub(r'^(AUTO|CHECK)\b|[\[\]¬|]|\(\s*\)', ' ', h)).strip(' .:-،')
JUNK = re.compile(r'^(المجلد|تم الكتاب|كتاب نور الايضاح|قال الشيخ الإمام العالم$|محمد بن عبد الوهاب رحمه الله تعالى$|للإمام أبي البركات|\(¬\))')
def post(i, secs):
    out = []
    for s in secs:
        t = ttl(s['title']) or 'المقدمة'
        if i == 'muzani' and t.startswith('بسم الله'): t = 'المقدمة'; s['paras'] = [p for p in s['paras'] if p.startswith('عصمنا')] or s['paras']
        cur = {'title': t, 'paras': []}
        for p in s['paras']:
            p = re.sub(r'\(\s*¬\s*\d*\s*\)|¬\d*|#|<[^>]+>', ' ', p); p = re.sub(r'(?<=[\u0621-\u064A])\d+(?=[\s.،)]|$)', '', p); p = re.sub(r'(\[[^\[\]]+: \d+\]) الآية \1', r'\1', p)
            for q in (re.split(r'\s*\|\s*', p) if i == 'akhdari' else re.split(r'(?<=[.])\s+(?=(?:ويقال|وتقول|تقول)\b)', p) if i == 'fasih' and len(p) > 350 else [p]):
                q = re.sub(r'\(\s*\(\s*(.*?)\s*\)\s*\)', r'(\1)', q); q = re.sub(r'\(\s+', '(', q); q = re.sub(r'\s+\)', ')', q); q = re.sub(r'\s+([،,.؛:؟!])', r'\1', q); q = re.sub(r'\s+', ' ', q).strip(' ،:-|')
                if len(LET.findall(q)) < 4 or JUNK.match(q): continue
                h = re.match(r'^\(?((?:باب|فصل في|فصل فى|كتاب) [^().،:]{3,60})\)?[.،:]?\s*(.*)$', q) if i in ('akhdari', 'nur_idah') else None
                if h and (i == 'akhdari' and q[0] == '(' or i == 'nur_idah' and len(h.group(1)) < 46 and (not h.group(2) or '،' in q[:60])):
                    if cur['paras']: out.append(cur)
                    cur = {'title': h.group(1).strip(), 'paras': []}; q = h.group(2)
                    if len(LET.findall(q)) < 4: continue
                cur['paras'].append(q)
        if cur['paras']: out.append(cur)
    return out
idx = json.load(open(f'{OUT}/index.json', encoding='utf-8')); pos = {m['id']: i for i, m in enumerate(idx)}
def write(m, n):
    json.dump(m, open(f'{OUT}/{m["id"]}.json', 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    e = {**{k: m[k] for k in ('id', 'title', 'full', 'author', 'field', 'kind', 'level', 'dia', 'source')}, 'count': n, 'readers': [a['reader'] for a in m.get('audio', [])]}
    if m['id'] in pos: idx[pos[m['id']]] = e
    else: pos[m['id']] = len(idx); idx.append(e)
for i, kw, title, full, author, field, lv, au in V:
    secs = verses(**kw); n = sum(len(s['verses']) for s in secs); r = ratio(' '.join(a + b for s in secs for a, b in s['verses']))
    write({'id': i, 'title': title, 'full': full, 'author': author, 'field': field, 'kind': 'poem', 'level': lv, 'dia': fam(r), 'sections': secs, 'source': SA, 'audio': audio(au)}, n)
for i, f, title, full, author, field, lv, au in O:
    if not os.path.exists(f'{SRC}/t/{f}'): open(f'{SRC}/t/{f}', 'w', encoding='utf-8').write(open(f'{SRC}/t2/{f}', encoding='utf-8').read())
    secs = post(i, G['prose'](f)); n = sum(len(s['paras']) for s in secs); r = ratio(' '.join(re.sub('﴿[^﴾]*﴾', '', p) for s in secs for p in s['paras']))
    write({'id': i, 'title': title, 'full': full, 'author': author, 'field': field, 'kind': 'prose', 'level': lv, 'dia': fam(r), 'sections': secs, 'source': SB, 'audio': audio(au)}, n)
idx = [m for m in idx if m['id'] not in ('minhaj', 'risala', 'khalil', 'manar')]
RE = {'maqsud': 'الصرف', **{k: 'المصطلح' for k in ('bayquniyya', 'alfiyyat_iraqi', 'alfiyyat_suyuti', 'hidaya_riwaya', 'nukhba')}}
for m in idx: m['field'] = RE.get(m['id'], 'النحو' if m['field'] == 'النحو والصرف' else m['field'])
json.dump(idx, open(f'{OUT}/index.json', 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
print(len(idx), 'متناً', G['stat'])
for m in idx:
    if m['id'] in {x[0] for x in V + O}: s = json.load(open(f'{OUT}/{m["id"]}.json', encoding='utf-8'))['sections']; print(m['id'], m['count'], m['dia'], len(s), os.path.getsize(f'{OUT}/{m["id"]}.json') // 1024, 'KB', '|', ' / '.join(x['title'] for x in s[:5])[:150])
