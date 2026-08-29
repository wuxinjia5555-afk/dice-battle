# -*- coding: utf-8 -*-
import json, io

def mk(f, cx, cy, eye):
    def P(x, y, z):
        return (cx + f*x/z, cy - f*(y-eye)/z)
    return P

def poly(pts, fill, stroke=None, sw=0, extra=""):
    d = " ".join("%.1f,%.1f" % p for p in pts)
    s = '<polygon points="%s" fill="%s"' % (d, fill)
    if stroke: s += ' stroke="%s" stroke-width="%.2f"' % (stroke, sw)
    if extra: s += " " + extra
    return s + "/>"

def line(p1, p2, stroke, sw, extra=""):
    return '<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="%.2f" %s/>' % (
        p1[0], p1[1], p2[0], p2[1], stroke, sw, extra)

def quad(P, a, b, c, d, fill, stroke=None, sw=0, extra=""):
    return poly([P(*a), P(*b), P(*c), P(*d)], fill, stroke, sw, extra)

def box(P, x0, x1, y0, y1, z0, z1, top, front, side, stroke="#00000022", sw=1):
    o = [quad(P, (x0,y1,z0), (x1,y1,z0), (x1,y1,z1), (x0,y1,z1), top, stroke, sw)]
    if x0 > 0.02:
        o.append(quad(P, (x0,y0,z0), (x0,y1,z0), (x0,y1,z1), (x0,y0,z1), side, stroke, sw))
    elif x1 < -0.02:
        o.append(quad(P, (x1,y0,z0), (x1,y1,z0), (x1,y1,z1), (x1,y0,z1), side, stroke, sw))
    o.append(quad(P, (x0,y0,z0), (x1,y0,z0), (x1,y1,z0), (x0,y1,z0), front, stroke, sw))
    return "".join(o)

def chair(P, cx, z, seat="#767D81", back="#666D72", leg="#3B4145"):
    """simple task chair: 4 legs, seat, back. Drawn as one unit."""
    o = []
    for dx in (-0.17, 0.17):
        for dz in (-0.17, 0.17):
            o.append(quad(P, (cx+dx-0.017,0,z+dz), (cx+dx+0.017,0,z+dz), (cx+dx+0.017,0.42,z+dz), (cx+dx-0.017,0.42,z+dz), leg))
    o.append(box(P, cx-0.235, cx+0.235, 0.42, 0.47, z-0.235, z+0.235, seat, back, back, "#00000024", .8))
    o.append(quad(P, (cx-0.205,0.47,z+0.20), (cx+0.205,0.47,z+0.20), (cx+0.205,0.93,z+0.20), (cx-0.205,0.93,z+0.20), back, "#00000024", .8))
    return "".join(o)

W   = "#F0EFE9"; W2 = "#E6E5DE"; W3 = "#DBDAD3"
GRY = "#D2D2CE"; ANT = "#383E42"; ANT2 = "#2E3438"; BLK = "#1B1E20"
YEL = "#E8B900"; STL = "#9AA0A3"; GLS = "#C3D2D6"; WOOD = "#C9A87C"; LGT = "#FFF6DF"

def emit(items):
    return "".join(s for _, s in sorted(items, key=lambda t: -t[0]))

