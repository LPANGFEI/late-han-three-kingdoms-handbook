# 图 12 赤壁战场地形晕渲：AWS Terrain Tiles（terrarium，SRTM 系公开高程，z=10 约 125 m/px）
# 按图 12 视窗（图 7 LCC 像素空间 x 534.6—621.56、y 369.5—428.63，K=11.5）重采样成 2000×1360 灰度山体阴影，
# 色调对齐图 7 的灰度晕渲基线（均值约 232—235、极值约 204—255）。导出 .cache/t12/terrain-j12.jpg。
# 运行（仓库根）：python scripts/fig12-terrain-dem.py（瓦片缓存 .cache/t12/tiles，输出 .cache/t12/terrain-j12.jpg）
import math
import os
import urllib.request
from concurrent.futures import ThreadPoolExecutor

import numpy as np
from PIL import Image

# 图 7 LCC 投影（与图 24／34／图 11 同源）
D2R = math.pi / 180
P1, P2, L0, S, TX, TY = 18.0, 51.0, 105.0, 1274.234, 413.682, -1445.549
N_LCC = math.log(math.cos(P1 * D2R) / math.cos(P2 * D2R)) / math.log(
    math.tan(math.pi / 4 + P2 * D2R / 2) / math.tan(math.pi / 4 + P1 * D2R / 2))
F_LCC = (math.cos(P1 * D2R) * math.pow(math.tan(math.pi / 4 + P1 * D2R / 2), N_LCC)) / N_LCC


def inv_lcc(x, y):
    dx = (x - TX) / S
    dy = (y - TY) / S
    rho = np.hypot(dx, dy)
    th = np.arctan2(dx, dy)
    lon = th / N_LCC / D2R + L0
    lat = (2 * np.arctan(np.power(F_LCC / rho, 1.0 / N_LCC)) - math.pi / 2) / D2R
    return lon, lat


# 视窗参数（画布 1000×680 于 20,20 起；K 画布单位 / 图 7 单位）
X0, Y0, K = 534.6, 369.5, 11.5
OUTW, OUTH = 2000, 1360
Z = 10
N = 2 ** Z
MARGIN = 0.03

# 画布像素中心 → 图 7 坐标 → 经纬度网格
xs = 20 + (np.arange(OUTW) + 0.5) / OUTW * 1000
ys = 20 + (np.arange(OUTH) + 0.5) / OUTH * 680
X7 = X0 + (xs - 20) / K
Y7 = Y0 + (ys - 20) / K
LON, LAT = inv_lcc(*np.meshgrid(X7, Y7))
lon0, lon1 = float(LON.min()), float(LON.max())
lat0, lat1 = float(LAT.min()), float(LAT.max())
print("lon", round(lon0, 3), round(lon1, 3), "lat", round(lat0, 3), round(lat1, 3))


def lon2xf(v):
    return (v + 180) / 360 * N


def lat2yf(v):
    r = np.radians(v)
    return (1 - np.log(np.tan(r) + 1 / np.cos(r)) / np.pi) / 2 * N


x_min, x_max = int(math.floor(lon2xf(lon0 - MARGIN))), int(math.floor(lon2xf(lon1 + MARGIN)))
y_min, y_max = int(math.floor(lat2yf(lat1 + MARGIN))), int(math.floor(lat2yf(lat0 - MARGIN)))
print("tiles x", x_min, x_max, "y", y_min, y_max, "count", (x_max - x_min + 1) * (y_max - y_min + 1))

TDIR = ".cache/t12/tiles"
os.makedirs(TDIR, exist_ok=True)


def fetch(xy):
    x, y = xy
    fn = f"{TDIR}/t{Z}_{x}_{y}.png"
    if os.path.exists(fn) and os.path.getsize(fn) > 0:
        return
    url = f"https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{Z}/{x}/{y}.png"
    err = None
    for _ in range(4):
        try:
            urllib.request.urlretrieve(url, fn)
            return
        except Exception as e:
            err = e
    raise RuntimeError(f"tile {x},{y}: {err}")


tasks = [(x, y) for x in range(x_min, x_max + 1) for y in range(y_min, y_max + 1)]
with ThreadPoolExecutor(max_workers=8) as ex:
    list(ex.map(fetch, tasks))
print("tiles ready")

