# -*- coding: utf-8 -*-
"""What separates a render from a photograph: real sun, grime, clutter, lens."""
import bpy, math, random

# ---------------------------------------------------------------- sunlight
def sun(elev_deg=42.0, azim_deg=205.0, energy=3.4, angle_deg=0.55,
        color=(1.0, 0.94, 0.85), name="Sun"):
    """A real solar disc (0.53 deg) - gives crisp shadow edges and a light
    patch on the floor, which soft area lights can never produce."""
    bpy.ops.object.light_add(type='SUN')
    L = bpy.context.object; L.name = name
    L.data.energy = energy
    L.data.angle = math.radians(angle_deg)
    L.data.color = color
    L.rotation_euler = (math.radians(90.0 - elev_deg), 0.0, math.radians(azim_deg))
    return L

# ---------------------------------------------------------------- lens / post
def compositing(glare_mix=0.055, glare_thresh=1.1, vignette=0.40,
                dispersion=0.0038, grain=0.030):
    """Bloom on the luminaires, a soft vignette, a touch of chromatic
    aberration and film grain - the fingerprints of a real camera.
    Blender 5 drives the compositor through a node group, not RenderLayers."""
    sc = bpy.context.scene
    ng = bpy.data.node_groups.new("post", 'CompositorNodeTree')
    ng.interface.new_socket("Image", in_out='INPUT', socket_type='NodeSocketColor')
    ng.interface.new_socket("Image", in_out='OUTPUT', socket_type='NodeSocketColor')
    gi = ng.nodes.new("NodeGroupInput"); gi.location = (-900, 0)
    go = ng.nodes.new("NodeGroupOutput"); go.location = (900, 0)
    nt = ng.nodes; lk = ng.links
    cur = gi.outputs[0]

    try:
        gl = nt.new("CompositorNodeGlare"); gl.location = (-660, 0)
        for t in ("BLOOM", "FOG_GLOW"):
            try: gl.glare_type = t; break
            except TypeError: continue
        for attr, val in (("quality", 'HIGH'), ("size", 8)):
            try: setattr(gl, attr, val)
            except Exception: pass
        for sock, val in (("Strength", glare_mix), ("Threshold", glare_thresh),
                          ("Highlights Threshold", glare_thresh)):
            if sock in gl.inputs:
                gl.inputs[sock].default_value = val
        lk.new(cur, gl.inputs["Image"]); cur = gl.outputs["Image"]
    except Exception:
        pass

    if vignette:
        try:
            em = nt.new("CompositorNodeEllipseMask"); em.location = (-660, -320)
            em.width = 0.88; em.height = 0.94
            bl = nt.new("CompositorNodeBlur"); bl.location = (-450, -320)
            bl.filter_type = 'GAUSS'; bl.use_relative = False
            bl.size_x = 220; bl.size_y = 220
            lk.new(em.outputs[0], bl.inputs[0])
            mv = nt.new("ShaderNodeMix"); mv.location = (-220, -120)
            mv.data_type = 'RGBA'; mv.blend_type = 'MULTIPLY'
            mv.inputs["Factor"].default_value = vignette
            lk.new(cur, mv.inputs[6]); lk.new(bl.outputs[0], mv.inputs[7])
            cur = mv.outputs[2]
        except Exception:
            pass

    if grain:
        try:
            wn = nt.new("ShaderNodeTexWhiteNoise"); wn.location = (-220, -420)
            wn.noise_dimensions = '2D'
            mg = nt.new("ShaderNodeMix"); mg.location = (60, -180)
            mg.data_type = 'RGBA'; mg.blend_type = 'OVERLAY'
            mg.inputs["Factor"].default_value = grain
            lk.new(cur, mg.inputs[6]); lk.new(wn.outputs["Color"], mg.inputs[7])
            cur = mg.outputs[2]
        except Exception:
            pass

    if dispersion:
        try:
            ld = nt.new("CompositorNodeLensdist"); ld.location = (400, 0)
            ld.use_projector = False
            if "Dispersion" in ld.inputs: ld.inputs["Dispersion"].default_value = dispersion
            if "Distortion" in ld.inputs: ld.inputs["Distortion"].default_value = 0.0015
            lk.new(cur, ld.inputs["Image"]); cur = ld.outputs["Image"]
        except Exception:
            pass

    lk.new(cur, go.inputs[0])
    sc.compositing_node_group = ng
    return ng

