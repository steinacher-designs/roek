#!/usr/bin/env python3
"""Rechnet die Profilbilder aus freien Fotos (Poly Haven, CC0; Dolomiten: Unsplash) und eigenen Zeichnungen.
Aufruf: python3 scripts/avatare.py <Ordner mit Panoramen> <Zielordner>. Braucht numpy, opencv-python und cairosvg."""
import sys, os, math
import numpy as np, cv2, cairosvg
SRC, OUT = sys.argv[1], sys.argv[2]; BG = os.path.join(os.path.dirname(__file__), '..', 'public', 'bg'); S = 336; W = 672
os.makedirs(OUT, exist_ok=True); cache = {}
def load(n):
    if n not in cache:
        cache.clear(); cache[n] = cv2.imread(f'{SRC}/{n}.jpg', cv2.IMREAD_REDUCED_COLOR_2 if os.path.getsize(f'{SRC}/{n}.jpg') > 9e6 else cv2.IMREAD_COLOR)
    return cache[n]
def view(n, x, pitch, fov, roll=0):
    """Perspektivischer Ausschnitt aus einem 360-Grad-Foto. x ist die waagrechte Lage im Panorama von 0 bis 1."""
    p = load(n); h, w = p.shape[:2]; f = 0.5 * W / math.tan(math.radians(fov) / 2); u, v = np.meshgrid(np.arange(W) - W / 2 + .5, np.arange(W) - W / 2 + .5); r = math.radians(roll); u, v = u * math.cos(r) - v * math.sin(r), u * math.sin(r) + v * math.cos(r)
    a = math.radians(pitch); z = f * math.cos(a) + v * math.sin(a); y = v * math.cos(a) - f * math.sin(a); lon = np.arctan2(u, z); lat = np.arctan2(y, np.hypot(u, z))
    return cv2.remap(p, (((x + lon / (2 * math.pi)) % 1) * (w - 1)).astype(np.float32), ((lat / math.pi + .5) * (h - 1)).astype(np.float32), cv2.INTER_CUBIC, borderMode=cv2.BORDER_WRAP)
def crop(f, cx, cy, s):
    i = cv2.imread(f'{BG}/{f}.webp'); h, w = i.shape[:2]; n = int(min(h, w) * s); x = int(np.clip(cx * w - n / 2, 0, w - n)); y = int(np.clip(cy * h - n / 2, 0, h - n)); return cv2.resize(i[y:y + n, x:x + n], (W, W), interpolation=cv2.INTER_AREA)
hexc = lambda c: np.array([int(c[i:i + 2], 16) for i in (5, 3, 1)], np.float32)
def tone(i, dark='#12150f', light='#dcdacb', lo=2, hi=98, g=1., mix=1.):
    """Zweiton in den Farben der Marke. mix unter 1 lässt etwas von der ursprünglichen Farbe stehen."""
    b = cv2.cvtColor(i, cv2.COLOR_BGR2GRAY).astype(np.float32); a, z = np.percentile(b, [lo, hi]); t = np.clip((b - a) / max(1, z - a), 0, 1)[..., None] ** g; o = hexc(dark) * (1 - t) + hexc(light) * t
    return o * mix + i.astype(np.float32) * (1 - mix) if mix < 1 else o
