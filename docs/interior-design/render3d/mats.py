# -*- coding: utf-8 -*-
"""Procedural PBR material library — no external texture files needed.
Every surface gets roughness variation + micro-bump, which is what separates
a render from flat CG shading."""
import bpy

def s2l(c):
    c = c / 255.0
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4

def hexc(h):
    h = h.lstrip("#")
    return (s2l(int(h[0:2], 16)), s2l(int(h[2:4], 16)), s2l(int(h[4:6], 16)), 1.0)

def _set(bsdf, key, val):
    for k in ([key] if isinstance(key, str) else key):
        if k in bsdf.inputs:
            bsdf.inputs[k].default_value = val
            return True
    return False

def base(name, color="#CCCCCC", rough=0.6, metal=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    b = nt.nodes.get("Principled BSDF")
    b.inputs["Base Color"].default_value = hexc(color)
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metal
    return m, nt, b

def coords(nt, scale=(1, 1, 1), kind="Object"):
    tc = nt.nodes.new("ShaderNodeTexCoord")
    mp = nt.nodes.new("ShaderNodeMapping")
    mp.inputs["Scale"].default_value = scale
    nt.links.new(tc.outputs[kind], mp.inputs["Vector"])
    return mp

def noise(nt, vec, scale=8.0, detail=4.0, rough=0.5, distortion=0.0):
    n = nt.nodes.new("ShaderNodeTexNoise")
    n.inputs["Scale"].default_value = scale
    n.inputs["Detail"].default_value = detail
    if "Roughness" in n.inputs: n.inputs["Roughness"].default_value = rough
    if "Distortion" in n.inputs: n.inputs["Distortion"].default_value = distortion
    nt.links.new(vec, n.inputs["Vector"])
    return n

def maprange(nt, src, lo, hi):
    mr = nt.nodes.new("ShaderNodeMapRange")
    mr.inputs["To Min"].default_value = lo
    mr.inputs["To Max"].default_value = hi
    nt.links.new(src, mr.inputs["Value"])
    return mr

def bump(nt, b, height, strength=0.05, distance=0.02):
    bp = nt.nodes.new("ShaderNodeBump")
    bp.inputs["Strength"].default_value = strength
    bp.inputs["Distance"].default_value = distance
    nt.links.new(height, bp.inputs["Height"])
    nt.links.new(bp.outputs["Normal"], b.inputs["Normal"])
    return bp

def mixrgb(nt, fac, c1, c2):
    mx = nt.nodes.new("ShaderNodeMix")
    mx.data_type = 'RGBA'
    mx.inputs[6].default_value = hexc(c1) if isinstance(c1, str) else c1
    mx.inputs[7].default_value = hexc(c2) if isinstance(c2, str) else c2
    nt.links.new(fac, mx.inputs[0])
    return mx

def gridlines(nt, vec, pitch, width):
    """Thin saw-cut / panel joint lines on an XY grid, in object metres."""
    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    nt.links.new(vec, sep.inputs["Vector"])
    outs = []
    for ax in ("X", "Y"):
        d = nt.nodes.new("ShaderNodeMath"); d.operation = 'DIVIDE'
        d.inputs[1].default_value = pitch
        nt.links.new(sep.outputs[ax], d.inputs[0])
        f = nt.nodes.new("ShaderNodeMath"); f.operation = 'FRACT'
        nt.links.new(d.outputs[0], f.inputs[0])
        # symmetric distance to the nearest joint
        s = nt.nodes.new("ShaderNodeMath"); s.operation = 'SUBTRACT'
        s.inputs[1].default_value = 0.5
        nt.links.new(f.outputs[0], s.inputs[0])
        a = nt.nodes.new("ShaderNodeMath"); a.operation = 'ABSOLUTE'
        nt.links.new(s.outputs[0], a.inputs[0])
        lt = nt.nodes.new("ShaderNodeMath"); lt.operation = 'LESS_THAN'
        lt.inputs[1].default_value = max(0.002, 0.5 - width / pitch)
        nt.links.new(a.outputs[0], lt.inputs[0])
        inv = nt.nodes.new("ShaderNodeMath"); inv.operation = 'SUBTRACT'
        inv.inputs[0].default_value = 1.0
        nt.links.new(lt.outputs[0], inv.inputs[1])
        outs.append(inv.outputs[0])
    mx = nt.nodes.new("ShaderNodeMath"); mx.operation = 'MAXIMUM'
    nt.links.new(outs[0], mx.inputs[0]); nt.links.new(outs[1], mx.inputs[1])
    return mx.outputs[0]

# ------------------------------------------------------------------ library
def screed(name="screed", color="#D2D2CE", joint_pitch=1.5):
    """Power-floated / sealed screed: large mottling, varied gloss, saw cuts."""
    m, nt, b = base(name, color, 0.22)
    mp = coords(nt, (0.35, 0.35, 0.35))
    mot = noise(nt, mp.outputs["Vector"], scale=2.2, detail=6, rough=0.6)
    col = mixrgb(nt, mot.outputs["Fac"], "#C9C9C5", "#DAD9D4")
    fine = coords(nt, (1, 1, 1))
    jn = gridlines(nt, fine.outputs["Vector"], joint_pitch, 0.006)
    dark = mixrgb(nt, jn, (0, 0, 0, 1), (0, 0, 0, 1))
    dark.inputs[7].default_value = hexc("#9C9C99")
    nt.links.new(col.outputs[2], dark.inputs[6])
    nt.links.new(dark.outputs[2], b.inputs["Base Color"])
    rn = noise(nt, mp.outputs["Vector"], scale=5.0, detail=5, rough=0.55)
    mr = maprange(nt, rn.outputs["Fac"], 0.13, 0.34)
    nt.links.new(mr.outputs["Result"], b.inputs["Roughness"])
    micro = noise(nt, coords(nt, (60, 60, 60)).outputs["Vector"], scale=14, detail=6)
    bump(nt, b, micro.outputs["Fac"], 0.09, 0.004)
    return m

def paint(name="paint", color="#F1F0EA", rough=0.78):
    """Emulsion on plaster: near-flat, but never perfectly flat."""
    m, nt, b = base(name, color, rough)
    mp = coords(nt, (7, 7, 7))
    n = noise(nt, mp.outputs["Vector"], scale=9, detail=6, rough=0.6)
    mr = maprange(nt, n.outputs["Fac"], rough - 0.07, rough + 0.07)
    nt.links.new(mr.outputs["Result"], b.inputs["Roughness"])
    micro = noise(nt, coords(nt, (90, 90, 90)).outputs["Vector"], scale=18, detail=5)
    bump(nt, b, micro.outputs["Fac"], 0.05, 0.002)
    return m

def alupanel(name="alu", color="#383E42", pitch=1.2):
    """Powder-coated / PVDF aluminium panel with open joints and fine brushing."""
    m, nt, b = base(name, color, 0.46)
    mp = coords(nt, (1, 1, 1))
    jn = gridlines(nt, mp.outputs["Vector"], pitch, 0.010)
    col = mixrgb(nt, jn, color, "#22262A")
    nt.links.new(col.outputs[2], b.inputs["Base Color"])
    brush = noise(nt, coords(nt, (2, 90, 90)).outputs["Vector"], scale=24, detail=3)
    mr = maprange(nt, brush.outputs["Fac"], 0.40, 0.53)
    nt.links.new(mr.outputs["Result"], b.inputs["Roughness"])
    bump(nt, b, jn, 0.30, 0.006)
    return m

def brushed_steel(name="steel", color="#C4C9CB", rough=0.24, metal=1.0):
    m, nt, b = base(name, color, rough, metal)
    br = noise(nt, coords(nt, (1.5, 120, 120)).outputs["Vector"], scale=30, detail=3)
    mr = maprange(nt, br.outputs["Fac"], rough - 0.07, rough + 0.07)
    nt.links.new(mr.outputs["Result"], b.inputs["Roughness"])
    bump(nt, b, br.outputs["Fac"], 0.12, 0.0015)
    return m

def birch(name="birch"):
    """Birch plywood: long grain plus the ply-edge banding."""
    m, nt, b = base(name, "#CDAE86", 0.48)
    mp = coords(nt, (0.6, 0.16, 5.0))
    g = noise(nt, mp.outputs["Vector"], scale=12, detail=8, rough=0.62, distortion=0.9)
    col = mixrgb(nt, g.outputs["Fac"], "#BE9A70", "#DCC49E")
    nt.links.new(col.outputs[2], b.inputs["Base Color"])
    rn = noise(nt, mp.outputs["Vector"], scale=20, detail=4)
    mr = maprange(nt, rn.outputs["Fac"], 0.36, 0.56)
    nt.links.new(mr.outputs["Result"], b.inputs["Roughness"])
    bump(nt, b, g.outputs["Fac"], 0.10, 0.003)
    return m

def carpet(name="carpet", color="#5B6165"):
    m, nt, b = base(name, color, 0.94)
    _set(b, "Sheen Weight", 0.25)
    mp = coords(nt, (140, 140, 140))
    n = noise(nt, mp.outputs["Vector"], scale=22, detail=8, rough=0.75)
    col = mixrgb(nt, n.outputs["Fac"], "#4E5458", "#6A7074")
    nt.links.new(col.outputs[2], b.inputs["Base Color"])
    bump(nt, b, n.outputs["Fac"], 0.42, 0.004)
    tile = gridlines(nt, coords(nt, (1, 1, 1)).outputs["Vector"], 0.5, 0.004)
    bump2 = nt.nodes.new("ShaderNodeBump")
    return m

def fabric(name="fabric", color="#5E6569"):
    m, nt, b = base(name, color, 0.86)
    _set(b, "Sheen Weight", 0.45)
    mp = coords(nt, (200, 200, 200))
    n = noise(nt, mp.outputs["Vector"], scale=26, detail=6)
    bump(nt, b, n.outputs["Fac"], 0.30, 0.0025)
    mr = maprange(nt, n.outputs["Fac"], 0.80, 0.94)
    nt.links.new(mr.outputs["Result"], b.inputs["Roughness"])
    return m

def plastic(name="plastic", color="#2C3134", rough=0.42):
    m, nt, b = base(name, color, rough)
    mp = coords(nt, (110, 110, 110))
    n = noise(nt, mp.outputs["Vector"], scale=20, detail=5)
    bump(nt, b, n.outputs["Fac"], 0.10, 0.0012)
    mr = maprange(nt, n.outputs["Fac"], rough - 0.06, rough + 0.06)
    nt.links.new(mr.outputs["Result"], b.inputs["Roughness"])
    return m

def worktop(name="worktop", color="#F0EFE8"):
    m, nt, b = base(name, color, 0.30)
    mp = coords(nt, (25, 25, 25))
    n = noise(nt, mp.outputs["Vector"], scale=16, detail=6)
    mr = maprange(nt, n.outputs["Fac"], 0.22, 0.38)
    nt.links.new(mr.outputs["Result"], b.inputs["Roughness"])
    bump(nt, b, n.outputs["Fac"], 0.06, 0.0012)
    return m

def ceiling_tile(name="mineral", color="#EFEEE9", pitch=0.6):
    m, nt, b = base(name, color, 0.94)
    mp = coords(nt, (1, 1, 1))
    jn = gridlines(nt, mp.outputs["Vector"], pitch, 0.005)
    col = mixrgb(nt, jn, color, "#C6C5C0")
    nt.links.new(col.outputs[2], b.inputs["Base Color"])
    micro = noise(nt, coords(nt, (150, 150, 150)).outputs["Vector"], scale=24, detail=7)
    add = nt.nodes.new("ShaderNodeMath"); add.operation = 'ADD'
    nt.links.new(jn, add.inputs[0]); nt.links.new(micro.outputs["Fac"], add.inputs[1])
    bump(nt, b, add.outputs[0], 0.22, 0.004)
    return m

def marking(name="line", color="#E8B900"):
    """Traffic-yellow floor paint with realistic wear."""
    m, nt, b = base(name, color, 0.42)
    mp = coords(nt, (16, 16, 16))
    n = noise(nt, mp.outputs["Vector"], scale=11, detail=7, rough=0.7)
    col = mixrgb(nt, n.outputs["Fac"], "#C79E06", color)
    nt.links.new(col.outputs[2], b.inputs["Base Color"])
    mr = maprange(nt, n.outputs["Fac"], 0.33, 0.55)
    nt.links.new(mr.outputs["Result"], b.inputs["Roughness"])
    return m

def glazing(name="glass", tint="#EEF4F5"):
    m, nt, b = base(name, tint, 0.02)
    _set(b, ["Transmission Weight", "Transmission"], 1.0)
    _set(b, "IOR", 1.52)
    m.use_backface_culling = False
    return m

def emitter(name="lamp", color="#FFF2DA", strength=20.0):
    m = bpy.data.materials.new(name); m.use_nodes = True
    nt = m.node_tree
    for n in list(nt.nodes):
        if n.type != 'OUTPUT_MATERIAL': nt.nodes.remove(n)
    e = nt.nodes.new("ShaderNodeEmission")
    e.inputs[0].default_value = hexc(color)
    e.inputs[1].default_value = strength
    nt.links.new(e.outputs[0], nt.nodes["Material Output"].inputs[0])
    return m
