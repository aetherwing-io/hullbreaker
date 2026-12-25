# Draws the game's lettering and saves it as three small fonts next door.
#   python3 art/ui/src/type.py            writes hull-heavy, hull-breath, hull-plate .woff
#   python3 art/ui/src/type.py proof.png  also draws a specimen
# Heavy is cut from slabs with a saw: 45 degree corners, slit counters.
# Breath and Plate share one skeleton: Breath is wide and almost not there (the
# titan), Plate is what a stamping machine makes (labels, numbers, keys).
import sys, os
from math import sin, cos, pi, hypot, atan2, tan
from shapely.geometry import Polygon, LineString, MultiPolygon, Point
from shapely.ops import unary_union
from shapely import affinity
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.feaLib.builder import addOpenTypeFeaturesFromString

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, '..')
H = 700

# ---------------------------------------------------------------- Heavy
S, B, b, W, C = 232, 172, 156, 760, 118
gap = (H - 3 * b) / 2

def P(*p): return Polygon(p)
def R(x0, y0, x1, y1, tl=0, tr=0, br=0, bl=0):
    q = []
    q += [(x0, y0 + bl), (x0 + bl, y0)] if bl else [(x0, y0)]
    q += [(x1 - br, y0), (x1, y0 + br)] if br else [(x1, y0)]
    q += [(x1, y1 - tr), (x1 - tr, y1)] if tr else [(x1, y1)]
    q += [(x0 + tl, y1), (x0, y1 - tl)] if tl else [(x0, y1)]
    return Polygon(q)
def U(*g): return unary_union(g)
def cut(g, *k): return g.difference(unary_union(k))