def motion(i, n, ang=0):
    k = np.zeros((n, n), np.float32); k[n // 2] = 1; k = cv2.warpAffine(k, cv2.getRotationMatrix2D((n / 2 - .5, n / 2 - .5), ang, 1), (n, n)); return cv2.filter2D(i, -1, k / k.sum(), borderType=cv2.BORDER_REFLECT)
def zoom(i, k=.16, n=28, c=(.5, .5)):
    o = np.zeros_like(i, np.float32)
    for j in range(n): s = 1 + k * j / n; m = np.float32([[s, 0, (1 - s) * c[0] * W], [0, s, (1 - s) * c[1] * W]]); o += cv2.warpAffine(i, m, (W, W), borderMode=cv2.BORDER_REFLECT)
    return (o / n).astype(np.uint8)
rng = np.random.default_rng(7)
def save(n, i, grain=5., vig=.16):
    i = cv2.resize(np.asarray(i, np.float32), (S, S), interpolation=cv2.INTER_AREA); y, x = np.mgrid[-1:1:S * 1j, -1:1:S * 1j]; i = i * (1 - vig * np.clip(x * x + y * y, 0, 1.4))[..., None]
    k = cv2.GaussianBlur(rng.normal(0, 1, (S, S)).astype(np.float32), (0, 0), .7); i = i + (k / k.std() * grain)[..., None]; cv2.imwrite(f'{OUT}/{n}.webp', np.clip(i, 0, 255).astype(np.uint8), [cv2.IMWRITE_WEBP_QUALITY, 72])
def noise(sx, sy, seed):
    r = np.random.default_rng(seed).normal(0, 1, (W, W)).astype(np.float32); r = cv2.GaussianBlur(r, (0, 0), sigmaX=sx, sigmaY=sy); return (r - r.min()) / (r.max() - r.min())
def svg(body, bg): b = cairosvg.svg2png(bytestring=f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="{W}" height="{W}"><rect width="100" height="100" fill="{bg}"/>{body}</svg>'.encode()); return cv2.imdecode(np.frombuffer(b, np.uint8), cv2.IMREAD_COLOR).astype(np.float32)
OE = lambda c, id='m': f'<mask id="{id}"><rect x="-50" y="-50" width="200" height="200" fill="#fff"/><path d="M22 104 78 -4" stroke="#000" stroke-width="21"/></mask><circle cx="50" cy="50" r="36" fill="none" stroke="{c}" stroke-width="14" mask="url(#{id})"/><path d="M24.6 99 75.4 1" stroke="{c}" stroke-width="9"/>'
def over(photo, body, a=1.):
    b = cairosvg.svg2png(bytestring=f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="{W}" height="{W}">{body}</svg>'.encode()); m = cv2.imdecode(np.frombuffer(b, np.uint8), cv2.IMREAD_UNCHANGED).astype(np.float32); k = m[..., 3:] / 255 * a; return photo * (1 - k) + m[..., :3] * k

# Nature
save('n-nebelwald', tone(crop('t-run', .62, .42, .9), '#1a1f19', '#d9dbd0', g=1.05))
save('n-nebelweg', tone(view('misty_farm_road', .295, -1, 52), '#1c211b', '#d5d6cc', g=1.1))
save('n-dolomiten', tone(crop('t-ride', .36, .5, .86), '#14171a', '#e3e3dc'))
save('n-fels', tone(view('coastal_rocks', .28, -24, 46), '#191b18', '#d6d2c4'))
save('n-schiefer', tone(crop('t-stone', .5, .5, .8), '#0f110f', '#9a9c90', g=1.1))
save('n-see', tone(view('frozen_lake', .74, -9, 38), '#141c20', '#c3ccca', g=1.1))
save('n-wasser', tone(view('pool', .62, -24, 34), '#1c2b2c', '#b9c8c1', g=1.2))
save('n-schneeberg', tone(view('lago_disola', .75, 4, 34), '#1a2128', '#eceeec', g=.95))
save('n-winterwald', tone(view('snowy_forest_path_01', .36, 6, 58), '#171c21', '#e7e9e6', g=.95))
save('n-kueste', tone(view('ivy_beach_high_tide', .22, -5, 36), '#1a1f21', '#dcdfda'))
save('n-brandung', tone(cv2.GaussianBlur(motion(view('ivy_beach_high_tide', .1, -7, 16), 61), (0, 0), 1.5), '#26333a', '#e2e6e2'))
# Abstract
y, x = np.mgrid[0:1:W * 1j, 0:1:W * 1j].astype(np.float32)
f = noise(74, 74, 3); e = lambda v, a, w=.012: np.clip((v - a) / w + .5, 0, 1)[..., None]
save('a-form-1', hexc('#c9c3b1') * (1 - e(f, .52)) + hexc('#4d5442') * e(f, .52), 6)
save('a-korn', hexc('#1b1e1a') * (1 - y[..., None] ** 1.4) + hexc('#8a8b7b') * y[..., None] ** 1.4, 22, .1)
d = np.hypot(x - .5, y - .62); save('a-scheibe', hexc('#a7a08c') * (1 - e(-d, -.27, .16)) + hexc('#5d4a3e') * e(-d, -.27, .16), 13, .08)
save('a-wald', tone(motion(crop('t-run', .5, .42, .95), 181, 90), '#20261f', '#d2d4c6'), 8)
save('a-daemmer', tone(cv2.GaussianBlur(view('kiara_1_dawn', .55, 3, 60), (0, 0), 26), '#262a2c', '#cdb8a6', mix=.72), 9)
save('a-licht', tone(cv2.GaussianBlur(view('gym_01', .32, 24, 70), (0, 0), 15), '#0f1210', '#d8d6c8', g=1.4), 9)
save('a-flaeche', svg('<rect width="100" height="58" fill="#b9b3a0"/><rect y="58" width="100" height="42" fill="#59604c"/><rect x="58" y="0" width="42" height="58" fill="#d8d3c4"/>', '#000'), 6, .06)
save('a-bogen', svg('<path d="M0 100V62a50 50 0 0 1 100 0v38z" fill="#687a80"/><path d="M24 100V66a26 26 0 0 1 52 0v34z" fill="#20262a"/>', '#cbc7b9'), 6, .06)
# Athletics
BW = ('#0d0e0d', '#e4e3de')
save('s-ringe', tone(view('crossfit_gym', .862, 14, 40), *BW, g=.95), 8)
save('s-studio', tone(view('gym_01', .6, -3, 62), *BW, g=1.1), 8)
save('s-halle', tone(view('wrestling_gym', .62, 6, 62), *BW, g=1.2), 8)
save('s-sprossen', tone(view('wrestling_gym', .235, 3, 34), *BW), 8)
save('s-wand', tone(view('climbing_gym', .5, 8, 46), *BW, g=1.1), 8)
save('s-stadion', tone(view('orlando_stadium', .49, -8, 58), *BW, g=1.1), 8)
save('s-lauf', tone(zoom(view('narrow_moonlit_road', .095, -4, 60), .42, 36, (.5, .47)), *BW), 9)
save('s-strasse', tone(motion(view('zwartkops_straight_morning', .3, -6, 62), 95), *BW, g=1.1), 9)
sp = ''.join(f'<path d="M50 50L{50+41*math.cos(math.radians(a)):.2f} {50+41*math.sin(math.radians(a)):.2f}"/>' for a in np.arange(0, 360, 15))
rad = svg(f'<g fill="none" stroke="#e4e3de" transform="translate(-19 13) scale(1.18)"><circle cx="50" cy="50" r="44" stroke-width="3.4"/><circle cx="50" cy="50" r="40.5" stroke-width=".7"/><g stroke-width=".45">{sp}</g><circle cx="50" cy="50" r="3.6" fill="#e4e3de"/></g>', '#121412').astype(np.uint8)
def spin(i, n=26, a=13, c=(.4, .72)):
    o = np.zeros_like(i, np.float32)
    for j in range(n): o += cv2.warpAffine(i, cv2.getRotationMatrix2D((c[0] * W, c[1] * W), a * j / n, 1), (W, W), borderMode=cv2.BORDER_REPLICATE)
    return o / n
save('s-rad', spin(rad), 9)
# RØK Originals
save('r-zeichen', svg(f'<g transform="translate(23 23) scale(.54)">{OE("#e4e3da")}</g>', '#1b1e1a'), 5, .1)
save('r-anschnitt', svg(f'<g transform="translate(-52 -34) scale(1.9)">{OE("#1a1d18")}</g>', '#98a18a'), 6, .08)
save('r-sand', svg(f'<g transform="translate(-6 18) scale(1.45)">{OE("#7a4a39")}</g>', '#cfc6b1'), 6, .08)
save('r-nebel', over(tone(crop('forest', .5, .38, .95), '#20261f', '#c2c5b7'), f'<g transform="translate(20 20) scale(.6)">{OE("#f0efe7")}</g>'), 6)
save('r-granit', over(tone(crop('t-ride', .4, .5, .95), '#101214', '#a9aca6'), f'<g transform="translate(-30 -18) scale(1.5)">{OE("#e9e8e1")}</g>', .92), 6)
ln = ''.join(f'<circle cx="50" cy="50" r="{r}" fill="none" stroke="#c9ccbb" stroke-width=".9"/>' for r in range(8, 48, 4))
save('r-scheiben', svg(f'<mask id="q"><rect width="100" height="100" fill="#fff"/><path d="M18 112 82 -12" stroke="#000" stroke-width="9"/></mask><g mask="url(#q)">{ln}</g><path d="M22 104 78 -4" stroke="#c9ccbb" stroke-width="2.4"/>', '#2a2f27'), 5, .1)
save('r-schnitt', svg('<path d="M0 100L62 -20H140V100z" fill="#c7baa0"/><path d="M4 112 70 -14" stroke="#1b1e1a" stroke-width="5"/>', '#4a5140'), 6, .06)
wm = '<g fill="none" stroke="{c}" stroke-width="14"><path d="M7 100V7h27a21.5 21.5 0 0 1 0 43H7M33 50l23 50"/><mask id="w"><rect x="60" y="-10" width="120" height="120" fill="#fff" stroke="none"/><path d="M88 108 148 -8" stroke="#000" stroke-width="21"/></mask><circle cx="118" cy="50" r="43" mask="url(#w)"/><path d="M92 100 144 0" stroke-width="9"/><path d="M181 0v100M228 0l-36 50 36 50"/></g>'
save('r-wort', svg(f'<g transform="translate(19 37) scale(.262)">{wm.replace("{c}", "#1a1d18")}</g>', '#d6d2c3'), 5, .06)
save('r-wort-gross', svg(f'<g transform="translate(-47 6) scale(.86)">{wm.replace("{c}", "#98a18a")}</g>', '#171a16'), 6, .08)
print(len(os.listdir(OUT)), 'Bilder,', sum(os.path.getsize(f'{OUT}/{f}') for f in os.listdir(OUT)) // 1024, 'KB')
