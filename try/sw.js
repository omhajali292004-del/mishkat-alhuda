// عامل الخدمة: يجعل النواة والبيانات المحلية متاحة دون اتصال
const CORE = 'mishkat-try-v79';
const ASSETS = [
  './', 'index.html', 'manifest.webmanifest', 'css/main.css', 'css/grand.css',
  'assets/icon.svg', 'assets/fonts/amiri-400.woff2', 'assets/fonts/amiri-700.woff2', 'assets/fonts/amiri-l400.woff2', 'assets/fonts/amiri-l700.woff2',
  'assets/fonts/amiri-quran.woff2', 'assets/fonts/hafs-20.woff2', 'assets/fonts/tajawal-400.woff2', 'assets/fonts/tajawal-500.woff2', 'assets/fonts/tajawal-700.woff2',
  'assets/fonts/tajawal-l400.woff2', 'assets/fonts/tajawal-l700.woff2', 'assets/fonts/thuluth.woff2', 'assets/art/cords.webp', 'assets/art/head.webp',
  'assets/art/tongue.webp', 'assets/ui/atlas-s.webp', 'assets/ui/atlas.webp', 'assets/ui/ayyam-s.webp', 'assets/ui/ayyam.webp',
  'assets/ui/azkar-s.webp', 'assets/ui/azkar.webp', 'assets/ui/haram-s.webp', 'assets/ui/haram.webp', 'assets/ui/janazah-s.webp',
  'assets/ui/khatma-s.webp', 'assets/ui/kids-s.webp', 'assets/ui/kids.webp', 'assets/ui/manasik-s.webp', 'assets/ui/masaa-s.webp',
  'assets/ui/mic-s.webp', 'assets/ui/mic.webp', 'assets/ui/mihrab-s.webp', 'assets/ui/mirath-s.webp', 'assets/ui/mushaf-s.webp',
  'assets/ui/mushaf.webp', 'assets/ui/mutun-s.webp', 'assets/ui/mutun.webp', 'assets/ui/qibla-s.webp', 'assets/ui/salah-s.webp',
  'assets/ui/salah.webp', 'assets/ui/search-s.webp', 'assets/ui/simhajj-s.webp', 'assets/ui/tajweed-s.webp', 'assets/ui/tasbih-s.webp',
  'assets/ui/tasbih.webp', 'assets/ui/tawaf-s.webp', 'assets/ui/tawaf.webp', 'assets/ui/tayammum-s.webp', 'assets/ui/times-s.webp',
  'assets/ui/wudu-s.webp', 'assets/ui/wudu.webp', 'assets/ui/zad-s.webp', 'assets/ui/zad.webp', 'assets/ui/zakat-s.webp',
  'js/app.js', 'js/config.js', 'js/core/adhan.js', 'js/core/alerts.js', 'js/core/card.js',
  'js/core/cloth.js', 'js/core/dress.js', 'js/core/enc.js', 'js/core/faraid.js', 'js/core/files.js',
  'js/core/guide.js', 'js/core/i18n.js', 'js/core/icons.js', 'js/core/media.js', 'js/core/mfont.js',
  'js/core/narrator.js', 'js/core/native.js', 'js/core/packs.js', 'js/core/player.js', 'js/core/promos.js',
  'js/core/recite.js', 'js/core/tour.js', 'js/core/tr.js', 'js/core/util.js', 'js/core/welcome.js',
  'js/data/atlas.js', 'js/data/ayat-day.js', 'js/data/ayyam-more.js', 'js/data/ayyam.js', 'js/data/cities.js',
  'js/data/duas.js', 'js/data/hajj.js', 'js/data/ihram-rules.js', 'js/data/makkah.js', 'js/data/salah.js',
  'js/data/swaid.js', 'js/data/tajweedCourse.js', 'js/lang/en.js', 'js/modules/about.js', 'js/modules/atlas-map.js',
  'js/modules/atlas.js', 'js/modules/ayyam.js', 'js/modules/azkar.js', 'js/modules/hadith.js', 'js/modules/hajj.js',
  'js/modules/khatma.js', 'js/modules/kids-data.js', 'js/modules/kids.js', 'js/modules/makhraj-art.js', 'js/modules/mirath.js',
  'js/modules/mushaf.js', 'js/modules/mutun-page.js', 'js/modules/mutun-plan.js', 'js/modules/mutun-recite.js', 'js/modules/mutun.js',
  'js/modules/qibla.js', 'js/modules/rafiq.js', 'js/modules/salah.js', 'js/modules/search.js', 'js/modules/sim3d-arch.js',
  'js/modules/sim3d-assets.js', 'js/modules/sim3d-crowd.js', 'js/modules/sim3d-dress.js', 'js/modules/sim3d-explore.js', 'js/modules/sim3d-fx.js',
  'js/modules/sim3d-human.js', 'js/modules/sim3d-ihram.js', 'js/modules/sim3d-janazah.js', 'js/modules/sim3d-moves.js', 'js/modules/sim3d-musalli.js',
  'js/modules/sim3d-pilgrim.js', 'js/modules/sim3d-poses.js', 'js/modules/sim3d-prayer.js', 'js/modules/sim3d-rites.js', 'js/modules/sim3d-salah.js',
  'js/modules/sim3d-sisters.js', 'js/modules/sim3d-sites.js', 'js/modules/sim3d-tayammum.js', 'js/modules/sim3d-walk.js', 'js/modules/sim3d-wudu.js',
  'js/modules/sim3d.js', 'js/modules/tajweed.js', 'js/modules/tasbih.js', 'js/modules/test.js', 'js/modules/times.js',
  'js/modules/zad.js', 'js/modules/zakat.js', 'js/workers/cloth.js', 'vendor/adhan.esm.min.js', 'vendor/three/addons/OrbitControls.js',
  'vendor/three/addons/PointerLockControls.js', 'vendor/three/addons/environments/RoomEnvironment.js', 'vendor/three/addons/libs/draco/gltf/draco_decoder.wasm', 'vendor/three/addons/libs/draco/gltf/draco_wasm_wrapper.js', 'vendor/three/addons/loaders/DRACOLoader.js',
  'vendor/three/addons/loaders/GLTFLoader.js', 'vendor/three/addons/loaders/HDRLoader.js', 'vendor/three/addons/utils/BufferGeometryUtils.js', 'vendor/three/addons/utils/SkeletonUtils.js', 'vendor/three/three.core.js',
  'vendor/three/three.module.js', 'data/quran/asbab-ar.json', 'data/quran/hafs.json', 'data/quran/meta.json', 'data/quran/mushaf-pages.json',
  'data/quran/pagejuz.json', 'data/quran/simple.json', 'data/quran/tafsir-muyassar.json', 'data/quran/uthmani.json', 'data/voice.json',
  'data/packs.json', 'data/azkar.json', 'data/mutun/index.json', 'data/hadith/index.json', 'data/hadith/nawawi.json',
  'data/hadith/qudsi.json', 'data/atlas/world.json',
];
self.addEventListener('install', e => e.waitUntil(caches.open(CORE).then(c => c.addAll(ASSETS)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('mishkat-try') && k !== CORE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  if (/\.mp3$/.test(url.pathname)) return;   // الصوت يُطلب مقاطع (Range) مباشرة من الشبكة
  // الملفات الثقيلة يحفظها js/core/packs.js بنفسه، فلا تُخزَّن مرتين
  if (/\/(assets\/(models|env|data|kids)|data\/hadith)\//.test(url.pathname) && !ASSETS.some(a => a !== './' && url.pathname.endsWith('/' + a))) return;
  // الملفات المحلية: الشبكة أولاً ثم الذاكرة (لتصل التحديثات)، والخطوط والمكتبات الخارجية: الذاكرة أولاً
  if (url.origin === location.origin) {
    e.respondWith(fetch(e.request, { cache: 'no-cache' }).then(r => { const cp = r.clone(); caches.open(CORE).then(c => c.put(e.request, cp)); return r; }).catch(() => caches.match(e.request).then(h => h || caches.match(e.request, { ignoreSearch: true })).then(h => h || (e.request.mode === 'navigate' ? caches.match('index.html') : Response.error()))));
  } else if (/fonts\.(googleapis|gstatic)\.com|cdn\.jsdelivr\.net/.test(url.host) && !/\.mp3$/.test(url.pathname)) {
    e.respondWith(caches.match(e.request).then(hit => hit || fetch(e.request).then(r => { const cp = r.clone(); caches.open('mishkat-ext-v1').then(c => c.put(e.request, cp)); return r; })));
  }
});
