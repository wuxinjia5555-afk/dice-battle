# -*- coding: utf-8 -*-
"""Furniture geometry: a credible task chair, built once and instanced."""
import bpy, math

def _cube(sx, sy, sz, loc, rot=(0, 0, 0), material=None):
    bpy.ops.mesh.primitive_cube_add(size=1)
    o = bpy.context.object
    o.scale = (sx, sy, sz); o.location = loc; o.rotation_euler = rot
    if material: o.data.materials.append(material)
    return o

def _cyl(r, h, loc, rot=(0, 0, 0), verts=20, material=None):
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=r, depth=h, location=loc)
    o = bpy.context.object
    o.rotation_euler = rot
    if material: o.data.materials.append(material)
    return o

def _mod(o, subsurf=0, bevel=0.006, seg=2):
    if bevel:
        b = o.modifiers.new("bev", 'BEVEL')
        b.width = bevel; b.segments = seg
        b.limit_method = 'ANGLE'; b.angle_limit = math.radians(30)
    if subsurf:
        s = o.modifiers.new("sub", 'SUBSURF')
        s.levels = subsurf; s.render_levels = subsurf
    return o

def task_chair(fabric, plastic, steel, name="TaskChair"):
    """Five-star base, gas lift, contoured seat, mesh back, armrests."""
    parts = []
    # --- five-star base + castors
    for i in range(5):
        a = i * 2 * math.pi / 5
        arm = _cube(0.30, 0.055, 0.028, (0.155*math.cos(a), 0.155*math.sin(a), 0.055),
                    (0, 0, a), plastic)
        _mod(arm, bevel=0.010, seg=3); parts.append(arm)
        wx, wy = 0.30*math.cos(a), 0.30*math.sin(a)
        fork = _cube(0.035, 0.028, 0.055, (wx, wy, 0.058), (0, 0, a), plastic)
        _mod(fork, bevel=0.006); parts.append(fork)
        w = _cyl(0.030, 0.022, (wx, wy, 0.030), (math.pi/2, 0, a), 16, plastic)
        parts.append(w)
    col = _cyl(0.032, 0.30, (0, 0, 0.20), verts=20, material=steel); parts.append(col)
    cov = _cyl(0.046, 0.16, (0, 0, 0.15), verts=20, material=plastic); parts.append(cov)
    mech = _cube(0.16, 0.20, 0.05, (0, 0, 0.375), material=plastic)
    _mod(mech, bevel=0.008); parts.append(mech)
    lever = _cyl(0.010, 0.16, (0.13, -0.05, 0.375), (0, math.pi/2, 0), 10, plastic)
    parts.append(lever)

    # --- seat: rounded cushion
    seat = _cube(0.48, 0.46, 0.085, (0, 0, 0.445), material=fabric)
    _mod(seat, subsurf=2, bevel=0.020, seg=3); parts.append(seat)
    seatpan = _cube(0.46, 0.44, 0.020, (0, 0, 0.395), material=plastic)
    _mod(seatpan, bevel=0.008); parts.append(seatpan)

    # --- backrest: tilted, softly rounded
    tilt = math.radians(-9)
    back = _cube(0.44, 0.075, 0.50, (0, 0.245, 0.755), (tilt, 0, 0), material=fabric)
    _mod(back, subsurf=2, bevel=0.018, seg=3); parts.append(back)
    frame = _cube(0.40, 0.030, 0.46, (0, 0.288, 0.752), (tilt, 0, 0), material=plastic)
    _mod(frame, bevel=0.010); parts.append(frame)
    stem = _cube(0.10, 0.05, 0.24, (0, 0.235, 0.520), (tilt, 0, 0), material=plastic)
    _mod(stem, bevel=0.010); parts.append(stem)

    # --- armrests
    for sx in (-1, 1):
        post = _cube(0.045, 0.055, 0.24, (sx*0.265, 0.10, 0.545), material=plastic)
        _mod(post, bevel=0.010); parts.append(post)
        pad = _cube(0.070, 0.24, 0.030, (sx*0.265, 0.02, 0.678), material=plastic)
        _mod(pad, subsurf=1, bevel=0.012, seg=3); parts.append(pad)

    # bake modifiers, then join into one instanceable mesh
    for o in parts:
        bpy.context.view_layer.objects.active = o
        for m in list(o.modifiers):
            try: bpy.ops.object.modifier_apply(modifier=m.name)
            except Exception: pass
    bpy.ops.object.select_all(action='DESELECT')
    for o in parts: o.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    bpy.ops.object.join()
    ch = bpy.context.object
    ch.name = name
    # join inherits the active object's transform - bake it so instances can
    # safely reset scale/rotation to identity
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    try:
        bpy.ops.object.shade_auto_smooth(angle=math.radians(38))
    except Exception:
        bpy.ops.object.shade_smooth()
    return ch

def instance(src, x, y, z=0.0, rotz=0.0, scale=1.0):
    o = src.copy()               # linked duplicate: shares mesh data
    o.location = (x, y, z)
    o.rotation_euler = (0, 0, rotz)
    o.scale = (scale, scale, scale)
    bpy.context.collection.objects.link(o)
    return o

def import_plant(path, pot_color=(0.045, 0.052, 0.058, 1.0)):
    """Khronos DiffuseTransmissionPlant (CC-BY 4.0). Strip its lights/cameras,
    join the meshes, recolour the terracotta pot to RAL 7016."""
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=path)
    new = [o for o in bpy.data.objects if o not in before]
    drop = ("firefly", "wing", "light")
    for o in list(new):
        if o.type in ('LIGHT', 'CAMERA') or any(k in o.name.lower() for k in drop):
            bpy.data.objects.remove(o, do_unlink=True)
            new.remove(o)
    meshes = [o for o in new if o.type == 'MESH']
    for o in meshes:
        o.animation_data_clear()
        for slot in o.material_slots:
            m = slot.material
            if not m: continue
            nm = m.name.lower()
            if any(k in nm for k in ("pot", "terra", "clay", "ceramic", "vase", "base")):
                b = m.node_tree.nodes.get("Principled BSDF")
                if b:
                    b.inputs["Base Color"].default_value = pot_color
                    for l in list(m.node_tree.links):
                        if l.to_socket == b.inputs["Base Color"]:
                            m.node_tree.links.remove(l)
                    b.inputs["Roughness"].default_value = 0.55
    if not meshes: return None
    bpy.ops.object.select_all(action='DESELECT')
    for o in meshes: o.select_set(True)
    bpy.context.view_layer.objects.active = meshes[0]
    if len(meshes) > 1: bpy.ops.object.join()
    p = bpy.context.object
    p.name = "Plant"
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    return p
