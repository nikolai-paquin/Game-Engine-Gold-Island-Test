# Lays the islands' captures of each spot side by side: python3 captures/compose.py [v2 v3 v5 ...]
import sys, os
from PIL import Image, ImageDraw, ImageFont
here = os.path.dirname(os.path.abspath(__file__))
cols = sys.argv[1:] or ['v2', 'v3', 'v5']
names = {'v2': 'Island 2 (WebGL)', 'v3': 'Island 3 (WebGPU)', 'v5': 'Island 5 (WebGPU gold)'}
spots = ['beach', 'forest', 'cliffs', 'air', 'lake', 'orchard', 'shore', 'rock']
try: font = ImageFont.truetype('/System/Library/Fonts/Helvetica.ttc', 22)
except Exception: font = ImageFont.load_default()
rows = []
for spot in spots:
    ims = [Image.open(os.path.join(here, c, spot + '.jpg')).convert('RGB') for c in cols if os.path.exists(os.path.join(here, c, spot + '.jpg'))]
    if len(ims) != len(cols): continue
    w, h = ims[0].size
    row = Image.new('RGB', (w * len(ims) + 6 * (len(ims) - 1), h + 34), (12, 12, 12))
    d = ImageDraw.Draw(row)
    for k, im in enumerate(ims):
        row.paste(im.resize((w, h)), (k * (w + 6), 34))
        d.text((k * (w + 6) + 8, 5), f'{names.get(cols[k], cols[k])} · {spot}', fill=(235, 228, 210), font=font)
    row.save(os.path.join(here, f'compare-{spot}.jpg'), quality=92)
    rows.append(row)
if rows:
    sheet = Image.new('RGB', (rows[0].width, sum(r.height for r in rows) + 6 * (len(rows) - 1)), (12, 12, 12))
    y = 0
    for r in rows: sheet.paste(r, (0, y)); y += r.height + 6
    sheet.save(os.path.join(here, 'compare-all.jpg'), quality=88)
print('made', len(rows), 'rows')