# ============================== A · 大厅 ==============================
def view_a():
    f, cx, cy, eye = 1150, 800, 430, 1.60
    P = mk(f, cx, cy, eye)
    XW, H, zb, zn = 2.815, 3.60, 7.60, 1.05
    o = ['<rect width="1600" height="1000" fill="%s"/>' % GRY]
    o.append(quad(P, (-XW,H,zn), (XW,H,zn), (XW,H,zb), (-XW,H,zb), BLK))
    o.append(quad(P, (-XW,0,zn), (XW,0,zn), (XW,0,zb), (-XW,0,zb), GRY))
    o.append(quad(P, (-XW,0,zn), (-XW,H,zn), (-XW,H,zb), (-XW,0,zb), W2))
    o.append(quad(P, ( XW,0,zn), ( XW,H,zn), ( XW,H,zb), ( XW,0,zb), W3))
    o.append(quad(P, (-XW,0,zb), (XW,0,zb), (XW,H,zb), (-XW,H,zb), ANT))

    # floor markings + joints
    o.append(quad(P, (-2.70,0,zn), (-2.60,0,zn), (-2.60,0,zb), (-2.70,0,zb), YEL))
    o.append(quad(P, (-0.72,0,zn), (-0.62,0,zn), (-0.62,0,zb), (-0.72,0,zb), YEL))
    for zz in [2.0,3.0,4.0,5.0,6.0,7.0]:
        o.append(line(P(-XW,0,zz), P(XW,0,zz), "#00000012", 1.2))
    for xx in [-1.65, 0.35, 2.05]:
        o.append(line(P(xx,0,zn), P(xx,0,zb), "#00000010", 1.2))

    # right wall portal to lift lobby
    o.append(quad(P, (XW,0,4.55), (XW,2.32,4.55), (XW,2.32,6.75), (XW,0,6.75), "#20262A"))
    o.append(line(P(XW,2.32,4.55), P(XW,2.32,6.75), BLK, 4))
    o.append(line(P(XW,0,4.55), P(XW,2.32,4.55), BLK, 3))
    o.append(line(P(XW,0,6.75), P(XW,2.32,6.75), BLK, 3))
    # left wall dado + guard + signage
    o.append(quad(P, (-XW,0,zn), (-XW,1.20,zn), (-XW,1.20,zb), (-XW,0,zb), ANT2))
    o.append(line(P(-XW,1.235,zn), P(-XW,1.235,zb), STL, 2.4))
    for (a,b) in [(2.30,3.70),(4.30,5.70)]:
        o.append(quad(P, (-XW,1.60,a), (-XW,2.14,a), (-XW,2.14,b), (-XW,1.60,b), W))
        o.append(quad(P, (-XW,1.60,a), (-XW,1.66,a), (-XW,1.66,b), (-XW,1.60,b), ANT))

    # ceiling services + pendants
    o.append(quad(P, (-XW,H-0.03,1.05), (XW,H-0.03,1.05), (XW,H-0.03,1.38), (-XW,H-0.03,1.38), "#31373B"))
    for xx in [-1.85, 0.0, 1.85]:
        o.append(quad(P, (xx-0.05,H-0.02,1.6), (xx+0.05,H-0.02,1.6), (xx+0.05,H-0.02,7.3), (xx-0.05,H-0.02,7.3), "#3A4045"))
        o.append(line(P(xx,3.02,2.4), P(xx,H,2.4), "#5A6165", 1.6))
        o.append(line(P(xx,3.02,6.4), P(xx,H,6.4), "#5A6165", 1.6))
        o.append(quad(P, (xx-0.08,3.02,1.9), (xx+0.08,3.02,1.9), (xx+0.08,3.02,7.15), (xx-0.08,3.02,7.15), "#4A5054"))
        o.append(quad(P, (xx-0.06,2.96,1.9), (xx+0.06,2.96,1.9), (xx+0.06,2.96,7.15), (xx-0.06,2.96,7.15), LGT))

    # back wall: skirting, wash, logo
    o.append(quad(P, (-XW,0,zb-0.001), (XW,0,zb-0.001), (XW,0.12,zb-0.001), (-XW,0.12,zb-0.001), STL))
    o.append(quad(P, (-XW,2.50,zb-0.002), (XW,2.50,zb-0.002), (XW,3.30,zb-0.002), (-XW,3.30,zb-0.002), "#FFFFFF", extra='opacity=".08"'))
    p1 = P(-1.36, 1.76, zb-0.003); p2 = P(-1.36, 2.10, zb-0.003)
    fs = p1[1]-p2[1]
    o.append('<text x="%.1f" y="%.1f" font-family="Oswald,\'Arial Narrow\',sans-serif" font-weight="500" font-size="%.1f" letter-spacing="%.1f" fill="#F2F2EE">QIANGTONG</text>' % (p1[0], p1[1], fs, fs*0.15))
    p3 = P(-1.36, 1.36, zb-0.003)
    o.append('<text x="%.1f" y="%.1f" font-family="Oswald,\'Arial Narrow\',sans-serif" font-size="15" letter-spacing="2.4" fill="#8E9599">MASCHINENBAU · 强通机械</text>' % (p3[0], p3[1]))

    # furniture, far → near
    it = []
    it.append((6.4, box(P, -1.20, 1.20, 0.0, 1.05, 6.05, 6.75, W, ANT, ANT2)))
    it.append((6.4, quad(P, (-1.26,1.05,6.00), (1.26,1.05,6.00), (1.26,1.05,6.80), (-1.26,1.05,6.80), W, "#00000022", 1)))
    it.append((6.4, line(P(-1.20,0.10,6.05), P(1.20,0.10,6.05), "#00000030", 1.6)))
    it.append((4.7, box(P, 1.60, 2.44, 0.0, 0.90, 4.30, 5.14, W, ANT, ANT2)))
    it.append((4.6, box(P, 1.78, 2.26, 0.90, 1.34, 4.50, 4.94, STL, "#B6BBBD", "#8C9295")))
    it.append((4.6, quad(P, (1.86,1.34,4.58), (2.18,1.34,4.58), (2.18,1.34,4.86), (1.86,1.34,4.86), "#787E81")))
    it.append((5.15, box(P, -2.46, -1.10, 0.0, 0.42, 4.75, 5.55, "#DCDBD4", ANT2, ANT2)))
    it.append((5.14, line(P(-2.46,0.10,4.75), P(-1.10,0.10,4.75), "#00000030", 1.6)))
    it.append((4.35, box(P, 1.72, 2.16, 0.0, 0.50, 3.90, 4.34, "#42513E", ANT2, ANT2)))
    o.append(emit(it))
    o.append('<rect width="1600" height="1000" fill="url(#vigA)"/>')
    return "".join(o)

