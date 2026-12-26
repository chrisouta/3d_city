#!/usr/bin/env python3
"""Readable Latin names for the search box: data/city-names.json, {Chinese name: "Shengli East Street"}.
Uses the English name from OpenStreetMap where there is one; otherwise pinyin plus a translated ending.
    pip install pypinyin;  python tools/build_names.py raw data
"""
import json, os, re, sys
from pypinyin import lazy_pinyin
from pack import pack

raw, out = sys.argv[1], sys.argv[2]
END = [('服务中心', 'Service Centre'), ('实训中心', 'Training Centre'), ('门诊楼', 'Outpatient Building'), ('病房楼', 'Ward Building'), ('图书楼', 'Library'), ('产业园', 'Industrial Park'), ('工业园', 'Industrial Park'), ('科技园', 'Science Park'), ('开发区', 'Development Zone'), ('管理局', 'Bureau'), ('火车站', 'Railway Station'), ('车间', 'Workshop'), ('仓库', 'Warehouse'), ('厂房', 'Factory Hall'), ('工厂', 'Factory'), ('铁路桥', 'Railway Bridge'), ('东门', 'East Gate'), ('西门', 'West Gate'), ('南门', 'South Gate'), ('北门', 'North Gate'), ('中心校', 'Central School'), ('居委会', "Residents' Committee"), ('幼儿园', 'Kindergarten'), ('实验小学', 'Experimental Primary School'), ('实验学校', 'Experimental School'), ('小学', 'Primary School'), ('中学', 'Middle School'), ('大学', 'University'), ('学院', 'College'), ('学校', 'School'),
       ('人民医院', "People's Hospital"), ('中医院', 'Hospital of Chinese Medicine'), ('医院', 'Hospital'), ('大酒店', 'Grand Hotel'), ('酒店', 'Hotel'), ('宾馆', 'Guesthouse'), ('购物中心', 'Shopping Centre'), ('商务中心', 'Business Centre'), ('商务大厦', 'Business Tower'),
       ('国际大厦', 'International Tower'), ('大厦', 'Tower'), ('广场', 'Plaza'), ('小区', 'Estate'), ('花园', 'Garden'), ('家园', 'Homes'), ('公寓', 'Apartments'), ('社区', 'Community'), ('公园', 'Park'), ('体育馆', 'Gymnasium'), ('图书馆', 'Library'), ('博物馆', 'Museum'), ('美术馆', 'Art Museum'),
       ('教学楼', 'Teaching Building'), ('办公楼', 'Office Building'), ('综合楼', 'Main Building'), ('实验楼', 'Laboratory Building'), ('宿舍楼', 'Dormitory'), ('宿舍', 'Dormitory'), ('餐厅', 'Canteen'), ('食堂', 'Canteen'), ('超市', 'Supermarket'), ('市场', 'Market'), ('银行', 'Bank'), ('派出所', 'Police Station'),
       ('火车站', 'Railway Station'), ('汽车站', 'Bus Station'), ('加油站', 'Petrol Station'), ('有限公司', 'Co. Ltd'), ('公司', 'Company'), ('中心', 'Centre'), ('教堂', 'Church'), ('大桥', 'Bridge'), ('立交桥', 'Interchange'), ('桥', 'Bridge'),
       ('高速公路', 'Expressway'), ('高速', 'Expressway'), ('快速路', 'Expressway'), ('大街', 'Street'), ('大道', 'Avenue'), ('街', 'Street'), ('路', 'Road'), ('巷', 'Lane'), ('胡同', 'Lane'), ('线', 'Line'), ('村', 'Village'), ('楼', 'Building'), ('厂', 'Works'), ('庙', 'Temple'), ('寺', 'Temple')]
