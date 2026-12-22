"""الكعبة المشرفة وصحن المطاف: الكسوة السوداء بنقشها الجاكارد، الحزام الذهبي بآية البقرة ١٢٧،
ستارة الباب، الشاذروان وحلقاته، الحجر الأسود في إطاره الفضي، الميزاب، حجر إسماعيل، مقام إبراهيم،
وأرضية رخام أبيض للمطاف.

الإحداثيات (Blender): الكعبة 12 م (X) × 10 م (Y) × 13 م (Z)، مركز القاعدة في الأصل.
وجه الباب على +Y (= ‎-Z في three.js)، والحجر الأسود عند الركن (+X، +Y)، وحجر إسماعيل جهة ‎-X.
يُدار المجسم ‎-45° داخل التطبيق كما في المشهد السابق.
"""
import math

import bpy  # noqa
import bmesh
import numpy as np
from mathutils import Vector

from common import (Image, ImageDraw, ImageFilter, apply_mods, apply_tf, arabic_text_img, bevel, export, extrude_polygon,
                    join, lathe, link, mat, mesh_obj, noise2d, normal_from_height, prim, reset, save_img, select_only,
                    smooth, tileable, uv_rect, uv_world)

W, D, H = 12.0, 10.0, 13.0
HZ0, HZ1 = 8.55, 9.50          # الحزام
GOLD = (214, 178, 96)
GOLD_D = (150, 112, 46)

V_HIZAM = 'وَإِذْ يَرْفَعُ إِبْرَاهِيمُ الْقَوَاعِدَ مِنَ الْبَيْتِ وَإِسْمَاعِيلُ رَبَّنَا تَقَبَّلْ مِنَّا إِنَّكَ أَنْتَ السَّمِيعُ الْعَلِيمُ'
V_HIZAM2 = 'إِنَّ أَوَّلَ بَيْتٍ وُضِعَ لِلنَّاسِ لَلَّذِي بِبَكَّةَ مُبَارَكًا وَهُدًى لِلْعَالَمِينَ'
V_HIZAM3 = 'وَأَذِّنْ فِي النَّاسِ بِالْحَجِّ يَأْتُوكَ رِجَالًا وَعَلَى كُلِّ ضَامِرٍ يَأْتِينَ مِنْ كُلِّ فَجٍّ عَمِيقٍ'
JACQ = ['لا إله إلا الله محمد رسول الله', 'الله جل جلاله', 'سبحان الله وبحمده سبحان الله العظيم', 'يا حنان يا منان']


