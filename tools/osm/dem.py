import glob, math
import numpy as np
from PIL import Image
class Mosaic:
    def __init__(self, folder, z, ext, kind):
        fs = glob.glob(f'{folder}/{z}_*.{ext}')
        xs = sorted({int(f.split('/')[-1].split('_')[1]) for f in fs}); ys = sorted({int(f.split('/')[-1].split('_')[2].split('.')[0]) for f in fs})
        self.z, self.x0, self.y0 = z, xs[0], ys[0]
        W, H = 256 * len(xs), 256 * len(ys)
        self.a = np.zeros((H, W) if kind == 'dem' else (H, W, 3), np.float32)
        for f in fs:
            n = f.split('/')[-1].split('.')[0].split('_'); x, y = int(n[1]), int(n[2])
            im = np.asarray(Image.open(f).convert('RGB'), np.float32)
            t = (im[..., 0] * 256 + im[..., 1] + im[..., 2] / 256 - 32768) if kind == 'dem' else im
            self.a[(y - ys[0]) * 256:(y - ys[0] + 1) * 256, (x - xs[0]) * 256:(x - xs[0] + 1) * 256] = t
    def px(self, lat, lon):
        n = 2 ** self.z; lat = np.asarray(lat, np.float64); lon = np.asarray(lon, np.float64)
        X = (lon + 180) / 360 * n; r = np.radians(lat); Y = (1 - np.log(np.tan(r) + 1 / np.cos(r)) / np.pi) / 2 * n
        return (X - self.x0) * 256 - .5, (Y - self.y0) * 256 - .5
    def sample(self, lat, lon):
        u, v = self.px(lat, lon); a = self.a
        u = np.clip(u, 0, a.shape[1] - 1.001); v = np.clip(v, 0, a.shape[0] - 1.001)
        i, j = np.floor(v).astype(int), np.floor(u).astype(int); fv, fu = v - i, u - j
        if a.ndim == 3: fv, fu = fv[..., None], fu[..., None]
        return a[i, j] * (1 - fu) * (1 - fv) + a[i, j + 1] * fu * (1 - fv) + a[i + 1, j] * (1 - fu) * fv + a[i + 1, j + 1] * fu * fv
if __name__ == '__main__':
    import sys; sys.path.insert(0, __import__('os').path.dirname(__import__('os').path.abspath(__file__))); from frame import inv, K0
    D = Mosaic('work/dem', 14, 'png', 'dem')
    for n, (x, z) in {'kaaba': (0, 0), 'mataf60': (60, 0), 'qubais': (300, 40), 'jomar': (-350, 250), 'clock': (-60, 360), 'north800': (0, -800), 'x1500': (1500, 0), 'w1500': (-1500, 0), 's1500': (0, 1500)}.items():
        print(n, round(float(D.sample(*inv(x, z))), 1))
