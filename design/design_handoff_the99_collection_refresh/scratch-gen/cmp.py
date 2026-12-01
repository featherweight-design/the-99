import sys
from PIL import Image
for n in sys.argv[1:]:
  a=Image.open('b-'+n+'.png');b=Image.open('a-'+n+'.png')
  W=a.width+b.width+40;H=max(a.height,b.height)
  c=Image.new('RGB',(W,H),'white');c.paste(a,(0,0));c.paste(b,(a.width+40,0));c.save('/tmp/claude-0/cmp-'+n+'.png')