# ------------------------------------------------------------------ الأنسجة
def gold_text_maps(img_rgba, bg=(12, 12, 13), name='x', blur=1.2):
    """من صورة نص (ألفا) ← لون + خريطة معدنية/خشونة + ناظم (تطريز بارز)."""
    a = np.asarray(img_rgba.split()[-1], np.float32) / 255
    h, w = a.shape
    n = noise2d(h, w, (2, 6, 20), (0.5, 0.3, 0.2), 5)
    thread = (np.sin(np.arange(w)[None, :] * 1.3 + np.arange(h)[:, None] * 0.4) * 0.5 + 0.5)
    col = np.zeros((h, w, 3), np.float32)
    for i in range(3):
        g = GOLD[i] * (0.82 + 0.18 * thread) - n * 18
        col[..., i] = bg[i] * (1 - a) + g * a + n * 6 * (1 - a)
    mr = np.zeros((h, w, 3), np.float32)
    mr[..., 1] = (0.88 * (1 - a) + 0.38 * a) * 255
    mr[..., 2] = (0.0 * (1 - a) + 0.92 * a) * 255
    hgt = np.asarray(Image.fromarray((a * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(blur)), np.float32) / 255
    hgt = hgt + thread * a * 0.15 + n * 0.04
    return (save_img(f'{name}_c.jpg', col), save_img(f'{name}_mr.jpg', mr), save_img(f'{name}_n.jpg', normal_from_height(hgt * 6, 3)))


def frame(d, w, h, inset, width, color):
    d.rectangle((inset, inset, w - inset, h - inset), outline=color, width=width)


def textures():
    T = {}
    # الكسوة: نسيج جاكارد أسود بعبارات منسوجة داكنة ضمن خطوط متعرجة
    S = 1024
    im = Image.new('RGB', (S, S), (10, 10, 11))
    d = ImageDraw.Draw(im)
    for i, t in enumerate(JACQ * 2):
        y = int(i * S / 8 + S / 16)
        ti = arabic_text_img(t, 58, 110, (34, 34, 37))
        for x0 in range(-ti.width, S + ti.width, ti.width + 40):
            im.paste(ti, (x0 + (i % 2) * 160, y - 55), ti)
        for x in range(0, S, 64):  # خط متعرج بين الأسطر
            yz = y + 58
            d.line((x, yz, x + 32, yz + 14, x + 64, yz), fill=(28, 28, 31), width=4)
    arr = np.asarray(im, np.float32)
    weave = noise2d(S, S, (1, 3, 12), (0.5, 0.3, 0.2), 8)
    arr = arr + weave[..., None] * 10
    T['kiswa'] = save_img('kiswa_c.jpg', tileable(arr))
    hgt = (arr.mean(-1) - 10) / 30
    T['kiswa_n'] = save_img('kiswa_n.jpg', normal_from_height(tileable(hgt) * 2 + weave * 1.5, 2))
    # الحزام: آية واحدة لكل وجه بالذهب على أسود مع إطار
    T['hizam'] = []
    for k, verse in enumerate([V_HIZAM, V_HIZAM2, V_HIZAM3]):
        im = Image.new('RGBA', (4096, 320), (0, 0, 0, 0))
        d = ImageDraw.Draw(im)
        for y in (10, 22, 296, 308):
            d.line((0, y, 4096, y), fill=(255, 255, 255, 255), width=6)
        for x in range(0, 4096, 64):  # زخرفة الحاشية
            d.ellipse((x + 26, 2, x + 38, 14), fill=(255, 255, 255, 255))
            d.ellipse((x + 26, 306, x + 38, 318), fill=(255, 255, 255, 255))
        ti = arabic_text_img(verse, 150, 270, (255, 255, 255, 255), w_px=3900)
        im.paste(ti, (98, 25), ti)
        T['hizam'].append(gold_text_maps(im, name=f'hizam{k}', blur=1.6))
    # لوحات تحت الحزام
    im = Image.new('RGBA', (512, 512), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    frame(d, 512, 512, 10, 10, (255, 255, 255, 255))
    frame(d, 512, 512, 30, 4, (255, 255, 255, 255))
    d.ellipse((96, 96, 416, 416), outline=(255, 255, 255, 255), width=8)
    ti = arabic_text_img('الله جل جلاله', 92, 200, (255, 255, 255, 255), w_px=300)
    im.paste(ti, (106, 156), ti)
    T['panel'] = gold_text_maps(im, name='panel')
    # القناديل المطرّزة تحت الحزام (شكل قنديل بإطار ذهبي)
    im = Image.new('RGBA', (256, 512), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    lamp = [(128, 20), (150, 70), (200, 120), (220, 230), (190, 330), (150, 380), (150, 430), (106, 430), (106, 380), (66, 330), (36, 230), (56, 120), (106, 70)]
    d.polygon(lamp, outline=(255, 255, 255, 255), width=9)
    d.line((128, 0, 128, 22), fill=(255, 255, 255, 255), width=6)
    d.ellipse((90, 440, 166, 500), outline=(255, 255, 255, 255), width=6)
    ti = arabic_text_img('الله', 80, 130, (255, 255, 255, 255), w_px=150)
    im.paste(ti, (53, 160), ti)
    T['qandeel'] = gold_text_maps(im, name='qandeel', blur=1.2)
    # ستارة الباب
    im = Image.new('RGBA', (768, 1536), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    frame(d, 768, 1536, 12, 12, (255, 255, 255, 255))
    frame(d, 768, 1536, 40, 5, (255, 255, 255, 255))
    lines = ['بسم الله الرحمن الرحيم', 'لا إله إلا الله', 'محمد رسول الله', 'الله جل جلاله']
    for i, t in enumerate(lines):
        y = 110 + i * 170
        d.rectangle((70, y - 10, 698, y + 130), outline=(255, 255, 255, 255), width=4)
        ti = arabic_text_img(t, 74, 120, (255, 255, 255, 255), w_px=600)
        im.paste(ti, (84, y), ti)
    # نقش زخرفي أسفل الستارة
    for r in range(6):
        cx, cy = 384, 1180
        d.regular_polygon((cx, cy, 70 + r * 30), 8, rotation=r * 11, outline=(255, 255, 255, 255), width=4)
    for x in range(70, 700, 60):
        d.line((x, 1420, x + 30, 1470, x + 60, 1420), fill=(255, 255, 255, 255), width=5)
    T['sitara'] = gold_text_maps(im, name='sitara', blur=1.4)
    # الباب الذهبي (يظهر طرفه السفلي)
    g = np.zeros((512, 256, 3), np.float32)
    n = noise2d(512, 256, (2, 8, 32), (0.5, 0.3, 0.2), 4)
    for i in range(3):
        g[..., i] = GOLD[i] - n * 30
    T['gold'] = save_img('gold.jpg', g)
    # رخام المطاف الأبيض: بلاطات 1.2 م بعروق رمادية خفيفة وفواصل
    S = 1024
    base = noise2d(S, S, (4, 16, 64), (0.4, 0.35, 0.25), 21)
    veins = np.zeros((S, S), np.float32)
    yy, xx = np.mgrid[0:S, 0:S].astype(np.float32)
    for k in range(9):
        a, b, c = rng_vals(k)
        warp = noise2d(S, S, (32, 64, 128), (0.5, 0.3, 0.2), 30 + k) * 120
        v = np.abs(np.sin((xx * a + yy * b + warp) / (S * 0.04) + c))
        veins += np.clip(1 - v * 18, 0, 1) * (0.35 + 0.15 * (k % 3))
    marble = 244 - base * 10 - np.clip(veins, 0, 1) * 38
    tile = S // 4
    grout = ((xx % tile) < 3) | ((yy % tile) < 3)
    marble[grout] -= 22
    col = np.stack([marble - 1, marble, marble + 2], -1)
    T['marble'] = save_img('marble_c.jpg', tileable(col))
    rough = np.full((S, S), 0.22) + base * 0.08
    rough[grout] = 0.6
    mr = np.stack([np.zeros((S, S)), rough * 255, np.zeros((S, S))], -1)
    T['marble_mr'] = save_img('marble_mr.jpg', mr)
    T['marble_n'] = save_img('marble_n.jpg', normal_from_height(grout.astype(np.float32) * -1.0 + base * 0.2, 2))
    # رخام حجر إسماعيل والشاذروان (أدفأ قليلاً)
    col2 = np.stack([marble + 2, marble - 2, marble - 8], -1)
    T['marble2'] = save_img('marble2_c.jpg', tileable(col2))
    # زجاج مقام إبراهيم يُرسم بالمادة، ونقش الشبكة الذهبية:
    return T


def rng_vals(k):
    r = np.random.default_rng(100 + k)
    return r.uniform(-1, 1), r.uniform(-1, 1), r.uniform(0, 6)


# ------------------------------------------------------------------ البناء
def build():
    reset()
    T = textures()
    m_kis = mat('Kiswah', tex=T['kiswa'], normal_tex=T['kiswa_n'], rough=0.78)
    m_hz = [mat(f'Hizam{k}', tex=c, mr_tex=mr, normal_tex=n) for k, (c, mr, n) in enumerate(T['hizam'][:3])]
    m_hz.append(m_hz[0])  # الوجه الرابع بالآية نفسها
    m_pan = mat('Panel', tex=T['panel'][0], mr_tex=T['panel'][1], normal_tex=T['panel'][2])
    m_qan = mat('Qandeel', tex=T['qandeel'][0], mr_tex=T['qandeel'][1], normal_tex=T['qandeel'][2])
    m_sit = mat('Sitara', tex=T['sitara'][0], mr_tex=T['sitara'][1], normal_tex=T['sitara'][2])
    m_gold = mat('Gold', tex=T['gold'], rough=0.28, metal=1.0)
    m_silver = mat('Silver', (0.86, 0.87, 0.89, 1), 0.22, 1.0)
    m_stone = mat('BlackStone', (0.045, 0.03, 0.028, 1), 0.3)
    m_marble = mat('MarbleMataf', tex=T['marble'], mr_tex=T['marble_mr'], normal_tex=T['marble_n'], normal_strength=0.6)
    m_marble2 = mat('MarbleWarm', tex=T['marble2'], rough=0.3)
    m_roof = mat('Roof', (0.72, 0.70, 0.66, 1), 0.7)
    m_brass = mat('Brass', (0.78, 0.62, 0.32, 1), 0.3, 1.0)
    m_glass = mat('Glass', (0.85, 0.92, 0.95, 1), 0.05, 0.0, alpha=0.22, double=True)
    m_granite = mat('Granite', (0.20, 0.19, 0.18, 1), 0.35)

    parts = []
    # جسم الكعبة (حجر) تكسوه الكسوة: صندوق بحواف مشطوفة قليلاً وانتفاخ خفيف للقماش
    k = prim('cube', 'KaabaBody', m_kis, loc=(0, 0, H / 2), scale=(W / 2, D / 2, H / 2))
    bevel(k, 0.06, 2)
    uv_world(k, 1 / 1.6)
    parts.append(k)
    roof = prim('cube', 'Roof', m_roof, loc=(0, 0, H + 0.01), scale=(W / 2 - 0.08, D / 2 - 0.08, 0.02))
    parts.append(roof)
    # الحزام: أربعة شرائط، آية لكل وجه
    sides = [((0, D / 2 + 0.025), 0, W), ((W / 2 + 0.025, 0), -math.pi / 2, D), ((0, -D / 2 - 0.025), math.pi, W), ((-W / 2 - 0.025, 0), math.pi / 2, D)]
    for i, ((x, y), rz, length) in enumerate(sides):
        s = prim('plane', f'Hizam{i}', m_hz[i], loc=(0, 0, 0), scale=(length / 2 + 0.03, (HZ1 - HZ0) / 2, 1))
        s.rotation_euler = (-math.pi / 2, 0, 0)
        apply_tf(s)
        uv_rect(s, -length / 2 - 0.03, length / 2 + 0.03, -(HZ1 - HZ0) / 2, (HZ1 - HZ0) / 2)
        # اجعل النص يُقرأ من الخارج (اقلب U لوجه +Y)
        for l in s.data.uv_layers.active.data:
            l.uv.x = 1 - l.uv.x
        s.rotation_euler = (0, 0, rz)
        s.location = (x, y, (HZ0 + HZ1) / 2)
        apply_tf(s)
        parts.append(s)
        # لوحات مطرزة تحت الحزام
        n = 3 if length > 11 else 2
        for j in range(n):
            if i == 0 and j == n - 1:
                continue  # مكان ستارة الباب
            off = (j - (n - 1) / 2) * (length / n)
            p = prim('plane', f'Panel{i}{j}', m_pan, scale=(0.85, 0.85, 1))
            p.rotation_euler = (-math.pi / 2, 0, 0)
            apply_tf(p)
            uv_rect(p, -0.85, 0.85, -0.85, 0.85)
            for l in p.data.uv_layers.active.data:
                l.uv.x = 1 - l.uv.x
            p.rotation_euler = (0, 0, rz)
            dx, dy = math.cos(rz) * off, math.sin(rz) * off
            p.location = (x + dx, y + dy, HZ0 - 1.25)
            apply_tf(p)
            parts.append(p)
        # قناديل بين اللوحات
        for j in range(n - 1):
            off = (j + 1 - n / 2) * (length / n)
            if i == 0 and off > 1.0:
                continue
            q = prim('plane', f'Qan{i}{j}', m_qan, scale=(0.42, 0.84, 1))
            q.rotation_euler = (-math.pi / 2, 0, 0)
            apply_tf(q)
            uv_rect(q, -0.42, 0.42, -0.84, 0.84)
            for l in q.data.uv_layers.active.data:
                l.uv.x = 1 - l.uv.x
            q.rotation_euler = (0, 0, rz)
            dx, dy = math.cos(rz) * off, math.sin(rz) * off
            q.location = (x + dx, y + dy, HZ0 - 1.4)
            apply_tf(q)
            parts.append(q)
    # ستارة الباب والباب (الوجه +Y، يمين الناظر من المطاف قرب الحجر الأسود)
    DX = W / 2 - 2.4
    sit = prim('cube', 'Sitara', m_sit, loc=(DX, D / 2 + 0.06, 5.15), scale=(1.65, 0.03, 3.3))
    for v in sit.data.vertices:  # تموّج خفيف للقماش
        v.co.y += math.sin(v.co.x * 5) * 0.012
    uv_rect(sit, DX - 1.65, DX + 1.65, 1.85, 8.45)
    for l in sit.data.uv_layers.active.data:
        l.uv.x = 1 - l.uv.x
    parts.append(sit)
    sill = prim('cube', 'DoorSill', m_gold, loc=(DX, D / 2 + 0.12, 1.98), scale=(1.15, 0.1, 0.06))
    parts.append(sill)
    # الشاذروان: قاعدة رخامية مائلة مع حلقات نحاسية لربط الكسوة
    sh_parts = []
    for i, ((x, y), rz, length) in enumerate(sides):
        prof = [(0, 0), (0.62, 0), (0.0, 0.32)]
        b = extrude_polygon(f'Shad{i}', [(px, pz) for px, pz in prof], length + 1.2, m_marble2)
        # المقطع في مستوى XZ ويُبثق على Y؛ أدِر ليصطف مع الوجه
        b.rotation_euler = (0, 0, rz - math.pi / 2)
        b.location = (x, y, 0)
        apply_tf(b)
        sh_parts.append(b)
        nring = int(length / 1.6)
        for j in range(nring):
            off = (j - (nring - 1) / 2) * 1.6
            dx, dy = math.cos(rz) * off, math.sin(rz) * off
            nx, ny = -math.sin(rz), math.cos(rz)
            r = prim('torus', f'Ring{i}{j}', m_brass, loc=(x + dx + nx * 0.18, y + dy + ny * 0.18, 0.26), rot=(math.pi / 2 - 0.5, 0, rz), major_radius=0.06, minor_radius=0.012, major_segments=12, minor_segments=6)
            sh_parts.append(r)
    sh = join(sh_parts, 'Shadharwan')
    uv_world(sh, 1 / 1.2)
    parts.append(sh)
    # الحجر الأسود في إطاره الفضي على الركن الشرقي
    cx, cy = W / 2, D / 2
    st = prim('sphere', 'BlackStone', m_stone, loc=(cx + 0.10, cy + 0.10, 1.5), scale=(0.17, 0.17, 0.27), segments=20, ring_count=12)
    for v in st.data.vertices:  # سطح غير منتظم
        v.co += v.normal * (math.sin(v.co.x * 40) * math.cos(v.co.z * 37) * 0.012)
    fr = prim('torus', 'StoneFrame', m_silver, loc=(cx + 0.16, cy + 0.16, 1.5), rot=(math.pi / 2, 0, -math.pi / 4), major_radius=0.30, minor_radius=0.085, major_segments=40, minor_segments=14)
    for v in fr.data.vertices:  # إطار بيضاوي ممدود للأسفل
        v.co.z = 1.5 + (v.co.z - 1.5) * (1.3 if v.co.z > 1.5 else 1.55)
    smooth(st); smooth(fr)
    parts += [st, fr]
    # الميزاب الذهبي فوق حجر إسماعيل
    mz = prim('cube', 'Mizab', m_gold, loc=(-W / 2 - 0.75, 0, H - 0.35), scale=(0.8, 0.16, 0.1))
    mzs = [prim('cube', f'MizabSide{s}', m_gold, loc=(-W / 2 - 0.75, s * 0.15, H - 0.24), scale=(0.8, 0.015, 0.08)) for s in (-1, 1)]
    parts.append(join([mz] + mzs, 'Mizab'))
    # حجر إسماعيل: جدار نصف دائري (شكل D) بارتفاع 1.3 م وسماكة 1.5 م
    pts_o, pts_i = [], []
    cxh, rx, ry, th = -W / 2 - 2.2, 6.6, 6.1, 1.4
    N = 40
    for i in range(N + 1):
        a = math.pi / 2 + i / N * math.pi
        pts_o.append((cxh + math.cos(a) * rx, math.sin(a) * ry))
        pts_i.append((cxh + math.cos(a) * (rx - th), math.sin(a) * (ry - th)))
    ends = [(-W / 2 - 1.3, ry), (-W / 2 - 1.3, ry - th)]
    poly = [ends[0]] + pts_o + [(-W / 2 - 1.3, -ry), (-W / 2 - 1.3, -ry + th)] + pts_i[::-1] + [ends[1]]
    bm = bmesh.new()
    vs = [bm.verts.new((x, y, 0)) for x, y in poly]
    f = bm.faces.new(vs)
    ext = bmesh.ops.extrude_face_region(bm, geom=[f])
    bmesh.ops.translate(bm, verts=[e for e in ext['geom'] if isinstance(e, bmesh.types.BMVert)], vec=(0, 0, 1.3))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    me = bpy.data.meshes.new('Hijr')
    bm.to_mesh(me)
    bm.free()
    hijr = link(bpy.data.objects.new('Hijr', me))
    hijr.data.materials.append(m_marble2)
    bevel(hijr, 0.12, 3)
    uv_world(hijr, 1 / 1.2)
    # إفريز علوي ونقش
    parts.append(hijr)
    # أرضية الحِجر (داخل الجدار)
    # مقام إبراهيم: قاعدة رخامية + قفص ذهبي على شكل جرس + زجاج
    MQ = Vector((W / 2 - 3, D / 2 + 11, 0))
    base = lathe('MaqamBase', [(0.95, 0), (0.95, 0.35), (0.82, 0.42), (0.80, 0.55)], 8, m_granite, close_top=True)
    base.location = MQ
    apply_tf(base)
    bell = [(0.62, 0.55), (0.64, 1.0), (0.62, 1.6), (0.56, 2.05), (0.42, 2.38), (0.22, 2.58), (0.08, 2.68), (0.0, 2.70)]
    glass = lathe('MaqamGlass', bell, 48, m_glass)
    smooth(glass)
    glass.location = MQ
    apply_tf(glass)
    ribs = []
    for i in range(8):
        a = i / 8 * 2 * math.pi
        pts = [(MQ.x + math.cos(a) * (r + 0.02), MQ.y + math.sin(a) * (r + 0.02), z) for r, z in bell]
        for j in range(len(pts) - 1):
            p0, p1 = Vector(pts[j]), Vector(pts[j + 1])
            mid, d = (p0 + p1) / 2, (p1 - p0)
            c = prim('cyl', f'Rib{i}{j}', m_gold, vertices=8, radius=0.025, depth=d.length)
            c.rotation_mode = 'QUATERNION'
            c.rotation_quaternion = Vector((0, 0, 1)).rotation_difference(d.normalized())
            c.location = mid
            apply_tf(c)
            ribs.append(c)
    for z, r in [(0.58, 0.64), (1.0, 0.66), (1.6, 0.64), (2.05, 0.58)]:
        ribs.append(prim('torus', f'Band{z}', m_gold, loc=(MQ.x, MQ.y, z), major_radius=r, minor_radius=0.03, major_segments=48, minor_segments=8))
    fin = prim('sphere', 'Finial', m_gold, loc=(MQ.x, MQ.y, 2.82), scale=(0.08, 0.08, 0.12), segments=16, ring_count=10)
    for o in ribs + [fin]:
        smooth(o)
    cage = join(ribs + [fin], 'MaqamCage')
    maq = join([base, cage], 'Maqam')
    parts += [maq, glass]
    # أرضية المطاف: قرص رخامي أبيض نصف قطره 48 م
    disk = prim('circle', 'Mataf', m_marble, loc=(0, 0, 0.003), vertices=128, radius=48, fill_type='NGON')
    uv_world(disk, 1 / 4.8)
    for o in parts:
        o.select_set(True)
    kaaba = join([p for p in parts if p.name not in ('MaqamGlass',)], 'Kaaba')
    export('kaaba.glb', [kaaba, glass, disk])


if __name__ == '__main__':
    build()
