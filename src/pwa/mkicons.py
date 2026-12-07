# Make the PWA icons from the app icon (electron/build/icon.png, 512px, rounded square with transparent corners).
# any:      the icon as is (192, 512)
# maskable: full-bleed square in the band colour, artwork shrunk into the 80 % safe circle (512)
# apple:    the same full-bleed square at 180 px (iOS rounds the corners itself, transparency turns black)
from PIL import Image
import os
D = os.path.dirname(os.path.abspath(__file__))
src = Image.open(os.path.join(D, '../../electron/build/icon.png')).convert('RGBA')
out = os.path.join(D, 'icons')
for n in (192, 512): src.resize((n, n), Image.LANCZOS).save(os.path.join(out, f'icon-{n}.png'), optimize=True)
def full(n, k):
    bg = Image.new('RGBA', (n, n), (6, 34, 46, 255)); m = round(n * k)
    bg.alpha_composite(src.resize((m, m), Image.LANCZOS), ((n - m) // 2, (n - m) // 2)); return bg.convert('RGB')
full(512, 0.8).save(os.path.join(out, 'maskable-512.png'), optimize=True)
full(180, 0.9).save(os.path.join(out, 'apple-touch-icon.png'), optimize=True)
