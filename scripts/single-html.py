"""Packt die Demo in eine einzige HTML-Datei. Vorher: npm run build:demo"""
import base64, json, mimetypes, pathlib, re, sys
root = pathlib.Path(__file__).resolve().parent.parent; d = root / 'demo'; mimetypes.add_type('image/webp', '.webp'); mimetypes.add_type('font/woff2', '.woff2')
uri = lambda f: f'data:{mimetypes.guess_type(f.name)[0]};base64,{base64.b64encode(f.read_bytes()).decode()}'
css = (d / 'assets/index.css').read_text()
def inline(m):
    f = (d / 'assets' / m[1]).resolve(); return f'url({uri(f)})' if f.suffix != '.woff' and f.exists() else 'url(data:,)'
css = re.sub(r'url\(["\']?(\.{1,2}/[^)"\']+|[\w.-]+\.woff2?)["\']?\)', inline, css)
imgs = {f'bg/{f.name}': uri(f) for f in sorted((d / 'bg').glob('*.webp'))}
js = (d / 'assets/roek.js').read_text().replace('</script', '<\\/script').replace('<!--', '<\\!--')
h = (d / 'index.html').read_text(); icon = uri(d / 'icons/favicon.svg')
h = re.sub(r'\s*<link rel="(?:icon|stylesheet|apple[^"]*|manifest|modulepreload)"[^>]*>', '', h); h = re.sub(r'\s*<script type="module"[^>]*></script>', '', h)
h = h.replace('</head>', '')  # Vite lässt das schließende Tag je nach Fassung weg
h = h.replace('<body>', f'<link rel="icon" href="{icon}" />\n<style>{css}</style>\n</head>\n<body>', 1).replace('</body>', f'<script>window.ROEK={json.dumps(imgs)}</script>\n<script type="module">{js}</script>\n</body>')
assert css in h and '</html>' in h
pathlib.Path(sys.argv[1]).write_text(h)