def heavy():
    w, e = W, W * .87
    k = 46                                   # inner corner cut
    g = {}
    g['A'] = cut(P((0, 0), (0, 420), (250, H), (w - 250, H), (w, 420), (w, 0)), R(S, -1, w - S, 168),
                 P((S, 168 + 148), (w - S, 168 + 148), (w - S, 448), (w - S - 72, H - B), (S + 72, H - B), (S, 448)))
    waist = lambda x, y, d=62: P((x + 1, y + d), (x - d, y), (x + 1, y - d))
    g['B'] = cut(R(0, 0, w, H, 0, C, C, 0), R(S, b, w - S, b + gap, 0, k, k, 0), R(S, 2 * b + gap, w - S, H - b, 0, k, k, 0), waist(w, H / 2))
    g['C'] = cut(R(0, 0, w, H, C, C, C, C), R(S, B, w - S, H - B, k, k, k, k), R(w - S - 1, 262, w + 1, 438))
    g['D'] = cut(R(0, 0, w, H, 0, 168, 168, 0), R(S, B, w - S, H - B, 0, 78, 78, 0))
    g['E'] = cut(R(0, 0, e, H), R(S, b, e + 1, b + gap), R(S, 2 * b + gap, e + 1, H - b), R(e - 58, b, e + 1, H - b))
    g['F'] = cut(R(0, 0, e, H), R(S, -1, e + 1, 232), R(S, 232 + b, e + 1, H - b), R(e - 58, 200, e + 1, H - b))
    g['G'] = cut(R(0, 0, w, H, C, C, 0, C), R(S, B, w - S, H - B, k, k, 0, k), R(w - S - 1, 396, w + 1, 474))
    g['G'] = U(g['G'], R(w * .52, 250, w, 396))
    g['H'] = cut(R(0, 0, w, H), R(S, -1, w - S, 268), R(S, 268 + 164, w - S, H + 1))
    g['I'] = R(0, 0, S + 8, H)
    g['J'] = cut(R(0, 0, w * .94, H, 0, 0, C, C), R(S, B, w * .94 - S, H + 1, 0, 0, k, k), R(-1, 276, S + 1, H + 1))
    g['K'] = U(R(0, 0, S, H), P((S - 1, 244), (S - 1, 372), (w - 292, H), (w + 22, H), (w * .655, 372), (w + 34, 0), (w - 282, 0), (S + 128, 244)))
    g['L'] = U(R(0, 0, S, H), R(0, 0, e - 12, B))
    m = w * 1.2
    g['M'] = cut(R(0, 0, m, H), P((S, -1), (S, 420), (m / 2 - 62, 118), (m / 2 - 62, -1)), P((m - S, -1), (m - S, 420), (m / 2 + 62, 118), (m / 2 + 62, -1)), P((S + 34, H + 1), (m / 2, 342), (m - S - 34, H + 1)))
    g['N'] = cut(R(0, 0, w, H), P((S, -1), (S, 372), (w - S - 40, -1)), P((w - S, H + 1), (w - S, 328), (S + 40, H + 1)))
    g['O'] = cut(R(0, 0, w, H, C, C, C, C), R(S, B, w - S, H - B, k, k, k, k))
    g['P'] = cut(R(0, 0, w, H, 0, C, 0, 0), R(S, 224 + 150, w - S, H - b, 0, k, k, 0), R(S, -1, w + 1, 224), P((w + 1, 224), (w + 1, 224 + C), (w - C - 1, 223)))
    g['Q'] = U(g['O'], P((w * .5, 210), (w * .5 + 150, 210), (w + 30, -84), (w - 190, -84)))
    g['R'] = U(R(0, 0, S, H), cut(R(0, 262, w, H, 0, C, 0, 0), R(S, 262 + 140, w - S, H - b, 0, k, k, 0), P((w + 1, 261), (w + 1, 400), (w - 80, 320), (w - 80, 261))), P((S + 74, 263), (w - 80, 263), (w - 80, 320), (w + 28, 0), (w - S - 62, 0)))
    g['S'] = cut(R(0, 0, w, H, C, C, C, C), R(S, 2 * b + gap, w - S, H - b, k, 0, 0, 0), R(S, b, w - S, b + gap, 0, 0, k, 0), R(w - S - 1, 2 * b + gap, w + 1, 2 * b + gap + 66), R(-1, b + gap - 66, S + 1, b + gap))
    g['S'] = cut(g['S'], P((-1, 2 * b + gap - 92), (-1, b + gap - 66), (92, b + gap - 66)), P((w + 1, b + gap + 92), (w + 1, 2 * b + gap + 66), (w - 92, 2 * b + gap + 66)))
    g['T'] = U(R(0, H - B, w * .95, H), R(w * .475 - S / 2, 0, w * .475 + S / 2, H))
    g['U'] = cut(R(0, 0, w, H, 0, 0, C, C), R(S, B, w - S, H + 1, 0, 0, k, k))
    g['V'] = cut(P((0, H), (0, 330), (w / 2 - 128, 0), (w / 2 + 128, 0), (w, 330), (w, H)), P((S, H + 1), (S, 356), (w / 2, 196), (w - S, 356), (w - S, H + 1)))
    g['W'] = affinity.rotate(g['M'], 180, origin=(m / 2, H / 2))
    g['X'] = P((0, 0), (302, 0), (w / 2, 158), (w - 302, 0), (w, 0), (w - 212, H / 2), (w, H), (w - 302, H), (w / 2, H - 158), (302, H), (0, H), (212, H / 2))
    g['Y'] = P((0, H), (296, H), (w / 2, 470), (w - 296, H), (w, H), (w / 2 + S / 2, 296), (w / 2 + S / 2, 0), (w / 2 - S / 2, 0), (w / 2 - S / 2, 296))
    g['Z'] = P((0, 0), (e + 20, 0), (e + 20, B), (356, B), (e + 20, 468), (e + 20, H), (0, H), (0, H - B), (324, H - B), (0, 232))
    n = w * .9
    d = {}
    d['zero'] = cut(R(0, 0, n, H, C, C, C, C), R(S, B, n - S, H - B, k, k, k, k))
    d['one'] = P((90, 0), (90 + S, 0), (90 + S, H), (120, H), (-10, 520), (-10, 420), (90, 420))
    d['two'] = cut(R(0, 0, n, H, C, C, 0, 0), R(-1, 2 * b + gap, n - S, H - b - 0, 0, k, 0, 0), R(S, b, n + 1, b + gap, k, 0, 0, 0))
    d['two'] = cut(U(d['two'], R(0, 2 * b + gap + 60, S, H - b)), P((-1, b + gap + b + 1), (-1, b + gap + b - 96), (96, b + gap + b + 1)), P((n + 1, b + gap - 1), (n + 1, b + gap + 96), (n - 96, b + gap - 1)))
    d['three'] = cut(R(0, 0, n, H, C, C, C, C), R(-1, b, n - S, b + gap, 0, k, k, 0), R(-1, 2 * b + gap, n - S, H - b, 0, k, k, 0), R(-1, b, 130, H - b), waist(n, H / 2))
    d['three'] = U(d['three'], R(0, H - b - 50, S, H - b), R(0, b, S, b + 50))
    d['four'] = cut(P((0, 116), (0, 330), (270, H), (n - 56, H), (n - 56, 116 + 158), (n + 10, 116 + 158), (n + 10, 116), (n - 56, 116), (n - 56, 0), (n - 56 - S, 0), (n - 56 - S, 116)), P((198, 274), (n - 56 - S, 274), (n - 56 - S, 540)))
    d['five'] = cut(R(0, 0, n, H, 0, 0, C, C), R(S, 2 * b + gap, n + 1, H - b), R(-1, b, n - S, b + gap, 0, k, k, 0), P((n + 1, 2 * b + gap + 1), (n + 1, 2 * b + gap - C), (n - C, 2 * b + gap + 1)))
    d['five'] = U(d['five'], R(0, b, S, b + gap - 62))
    d['six'] = cut(R(0, 0, n, H, C, C, C, C), R(S, b, n - S, b + gap, k * .7, k * .7, k * .7, k * .7), R(S, 2 * b + gap, n + 1, H - b), P((n + 1, 2 * b + gap + 1), (n + 1, 2 * b + gap - 90), (n - 90, 2 * b + gap + 1)))
    d['six'] = U(d['six'], R(n - S, H - b - 50, n, H - b))
    d['seven'] = P((0, H), (n, H), (n, 468), (S + 170, 0), (106, 0), (n - S - 44, H - B), (0, H - B))
    d['eight'] = cut(R(0, 0, n, H, C, C, C, C), R(S, b, n - S, b + gap, 30, 30, 30, 30), R(S, 2 * b + gap, n - S, H - b, 30, 30, 30, 30), waist(n, H / 2, 46), P((-1, H / 2 + 46), (46, H / 2), (-1, H / 2 - 46)))
    d['nine'] = affinity.rotate(d['six'], 180, origin=(n / 2, H / 2))
    q = 190
    d['period'] = R(0, 0, q, q - 10)
    d['comma'] = P((0, 180), (190, 180), (190, 20), (90, -120), (-10, -120), (40, 0), (0, 0))
    d['hyphen'] = R(0, 262, 330, 262 + 150)
    d['colon'] = U(R(0, 60, q, 240), R(0, 420, q, 600))
    d['question'] = U(cut(R(0, 250, n, H, C, C, 0, 0), R(S, 420, n - S, H - B, 0, k, 0, 0), R(-1, 249, n * .5 - S / 2, 520), R(n * .5 + S / 2, 249, n + 1, 322), P((n + 1, 321), (n + 1, 322 + C), (n - C, 321))), R(n * .5 - S / 2, 0, n * .5 + S / 2, 180))
    d['slash'] = P((0, -40), (190, -40), (470, H + 40), (280, H + 40))
    d['quotesingle'] = P((0, H), (190, H), (150, 420), (40, 420))
    d['plus'] = U(R(0, 268, 500, 268 + 164), R(168, 100, 332, 600))
    d['multiply'] = P((0, 170), (120, 50), (275, 205), (430, 50), (550, 170), (395, 325), (550, 480), (430, 600), (275, 445), (120, 600), (0, 480), (155, 325))
    d['percent'] = U(cut(R(0, 380, 330, H, 60, 60, 60, 60), R(120, 480, 210, 600)), cut(R(430, 0, 760, 320, 60, 60, 60, 60), R(550, 100, 640, 220)), P((90, 0), (230, 0), (670, H), (530, H)))
    g.update(d)
    return {n: (relief(s) if len(n) == 1 or n in NUM else s, 30) for n, s in g.items()}

