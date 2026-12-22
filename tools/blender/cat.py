"""The catamaran: two slim hulls, a bridge deck with a saloon, a trampoline forward, a hardtop over the aft cockpit."""
import math
import numpy as np
import build_boat as bb
from build_boat import make, anchor, Lines, build_hull, foil_loft, winch, cleat, stanchion, wheel, stations
from meshkit import Part, lerp


def build(B):
    L = Lines(B)
    hx = B['hull_x']; RG = B['rig']
    hb = lambda y: L.half(y)
    # ---- hulls, their decks, stub keels and rudders
    P = Part()
    for sgn in (1, -1):
        build_hull(B, L, dx=sgn * hx, into=P)
    make('hull', P, sharp=50)
    D = Part()
    ys = stations(L.ys, L.yb - .05, .3)
    for sgn in (1, -1):
        rows = [[(sgn * hx + f * (hb(y) - .03), y, L.sheer(y) + .04 * (1 - f * f)) for f in np.linspace(-1, 1, 5)] for y in ys]
        D.grid(rows, 'nonskid', flip=True)
        # sugar-scoop steps at each stern
        for k in range(2):
            D.box((sgn * hx, L.ys + .35 + k * .5, L.sheer(L.ys) + .02 + k * .0), (hb(L.ys + .5) * 1.5, .46, .03), 'teak')
    K = Part(); Rd = {}
    for nm, sgn in (('p', -1), ('s', 1)):
        foil_loft(K, [(.9, L.keel(0) + .05, 2.4, .1), (.5, -B['draft'], 1.6, .1)], 'antifoul')
        for i in range(len(K.v) - 0):
            pass
    K2 = Part()
    for sgn in (1, -1):
        Q = Part(); foil_loft(Q, [(.9, L.keel(0) + .05, 2.4, .1), (.5, -B['draft'], 1.6, .1)], 'antifoul')
        Q.v = [(x + sgn * hx, y, z) for (x, y, z) in Q.v]; K2.merge(Q)
        R = Part(); ry = L.ys + .75
        foil_loft(R, [(ry + .15, L.keel(ry) + .02, .5, .13), (ry + .12, -1.1, .32, .12)], 'antifoul')
        R.v = [(x + sgn * hx, y, z) for (x, y, z) in R.v]
        make('rudder_p' if sgn < 0 else 'rudder_s', R, pivot=(sgn * hx, ry, 0))
    make('keel', K2)

    # ---- bridge deck, saloon, cockpit, hardtop
    inx = hx - .55            # inner edge of the hull decks
    sole = B['sole_z']
    y_aft, y_sal0, y_sal1, y_fwd = -4.7, -1.5, 2.6, 3.3
    D.box((0, (y_aft + y_fwd) / 2, sole - .32), (inx * 2 + .3, y_fwd - y_aft, .64), 'gelcoat', bevel=.12)   # the bridge deck itself
    D.box((0, (y_aft + y_sal0) / 2, sole + .012), (inx * 2 - .1, y_sal0 - y_aft - .1, .02), 'teak')           # cockpit sole
    # cockpit seats: a U along the aft beam and port side
    D.box((0, y_aft + .3, sole + .22), (inx * 2 - .2, .5, .44), 'gelcoat', bevel=.03)
    D.box((0, y_aft + .3, sole + .46), (inx * 2 - .3, .44, .05), 'cushion', bevel=.02)
    D.box((-inx + .35, -2.9, sole + .22), (.55, 2.0, .44), 'gelcoat', bevel=.03)
    D.box((-inx + .35, -2.9, sole + .46), (.5, 1.9, .05), 'cushion', bevel=.02)
    D.box((-.5, -3.0, sole + .7), (1.0, 1.3, .05), 'teak', bevel=.01); D.cyl((-.5, -3.0, sole), (-.5, -3.0, sole + .7), .05, 'steel', n=8)   # table
    # saloon: a cabin with a raked front and a band of dark glass all round
    top = sole + 2.05
    sw0, sw1 = inx + .35, inx - .25
    S = Part()
    sec = [(y_sal0, sw0, top), (y_sal1 - .2, sw0 - .1, top), (y_sal1 + .55, sw1 - .2, sole + .95), (y_sal1 + .75, sw1 - .25, sole + .25)]
    rows = []
    for (y, w, zt) in sec:
        zb = sole + .2
        rows.append([(-w, y, zb), (-w, y, zt - .12), (-w + .12, y, zt), (w - .12, y, zt), (w, y, zt - .12), (w, y, zb)])
    S.grid(rows, 'gelcoat', flip=True)
    S.fan(rows[0], 'gelcoat')
    D.merge(S)
    G = Part()
    gz0, gz1 = sole + 1.05, top - .2
    for sgn in (1, -1):
        G.box((sgn * (sw0 + .004), (y_sal0 + y_sal1) / 2 - .1, (gz0 + gz1) / 2), (.012, y_sal1 - y_sal0 - .6, gz1 - gz0), 'glass')
    # raked windscreen
    wsr = [[(-sw0 + .35, y_sal1 - .16, top - .16), (sw0 - .35, y_sal1 - .16, top - .16)], [(-sw1 + .35, y_sal1 + .5, sole + 1.08), (sw1 - .35, y_sal1 + .5, sole + 1.08)]]
    G.grid([[(x, y + .02, z + .02) for (x, y, z) in r] for r in wsr], 'glass')
    G.box((-.2, y_sal0 - .005, sole + 1.1), (1.5, .012, 1.7), 'glass')       # sliding door
    make('windows', G)
    # hardtop over the cockpit on four posts, with the mainsheet traveller on its aft edge
    D.box((0, (y_aft + y_sal0) / 2 - .05, top + .03), (sw0 * 2 + .1, y_sal0 - y_aft + .5, .07), 'gelcoat', bevel=.03)
    for sgn in (1, -1):
        D.cyl((sgn * (sw0 - .1), y_aft + .1, sole + .45), (sgn * (sw0 - .1), y_aft - .05, top), .035, 'gelcoat', n=8)
    make('deck', D, sharp=40)
    Hd = Part(); Hd.box((0, (y_aft + y_sal0) / 2 - .05, top + .068), (sw0 * 2 - .3, y_sal0 - y_aft, .008), 'nonskid'); make('hardtop', Hd)
    T = Part(); ty = y_aft - .12
    T.tube([(-1.6, ty, top + .09), (1.6, ty, top + .09)], .025, 'alu_dark', n=4, ry=.015); make('traveller', T)
    T = Part(); T.box((0, ty, top + .13), (.16, .09, .05), 'black', bevel=.012); make('traveller_car', T, pivot=(0, ty, top + .1))
    anchor('a_mainsheet_deck', (0, ty, top + .18), 'traveller_car')
    # companionway = the saloon door
    Cw = Part(); Cw.box((-.2, y_sal0 - .02, sole + 1.1), (1.6, .03, 1.78), 'alu_dark'); Cw.box((-.2, y_sal0 - .03, sole + 1.1), (1.46, .03, 1.66), 'acrylic'); make('companionway', Cw)

    # ---- trampoline, forward beam, bridle
    N = Part()
    by = 5.25
    N.grid([[(-inx + .25, y_fwd, sole + .15), (inx - .25, y_fwd, sole + .15)], [(-(hx - hb(by) - .0), by, L.sheer(by) - .02), (hx - hb(by), by, L.sheer(by) - .02)]], 'net', flip=True)
    make('trampoline', N)
    Bm = Part()
    Bm.cyl((-hx, by + .08, L.sheer(by) + .02), (hx, by + .08, L.sheer(by) + .02), .08, 'alu', n=12)
    Bm.cyl((0, by + .08, L.sheer(by) + .1), (0, by + .08, L.sheer(by) + .32), .03, 'alu', n=8)   # dolphin striker / forestay chainplate
    make('crossbeam', Bm)
    Br = Part()
    for sgn in (1, -1):
        Br.cyl((sgn * (hx - .2), L.yb - .3, L.sheer(L.yb) - .25), (0, L.yb - .2, .9), .012, 'white', n=5)
    make('bridle', Br)

    # ---- rig (no backstay: the shrouds are swept well aft)
    my, mtop = RG['mast_y'], RG['masthead_z']
    mz = top; B['mast_base_z'] = mz
    mw, md = .17, .28
    M = Part(); rings = []
    for z in [mz, lerp(mz, mtop, .4), mtop - 2.5, mtop]:
        k = 1.0 if z < mtop - 2 else .65
        rings.append([(mw / 2 * k * math.cos(a), my + md / 2 * k * math.sin(a), z) for a in np.linspace(0, 2 * math.pi, 14, endpoint=False)])
    M.grid(rings, 'alu', close_v=True); M.fan(rings[-1], 'alu')
    M.box((0, my, mz + .03), (mw + .12, md + .14, .06), 'alu_dark', bevel=.012)
    M.box((0, my - md / 2 * 1.1, lerp(RG['gooseneck_z'], mtop, .5)), (.028, .014, mtop - RG['gooseneck_z'] - .3), 'alu_dark')
    make('mast', M, pivot=(0, my, mz))
    Sp = Part(); tips = []
    for (z, half) in ((9.5, 1.5), (14.8, 1.2)):
        for sgn in (1, -1):
            tip = (sgn * half, my - .55, z + .04)
            Sp.tube([(sgn * mw * .3, my - .05, z), tip], .05, 'alu', n=8, ry=.016)
        tips.append((half, my - .55, z + .04))
    make('spreaders', Sp)
    gz, E = RG['gooseneck_z'], RG['E']; gy = my - md / 2 - .08
    Bo = Part(); rr = []
    Bo.cyl((0, gy, gz), (0, gy - E, gz), .085, 'alu', n=12)
    for yy in np.linspace(gy - .2, gy - E + .1, 8):
        rr.append([(.15 * math.cos(a), yy, gz + .08 + .34 * max(0, math.sin(a))) for a in np.linspace(0, math.pi, 7)])
    Bo.grid(rr, 'canvas')
    make('boom', Bo, pivot=(0, gy, gz))
    V = Part(); V.cyl((0, gy + .02, mz + .3), (0, gy - 1.5, gz - .09), .03, 'alu_dark', n=8); make('vang', V, pivot=(0, gy, mz + .3), parent='boom')
    fy, ft = RG['forestay_y'], RG['forestay_top_z']; fz = L.sheer(by) + .34
    F = Part(); F.cyl((0, fy, fz), (0, my + md / 2, ft), .013, 'alu', n=6); make('forestay', F)
    Fu = Part(); Fu.lathe([(0.001, 0), (.1, 0), (.1, .02), (.05, .03), (.05, .1), (.1, .11), (.1, .13), (0.001, .13)], (0, fy, fz - .1), 'black', n=16); make('furler', Fu)
    Sh = Part(); cy = my - 1.5; cx = hx + hb(cy) - .12; cz = L.sheer(cy)
    for sgn in (1, -1):
        pts = [(sgn * cx, cy, cz)] + [(sgn * h, y, z) for (h, y, z) in tips] + [(sgn * mw * .3, my, RG['cap_top_z'])]
        for a, b in zip(pts[:-1], pts[1:]):
            Sh.cyl(a, b, .007, 'steel', n=6)
        Sh.cyl((sgn * (cx - .1), cy + .2, cz), (sgn * mw * .3, my, 9.4), .007, 'steel', n=6)
        Sh.cyl((sgn * tips[0][0], tips[0][1], tips[0][2]), (sgn * mw * .3, my, 14.7), .006, 'steel', n=6)
    make('shrouds', Sh)

    # ---- helm station: raised, at the back of the saloon on the starboard side
    hxp, hy, hz = 1.75, y_sal0 - .45, sole + .55
    Pd = Part()
    Pd.box((hxp, hy - .1, sole + hz / 2 - sole / 2 + .0), (1.3, 1.0, hz - sole), 'gelcoat', bevel=.04)       # raised platform
    Pd.box((hxp, y_sal0 - .0, hz + .55), (1.3, .25, 1.1), 'gelcoat', bevel=.04)                              # console
    Pd.box((hxp, hy - .45, hz + .5), (.9, .35, .08), 'cushion', bevel=.03); Pd.cyl((hxp, hy - .45, hz), (hxp, hy - .45, hz + .47), .05, 'steel', n=8)  # helm seat
    Pd.box((hxp - .3, y_sal0 - .13, hz + .95), (.3, .02, .2), 'black'); Pd.box((hxp - .3, y_sal0 - .142, hz + .95), (.26, .004, .16), 'glass')
    make('pedestal', Pd)
    hub = (hxp + .1, y_sal0 - .2, hz + .75)
    W = Part(); wheel(W, hub, .36); make('wheel', W, pivot=hub, rot=(math.radians(-12), 0, 0))
    Th = Part(); Th.box((hxp + .55, y_sal0 - .16, hz + 1.0), (.06, .1, .1), 'black'); Th.cyl((hxp + .55, y_sal0 - .16, hz + 1.0), (hxp + .55, y_sal0 - .22, hz + 1.16), .01, 'steel', n=6)
    Th.sphere((hxp + .55, y_sal0 - .22, hz + 1.16), .02, 'red', n=8); make('throttle', Th, pivot=(hxp + .55, y_sal0 - .16, hz + 1.0))
    anchor('a_throttle', (hxp + .55, y_sal0 - .22, hz + 1.16))
    anchor('a_helm', (hxp + .1, hy - .2, hz)); anchor('a_eye_helm', (hxp + .1, hy - .2, hz + 1.62))
    for nm, x in (('winch_primary_p', hxp - .45), ('winch_primary_s', hxp + .5), ('winch_halyard_s', hxp + .05)):
        P2 = Part(); c = (x, y_sal0 + .12 if 'halyard' not in nm else y_sal0 + .35, hz + 1.1 if 'halyard' not in nm else top + .07)
        if 'halyard' not in nm:
            c = (x, y_sal0 - .0, hz + 1.1)
        h = winch(P2, c, .085); make(nm, P2, pivot=c); anchor('a_' + nm, (c[0], c[1], c[2] + h))
    Cl = Part(); bb.clutch_bank(Cl, (hxp + .05, y_sal0 + .75, top + .07), 5); make('clutches_s', Cl, pivot=(hxp + .05, y_sal0 + .75, top + .07))
    anchor('a_clutch_s', (hxp + .05, y_sal0 + .75, top + .15))

    # ---- rails: stanchions and wires down the outside of each hull, bow and stern rails, davits
    St = Part(); Gw = Part(); Pu = Part(); Ps = Part()
    gh = .65
    for sgn in (1, -1):
        ox = lambda y: sgn * (hx + hb(y) - .09)
        sy_ = list(np.linspace(L.ys + 1.5, L.yb - 1.6, 7))
        for y in sy_:
            stanchion(St, (ox(y), y, L.sheer(y) + .01), gh)
        for hh in (gh, gh * .5):
            Gw.tube([(ox(y), y, L.sheer(y) + hh) for y in [L.ys + .4] + sy_ + [L.yb - .4]], .004, 'steel', n=5)
        # bow rail (a pulpit on each bow) and a seat rail at each stern
        loop = [(ox(L.yb - 1.6), L.yb - 1.6, L.sheer(L.yb - 1.6) + gh), (ox(L.yb - .4), L.yb - .4, L.sheer(L.yb) + gh), (sgn * hx, L.yb - .05, L.sheer(L.yb) + gh),
                (sgn * (hx - hb(L.yb - .5) + .09), L.yb - .5, L.sheer(L.yb) + gh), (sgn * (hx - hb(L.yb - 1.2) + .09), L.yb - 1.2, L.sheer(L.yb - 1.2) + .03)]
        Pu.tube(loop, .0135, 'steel', n=8)
        for q in (loop[1], loop[2]):
            Pu.cyl((q[0], q[1], L.sheer(q[1]) + .02), q, .0125, 'steel', n=8)
        lp = [(ox(L.ys + 1.5), L.ys + 1.5, L.sheer(L.ys + 1.5) + gh), (ox(L.ys + .4), L.ys + .4, L.sheer(L.ys) + gh), (sgn * (hx + .35), L.ys + 1.0, L.sheer(L.ys) + gh)]
        Ps.tube(lp, .0135, 'steel', n=8)
        for q in lp[1:]:
            Ps.cyl((q[0], q[1], L.sheer(q[1]) + .02), q, .0125, 'steel', n=8)
    make('stanchions', St); make('guardwires', Gw); make('pulpit', Pu); make('pushpit', Ps)
    Dv = Part()
    for sgn in (1, -1):
        Dv.tube([(sgn * 1.4, y_aft - .2, sole + .5), (sgn * 1.4, y_aft - .5, top - .5), (sgn * 1.4, y_aft - 1.5, top - .6)], .04, 'steel', n=8)
    make('davits', Dv)
    for nm, sgn in (('jackstay_p', -1), ('jackstay_s', 1)):
        J = Part(); path = [(sgn * (hx + .1), y, L.sheer(y) + .045) for y in np.linspace(L.ys + 1.8, L.yb - 1.8, 20)]
        J.tube(path, .022, 'orange', n=6, ry=.004); make(nm, J)
        anchor(f'a_jackstay_{nm[-1]}0', path[0]); anchor(f'a_jackstay_{nm[-1]}1', path[-1])
    for k, y in (('bow', L.yb - 1.0), ('mid', 0.3), ('stern', L.ys + .9)):
        for sd, sgn in (('p', -1), ('s', 1)):
            c = (sgn * (hx + hb(y) - .2), y, L.sheer(y) + .03)
            Cq = Part(); cleat(Cq, c, .28); make(f'cleat_{k}_{sd}', Cq, pivot=c); anchor(f'a_cleat_{k}_{sd}', (c[0], c[1], c[2] + .05))
    # genoa cars on the saloon roof, safety gear, anchor
    for sd, sgn in (('p', -1), ('s', 1)):
        c = (sgn * 1.7, 2.1, top + .02)
        Tk = Part(); Tk.tube([(c[0], 1.5, top + .015), (c[0], 2.4, top + .015)], .018, 'alu_dark', n=4, ry=.012); make(f'track_{sd}', Tk)
        Cr = Part(); Cr.box((c[0], c[1], c[2] + .03), (.07, .16, .045), 'black', bevel=.01); Cr.cyl((c[0] - .03, c[1], c[2] + .08), (c[0] + .03, c[1], c[2] + .08), .04, 'alu', n=14)
        make(f'car_{sd}', Cr, pivot=c); anchor(f'a_car_{sd}', (c[0], c[1], c[2] + .09), f'car_{sd}')
    Lr = Part(); lc = (0, y_aft - .05, sole + .1); Lr.box((lc[0], lc[1], lc[2] + .15), (.72, .46, .26), 'white', bevel=.06)
    for dx in (-.2, .2):
        Lr.box((lc[0] + dx, lc[1], lc[2] + .15), (.035, .48, .28), 'black')
    make('liferaft', Lr); anchor('a_liferaft', (lc[0], lc[1], lc[2] + .3))
    Lb = Part(); c = (hx + hb(L.ys + 1.0) - .1, L.ys + 1.0, L.sheer(L.ys) + .4)
    Lb.torus(c, .2, .055, 'yellow', n=22, m=8, plane='yz', arc=(math.radians(-60), math.radians(240))); make('lifebuoy', Lb, pivot=c); anchor('a_lifebuoy', c)
    Db = Part(); c = (-(hx + hb(L.ys + .5) - .1), L.ys + .5, L.sheer(L.ys))
    Db.cyl(c, (c[0], c[1], c[2] + 2.1), .012, 'white', n=6); Db.cyl((c[0], c[1], c[2] + .35), (c[0], c[1], c[2] + .75), .05, 'orange', n=10); Db.box((c[0], c[1] - .14, c[2] + 1.98), (.004, .28, .2), 'orange')
    make('danbuoy', Db, pivot=c)
    An = Part(); ay = by + .2; az = L.sheer(by)
    An.box((0, ay - .2, az + .02), (.035, .7, .05), 'galv', bevel=.008)
    An._add([(0, ay + .3, az - .1), (.2, ay, az - .25), (0, ay + .02, az), (-.2, ay, az - .25), (0, ay + .05, az - .3)], [(0, 1, 2), (0, 2, 3), (0, 4, 1), (0, 3, 4), (1, 4, 2), (2, 4, 3)], 'galv')
    make('anchor', An)
    for i, (x, y) in enumerate([(-.9, y_sal0 - .25), (.6, y_sal0 - .25), (hxp - .5, hy - .3), (0, y_aft + .7)]):
        Dr = Part(); Dr.box((x, y, sole + .03), (.06, .035, .008), 'steel'); Dr.torus((x, y, sole + .055), .024, .006, 'steel', n=12, m=6, plane='xz')
        make(f'dring_{i + 1}', Dr, pivot=(x, y, sole + .025)); anchor(f'a_dring_{i + 1}', (x, y, sole + .055))

    # ---- anchors
    A = anchor
    A('a_masthead', (0, my, mtop)); A('a_mast_base', (0, my, mz)); A('a_forestay_top', (0, my + md / 2, ft)); A('a_forestay_bot', (0, fy, fz))
    A('a_jib_tack', (0, fy - .02, fz + .35)); A('a_jib_head', (0, lerp(fy, my + md / 2, .94), lerp(fz, ft, .94)))
    A('a_main_tack', (0, gy - .06, gz + .12)); A('a_main_head', (0, my - md / 2 - .06, gz + .12 + RG['P']))
    A('a_boom_end', (0, gy - E, gz), 'boom'); A('a_main_clew', (0, gy - E + .15, gz + .12), 'boom'); A('a_mainsheet_boom', (0, gy - E + .25, gz - .1), 'boom')
    A('a_vang_boom', (0, gy - 1.5, gz - .09), 'boom'); A('a_vang_mast', (0, gy + .02, mz + .3)); A('a_halyard_exit', (0, my - md / 2 - .02, mz + .15))
    A('a_companionway', (-.2, y_sal0 - .5, sole)); A('a_foredeck', (0, 4.2, sole + .1))
    for sd, sgn in (('p', -1), ('s', 1)):
        A(f'a_mastfoot_{sd}', (sgn * .6, my - .1, top + .07)); A(f'a_sidedeck_{sd}', (sgn * hx, 0.5, L.sheer(.5) + .04))
        A(f'a_seat_{sd}1', (sgn * (inx - .35) if sgn < 0 else 0.6, -2.5 if sgn < 0 else y_aft + .3, sole + .5)); A(f'a_seat_{sd}2', (sgn * (inx - .35) if sgn < 0 else -.6, -3.4 if sgn < 0 else y_aft + .3, sole + .5))
        for k, f in enumerate((.12, .37, .62, .87)):
            y = lerp(L.ys + 1.5, L.yb - 1.8, f)
            A(f'a_fender_{sd}{k + 1}', (sgn * (hx + hb(y) - .09), y, L.sheer(y) + gh))
        A(f'a_spreader_{sd}', (sgn * tips[0][0], tips[0][1], tips[0][2])); A(f'a_shroud_{sd}', (sgn * cx, cy, cz + .05))
        A(f'a_bow_{sd}', (sgn * hx, L.yb, L.sheer(L.yb))); A(f'a_stern_{sd}', (sgn * hx, L.ys, L.sheer(L.ys)))
    A('a_bow', (0, by + .1, L.sheer(by))); A('a_stern', (0, y_aft, sole)); A('a_anchor', (0, ay + .1, az - .1)); A('a_chain_exit', (0, ay, az))
    A('a_furler', (0, fy, fz - .04)); A('a_mob_button', (hxp - .3, y_sal0 - .15, hz + .95)); A('a_platform', (hx, L.ys + .4, L.sheer(L.ys)))
    bb.fallback_anchors(B, L)
    import bpy
    bpy.context.view_layer.update()
    return B, L
