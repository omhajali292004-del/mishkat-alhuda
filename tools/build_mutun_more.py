#!/usr/bin/env python3
"""
مشكاة الهدى — توسيع مكتبة المتون
المصادر (نصوص تراثية في الملك العام):
  S = github.com/Shk199/mutoon-api   (منظومات كاملة الترقيم)
  B = github.com/beshirswed1/motoon  (ما ثبت اكتماله فقط)
  O = github.com/OpenITI             (المتون النثرية من المكتبة الشاملة)
الشطران يُفصلان بـ mutun_split (دقته 95–100% على المتون المرجعية)، والآيات تُضبط من نص المصحف.
الاستخدام: python3 tools/build_mutun_more.py <مجلد المصادر>
"""
import json, os, re, sys, html, glob
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from mutun_split import clean, norm, split_all
SRC = sys.argv[1]; ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'); OUT = os.path.join(ROOT, 'data', 'mutun')
S, B = f'{SRC}/r_Shk199_mutoon-api', f'{SRC}/r_beshirswed1_motoon/src/lib/data/books'
DIA = re.compile('[\u064B-\u0652]'); LET = re.compile('[\u0621-\u064A]')
AUD = 'https://archive.org/download/Mutun_Sawtiya/'
# معرف: (المصدر، العنوان، الاسم الكامل، المؤلف، الفن، المستوى، ملفات الصوت)
P = [
 ('salam_wusul','Aqeda_solamwosol','سلم الوصول','سلم الوصول إلى علم الأصول في التوحيد','الشيخ حافظ بن أحمد الحكمي (ت 1377هـ)','العقيدة',2,['080-Sollam_alwossoul_ila_ilm_al-ossoul.mp3']),
 ('haiyya','Aqeda_7aeyya','حائية ابن أبي داود','المنظومة الحائية في السنة','الإمام أبو بكر بن أبي داود (ت 316هـ)','العقيدة',1,[]),
 ('lamiya_taymiyya','Aqeda_lamia','اللامية المنسوبة لابن تيمية','اللامية في الاعتقاد','تُنسب إلى شيخ الإسلام ابن تيمية (ت 728هـ)','العقيدة',1,[]),
 ('safariniyya','Aqeda_safaira','السفارينية','الدرة المضية في عقد أهل الفرقة المرضية','الشيخ محمد بن أحمد السفاريني (ت 1188هـ)','العقيدة',3,[]),
 ('daliya','Aqeda_alkawazane','دالية الكلوذاني','الدالية في السنة','أبو الخطاب الكلوذاني (ت 510هـ)','العقيدة',2,[]),
 ('nazm_tahawiyya','Aqeda_altahaweya','نظم الطحاوية','نظم العقيدة الطحاوية','الشيخ محمد بن الدناه الأجودي الشنقيطي','العقيدة',2,[]),
 ('risalat_huda','Aqeda_alhoda','رسالة الهدى','منظومة رسالة الهدى في اتباع النبي المقتدى','الشيخ محمد سعيد صفر المدني (ت 1194هـ)','العقيدة',3,[]),
 ('nuniyya',['Aqeda_noniya%d'%i for i in range(1,7)],'نونية ابن القيم','الكافية الشافية في الانتصار للفرقة الناجية','الإمام ابن القيم (ت 751هـ)','العقيدة',4,[]),
 ('lamiya_qayyim','Aqeda_lamiatebnalqayem','لامية ابن القيم في السماع','لامية ابن القيم في ذم السماع','الإمام ابن القيم (ت 751هـ)','العقيدة',3,[]),
 ('aisha','Aqeda_omulmomenen','قصيدة ابن بهيج','قصيدة في الدفاع عن أم المؤمنين عائشة رضي الله عنها','أبو عمران موسى بن بهيج الأندلسي','العقيدة',2,[]),
 ('bayquniyya','Hadeth_bayqonia','البيقونية','المنظومة البيقونية في مصطلح الحديث','عمر بن محمد البيقوني (ت نحو 1080هـ)','الحديث',1,['072-Baykouniah.mp3']),
 ('alfiyyat_iraqi','Hadeth_erakihadeeth','ألفية العراقي','التبصرة والتذكرة في علوم الحديث','الحافظ زين الدين العراقي (ت 806هـ)','الحديث',4,[]),
 ('alfiyyat_suyuti','Hadeth_soyoty','ألفية السيوطي','ألفية السيوطي في علم الحديث','الحافظ جلال الدين السيوطي (ت 911هـ)','الحديث',4,[]),
 ('hidaya_riwaya','Hadeth_hedayarewaya','الهداية في علم الرواية','الهداية في علم الرواية','الإمام ابن الجزري (ت 833هـ)','الحديث',4,[]),
 ('rahbiyya','Fiqh_rahbya','الرحبية','بغية الباحث عن جمل الموارث (الرحبية في الفرائض)','الإمام محمد بن علي الرحبي (ت 577هـ)','الفرائض',2,['084-Arrahbiyah.mp3']),
 ('zubad','Fiqh_zobad','متن الزبد','صفوة الزبد في الفقه الشافعي','الإمام أحمد بن رسلان (ت 844هـ)','الفقه',4,[]),
 ('nihayat_tadrib','Fiqh_nehaya','نهاية التدريب','نهاية التدريب في نظم غاية التقريب (الفقه الشافعي)','شرف الدين يحيى العمريطي (ت بعد 989هـ)','الفقه',4,[]),
 ('murshid','Fiqh_almorshedalmoeen','المرشد المعين','المرشد المعين على الضروري من علوم الدين (الفقه المالكي)','عبد الواحد بن عاشر (ت 1040هـ)','الفقه',2,[]),
 ('mufradat','Fiqh_mofradatahmad','مفردات أحمد','النظم المفيد الأحمد في مفردات الإمام أحمد','محمد بن علي العمري المقدسي (ت 820هـ)','الفقه',4,[]),
 ('tashil_turuqat','Fiqh_tasheeltorokat','نظم الورقات','تسهيل الطرقات في نظم الورقات','شرف الدين يحيى العمريطي (ت بعد 989هـ)','أصول الفقه',2,['082-Nadhm_alwaraqat_al-amrity.mp3']),
 ('maraqi','Fiqh_sood','مراقي السعود','مراقي السعود لمبتغي الرقي والصعود','سيدي عبد الله بن الحاج إبراهيم العلوي الشنقيطي (ت 1230هـ)','أصول الفقه',4,[]),
 ('mahya','Fiqh_mahyaa','مهيع الوصول','مهيع الوصول إلى علم الأصول','أبو بكر بن عاصم الغرناطي (ت 829هـ)','أصول الفقه',4,[]),
 ('nazm_ajurrumiyya','ArabicLang_ajromia','نظم الآجرومية','نظم ابن آبّ على الآجرومية','محمد بن آبّ القلاوي التواتي (ت 1160هـ)','النحو والصرف',1,[]),
 ('alfiyyat_malik','ArabicLang_ibnmalik','ألفية ابن مالك','الخلاصة في النحو والصرف','الإمام محمد بن مالك (ت 672هـ)','النحو والصرف',4,[]),
 ('maqsud','ArabicLang_maqsoodsarf','نظم المقصود','نظم المقصود في الصرف','أحمد بن عبد الرحيم الطهطاوي','النحو والصرف',3,[]),
 ('khaqaniyya','Tajweed_khaqani','الخاقانية','القصيدة الخاقانية في التجويد','أبو مزاحم الخاقاني (ت 325هـ)','التجويد',2,[]),
 ('sakhawi','Tajweed_alsakhawi','نونية السخاوي','عمدة المفيد وعدة المجيد في معرفة التجويد','علم الدين السخاوي (ت 643هـ)','التجويد',2,[]),
 ('mufid','Tajweed_mofedtajweed','المفيد في التجويد','منظومة المفيد في علم التجويد','شهاب الدين أحمد الطيبي (ت 979هـ)','التجويد',3,[]),
 ('hidayat_sibyan','Tajweed_nabhan','هداية الصبيان','هداية الصبيان في تجويد القرآن','سعيد بن سعد بن نبهان الحضرمي (ت 1354هـ)','التجويد',1,[]),
 ('durra','Quran_doraa','الدرة المضية','الدرة المضية في القراءات الثلاث المتممة للعشر','الإمام ابن الجزري (ت 833هـ)','القراءات',4,[]),
 ('tayyiba','Quran_tayba','طيبة النشر','طيبة النشر في القراءات العشر','الإمام ابن الجزري (ت 833هـ)','القراءات',4,[]),
 ('durar_lawami','Quran_dorarlawame3','الدرر اللوامع','الدرر اللوامع في أصل مقرأ الإمام نافع','أبو الحسن علي بن بري (ت 730هـ)','القراءات',3,[]),
 ('munabbiha','Quran_monabeha','الأرجوزة المنبهة','الأرجوزة المنبهة على أسماء القراء والرواة وأصول القراءات','الإمام أبو عمرو الداني (ت 444هـ)','القراءات',4,[]),
 ('fawaid_mutabara','Quran_arb3ashwath','الفوائد المعتبرة','الفوائد المعتبرة في القراءات الأربع بعد العشرة','الشيخ محمد بن أحمد المتولي (ت 1313هـ)','القراءات',4,[]),
 ('minhat_mawla','Quran_minhamitwaly','منحة مولي البر','منحة مولي البر فيما زاده النشر على الشاطبية والدرة','الشيخ محمد هلالي الإبياري (ت 1343هـ)','القراءات',4,[]),
 ('ithaf_bariyya','Quran_tahrerat','إتحاف البرية','إتحاف البرية بتحريرات الشاطبية','الشيخ حسن خلف الحسيني (ت 1342هـ)','القراءات',4,[]),
 ('aqila','RasimAndSetting_aqylaa','عقيلة أتراب القصائد','عقيلة أتراب القصائد في رسم المصحف','الإمام الشاطبي (ت 590هـ)','علوم القرآن',4,[]),
 ('mawrid','RasimAndSetting_mowridalthaman','مورد الظمآن','مورد الظمآن في رسم أحرف القرآن','محمد بن محمد الخراز (ت 718هـ)','علوم القرآن',4,[]),
 ('nazimat_zuhr','adAy_nathmitzohr','ناظمة الزهر','ناظمة الزهر في عد آي القرآن','الإمام الشاطبي (ت 590هـ)','علوم القرآن',4,[]),
 ('hidayat_murtab','Motashabeh_hidayatmortab','هداية المرتاب','هداية المرتاب وغاية الحفاظ والطلاب في متشابه الكتاب','علم الدين السخاوي (ت 643هـ)','علوم القرآن',3,[]),
 ('gharib','Tafseer_gharebalquran','ألفية غريب القرآن','ألفية العراقي في غريب القرآن','الحافظ زين الدين العراقي (ت 806هـ)','علوم القرآن',4,[]),
 ('zamzamiyya','Tafseer_zamzami','منظومة الزمزمي','منظومة التفسير في علوم القرآن','عبد العزيز الزمزمي المكي (ت 976هـ)','علوم القرآن',2,[]),
 ('miiyya','Sera_orjoza','الأرجوزة الميئية','الأرجوزة الميئية في ذكر حال أشرف البرية','ابن أبي العز الحنفي (ت 792هـ)','السيرة',1,[]),
 ('dhat_shifa','Sera_thatshefa','ذات الشفا','ذات الشفا في سيرة النبي والخلفا','الإمام ابن الجزري (ت 833هـ)','السيرة',3,[]),
 ('lamiyat_wardi','Adab_lamiaibnwardi','لامية ابن الوردي','لامية ابن الوردي في الآداب والنصائح','زين الدين عمر بن الوردي (ت 749هـ)','الآداب',1,[]),
 ('ilbiri','Adab_alberi','تائية الإلبيري','تائية أبي إسحاق الإلبيري في الحث على العلم','أبو إسحاق الإلبيري (ت 460هـ)','الآداب',2,[]),
]
PB = [
 ('mulha','mulhat_al_irab','ملحة الإعراب','ملحة الإعراب في النحو','الإمام القاسم بن علي الحريري (ت 516هـ)','النحو والصرف',2,['088-Molhat_al-i3raab.mp3']),
 ('sullam','al_sullam_al_munawraq','السلم المنورق','السلم المنورق في علم المنطق','عبد الرحمن الأخضري (ت 983هـ)','المنطق',3,[]),
 ('maqasid','al_maqasid_al_sunniyyah','المقاصد السنية','المقاصد السنية في نظم التدمرية','أحمد بن علي بن مشرف (ت 1285هـ)','العقيدة',3,[]),
 ('barahin','al_barahin_al_muwaddihat','البراهين الموضحات','البراهين الموضحات في نظم كشف الشبهات','محمد الطيب الأنصاري (ت 1363هـ)','العقيدة',3,[]),
 ('lulu_manzum','al_lulu_al_manzum_marsoom','اللؤلؤ المنظوم','اللؤلؤ المنظوم في ذكر جملة من المرسوم','الشيخ محمد بن أحمد المتولي (ت 1313هـ)','علوم القرآن',3,[]),
]
O = [
 ('qawaid4','QawacidArbaca.Shamela0008524','القواعد الأربع','القواعد الأربع','الشيخ محمد بن عبد الوهاب (ت 1206هـ)','العقيدة',1,['003-Qawaid_4.mp3']),
 ('tawhid','Tawhid.Shamela0011318','كتاب التوحيد','كتاب التوحيد الذي هو حق الله على العبيد','الشيخ محمد بن عبد الوهاب (ت 1206هـ)','العقيدة',2,['008-Ketab_tawheed_full.mp3']),
 ('kashf','KashfShubuhat.Shamela0030850','كشف الشبهات','كشف الشبهات','الشيخ محمد بن عبد الوهاب (ت 1206هـ)','العقيدة',2,['009-Kashf-ash-shobohaat.mp3']),
 ('fadl_islam','FadlIslam.Shamela0011221','فضل الإسلام','فضل الإسلام','الشيخ محمد بن عبد الوهاب (ت 1206هـ)','العقيدة',2,['004-Fadh_alislam.mp3']),
 ('lumca','lumca','لمعة الاعتقاد','لمعة الاعتقاد الهادي إلى سبيل الرشاد','الإمام موفق الدين ابن قدامة (ت 620هـ)','العقيدة',2,['040-Lomaat_ali3tiqad.mp3']),
 ('wasitiyya','wasit','العقيدة الواسطية','العقيدة الواسطية','شيخ الإسلام ابن تيمية (ت 728هـ)','العقيدة',2,['041-Alwassitiah.mp3']),
 ('tadmuriyya','tadmur','التدمرية','الرسالة التدمرية','شيخ الإسلام ابن تيمية (ت 728هـ)','العقيدة',4,[]),
 ('usul_sunna','usulsunna','أصول السنة','أصول السنة','الإمام أحمد بن حنبل (ت 241هـ)','العقيدة',2,['045-Oussoul_assuna.mp3']),
 ('nukhba','nukhba','نخبة الفكر','نخبة الفكر في مصطلح أهل الأثر','الحافظ ابن حجر العسقلاني (ت 852هـ)','الحديث',3,['071-Nokhbat_al-fikr.mp3']),
 ('bulugh','bulugh','بلوغ المرام','بلوغ المرام من أدلة الأحكام','الحافظ ابن حجر العسقلاني (ت 852هـ)','الحديث',4,[]),
 ('shurut_salat','ShurutSalat.Shamela0011266','شروط الصلاة','شروط الصلاة وأركانها وواجباتها','الشيخ محمد بن عبد الوهاب (ت 1206هـ)','الفقه',1,['002-Chorout-assalah.mp3']),
 ('zad','zad','زاد المستقنع','زاد المستقنع في اختصار المقنع (الفقه الحنبلي)','شرف الدين الحجاوي (ت 968هـ)','الفقه',4,[]),
 ('umdat_fiqh','cumdafiqh','عمدة الفقه','عمدة الفقه (الفقه الحنبلي)','الإمام موفق الدين ابن قدامة (ت 620هـ)','الفقه',3,['075-Omdat_al-fiqh_ibn_qodaamah_%d.mp3'%i for i in range(1,7)]),
 ('akhsar','akhsar','أخصر المختصرات','أخصر المختصرات في الفقه الحنبلي','محمد بن بدر الدين بن بلبان (ت 1083هـ)','الفقه',3,[]),
 ('waraqat','waraqat','الورقات','الورقات في أصول الفقه','إمام الحرمين الجويني (ت 478هـ)','أصول الفقه',2,['083-Matn-alwaraqaat.mp3']),
 ('qatr','qatr','قطر الندى','متن قطر الندى وبل الصدى','ابن هشام الأنصاري (ت 761هـ)','النحو والصرف',3,['090-Qatr_annada_ibn_hisham.mp3']),
 ('shudhur','shudhur','شذور الذهب','متن شذور الذهب','ابن هشام الأنصاري (ت 761هـ)','النحو والصرف',4,[]),
 ('usul_tafsir','muqtafsir','مقدمة في أصول التفسير','مقدمة في أصول التفسير','شيخ الإسلام ابن تيمية (ت 728هـ)','علوم القرآن',3,['092-Moqadimah_fi_osol_attafsir.mp3']),
]
# ---------- ضبط الآيات من نص المصحف ----------
Q = json.load(open(os.path.join(ROOT, 'data/quran/simple.json'), encoding='utf-8')); META = json.load(open(os.path.join(ROOT, 'data/quran/meta.json'), encoding='utf-8'))['surahs']
SN = 'الفاتحة البقرة آل_عمران النساء المائدة الأنعام الأعراف الأنفال التوبة يونس هود يوسف الرعد إبراهيم الحجر النحل الإسراء الكهف مريم طه الأنبياء الحج المؤمنون النور الفرقان الشعراء النمل القصص العنكبوت الروم لقمان السجدة الأحزاب سبأ فاطر يس الصافات ص الزمر غافر فصلت الشورى الزخرف الدخان الجاثية الأحقاف محمد الفتح الحجرات ق الذاريات الطور النجم القمر الرحمن الواقعة الحديد المجادلة الحشر الممتحنة الصف الجمعة المنافقون التغابن الطلاق التحريم الملك القلم الحاقة المعارج نوح الجن المزمل المدثر القيامة الإنسان المرسلات النبأ النازعات عبس التكوير الانفطار المطففين الانشقاق البروج الطارق الأعلى الغاشية الفجر البلد الشمس الليل الضحى الشرح التين العلق القدر البينة الزلزلة العاديات القارعة التكاثر العصر الهمزة الفيل قريش الماعون الكوثر الكافرون النصر المسد الإخلاص الفلق الناس'.split()
assert len(SN) == 114
def qn(w):
    w = norm(w.replace('\u0670', '')); w = re.sub('[ؤئء]', '', w).replace('ى', 'ي').replace('ة', 'ه'); return w.replace('ا', '')