# ============================== B · 车间办公室 ==============================
def view_b():
    f, cx, cy, eye = 980, 800, 415, 1.74
    P = mk(f, cx, cy, eye)
    XW, H, zb, zn = 3.78, 2.80, 7.55, 0.95
    o = ['<rect width="1600" height="1000" fill="%s"/>' % GRY]
    o.append(quad(P, (-XW,H,zn), (XW,H,zn), (XW,H,zb), (-XW,H,zb), "#F4F3EF"))
    o.append(quad(P, (-XW,0,zn), (XW,0,zn), (XW,0,zb), (-XW,0,zb), GRY))
    o.append(quad(P, (-XW,0,zn), (-XW,H,zn), (-XW,H,zb), (-XW,0,zb), W2))
    o.append(quad(P, ( XW,0,zn), ( XW,H,zn), ( XW,H,zb), ( XW,0,zb), W3))
    o.append(quad(P, (-XW,0,zb), (XW,0,zb), (XW,H,zb), (-XW,H,zb), W))
    o.append(quad(P, (-XW,0,zn), (-XW,0.90,zn), (-XW,0.90,zb), (-XW,0,zb), ANT2))
    o.append(quad(P, ( XW,0,zn), ( XW,0.90,zn), ( XW,0.90,zb), ( XW,0,zb), ANT))
    o.append(line(P(-XW,0.925,zn), P(-XW,0.925,zb), STL, 2))
    o.append(line(P( XW,0.925,zn), P( XW,0.925,zb), STL, 2))
    o.append(quad(P, (-XW,0,zb-0.001), (XW,0,zb-0.001), (XW,0.90,zb-0.001), (-XW,0.90,zb-0.001), ANT))
    for (a,b) in [(-3.40,-0.55), (0.45, 3.35)]:
        o.append(quad(P, (a,0.95,zb-0.002), (b,0.95,zb-0.002), (b,2.42,zb-0.002), (a,2.42,zb-0.002), "#2C3134"))
        o.append(quad(P, (a+0.06,1.01,zb-0.003), (b-0.06,1.01,zb-0.003), (b-0.06,2.36,zb-0.003), (a+0.06,2.36,zb-0.003), GLS))
        for i in (1,2):
            xx = a + (b-a)*i/3.0
            o.append(line(P(xx,1.01,zb-0.004), P(xx,2.36,zb-0.004), "#2C3134", 2.6))
        o.append(line(P(a,1.74,zb-0.004), P(b,1.74,zb-0.004), "#2C3134", 2.2))
    for zz in [2.0,3.0,4.0,5.0,6.0,7.0]:
        o.append(line(P(-XW,0,zz), P(XW,0,zz), "#00000012", 1.2))
    o.append(quad(P, (-0.52,0,zn), (-0.44,0,zn), (-0.44,0,zb), (-0.52,0,zb), YEL))
    o.append(quad(P, ( 0.44,0,zn), ( 0.52,0,zn), ( 0.52,0,zb), ( 0.44,0,zb), YEL))
    for i in range(2, 13):
        zz = i*0.62
        o.append(line(P(-XW,H-0.005,zz), P(XW,H-0.005,zz), "#00000010", 1.1))
    for xx in [-3.0,-1.8,-0.6,0.6,1.8,3.0]:
        o.append(line(P(xx,H-0.005,zn), P(xx,H-0.005,zb), "#00000010", 1.1))
    for xx in [-2.70, -1.45, 1.45, 2.70]:
        o.append(line(P(xx,2.50,2.4), P(xx,H,2.4), "#9AA0A3", 1.4))
        o.append(line(P(xx,2.50,6.4), P(xx,H,6.4), "#9AA0A3", 1.4))
        o.append(quad(P, (xx-0.075,2.50,1.6), (xx+0.075,2.50,1.6), (xx+0.075,2.50,7.1), (xx-0.075,2.50,7.1), "#B9BDBF"))
        o.append(quad(P, (xx-0.06,2.44,1.6), (xx+0.06,2.44,1.6), (xx+0.06,2.44,7.1), (xx-0.06,2.44,7.1), LGT))
    # left wall board, right wall storage
    o.append(quad(P, (-XW,1.15,2.70), (-XW,2.28,2.70), (-XW,2.28,5.30), (-XW,1.15,5.30), "#F8F7F3"))
    o.append(quad(P, (-XW,2.28,2.70), (-XW,2.34,2.70), (-XW,2.34,5.30), (-XW,2.28,5.30), ANT))
    for zz in [3.22, 3.74, 4.26, 4.78]:
        o.append(line(P(-XW,1.20,zz), P(-XW,2.23,zz), "#C7CACC", 1.4))
    o.append(line(P(-XW,1.98,2.70), P(-XW,1.98,5.30), "#C7CACC", 1.4))
    o.append(quad(P, (XW,1.55,2.30), (XW,1.85,2.30), (XW,1.85,3.20), (XW,1.55,3.20), W))

    it = []
    it.append((6.9, box(P, 3.22, 3.76, 0.0, 0.88, 4.30, 6.90, "#DEDDD6", ANT, ANT)))
    for (dx0, dx1) in [(-2.28,-1.08), (1.08, 2.28)]:
        mid = (dx0+dx1)/2.0
        zt0, zt1 = 2.95, 7.05
        it.append((zt1, quad(P, (dx0,0.75,zt0), (dx1,0.75,zt0), (dx1,0.75,zt1), (dx0,0.75,zt1), "#F4F3ED", "#00000030", 1.4)))
        for zz in (zt0+0.30, zt1-0.30):
            it.append((zt1+0.06, box(P, dx0+0.05, dx0+0.11, 0.0, 0.72, zz-0.03, zz+0.03, ANT2, ANT2, ANT2, "#00000020", .8)))
            it.append((zt1+0.06, box(P, dx1-0.11, dx1-0.05, 0.0, 0.72, zz-0.03, zz+0.03, ANT2, ANT2, ANT2, "#00000020", .8)))
        it.append((zt1-0.01, quad(P, (mid-0.025,0.75,zt0+0.05), (mid+0.025,0.75,zt0+0.05), (mid+0.025,1.08,zt0+0.05), (mid-0.025,1.08,zt0+0.05), "#C6CACC")))
        it.append((zt1-0.02, quad(P, (mid-0.025,0.75,zt0+0.05), (mid-0.025,1.08,zt0+0.05), (mid-0.025,1.08,zt1-0.05), (mid-0.025,0.75,zt1-0.05), "#A2A8AB")))
        it.append((zt1-0.02, quad(P, (mid+0.025,0.75,zt0+0.05), (mid+0.025,1.08,zt0+0.05), (mid+0.025,1.08,zt1-0.05), (mid+0.025,0.75,zt1-0.05), "#B6BBBE")))
        for zz in (4.70, 6.00):
            it.append((zt1-0.03, line(P(dx0,0.752,zz), P(dx1,0.752,zz), "#00000018", 1.4)))
        for zz in (4.05, 5.35, 6.65):
            for side in (-1, 1):
                mx = mid + side*0.29
                it.append((zz+0.06, quad(P, (mx-0.19,0.75,zz-0.03), (mx+0.19,0.75,zz-0.03), (mx+0.19,1.02,zz-0.03), (mx-0.19,1.02,zz-0.03), "#262C30")))
                it.append((zz+0.05, quad(P, (mx-0.165,0.785,zz-0.04), (mx+0.165,0.785,zz-0.04), (mx+0.165,0.99,zz-0.04), (mx-0.165,0.99,zz-0.04), "#414B52")))
                cxx = dx0-0.42 if side < 0 else dx1+0.42
                it.append((zz, chair(P, cxx, zz)))
    o.append(emit(it))
    o.append('<rect width="1600" height="1000" fill="url(#vigB)"/>')
    return "".join(o)