# ---------------------------------------------------------------- grime
def add_grime(material, strength=0.30, distance=0.55, tint=(0.55, 0.53, 0.50, 1.0)):
    """Ambient-occlusion dirt: corners and crevices collect dust in the real
    world and stay perfectly clean in a naive render."""
    nt = material.node_tree
    b = nt.nodes.get("Principled BSDF")
    if not b: return material
    src = None
    for l in nt.links:
        if l.to_socket == b.inputs["Base Color"]:
            src = l.from_socket; nt.links.remove(l); break
    ao = nt.nodes.new("ShaderNodeAmbientOcclusion")
    ao.samples = 8; ao.only_local = True
    ao.inputs["Distance"].default_value = distance
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].position = 0.35
    ramp.color_ramp.elements[0].color = (1.0 - strength,)*3 + (1.0,)
    ramp.color_ramp.elements[1].position = 0.92
    ramp.color_ramp.elements[1].color = (1.0, 1.0, 1.0, 1.0)
    nt.links.new(ao.outputs["AO"], ramp.inputs["Fac"])
    mix = nt.nodes.new("ShaderNodeMix")
    mix.data_type = 'RGBA'; mix.blend_type = 'MULTIPLY'
    mix.inputs[0].default_value = 1.0
    if src: nt.links.new(src, mix.inputs[6])
    else:   mix.inputs[6].default_value = b.inputs["Base Color"].default_value
    nt.links.new(ramp.outputs["Color"], mix.inputs[7])
    nt.links.new(mix.outputs[2], b.inputs["Base Color"])
    return material

# ---------------------------------------------------------------- clutter
def _cube(sx, sy, sz, loc, rot=(0,0,0), m=None, bevel=0.004, seg=2):
    bpy.ops.mesh.primitive_cube_add(size=1)
    o = bpy.context.object
    o.scale = (sx, sy, sz); o.location = loc; o.rotation_euler = rot
    if m: o.data.materials.append(m)
    if bevel:
        b = o.modifiers.new("bev", 'BEVEL'); b.width = bevel; b.segments = seg
        b.limit_method = 'ANGLE'; b.angle_limit = math.radians(35)
    return o

def _cyl(r, h, loc, rot=(0,0,0), m=None, verts=24):
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=r, depth=h, location=loc)
    o = bpy.context.object; o.rotation_euler = rot
    if m: o.data.materials.append(m)
    bpy.ops.object.shade_smooth()
    return o

def mug(x, y, z, m_body, m_liquid=None, rz=0.0):
    o = [_cyl(0.041, 0.095, (x, y, z+0.0475), m=m_body, verts=28)]
    bpy.ops.mesh.primitive_torus_add(location=(x+0.046, y, z+0.055),
                                     major_radius=0.028, minor_radius=0.006,
                                     major_segments=20, minor_segments=8,
                                     rotation=(math.pi/2, 0, 0))
    h = bpy.context.object
    if m_body: h.data.materials.append(m_body)
    o.append(h)
    if m_liquid:
        o.append(_cyl(0.036, 0.004, (x, y, z+0.082), m=m_liquid, verts=24))
    for ob in o:
        ob.rotation_euler = (ob.rotation_euler[0], ob.rotation_euler[1], rz)
    return o

