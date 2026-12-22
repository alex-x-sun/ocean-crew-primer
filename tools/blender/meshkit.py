"""Small mesh-building kit on numpy: every part of a boat is a Part (verts, faces, a material per face)."""
import math
import numpy as np


class Part:
    def __init__(self):
        self.v, self.f, self.m = [], [], []

    def _add(self, verts, faces, mat):
        o = len(self.v)
        self.v.extend([tuple(map(float, p)) for p in verts])
        for f in faces:
            self.f.append(tuple(o + i for i in f))
            self.m.append(mat)

    def grid(self, pts, mat, close_u=False, close_v=False, flip=False, mats=None):
        """pts[i][j] -> quads. mats(i, j) may give a material per cell."""
        n, m = len(pts), len(pts[0])
        o = len(self.v)
        for row in pts:
            self.v.extend([tuple(map(float, p)) for p in row])
        for i in range(n if close_u else n - 1):
            for j in range(m if close_v else m - 1):
                a, b = o + i * m + j, o + i * m + (j + 1) % m
                c, d = o + ((i + 1) % n) * m + (j + 1) % m, o + ((i + 1) % n) * m + j
                self.f.append((a, d, c, b) if flip else (a, b, c, d))
                self.m.append(mats(i, j) if mats else mat)

    def fan(self, ring, mat, flip=False):
        ring = [tuple(map(float, p)) for p in ring]
        c = np.mean(np.array(ring), axis=0)
        o = len(self.v)
        self.v.extend(ring + [tuple(c)])
        n = len(ring)
        for i in range(n):
            a, b = o + i, o + (i + 1) % n
            self.f.append((a, o + n, b) if flip else (a, b, o + n))
            self.m.append(mat)

    def box(self, c, s, mat, bevel=0.0, rot=None):
        """Box centred on c with size s; bevel chamfers all edges a little (two-ring trick)."""
        hx, hy, hz = s[0] / 2, s[1] / 2, s[2] / 2
        b = min(bevel, hx * .8, hy * .8, hz * .8)
        if b <= 0:
            vs = [(-hx, -hy, -hz), (hx, -hy, -hz), (hx, hy, -hz), (-hx, hy, -hz), (-hx, -hy, hz), (hx, -hy, hz), (hx, hy, hz), (-hx, hy, hz)]
            fs = [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]
        else:
            # octagonal prism rings: bottom inset, lower ring, upper ring, top inset
            def ring(ix, iy, z):
                x, y = hx - ix, hy - iy
                return [(-x, -hy + 0, z)] and [(-x + b * 0, -y, z), (x, -y, z), (x, y, z), (-x, y, z)]
            r0, r1, r2, r3 = ring(b, b, -hz), ring(0, 0, -hz + b), ring(0, 0, hz - b), ring(b, b, hz)
            vs = r0 + r1 + r2 + r3
            fs = [(0, 3, 2, 1), (12, 13, 14, 15)]
            for k in range(3):
                for i in range(4):
                    a, bb = k * 4 + i, k * 4 + (i + 1) % 4
                    fs.append((a, bb, bb + 4, a + 4))
        vs = np.array(vs, float)
        if rot is not None:
            vs = vs @ np.array(rot).T
        self._add(vs + np.array(c, float), fs, mat)

    def tube(self, path, r, mat, n=8, closed=False, caps=True, ry=None):
        """Sweep a circle (or ellipse r x ry) along a polyline, parallel-transported."""
        P = np.array(path, float)
        k = len(P)
        T = np.zeros_like(P)
        for i in range(k):
            a = P[(i - 1) % k] if (closed or i > 0) else P[i]
            b = P[(i + 1) % k] if (closed or i < k - 1) else P[i]
            t = b - a
            T[i] = t / (np.linalg.norm(t) + 1e-12)
        up = np.array([0, 0, 1.0])
        if abs(T[0] @ up) > .95:
            up = np.array([1.0, 0, 0])
        N = np.cross(T[0], np.cross(up, T[0]))
        N /= np.linalg.norm(N)
        rings = []
        for i in range(k):
            N = N - T[i] * (N @ T[i])
            N /= np.linalg.norm(N) + 1e-12
            B = np.cross(T[i], N)
            rings.append([P[i] + r * math.cos(a) * N + (ry or r) * math.sin(a) * B for a in np.linspace(0, 2 * math.pi, n, endpoint=False)])
        self.grid(rings, mat, close_u=closed, close_v=True, flip=True)
        if caps and not closed:
            self.fan(rings[0], mat, flip=False)
            self.fan(rings[-1], mat, flip=True)

    def cyl(self, p0, p1, r, mat, n=12, caps=True, r1=None):
        p0, p1 = np.array(p0, float), np.array(p1, float)
        t = p1 - p0
        t /= np.linalg.norm(t)
        up = np.array([0, 0, 1.0]) if abs(t[2]) < .95 else np.array([1.0, 0, 0])
        N = np.cross(t, np.cross(up, t)); N /= np.linalg.norm(N)
        B = np.cross(t, N)
        rr = [r, r if r1 is None else r1]
        rings = [[p + rr[i] * (math.cos(a) * N + math.sin(a) * B) for a in np.linspace(0, 2 * math.pi, n, endpoint=False)] for i, p in enumerate((p0, p1))]
        self.grid(rings, mat, close_v=True, flip=True)
        if caps:
            self.fan(rings[0], mat, flip=False)
            self.fan(rings[1], mat, flip=True)

    def lathe(self, prof, c, mat, n=24, mats=None, axis='z'):
        """Revolve a profile [(radius, height)] about an axis through c."""
        rings = []
        for (r, h) in prof:
            ring = []
            for a in np.linspace(0, 2 * math.pi, n, endpoint=False):
                x, y, z = r * math.cos(a), r * math.sin(a), h
                if axis == 'y':
                    x, y, z = x, -h, y  # axis along -Y... (h measured towards -Y)
                elif axis == 'x':
                    x, y, z = h, x, y
                ring.append((c[0] + x, c[1] + y, c[2] + z))
            rings.append(ring)
        self.grid(rings, mat, close_v=True, flip=(axis == 'z'), mats=(lambda i, j: mats[i]) if mats else None)

    def sphere(self, c, r, mat, n=12, sz=1.0, sy=1.0, sx=1.0):
        rings = []
        for i in range(n // 2 + 1):
            ph = math.pi * i / (n // 2)
            rr = max(1e-4, math.sin(ph))
            rings.append([(c[0] + sx * r * rr * math.cos(a), c[1] + sy * r * rr * math.sin(a), c[2] - sz * r * math.cos(ph)) for a in np.linspace(0, 2 * math.pi, n, endpoint=False)])
        self.grid(rings, mat, close_v=True, flip=False)

    def torus(self, c, R, r, mat, n=32, m=8, plane='xz', arc=(0, 2 * math.pi)):
        full = abs(arc[1] - arc[0] - 2 * math.pi) < 1e-6
        path = []
        for a in np.linspace(arc[0], arc[1], n, endpoint=not full):
            u, w = R * math.cos(a), R * math.sin(a)
            path.append({'xz': (c[0] + u, c[1], c[2] + w), 'xy': (c[0] + u, c[1] + w, c[2]), 'yz': (c[0], c[1] + u, c[2] + w)}[plane])
        self.tube(path, r, mat, n=m, closed=full)

    def merge(self, other):
        o = len(self.v)
        self.v.extend(other.v)
        self.f.extend([tuple(o + i for i in f) for f in other.f])
        self.m.extend(other.m)

    def tris(self):
        return sum(len(f) - 2 for f in self.f)


def smooth(a, b, x):
    t = min(1, max(0, (x - a) / (b - a))) if b != a else float(x >= b)
    return t * t * (3 - 2 * t)


def lerp(a, b, t):
    return a + (b - a) * t


def interp(x, xs, ys):
    return float(np.interp(x, xs, ys))
