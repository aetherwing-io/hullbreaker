# The mark: two slabs of type, justified, with a fracture running through both.
#   python3 art/ui/src/logo.py   writes art/ui/logo.svg, and the copy inside index.html
# (inline so the name is on screen before anything else has loaded)
import os, random, re
from math import hypot
from shapely.geometry import Polygon, LineString, MultiPolygon
from shapely.ops import unary_union, split
from shapely import affinity
from type import heavy, polys, HERE

def word(txt, side, kern={}):
    g, x, out = heavy(), 0, []
    for i, ch in enumerate(txt):
        s, _ = g[ch]; x0, _, x1, _ = s.bounds
        out.append(affinity.translate(s, x - x0, 0)); x += x1 - x0 + side + kern.get(txt[i:i + 2], 0)
    return unary_union(out)

def fit(s, w):
    x0, y0, x1, y1 = s.bounds; k = w / (x1 - x0)
    return affinity.scale(affinity.translate(s, -x0, -y0), k, k, origin=(0, 0)), k

W, GAP = 5200, 96
top, k = fit(word('HULL', 52), W)
bot, _ = fit(word('BREAKER', 46, {'EA': -22, 'AK': -10, 'RE': -14}), W)
hb = bot.bounds[3]; top = affinity.translate(top, 0, hb + GAP); HT = top.bounds[3]
mark = affinity.scale(unary_union([top, bot]), 1, -1, origin=(0, HT / 2))      # y down from here on

# The fracture: down the last L, across the seam, out through the K.
line = [(4560, -60), (4505, 170), (4600, 330), (4478, 520), (4540, 690), (4330, 905), (4395, 1010), (4180, 1150), (4040, 1330), (3866, 1392), (3744, 1500), (3752, 1650), (3660, 1770), (3580, 1880), (3520, HT + 60)]
wide = [30, 22, 34, 20, 38, 24, 40, 30, 46, 34, 26, 40, 22, 30, 26]
rnd = random.Random(5)
L, Rr = [], []
for (x, y), w in zip(line, wide):
    L.append((x - w * rnd.uniform(.35, .8), y + rnd.uniform(-14, 14))); Rr.append((x + w * rnd.uniform(.35, .8), y + rnd.uniform(-14, 14)))
left = mark.intersection(Polygon(L + [(-500, HT + 60), (-500, -60)]))
right = mark.intersection(Polygon(Rr + [(W + 500, HT + 60), (W + 500, -60)]))
# Hairlines that run off the break and stop.
def hair(pts, w0=13):
    n = len(pts) - 1; a, b = [], []
    for i, (x, y) in enumerate(pts):
        w = w0 * (1 - i / n) + 2.5; a.append((x - w, y - w * .6)); b.append((x + w, y + w * .6))
    return Polygon(a + b[::-1]).buffer(0)
left = left.difference(unary_union([hair([(4478, 520), (4300, 430), (4215, 455), (4120, 380)][:4]), hair([(3866, 1392), (3640, 1440), (3560, 1540), (3400, 1570)], 11), hair([(3660, 1770), (3500, 1730), (3420, 1800)], 10)]))
right = right.difference(unary_union([hair([(4600, 330), (4680, 400), (4700, 520)], 11), hair([(4040, 1330), (4240, 1440), (4290, 1560), (4420, 1600)], 11), hair([(3752, 1650), (3900, 1700), (3960, 1800)], 10)]))
# What fell out.
def shard(x, y, r, n, seed):
    q = random.Random(seed); from math import cos, sin, pi
    return Polygon([(x + cos(i / n * 2 * pi + q.uniform(-.4, .4)) * r * q.uniform(.55, 1.1), y + sin(i / n * 2 * pi + q.uniform(-.4, .4)) * r * q.uniform(.55, 1.1)) for i in range(n)]).convex_hull
shards = [shard(*a) for a in [(4585, 560, 30, 5, 1), (4420, 1075, 40, 5, 2), (4312, 1180, 20, 4, 3), (3830, 1470, 22, 5, 4), (3700, 1640, 13, 4, 5), (3610, 2090, 26, 5, 9), (3700, 2170, 13, 4, 7)]]

foot = HT - (hb + GAP) - 172 * k      # top edge of the L's foot

def d(s):
    out = []
    for p in polys(s):
        if p.area < 300: continue
        for r in [p.exterior, *p.interiors]:
            c = [(round(x), round(y)) for x, y in r.simplify(.6).coords][:-1]
            out.append('M' + 'L'.join(f'{x} {y}' for x, y in c) + 'Z')
    return ''.join(out)

# RIG, to scale: standing on the foot of the last L, aiming up. Drawn 100 tall, feet at 0,0.
RIG = '''<g class="rig" transform="translate(4800 %d) scale(2.5)"><path fill="#54646a" d="M-15 0L-13-18L-9-38L8-38L16-20L24-2L24 0L10 0L4-18L0-24L-2 0Z"/><path fill="#ff8a2a" d="M-16 0L-15-14L-5-14L-3 0ZM11 0L8-13L18-17L26-3L26 0ZM-13-36L-17-62L-9-72L10-72L17-62L12-36ZM-8-74L-10-88L-4-98L8-98L13-90L12-74Z"/><path fill="#7defff" d="M2-90L14-90L13-82L2-82Z"/><path fill="#8fa0a2" d="M-3-64L4-68L46-100L52-92L12-58L2-52Z"/><path fill="#efe6d2" d="M38-98L46-104L55-93L47-87Z"/></g>'''

svg = f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="-40 -40 {W + 200} {round(HT) + 240}" role="img" aria-label="HULLBREAKER"><g fill="#efe6d2" fill-rule="evenodd"><path class="l" d="{d(left)}"/><g class="r"><path d="{d(right)}"/>{RIG % (HT * 0 + foot)}</g><path class="s" d="{''.join(d(s) for s in shards)}"/></g></svg>'''
open(os.path.join(HERE, '..', 'logo.svg'), 'w').write(svg); print(len(svg), 'HT', HT, 'foot', foot)

page = os.path.join(HERE, '..', '..', '..', 'index.html'); t = open(page).read()
open(page, 'w').write(re.sub(r'<!--logo-->.*?<!--/logo-->', lambda _: '<!--logo-->' + svg + '<!--/logo-->', t, flags=re.S))
