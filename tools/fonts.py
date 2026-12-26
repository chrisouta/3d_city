"""Make the web fonts in fonts/: the three open typefaces cut down to the characters the site shows.

  python3 tools/fonts.py SRC      (needs fonttools and brotli)

SRC holds NotoSerifSC[wght].ttf, MaShanZheng-Regular.ttf and AlegreyaSans-{Regular,Medium,Bold}.ttf from https://github.com/google/fonts
(all under the SIL Open Font License, see fonts/OFL.txt). Run it again after adding names or signs with new characters; a character that is
missing falls back to the visitor's own font.
"""
import glob, os, re, sys
from fontTools.ttLib import TTFont
from fontTools import subset
from fontTools.varLib import instancer

ROOT, SRC = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'), sys.argv[1]
def chars(*globs):
    out = {chr(i) for i in range(32, 127)}
    for g in globs:
        for f in glob.glob(os.path.join(ROOT, g)): out |= set(re.sub(r'\\u([0-9a-fA-F]{4})', lambda m: chr(int(m[1], 16)), open(f, encoding='utf8').read()))
    return {c for c in out if ord(c) > 31}
def cut(font, out, cs):
    o = subset.Options(); o.layout_features = ['kern', 'liga', 'locl', 'ccmp', 'mark', 'tnum', 'lnum', 'pnum']; o.hinting = False; o.desubroutinize = True; o.name_IDs = [0, 1, 2, 3, 4, 5, 6, 13, 14]
    s = subset.Subsetter(o); s.populate(unicodes=[ord(c) for c in cs]); s.subset(font); font.flavor = 'woff2'; p = os.path.join(ROOT, 'fonts', out); font.save(p); print(out, len(cs), 'characters', os.path.getsize(p) // 1024, 'KB')

os.makedirs(os.path.join(ROOT, 'fonts'), exist_ok=True); every = chars('index.html', 'js/*.js', 'data/*.json')
for w in (600, 900): cut(instancer.instantiateVariableFont(TTFont(os.path.join(SRC, 'NotoSerifSC[wght].ttf')), {'wght': w}), 'noto-serif-sc-%d.woff2' % w, every)
cut(TTFont(os.path.join(SRC, 'MaShanZheng-Regular.ttf')), 'ma-shan-zheng.woff2', chars('index.html', 'js/main.js'))
latin = {chr(i) for i in range(32, 0x180)} | {c for c in every if ord(c) < 0x2e80}
for n, w in (('Regular', 400), ('Medium', 500), ('Bold', 700)): cut(TTFont(os.path.join(SRC, 'AlegreyaSans-%s.ttf' % n)), 'alegreya-sans-%d.woff2' % w, latin)
