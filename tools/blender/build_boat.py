"""Build a boat model for the 3D world and export public/models/<boat>.glb (+ .json).

    python3 tools/blender/build_boat.py cruiser [--fast]

Blender axes while modelling: bow = +Y, starboard = +X, up = +Z, origin on the waterline amidships.
The glTF exporter turns that into the world's axes (bow = -Z, starboard = +X, up = +Y).
Node names, pivots and a_* anchors follow docs/3d.md ("Model contract").
"""
import json, math, os, subprocess, sys, time
import numpy as np
import bpy, bmesh
from mathutils import Vector
from mathutils.bvhtree import BVHTree

sys.path.insert(0, os.path.dirname(__file__))
from meshkit import Part, smooth, lerp, interp
from boats import BOATS
import fittings as F
from fittings import rbox

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
OUT = os.environ.get('BOAT_OUT') or os.path.join(ROOT, 'public', 'models')

# ---------------------------------------------------------------- materials
MATS = {  # name: (base colour sRGB hex, roughness, metallic, alpha)
    'gelcoat': ('f4f2ec', .32, 0, 1), 'antifoul': ('1b2f45', .8, 0, 1), 'boot': ('d0683a', .4, 0, 1), 'cove': ('1b2f45', .4, 0, 1), 'stripe': ('b9c0c8', .4, 0, 1),
    'nonskid': ('d9d6cf', .92, 0, 1), 'teak': ('b98d5e', .78, 0, 1), 'teak_dark': ('8f6a44', .8, 0, 1),
    'alu': ('c9ccd0', .38, .9, 1), 'alu_dark': ('3c3f45', .45, .8, 1), 'steel': ('e3e5e8', .2, 1, 1), 'chrome': ('f2f3f5', .12, 1, 1),
    'black': ('1c1c1e', .55, 0, 1), 'rubber': ('26272b', .9, 0, 1), 'glass': ('1b2630', .08, .2, 1), 'acrylic': ('2b3a45', .12, 0, 1),
    'canvas': ('1f2f4a', .95, 0, 1), 'orange': ('f37021', .7, 0, 1), 'yellow': ('f2c230', .6, 0, 1), 'red': ('c8102e', .5, 0, 1),
    'green': ('2f8a43', .5, 0, 1), 'blue': ('2f86ce', .5, 0, 1), 'white': ('fbfaf6', .5, 0, 1), 'lead': ('4a4f57', .7, .3, 1),
    'leather': ('2b2622', .8, 0, 1), 'cushion': ('e9e4da', .95, 0, 1), 'hull_green': ('1f3b2c', .3, 0, 1), 'clear': ('cfe2ea', .08, 0, 1), 'interior': ('0c0f13', .9, 0, 1), 'gold': ('c9a24a', .4, .6, 1), 'hull_navy': ('14213d', .3, 0, 1), 'net': ('3a3d42', .95, 0, 1), 'lens': ('9fc4d8', .1, 0, 1), 'galv': ('8a9096', .6, .6, 1), 'carbon': ('202226', .35, .3, 1),
}


def srgb2lin(c):
    return ((c + 0.055) / 1.055) ** 2.4 if c > 0.04045 else c / 12.92


TEX = {'teak': 0.4, 'nonskid': 0.16}  # textured materials: metres covered by one tile


def _streaks(rng, n, sy, sx):
    """Periodic noise drawn out along the plank (y): wood grain."""
    f = np.fft.fft2(rng.random((n, n)) - .5)
    ky = np.fft.fftfreq(n)[:, None]; kx = np.fft.fftfreq(n)[None, :]
    g = np.real(np.fft.ifft2(f * np.exp(-2 * (np.pi ** 2) * ((ky * sy) ** 2 + (kx * sx) ** 2))))
    return g / (np.abs(g).max() + 1e-9)