W, IDX = [], {}
for s, ay in enumerate(Q):
    for a, t in enumerate(ay):
        for w in t.split():
            k = qn(w)
            if k: IDX.setdefault(k, []).append(len(W)); W.append((k, w, s, a))
stat = {'ok': 0, 'no': 0}
def ayah(txt):
    ws = [k for w in re.sub(r'[^\u0621-\u0652\u0670 ]', ' ', txt).split() if (k := qn(w))]
    if len(ws) < 2: return None
    best = None
    for off in (0, 1):
        for i in IDX.get(ws[off] if off < len(ws) else '', []):
            i0 = i - off
            if i0 < 0 or i0 + len(ws) > len(W): continue
            m = sum(W[i0 + j][0] == ws[j] for j in range(len(ws))) / len(ws)
            if W[i0][2] == W[i0 + len(ws) - 1][2] and m >= .9 and (not best or m > best[0]): best = (m, i0)
            if best and best[0] == 1: break
        if best and best[0] == 1: break
    if not best: return None
    seg = W[best[1]:best[1] + len(ws)]; s, a1, a2 = seg[0][2], seg[0][3] + 1, seg[-1][3] + 1
    return '﴿' + ' '.join(w[1] for w in seg) + f'﴾ [{SN[s].replace("_", " ")}: {a1}' + (f'-{a2}]' if a2 != a1 else ']')
