#!/usr/bin/env python3
"""يتحقق أن التاريخ الهجري لكل واقعة يوافق تاريخها الميلادي (التقويم الجدولي، بفارق يومين)."""
import re, sys, os
src = open(os.path.join(os.path.dirname(__file__), '../js/data/ayyam-more.js'), encoding='utf-8').read()
def h2jd(y, m, d): return d + -(-59 * (m - 1) // 2) + (y - 1) * 354 + (3 + 11 * y) // 30 + 1948439
def g2jd(y, m, d):
    a = (14 - m) // 12; yy = y + 4800 - a; mm = m + 12 * a - 3
    j = d + (153 * mm + 2) // 5 + 365 * yy + yy // 4
    return j - yy // 100 + yy // 400 - 32045 if (y, m, d) >= (1582, 10, 15) else j - 32083
W = 'الاثنين الثلاثاء الأربعاء الخميس الجمعة السبت الأحد'.split(); bad = n = 0
for m, d, y, t, g in re.findall(r"E\((\d+), (\d+), (-?\d+), '([^']+)'.*?, '(\d+-\d\d-\d\d)'", src):
    G = tuple(map(int, g.split('-'))); a, b = h2jd(int(y), int(m), int(d)), g2jd(*G); n += 1
    if abs(a - b) > 1: bad += 1; print(f'{d}/{m}/{y} {t}: الفرق {b - a} يوم، {g} ({W[b % 7]})')
print(n, 'فُحصت، المختلف', bad); sys.exit(bad > 0 and '--strict' in sys.argv)
