# Mean colour of the same regions of each island's captures: python3 captures/measure.py [v2 v3 v5]
import sys, os
from PIL import Image, ImageStat
here = os.path.dirname(os.path.abspath(__file__)); cols = sys.argv[1:] or ['v2', 'v3', 'v5']
regions={'beach':{'sand_fg':(100,450,700,590),'sand_mid':(450,360,790,430),'rocks':(200,325,440,385),'mount':(250,240,480,290),'sky_sun':(330,120,500,220),'sky_left':(20,40,200,160),'sea':(560,308,790,328)},
 'orchard':{'grass_fg':(100,470,700,590),'grass_shade':(20,330,200,420),'trunk':(362,300,395,480),'sky':(380,200,460,270)},
 'air':{'plain':(250,400,500,500),'forest':(250,240,500,280),'sky':(100,60,400,150),'shadow':(350,540,600,590)},
 'lake':{'grass':(20,420,220,590),'mount':(340,262,500,300),'water':(330,320,560,380),'sky_sun':(330,120,500,220)},
 'forest':{'floor':(100,440,700,590),'canopy':(500,100,650,250)},
 'cliffs':{'rock':(60,250,340,305),'sea_fg':(100,450,700,590),'sea_mid':(100,330,700,400),'sky':(300,20,600,120)}}
for spot,rs in regions.items():
    for name,box in rs.items():
        row=[]
        for v in cols:
            st=ImageStat.Stat(Image.open(os.path.join(here,v,spot+'.jpg')).convert('RGB').crop(box))
            row.append(v+' '+' '.join(f'{m:4.0f}' for m in st.mean)+' sd'+' '.join(f'{m:3.0f}' for m in st.stddev))
        print(f'{spot:8}{name:12}'+' | '.join(row))
