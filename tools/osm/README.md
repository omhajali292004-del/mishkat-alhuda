# بيانات مكة والمشاعر الحقيقية

خط إنتاج يبني مدينة مكة والمشاعر في المحاكاة من بيانات مفتوحة:

| المصدر | الاستخدام | الترخيص |
|---|---|---|
| OpenStreetMap (Overpass API) | المباني والطرق ومخطط المسجد الحرام وأبوابه وخيام منى ومواقع المعالم | © مساهمو OpenStreetMap — ODbL |
| Terrain Tiles (Terrarium) على AWS | الارتفاعات (التضاريس) | Mapzen / AWS Open Data (SRTM وغيره) |
| Sentinel-2 cloudless 2024 من EOX | صور الأرض | CC BY-NC-SA 4.0 — يحتوي بيانات Copernicus Sentinel المعدّلة (2024) |

## الخطوات
```sh
export OSM_ROOT=tools/osm/work          # مجلد العمل (غير مرفوع)
python3 fetch_osm.py                    # مربعات Overpass صغيرة مع إعادة المحاولة
python3 fetch_tiles.py                  # ارتفاعات وصور
python3 build_city_data.py              # → work/out: city.json + terrain + ground + makkah_real.json
python3 build_mashaer_data.py           # → work/out/mashaer: mashaer.json + تضاريس وصور المحطات
cd ../blender && python3 build_makkah_city.py && python3 build_mashaer_real.py   # GLB
```
ثم تُضغط المجسمات (`compress.sh`) وتُنسخ `makkah_real.json` و`mashaer.json` (باسم `mashaer_real.json`) إلى `assets/data/`.

## إطار المشهد
- الكعبة في الأصل، 1 وحدة = 1 م، والمشهد مدوّر بزاوية φ ≈ 6.7° ليصطف المسعى (الصفا ← المروة) على المحور z.
- الأحياء التي لم تُرسم مبانيها في OSM تُملأ بمبانٍ إجرائية حسب صورة القمر الصناعي واتجاه أقرب شارع.
- المواقع المعروضة تعليمية تقريبية، وليست خريطة ملاحة.
