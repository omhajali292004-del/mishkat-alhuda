#!/usr/bin/env python3
"""يبني ملفات شرح المتون data/mutun/sharh-<id>.json من tools/sharh-src/<id>.txt (سطر لكل بيت: رقم|الشرح)."""
import json, os
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SCOPE = {
  'tuhfa': 'شرح كامل لأبيات تحفة الأطفال (٦١ بيتاً).',
  'jazariyya': 'شرح كامل لأبيات المقدمة الجزرية (١٠٩ أبيات).',
  'shatibiyya': 'شرح خطبة الشاطبية كاملة (الأبيات ١–٩٤): القراء السبعة ورواتهم والرموز والأضداد واصطلاح الناظم، مع مثال تطبيقي من سورة الفاتحة (البيت ١٠٨).',
}
for mid, scope in SCOPE.items():
    v = {}
    for ln in open(os.path.join(ROOT, 'tools/sharh-src', mid + '.txt'), encoding='utf-8'):
        if '|' in ln:
            n, t = ln.rstrip('\n').split('|', 1); v[int(n)] = t.strip()
    json.dump({'scope': scope, 'v': v}, open(os.path.join(ROOT, f'data/mutun/sharh-{mid}.json'), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    print(mid, len(v))