def verses_in(t):
    def rep(m):
        parts = re.split(r'\s+-\s+|\s*\*\s*', m.group(1)); r = ayah(' '.join(parts))
        stat['ok' if r else 'no'] += 1
        return r + ('' if False else '') if r else '﴿' + m.group(1).strip() + '﴾'
    t = re.sub(r'\{([^{}]{4,})\}(\s*\[[^\]]{2,30}:\s*[\d\-–، ,]+\])?', rep, t)
    return re.sub(r'(﴾ \[[^\[\]]{1,25}: [\d-]+\])\s*\[(?:سورة )?[^\[\]]{1,25}:?\s*[\d\-–، ,]+\]', r'\1', t)
# ---------- النثر من OpenITI ----------
FRONT = re.compile(r'^(المؤلف|المحقق|الناشر|الطبعة|عدد |الكتاب|تأليف|التأليف|\] ?:|مطبعة|جمال الدين محمد بن يوسف|الأنصاري الشهير|\(708|متن شرح|سنة الطبع|: المتن مشكول)')
def prose(f):
    raw = open(f'{SRC}/t/{f}', encoding='utf-8').read().split('#META#Header#End#')[1]
    if f == 'usulsunna': raw = raw[raw.index('أصول السنة عندنا'):raw.index('آخر الرسالة')]; raw = '# ' + raw
    raw = raw.replace('\n~~', ' '); raw = re.sub(r'\bms\d+\b', ' ', raw)
    raw = re.sub(r'(?<![.؟!:»"﴾}\])])[ \t]*\n?(?:#[ \t]*)?PageV\d+P\d+[ \t]*\n(?:# (?=[^#|\s\d])|(?=[\u0621-\u064A]))', ' ', raw)   # جملة انقطعت بين صفحتين
    raw = re.sub(r'PageV\d+P\d+', ' ', raw)
    secs = [{'title': 'المقدمة', 'paras': []}]
    for ln in raw.split('\n'):
        ln = ln.strip()
        if not ln: continue
        if ln.startswith('###'):
            h = re.sub(r'^###\s*[|$]*\s*', '', ln); h = re.sub(r'\s*\(?\d+\)?\s*[-.]?\s*$|^\d+\s*-?\s*', '', clean(h)).strip(' []:.-')
            h = h.strip('() '); 
            if f == 'bulugh' and len(LET.findall(h)) > 2 and not re.match(r'^(باب|كتاب|فصل|أبواب|مقدمة|خاتمة)', h): ln = '# ' + ln[3:].lstrip(' |$')
            elif len(LET.findall(h)) > 2 and h not in ('تنبيه', 'مدخل'): secs.append({'title': h[:90], 'paras': []}); continue
            else: continue
        x = clean(re.sub(r'^[#|\s]+', '', ln)); 
        if x.startswith(('هذا آخر ما تيسر. قوبل', 'قوبل هذا', 'فصل [')): continue
        if f == 'nukhba': x = re.sub(r'\[[^\]]*\]', '', x)
        if len(LET.findall(x)) < 3 or FRONT.match(x) or x in ('مدخل',): continue
        x = verses_in(x)
        x = re.sub(r'\(\d{1,3}\)', '', x); x = re.sub(r'(?<![\d\-:])(?<!: )\b\d{1,2}\b(?!\s*[-:\]\d])', '', x)
        x = re.sub(r'صلى الله عليه وسلم\s*-|-\s*صلى الله عليه وسلم\s*-?', 'ﷺ', x).replace('صلى الله عليه وسلم', 'ﷺ')
        x = re.sub(r'\s+([،,.؛:؟!])', r'\1', re.sub(r'([.،:])(?:\s*[.،:])+', r'\1', x)); x = re.sub(r'\s+', ' ', x).replace(',', '،').strip(' -.،') 
        if len(LET.findall(x)) < 3: continue
        P0 = secs[-1]['paras']
        if P0 and (len(x) < 18 or len(P0[-1]) < 18 or P0[-1].endswith(':') and len(x) < 120) and len(P0[-1]) < 260: P0[-1] = P0[-1] + ('، ' if P0[-1][-1] not in ':.،؟!' else ' ') + x; continue
        # الفقرات الطويلة تُقسم عند نهايات الجمل ليسهل حفظها
        cur = ''
        for part in re.split(r'(?<=[.؟!])\s+', x):
            if cur and len(cur) + len(part) > 340: secs[-1]['paras'].append(cur); cur = part
            else: cur = (cur + ' ' + part).strip()
        if cur: secs[-1]['paras'].append(cur)
    out = []
    for s in secs:   # دمج العناوين المتكررة وحذف الفارغة
        if s['paras'] and len(s['paras']) == 1 and norm(s['paras'][0]) == norm(s['title']): continue
        if s['paras'] and out and out[-1]['title'] == s['title']: out[-1]['paras'] += s['paras']
        elif s['paras']: out.append(s)
    return out