# An end mill cannot cut a square inside corner, so it overshoots a little. That
# bite in every inner corner is what makes these letters look machined.
def relief(s, r=17):
    bites = []
    for p in polys(s):
        for ring, sign in [(p.exterior, 1)] + [(q, 1) for q in p.interiors]:
            c = list(ring.coords)[:-1]; n = len(c)
            for i in range(n):
                a, o, d = c[i - 1], c[i], c[(i + 1) % n]
                u, v = (a[0] - o[0], a[1] - o[1]), (d[0] - o[0], d[1] - o[1]); lu, lv = hypot(*u), hypot(*v)
                if lu < 50 or lv < 50 or abs(u[0] * v[0] + u[1] * v[1]) / (lu * lv) > .2: continue
                m = (u[0] / lu + v[0] / lv, u[1] / lu + v[1] / lv); q = Point(o[0] + m[0] * 30, o[1] + m[1] * 30)
                if s.contains(q): continue       # an outside corner
                bites.append(Point(o[0] + m[0] * r * .35, o[1] + m[1] * r * .35).buffer(r, 5))
    return cut(s, *bites) if bites else s
NUM = 'zero one two three four five six seven eight nine'.split()

# ---------------------------------------------------------------- Skeleton faces
def bend(pts, closed=False, n=14, sq=1.0):
    """Polyline whose corners (x, y, r) are rounded. sq > 1 squares them off."""
    out, N = [], len(pts)
    for i, q in enumerate(pts):
        r = q[2] if len(q) > 2 else 0
        if not r or (not closed and i in (0, N - 1)): out.append((q[0], q[1])); continue
        a, c = pts[(i - 1) % N], pts[(i + 1) % N]
        ua = (a[0] - q[0], a[1] - q[1]); uc = (c[0] - q[0], c[1] - q[1])
        la, lc = hypot(*ua), hypot(*uc); ua = (ua[0] / la, ua[1] / la); uc = (uc[0] / lc, uc[1] / lc)
        ra = min(r, la * (1 if not closed and i == 1 else .5 if len(a) > 2 else 1)); rc = min(r, lc * (1 if not closed and i == N - 2 else .5 if len(c) > 2 else 1))
        rr = min(ra, rc); f = .5523 * sq
        p0, p3 = (q[0] + ua[0] * rr, q[1] + ua[1] * rr), (q[0] + uc[0] * rr, q[1] + uc[1] * rr)
        p1, p2 = (p0[0] - ua[0] * rr * f, p0[1] - ua[1] * rr * f), (p3[0] - uc[0] * rr * f, p3[1] - uc[1] * rr * f)
        for k in range(n + 1):
            t = k / n; m = 1 - t
            out.append(tuple(m ** 3 * p0[j] + 3 * m * m * t * p1[j] + 3 * m * t * t * p2[j] + t ** 3 * p3[j] for j in (0, 1)))
    return out