TS = 256
Wt, Ht = (x_max - x_min + 1) * TS, (y_max - y_min + 1) * TS
elev = np.zeros((Ht, Wt), dtype=np.float32)
for x, y in tasks:
    im = np.asarray(Image.open(f"{TDIR}/t{Z}_{x}_{y}.png").convert("RGB"), dtype=np.float32)
    e = im[..., 0] * 256.0 + im[..., 1] + im[..., 2] / 256.0 - 32768.0
    elev[(y - y_min) * TS:(y - y_min + 1) * TS, (x - x_min) * TS:(x - x_min + 1) * TS] = e
print("mosaic", Wt, Ht, "elev range", float(elev.min()), float(elev.max()))


def sample_grid(lons, lats):
    r = np.radians(lats)
    ys_f = (1 - np.log(np.tan(r) + 1 / np.cos(r)) / np.pi) / 2 * N
    xs_ = (lons + 180) / 360 * N * TS - x_min * TS - 0.5
    ys_ = ys_f * TS - y_min * TS - 0.5
    x0 = np.floor(xs_).astype(int)
    y0 = np.floor(ys_).astype(int)
    fx = (xs_ - x0).astype(np.float32)
    fy = (ys_ - y0).astype(np.float32)
    x0 = np.clip(x0, 0, Wt - 2)
    y0 = np.clip(y0, 0, Ht - 2)
    z = elev
    return (z[y0, x0] * (1 - fx) * (1 - fy) + z[y0, x0 + 1] * fx * (1 - fy) +
            z[y0 + 1, x0] * (1 - fx) * fy + z[y0 + 1, x0 + 1] * fx * fy)


DEM = sample_grid(LON, LAT).astype(np.float32)
print("DEM range", float(DEM.min()), float(DEM.max()))

# 输出像素地面间距（米）：按视窗中部经纬度换算
mid = OUTH // 2
dlon_m = abs(LON[mid, OUTW // 2 + 1] - LON[mid, OUTW // 2 - 1]) / 2 * 111320.0 * math.cos(math.radians(float(LAT[mid, OUTW // 2])))
dlat_m = abs(LAT[mid + 1, OUTW // 2] - LAT[mid - 1, OUTW // 2]) / 2 * 110540.0
dx = dlon_m * 1000.0 / (1000.0 / (OUTW / 1000.0))  # 保险起见按比例重算
# 直接按输出全宽换算更稳：视窗经度跨度（图 7 像素宽 86.96 ≈ 452 km）
print("px size m: dx_raw", round(dlon_m * 1000, 1), "dy_raw", round(dlat_m * 1000, 1))
# 注意 LON/LAT 沿 x 是画布 1000 宽对应 OUTW 像素：相邻像素经度差 × 111320 × cos(lat) 即米
dx_m = float(np.abs(LON[mid, OUTW // 2 + 1] - LON[mid, OUTW // 2]) * 111320.0 * math.cos(math.radians(float(LAT[mid, OUTW // 2]))))
dy_m = float(np.abs(LAT[mid + 1, OUTW // 2] - LAT[mid, OUTW // 2]) * 110540.0)
print("px size m:", round(dx_m, 1), round(dy_m, 1))


def hillshade(dem, dx_, dy_, azimuth=315.0, altitude=45.0, zf=1.6):
    z = dem * zf
    dz_east = (np.roll(z, -1, axis=1) - np.roll(z, 1, axis=1)) / (2 * dx_)
    dz_south = (np.roll(z, -1, axis=0) - np.roll(z, 1, axis=0)) / (2 * dy_)
    dz_north = -dz_south
    az = math.radians(azimuth)
    alt = math.radians(altitude)
    lx = math.sin(az) * math.cos(alt)
    ly = math.cos(az) * math.cos(alt)
    lz = math.sin(alt)
    nx = -dz_east
    ny = -dz_north
    nz = np.ones_like(z)
    ln = np.sqrt(nx * nx + ny * ny + nz * nz)
    return (nx * lx + ny * ly + nz * lz) / ln


hs = hillshade(DEM, dx_m, dy_m)
print("hs range", float(hs.min()), float(hs.max()), "mean", float(hs.mean()))
p1, p99 = np.percentile(hs, [1, 99])
scale = (252 - 208) / (p99 - p1)
gray = np.clip(208 + (hs - p1) * scale, 0, 255).astype(np.uint8)
img = Image.fromarray(gray, "L")
img.save(".cache/t12/terrain-j12.jpg", "JPEG", quality=80, optimize=True)
img.resize((1000, 680), Image.LANCZOS).save(".cache/t12/terrain-j12-view.png")
print("wrote .cache/t12/terrain-j12.jpg", os.path.getsize(".cache/t12/terrain-j12.jpg"), "bytes | mean", round(float(gray.mean()), 1))
