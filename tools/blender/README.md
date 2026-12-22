# مجسمات المحاكاة ثلاثية الأبعاد

المجسمات منفصلة عن كود الموقع، وتُبنى بالكامل من هذه السكربتات في Blender (بدون رسم يدوي):

| الملف | المحتوى |
|---|---|
| `build_person.py` → `person.glb` | شخص بهيكل عظمي مطابق لمفاصل المحاكاة، ملابس الإحرام (إزار ورداء، مع الاضطباع وبدونه)، ثوب الصلاة والطاقية، ونسختان خفيفتان للحشود |
| `build_kaaba.py` → `kaaba.glb` | الكعبة بالكسوة والحزام الذهبي وستارة الباب، الشاذروان، الحجر الأسود، الميزاب، حجر إسماعيل، مقام إبراهيم، رخام المطاف |
| `build_mosque.py` → `mosque.glb` | المسجد: أعمدة بقواعد وتيجان، أقواس مدببة، زليج، نوافذ بزجاج معشّق، محراب، منبر، سقف خشبي، قبة، ثريات وفوانيس |
| `build_haram_env.py` → `haram_env.glb` | وحدة رواق بطابقين (تُكرَّر حول المطاف)، مئذنة، برج الساعة، موزعات ماء زمزم |
| `build_masa.py` → `masa.glb` | مقاطع المسعى العادية والخضراء، جبلا الصفا والمروة بحاجزهما الزجاجي، لوحات الإرشاد |
| `build_mashaer.py` → `mashaer.glb` | خيام عرفات ومنى، جبل الرحمة، مسجد نمرة، المشعر الحرام، أبراج الإنارة، مواضع الحصى، منشأة الجمرات وشواخصها، خامات الأرض، لوحات الحدود |

الإضاءة المحيطية للمشاهد الخارجية من صورتي HDRI حرّتين (CC0) من Poly Haven في `assets/env`.
جدول الوضعيات ودورة المشي في `js/modules/sim3d-poses.js`.

## البناء

```sh
pip install bpy          # Blender كوحدة بايثون (الإصدار 5.x)
python3 tools/blender/build_person.py
python3 tools/blender/build_kaaba.py
python3 tools/blender/build_mosque.py
npm i -g @gltf-transform/cli
sh tools/blender/compress.sh   # Draco + تقليص الأنسجة → assets/models/*.glb
```

الخط العربي المستخدم في الكتابات: Amiri (رخصة OFL) — حدّد مساره بالمتغير `AMIRI_FONT`.

## الربط في الموقع

`js/modules/sim3d-assets.js` يحمّل الملفات بـ GLTFLoader وDRACOLoader، ويضبط المقياس والأرضية،
ويحرّك الشخص بـ AnimationMixer اعتماداً على جدول الوضعيات في `js/modules/sim3d.js`.
للمعاينة أثناء التطوير: `tools/preview/index.html?m=person&pose=sujud`.
