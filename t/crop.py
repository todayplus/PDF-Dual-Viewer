import sys
from PIL import Image
im=Image.open(sys.argv[1]); x,y,w,h=map(int,sys.argv[2:6]); s=float(sys.argv[6]) if len(sys.argv)>6 else 2
im.crop((x,y,x+w,y+h)).resize((int(w*s),int(h*s))).save(sys.argv[7] if len(sys.argv)>7 else 't/crop.png')
