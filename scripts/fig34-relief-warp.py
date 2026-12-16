# 图 34 生成源（一）：把 NE 10m 灰阶晕渲（GRAY_HR_SR_OB_DR，等经纬，21600×10800）按图 7 的 LCC 仿射逆采样到面板像素网格，按本幅陆地分位归一为图 7 式纸调暖灰。
# 用法（仓库根）：python scripts/fig34-relief-warp.py out.jpg W H x0 x1 y0 y1（x/y 为图 7 像素坐标视窗），两幅参数见 scripts/gen-fig34.mjs 头注。
import sys, math
import numpy as np
from PIL import Image
Image.MAX_IMAGE_PIXELS = None

D2R = math.pi / 180
P1, P2, L0 = 18.0, 51.0, 105.0
n = math.log(math.cos(P1 * D2R) / math.cos(P2 * D2R)) / math.log(math.tan(math.pi / 4 + P2 * D2R / 2) / math.tan(math.pi / 4 + P1 * D2R / 2))
F = math.cos(P1 * D2R) * math.pow(math.tan(math.pi / 4 + P1 * D2R / 2), n) / n
S, TX, TY = 1274.234, 413.682, -1445.549
PX = 1.0 / 60.0
OX, OY = -179.99166666666667, 89.99166666666667


def inverse(x, y):
    dx = x - TX
    dy = y - TY
    rho = math.hypot(dx, dy) / S
    th = math.atan2(dx, dy)
    lon = L0 + th / (n * D2R)
    lat = (2 * math.atan(math.pow(F / rho, 1.0 / n)) - math.pi / 2) / D2R
    return lon, lat


def forward(lon, lat):
    rho = F / math.pow(math.tan(math.pi / 4 + lat * D2R / 2), n)
    th = n * (lon - L0) * D2R
    return S * rho * math.sin(th) + TX, S * rho * math.cos(th) + TY


if len(sys.argv) < 8:
    print("usage: warp.py out W H x0 x1 y0 y1"); sys.exit(1)
out = sys.argv[1]
W, H = int(sys.argv[2]), int(sys.argv[3])
x0, x1, y0, y1 = map(float, sys.argv[4:8])

# 自检：正逆变换一致
for lo, la in [(93.86, 40.35), (125.5, 38.0), (130.4, 33.59)]:
    fx, fy = forward(lo, la)
    bl, ba = inverse(fx, fy)
    assert abs(bl - lo) < 1e-6 and abs(ba - la) < 1e-6, (lo, la, fx, fy, bl, ba)

im = Image.open(".cache/f34/GRAY_HR_SR_OB_DR.tif")
src = np.asarray(im)
HH, WW = src.shape

# 源图水体恒值 106（W 版含水体），裁窗内把水体换成陆地亮底避免海岸混色
u = (np.arange(W) + 0.5) / W
v = (np.arange(H) + 0.5) / H
X, Y = np.meshgrid(x0 + u * (x1 - x0), y0 + v * (y1 - y0))
dx = X - TX
dy = Y - TY
rho = np.hypot(dx, dy) / S
th = np.arctan2(dx, dy)
lon = L0 + th / (n * D2R)
lat = (2 * np.arctan(np.power(F / rho, 1.0 / n)) - math.pi / 2) / D2R
col = (lon - OX) / PX - 0.5
row = (OY - lat) / PX - 0.5
c0 = np.floor(col).astype(int)
r0 = np.floor(row).astype(int)
fc = col - c0
fr = row - r0
c0 = np.clip(c0, 0, WW - 2)
r0 = np.clip(r0, 0, HH - 2)
g = (src[r0, c0] * (1 - fc) * (1 - fr) + src[r0, c0 + 1] * fc * (1 - fr)
     + src[r0 + 1, c0] * (1 - fc) * fr + src[r0 + 1, c0 + 1] * fc * fr)
land = g[g > 110]
print("land g percentiles", np.percentile(land, [1, 5, 50, 95, 99]).round(1))

# 纸调暖灰：按本幅陆地分位归一（两幅底图明暗本来不同，统一到同一纸调）
GMIN, GMAX = np.percentile(land, [2, 98])
LO, HI = 223.0, 252.0
print("tone map", round(float(GMIN), 1), round(float(GMAX), 1))
g2 = g
t = np.clip((g2 - GMIN) / (GMAX - GMIN), 0, 1)
L = LO + t * (HI - LO)
rgb = np.stack([np.clip(L + 1, 0, 255), L, np.clip(L - 5, 0, 255)], -1).astype(np.uint8)
Image.fromarray(rgb, "RGB").save(out, quality=74, optimize=True)
print("saved", out, W, H, "bytes", __import__("os").path.getsize(out))
