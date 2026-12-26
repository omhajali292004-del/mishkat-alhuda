// =====================================================================
//  مشكاة الهدى — الإعدادات المركزية لمصادر البيانات والواجهات البرمجية
//  عدّل هذا الملف وحده لتغيير أي مصدر دون المساس ببقية الكود.
// =====================================================================

export const CONFIG = {
  version: '2.0.0',
  // عنوان الموقع: يجلب منه التطبيقُ الملفات الثقيلة، ويُبنى منه رابط المشاركة
  site: 'https://omhajali292004-del.github.io/mishkat-alhuda/try/',
  // رقم واتساب استقبال البلاغات (ظاهر للمستخدمين)
  whatsapp: '966503921798',

  // خط حفص العثماني الأقدم: خيار في الإعدادات للنصوص خارج صفحات المصحف
  hafsFontUrl: 'https://cdn.jsdelivr.net/npm/kfgqpc-uthmanic-script-hafs-regular@1.0.0/arabic.otf',

  // التفاسير وأسباب النزول وترجمات المختصر في التفسير
  tafsirBase: 'https://cdn.jsdelivr.net/gh/spa5k/tafsir_api@main/tafsir/',

  // التلاوات: مستوى الآية من EveryAyah، ومستوى السورة من MP3Quran
  everyAyahBase: 'https://everyayah.com/data/',
  mp3QuranApi: 'https://www.mp3quran.net/api/v3/reciters?language=ar',
  mp3QuranTiming: 'https://www.mp3quran.net/api/v3/ayat_timing',

  // القرّاء المطلوبون تحديداً
  reciters: [
    { id: 'ayyoub',   name: 'محمد أيوب',              en: 'Muhammad Ayyoub',         ayah: 'Muhammad_Ayyoub_128kbps',  match: ['محمد أيوب'] },
    { id: 'minshawi', name: 'محمد صديق المنشاوي',     en: 'Al-Minshawi (Murattal)',  ayah: 'Minshawy_Murattal_128kbps', match: ['المنشاوي'] },
    { id: 'jaber',    name: 'علي جابر',               en: 'Ali Jaber',               ayah: 'Ali_Jaber_64kbps',          match: ['علي جابر'] },
    // القرافي غير متاح آية آية في EveryAyah؛ نستعمل ملف السورة من MP3Quran مع توقيتات الآيات (read=10914)
    { id: 'qarafi',   name: 'عبد الله القرافي',        en: 'Abdullah Al-Qarafi',      ayah: null, match: ['القرافي'],
      timed: { server: 'https://cdn.mp3quran.net/audio/abdullah-qarafi/r1/', read: 10914 } },
    { id: 'hudhaifi', name: 'علي بن عبد الرحمن الحذيفي', en: 'Ali Al-Hudhaifi',        ayah: 'Hudhaify_128kbps',          match: ['علي بن عبدالرحمن الحذيفي'] },
    // ملف السورة مع توقيتات الآيات (read=205)؛ وأربع سور لم تُنشر بصوته بعد
    { id: 'hudhaifi_a', name: 'أحمد بن علي الحذيفي',  en: 'Ahmad Al-Hudhaifi',       ayah: null, match: ['أحمد الحذيفي'], miss: [33, 37, 40, 46],
      timed: { server: 'https://cdn.mp3quran.net/audio/ahmad-hudhaifi/r1/', read: 205 } },
    // ملف السورة مع توقيتات الآيات (read=137). السبع الناقصة ملفاتها على الخادم لكن MP3Quran لا يعدّها من مصحفه، وصوتها مختلف عن بقيته
    { id: 'talib',    name: 'أحمد طالب بن حميد',      en: 'Ahmad Talib bin Humaid',  ayah: null, match: ['أحمد طالب'], miss: [9, 14, 16, 17, 23, 24, 33],
      timed: { server: 'https://cdn.mp3quran.net/audio/ahmad-humaid/r1/', read: 137 } },
    { id: 'dosari',   name: 'ياسر الدوسري',            en: 'Yasser Al-Dosari',        ayah: null, match: ['ياسر الدوسري'],
      timed: { server: 'https://cdn.mp3quran.net/audio/yasser-dosari/r1/', read: 92 } },
    // قرّاء إضافيون ذُكروا مع الخيارات في المتطلبات
    { id: 'husary',   name: 'محمود خليل الحصري',       en: 'Al-Husary',               ayah: 'Husary_128kbps',            match: ['الحصري'] },
    { id: 'husary_m', name: 'الحصري (المصحف المعلّم)',  en: 'Al-Husary (Muallim)',     ayah: 'Husary_Muallim_128kbps',    match: ['الحصري'], moshaf: /المعلم/ },
    { id: 'ajamy',    name: 'أحمد بن علي العجمي',      en: 'Ahmad Al-Ajamy',          ayah: 'ahmed_ibn_ali_al_ajamy_128kbps', match: ['العجمي'] },
  ],

  // تسجيلات المتون بصوت الشيخ بدر التركي: ضع روابط MP3 المرخّصة لكل متن (أو اتركها فارغة)
  // الصيغة: { tuhfa: 'https://.../tuhfa.mp3', jazariyya: '...', shatibiyya: '...' }
  mutunReader: 'بدر التركي',
};
