import math, os, subprocess, sys
from concurrent.futures import ThreadPoolExecutor
def tile(lat, lon, z):
    n=2**z; x=(lon+180)/360*n; r=math.radians(lat); y=(1-math.log(math.tan(r)+1/math.cos(r))/math.pi)/2*n; return x, y
def rng(lat0,lat1,lon0,lon1,z):
    x0,y1=tile(lat0,lon0,z); x1,y0=tile(lat1,lon1,z)
    return [(z,x,y) for x in range(int(x0),int(x1)+1) for y in range(int(y0),int(y1)+1)]
jobs=[]
for (z,x,y) in []:
    jobs.append((f'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png', f'work/dem/{z}_{x}_{y}.png'))
for (z,x,y) in rng(21.395,21.450,39.795,39.860,15)+rng(21.40,21.43,39.86,39.91,15)+rng(21.375,21.405,39.895,39.945,15)+rng(21.338,21.372,39.955,40.0,15)+rng(21.37,21.475,39.76,39.89,14)+rng(21.32,21.45,39.85,40.02,14)+rng(21.25,21.60,39.65,40.10,11):
    jobs.append((f'https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless-2024_3857/default/GoogleMapsCompatible/{z}/{y}/{x}.jpg', f'work/img24/{z}_{x}_{y}.jpg'))
def get(j):
    u,o=j
    if os.path.exists(o) and os.path.getsize(o)>500: return 0
    r=subprocess.run(['curl','-s','--max-time','40','-o',o,'-w','%{http_code}',u],capture_output=True,text=True)
    return 0 if r.stdout=='200' else 1
with ThreadPoolExecutor(6) as ex: fails=sum(ex.map(get,jobs))
print(len(jobs),'tiles, fails',fails)
