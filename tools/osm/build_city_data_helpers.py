import numpy as np
def grade(a):
    """تدفئة الألوان وتخفيف الأخضر المصطنع لتقارب لون صخور مكة"""
    a = a.astype(np.float32)
    lum = a @ np.array([.3, .59, .11], np.float32)
    g_ex = np.clip(a[..., 1] - (a[..., 0] + a[..., 2]) / 2, 0, None)
    a[..., 1] -= g_ex * .75
    a = lum[..., None] + (a - lum[..., None]) * .85
    a = a * np.array([1.12, 1.0, .86], np.float32) + np.array([14, 8, 0], np.float32)
    a = (a - 128) * 1.08 + 128
    return np.clip(a, 0, 255).astype(np.uint8)