def keyboard(x, y, z, m_body, m_keys, rz=0.0):
    b = _cube(0.435, 0.145, 0.016, (x, y, z+0.008), (0, 0, rz), m_body, bevel=0.003)
    k = _cube(0.405, 0.118, 0.004, (x, y, z+0.017), (0, 0, rz), m_keys, bevel=0.002)
    return [b, k]

def mouse(x, y, z, m, rz=0.0):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=20, ring_count=12, radius=0.5,
                                         location=(x, y, z+0.012))
    o = bpy.context.object
    o.scale = (0.115, 0.062, 0.055); o.rotation_euler = (0, 0, rz)
    if m: o.data.materials.append(m)
    bpy.ops.object.shade_smooth()
    return [o]

def papers(x, y, z, m, n=4, rz=0.0, w=0.210, h=0.297):
    out = []
    random.seed(int(abs(x*97 + y*131)))
    for i in range(n):
        out.append(_cube(w, h, 0.0009, (x+random.uniform(-.012,.012),
                                        y+random.uniform(-.012,.012), z+0.0006+i*0.0011),
                         (0, 0, rz+math.radians(random.uniform(-3.5, 3.5))), m, bevel=0))
    return out

def laptop(x, y, z, m_body, m_screen, rz=0.0, open_deg=100.0):
    base = _cube(0.325, 0.225, 0.016, (x, y, z+0.008), (0, 0, rz), m_body, bevel=0.003)
    ang = math.radians(open_deg - 90.0)
    hy = y + 0.112*math.cos(rz) 
    lid = _cube(0.325, 0.014, 0.215, (x - 0.112*math.sin(rz), hy, z+0.115),
                (ang, 0, rz), m_body, bevel=0.003)
    scr = _cube(0.300, 0.006, 0.192, (x - 0.118*math.sin(rz), hy + 0.010, z+0.115),
                (ang, 0, rz), m_screen, bevel=0)
    return [base, lid, scr]

def bin_(x, y, m, h=0.34, r=0.145):
    o = _cyl(r, h, (x, y, h/2), m=m, verts=28)
    inner = _cyl(r-0.012, 0.02, (x, y, h-0.008), m=m, verts=28)
    return [o, inner]

def doormat(x, y, w, d, m):
    return [_cube(w, d, 0.014, (x, y, 0.007), m=m, bevel=0.004)]

def pallet_stack(x, y, m_wood, m_wrap, rz=0.0, layers=2):
    """A wrapped pallet by the goods lane - the single most convincing prop
    for a hall that doubles as a goods route."""
    out = []
    for i in (-0.45, 0.0, 0.45):
        out.append(_cube(1.20, 0.10, 0.022, (x, y+i, 0.011), (0,0,rz), m_wood, bevel=0.002))
    for i in (-0.5, -0.25, 0.0, 0.25, 0.5):
        out.append(_cube(0.09, 1.00, 0.022, (x+i*1.0, y, 0.033), (0,0,rz), m_wood, bevel=0.002))
    for bx in (-0.5, 0.0, 0.5):
        for by in (-0.42, 0.0, 0.42):
            out.append(_cube(0.10, 0.10, 0.075, (x+bx, y+by, 0.0825), (0,0,rz), m_wood, bevel=0.003))
    hgt = 0.12
    for i in range(layers):
        out.append(_cube(1.05, 0.85, 0.42, (x, y, hgt + 0.21 + i*0.44), (0,0,rz), m_wrap, bevel=0.010))
        hgt += 0.02
    return out

def books(x, y, z, mats_, rz=0.0, n=3):
    out = []
    zz = z
    for i in range(n):
        t = 0.028 + 0.008*i
        out.append(_cube(0.24 - 0.01*i, 0.17, t, (x, y, zz + t/2),
                         (0, 0, rz + math.radians(2.2*i)), mats_[i % len(mats_)], bevel=0.002))
        zz += t
    return out

