"""Chain shops, hotels and filling stations from Overture Maps (places theme, release 2026-12-16.0), for the ones OpenStreetMap lacks.

The points that come from AllThePlaces are the coordinates the chains publish in China, shifted by the national system
GCJ-02 (here about 531 m to the east and 55 m to the north); checked against eight malls that are on both maps, and undone below.
places.json is the extract for the city's bounding box; writes raw/city/overture.json in the form of an Overpass answer.
Licences: CDLA-Permissive-2.0, CC0-1.0 (AllThePlaces), Apache-2.0 (Foursquare)."""
import json, math, os, re, struct, sys
src, city = sys.argv[1], sys.argv[2]; KX, KZ = 111319.5 * math.cos(math.radians(36.7075)), 110977
xy = lambda lon, lat: ((lon - 119.125) * KX, -(lat - 36.7075) * KZ)
have = []
for f in ('pois', 'areas', 'buildings'):
    for e in json.load(open(os.path.join(city, f + '.json')))['elements']:
        t = e['tags']; n = ' '.join(t.get(k, '') for k in ('name', 'name:en', 'brand', 'brand:en')).lower(); g = e.get('geometry') or ([e] if 'lat' in e else [])
        if n.strip() and g: p = [q for q in g if q]; have.append((n, *xy(sum(q['lon'] for q in p) / len(p), sum(q['lat'] for q in p) / len(p))))
BR = [('starbucks|星巴克', '星巴克', 'Starbucks', {'amenity': 'cafe'}), ('^nike', '耐克', 'Nike', {'shop': 'sports'}), ('adidas', '阿迪达斯', 'Adidas', {'shop': 'sports'}), ('^h&m', 'H&M', 'H&M', {'shop': 'clothes'}), ('kfc|肯德基', '肯德基', 'KFC', {'amenity': 'fast_food'}), ("mcdonald|麦当劳", '麦当劳', "McDonald's", {'amenity': 'fast_food'}),
      ('burger king|汉堡王', '汉堡王', 'Burger King', {'amenity': 'fast_food'}), ('dairy queen', 'DQ冰淇淋', 'Dairy Queen', {'amenity': 'fast_food'}), ('pandora', '潘多拉珠宝', 'Pandora', {'shop': 'jewelry'}), ('shell select', '壳牌便利店', 'Shell', {'shop': 'convenience'}), ('^shell$', '壳牌', 'Shell', {'amenity': 'fuel'}), ('^hilton', '潍坊希尔顿酒店', 'Hilton', {'tourism': 'hotel'}),
      ('hampton.*center', '希尔顿欢朋酒店', 'Hampton by Hilton', {'tourism': 'hotel'}), ('hampton.*weicheng', '希尔顿欢朋酒店', 'Hampton by Hilton', {'tourism': 'hotel'}), ('holiday inn express', '智选假日酒店', 'Holiday Inn Express', {'tourism': 'hotel'}), ('urcove', '逸扉酒店', 'UrCove', {'tourism': 'hotel'}), ('la quinta', '拉昆塔酒店', 'La Quinta', {'tourism': 'hotel'}), ('锦江之星', '锦江之星', 'Jinjiang Inn', {'tourism': 'hotel'}), ('特斯拉中心', '特斯拉中心', 'Tesla', {'shop': 'car'}), ('英菲尼迪', '英菲尼迪', 'Infiniti', {'shop': 'car'}), ('polo assn', 'U.S. POLO ASSN.', 'U.S. Polo Assn.', {'shop': 'clothes'})]
out, seen = [], []
for p in json.load(open(src)):
    n = (p['names'] or {}).get('primary') or ''; m = next((b for b in BR if re.search(b[0], n, re.I)), None)
    if not m or (p['confidence'] or 0) < .7: continue
    ds = p['sources'][0]['dataset']
    if ds == 'meta' and 'tourism' not in m[3]: continue          # placed by hand by visitors, some in one system and some in the other
    g = bytes.fromhex(p['geometry']); lon, lat = struct.unpack('<dd', g[5:21]); x, z = xy(lon, lat); hotel = 'tourism' in m[3]
    if ds == 'AllThePlaces' or hotel and ds not in ('Foursquare',): x -= 531; z += 55
    if any(b == m[1] and math.hypot(x - a, z - c) < 260 for b, a, c in seen) or any(re.search(m[0].replace('^', '').replace('$', ''), h[0]) and math.hypot(x - h[1], z - h[2]) < 260 for h in have): continue
    seen.append((m[1], x, z)); out.append({'type': 'node', 'id': -len(out) - 1, 'lat': round(36.7075 - z / KZ, 7), 'lon': round(119.125 + x / KX, 7), 'tags': {'name': m[1], 'name:en': m[2], 'brand': m[1], 'source': 'Overture Maps, ' + ds, **m[3]}}); print(m[1], round(x), round(z), ds)
json.dump({'elements': out}, open(os.path.join(city, 'overture.json'), 'w'), ensure_ascii=False, indent=0); print(len(out))
