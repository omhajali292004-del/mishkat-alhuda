import subprocess, json, time, os
def q(name, data, tries=6):
    out=f'work/tiles/{name}.json'
    if os.path.exists(out):
        try: json.load(open(out)); return True
        except Exception: pass
    for t in range(tries):
        r=subprocess.run(['curl','-s','--max-time','90','-A','mishkat-alhuda/1.0 (educational)','-G','--data-urlencode',f'data={data}','https://overpass-api.de/api/interpreter','-o',out+'.tmp','-w','%{http_code}'],capture_output=True,text=True)
        ok=False
        try: json.load(open(out+'.tmp')); ok = r.stdout=='200'
        except Exception: pass
        print(name, r.stdout, 'ok' if ok else 'retry', flush=True)
        if ok: os.replace(out+'.tmp', out); return True
        time.sleep(5+t*6)
    return False
def grid(prefix, lat0,lat1,lon0,lon1,n,filt):
    for i in range(n):
        for j in range(n):
            a=lat0+(lat1-lat0)*i/n; b=lat0+(lat1-lat0)*(i+1)/n; c=lon0+(lon1-lon0)*j/n; d=lon0+(lon1-lon0)*(j+1)/n
            q(f'{prefix}_{i}{j}', f'[out:json][timeout:80][bbox:{a},{c},{b},{d}];({filt});out tags geom;'); time.sleep(1)
# bld_33 مقسوم
lat0,lat1,lon0,lon1=21.407,21.438,39.810,39.843
a=lat0+(lat1-lat0)*3/4; c=lon0+(lon1-lon0)*3/4
if not os.path.exists('work/tiles/bld_33.json'):
    grid('bld_33s', a, lat1, c, lon1, 2, 'way["building"];relation["building"];')
q('haram_rel', '[out:json][timeout:80][bbox:21.413,39.815,21.432,39.837];(relation["amenity"="place_of_worship"]["name:en"="Grand Mosque of Mecca"];way["building"="minaret"];node["man_made"="minaret"];way["man_made"="minaret"];);out tags geom;')
grid('roads', 21.400,21.445,39.800,39.852, 3, 'way["highway"~"motorway|trunk|primary|secondary|tertiary|residential|unclassified|pedestrian|service|living_street|_link"];')
grid('landuse', 21.400,21.445,39.800,39.852, 2, 'way["landuse"];way["natural"];way["leisure"];')
q('peaks', '[out:json][timeout:80][bbox:21.33,39.78,21.47,40.01];node["natural"="peak"];out tags geom;')
grid('mina', 21.405,21.428,39.866,39.905, 2, 'way["building"];way["highway"~"motorway|trunk|primary|secondary|tertiary|pedestrian|service"];way["landuse"];nwr["name"];')
grid('muzd', 21.375,21.405,39.895,39.945, 2, 'way["building"];way["highway"~"motorway|trunk|primary|secondary|tertiary|pedestrian"];nwr["name"];')
grid('arafat', 21.338,21.372,39.955,40.000, 2, 'way["building"];way["highway"~"motorway|trunk|primary|secondary|tertiary|pedestrian"];nwr["name"];')
print('ALL DONE', flush=True)
