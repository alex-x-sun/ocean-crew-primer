"""Deck gear drawn in detail: winches, clutches, cleats, stanchions, wheel, pedestal, anchor and the rest.
Every function adds geometry to a meshkit.Part in boat coordinates (bow +Y, starboard +X, up +Z)."""
import math
import numpy as np
from meshkit import lerp


def rbox(P, c, s, mat, r=0.02, n=12, rot=None):
    """A box with properly rounded edges and corners (a sphere pulled apart into eight octants)."""
    hx, hy, hz = s[0] / 2, s[1] / 2, s[2] / 2
    r = min(r, hx, hy, hz)
    m = max(4, n // 2)
    m += m % 2            # even number of latitude bands, so no ring sits on the equator
    rings = []
    for i in range(m + 1):
        ph = math.pi * (i + (0.0 if 0 < i < m else (0.02 if i == 0 else -0.02))) / m
        if abs(ph - math.pi / 2) < 1e-6:
            continue
        row = []
        for k in range(n):
            a = 2 * math.pi * (k + 0.5) / n
            p = np.array([math.sin(ph) * math.cos(a), math.sin(ph) * math.sin(a), -math.cos(ph)])
            q = np.sign(p) * np.array([hx - r, hy - r, hz - r]) + r * p
            row.append(q)
        rings.append(row)
    V = np.array(rings)
    if rot is not None:
        V = V @ np.array(rot).T
    V = V + np.array(c, float)
    P.grid([list(map(tuple, row)) for row in V], mat, close_v=True, flip=False)
    P.fan([tuple(p) for p in V[0]], mat, flip=True)
    P.fan([tuple(p) for p in V[-1]], mat, flip=False)


def rot_x(a):
    c, s = math.cos(a), math.sin(a)
    return [[1, 0, 0], [0, c, -s], [0, s, c]]


def rot_z(a):
    c, s = math.cos(a), math.sin(a)
    return [[c, -s, 0], [s, c, 0], [0, 0, 1]]


def lathe_mod(P, prof, c, mats, n=36, ribs=None):
    """Lathe about +Z where a profile point may carry ribs: prof = [(r, h, ribbed)]."""
    rings = []
    for (r, h, rb) in prof:
        ring = []
        for k in range(n):
            a = 2 * math.pi * k / n
            rr = r * (1 + (ribs if (rb and k % 2 == 0) else 0.0)) if ribs else r
            ring.append((c[0] + rr * math.cos(a), c[1] + rr * math.sin(a), c[2] + h))
        rings.append(ring)
    P.grid(rings, mats[0], close_v=True, flip=True, mats=lambda i, j: mats[i])


def winch(P, c, R, h=None):
    """A two-speed self-tailing winch. R = drum radius; total height 2.5 R (the top is where the handle goes in)."""
    h = h or R * 2.5
    k = h / 2.5 / R * R        # one "R" of height
    x, y, z = c
    prof = [  # (radius / R, height / R, ribbed)
        (0.001, 0, 0), (1.30, 0, 0), (1.32, .05, 0), (1.30, .10, 0), (1.22, .13, 0),            # base flange
        (1.20, .16, 0), (1.16, .30, 0), (1.05, .42, 0), (1.0, .46, 0),                           # skirt
        (.97, .50, 1), (.86, .75, 1), (.80, 1.0, 1), (.80, 1.2, 1), (.86, 1.42, 1), (.97, 1.6, 1),   # the drum, waisted and ribbed
        (1.04, 1.64, 0), (1.10, 1.68, 0), (1.10, 1.72, 0),                                        # top flange of the drum
        (1.18, 1.74, 0), (1.20, 1.79, 0), (1.10, 1.84, 0), (.78, 1.88, 0),                        # lower jaw
        (.76, 1.93, 0), (1.10, 1.98, 0), (1.20, 2.03, 0), (1.18, 2.09, 0), (1.0, 2.13, 0),        # upper jaw
        (.80, 2.16, 0), (.74, 2.30, 0), (.62, 2.42, 0), (.42, 2.48, 0), (.34, 2.5, 0), (.30, 2.5, 0), (.28, 2.40, 0), (0.001, 2.40, 0)]   # crown and the handle socket
    mats = (['black'] * 4 + ['chrome'] * 4 + ['chrome'] * 6 + ['chrome'] * 3 + ['black'] * 4 + ['alu_dark'] * 5 + ['black'] * 4 + ['chrome'] * 2 + ['black'] * 3)
    lathe_mod(P, [(r * R, hh * k, rb) for (r, hh, rb) in prof], c, mats, n=48, ribs=0.06)
    # the stripper arm: comes off the crown, over the jaws and down between them, pointing aft
    a = math.radians(-100)
    d = np.array([math.cos(a), math.sin(a), 0])
    p0 = np.array(c) + d * .55 * R + (0, 0, 2.42 * k)
    p1 = np.array(c) + d * 1.28 * R + (0, 0, 2.36 * k)
    p2 = np.array(c) + d * 1.34 * R + (0, 0, 2.02 * k)
    p3 = np.array(c) + d * 1.12 * R + (0, 0, 1.9 * k)
    P.tube([p0, p1, p2, p3], .16 * R, 'chrome', n=8, ry=.08 * R)
    return h


def cleat(P, c, L=0.26, along='y'):
    """Horn cleat on two legs with a base plate."""
    x, y, z = c
    d = np.array((0, 1, 0) if along == 'y' else (1, 0, 0), float)
    up = np.array((0, 0, 1.0))
    s = L / .26
    P.box((x, y, z + .004 * s), (.07 * s if along == 'y' else L * .62, L * .62 if along == 'y' else .07 * s, .008 * s), 'steel', bevel=.003)
    for sgn in (-1, 1):
        q = np.array((x, y, z)) + sgn * d * L * .2
        P.cyl(q, q + up * .052 * s, .017 * s, 'steel', n=10, r1=.013 * s)
    path = []
    for u in np.linspace(-1, 1, 13):
        path.append(np.array((x, y, z + (.058 - .012 * u * u + .010 * u ** 4) * s)) + d * u * L / 2)
    # horns taper: three tubes of falling radius reads as a taper
    P.tube(path[3:10], .0175 * s, 'steel', n=10, ry=.014 * s)
    P.tube(path[0:4], .0135 * s, 'steel', n=8, ry=.011 * s); P.tube(path[9:13], .0135 * s, 'steel', n=8, ry=.011 * s)
    for p in (path[0], path[-1]):
        P.sphere(p, .0135 * s, 'steel', n=8, sz=.82)


CLUTCH_COLS = ['red', 'blue', 'green', 'yellow', 'white', 'orange']


def clutch_bank(P, c, n=4, sp=0.075):
    """A bank of rope clutches: each a body, a lever lying forward, a mouth for the line."""
    x, y, z = c
    rbox(P, (x, y, z + .006), (sp * n + .02, .24, .012), 'alu_dark', r=.005, n=8)
    for i in range(n):
        xi = x + (i - (n - 1) / 2) * sp
        rbox(P, (xi, y - .01, z + .04), (sp * .84, .17, .062), 'black', r=.014, n=12)
        rbox(P, (xi, y + .08, z + .033), (sp * .7, .05, .05), 'black', r=.012, n=8)
        R = rot_x(math.radians(7))
        rbox(P, (xi, y + .012, z + .082), (sp * .56, .2, .02), CLUTCH_COLS[i % len(CLUTCH_COLS)], r=.009, n=12, rot=R)
        P.torus((xi, y - .1, z + .034), .013, .005, 'steel', n=12, m=6, plane='xz')
        P.torus((xi, y + .108, z + .034), .013, .005, 'steel', n=12, m=6, plane='xz')


def stanchion(P, p, h=0.62):
    x, y, z = p
    rbox(P, (x, y, z + .006), (.075, .095, .012), 'steel', r=.005, n=8)
    P.cyl((x, y, z + .01), (x, y, z + .075), .019, 'steel', n=12, r1=.0155)
    P.cyl((x, y, z + .07), (x, y, z + h), .0125, 'steel', n=10)
    P.sphere((x, y, z + h), .0165, 'steel', n=10)
    P.torus((x, y, z + h * .5), .0145, .004, 'steel', n=10, m=5, plane='xz')


def wheel(P, c, R, spokes=6):
    """Destroyer wheel: leather-covered rim, tapered spokes, hub with a centre nut, king-spoke mark."""
    P.torus(c, R, .014, 'leather', n=64, m=10, plane='xz')
    for i in range(spokes):
        a = 2 * math.pi * i / spokes + math.pi / 2
        P.cyl((c[0] + .04 * math.cos(a), c[1], c[2] + .04 * math.sin(a)), (c[0] + R * math.cos(a), c[1], c[2] + R * math.sin(a)), .008, 'steel', n=8, caps=False, r1=.006)
    P.lathe([(.001, -.045), (.05, -.045), (.062, -.03), (.062, .03), (.045, .05), (.03, .06), (.03, .075), (.022, .085), (.001, .088)], (c[0], c[1] + 0.0, c[2]), 'steel', n=20, axis='y')
    P.torus((c[0], c[1], c[2] + R), .026, .011, 'white', n=12, m=6, plane='xy')


def pedestal(P, PB, x, y, sole, hub_z, pod=True):
    """Steering pedestal: a moulded column, an instrument pod angled at the helm, the compass on top."""
    # column: oval, flaring at the foot
    rings = []
    for (zz, a, b) in [(sole, .17, .15), (sole + .03, .15, .135), (sole + .12, .115, .105), (sole + .5, .1, .095), (hub_z - .14, .1, .1), (hub_z - .04, .125, .12), (hub_z + .1, .135, .125), (hub_z + .17, .12, .11), (hub_z + .2, .07, .06)]:
        rings.append([(x + a * math.cos(t), y + .11 + b * math.sin(t), zz) for t in np.linspace(0, 2 * math.pi, 20, endpoint=False)])
    P.grid(rings, 'gelcoat', close_v=True, flip=True)
    P.fan(rings[-1], 'gelcoat')
    if pod:
        R = rot_x(math.radians(-18))
        rbox(P, (x, y + .1, hub_z + .3), (.4, .11, .24), 'gelcoat', r=.04, n=14, rot=R)
        rbox(P, (x, y + .05, hub_z + .3), (.32, .012, .17), 'black', r=.004, n=8, rot=R)
        rbox(P, (x, y + .043, hub_z + .3), (.29, .004, .145), 'glass', r=.002, n=8, rot=R)
    # compass: black bowl, clear dome, a lubber line
    cz = hub_z + (.47 if pod else .24)
    PB.lathe([(.001, 0), (.085, 0), (.095, .02), (.095, .05), (.085, .06)], (x, y + .12, cz - .06), 'black', n=20)
    PB.sphere((x, y + .12, cz), .08, 'lens', n=14, sz=.78)
    PB.sphere((x, y + .12, cz - .005), .06, 'black', n=12, sz=.5)
    PB.box((x, y + .12, cz + .01), (.004, .11, .012), 'red')


def anchor_gear(P, ay, bow_z):
    """A plough/delta anchor lying in the bow roller: shank, fluke, roll bar."""
    cr = (0, ay + .2, bow_z + .1)
    # shank: a flat plate swept from the shackle to the crown
    sh = [(0, ay - .52, bow_z + .135), (0, ay - .1, bow_z + .135), (0, ay + .12, bow_z + .12), cr]
    P.tube(sh, .011, 'galv', n=6, ry=.04)
    P.torus((0, ay - .54, bow_z + .135), .028, .008, 'galv', n=12, m=6, plane='yz')
    # fluke: a delta plough, two plates meeting on a ridge, point down and forward under the roller
    C0 = (0, ay + .1, bow_z + .04); T = (0, ay + .46, bow_z - .3)
    for sgn in (1, -1):
        W = (sgn * .17, ay + .0, bow_z - .2); W2 = (sgn * .15, ay + .02, bow_z - .215)
        P.grid([[C0, W], [T, lerp(np.array(W), np.array(T), .97)]], 'galv', flip=sgn > 0)
        P.grid([[(C0[0], C0[1], C0[2] - .014), W2], [(T[0], T[1] - .01, T[2] - .004), lerp(np.array(W2), np.array(T), .97)]], 'galv', flip=sgn < 0)
    P.tube([C0, lerp(np.array(C0), np.array(T), .55)], .016, 'galv', n=6, ry=.03)        # the weighted ridge
    return cr


def windlass(P, wy, z):
    rbox(P, (0, wy, z + .07), (.24, .34, .14), 'gelcoat', r=.05, n=14)
    P.lathe([(.001, 0), (.05, 0), (.085, .012), (.085, .02), (.055, .035), (.055, .055), (.085, .07), (.085, .078), (.05, .09), (.001, .09)], (.12, wy, z + .09), 'chrome', n=20, axis='x')
    P.cyl((.0, wy - .1, z + .14), (0, wy - .1, z + .15), .03, 'black', n=12)


def track(P, pts, w=.032):
    """A T-track: a flat bar with dark pin holes and end stops."""
    P.tube(pts, w / 2, 'alu', n=4, ry=.007)
    for a, b in zip(pts[:-1], pts[1:]):
        a, b = np.array(a), np.array(b)
        m = int(np.linalg.norm(b - a) / .06)
        for k in range(m):
            q = lerp(a, b, (k + .5) / max(1, m))
            P.box((q[0], q[1], q[2] + .0075), (.012, .012, .002), 'black')
    for p in (pts[0], pts[-1]):
        rbox(P, (p[0], p[1], p[2] + .012), (w + .012, .04, .03), 'black', r=.008, n=8)


def car(P, c, sgn=1):
    """A genoa car: slider, cheeks, a sheave, a plunger pin."""
    x, y, z = c
    rbox(P, (x, y, z + .022), (.06, .17, .028), 'alu_dark', r=.008, n=8)
    for s2 in (-1, 1):
        rbox(P, (x + s2 * .03, y, z + .075), (.008, .1, .095), 'steel', r=.004, n=8)
    P.lathe([(.001, -.022), (.042, -.022), (.046, -.016), (.034, -.004), (.034, .004), (.046, .016), (.042, .022), (.001, .022)], (x, y, z + .078), 'black', n=18, axis='x')
    P.cyl((x, y + .07, z + .03), (x, y + .07, z + .07), .009, 'steel', n=8)
    P.sphere((x, y + .07, z + .075), .013, 'red', n=8)


def block(P, c, r=.035):
    P.lathe([(.001, -.012), (r, -.012), (r * 1.08, -.007), (r * .86, 0), (r * 1.08, .007), (r, .012), (.001, .012)], c, 'alu', n=16, axis='x')
    for sgn in (1, -1):
        rbox(P, (c[0] + sgn * .017, c[1], c[2] + r * .3), (.006, r * 1.6, r * 3.0), 'black', r=.003, n=8)
    P.torus((c[0], c[1], c[2] + r * 1.9), .012, .004, 'steel', n=10, m=5, plane='yz')


def turnbuckle(P, a, b, r=.011):
    """Rigging screw at the foot of a shroud, from the chainplate a towards b."""
    a, b = np.array(a, float), np.array(b, float)
    d = (b - a) / np.linalg.norm(b - a)
    P.cyl(a, a + d * .06, r * .7, 'steel', n=8)
    P.cyl(a + d * .06, a + d * .22, r, 'chrome', n=10)
    P.cyl(a + d * .22, a + d * .3, r * .6, 'steel', n=8)
    P.sphere(a + d * .06, r * 1.15, 'steel', n=8); P.sphere(a + d * .22, r * 1.15, 'steel', n=8)


def locker_lid(P, x0, x1, y0, y1, z):
    """The outline of a locker lid let into a seat or deck: a dark seam and a flush latch."""
    t = .006
    for (cx, cy, sx, sy) in (((x0 + x1) / 2, y0, x1 - x0, t), ((x0 + x1) / 2, y1, x1 - x0, t), (x0, (y0 + y1) / 2, t, y1 - y0), (x1, (y0 + y1) / 2, t, y1 - y0)):
        P.box((cx, cy, z + .0015), (abs(sx), abs(sy), .003), 'rubber')
    P.cyl(((x0 + x1) / 2, y0 + .06 * (1 if y1 > y0 else -1), z), ((x0 + x1) / 2, y0 + .06 * (1 if y1 > y0 else -1), z + .006), .022, 'steel', n=12)