# ============================== C · 接待室 ==============================
def view_c():
    f, cx, cy, eye = 900, 800, 400, 1.86
    P = mk(f, cx, cy, eye)
    XW, H, zb, zn = 1.96, 2.80, 4.42, 0.60
    o = ['<rect width="1600" height="1000" fill="%s"/>' % GRY]
    o.append(quad(P, (-XW,H,zn), (XW,H,zn), (XW,H,zb), (-XW,H,zb), "#F4F3EF"))
    o.append(quad(P, (-XW,0,zn), (XW,0,zn), (XW,0,zb), (-XW,0,zb), "#C2C2BE"))
    o.append(quad(P, (-XW,0,zn), (-XW,H,zn), (-XW,H,zb), (-XW,0,zb), "#E2E6E7"))
    o.append(quad(P, ( XW,0,zn), ( XW,H,zn), ( XW,H,zb), ( XW,0,zb), W3))
    o.append(quad(P, (-XW,0,zb), (XW,0,zb), (XW,H,zb), (-XW,H,zb), W))
    # window
    o.append(quad(P, (-1.70,0.95,zb-0.002), (1.70,0.95,zb-0.002), (1.70,2.42,zb-0.002), (-1.70,2.42,zb-0.002), "#2C3134"))
    o.append(quad(P, (-1.63,1.02,zb-0.003), (1.63,1.02,zb-0.003), (1.63,2.35,zb-0.003), (-1.63,2.35,zb-0.003), GLS))
    for xx in (-0.55, 0.55):
        o.append(line(P(xx,1.02,zb-0.004), P(xx,2.35,zb-0.004), "#2C3134", 2.8))
    o.append(quad(P, (-1.78,2.44,zb-0.004), (1.78,2.44,zb-0.004), (1.78,2.60,zb-0.004), (-1.78,2.60,zb-0.004), "#DAD9D2"))
    o.append(quad(P, (-XW,0,zb-0.001), (XW,0,zb-0.001), (XW,0.09,zb-0.001), (-XW,0.09,zb-0.001), "#B3B7B9"))
    # left: black steel glass partition
    o.append(quad(P, (-XW,0.06,zn), (-XW,2.72,zn), (-XW,2.72,zb), (-XW,0.06,zb), "#C6D2D6", extra='opacity=".95"'))
    o.append(line(P(-XW,2.05,zn), P(-XW,2.05,zb), "#00000026", 2.0))
    o.append(quad(P, (-XW,0.06,zn), (-XW,1.00,zn), (-XW,1.00,zb), (-XW,0.06,zb), "#E4E8E9"))
    for zz in (1.20, 2.10, 3.00, 3.90):
        o.append(line(P(-XW,0.06,zz), P(-XW,2.72,zz), BLK, 3.4))
    o.append(line(P(-XW,1.00,zn), P(-XW,1.00,zb), BLK, 2.6))
    o.append(line(P(-XW,2.72,zn), P(-XW,2.72,zb), BLK, 3.4))
    o.append(line(P(-XW,0.06,zn), P(-XW,0.06,zb), BLK, 3.4))
    # right: birch ply + display
    o.append(quad(P, (XW,0.0,1.30), (XW,2.45,1.30), (XW,2.45,3.95), (XW,0.0,3.95), WOOD))
    for zz in (2.00, 2.62, 3.28):
        o.append(line(P(XW,0.0,zz), P(XW,2.45,zz), "#00000018", 1.8))
    o.append(quad(P, (XW,1.00,1.95), (XW,1.86,1.95), (XW,1.86,3.40), (XW,1.00,3.40), "#1C2124"))
    o.append(quad(P, (XW,1.05,2.02), (XW,1.81,2.02), (XW,1.81,3.33), (XW,1.05,3.33), "#2C343A"))
    o.append(quad(P, (XW,0.0,1.30), (XW,0.09,1.30), (XW,0.09,3.95), (XW,0.0,3.95), "#B3B7B9"))
    # ceiling pendant
    o.append(line(P(0,2.30,2.55), P(0,H,2.55), "#6E7477", 1.8))
    o.append(line(P(0,2.30,3.65), P(0,H,3.65), "#6E7477", 1.8))
    o.append(quad(P, (-0.085,2.30,2.30), (0.085,2.30,2.30), (0.085,2.30,3.90), (-0.085,2.30,3.90), "#2C3134"))
    o.append(quad(P, (-0.065,2.24,2.30), (0.065,2.24,2.30), (0.065,2.24,3.90), (-0.065,2.24,3.90), LGT))

    it = []
    zt0, zt1 = 2.05, 4.05
    it.append((zt1, quad(P, (-0.50,0.74,zt0), (0.50,0.74,zt0), (0.50,0.74,zt1), (-0.50,0.74,zt1), "#E8E6DC", "#00000038", 1.6)))
    it.append((zt1-0.01, quad(P, (-0.50,0.71,zt0), (0.50,0.71,zt0), (0.50,0.74,zt0), (-0.50,0.74,zt0), "#D4D3CC")))
    for zz in (zt0+0.28, zt1-0.28):
        it.append((zt1+0.06, box(P, -0.44, -0.38, 0.0, 0.71, zz-0.03, zz+0.03, ANT2, ANT2, ANT2, "#00000020", .8)))
        it.append((zt1+0.06, box(P,  0.38,  0.44, 0.0, 0.71, zz-0.03, zz+0.03, ANT2, ANT2, ANT2, "#00000020", .8)))
    for zz in (2.45, 3.05, 3.65):
        for side in (-1, 1):
            it.append((zz, chair(P, side*1.02, zz)))
    o.append(emit(it))
    o.append('<rect width="1600" height="1000" fill="url(#vigC)"/>')
    return "".join(o)

def wrap(inner, vid):
    d = ('<defs><radialGradient id="%s" cx="50%%" cy="46%%" r="72%%">'
         '<stop offset="56%%" stop-color="#000" stop-opacity="0"/>'
         '<stop offset="100%%" stop-color="#000" stop-opacity=".24"/></radialGradient></defs>') % vid
    return ('<svg viewBox="0 0 1600 1000" xmlns="http://www.w3.org/2000/svg">' + d + inner + '</svg>')

out = {"A": wrap(view_a(), "vigA"), "B": wrap(view_b(), "vigB"), "C": wrap(view_c(), "vigC")}
with io.open("/tmp/claude-0/-home-user-dice-battle/ba654f70-bcb3-5947-9192-6e241e895a6e/scratchpad/views.json","w",encoding="utf-8") as fp:
    json.dump(out, fp)
print("A",len(out["A"]),"B",len(out["B"]),"C",len(out["C"]))