DIR = {'东': 'East', '西': 'West', '南': 'South', '北': 'North', '中': 'Middle', '东南': 'South-east', '西南': 'South-west', '东北': 'North-east', '西北': 'North-west'}
WORD = {'第一': 'No. 1 ', '第二': 'No. 2 ', '第三': 'No. 3 ', '第四': 'No. 4 ', '第五': 'No. 5 ', '人民': "People's ", '潍坊市': 'Weifang ', '潍坊': 'Weifang ', '山东省': 'Shandong ', '山东': 'Shandong ', '国际': 'International ', '中国': 'China '}


FULL = {'火车站': 'Railway Station', '人民公园': "People's Park", '泰华城': 'Taihua City', '汽车站': 'Bus Station'}


def latin(n):
    n = re.sub(r'[（(].*?[)）]', '', n).strip()
    m = re.match(r'^(.{2,}?[街路道])(.{2,}?[街路道])(路口|交叉口)([东西南北]?)$', n)
    if m: return f'{latin(m[1])} and {latin(m[2])}' + (f', {DIR[m[4]].lower()} side' if m[4] else '')
    if n in FULL: return FULL[n]
    end = ''; base = n
    for k, v in END:
        if n.endswith(k) and len(n) > len(k): base, end = n[:-len(k)], v; break
    d = ''
    if end in ('Street', 'Road', 'Avenue', 'Lane', 'Expressway', 'Bridge'):
        for k in sorted(DIR, key=len, reverse=True):
            if base.endswith(k) and len(base) > len(k) + 0: base, d = base[:-len(k)], DIR[k] + ' '; break
    pre = ''
    for k, v in WORD.items():
        if base.startswith(k) and (len(base) > len(k) or end): pre, base = v, base[len(k):]; break
    parts = re.findall(r'[\u4e00-\u9fff]+|[^\u4e00-\u9fff]+', base); py = ' '.join(''.join(lazy_pinyin(p)).capitalize() if re.match(r'[\u4e00-\u9fff]', p) else p.strip() for p in parts)
    return re.sub(r'\s+', ' ', f'{pre}{py} {d}{end}').strip()


en = {}
for f in ('roads', 'areas', 'buildings', 'extra', 'pois'):
    with open(os.path.join(raw, 'city', f + '.json')) as src:
        items = json.load(src)
    for e in items.get('elements', []) if isinstance(items, dict) else items:
        t = e.get('tags', {}); a, b = t.get('name'), t.get('name:en')
        if a and b and a not in en and not re.search(r'[\u4e00-\u9fff]', b): en[a] = b
with open(os.path.join(out, 'city-street.json')) as f:
    street = json.load(f)
with open(os.path.join(out, 'city-buildings.json')) as f:
    buildings = json.load(f)
names = street[0][1:] + [r[1] for r in street if r[0] == 'biz'] + [b[3] for b in buildings if b[3]]
o = {n: en.get(n) or latin(n) for n in dict.fromkeys(names)}
for n in re.findall(r"zh: '([^']+)'", open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'js', 'places.js')).read()): o[n] = ''.join(lazy_pinyin(n))      # cards already carry an English name
json.dump(o, open(os.path.join(out, 'city-names.json'), 'w'), ensure_ascii=False, separators=(',', ':'))
# English translations such as "Shengli East Street" also need a full pinyin search key.
py = {n: ''.join(lazy_pinyin(n)) for n in o}
with open(os.path.join(out, 'city-pinyin.json'), 'w') as f:
    json.dump({n: v for n, v in py.items() if v.lower() != o[n].lower()}, f,
              ensure_ascii=False, separators=(',', ':'))
print(len(o), 'names,', sum(n in en for n in o), 'from the map', os.path.getsize(os.path.join(out, 'city-names.json')) // 1024, 'KB')
print(list(o.items())[:9], list(o.items())[300:330])
p = os.path.join(out, 'meta.json'); meta = json.load(open(p))      # last step of a rebuild: file sizes drive the loading bar
meta['bytes'] = {f[:-5]: os.path.getsize(os.path.join(out, f)) for f in sorted(os.listdir(out)) if f.endswith('.json') and f != 'meta.json'}
json.dump(meta, open(p, 'w'))

pack(out)