def tile_image(name, normal=False):
    """Small seamless tiles painted with numpy: teak planks with caulking and grain, moulded diamond non-skid.
    normal=True gives the matching tangent-space normal map."""
    n = 512 if name == 'teak' else 256
    rng = np.random.default_rng(7)
    yy, xx = np.mgrid[0:n, 0:n]
    if name == 'teak':
        pw = n // 8                                         # 8 planks of 50 mm in a 0.4 m tile
        base = np.array([0.70, 0.585, 0.455])
        plank = xx // pw
        tone = (rng.random(8)[plank % 8] - .5) * 0.11
        shift = (rng.random(8) * n).astype(int)
        fine = _streaks(rng, n, 40, .7); coarse = _streaks(rng, n, 90, 2.2)
        for k in range(8):                                  # every plank its own piece of wood
            sl = slice(k * pw, (k + 1) * pw)
            fine[:, sl] = np.roll(fine[:, sl], shift[k], axis=0); coarse[:, sl] = np.roll(coarse[:, sl], shift[k] * 3, axis=0)
        grain = fine * 0.075 + coarse * 0.06
        img = base[None, None, :] * (1 + tone + grain)[:, :, None]
        img[:, :, 2] *= (1 - coarse * .04)
        cw = 5
        caulk = (xx % pw) < cw
        butt = ((yy + plank * 197) % n < cw) & (plank % 2 == 0)   # plank ends, staggered
        img[caulk | butt] = np.array([0.15, 0.135, 0.12])
        height = np.where(caulk | butt, -1.0, 0.0) + fine * .25
        edge = np.minimum((xx % pw) - cw, pw - 1 - (xx % pw)).clip(0, 3) / 3      # eased plank edges
        height = height - (1 - edge) * .35 * (~caulk)
        strength = 1.6
    else:
        base = np.array([0.845, 0.835, 0.81])
        d = 16
        cx, cy = (xx % d) - d / 2 + .5, ((yy + (xx // d % 2) * d / 2) % d) - d / 2 + .5
        r = np.abs(cx) + np.abs(cy)
        bump = np.clip((6.0 - r) / 3.0, 0, 1)
        img = base[None, None, :] * (0.955 + 0.05 * bump - 0.035 * np.clip((r - 6.5) / 2, 0, 1))[:, :, None] + (rng.random((n, n, 1)) - .5) * 0.012
        height = bump
        strength = 2.2
    if normal:
        dx = (np.roll(height, -1, 1) - np.roll(height, 1, 1)) * strength
        dy = (np.roll(height, -1, 0) - np.roll(height, 1, 0)) * strength
        nrm = np.dstack([-dx, -dy, np.ones_like(dx)])
        nrm /= np.linalg.norm(nrm, axis=2, keepdims=True)
        im = bpy.data.images.new('tile_' + name + '_n', n, n, alpha=False, is_data=True)
        px = np.ones((n, n, 4), np.float32)
        px[:, :, :3] = nrm * .5 + .5
        im.pixels.foreach_set(px.ravel())
        im.colorspace_settings.name = 'Non-Color'
        im.pack()
        return im
    img = np.clip(img, 0, 1)
    im = bpy.data.images.new('tile_' + name, n, n, alpha=False)
    px = np.ones((n, n, 4), np.float32)
    px[:, :, :3] = img     # byte image: the pixels are sRGB values, written out as they are by the JPEG export
    im.pixels.foreach_set(px.ravel())
    im.pack()
    return im


# Draw calls: a part gets one primitive per material, so the many colours above are folded into a few
# material CLASSES (same roughness and metalness) and the colour itself travels in the vertex colours,
# multiplied with the baked ambient occlusion.
CLASSES = {  # class: (roughness, metallic)
    'm_paint': (.28, 0), 'm_matte': (.88, 0), 'm_metal': (.22, 1), 'm_dmetal': (.45, .75), 'm_glass': (.07, .25), 'm_clear': (.06, 0),
}
CLASS_OF = {
    'antifoul': 'm_matte', 'nonskid': None, 'teak': None, 'teak_dark': 'm_matte', 'alu': 'm_metal', 'alu_dark': 'm_dmetal', 'steel': 'm_metal', 'chrome': 'm_metal',
    'black': 'm_matte', 'rubber': 'm_matte', 'glass': 'm_glass', 'acrylic': 'm_glass', 'canvas': 'm_matte', 'orange': 'm_matte', 'lead': 'm_dmetal', 'cushion': 'm_matte',
    'gold': 'm_metal', 'net': 'm_matte', 'lens': 'm_clear', 'clear': 'm_clear', 'galv': 'm_dmetal', 'carbon': 'm_dmetal', 'leather': 'm_matte',
}


def mat_class(name):
    name = name.split('#')[0]
    c = CLASS_OF.get(name, 'm_paint')
    return c or name


def albedo(name):
    name = name.split('#')[0]
    if name in TEX:
        return (1.0, 1.0, 1.0)
    hexc = MATS[name][0]
    return tuple(srgb2lin(int(hexc[i:i + 2], 16) / 255) for i in (0, 2, 4))


def get_mat(name):
    m = bpy.data.materials.get(name)
    if m:
        return m
    if name in CLASSES:
        hexc, (rough, metal), alpha = 'ffffff', CLASSES[name], (.3 if name == 'm_clear' else 1)
    else:
        hexc, rough, metal, alpha = MATS[name]
    rgb = [srgb2lin(int(hexc[i:i + 2], 16) / 255) for i in (0, 2, 4)]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes.get('Principled BSDF')
    b.inputs['Base Color'].default_value = (*rgb, 1)
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    m.use_backface_culling = False
    if alpha < 1:            # see-through plastic: sprayhood windows, the compass dome
        b.inputs['Alpha'].default_value = alpha
        try: m.surface_render_method = 'BLENDED'
        except Exception: m.blend_method = 'BLEND'
    if name in TEX:
        b.inputs['Base Color'].default_value = (1, 1, 1, 1)
        t = m.node_tree.nodes.new('ShaderNodeTexImage')
        t.image = tile_image(name)
        m.node_tree.links.new(t.outputs['Color'], b.inputs['Base Color'])
        tn = m.node_tree.nodes.new('ShaderNodeTexImage')
        tn.image = tile_image(name, normal=True)
        nm_ = m.node_tree.nodes.new('ShaderNodeNormalMap')
        nm_.inputs['Strength'].default_value = 1.0
        m.node_tree.links.new(tn.outputs['Color'], nm_.inputs['Color'])
        m.node_tree.links.new(nm_.outputs['Normal'], b.inputs['Normal'])
    return m


OBJS = {}
KEEP_CLASSES = {'hull', 'deck', 'windows', 'companionway', 'sprayhood', 'mast', 'boom', 'hatch_fore', 'hatch_roof', 'hatch_main', 'hatch_sail', 'hatch_aft', 'pedestal', 'binnacle', 'instruments'}


def make(name, part, pivot=(0, 0, 0), parent=None, rot=None, keep_normals=False, sharp=38):
    """Turn a Part (built in boat coordinates) into an object whose origin is at `pivot`.
    rot = Euler XYZ (radians) given to the object; the mesh is counter-rotated so it stays put."""
    if not part.f:
        return None
    me = bpy.data.meshes.new(name)
    mats = sorted(set(part.m))
    V = np.array(part.v, float) - np.array(pivot, float)
    ob = bpy.data.objects.new(name, me)
    if rot:
        ob.rotation_euler = rot
        R = np.array(ob.rotation_euler.to_matrix())
        V = V @ R  # inverse rotation of the points
    me.from_pydata([tuple(p) for p in V], [], part.f)
    cls = {n: mat_class(n) for n in mats}
    if name not in KEEP_CLASSES:
        # small parts: fold near-identical classes together (gloss into matte or back, dark metal into bright) so a part is one or two draw calls
        cnt = {}
        for n in part.m:
            cnt[cls[n]] = cnt.get(cls[n], 0) + 1
        for grp in (('m_paint', 'm_matte', 'm_glass'), ('m_metal', 'm_dmetal')):
            have = [c for c in grp if c in cnt]
            if len(have) > 1:
                best = max(have, key=lambda c: cnt[c] * (0.5 if c == 'm_glass' else 1))
                for n in mats:
                    if cls[n] in have:
                        cls[n] = best
    classes = sorted(set(cls.values()))
    for cname in classes:
        me.materials.append(get_mat(cname))
    cidx = {n: classes.index(cls[n]) for n in mats}
    idx = {n: i for i, n in enumerate(mats)}
    me.polygons.foreach_set('material_index', [cidx[n] for n in part.m])
    bm = bmesh.new(); bm.from_mesh(me)
    lm = bm.faces.layers.int.new('mid')
    la = [bm.faces.layers.float.new(k) for k in ('alb_r', 'alb_g', 'alb_b')]
    alb = {n: albedo(n) for n in mats}
    for f, n in zip(bm.faces, part.m):
        f[lm] = idx[n]
        for k in range(3):
            f[la[k]] = alb[n][k]
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.0004)
    if not keep_normals:
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    flat = {i for i, n in enumerate(mats) if n.endswith('#flat')}
    for f in bm.faces:
        f.smooth = f[lm] not in flat
    ca = math.cos(math.radians(sharp))
    for e in bm.edges:
        if len(e.link_faces) == 2:
            a, b = e.link_faces
            e.smooth = a.normal.dot(b.normal) > ca and a[lm] == b[lm] or (a.normal.dot(b.normal) > 0.97)
    if any(n.split('#')[0] in TEX for n in mats):
        uv = bm.loops.layers.uv.new('UVMap')
        P0 = np.array(pivot, float)
        for f in bm.faces:
            sc = TEX.get(mats[f[lm]].split('#')[0], 1.0)
            n = f.normal
            for l in f.loops:
                c = np.array(l.vert.co) + P0 if not rot else np.array(l.vert.co)
                if abs(n.z) >= max(abs(n.x), abs(n.y)) * 0.8:
                    l[uv].uv = (c[0] / sc, c[1] / sc)
                elif abs(n.y) > abs(n.x):
                    l[uv].uv = (c[0] / sc, c[2] / sc)
                else:
                    l[uv].uv = (c[2] / sc, c[1] / sc)
    bm.to_mesh(me); bm.free()
    me.update()
    ob.location = pivot
    bpy.context.scene.collection.objects.link(ob)
    if parent:
        bpy.context.view_layer.update()
        p = OBJS[parent]
        ob.parent = p
        ob.matrix_parent_inverse = p.matrix_world.inverted()
    OBJS[name] = ob
    return ob


def anchor(name, pos, parent=None):
    ob = bpy.data.objects.new(name, None)
    ob.empty_display_size = 0.1
    ob.location = pos
    bpy.context.scene.collection.objects.link(ob)
    if parent and parent in OBJS:
        bpy.context.view_layer.update()
        p = OBJS[parent]
        ob.parent = p
        ob.matrix_parent_inverse = p.matrix_world.inverted()
    OBJS[name] = ob
    return ob


# ---------------------------------------------------------------- hull lines
class Lines:
    """The shape of the hull and deck as functions of y (stern..bow)."""

    def __init__(s, B):
        s.B = B
        s.ys, s.yb = B['stern_y'], B['bow_y']

    def t(s, y):
        return (y - s.ys) / (s.yb - s.ys)

    def sheer(s, y):
        B = s.B; t = s.t(y)
        return lerp(B['fb_stern'], B['fb_bow'], t ** 1.8) - B.get('sheer_dip', 0.0) * math.sin(math.pi * t)

    def half(s, y):
        """Half beam at the deck edge."""
        B = s.B; t = min(1, max(0, s.t(y))); tm = B['beam_at']
        hb = B['beam'] / 2
        if t <= tm:
            h = lerp(hb * B['stern_beam'], hb, math.sin(math.pi / 2 * t / tm) ** 0.9)
            r = B.get('transom_r', 0.035 * B['beam']); d = y - s.ys
            if d < r:      # the corner between the topsides and the transom is a quarter circle in plan
                h -= r - math.sqrt(max(0.0, r * r - (r - max(d, 0.0)) ** 2))
            return h
        u = (t - tm) / (1 - tm)
        return max(B.get('stem_half', 0.03), hb * (1 - u ** B.get('bow_full', 2.1)) ** 0.95)

    def keel(s, y):
        """Bottom of the canoe body on the centreline."""
        B = s.B; t = s.t(y)
        d = B['body_draft']
        z = -d * math.sin(math.pi * min(1, max(0, (t * 0.97 + 0.03))) ** 0.85) ** 0.75
        z = min(z, -0.04)
        # stern lifts clear of the water; the forefoot stays just immersed (plumb stem)
        z += B.get('stern_lift', 0.12) * (1 - smooth(0, 0.25, t))
        return z

    def nexp(s, y):
        """Section fullness: big = boxy (flat floor, hard bilge), small = V."""
        t = s.t(y)
        return lerp(s.B.get('n_mid', 2.7), s.B.get('n_bow', 1.45), smooth(0.55, 1.0, t)) * lerp(1.12, 1, smooth(0, .3, t))

    def x_at(s, y, z):
        """Half breadth of the hull skin at height z."""
        zk, zs, b, n = s.keel(y), s.sheer(y), s.half(y), s.nexp(y)
        u = min(1, max(0, (zs - z) / (zs - zk)))
        # flare: the waterline is narrower than the deck forward
        return b * (1 - u ** n) ** (1 / n)


def stations(a, b, step, extra=()):
    ys = list(np.arange(a, b + 1e-6, step)) + list(extra)
    ys = sorted(set(round(float(y), 4) for y in ys if a - 1e-6 <= y <= b + 1e-6))
    out = [ys[0]]
    for y in ys[1:]:
        if y - out[-1] > 0.012:
            out.append(y)
    return out


def build_hull(B, L, dx=0.0, into=None):
    P = Part()
    win = B.get('hull_windows')
    zlev_top = [0.1]
    if win:
        zlev_top += [win['z0'], win['z1']]
    extra = []
    if win:
        for (a, b) in win['spans']:
            extra += [a, b]
    # denser towards the bow where the shape changes fast
    rt_ = B.get('transom_r', 0.035 * B['beam'])
    extra += [L.ys + rt_ * f for f in (.03, .08, .16, .28, .42, .58, .76, 1.0)]
    ys = stations(L.ys, L.yb - 0.9, B.get('hull_step', 0.125), extra) + list(np.linspace(L.yb - 0.9, L.yb, 14))[1:]
    rows_p, rows_s = [], []
    for y in ys:
        zk, zs = L.keel(y), L.sheer(y)
        zs_l = [zk + (0 - zk) * f for f in (0, .02, .06, .12, .2, .3, .4, .5, .6, .7, .8, .88, .95, 1)]
        ups = sorted(set(zlev_top + [zs - .17, zs - .125, zs - .06] + list(np.linspace(0.1, zs - .17, 10))[1:]))
        zs_l += [z for z in ups if z < zs - 0.02] + [zs]
        row = [(L.x_at(y, z), y, z) for z in zs_l]
        rows_s.append(row)
        rows_p.append([(-x, yy, z) for (x, yy, z) in row])
    nz = len(rows_s[0])
    zc = [rows_s[len(rows_s) // 2][j][2] for j in range(nz)]

    def mats(i, j):
        z = (rows_s[i][j][2] + rows_s[i][j + 1][2]) / 2
        if z < 0.0:
            return 'antifoul'
        if z < 0.1:
            return 'boot'
        zs = rows_s[i][-1][2]
        if zs - .17 < z < zs - .125 and B.get('cove', True):
            return B.get('cove_mat', 'cove')
        return B.get('hull_mat', 'gelcoat')
    P.grid(rows_s, 'gelcoat', mats=mats)
    P.grid(rows_p, 'gelcoat', mats=mats, flip=True)
    # transom
    tr = rows_s[0]
    P.grid([[(-x, y, z) for (x, y, z) in tr], tr], 'gelcoat', mats=lambda i, j: mats(0, j))
    if into is not None:
        P.v = [(x + dx, y, z) for (x, y, z) in P.v]
        into.merge(P)
        return None, Part()
    hull = make('hull', P, sharp=50)
    # hull windows: the same skin, a hair proud, as its own part
    W = Part()
    if win:
        for (a, b) in win['spans']:
            for sgn in (1, -1):
                k = win.get('rake', 0.55)
                for (grow, off, mat_) in ((0.022, 0.004, 'black'), (0.0, 0.008, 'glass')):   # a dark frame, then the pane a hair prouder
                    rows = []
                    za, zb = win['z0'] + 0.02 - grow, win['z1'] - 0.02 + grow
                    for y in stations(a - grow, b + grow, 0.14):
                        rows.append([(sgn * (L.x_at(y + k * (z - za), z) + off), y + k * (z - za), z) for z in np.linspace(za, zb, 4)])
                    W.grid(rows, mat_, flip=sgn < 0)
    return hull, W


def deck_profile(B, L, y, want_w=False):
    """Deck cross-section from the centreline to the deck edge: 8 points (x, z), see build_deck."""
    zs = L.sheer(y); edge = max(0.02, L.half(y) - 0.035)
    cam = B.get('camber', 0.05)
    C, R = B['cockpit'], B['roof']
    # coachroof
    ry0, ry1 = R['y0'], R['y1']
    rt = (y - ry0) / (ry1 - ry0)
    rw = min(edge - R.get('sidedeck', 0.42) - R.get('slope', 0.16), interp(rt, [0, .55, 1], [R['w_aft'], R['w_mid'], R['w_fwd']]))
    rh = interp(rt, [0, 1], [R['h_aft'], R['h_fwd']])
    e = R.get('slope', 0.16)
    def roof():
        rw_ = max(0.05, rw)
        sd = zs + cam * (1 - ((rw_ + e) / edge) ** 2) if edge > rw_ + e else zs
        pts = [(0, zs + rh + 0.07), (rw_ * .5, zs + rh + 0.07 * .75), (rw_ * .86, zs + rh + 0.07 * .26), (rw_, zs + rh), (rw_ + e, sd + 0.0)]
        for f in (.33, .66, 1):
            x = lerp(rw_ + e, edge, f)
            pts.append((x, zs + cam * (1 - (x / edge) ** 2)))
        return pts
    def cockpit():
        sole = C['sole_z']; seat = sole + C['seat_h']; co = zs + C['coaming_h']
        a = C['sole_w']
        if y < C['helm_y']:
            a = lerp(a, C['seat_w'] - 0.01, smooth(C['helm_y'], C['helm_y'] - 0.12, y))
        b = C['seat_w']; c = min(edge - 0.28, C['coaming_w'])
        sd = zs + cam * (1 - ((c + 0.06) / edge) ** 2)
        return [(0, sole), (a, sole), (a + 0.02, seat), (b, seat), (b + 0.05, co), (c, co), (c + 0.06, sd), (edge, zs)]
    r = roof()
    r = [(min(x, edge), z) for (x, z) in r]
    flat = [(x, zs + cam * (1 - (x / edge) ** 2)) for (x, _) in r]   # same lines as the roof, so the roof just rises out of the deck
    # blend the three shapes along the boat
    # the cockpit ends in vertical walls (hard switch); the roof melts into the foredeck over its front
    ww = B.get('wall_r', 0.035)
    wc = smooth(C['y0'] - ww, C['y0'] + ww, y) * (1 - smooth(C['y1'] - ww, C['y1'] + ww, y))
    wr = float(y > ry0 - 0.3) * (1 - smooth(ry1 - R.get('front', 0.7), ry1, y)) * (1 - wc)
    c = cockpit()
    out = []
    for i in range(8):
        x = flat[i][0] * (1 - wr - wc) + r[i][0] * wr + c[i][0] * wc
        z = flat[i][1] * (1 - wr - wc) + r[i][1] * wr + c[i][1] * wc
        out.append((min(x, edge), z))
    if want_w:
        return out, wr, wc
    return out


def build_deck(B, L):
    C, R = B['cockpit'], B['roof']
    extra = []
    for f in (C['helm_y'], R['y1'], R['y1'] - R.get('front', .7)):
        extra += [f - .12, f - 0.045, f, f + 0.045, f + .12]
    ww = B.get('wall_r', 0.035)
    for f in (C['y0'], C['y1'], R['y0']):
        extra += [f + ww * k for k in (-1.0, -.72, -.45, -.2, 0, .2, .45, .72, 1.0)]
    GUT = B.get('gutters', [float(g) for g in np.arange(R['y0'] + 0.9, L.yb - 0.8, 1.3)])
    for g in GUT:
        extra += [g - .02, g + .02]
    ys = stations(L.ys, L.yb - 0.02, B.get('deck_step', 0.11), extra)
    SUB, NF = 3, 4
    RC = B.get('fillets_cockpit', [.03, .05, .045, .06, .07, .05])
    RR = B.get('fillets_roof', [.05, .05, .10, .06, .012, .012])
    rows = []
    cells = []   # per lateral cell: (segment number, is it a corner fillet)
    for y in ys:
        prof, wr_, wc_ = deck_profile(B, L, y, True)
        # round every corner of the moulding with a real radius: an arc of NF facets between two tangent points
        pr = [np.array(q) for q in prof]
        ta, tb = [None] * 8, [None] * 8
        for i in range(1, 7):
            a, b, c = pr[i - 1], pr[i], pr[i + 1]
            l1, l2 = np.linalg.norm(b - a), np.linalg.norm(c - b)
            rad = wc_ * RC[i - 1] + wr_ * RR[i - 1] + (1 - wc_ - wr_) * 0.012
            rr = max(0.002, min(rad * B.get('fillet_k', 1.0), .45 * l1, .45 * l2))
            ta[i], tb[i] = b + (a - b) / (l1 + 1e-9) * rr, b + (c - b) / (l2 + 1e-9) * rr
        row = []
        cells = []
        for i in range(7):
            p0 = pr[0] if i == 0 else tb[i]
            p1 = pr[7] if i == 6 else ta[i + 1]
            for k in range(SUB):
                q = lerp(p0, p1, k / SUB)
                row.append((q[0], y, q[1])); cells.append((i, False, k))
            if i < 6:
                b = pr[i + 1]; q0, q1 = ta[i + 1], tb[i + 1]
                for k in range(NF):
                    u = k / NF
                    q = (1 - u) ** 2 * q0 + 2 * u * (1 - u) * b + u * u * q1
                    row.append((q[0], y, q[1])); cells.append((i + 1, True, k))
        row.append((pr[7][0], y, pr[7][1]))
        rows.append(row)

    def mats(i, j):
        y = (ys[i] + ys[i + 1]) / 2
        seg, fil, sub = cells[j]
        p0, p1 = rows[i][j], rows[i][j + 1]
        steep = abs(p1[2] - p0[2]) > 0.6 * abs(p1[0] - p0[0]) + 0.004
        _, wr0, wc0 = deck_profile(B, L, ys[i], True)
        _, wr1, wc1 = deck_profile(B, L, ys[i + 1], True)
        if min(wc0, wc1) < 0.985 and max(wc0, wc1) > 0.015:
            return 'gelcoat'            # a wall: the cockpit's ends, the bulkhead
        if wc0 > .5:
            return C.get('floor', 'teak') if (seg in (0, 2) and not steep and not fil) else 'gelcoat'
        # glossy gutters between the non-skid panels: along the deck edge, across the deck, round the roof
        if (seg == 6 and sub == SUB - 1 and not fil) or any(abs(y - g) < 0.021 for g in GUT):
            return 'gelcoat'
        if wr0 > 0.001 or wr1 > 0.001:
            if fil:
                return 'gelcoat' if seg in (3, 4) else 'nonskid'
            return 'gelcoat' if seg in (3,) else 'nonskid'
        return 'nonskid'
    P = Part()
    P.grid(rows, 'nonskid', mats=mats, flip=True)
    P.grid([[(-x, y, z) for (x, y, z) in r] for r in rows], 'nonskid', mats=mats)
    # the aft end (cockpit opens onto the transom) is closed by the hull's transom; add a sill face
    if B.get('bulkhead'):
        # a flat moulded bulkhead just proud of the blended wall, which creases where the two sections disagree
        yb_ = C['y1'] - ww - .004
        pc = deck_profile(B, L, C['y1'] - ww - .001); pr_ = deck_profile(B, L, C['y1'] + ww + .001)
        xs = sorted(set([round(float(v), 4) for v in np.linspace(0, pr_[4][0], 25)] + [round(p[0], 4) for p in pc + pr_ if p[0] <= pr_[4][0]]))
        cols = []
        for x in xs:
            z0 = interp(x, [p[0] for p in pc], [p[1] for p in pc]); z1 = interp(x, [p[0] for p in pr_], [p[1] for p in pr_])
            cols.append((x, z0, max(z0, z1)))
        for sgn in (1, -1):
            P.grid([[(sgn * x, yb_, z0) for (x, z0, z1) in cols], [(sgn * x, yb_, z1) for (x, z0, z1) in cols]], 'gelcoat', flip=sgn > 0)
    deck = make('deck', P, sharp=40)
    # coachroof windows: dark strips on the sloped cabin sides
    W = Part()
    for (a, b) in R.get('windows', []):
        for sgn in (1, -1):
            rws = []; frs = []
            for y in [a - .035] + list(stations(a, b, 0.16)) + [b + .035]:
                prof = deck_profile(B, L, y)
                p3, p4 = prof[3], prof[4]
                # outward normal offset
                dx, dz = p4[0] - p3[0], p4[1] - p3[1]
                ln = math.hypot(dx, dz) + 1e-9
                nx, nz = -dz / ln * -1, dx / ln
                nx, nz = (dz / ln * -1, dx / ln)
                pts = []; fr = []
                for f in (0.2, 0.82):
                    pts.append((sgn * (lerp(p3[0], p4[0], f) + 0.009 * abs(dz) / ln), y, lerp(p3[1], p4[1], f) + 0.009 * abs(dx) / ln))
                for f in (0.13, 0.89):
                    fr.append((sgn * (lerp(p3[0], p4[0], f) + 0.005 * abs(dz) / ln), y, lerp(p3[1], p4[1], f) + 0.005 * abs(dx) / ln))
                rws.append(pts); frs.append(fr)
            W.grid(rws[1:-1] if len(rws) > 3 else rws, 'glass', flip=sgn > 0)
            W.grid(frs, 'black', flip=sgn > 0)
    return deck, W


def deck_z(B, L, x, y):
    """Height of the deck surface at (x, y)."""
    prof = deck_profile(B, L, y)
    return interp(abs(x), [p[0] for p in prof], [p[1] for p in prof])


def foil(chord, thick, n=16):
    """Half outline of a symmetric foil: [(distance aft of the leading edge, half thickness)]."""
    out = []
    for i in range(n + 1):
        x = (1 - math.cos(math.pi * i / n)) / 2
        yt = 5 * thick * (0.2969 * math.sqrt(x) - 0.126 * x - 0.3516 * x ** 2 + 0.2843 * x ** 3 - 0.1036 * x ** 4)
        out.append((x * chord, yt * chord))
    return out


def foil_loft(P, secs, mat, cap_bottom=True):
    """secs = [(y_leading_edge, z, chord, thickness ratio)] top to bottom."""
    rings = []
    for (yle, z, chord, th) in secs:
        h = foil(chord, th)
        ring = [(t, yle - d, z) for (d, t) in h] + [(-t, yle - d, z) for (d, t) in reversed(h[1:-1])]
        rings.append(ring)
    P.grid(rings, mat, close_v=True)
    if cap_bottom:
        P.fan(rings[-1], mat)
    P.fan(rings[0], mat, flip=True)


# ---------------------------------------------------------------- deck gear (see fittings.py)
winch, cleat, clutch_bank, stanchion, wheel = F.winch, F.cleat, F.clutch_bank, F.stanchion, F.wheel


def build(boat_id, fast=False):
    B = BOATS[boat_id]
    bpy.ops.wm.read_factory_settings(use_empty=True)
    OBJS.clear()
    if B.get('type') == 'catamaran':
        import cat
        return cat.build(B)
    L = Lines(B)
    DZ = lambda x, y: deck_z(B, L, x, y)
    C, R, RG = B['cockpit'], B['roof'], B['rig']
    big = B.get('scale', 1.0)

    hull, Wh = build_hull(B, L)
    deck, Wd = build_deck(B, L)
    Wh.merge(Wd)
    if Wh.v:
        make('windows', Wh)

    # ---- toe rail and rubbing strake
    P = Part()
    for sgn in (1, -1):
        path = [(sgn * (L.half(y) - 0.03), y, L.sheer(y) + 0.02) for y in stations(L.ys, L.yb - 0.03, 0.25)]
        P.tube(path, .028, 'gelcoat' if not B.get('alu_toerail') else 'alu', n=6, ry=.04)
    make('toerail', P)

    # ---- keel and rudder(s)
    K = B['keel']
    P = Part()
    zt = L.keel(K['y']) + 0.05
    if K.get('type') == 'centreboard':
        foil_loft(P, [(K['y'] + K['chord'] / 2, zt, K['chord'], .08), (K['y'] + K['chord'] * .4, -B['draft'], K['chord'] * .7, .08)], 'white')
    else:
        yl = K['y'] + K['chord'] / 2; sw = K.get('sweep', .25); zb = -B['draft'] + K['bulb_r']
        secs = [(yl + .14, zt + .06, K['chord'] * 1.16, .2), (yl + .05, zt - .05, K['chord'] * 1.05, .15), (yl, zt - .16, K['chord'], .13)]
        secs += [(yl - sw * f, lerp(zt - .16, zb, f), lerp(K['chord'], K['tip'], f), lerp(.13, .14, f)) for f in (.33, .66, 1.0)]
        foil_loft(P, secs, 'antifoul')
        if K.get('bulb_len'):
            rings = []
            n = 22
            for i in range(n + 1):
                u = i / n
                rr = K['bulb_r'] * (math.sin(math.pi * u ** 0.75) ** 0.6) * (1.0 if u < .5 else 1.0)
                yy = K['y'] + K['bulb_len'] * (0.5 - u) - K.get('sweep', .25) * .4
                rings.append([(1.35 * rr * math.cos(a), yy, -B['draft'] + K['bulb_r'] + rr * .95 * math.sin(a)) for a in np.linspace(0, 2 * math.pi, 20, endpoint=False)])
            P.grid(rings, 'antifoul', close_v=True)
    make(K.get('name', 'keel'), P)
    for nm, x in B['rudders']:
        Rr = B['rudder']
        P = Part()
        zt = L.keel(Rr['y']) + 0.02
        if Rr.get('transom'):
            zt = L.sheer(L.ys) - 0.05
            foil_loft(P, [(Rr['y'] + .02, zt, Rr['chord'] * .6, .1), (Rr['y'] + .05, 0, Rr['chord'], .1), (Rr['y'] + 0.02, -Rr['depth'], Rr['tip'], .1)], 'white')
        else:
            foil_loft(P, [(Rr['y'] + Rr['chord'] * .3, zt, Rr['chord'], .13), (Rr['y'] + Rr['chord'] * .29, lerp(zt, -Rr['depth'], .5), lerp(Rr['chord'], Rr['tip'], .42), .125), (Rr['y'] + Rr['chord'] * .27, -Rr['depth'] + .06, Rr['tip'] * 1.02, .12), (Rr['y'] + Rr['chord'] * .2, -Rr['depth'], Rr['tip'] * .7, .1)], 'antifoul')
            P.cyl((0, Rr['y'], zt - .05), (0, Rr['y'], zt + .15), .04, 'steel', n=8)
        for i in range(len(P.v)):
            P.v[i] = (P.v[i][0] + x, P.v[i][1], P.v[i][2])
        make(nm, P, pivot=(x, Rr['y'], 0))

    # ---- mast, spreaders, boom, vang
    my = RG['mast_y']
    mz = DZ(0, my)
    top = RG['masthead_z']
    mw, md = RG.get('mast_w', .14), RG.get('mast_d', .22)
    spar = RG.get('spar', 'alu')
    P = Part()
    rings = []
    for z in [mz, mz + .5] + list(np.linspace(mz + 1, top - 2.5, 6)) + [top - 1, top]:
        k = 1.0 if z < top - 2.5 else lerp(1.0, .62, (z - (top - 2.5)) / 2.5)
        rings.append([(mw / 2 * k * math.cos(a), my + md / 2 * k * math.sin(a) * (1.0 if math.sin(a) > 0 else 1.15), z) for a in np.linspace(0, 2 * math.pi, 20, endpoint=False)])
    P.grid(rings, spar, close_v=True)
    P.fan(rings[-1], spar)
    P.box((0, my, mz + .02), (mw + .1, md + .12, .04), 'alu_dark', bevel=.01)           # mast step collar
    P.box((0, my - md * .9, top - .03), (.05, md * 1.2, .05), 'alu_dark')                     # masthead crane
    P.cyl((0, my + .05, top), (0, my + .05, top + .45), .006, 'black', n=5)                    # VHF aerial
    P.cyl((0, my - .12, top), (0, my - .12, top + .12), .008, 'black', n=5)                     # wind vane post
    P.box((0, my - .2, top + .12), (.012, .3, .012), 'black')
    P.box((0, my - .34, top + .12), (.002, .09, .07), 'red')
    for k in range(3):                                                                          # anemometer cups
        a_ = 2 * math.pi * k / 3
        P.cyl((.1, my + .16, top + .1), (.1 + .05 * math.cos(a_), my + .16 + .05 * math.sin(a_), top + .1), .003, 'black', n=4)
        P.sphere((.1 + .06 * math.cos(a_), my + .16 + .06 * math.sin(a_), top + .1), .016, 'black', n=6)
    P.cyl((0, my + .16, top - .02), (.1, my + .16, top - .02), .006, 'black', n=5); P.cyl((.1, my + .16, top - .02), (.1, my + .16, top + .1), .005, 'black', n=5)
    gz = RG['gooseneck_z']
    for (zz_, r_) in ((gz + 1.0, .03), (gz + 2.1, .03)):                                        # halyard exits
        P.box((mw / 2 * .7, my - md * .2, zz_), (.03, .04, .12), 'alu_dark', bevel=.008)
    P.box((0, my + md / 2 + .03, lerp(gz, top, .3)), (.06, .05, .09), 'black', bevel=.01)       # deck light
    gz = RG['gooseneck_z']
    P.box((0, my - md / 2 * 1.15 - .004, lerp(gz, top, .5)), (.028, .014, top - gz - .3), 'alu_dark')   # luff track
    P.box((0, my + md / 2 - .01, RG['forestay_top_z'] + .02), (.05, .06, .12), 'alu_dark')                         # forestay tang / jib halyard sheave
    P.box((0, my - md / 2 - .03, gz), (.06, .08, .1), 'steel', bevel=.01)                    # gooseneck fitting
    if RG.get('radar'):
        P.cyl((0, my + md / 2 + .28, gz + 5.0), (0, my + md / 2 + .28, gz + 5.12), .26, 'white', n=18)
        P.box((0, my + md / 2 + .1, gz + 4.98), (.08, .3, .04), 'alu')
    make('mast', P, pivot=(0, my, mz))
    P = Part()
    sp_tips = []
    for (z, half, sweep) in RG['spreaders']:
        for sgn in (1, -1):
            tip = (sgn * half, my - sweep, z + .04)
            P.tube([(sgn * mw * .3, my - md * .15, z), tip], .055, spar, n=10, ry=.017)
            rbox(P, tip, (.045, .09, .05), 'white', r=.02, n=8)
        sp_tips.append((half, my - sweep, z + .04))
    make('spreaders', P)
    # boom
    E = RG['E']
    gy = my - md / 2 - .08
    P = Part()
    bw, bh = RG.get('boom_w', .13), RG.get('boom_h', .2)
    rings = []
    for (yy, k) in [(gy, .8), (gy - .15, 1), (gy - E + .2, 1), (gy - E - .1, .85)]:
        rings.append([(bw / 2 * k * math.cos(a) * (1 if math.sin(a) > -0.2 else .8), yy, gz + bh / 2 * k * math.sin(a) - .0) for a in np.linspace(0, 2 * math.pi, 18, endpoint=False)])
    P.grid(rings, spar, close_v=True, flip=True)
    P.fan(rings[0], spar); P.fan(rings[-1], 'alu_dark', flip=True)
    if RG.get('lazybag'):
        # stack pack: the folded mainsail's cover lying along the boom
        rr = []
        for yy in np.linspace(gy - .2, gy - E + .1, 16):
            u = (gy - .2 - yy) / (E - .3)
            hh = lerp(.36, .2, u) * (1 + .05 * math.sin(u * 23))
            rr.append([((.15 - .03 * u) * math.cos(a) * (1 + .25 * math.sin(a) ** 2 * (1 - math.sin(a))), yy, gz - bh * .1 + (hh + bh * .6) * max(0, math.sin(a)) ** .8) for a in np.linspace(0, math.pi, 11)])
        P.grid(rr, 'canvas')
        P.fan(rr[0], 'canvas', flip=True); P.fan(rr[-1], 'canvas')
        P.tube([(0, gy - .25, gz + bh / 2 + .355), (0, gy - E + .15, gz + bh / 2 + .2)], .012, 'white', n=5)      # the zip along the top
    boom = make('boom', P, pivot=(0, gy, gz))
    vb = RG.get('vang_boom', min(1.6, E * .33))
    vm_z = mz + RG.get('vang_mast_h', .35)
    P = Part()
    P.cyl((0, gy + .02, vm_z), (0, gy - vb * .55, lerp(vm_z, gz - bh / 2, .55)), .032, 'alu_dark', n=10)
    P.cyl((0, gy - vb * .45, lerp(vm_z, gz - bh / 2, .45)), (0, gy - vb, gz - bh / 2 - .01), .024, 'alu', n=10)
    make('vang', P, pivot=(0, gy, vm_z), parent='boom')

    # ---- standing rigging
    wr = RG.get('wire', .006)
    fy, ft = RG['forestay_y'], RG['forestay_top_z']
    fz = DZ(0, fy) + RG.get('tack_h', .12)
    P = Part(); P.cyl((0, fy, fz), (0, my + md / 2, ft), wr * (2.2 if B.get('furler') else 1), 'alu' if B.get('furler') else 'steel', n=6); make('forestay', P)
    if RG.get('inner_y'):
        P = Part(); iy = RG['inner_y']
        P.cyl((0, iy, DZ(0, iy) + .08), (0, my + md / 2, RG['inner_top_z']), wr, 'steel', n=6); make('innerforestay', P)
    P = Part()
    by = L.ys + .08
    bz = L.sheer(by)
    bs = RG.get('backstay_split')
    if bs:
        jz = bz + bs
        jy = lerp(by, my, (jz - bz) / (top - bz))
        P.cyl((0, my - md * .9, top), (0, jy, jz), wr, 'steel', n=6)
        hx = L.half(by) - .12
        for sgn in (1, -1):
            P.cyl((0, jy, jz), (sgn * hx, by, bz + .05), wr, 'steel', n=6)
        P.box((0, jy, jz), (.05, .03, .08), 'steel')
    else:
        P.cyl((0, my - md * .9, top), (0, by, bz + .05), wr, 'steel', n=6)
    make('backstay', P)
    P = Part()
    cy = my - RG['chainplate_aft']
    cx = L.half(cy) - RG.get('chainplate_in', .1)
    cz = DZ(cx, cy)
    for sgn in (1, -1):
        pts = [(sgn * cx, cy, cz)] + [(sgn * h, y, z) for (h, y, z) in sp_tips] + [(sgn * mw * .3, my, RG['cap_top_z'])]
        for a, b in zip(pts[:-1], pts[1:]):
            P.cyl(a, b, wr, 'steel', n=6)
        # lowers and diagonals
        P.cyl((sgn * (cx - .12), cy + 0.05, cz), (sgn * mw * .3, my, RG['spreaders'][0][0] - .1), wr, 'steel', n=6)
        for k in range(1, len(sp_tips)):
            h, y, z = sp_tips[k - 1]
            P.cyl((sgn * h, y, z), (sgn * mw * .3, my, RG['spreaders'][k][0] - .1), wr * .8, 'steel', n=6)
        rbox(P, (sgn * cx, cy, cz + .012), (.07, .16, .024), 'steel', r=.008, n=8)     # chainplate
        F.turnbuckle(P, (sgn * cx, cy, cz + .02), (sgn * sp_tips[0][0], sp_tips[0][1], sp_tips[0][2]), .011 * big ** .5)
        F.turnbuckle(P, (sgn * (cx - .12), cy + .05, cz + .0), (sgn * mw * .3, my, RG['spreaders'][0][0] - .1), .009 * big ** .5)
    make('shrouds', P)
    if RG.get('runners'):
        for nm, sgn in (('runner_p', -1), ('runner_s', 1)):
            P = Part()
            ry = L.ys + 1.6
            _rx = sgn * (L.half(ry) - .25); _rz = DZ(L.half(ry) - .25, ry)
            P.cyl((sgn * mw * .3, my - md / 2, RG['inner_top_z']), (_rx, ry, _rz + .1), wr, 'carbon', n=6)
            make(nm, P)
            if nm == 'runner_p':
                PRB = Part()
                for s2 in (-1, 1):
                    xx = s2 * abs(_rx)
                    PRB.cyl((xx, ry, _rz), (xx, ry, _rz + .02), .05, 'steel', n=10)
                    PRB.cyl((xx - .012, ry, _rz + .075), (xx + .012, ry, _rz + .075), .055, 'alu_dark', n=14)
                    PRB.box((xx, ry, _rz + .06), (.034, .05, .12), 'steel', bevel=.008)
                make('runner_blocks', PRB)

    # ---- bowsprit / bow roller / anchor / furler
    bow_z = L.sheer(L.yb)
    if B.get('bowsprit'):
        P = Part(); bl = B['bowsprit']
        P.cyl((0, L.yb - 1.2, bow_z + .06), (0, L.yb + bl, bow_z + .02), .075, 'carbon', n=12, r1=.05)
        P.cyl((0, L.yb + bl - .05, bow_z + .02), (0, L.yb - .05, 0.35), .008, 'steel', n=6)  # bobstay
        make('bowsprit', P)
    if B.get('anchor'):
        P = Part()
        P.box((0, L.yb + .05, bow_z + .03), (.16, .7, .05), 'steel', bevel=.01)
        for sgn in (1, -1):
            P.box((sgn * .07, L.yb + .12, bow_z + .08), (.012, .5, .1), 'steel')
        P.cyl((-.075, L.yb + .3, bow_z + .08), (.075, L.yb + .3, bow_z + .08), .04, 'rubber', n=12)
        make('bowroller', P)
        P = Part()
        ay = L.yb + .28
        cr = F.anchor_gear(P, ay, bow_z)
        make('anchor', P, pivot=cr, sharp=30)
        P = Part(); wy = L.yb - .75
        F.windlass(P, wy, DZ(0, wy))
        P.tube([(0, wy + .14, DZ(0, wy) + .09), (0, L.yb - .2, bow_z + .075), (0, L.yb + .1, bow_z + .105)], .014, 'galv', n=6)
        make('windlass', P)
    if B.get('furler'):
        P = Part()
        P.lathe([(0.001, 0), (.095, 0), (.1, .02), (.05, .03), (.05, .1), (.1, .11), (.095, .13), (0.001, .13)], (0, fy, fz - .1), 'black', n=16,
                mats=['black', 'black', 'black', 'alu', 'black', 'black', 'black', 'black'])
        make('furler', P)

    # ---- pulpit, pushpit, stanchions, guard wires
    gw_h = B.get('rail_h', .62)
    rail_in = .09
    def rail_pt(y, h=0.0):
        x = L.half(y) - rail_in
        return (x, y, L.sheer(y) + .03 + h)
    if B.get('rails', True):
        P = Part()
        y0 = L.yb - B.get('pulpit_len', 1.5)
        nose = B.get('pulpit_nose', .17)       # half width of the rail where it rounds the stem
        def pul(y, h):
            return (max(L.half(y) - rail_in, nose), y, L.sheer(y) + .03 + h)
        for hh, r in ((gw_h, .0135), (gw_h * .5, .011)):
            side = [pul(y, hh) for y in np.linspace(y0, L.yb - .2, 6)]
            front = [(nose * .8, L.yb + .06, bow_z + .03 + hh), (-nose * .8, L.yb + .06, bow_z + .03 + hh)]
            P.tube(side + front + [(-x, y, z) for (x, y, z) in reversed(side)], r, 'steel', n=8)
        for sgn in (1, -1):
            for y in (y0, lerp(y0, L.yb - .2, .5), L.yb - .2):
                t_ = pul(y, gw_h)
                bx = min(t_[0], L.half(y) - .05)
                P.cyl((sgn * bx, y, L.sheer(y) + .02), (sgn * t_[0], y, t_[2]), .0125, 'steel', n=8)
                P.cyl((sgn * bx, y, L.sheer(y) + .02), (sgn * bx, y, L.sheer(y) + .045), .03, 'steel', n=10)
        make('pulpit', P)
        # pushpit: two halves with a gate in the middle
        P = Part()
        ya = L.ys + .12
        y1 = L.ys + B.get('pushpit_len', 1.4)
        gate = B.get('gate', .45)
        for sgn in (1, -1):
            side = [rail_pt(y, gw_h) for y in np.linspace(y1, ya + .25, 5)]
            cx_ = L.half(ya) - rail_in
            topl = side + [(cx_ - .12, ya, L.sheer(ya) + .03 + gw_h), (gate, ya, L.sheer(ya) + .03 + gw_h)]
            P.tube([(sgn * x, y, z) for (x, y, z) in topl], .0135, 'steel', n=8)
            midl = [(x, y, z - gw_h * .5) for (x, y, z) in topl]
            P.tube([(sgn * x, y, z) for (x, y, z) in midl], .011, 'steel', n=6)
            zg = L.sheer(ya) + .03
            P.cyl((sgn * gate, ya, zg + gw_h * .78), (sgn * gate, ya + .34, L.sheer(ya + .34) + .035), .010, 'steel', n=6)      # gate brace
            P.cyl((sgn * gate, ya + .34, L.sheer(ya + .34) + .03), (sgn * gate, ya + .34, L.sheer(ya + .34) + .05), .024, 'steel', n=8)
            if B.get('stern_seats'):
                # a slatted teak perch in each quarter, hung between the pushpit rails
                sx0, sx1 = cx_ - .46, cx_ - .02; sz = zg + gw_h * .5 + .012
                for k_ in range(5):
                    yk = ya + .03 + k_ * .075
                    x1_ = min(sx1, L.half(yk) - rail_in - .01)
                    P.box((sgn * (sx0 + x1_) / 2, yk, sz), (x1_ - sx0, .06, .018), 'teak_dark', bevel=.004)
                P.cyl((sgn * sx0, ya, sz - .012), (sgn * sx0, ya + .36, sz - .012), .010, 'steel', n=6)
                P.cyl((sgn * sx0, ya + .36, sz - .012), (sgn * (L.half(ya + .36) - rail_in), ya + .36, sz - .012), .010, 'steel', n=6)
            for (x, y, z) in (side[0], side[2], (cx_ - .12, ya, 0), (gate, ya, 0)):
                zb = L.sheer(y) + .03
                P.cyl((sgn * x, y, zb), (sgn * x, y, zb + gw_h), .0125, 'steel', n=8)
                P.cyl((sgn * x, y, zb), (sgn * x, y, zb + .025), .03, 'steel', n=10)
        make('pushpit', P)
        P = Part()
        st_ys = list(np.linspace(y1 + .9, y0 - .9, B.get('stanchions', 5)))
        for y in st_ys:
            for sgn in (1, -1):
                b = rail_pt(y)
                stanchion(P, (sgn * b[0], y, b[2] - .02), gw_h)
        make('stanchions', P)
        P = Part()
        for sgn in (1, -1):
            for hh in (gw_h, gw_h * .5):
                path = [rail_pt(y, hh - .012) for y in [y1] + st_ys + [y0]]
                P.tube([(sgn * x, y, z) for (x, y, z) in path], .004, 'steel', n=5)
        make('guardwires', P)

    # ---- jackstays (orange webbing along both side decks)
    if B.get('jackstays', True):
        jy0, jy1 = C['y0'] + .5, L.yb - B.get('pulpit_len', 1.5) - .1
        for nm, sgn in (('jackstay_p', -1), ('jackstay_s', 1)):
            P = Part()
            path = []
            for y in np.linspace(jy0, jy1, 28):
                x = max(0.05, L.half(y) - .24)
                path.append((sgn * x, y, DZ(x, y) + .012))
            P.tube(path, .022, 'orange', n=6, ry=.004)
            for p in (path[0], path[-1]):
                P.torus((p[0], p[1], p[2] + .01), .022, .006, 'steel', n=10, m=5, plane='yz')
            make(nm, P)
            anchor(f'a_jackstay_{nm[-1]}0', path[0]); anchor(f'a_jackstay_{nm[-1]}1', path[-1])

    # ---- cleats
    cl = {}
    cl_pos = {'bow': L.yb - B.get('cleat_bow', .9), 'mid': B.get('cleat_mid', 0.0), 'stern': L.ys + B.get('cleat_stern', .45)}
    for k, y in (cl_pos.items() if B.get('cleats', True) else []):
        if k == 'mid' and not B.get('mid_cleats', True):
            continue
        for sd, sgn in (('p', -1), ('s', 1)):
            x = L.half(y) - .16
            P = Part(); cleat(P, (sgn * x, y, L.sheer(y) + .03), L=.26 * big ** .5)
            if k != 'mid' and B.get('fairleads', True):      # a closed chock on the rail for the mooring line
                ckx = L.half(y) - .045; cky = y + (.22 if k == 'bow' else -.2); ckz = L.sheer(cky) + .045
                ckx = L.half(cky) - .045
                P.box((sgn * ckx, cky, ckz - .012), (.05, .15, .014), 'steel', bevel=.004)
                for e_ in (-1, 1):
                    P.tube([(sgn * ckx, cky + e_ * .062, ckz - .01), (sgn * ckx, cky + e_ * .066, ckz + .022), (sgn * ckx, cky + e_ * .02, ckz + .034)], .009, 'steel', n=6)
            make(f'cleat_{k}_{sd}', P, pivot=(sgn * x, y, L.sheer(y) + .03))
            anchor(f'a_cleat_{k}_{sd}', (sgn * x, y, L.sheer(y) + .08))

    # ---- companionway, sprayhood, hatches, handrails
    cwy = C['y1']
    roof_z = DZ(0, cwy + .2)
    P = Part()
    hw = B.get('hatch_w', .36)
    HAS_CW = B.get('companionway', True)
    _op = B.get('hatch_open', 0.0)
    rbox(P, (0, cwy + .42 + _op, roof_z + .025), (hw * 2 + .08, .86, .04), 'acrylic', r=.016, n=8)       # sliding hatch
    if _op:
        P.box((0, cwy + _op / 2 + .01, roof_z + .012), (hw * 2 - .02, _op, .012), 'interior')      # looking down into the cabin
    if not _op:
        P.box((0, cwy + .02, roof_z + .03), (hw * 2 + .1, .05, .055), 'gelcoat', bevel=.012)            # hatch front lip
    P.tube([(-.09, cwy + .1, roof_z + .045), (-.09, cwy + .1, roof_z + .075), (.09, cwy + .1, roof_z + .075), (.09, cwy + .1, roof_z + .045)], .008, 'steel', n=6)  # pull handle
    _wb0 = C['sole_z'] + C.get('sill', .32); _wbh = roof_z - _wb0
    for _k in ((1,) if _op else (1, 2)):
        P.box((0, cwy - .026, _wb0 + _wbh * _k / 3), (hw * 2, .006, .012), 'black')               # washboard seams
    for _k in range(0 if _op else 4):
        P.box((0, cwy - .027, _wb0 + _wbh * .78 + _k * .022), (.22, .006, .008), 'black')         # vent louvres
    P.tube([(-.07, cwy - .024, _wb0 + _wbh * .5), (-.07, cwy - .05, _wb0 + _wbh * .5), (.07, cwy - .05, _wb0 + _wbh * .5), (.07, cwy - .024, _wb0 + _wbh * .5)], .006, 'steel', n=6)
    P.box((0, cwy - .075, _wb0 + .012), (hw * 2 + .06, .1, .012), 'teak_dark', bevel=.004)         # teak step pad on the bridge deck
    for sgn in (1, -1):
        P.box((sgn * (hw + .06), cwy + .75, roof_z + .02), (.04, 1.5, .035), 'gelcoat', bevel=.01)  # hatch rails
    if _op:      # top washboard out: a dark way down, with the first two steps of the ladder catching the light
        P.box((0, cwy - .012, _wb0 + _wbh / 3), (hw * 2, .024, _wbh * 2 / 3), 'acrylic')
        P.box((0, cwy - .021, _wb0 + _wbh * 5 / 6), (hw * 2, .006, _wbh / 3), 'interior')
        P.box((0, cwy - .012, _wb0 + _wbh * 2 / 3 + .006), (hw * 2, .03, .012), 'teak_dark', bevel=.003)
        for _k, _w in ((0, .62), (1, .5)):
            P.box((0, cwy - .026, _wb0 + _wbh * (.72 + .1 * _k)), (hw * 2 * _w, .004, .018), 'teak_dark')
    else:
        P.box((0, cwy - .012, lerp(C['sole_z'] + C.get('sill', .32), roof_z, .5)), (hw * 2, .024, roof_z - C['sole_z'] - C.get('sill', .32)), 'acrylic')  # washboards
    for sgn in (1, -1):
        P.box((sgn * (hw + .025), cwy - .015, lerp(C['sole_z'] + C.get('sill', .32), roof_z, .5)), (.05, .04, roof_z - C['sole_z'] - C.get('sill', .32) + .02), 'gelcoat')
    P.box((0, cwy - .03, C['sole_z'] + C.get('sill', .32) / 2), (hw * 2 + .1, .05, C.get('sill', .32)), 'gelcoat', bevel=.01)   # bridge deck step
    if HAS_CW:
        make('companionway', P)
    if B.get('instruments', True) and roof_z - C['sole_z'] > .9:
        P = Part()
        for k, x in enumerate((hw + .22, hw + .42)):
            rbox(P, (x, cwy - .0, roof_z - .2), (.15, .05, .15), 'black', r=.012, n=8)
            P.box((x, cwy - .024, roof_z - .2), (.12, .004, .12), 'glass')
        rbox(P, (-(hw + .32), cwy - .0, roof_z - .22), (.3, .05, .2), 'black', r=.012, n=8)      # chart plotter, with the MOB button on it
        P.box((-(hw + .32), cwy - .024, roof_z - .21), (.26, .004, .15), 'glass')
        P.cyl((-(hw + .2), cwy - .02, roof_z - .3), (-(hw + .2), cwy - .034, roof_z - .3), .014, 'red', n=10)
        make('instruments', P)
    if B.get('saildrive'):
        sy = B['saildrive']
        P = Part()
        zt = L.keel(sy)
        foil_loft(P, [(sy + .12, zt + .03, .22, .22), (sy + .1, zt - .42, .18, .2)], 'lead')
        P.sphere((0, sy - .02, zt - .4), .06, 'lead', n=10, sy=2.2)
        for sgn in (1, -1):
            P.box((0, sy - .14, zt - .4 + sgn * .11), (.012, .07, .2), 'yellow')
        make('propeller', P, pivot=(0, sy - .15, zt - .4))
    if B.get('sprayhood'):
        P = Part()
        S = B['sprayhood']
        rows = []
        for u in np.linspace(0, 1, 15):
            y = lerp(cwy + S['len'], cwy - .1, u)
            hgt = S['h'] * math.sin(math.pi / 2 * u) ** .8
            w = lerp(S['w'] * .92, S['w'], u)
            row = []
            for a in np.linspace(0, math.pi, 29):
                x = w * math.cos(a)
                zb = DZ(abs(x), max(y, cwy + .06))
                row.append((x, y, zb + .02 + hgt * math.sin(a) ** .55))
            rows.append(row)
        def smats(i, j):
            front = 1 <= i <= 10 and 5 <= j <= 23 and j != 14     # two big front panels with a canvas centre seam
            side = 10 <= i <= 12 and (2 <= j <= 4 or 24 <= j <= 26)
            return 'clear' if (front or side) else 'canvas'
        P.grid(rows, 'canvas', mats=smats)
        # the aft hoop (stainless) you hold on to
        P.tube([(p[0], p[1] - .02, p[2] + .012) for p in rows[-1]], .013, 'steel', n=8)
        P.tube([(p[0], p[1], p[2] + .008) for p in rows[8]], .011, 'canvas', n=6)
        make('sprayhood', P, sharp=60)
    for (nm, hy, hs) in B.get('hatches', []):
        P = Part()
        hz = DZ(0, hy)
        rbox(P, (0, hy, hz + .012), (hs + .09, hs + .09, .03), 'alu', r=.012, n=8)       # moulded upstand
        rbox(P, (0, hy, hz + .034), (hs + .05, hs + .05, .03), 'alu', r=.014, n=8)
        rbox(P, (0, hy, hz + .046), (hs - .03, hs - .03, .012), 'acrylic', r=.005, n=8)
        for sx in (-1, 1):
            P.box((sx * hs * .3, hy + hs / 2 + .03, hz + .04), (.05, .03, .025), 'alu', bevel=.006)   # hinges (forward)
            P.cyl((sx * hs * .3, hy - hs / 2 + .04, hz + .05), (sx * hs * .3, hy - hs / 2 + .04, hz + .062), .018, 'alu', n=10)  # dogs
        make(nm, P)
    if B.get('handrails'):
        P = Part()
        a, b = B['handrails']
        for sgn in (1, -1):
            path = []
            ysr = list(np.linspace(a, b, 9))
            for y in ysr:
                rt = (y - R['y0']) / (R['y1'] - R['y0'])
                rw = interp(rt, [0, .55, 1], [R['w_aft'], R['w_mid'], R['w_fwd']]) - .1
                path.append((sgn * rw, y, DZ(rw, y) + .06))
            P.tube(path, .014, 'steel', n=6)
            for p in path[::2]:
                P.cyl((p[0], p[1], p[2] - .06), p, .011, 'steel', n=6)
        make('handrails', P)

    # ---- winches, clutches, tracks, traveller
    wn = B['winches']
    for nm, (x, y, Rw) in wn.items():
        P = Part()
        z = DZ(abs(x), y)
        h = winch(P, (x, y, z), Rw)
        make(nm, P, pivot=(x, y, z))
        anchor('a_' + nm, (x, y, z + h))
    for nm, (x, y, n) in B.get('clutches', {}).items():
        P = Part(); z = DZ(abs(x), y)
        clutch_bank(P, (x, y, z), n)
        make(nm, P, pivot=(x, y, z))
        anchor('a_clutch_' + nm[-1], (x, y, z + .08))
    T = B.get('tracks')
    if T:
        for sd, sgn in (('p', -1), ('s', 1)):
            P = Part()
            x = T['x']
            pts = [(sgn * x, y, DZ(x, y) + .012) for y in np.linspace(T['y0'], T['y1'], 6)]
            F.track(P, pts)
            make(f'track_{sd}', P)
            cy_ = T['car']
            cz_ = DZ(x, cy_)
            P = Part()
            F.car(P, (sgn * x, cy_, cz_ + .012), sgn)
            make(f'car_{sd}', P, pivot=(sgn * x, cy_, cz_ + .012))
            anchor(f'a_car_{sd}', (sgn * x, cy_, cz_ + .09), parent=f'car_{sd}')
    TR = B.get('traveller')
    if TR:
        P = Part()
        ty, tw = TR['y'], TR['w']
        tz = (DZ(tw, ty) if TR.get('straight') else max(DZ(0, ty), DZ(tw, ty))) + TR.get('raise', 0.0)
        pts = [(x, ty, (tz if TR.get('straight') else DZ(abs(x), ty) + TR.get('raise', 0.0)) + .03) for x in np.linspace(-tw, tw, 9)]
        P.tube(pts, .024, 'alu', n=4, ry=.012)
        for sgn in (1, -1):
            rbox(P, (sgn * tw, ty, pts[0][2] + .015), (.06, .08, .06), 'black', r=.015, n=8)
            rbox(P, (sgn * (tw + .07), ty, pts[0][2] + .0), (.05, .05, .035), 'red' if sgn < 0 else 'green', r=.01, n=8)   # control-line cleats
        make('traveller', P)
        P = Part()
        rbox(P, (0, ty, tz + .06), (.2, .09, .05), 'alu_dark', r=.014, n=10)
        for sx_ in (-.1, .1):
            P.lathe([(.001, -.01), (.03, -.01), (.024, 0), (.03, .01), (.001, .01)], (sx_, ty, tz + .06), 'black', n=12, axis='y')
        P.torus((0, ty, tz + .11), .03, .008, 'steel', n=14, m=6, plane='xz')
        make('traveller_car', P, pivot=(0, ty, tz + .03))
        anchor('a_mainsheet_deck', (0, ty, tz + .13), parent='traveller_car')
    else:
        ms = B['mainsheet_deck']
        anchor('a_mainsheet_deck', (ms[0], ms[1], DZ(abs(ms[0]), ms[1]) + ms[2]))

    # ---- helm: wheel(s) + pedestal, or tiller
    H = B['helm']
    sole = C['sole_z']
    if H['type'] == 'wheel':
        P = Part(); PB = Part(); PT = Part()
        for nm, x in H['wheels']:
            hub = (x, H['y'], sole + H['hub_h'])
            Pw = Part(); wheel(Pw, hub, H['r'])
            make(nm, Pw, pivot=hub, rot=(math.radians(-H.get('rake', 8)), 0, 0))
            # pedestal
            F.pedestal(P, PB, x, H['y'], sole, hub[2], H.get('pod', True))
            P.tube([(x - .3, H['y'] + .16, sole), (x - .3, H['y'] + .16, hub[2] + .32), (x - .22, H['y'] + .16, hub[2] + .42), (x + .22, H['y'] + .16, hub[2] + .42),
                    (x + .3, H['y'] + .16, hub[2] + .32), (x + .3, H['y'] + .16, sole)], .0135, 'steel', n=8)   # guard rail / grab bar
            anchor('a_helm' + nm[5:], (x, H['y'] - .55, sole))
            anchor('a_eye_helm' + nm[5:], (x, H['y'] - .5, sole + 1.65))
        tx = H['wheels'][-1][1] + .16
        rbox(PT, (tx, H['y'] + .1, sole + H['hub_h'] - .08), (.05, .1, .12), 'black', r=.015, n=8)
        PT.cyl((tx + .03, H['y'] + .1, sole + H['hub_h'] - .08), (tx + .04, H['y'] + .02, sole + H['hub_h'] + .1), .01, 'steel', n=6)
        PT.sphere((tx + .04, H['y'] + .02, sole + H['hub_h'] + .1), .022, 'red', n=8)
        make('pedestal', P); make('binnacle', PB)
        make('throttle', PT, pivot=(tx + .03, H['y'] + .1, sole + H['hub_h'] - .08))
        anchor('a_throttle', (tx + .04, H['y'] + .02, sole + H['hub_h'] + .1))
        if len(H['wheels']) > 1:
            anchor('a_helm', (H['wheels'][-1][1], H['y'] - .55, sole)); anchor('a_eye_helm', (H['wheels'][-1][1], H['y'] - .5, sole + 1.65))
    else:
        Rr = B['rudder']
        P = Part()
        hz = L.sheer(L.ys) + .12 if Rr.get('transom') else sole + .55
        hy = Rr['y']
        P.tube([(0, hy, hz), (0, hy + .5, hz + .04), (0, hy + H['len'], hz + .12)], .022, 'teak', n=8)
        P.cyl((0, hy + H['len'], hz + .12), (0, hy + H['len'] + .12, hz + .125), .018, 'black', n=8)
        P.box((0, hy, hz - .1), (.05, .08, .25), 'steel', bevel=.01)
        make('tiller', P, pivot=(0, hy, hz))
        if H.get('ext'):
            P = Part()
            P.cyl((0, hy + H['len'] - .03, hz + .13), (.5, hy + H['len'] - H['ext'] * .6, hz + .2), .011, 'black', n=6)
            P.sphere((.5, hy + H['len'] - H['ext'] * .6, hz + .2), .018, 'black', n=6)
            make('tiller_ext', P, pivot=(0, hy + H['len'] - .03, hz + .13), parent='tiller')
        anchor('a_helm', (H.get('sit_x', .55), hy + H['len'] - .1, sole)); anchor('a_eye_helm', (H.get('sit_x', .55), hy + H['len'] - .1, sole + 1.15))
        anchor('a_throttle', (0, L.ys - .2, L.sheer(L.ys)))

    # ---- swim platform (the fold-down transom panel)
    if B.get('platform'):
        SP = B['platform']
        hz = SP['hinge_z']
        P = Part()
        w = SP['w']
        ty = L.ys - .03
        P.box((0, ty, hz + SP['h'] / 2), (w * 2, .05, SP['h']), 'gelcoat', bevel=.015)
        P.box((0, ty + .028, hz + SP['h'] / 2), (w * 2 - .12, .012, SP['h'] - .1), 'teak')
        for sgn in (-1, 1):
            P.cyl((sgn * (w - .1), ty, hz), (sgn * (w - .25), ty, hz), .02, 'steel', n=8)
        for sgn in (-1, 1):                                   # the boarding ladder, folded against the panel
            P.cyl((sgn * .17 + .55, ty + .05, hz + .12), (sgn * .17 + .55, ty + .05, hz + SP['h'] - .1), .012, 'steel', n=6)
        for k in range(3):
            zz = hz + .2 + k * .22
            P.cyl((.38, ty + .05, zz), (.72, ty + .05, zz), .011, 'steel', n=6)
        make('swim_platform', P, pivot=(0, ty, hz))
        anchor('a_platform', (0, ty - .0, hz + SP['h'] * .5), parent='swim_platform')

    # ---- safety gear
    sx = L.half(L.ys + .3) - rail_in
    sz = L.sheer(L.ys) + .03
    if B.get('liferaft'):
        lx, ly, lz = B['liferaft']
        lz = DZ(abs(lx), ly) + lz
        P = Part()
        rbox(P, (lx, ly, lz + .16), (.74, .46, .27), 'white', r=.09, n=16)
        for dx in (-.2, .2):
            rbox(P, (lx + dx, ly, lz + .16), (.035, .475, .285), 'black', r=.09, n=16)
        P.box((lx, ly, lz + .16), (.75, .47, .012), 'stripe')
        P.box((lx, ly, lz + .01), (.6, .4, .03), 'steel')
        make('liferaft', P)
        anchor('a_liferaft', (lx, ly, lz + .3))
    if B.get('lifebuoy'):
        P = Part()
        c = (sx - .02 if B.get('rails', True) else B['lifebuoy'][0], L.ys + .75 if B.get('rails', True) else B['lifebuoy'][1], sz + .36 if B.get('rails', True) else B['lifebuoy'][2])
        P.torus(c, .2, .055, 'yellow', n=22, m=8, plane='yz', arc=(math.radians(-60), math.radians(240)))
        P.box((c[0], c[1], c[2] + .2), (.125, .08, .03), 'red')
        P.cyl((c[0] - .05, c[1] + .1, c[2] - .25), (c[0] - .05, c[1] + .1, c[2] - .12), .03, 'white', n=8)  # light
        make('lifebuoy', P, pivot=c)
        anchor('a_lifebuoy', c)
    if B.get('danbuoy'):
        P = Part()
        c = (-(sx - .0), L.ys + .2, sz)
        P.cyl(c, (c[0], c[1], c[2] + 2.1), .012, 'white', n=6)
        P.cyl((c[0], c[1], c[2] + .35), (c[0], c[1], c[2] + .75), .05, 'orange', n=10)
        P.box((c[0], c[1] - .1, c[2] + 2.0), (.004, .2, .14), 'orange')
        P.cyl((c[0], c[1], c[2] + .0), (c[0], c[1], c[2] + .12), .03, 'lead', n=8)
        make('danbuoy', P, pivot=c)
    if B.get('epirb'):
        pass
    if B.get('grinders'):
        for i, (x, y) in enumerate(B['grinders']):
            P = Part(); z = DZ(abs(x), y)
            P.cyl((x, y, z), (x, y, z + .03), .16, 'alu_dark', n=16)
            P.cyl((x, y, z), (x, y, z + .78), .1, 'carbon', n=14, r1=.075)
            rbox(P, (x, y, z + .8), (.19, .17, .17), 'alu_dark', r=.05, n=10)
            P.cyl((x, y, z + .3), (x, y, z + .33), .11, 'alu', n=14)
            for sx, sz in ((1, 1), (-1, -1)):
                P.cyl((x, y, z + .8), (x + sx * .16, y, z + .8), .016, 'steel', n=8)
                P.cyl((x + sx * .15, y, z + .8), (x + sx * .15, y + .0, z + .8 + sz * .2), .014, 'alu', n=8)
                P.cyl((x + sx * .14, y, z + .8 + sz * .2), (x + sx * .27, y, z + .8 + sz * .2), .02, 'black', n=10)
            make(f'grinder_{i + 1}', P, pivot=(x, y, z))
            P = Part()
            for sgn in (1, -1):
                P.cyl((x, y, z + .8), (x + sgn * .26, y, z + .8), .014, 'steel', n=6)
                P.cyl((x + sgn * .26, y, z + .8), (x + sgn * .26, y - sgn * .0, z + .8 + sgn * .2), .014, 'steel', n=6)
                P.cyl((x + sgn * .26, y, z + .8 + sgn * .2), (x + sgn * .42, y, z + .8 + sgn * .2), .022, 'black', n=8)
            make(f'grinder_{i + 1}_crank', P, pivot=(x, y, z + .8), parent=f'grinder_{i + 1}')
            anchor(f'a_grinder_{i + 1}', (x, y, z + .8))
    if B.get('outboard'):
        P = Part(); x = B['outboard']; y = L.ys - .18; z = L.sheer(L.ys) - .05
        P.box((x, y, z + .2), (.22, .3, .3), 'black', bevel=.06)
        P.cyl((x, y - .02, z + .05), (x, y - .02, z - .95), .04, 'alu_dark', n=8)
        P.box((x, y - .05, z - .98), (.05, .2, .16), 'alu_dark', bevel=.02)
        P.cyl((x, y + .1, z + .22), (x, y + .5, z + .25), .015, 'black', n=6)
        make('outboard', P)

    if B.get('table') and 'seat_h' in C:
        P = Part()
        seat = sole + C['seat_h']
        for sgn in (1, -1):
            F.locker_lid(P, sgn * (C['sole_w'] + .1), sgn * (C['seat_w'] - .08), C['y1'] - .35, C['helm_y'] + .35, seat + .001)
        # engine panel low on the starboard seat front by the helm, shore-power inlet on the port coaming
        rbox(P, (C['sole_w'] + .012, C['helm_y'] + .55, sole + .24), (.02, .26, .16), 'black', r=.008, n=8)
        rbox(P, (C['sole_w'] + .0, C['helm_y'] + .55, sole + .25), (.006, .2, .09), 'glass', r=.002, n=8)
        P.cyl((C['sole_w'] - .004, C['helm_y'] + .47, sole + .19), (C['sole_w'] + .02, C['helm_y'] + .47, sole + .19), .012, 'red', n=10)
        P.lathe([(.001, 0), (.05, 0), (.05, .012), (.04, .02), (.001, .02)], (-(C['seat_w'] + .05), C['helm_y'] + .3, seat + .22), 'white', n=14, axis='x')
        make('cockpit_lockers', P)
    # ---- cockpit table (its own part: a scene may hide it), a winch handle in its pocket, mainsheet blocks
    if B.get('table'):
        ty0, ty1 = B['table']
        P = Part()
        tzz = sole + .68
        rbox(P, (0, (ty0 + ty1) / 2, tzz), (.36, ty1 - ty0, .035), 'teak_dark', r=.014, n=10)
        for sgn in (1, -1):
            rbox(P, (sgn * .195, (ty0 + ty1) / 2, tzz - .2), (.028, ty1 - ty0 - .04, .4), 'teak_dark', r=.012, n=10)       # the leaves, folded down
        for yy in (ty0 + .14, ty1 - .14):
            rbox(P, (0, yy, sole + .33), (.16, .09, .66), 'gelcoat', r=.03, n=10)
        P.tube([(0, ty0 + .02, tzz + .02), (0, ty0 - .06, tzz + .16), (0, ty0 - .06, tzz + .2), (0, ty1 + .06, tzz + .2), (0, ty1 + .06, tzz + .16), (0, ty1 - .02, tzz + .02)], .012, 'steel', n=6)
        make('cockpit_table', P)
    if B.get('winches'):
        wp = B['winches'].get('winch_primary_p')
        hp = (wp[0] + .16, wp[1] + .45, sole + C['seat_h'] + .22)     # in a pocket on the inside of the port coaming
        P = Part()
        P.box((hp[0], hp[1], hp[2] - .11), (.02, .1, .2), 'black', bevel=.004)          # the pocket
        P.cyl(hp, (hp[0], hp[1], hp[2] + .03), .012, 'steel', n=8)                         # stud
        P.box((hp[0], hp[1] + .125, hp[2] + .04), (.035, .27, .018), 'red', bevel=.006)   # arm
        P.cyl((hp[0], hp[1] + .25, hp[2] + .04), (hp[0], hp[1] + .25, hp[2] + .15), .017, 'black', n=10)   # grip
        make('winch_handle', P, pivot=hp)
        anchor('a_winch_handle', hp)
    block = F.block
    P = Part(); block(P, (0, B['mainsheet_boom_y'], gz - bh / 2 - .05), .04 * big ** .5); make('mainsheet_block', P, pivot=(0, B['mainsheet_boom_y'], gz - bh / 2), parent='boom')

    # ---- D-rings (clip-on points)
    for i, (x, y) in enumerate(B.get('drings', [])):
        z = DZ(abs(x), y)
        P = Part()
        P.box((x, y, z + .004), (.06, .035, .008), 'steel')
        P.torus((x, y, z + .028), .024, .006, 'steel', n=12, m=6, plane='xz')
        make(f'dring_{i + 1}', P, pivot=(x, y, z))
        anchor(f'a_dring_{i + 1}', (x, y, z + .03))

    # ---- mizzen (ketch)
    MZ = B.get('mizzen')
    if MZ:
        zy = MZ['mast_y']; zz = DZ(0, zy); ztop = MZ['masthead_z']; zw, zd = .11, .17
        P = Part()
        rings = []
        for z in [zz, lerp(zz, ztop, .5), ztop - 1.5, ztop]:
            k = 1.0 if z < ztop - 1 else .7
            rings.append([(zw / 2 * k * math.cos(a), zy + zd / 2 * k * math.sin(a), z) for a in np.linspace(0, 2 * math.pi, 12, endpoint=False)])
        P.grid(rings, spar, close_v=True); P.fan(rings[-1], spar)
        P.box((0, zy, zz + .02), (zw + .08, zd + .1, .04), 'alu_dark', bevel=.01)
        make('mizzen_mast', P, pivot=(0, zy, zz))
        zg = MZ['gooseneck_z']; zE = MZ['E']; zgy = zy - zd / 2 - .06
        P = Part()
        P.cyl((0, zgy, zg), (0, zgy - zE, zg), .055, spar, n=10)
        rr = []
        for yy in np.linspace(zgy - .15, zgy - zE + .1, 6):
            rr.append([(.09 * math.cos(a), yy, zg + .05 + .2 * max(0, math.sin(a))) for a in np.linspace(0, math.pi, 6)])
        P.grid(rr, 'canvas')
        make('mizzen_boom', P, pivot=(0, zgy, zg))
        P = Part()
        zs_h, zs_z = MZ['spreader']
        for sgn in (1, -1):
            cxm = L.half(zy - .3) - .1
            tip = (sgn * zs_h, zy - .12, zs_z)
            P.tube([(sgn * zw * .3, zy, zs_z - .04), tip], .035, spar, n=6, ry=.012)
            for a_, b_ in (((sgn * cxm, zy - .3, L.sheer(zy)), tip), (tip, (sgn * zw * .3, zy, ztop - .3)), ((sgn * (cxm - .1), zy + .25, L.sheer(zy)), (sgn * zw * .3, zy, zs_z - .1))):
                P.cyl(a_, b_, wr * .8, 'steel', n=5)
        P.cyl((0, zy - zd, ztop), (0, L.ys + .1, L.sheer(L.ys) + .05), wr * .8, 'steel', n=5)   # mizzen backstay
        make('mizzen_shrouds', P)
        anchor('a_mizzen_masthead', (0, zy, ztop)); anchor('a_mizzen_tack', (0, zgy - .05, zg + .08)); anchor('a_mizzen_head', (0, zy - zd / 2 - .05, zg + .08 + MZ['P']))
        anchor('a_mizzen_boom_end', (0, zgy - zE, zg), 'mizzen_boom'); anchor('a_mizzen_clew', (0, zgy - zE + .1, zg + .08), 'mizzen_boom')
        anchor('a_mizzen_sheet_boom', (0, zgy - zE + .2, zg - .06), 'mizzen_boom'); anchor('a_mizzen_sheet_deck', (0, L.ys + .35, L.sheer(L.ys) + .08))
    # ---- dinghy fittings
    if B.get('toestraps'):
        P = Part()
        for sgn in (1, -1):
            P.tube([(sgn * .14, C['y0'] + .25, sole + .03), (sgn * .16, lerp(C['y0'], C['y1'], .5), sole + .09), (sgn * .14, C['y1'] - .3, sole + .03)], .028, 'black', n=4, ry=.005)
        make('toestraps', P)
        P = Part(); cy_ = B['mainsheet_deck'][1]
        P.box((0, cy_, sole + .03), (.09, .12, .05), 'black', bevel=.01)
        P.torus((0, cy_, sole + .09), .03, .008, 'steel', n=12, m=6, plane='yz')
        for sgn in (1, -1):
            P.box((sgn * .022, cy_ - .07, sole + .065), (.025, .05, .02), 'red')
        make('camcleat', P)
    # ---- navigation lights (each its own part, so a night lesson can light them)
    def lamp(name, c, mat, r=.035):
        P = Part(); P.cyl((c[0], c[1], c[2] - r), (c[0], c[1], c[2] + r), r, 'black', n=10); P.sphere(c, r * .95, mat, n=8, sz=.9); make(name, P, pivot=c); anchor('a_' + name, c)
    if not B.get('lights', True):
        lamp = lambda *a, **k: None
    if B.get('rails', True):
        py_ = L.yb - .22
        lamp('light_port', (-(L.half(py_) - rail_in) - .0, py_, L.sheer(py_) + gw_h * .5 + .08), 'red')
        lamp('light_stbd', ((L.half(py_) - rail_in), py_, L.sheer(py_) + gw_h * .5 + .08), 'green')
        lamp('light_stern', (B.get('gate', .45) + .08, L.ys + .12, L.sheer(L.ys) + gw_h + .06), 'white')
    else:
        lamp('light_port', (-.06, L.yb - .12, bow_z + .08), 'red', .025); lamp('light_stbd', (.06, L.yb - .12, bow_z + .08), 'green', .025)
        lamp('light_stern', (0.2, L.ys + .05, L.sheer(L.ys) + .08), 'white', .025)
    lamp('light_steaming', (0, my + md / 2 + .04, lerp(gz, top, .42)), 'white', .04)
    lamp('light_masthead', (0, my, top + .08), 'white', .04)
    # deck organisers: where the halyards turn aft at the foot of the mast
    P = Part()
    for sgn in ((1, -1) if B.get('organisers', True) else ()):
        ox = sgn * (mw / 2 + .22)
        P.box((ox, my - .05, mz + .02), (.3, .12, .035), 'alu_dark', bevel=.01)
        for k in range(3):
            P.cyl((ox + (k - 1) * .09, my - .05, mz + .035), (ox + (k - 1) * .09, my - .05, mz + .06), .035, 'black', n=10)
    make('organisers', P)

    # ---- remaining anchors
    A = anchor
    A('a_masthead', (0, my, top)); A('a_mast_base', (0, my, mz))
    A('a_forestay_top', (0, my + md / 2, ft)); A('a_forestay_bot', (0, fy, fz))
    tack = (0, fy - .02, fz + (.35 if B.get('furler') else .12))
    A('a_jib_tack', tack)
    fr = .94
    A('a_jib_head', (0, lerp(fy, my + md / 2, fr), lerp(fz, ft, fr)))
    if RG.get('inner_y'):
        iy = RG['inner_y']
        A('a_inner_bot', (0, iy, DZ(0, iy) + .08)); A('a_inner_top', (0, my + md / 2, RG['inner_top_z']))
    A('a_main_tack', (0, gy - .06, gz + bh / 2 + .03)); A('a_main_head', (0, my - md / 2 - .06, gz + bh / 2 + RG['P']))
    A('a_boom_end', (0, gy - E, gz), 'boom'); A('a_main_clew', (0, gy - E + .15, gz + bh / 2 + .03), 'boom')
    A('a_mainsheet_boom', (0, B['mainsheet_boom_y'], gz - bh / 2 - .02), 'boom')
    A('a_vang_boom', (0, gy - vb, gz - bh / 2), 'boom'); A('a_vang_mast', (0, gy + .02, vm_z))
    A('a_halyard_exit', (0, my - md / 2 - .02, mz + .12))
    A('a_companionway', (0, cwy - .35, sole)); A('a_foredeck', (0, lerp(R['y1'], L.yb, .45), DZ(0, lerp(R['y1'], L.yb, .45))))
    for sd, sgn in (('p', -1), ('s', 1)):
        x = .55
        A(f'a_mastfoot_{sd}', (sgn * x, my - .1, DZ(x, my - .1)))
        ysd = lerp(C['y1'], my, .5)
        x = L.half(ysd) - .32
        A(f'a_sidedeck_{sd}', (sgn * x, ysd, DZ(x, ysd)))
        for k, f in ((1, .3), (2, .68)):
            ys_ = lerp(C['y1'], max(C['helm_y'], C['y0'] + .5), f)     # tiller boats have no helm station: stay inside the well
            xs_ = lerp(C['sole_w'], C['seat_w'], .55)
            A(f'a_seat_{sd}{k}', (sgn * xs_, ys_, sole + C['seat_h']))
        if B.get('rails', True):
            for k, f in enumerate((.12, .37, .62, .87)):
                y = lerp(L.ys + 1.6, L.yb - 2.2, f)
                p = rail_pt(y, gw_h)
                A(f'a_fender_{sd}{k + 1}', (sgn * p[0], y, p[2]))
        else:
            for k, f in enumerate((.25, .75)):
                y = lerp(L.ys + .8, L.yb - 1.2, f)
                A(f'a_fender_{sd}{k + 1}', (sgn * (L.half(y) - .05), y, L.sheer(y) + .03))
        A(f'a_spreader_{sd}', (sgn * sp_tips[0][0], sp_tips[0][1], sp_tips[0][2]))
        A(f'a_shroud_{sd}', (sgn * cx, cy, cz + .05))
    A('a_bow', (0, L.yb, bow_z + .03)); A('a_stern', (0, L.ys, L.sheer(L.ys)))
    A('a_backstay_bot', (0, by, bz + .05))
    A('a_anchor', (0, L.yb + .3, bow_z)); A('a_chain_exit', (0, L.yb + .32, bow_z + .08))
    A('a_furler', (0, fy, fz - .04))
    A('a_mob_button', (-(B.get('hatch_w', .36) + .2), cwy - .034, roof_z - .3) if (B.get('instruments', True) and roof_z - C['sole_z'] > .9) else (.25, cwy - .02, sole + .5))
    A('a_snakepit', (0, my - 1.2, DZ(0, my - 1.2)))

    fallback_anchors(B, L)
    bpy.context.view_layer.update()
    return B, L


def fallback_anchors(B, L):
    """Every boat answers for every contract anchor: where a boat lacks the fitting, the anchor sits where it would be."""
    bpy.context.view_layer.update()
    pos = lambda n: tuple(OBJS[n].matrix_world.translation)
    def ensure(name, p):
        if name not in OBJS:
            anchor(name, p if not isinstance(p, str) else pos(p))
    sole = B['cockpit']['sole_z'] if 'cockpit' in B else B['sole_z']
    st = pos('a_stern'); cw = pos('a_companionway'); mb = pos('a_mast_base')
    ensure('a_platform', (0, L.ys - .05, 0.35))
    ensure('a_liferaft', (0, st[1] + .5, st[2]))
    ensure('a_lifebuoy', (0.4, st[1] + .3, st[2] + .2))
    ensure('a_dring_1', (-.3, cw[1], sole + .03)); ensure('a_dring_2', (.3, cw[1], sole + .03))
    for sd, sgn in (('p', -1), ('s', 1)):
        ensure(f'a_winch_primary_{sd}', (sgn * (L.half(cw[1] - 1) - .2), cw[1] - 1, L.sheer(cw[1] - 1) + .1))
        ensure(f'a_winch_halyard_{sd}', f'a_winch_halyard_{"s" if sd == "p" else "p"}' if f'a_winch_halyard_{"s" if sd == "p" else "p"}' in OBJS else (sgn * .25, mb[1] - .3, mb[2] + .1))
        ensure(f'a_clutch_{sd}', f'a_clutch_{"s" if sd == "p" else "p"}' if f'a_clutch_{"s" if sd == "p" else "p"}' in OBJS else (sgn * .25, mb[1] - .5, mb[2] + .05))
        sdk = pos(f'a_sidedeck_{sd}')
        ensure(f'a_jackstay_{sd}0', (sdk[0], cw[1], sdk[2])); ensure(f'a_jackstay_{sd}1', (sgn * .25, pos('a_foredeck')[1], pos('a_foredeck')[2]))
        for k in range(1, 5):
            ensure(f'a_fender_{sd}{k}', f'a_fender_{sd}{min(k, 2)}' if f'a_fender_{sd}{min(k, 2)}' in OBJS else sdk)
        for k in ('bow', 'mid', 'stern'):
            y = {'bow': L.yb - .5, 'mid': 0.0, 'stern': L.ys + .3}[k]
            ensure(f'a_cleat_{k}_{sd}', (sgn * (L.half(y) - .1), y, L.sheer(y) + .05))
    ensure('a_backstay_bot', 'a_stern')


# ---------------------------------------------------------------- ambient occlusion into vertex colours
def bake_ao(samples=20, dist=1.6, floor=0.3):
    t0 = time.time()
    dg = bpy.context.evaluated_depsgraph_get()
    V, F = [], []
    meshes = [o for o in bpy.context.scene.objects if o.type == 'MESH']
    for o in meshes:
        if o.name in ('forestay', 'backstay', 'shrouds', 'guardwires', 'innerforestay', 'runner_p', 'runner_s'):
            continue
        base = len(V)
        mw = o.matrix_world
        V.extend([mw @ v.co for v in o.data.vertices])
        F.extend([[base + i for i in p.vertices] for p in o.data.polygons])
    tree = BVHTree.FromPolygons(V, F, epsilon=0.0)
    rng = np.random.default_rng(3)
    # cosine-weighted directions in a +Z hemisphere
    u1, u2 = rng.random(samples), rng.random(samples)
    r, ph = np.sqrt(u1), 2 * np.pi * u2
    hemi = np.stack([r * np.cos(ph), r * np.sin(ph), np.sqrt(1 - u1)], 1)
    total = 0
    for o in meshes:
        me = o.data
        mw = o.matrix_world
        nm = mw.to_3x3().inverted().transposed()
        col = me.color_attributes.new('Col', 'FLOAT_COLOR', 'CORNER')
        cache = {}
        vals = np.ones((len(me.loops), 4), np.float32)
        thin = o.name in ('forestay', 'backstay', 'shrouds', 'guardwires', 'innerforestay', 'runner_p', 'runner_s')
        np_ = len(me.polygons)
        alb = np.ones((np_, 3), np.float32)
        for k, nm_ in enumerate(('alb_r', 'alb_g', 'alb_b')):
            at = me.attributes.get(nm_)
            if at:
                buf = np.zeros(np_, np.float32); at.data.foreach_get('value', buf); alb[:, k] = buf
        if thin:
            for p in me.polygons:
                for li in p.loop_indices:
                    vals[li, :3] = alb[p.index]
        if not thin:
            cn = me.corner_normals     # the shading normal at each corner: smooth across soft edges, split at sharp ones
            for p in me.polygons:
                for li in p.loop_indices:
                    vi = me.loops[li].vertex_index
                    n = (nm @ cn[li].vector).normalized()
                    key = (vi, round(n.x, 1), round(n.y, 1), round(n.z, 1))
                    ao = cache.get(key)
                    if ao is None:
                        t = n.cross(Vector((0, 0, 1)) if abs(n.z) < .9 else Vector((1, 0, 0))).normalized()
                        b = n.cross(t)
                        pw = mw @ me.vertices[vi].co
                        # start a touch off the surface, pulled slightly towards the face centre
                        pc = mw @ p.center
                        org = pw + (pc - pw) * 0.06 + n * 0.012
                        hit = 0.0
                        for (hx, hy, hz) in hemi:
                            d = t * hx + b * hy + n * hz
                            res = tree.ray_cast(org, d, dist)
                            if res[0] is not None:
                                hit += 1.0 - 0.5 * (res[3] / dist)
                        ao = 1.0 - hit / samples
                        ao = floor + (1 - floor) * ao ** 1.25
                        cache[key] = ao
                        total += 1
                    vals[li, :3] = ao * alb[p.index]
        col.data.foreach_set('color', vals.ravel())
        me.color_attributes.active_color = col
        me.color_attributes.render_color_index = me.color_attributes.find('Col')
    print(f'AO: {total} samples points in {time.time() - t0:.1f}s')


def export(boat_id, B, L, compress=True):
    os.makedirs(OUT, exist_ok=True)
    raw = os.path.join('/tmp', f'{boat_id}_raw.glb')
    bpy.ops.export_scene.gltf(filepath=raw, export_format='GLB', export_yup=True, export_apply=False,
                              export_vertex_color='ACTIVE', export_all_vertex_colors=False, export_active_vertex_color_when_no_material=True,
                              export_normals=True, export_texcoords=True, export_image_format='JPEG', export_jpeg_quality=88, export_materials='EXPORT', export_cameras=False, export_lights=False,
                              export_extras=False, export_animations=False, export_skins=False, export_morph=False)
    dst = os.path.join(OUT, f'{boat_id}.glb')
    tmp = dst + '.tmp.glb'
    ok = False
    if compress:
        r = subprocess.run(['npx', 'gltfpack', '-i', raw, '-o', tmp, '-cc', '-kn', '-km', '-ke', '-vp', '15', '-vn', '10', '-vc', '12'], cwd=ROOT, capture_output=True, text=True)
        ok = r.returncode == 0 and os.path.exists(tmp)
        if not ok:
            print('gltfpack failed:', r.stdout, r.stderr)
    if not ok:
        import shutil; shutil.copy(raw, tmp)
    os.replace(tmp, dst)
    RG = B['rig']
    my = RG['mast_y']
    mz = B['mast_base_z'] if 'mast_base_z' in B else deck_z(B, L, 0, my)
    tris = sum(len(p.vertices) - 2 for o in bpy.context.scene.objects if o.type == 'MESH' for p in o.data.polygons)
    meta = {
        'id': boat_id, 'loa': round(L.yb - L.ys + B.get('bowsprit', 0), 2), 'hullLength': round(L.yb - L.ys, 2), 'lwl': B.get('lwl', round((L.yb - L.ys) * .95, 2)), 'beam': B['beam'], 'draft': B['draft'],
        'freeboard': round(L.sheer((L.ys + L.yb) / 2), 2), 'mastHeight': RG['masthead_z'], 'I': round(RG['forestay_top_z'] - L.sheer(my), 2), 'J': round(RG['forestay_y'] - my, 2),
        'P': RG['P'], 'E': RG['E'], 'deckY': round(L.sheer(my), 3), 'mastBaseY': round(mz, 3), 'cockpitSoleY': B['cockpit']['sole_z'] if 'cockpit' in B else B['sole_z'], 'displacement': B.get('displacement'),
        'triangles': tris, 'compressed': bool(ok),
        'parts': sorted(o.name for o in bpy.context.scene.objects if o.type == 'MESH'),
        'anchors': {o.name: [round(v, 3) for v in (o.matrix_world.translation.x, o.matrix_world.translation.z, -o.matrix_world.translation.y)] for o in bpy.context.scene.objects if o.type == 'EMPTY'},
    }
    with open(os.path.join(OUT, f'{boat_id}.json'), 'w') as f:
        json.dump(meta, f, indent=1)
    print(f'{boat_id}: {tris} triangles, {os.path.getsize(dst) / 1e6:.2f} MB, compressed={ok}')


if __name__ == '__main__':
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    fast = '--fast' in sys.argv
    for bid in (args or ['cruiser']):
        B, L = build(bid, fast)
        bake_ao(samples=6 if fast else 48)
        export(bid, B, L, compress='--raw' not in sys.argv)
        if '--blend' in sys.argv:
            bpy.ops.wm.save_as_mainfile(filepath=f'/tmp/{bid}.blend')
