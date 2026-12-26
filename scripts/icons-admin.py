"""Erzeugt die Icons der Verwaltung: gleiches Zeichen, umgekehrte Farben. Benötigt Playwright mit Chromium."""
import pathlib
from playwright.sync_api import sync_playwright
out = pathlib.Path(__file__).resolve().parent.parent / 'admin/public/icons'; out.mkdir(parents=True, exist_ok=True)
MARK = '<mask id="m"><rect width="100" height="100" fill="#fff"/><path d="M22 104 78 -4" stroke="#000" stroke-width="21"/></mask><circle cx="50" cy="50" r="36" fill="none" stroke="#151815" stroke-width="14" mask="url(#m)"/><path d="M24.6 99 75.4 1" stroke="#151815" stroke-width="9"/>'
with sync_playwright() as p:
    b = p.chromium.launch(); g = b.new_page()
    for n, s, m in (('admin-512', 512, 320), ('admin-192', 192, 120), ('admin-maskable', 512, 250), ('admin-180', 180, 112), ('admin-32', 32, 25)):
        g.set_viewport_size({'width': s, 'height': s}); g.set_content(f'<body style="margin:0;height:100vh;display:grid;place-items:center;background:#98a18a"><svg width="{m}" height="{m}" viewBox="0 0 100 100">{MARK}</svg>'); g.screenshot(path=str(out / f'{n}.png'))
    b.close()
