#!/usr/bin/env python3
"""Erzeugt aus DM Sans (SIL Open Font License) die Bitmap-Schriften und das Startlogo des Armbands.
Aufbau je Schrift: Höhe, Anzahl, Zeichen (Latin-1), Breiten, Beginn (2 Byte), Bilddaten mit 2 Bit je Punkt."""
import io, json, base64, sys, pathlib
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont
from PIL import Image, ImageDraw, ImageFont
root = pathlib.Path(__file__).resolve().parents[2]
src = root / 'node_modules/@fontsource-variable/dm-sans/files/dm-sans-latin-wght-normal.woff2'
TEXT = ''.join(chr(c) for c in range(33, 127) if chr(c) not in '`^~{}|\\<>[]$#@"&;=_*') + 'ÄÖÜäöüßéø·×°–Ø'.replace('–', '\xad')
FONTS = {'x': (300, 52, '0123456789-'), 'l': (300, 33, '0123456789:,-.'), 'k': (300, 23, '0123456789:,-.'), 'm': (450, 13.5, TEXT), 's': (450, 12, TEXT)}
def face(w, size):
    f = instantiateVariableFont(TTFont(src), {'wght': w}); f.flavor = None; b = io.BytesIO(); f.save(b); b.seek(0); return ImageFont.truetype(b, size)
def pack(img):
    bits = 0; n = 0; out = bytearray()
    for v in img.getdata():
        bits = bits << 2 | min(3, (v * 3 + 127) // 255); n += 1
        if n == 4: out.append(bits); bits = n = 0
    if n: out.append(bits << 2 * (4 - n))
    return bytes(out)
out = {}
for k, (w, size, chars) in FONTS.items():
    f = face(w, size); draw = [c.replace('\xad', '–') for c in chars]; boxes = [f.getbbox(c, anchor='ls') for c in draw]
    top = min(b[1] for b in boxes); h = max(b[3] for b in boxes) - top; widths = []; off = []; data = b''
    digit = max(round(f.getlength(c)) for c in '0123456789')
    for c in draw:
        adv = digit if c.isdigit() else max(1, round(f.getlength(c))); im = Image.new('L', (adv, h), 0)
        ImageDraw.Draw(im).text(((adv - f.getlength(c)) / 2, -top), c, font=f, fill=255, anchor='ls'); widths.append(adv); off.append(len(data)); data += pack(im)
    n = len(chars); raw = bytes([h, n]) + chars.encode('latin1') + bytes(widths) + b''.join(o.to_bytes(2, 'little') for o in off) + data
    out[k] = base64.b64encode(raw).decode(); print(k, 'Höhe', h, 'Zeichen', n, 'Bytes', len(raw), file=sys.stderr)
# Schriftzug RØK, gezeichnet wie in der App
S = 8; W, H = 60, 26; im = Image.new('L', (W * S, H * S), 0); d = ImageDraw.Draw(im); s = W * S / 236
def ln(p, w, fill=255): d.line([(x * s, y * s) for x, y in p], fill=fill, width=round(w * s), joint='curve')
o = 1.5
ln([(7, 100), (7, 7), (34, 7)], 14); d.rectangle([0, 0, 34 * s, 14 * s], fill=255); d.rectangle([0, 43 * s, 34 * s, 57 * s], fill=255)
d.arc([(34 - 28.5) * s, 0, (34 + 28.5) * s, 57 * s], -90, 90, fill=255, width=round(14 * s)); ln([(33, 50), (56, 100)], 14)
d.ellipse([68 * s, 0, 168 * s, 100 * s], outline=255, width=round(14 * s)); ln([(88, 108), (148, -8)], 21, 0); ln([(92, 100), (144, 0)], 9)
ln([(181, 0), (181, 100)], 14); ln([(228, 0), (192, 50), (228, 100)], 14)
im = im.resize((W, H), Image.LANCZOS); out['logo'] = {'w': W, 'h': H, 'b': base64.b64encode(pack(im)).decode()}
(pathlib.Path(__file__).parents[1] / 'firmware/core/assets.json').write_text(json.dumps(out))
