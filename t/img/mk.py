# 그림 열기 시험용 그림 만들기 — python3 t/img/mk.py → t/img/*.jpg·png·gif·bmp·webp·tif (git에 올리지 않음)
from PIL import Image, ImageDraw, ImageFont
import os
os.chdir(os.path.dirname(os.path.abspath(__file__)))
fp = [f for f in ['/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc', '/usr/share/fonts/truetype/noto/NotoSansCJK-Regular.ttc'] if os.path.exists(f)]
font = ImageFont.truetype(fp[0], 48) if fp else ImageFont.load_default()
def sheet(w, h, title, mode='RGB', bg='white'):
    im = Image.new(mode, (w, h), bg); d = ImageDraw.Draw(im)
    d.rectangle([20, 20, w - 20, h - 20], outline='black', width=6)
    d.text((60, 60), title, fill='black', font=font)
    d.text((60, 140), '회전 암(140)과 고정 브래킷(120)', fill='black', font=font)
    d.ellipse([w // 2 - 150, h // 2 - 150, w // 2 + 150, h // 2 + 150], outline='black', width=8)
    return im
a4 = (2480, 3508)   # A4, 300dpi
sheet(*a4, '도면 1 — JPG 300dpi').save('도면1.jpg', dpi=(300, 300), quality=85)
sheet(1200, 800, 'PNG 투명 배경', mode='RGBA', bg=(255, 255, 255, 0)).save('캡처.png')
sheet(800, 600, 'GIF 그림').convert('P').save('그림.gif')
sheet(1000, 700, 'BMP 그림').save('그림.bmp')
sheet(1000, 700, 'WEBP 그림').save('그림.webp')
pages = [sheet(*a4, f'도 {i} (G4 TIFF {i}쪽)').convert('1') for i in (1, 2, 3)]
pages[0].save('도면_G4_3쪽.tif', compression='group4', dpi=(300, 300), save_all=True, append_images=pages[1:])
sheet(1600, 1200, '컬러 LZW TIFF').save('컬러_LZW.tif', compression='tiff_lzw', dpi=(200, 200))