def skeleton(w, t, r, wide):
    """w: centreline width of O. t: stroke. r: bowl radius. wide: 1 for the titan, 0 for plates."""
    y0, y1, m = t / 2, H - t / 2, H * .5
    hi = lambda k: y0 + (y1 - y0) * k
    L = lambda *p, c=False, cap='flat': ('line', p, c, cap)
    e, s, n = w * .84, w * .9, w * (.8 if wide else .96)
    X = w * (.52 if wide else .84)
    rr = min(r, (y1 - y0) / 4)              # radius for half-height bowls
    ap = t * .5
    g = {
        'A': (w, [L((0, 0), (w / 2 - ap * .5, H), (w / 2 + ap * .5, H), (w, 0)), L((w * .2, hi(.27)), (w * .8, hi(.27)))]) if wide else (w, [L((0, 0), (0, y1, r), (w, y1, r), (w, 0)), L((0, hi(.42)), (w, hi(.42)))]),
        'B': (s, [L((0, 0), (0, y1), (s * .94, y1, rr), (s * .94, m, rr), (0, m)), L((0, m), (s, m, rr), (s, y0, rr), (0, y0), (0, H * .3))]),
        'C': (s, [L((s, hi(.7)), (s, y1, r), (0, y1, r), (0, y0, r), (s, y0, r), (s, hi(.3)))]),
        'D': (s, [L((0, y0), (0, y1), (s, y1, r), (s, y0, r), c=True)]),
        'E': (e, [L((e, y1), (0, y1), (0, y0), (e, y0)), L((0, m), (e * .88, m))]),
        'F': (e, [L((e, y1), (0, y1), (0, 0)), L((0, hi(.48)), (e * .86, hi(.48)))]),
        'G': (s, [L((s, hi(.72)), (s, y1, r), (0, y1, r), (0, y0, r), (s, y0, r), (s, hi(.46)), (s * .54, hi(.46)))]),
        'H': (s, [L((0, 0), (0, H)), L((s, 0), (s, H)), L((0, m), (s, m))]),
        'I': (0, [L((0, 0), (0, H))]),
        'J': (e, [L((e, H), (e, y0, r), (0, y0, r), (0, hi(.3)))]),
        'K': (s, [L((0, 0), (0, H)), L((s, H), (0, hi(.36))), L((s * .33, hi(.36 + .64 * .33) + t * .1), (s + t * .1, 0))]),
        'L': (e * .95, [L((0, H), (0, y0), (e * .95, y0))]),
        'M': (w * 1.12, [L((0, 0), (0, H - t * .02), (w * .56, hi(.22 if wide else .3)), (w * 1.12, H - t * .02), (w * 1.12, 0))]),
        'N': (s, [L((0, 0), (0, H - t * .02), (s, t * .02), (s, H))]),
        'O': (w, [L((0, y0, r), (0, y1, r), (w, y1, r), (w, y0, r), c=True)]),
        'P': (s, [L((0, 0), (0, y1), (s, y1, rr * 1.1), (s, hi(.42), rr * 1.1), (0, hi(.42)))]),
        'Q': (w, [L((0, y0, r), (0, y1, r), (w, y1, r), (w, y0, r), c=True), L((w * .62, hi(.24)), (w + t * .2, -t * .3))]),
        'R': (s, [L((0, 0), (0, y1), (s, y1, rr * 1.05), (s, hi(.45), rr * 1.05), (0, hi(.45))), L((s * .56, hi(.45)), (s + t * .1, 0))]),
        'S': (s, [L((s, hi(.76)), (s, y1, rr), (0, y1, rr), (0, m, rr), (s, m, rr), (s, y0, rr), (0, y0, rr), (0, hi(.24)))]),
        'T': (e * 1.08, [L((-t * .3, y1), (e * 1.08 + t * .3, y1)), L((e * .54, 0), (e * .54, H))]),
        'U': (s, [L((0, H), (0, y0, r), (s, y0, r), (s, H))]),
        'V': (w * .98, [L((0, H), (w * .49 - ap * .4, 0), (w * .49 + ap * .4, 0), (w * .98, H))]),
        'W': (w * 1.5, [L((0, H), (w * .36, 0 + t * .02), (w * .75, H * .82), (w * 1.14, 0 + t * .02), (w * 1.5, H))]),
        'X': (s, [L((0, 0), (s, H)), L((0, H), (s, 0))]),
        'Y': (w * .94, [L((0, H), (w * .47, hi(.42)), (w * .94, H)), L((w * .47, 0), (w * .47, hi(.46)))]),
        'Z': (e, [L((0, y1), (e, y1), (0, y0), (e, y0))]),
        'zero': (n, [L((0, y0, r), (0, y1, r), (n, y1, r), (n, y0, r), c=True)]),
        'one': (n * .46, [L((0, hi(.74)), (n * .46, y1 - t * .1), (n * .46, 0))]),
        'two': (n, [L((0, hi(.74)), (0, y1, rr), (n, y1, rr), (n, hi(.56), rr * .8), (0, hi(.2), rr * .3), (0, y0), (n, y0))]),
        'three': (n, [L((0, hi(.76)), (0, y1, rr), (n, y1, rr), (n, m, rr), (n * .3, m)), L((n * .3, m), (n, m, rr), (n, y0, rr), (0, y0, rr), (0, hi(.24)))]),
        'four': (n, [L((n * .74, 0), (n * .74, H), (0, hi(.3)), (0, hi(.24)), (n + t * .2, hi(.24)))]),
        'five': (n, [L((n * .94, y1), (0, y1), (0, hi(.56)), (n, hi(.56), rr), (n, y0, rr), (0, y0, rr), (0, hi(.2)))]),
        'six': (n, [L((n, hi(.78)), (n, y1, rr), (0, y1, r), (0, y0, r), (n, y0, rr), (n, hi(.54), rr), (0, hi(.54)))]),
        'seven': (n, [L((0, y1), (n, y1), (n, hi(.86)), (n * .3, 0))]),
        'eight': (n, [L((0, m, rr), (0, y1, rr), (n, y1, rr), (n, m, rr), c=True), L((0, y0, rr), (0, m, rr), (n, m, rr), (n, y0, rr), c=True)]),
        'nine': (n, [L((0, hi(.22)), (0, y0, rr), (n, y0, r), (n, y1, r), (0, y1, rr), (0, hi(.46), rr), (n, hi(.46)))]),
        'period': (0, [L((0, 0), (0, t), cap='dot')]),
        'comma': (0, [L((0, t), (0, 0), (-t * .6, -max(t * .9, 80)))]),
        'colon': (0, [L((0, hi(.12)), (0, hi(.12) + max(t * 1.05, 56))), L((0, hi(.6)), (0, hi(.6) + max(t * 1.05, 56)))]),
        'hyphen': (w * .42, [L((0, m), (w * .42, m))]),
        'endash': (w * .8, [L((0, m), (w * .8, m))]),
        'slash': (w * .5, [L((0, -60), (w * .5, H + 60))]),
        'quotesingle': (0, [L((0, H), (0, H * .72))]),
        'question': (n, [L((0, hi(.72)), (0, y1, rr), (n, y1, rr), (n, hi(.5), rr), (n / 2, hi(.5), rr * .6), (n / 2, hi(.28))), L((n / 2, 0), (n / 2, max(t * 1.1, 60)))]),
        'plus': (w * .72, [L((0, m), (w * .72, m)), L((w * .36, m - w * .36), (w * .36, m + w * .36))]),
        'multiply': (X, [L((0, m - 40 - X / 2), (X, m - 40 + X / 2)), L((0, m - 40 + X / 2), (X, m - 40 - X / 2))]),
        'percent': (w * 1.3, [L((0, hi(.62), 60), (0, y1, 60), (w * .44, y1, 60), (w * .44, hi(.62), 60), c=True), L((w * .86, y0, 60), (w * .86, hi(.38), 60), (w * 1.3, hi(.38), 60), (w * 1.3, y0, 60), c=True), L((w * .3, 0), (w, H))]),
        'arrowleft': (w, [L((w, m), (t * .4, m)), L((w * .42, m + w * .42), (0, m), (w * .42, m - w * .42))]),
        'arrowright': (w, [L((0, m), (w - t * .4, m)), L((w * .58, m + w * .42), (w, m), (w * .58, m - w * .42))]),
        'arrowup': (w * .84, [L((w * .42, m - w * .5), (w * .42, m + w * .5 - t * .4)), L((0, m + w * .08), (w * .42, m + w * .5), (w * .84, m + w * .08))]),
        'arrowdown': (w * .84, [L((w * .42, m + w * .5), (w * .42, m - w * .5 + t * .4)), L((0, m - w * .08), (w * .42, m - w * .5), (w * .84, m - w * .08))]),
    }
    side = w * .115 + 14 if wide else t * .62
    out = {}
    for name, (_, parts) in g.items():
        shapes = []
        for _, pts, closed, cap in parts:
            q = bend(pts, closed, sq=1.12 if wide else 1.05)
            if closed: q = q + q[:2]
            shapes.append(R(-t * .8, 0, t * .8, t * 1.6) if cap == 'dot' else LineString(q).buffer(t / 2, cap_style='flat', join_style='mitre', mitre_limit=2.2 if name not in 'NMWVA' else 6))
        s = unary_union(shapes)
        if name in 'NMWVA': s = s.intersection(R(-999, 0, 3000, H))
        out[name] = (s, side + t / 2 * 0)
    return out