# ---------------------------------------------------------------- post (numpy)
def _box_blur(im, r):
    import numpy as np
    if r < 1: return im
    h, w = im.shape[:2]
    pad = np.pad(im, ((r+1, r), (r+1, r), (0, 0)), mode='edge')
    cs = np.cumsum(np.cumsum(pad, axis=0), axis=1)
    k = 2*r + 1
    y = np.arange(h)[:, None]
    x = np.arange(w)[None, :]
    out = cs[y+k, x+k] - cs[y, x+k] - cs[y+k, x] + cs[y, x]
    return out / float(k*k)

def post_process(in_png, out_png, bloom=0.30, bloom_thresh=0.76, radius=26,
                 vignette=0.30, grain=0.013, ca=0.0, contrast=0.10, split=0.05):
    """Bloom, chromatic aberration, vignette, film grain — applied after the
    render because Blender 5's compositor node group bypasses path tracing."""
    import numpy as np
    img = bpy.data.images.load(in_png)
    img.colorspace_settings.name = 'Non-Color'
    w, h = img.size
    buf = np.empty(w*h*4, dtype=np.float32)
    img.pixels.foreach_get(buf)
    a = buf.reshape(h, w, 4)
    rgb = a[..., :3].copy()

    # --- bloom: light spills inside a real lens
    lum = rgb.max(axis=2)
    mask = np.clip((lum - bloom_thresh) / max(1e-3, 1.0 - bloom_thresh), 0, 1)[..., None]
    bright = rgb * mask
    glow = _box_blur(_box_blur(bright, radius), max(1, radius // 2))
    rgb = rgb + glow * bloom

    # --- chromatic aberration: red and blue focus on slightly different planes
    if ca:
        yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
        cx, cy = (w - 1) / 2.0, (h - 1) / 2.0
        for ch, amt in ((0, ca), (2, -ca)):
            sx = np.clip(cx + (xx - cx) * (1.0 + amt / max(w, h)), 0, w - 1)
            sy = np.clip(cy + (yy - cy) * (1.0 + amt / max(w, h)), 0, h - 1)
            rgb[..., ch] = rgb[sy.astype(np.int32), sx.astype(np.int32), ch]

    # --- vignette
    if vignette:
        yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
        r = np.sqrt(((xx - (w-1)/2) / ((w-1)/2))**2 + ((yy - (h-1)/2) / ((h-1)/2))**2)
        v = 1.0 - vignette * np.clip((r - 0.42) / 0.80, 0, 1)**1.9
        rgb *= v[..., None]

    # --- S-curve
    if contrast:
        rgb = np.clip(rgb, 0, 1)
        rgb = rgb + contrast * (rgb - 0.5) * (1.0 - np.abs(rgb - 0.5) * 2.0)

    # --- split tone: cool shadows, warm highlights (how film and most
    #     architectural photography actually reads)
    if split:
        rgb = np.clip(rgb, 0, 1)
        lum = rgb.mean(axis=2, keepdims=True)
        shadow = np.array([-0.35, -0.05, 0.62], dtype=np.float32)
        high = np.array([0.55, 0.10, -0.48], dtype=np.float32)
        rgb = rgb + split * ((1.0 - lum) * shadow + lum * high) * (0.35 + 0.65 * (1.0 - np.abs(lum - 0.5) * 2.0))

    # --- grain, stronger in the shadows as on real film
    if grain:
        rng = np.random.default_rng(11)
        g = rng.normal(0.0, 1.0, (h, w, 1)).astype(np.float32)
        weight = 0.30 + 0.70 * (1.0 - rgb.mean(axis=2, keepdims=True))
        rgb = rgb + g * grain * weight

    a[..., :3] = np.clip(rgb, 0.0, 1.0)
    a[..., 3] = 1.0
    out = bpy.data.images.new("post", width=w, height=h, alpha=True, float_buffer=False)
    out.colorspace_settings.name = 'Non-Color'
    out.pixels.foreach_set(a.ravel())
    out.filepath_raw = out_png
    out.file_format = 'PNG'
    out.save()
    return out_png
