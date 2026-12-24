"""Erzeugt App-Icons und iOS-Startbilder aus dem RØK-Zeichen. Benötigt: pip install playwright && playwright install chromium"""
import re, pathlib
from playwright.sync_api import sync_playwright
root = pathlib.Path(__file__).resolve().parent.parent; out = root / 'public/icons'; out.mkdir(parents=True, exist_ok=True)
def mark(c, i='m'): return f'<mask id="{i}"><rect width="100" height="100" fill="#fff"/><path d="M22 104 78 -4" stroke="#000" stroke-width="21"/></mask><circle cx="50" cy="50" r="36" fill="none" stroke="{c}" stroke-width="14" mask="url(#{i})"/><path d="M24.6 99 75.4 1" stroke="{c}" stroke-width="9"/>'
(out / 'favicon.svg').write_text(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" rx="24" fill="#1b1e1a"/><svg x="17" y="17" width="66" height="66" viewBox="0 0 100 100">{mark("#e9e8e1")}</svg></svg>')
(out / 'mark.svg').write_text(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">{mark("#e9e8e1")}</svg>')
(out / 'wordmark.svg').write_text('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 236 100" fill="none" stroke="#e9e8e1" stroke-width="14"><mask id="w"><rect x="60" y="-10" width="120" height="120" fill="#fff" stroke="none"/><path d="M88 108 148 -8" stroke="#000" stroke-width="21"/></mask><path d="M7 100V7h27a21.5 21.5 0 0 1 0 43H7M33 50l23 50"/><circle cx="118" cy="50" r="43" mask="url(#w)"/><path d="M92 100 144 0" stroke-width="9"/><path d="M181 0v100M228 0l-36 50 36 50"/></svg>')
BG = 'background:linear-gradient(160deg,#2c3029,#171a16 58%,#121410)'
PHONES = [(375, 667, 2), (375, 812, 3), (390, 844, 3), (393, 852, 3), (402, 874, 3), (414, 896, 2), (414, 896, 3), (420, 912, 3), (428, 926, 3), (430, 932, 3), (440, 956, 3)]
with sync_playwright() as p:
    b = p.chromium.launch(); g = b.new_page(device_scale_factor=1)
    def shot(name, w, h, size, bg=BG, color='#e9e8e1', transparent=False):
        g.set_viewport_size({'width': w, 'height': h}); g.set_content(f'<body style="margin:0;height:100vh;display:grid;place-items:center;{"" if transparent else bg}"><svg width="{size}" height="{size}" viewBox="0 0 100 100">{mark(color)}</svg>'); g.screenshot(path=str(out / name), omit_background=transparent)
    shot('icon-192.png', 192, 192, 120); shot('icon-512.png', 512, 512, 320); shot('maskable-512.png', 512, 512, 250); shot('apple-touch-icon.png', 180, 180, 112); shot('favicon-32.png', 32, 32, 25); shot('badge.png', 96, 96, 84, color='#fff', transparent=True)
    links = []
    for w, h, r in PHONES:
        n = f'splash-{w*r}x{h*r}.png'; shot(n, w * r, h * r, 112 * r, bg='background:#121410'); links.append(f'<link rel="apple-touch-startup-image" media="(device-width: {w}px) and (device-height: {h}px) and (-webkit-device-pixel-ratio: {r}) and (orientation: portrait)" href="./icons/{n}" />')
    b.close()
f = root / 'index.html'; s = f.read_text(); s = re.sub(r'<!--SPLASH-->(.*?<!--/SPLASH-->)?', lambda _: '<!--SPLASH-->\n    ' + '\n    '.join(links) + '\n    <!--/SPLASH-->', s, flags=re.S); f.write_text(s)