# ---------------------------------------------------------------- Files
CMAP = {'period': '.', 'comma': ',', 'colon': ':', 'hyphen': '-', 'endash': '\u2013', 'slash': '/', 'quotesingle': "'\u2019", 'question': '?', 'plus': '+', 'multiply': '\u00d7', 'percent': '%',
        'arrowleft': '\u2190', 'arrowright': '\u2192', 'arrowup': '\u2191', 'arrowdown': '\u2193', **dict(zip('zero one two three four five six seven eight nine'.split(), '0123456789'))}

def polys(s): return [p for p in (s.geoms if isinstance(s, MultiPolygon) else [s]) if p.area > 1]

def build(name, glyphs, space, kern, tight=.5):
    order, cmap, metrics, table = ['.notdef', 'space'], {32: 'space'}, {'.notdef': (600, 0), 'space': (space, 0)}, {}
    empty = TTGlyphPen(None).glyph(); table['.notdef'] = table['space'] = empty
    for n, (s, side) in glyphs.items():
        s = s.simplify(tight); x0, _, x1, _ = s.bounds
        s = affinity.translate(s, side - x0, 0)
        pen = TTGlyphPen(None)
        for p in polys(s):
            for ring, cw in [(p.exterior, True)] + [(q, False) for q in p.interiors]:
                c = [(round(x), round(y)) for x, y in ring.coords][:-1]
                c = [q for i, q in enumerate(c) if q != c[i - 1]]
                if len(c) < 3: continue
                area = sum(c[i - 1][0] * c[i][1] - c[i][0] * c[i - 1][1] for i in range(len(c)))
                if (area < 0) != cw: c.reverse()
                pen.moveTo(c[0]); [pen.lineTo(q) for q in c[1:]]; pen.closePath()
        order.append(n); table[n] = pen.glyph(); metrics[n] = (round(x1 - x0 + side * 2), round(side))
        for ch in CMAP.get(n, n + n.lower()): cmap[ord(ch)] = n
    fb = FontBuilder(1000, isTTF=True)
    fb.setupGlyphOrder(order); fb.setupCharacterMap(cmap); fb.setupGlyf(table)
    fb.setupHorizontalMetrics({n: (metrics[n][0], table[n].xMin if hasattr(table[n], 'xMin') and table[n].numberOfContours else 0) for n in order})
    fb.setupHorizontalHeader(ascent=800, descent=-200); fb.setupNameTable({'familyName': name, 'styleName': 'Regular'})
    fb.setupOS2(sTypoAscender=800, sTypoDescender=-200, usWinAscent=900, usWinDescent=250, sCapHeight=H, sxHeight=H); fb.setupPost()
    if kern: addOpenTypeFeaturesFromString(fb.font, 'feature kern {\n' + '\n'.join(f'pos {a} {b} {v};' for (a, b), v in kern.items()) + '\n} kern;')
    fb.font.flavor = 'woff'
    f = os.path.join(OUT, name.lower().replace(' ', '-') + '.woff'); fb.save(f); print(f, os.path.getsize(f))