def ratio(t): return len(DIA.findall(t)) / max(1, len(LET.findall(t)))
def fam(r): return 'full' if r > .5 else 'part' if r > .1 else 'none'
idx = []
def write(m, n):
    json.dump(m, open(f'{OUT}/{m["id"]}.json', 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    idx.append({**{k: m[k] for k in ('id', 'title', 'full', 'author', 'field', 'kind', 'level', 'dia', 'source')}, 'count': n, 'readers': [a['reader'] for a in m.get('audio', [])]})
def audio(files): return [{'reader': 'تسجيلات «المتون الصوتية»', 'tracks': [{'t': 'المتن كاملاً' if len(files) == 1 else f'الجزء {i+1}', 'u': AUD + f, 'sec': None} for i, f in enumerate(files)]}] if files else []
def poem(rows, meta, src):   # rows: [(chapter, text)]
    HV, muz, _ = split_all([t for _, t in rows]); secs = []
    for (ch, _), (a, b) in zip(rows, HV):
        if not secs or secs[-1]['title'] != ch: secs.append({'title': ch, 'verses': []})
        secs[-1]['verses'].append([a, b])
    i, _, title, full, author, field, lv, au = meta; r = ratio(' '.join(t for _, t in rows))
    write({'id': i, 'title': title, 'full': full, 'author': author, 'field': field, 'kind': 'poem', 'level': lv, 'dia': fam(r), 'sections': secs, 'source': src, 'audio': audio(au)}, len(rows))
AR = str.maketrans('٠١٢٣٤٥٦٧٨٩', '0123456789')
for meta in P:
    fs = meta[1] if isinstance(meta[1], list) else [meta[1]]; rows = []
    for f in fs:
        pend = None
        for x in json.load(open(f'{S}/{f}.json', encoding='utf-8'))['segments']:
            t = clean(re.sub(r'\.{3,}', ' ', x['text'])); m = re.match(r'^\s*بيت\s*(\d+)\s*-\s*(.*)$', x['meta'].translate(AR)); ch = clean(re.sub(r'\(\d+\)', '', m.group(2) if m else x['meta'])).strip(' :.-')
            if not re.search(r'بيت\s*\d', x['meta'].translate(AR)) or len(LET.findall(t)) < 24 and re.match(r'^(ومن )?(كتاب|باب|فصل|بَابُ|فَصْلٌ)', t): pend = re.sub(r'\(\d+\)', '', t).strip(); continue
            if re.match(r'^صفحة \d+$', ch) or not ch: ch = rows[-1][0] if rows else 'المتن'
            if pend: ch = pend
            rows.append((ch[:90], t))
    poem(rows, meta, 'نص المنظومة من مشروع mutoon-api المفتوح، وقُسّم الشطران آلياً في مشكاة الهدى')
for meta in PB:
    V = [clean(v['text']) for v in json.load(open(f'{B}/{meta[1]}.json', encoding='utf-8'))['verses']]; rows, HV = [], []
    if meta[0] == 'sullam':
        k = 0; ch = 'المقدمة'; secs = []
        while k < len(V):
            if re.match(r'^(فصل|باب|خاتمة|اقسام)', norm(V[k]).strip()) and len(V[k].split()) <= 6 and not (k + 1 < len(V) and norm(V[k])[-1] == norm(V[k + 1])[-1]): ch = V[k].strip('? '); k += 1; continue
            if not secs or secs[-1]['title'] != ch: secs.append({'title': ch, 'verses': []})
            secs[-1]['verses'].append([V[k], V[k + 1] if k + 1 < len(V) else '']); k += 2
    else:
        secs = []; ch = 'المقدمة'
        HVs = split_all([v for v in V if '...' not in v])[0] if meta[0] == 'mulha' else []; h = iter(HVs)
        for v in V:
            if '...' in v: a, b = [clean(q) for q in v.split('...', 1)]
            elif meta[0] == 'mulha': a, b = next(h)
            else: ch = v.strip(' .:'); continue
            if not secs or secs[-1]['title'] != ch: secs.append({'title': ch[:90], 'verses': []})
            secs[-1]['verses'].append([a, b])
    i, _, title, full, author, field, lv, au = meta; n = sum(len(s['verses']) for s in secs); r = ratio(' '.join(a + b for s in secs for a, b in s['verses']))
    write({'id': i, 'title': title, 'full': full, 'author': author, 'field': field, 'kind': 'poem', 'level': lv, 'dia': fam(r), 'sections': secs, 'source': 'نص المنظومة من مشروع motoon المفتوح', 'audio': audio(au)}, n)
for meta in O:
    secs = prose(meta[1]); i, _, title, full, author, field, lv, au = meta; n = sum(len(s['paras']) for s in secs); r = ratio(' '.join(re.sub('﴿[^﴾]*﴾', '', p) for s in secs for p in s['paras']))
    write({'id': i, 'title': title, 'full': full, 'author': author, 'field': field, 'kind': 'prose', 'level': lv, 'dia': fam(r), 'sections': secs, 'source': 'نص المكتبة الشاملة عبر OpenITI، والآيات من نص المصحف', 'audio': audio(au)}, n)
# عمدة الأحكام (مشكولة)
secs = []
for h in json.load(open(f'{S}/Hadith/Umdat al-Ahkam.json', encoding='utf-8')):
    ch = clean(h['kitab_name'] + (' — ' + h['bab_name'] if h.get('bab_name') and h['bab_name'] != h['kitab_name'] else ''))
    if not secs or secs[-1]['title'] != ch: secs.append({'title': ch, 'paras': []})
    secs[-1]['paras'].append(clean(h['content']))
write({'id': 'umdat_ahkam', 'title': 'عمدة الأحكام', 'full': 'عمدة الأحكام من كلام خير الأنام ﷺ', 'author': 'الحافظ عبد الغني المقدسي (ت 600هـ)', 'field': 'الحديث', 'kind': 'prose', 'level': 3, 'dia': 'full', 'sections': secs, 'source': 'مشروع mutoon-api المفتوح', 'audio': audio(['069-Omdat-al-ahkam-%02d.mp3' % i for i in range(1, 9)])}, sum(len(s['paras']) for s in secs))
# الآجرومية (نثر مشكول)
D = f'{SRC}/r_khalid-hussain_MatnAjrumiyyah/app/src/main/assets/book'; toc = json.load(open(f'{D}/book.json', encoding='utf-8'))['table_of_content']; secs = []
for c in toc:
    t = html.unescape(re.sub(r'<[^>]+>', '', re.sub(r'(?i)<(br|/p|/div|/h\d)[^>]*>', '\n', re.sub(r'(?s)<(style|script|head).*?</\1>', '', open(f'{D}/{c["href"]}', encoding='utf-8').read())))); ps = [re.sub(r'\s+([،:.])', r'\1', clean(p)) for p in t.split('\n')]
    ps = [p for p in ps if len(LET.findall(p)) > 5 and norm(p) != norm(clean(c['chapter_title']))]
    if ps: secs.append({'title': clean(c['chapter_title']), 'paras': ps})
write({'id': 'ajurrumiyya', 'title': 'الآجرومية', 'full': 'المقدمة الآجرومية في مبادئ علم العربية', 'author': 'محمد بن محمد بن آجروم الصنهاجي (ت 723هـ)', 'field': 'النحو والصرف', 'kind': 'prose', 'level': 1, 'dia': 'full', 'sections': secs, 'source': 'مشروع MatnAjrumiyyah المفتوح', 'audio': audio(['085-Ajroumiah.mp3'])}, sum(len(s['paras']) for s in secs))
# الفهرس: القديم + الجديد
base = [m for m in json.load(open(f'{OUT}/index.json', encoding='utf-8')) if m['id'] in ('jazariyya', 'tuhfa', 'shatibiyya', 'tahawiyya', 'usul', 'nawawi40')]
LV = {'tuhfa': 1, 'jazariyya': 2, 'shatibiyya': 4, 'tahawiyya': 2, 'usul': 1, 'nawawi40': 1}
for m in base: m['level'] = LV[m['id']]; m['dia'] = 'full'
json.dump(base + idx, open(f'{OUT}/index.json', 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
print(len(base + idx), 'متناً | آيات مضبوطة', stat)
for m in idx: 0 and print(m['id'], m['title'], m['kind'], m['count'], m['dia'], round(os.path.getsize(f'{OUT}/{m["id"]}.json') / 1024), 'KB')