def pairs(txt, k): return {(a, b): round(v * k) for q in txt.split() for a, b, v in [(q[0], q[1], float(q[2:]))]}
WIDE = 'AV-150 VA-150 AT-130 TA-130 AY-130 YA-130 AW-110 WA-110 LT-150 LV-140 LY-150 PA-120 FA-100 TO-30 OT-30 VO-40 OV-40 YO-60 OY-60 KO-30 RT-20 RV-30 RY-30 AO-20 OA-20 LO-20 TS-20 TC-30 TE-10 EV-20 IA-20 AI-20 DA-40 AD-10 AN-20 NA-20 MA-20 AM-20 HA-20 AH-20 WE-20 AR-20 RA-30 EA-20 AL-20 AS-20 SA-20 AG-20 GA-20 TI-10 TH-10 AC-30 CA-30 AK-20 KA-30 AB-20 BA-20 AE-20 EY-20 OW-20 WO-20'
HEAVY = 'LT-90 LY-80 TA-60 AT-60 AV-60 VA-60 PA-34 FA-56 YA-70 AY-70 KE-10 RT-20 RY-20 TO-20 CH-8 LV-60'

if __name__ == '__main__':
    faces = {'Hull Heavy': (heavy(), 300, pairs(HEAVY, 1)), 'Hull Breath': (skeleton(800, 23, 330, 1), 620, pairs(WIDE, 1)), 'Hull Plate': (skeleton(300, 92, 112, 0), 270, pairs('LT-50 AT-20 TA-30 LY-50 PA-30 FA-30 TO-10', 1))}
    for n, (g, sp, k) in faces.items(): build(n, g, sp, k)
