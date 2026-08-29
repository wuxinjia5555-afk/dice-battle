# -*- coding: utf-8 -*-
"""Qiangtong Machinery Level 1 - Cycles interior renders, v2.
Procedural PBR surfaces, physical Nishita sky, modelled task chairs,
Khronos CC-BY potted plant. Geometry follows the client's 1F plan."""
import bpy, math, sys, time, os
SP = "/tmp/claude-0/-home-user-dice-battle/ba654f70-bcb3-5947-9192-6e241e895a6e/scratchpad/"
sys.path.insert(0, SP)
import mats, props, detail

# ------------------------------------------------------------------ helpers
def box(name, x0, x1, y0, y1, z0, z1, material, bevel=0.007):
    bpy.ops.mesh.primitive_cube_add(size=1)
    o = bpy.context.object; o.name = name
    o.location = ((x0+x1)/2, (y0+y1)/2, (z0+z1)/2)
    o.scale = (abs(x1-x0), abs(y1-y0), abs(z1-z0))
    bpy.ops.object.transform_apply(scale=True)
    o.data.materials.append(material)
    if bevel:
        b = o.modifiers.new("bev", 'BEVEL')
        b.width = bevel; b.segments = 2
        b.limit_method = 'ANGLE'; b.angle_limit = math.radians(35)
    return o

def cyl(name, x, y, z0, z1, r, material, verts=20):
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=r, depth=abs(z1-z0),
                                        location=(x, y, (z0+z1)/2))
    o = bpy.context.object; o.name = name
    o.data.materials.append(material)
    bpy.ops.object.shade_smooth()
    return o

def area(name, x, y, z, sx, sy, energy, rot=(0,0,0), color=(1,1,1)):
    bpy.ops.object.light_add(type='AREA', location=(x, y, z))
    L = bpy.context.object; L.name = name
    L.data.shape = 'RECTANGLE'; L.data.size = sx; L.data.size_y = sy
    L.data.energy = energy; L.data.color = color
    L.rotation_euler = rot
    L.visible_camera = False
    L.visible_glossy = False
    L.visible_transmission = False
    return L

def camera(loc, rot, lens=20.0, shift_y=0.0, dof_dist=None, fstop=6.0):
    bpy.ops.object.camera_add(location=loc)
    c = bpy.context.object
    c.rotation_euler = rot; c.data.lens = lens; c.data.shift_y = shift_y
    if dof_dist:
        c.data.dof.use_dof = True
        c.data.dof.focus_distance = dof_dist
        c.data.dof.aperture_fstop = fstop
    bpy.context.scene.camera = c
    return c

def sky(strength=1.0, sun_elev=38.0, sun_rot=200.0, sun_size=3.5, dust=1.2):
    w = bpy.data.worlds.new("W"); bpy.context.scene.world = w
    w.use_nodes = True
    nt = w.node_tree
    bg = nt.nodes["Background"]
    bg.inputs[1].default_value = strength
    st = nt.nodes.new("ShaderNodeTexSky")
    for t in ('MULTIPLE_SCATTERING', 'NISHITA', 'SINGLE_SCATTERING', 'HOSEK_WILKIE'):
        try:
            st.sky_type = t; break
        except TypeError:
            continue
    for attr, val in (("sun_elevation", math.radians(sun_elev)),
                      ("sun_rotation", math.radians(sun_rot)),
                      ("sun_size", math.radians(sun_size)),
                      ("sun_intensity", 0.0),
                      ("dust_density", dust),
                      ("air_density", 1.0),
                      ("altitude", 30)):
        try: setattr(st, attr, val)
        except Exception: pass
    nt.links.new(st.outputs[0], bg.inputs[0])
    return w

def newscene():
    bpy.ops.wm.read_factory_settings(use_empty=True)

def yard(mat_yard, z=-0.16, size=140.0, cx=0.0, cy=0.0):
    """Concrete apron outside the windows - stops the sky model's dark ground
    half from reading as a sea horizon."""
    bpy.ops.mesh.primitive_plane_add(size=size, location=(cx, cy, z))
    o = bpy.context.object; o.name = "yard"
    o.data.materials.append(mat_yard)
    return o

def setup(w, h, samples, out, thr=0.006):
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'
    sc.cycles.use_adaptive_sampling = True
    sc.cycles.adaptive_threshold = thr
    sc.cycles.samples = samples
    sc.cycles.use_denoising = True
    try: sc.cycles.denoiser = 'OPENIMAGEDENOISE'
    except Exception: pass
    sc.cycles.max_bounces = 10
    sc.cycles.diffuse_bounces = 5
    sc.cycles.glossy_bounces = 5
    sc.cycles.transmission_bounces = 10
    sc.cycles.caustics_reflective = False
    sc.cycles.caustics_refractive = False
    # Archviz convention: glazing is transparent to shadow rays, so the sun
    # throws a crisp patch instead of being swallowed as a refractive caustic.
    for o in bpy.data.objects:
        if o.type != 'MESH': continue
        for slot in o.material_slots:
            if slot.material and slot.material.name.startswith("glass"):
                o.visible_shadow = False
                break
    sc.render.resolution_x = w; sc.render.resolution_y = h
    sc.render.filepath = out
    sc.render.image_settings.file_format = 'PNG'
    sc.view_settings.view_transform = 'AgX'
    sc.view_settings.look = 'AgX - Medium High Contrast'
    sc.view_settings.exposure = -1.15

def M():
    P = _M()
    for k in ("wall", "wall2", "floor", "anthp"):
        detail.add_grime(P[k], strength=0.26, distance=0.55)
    return P

def _M():
    return dict(
        wall   = mats.paint("wall_9010", "#F1F0EA", 0.78),
        wall2  = mats.paint("wall_9010b", "#EAE9E2", 0.80),
        floor  = mats.screed("floor_7035", "#D2D2CE", 1.5),
        anth   = mats.alupanel("anth_7016", "#383E42", 1.2),
        anthp  = mats.paint("anth_paint", "#383E42", 0.62),
        black  = mats.paint("black_9005", "#1B1E20", 0.86),
        yellow = mats.marking("mark_1023"),
        steel  = mats.brushed_steel("steel"),
        dsteel = mats.brushed_steel("dsteel", "#33383B", 0.36, 0.85),
        glass  = mats.glazing("glass"),
        birch  = mats.birch("birch"),
        top    = mats.worktop("worktop"),
        tile   = mats.ceiling_tile("mineral"),
        carpet = mats.carpet("carpet"),
        fabric = mats.fabric("fabric", "#7B8286"),
        plastic= mats.plastic("plastic"),
        screen = mats.plastic("screen", "#141719", 0.24),
        screenon = mats.emitter("screen_on", "#2E4C66", 0.45),
        rubber = mats.plastic("rubber", "#23282B", 0.78),
        timber = mats.birch("timber"),
        wrap   = mats.plastic("wrap", "#C4CBC8", 0.30),
        paper  = mats.paint("paper", "#F5F4EF", 0.62),
        ink    = mats.plastic("ink", "#1D2226", 0.50),
        cup    = mats.plastic("cup", "#E7E6E0", 0.28),
        coffee = mats.plastic("coffee", "#3A2317", 0.16),
        divider= mats.fabric("divider", "#9AA1A5"),
        yardm  = mats.paint("yard_apron", "#A9AFB2", 0.90),
        lamp   = mats.emitter("lamp", "#FFF3DE", 22.0),
        wash   = mats.emitter("wash", "#FFF6E6", 13.0),
        logo   = mats.paint("logo", "#F4F4F0", 0.40),
        sub    = mats.paint("sub", "#8E9599", 0.55),
    )

def set_emit(material, value):
    for n in material.node_tree.nodes:
        if n.type == 'EMISSION':
            n.inputs[1].default_value = value

def text3d(body, x, y, z, size, extrude, material, spacing=1.0):
    bpy.ops.object.text_add(location=(x, y, z))
    t = bpy.context.object
    t.data.body = body; t.data.size = size; t.data.extrude = extrude
    t.data.align_x = 'CENTER'; t.data.space_character = spacing
    t.data.bevel_depth = 0.0015
    t.rotation_euler = (math.pi/2, 0, math.pi)
    t.data.materials.append(material)
    return t

# ============================================================== HALL
def hall():
    newscene(); P = M(); sky(0.55, 34, 210)
    detail.sun(elev_deg=33.0, azim_deg=188.0, energy=22.0, color=(1.0, 0.93, 0.80))
    W, D, H, T = 5.63, 7.72, 3.60, 0.18
    box("floor", -T, W+T, -T, D+T, -0.15, 0.0, P["floor"], bevel=0)
    box("ceil",  -T, W+T, -T, D+T, H, H+0.15, P["black"], bevel=0)

    box("s_wall", 0, W, -T, 0, 0, H, P["anth"], bevel=0)
    box("s_skirt", 0.0, W, -0.004, 0.014, 0.0, 0.12, P["steel"])
    box("wash_slot", 0.10, W-0.10, 0.02, 0.17, H-0.30, H-0.255, P["wash"], bevel=0)
    text3d("QIANGTONG", W/2, 0.016, 1.62, 0.355, 0.014, P["logo"], spacing=1.44)
    text3d("MASCHINENBAU", W/2, 0.016, 1.30, 0.112, 0.008, P["sub"], spacing=1.95)

    dx0, dx1, dh = 1.08, 4.48, 3.00
    box("n_l", 0, dx0, D, D+T, 0, H, P["wall"], bevel=0)
    box("n_r", dx1, W, D, D+T, 0, H, P["wall"], bevel=0)
    box("n_t", dx0, dx1, D, D+T, dh, H, P["wall"], bevel=0)
    box("n_track", dx0-0.10, dx1+0.10, D-0.26, D-0.17, dh, dh+0.28, P["dsteel"])
    box("n_dado_l", 0, dx0, D-0.008, D, 0, 1.20, P["anthp"], bevel=0)
    box("n_dado_r", dx1, W, D-0.008, D, 0, 1.20, P["anthp"], bevel=0)
    box("n_guard_l", dx0-0.06, dx0, D-0.20, D, 0, 1.10, P["steel"])
    box("n_guard_r", dx1, dx1+0.06, D-0.20, D, 0, 1.10, P["steel"])

    box("e_wall", W, W+T, 0, D, 0, H, P["wall2"], bevel=0)
    box("e_dado", W-0.008, W, 0, D, 0, 1.20, P["anthp"], bevel=0)
    box("e_line", W-0.012, W, 0, D, 1.20, 1.228, P["steel"])
    for i, (a, b) in enumerate([(2.30, 3.70), (4.30, 5.70)]):
        box("e_pan%d" % i, W-0.032, W-0.008, a, b, 1.60, 2.14, P["top"])
        box("e_pt%d" % i, W-0.034, W-0.008, a, b, 1.545, 1.60, P["anthp"])

    py0, py1, ph = 4.55, 6.75, 2.32
    box("w_a", -T, 0, 0, py0, 0, H, P["wall2"], bevel=0)
    box("w_b", -T, 0, py1, D, 0, H, P["wall2"], bevel=0)
    box("w_c", -T, 0, py0, py1, ph, H, P["wall2"], bevel=0)
    box("w_dado_a", 0, 0.008, 0, py0, 0, 1.20, P["anthp"], bevel=0)
    box("w_dado_b", 0, 0.008, py1, D, 0, 1.20, P["anthp"], bevel=0)
    box("portal_head", -0.03, 0.03, py0-0.03, py1+0.03, ph, ph+0.06, P["black"])
    box("portal_back", -1.05, -0.99, py0, py1, 0, ph, P["anthp"], bevel=0)
    box("portal_fl", -1.05, 0, py0, py1, -0.001, 0.001, P["floor"], bevel=0)

    for lx in (0.20, 2.30):
        box("lane%.1f" % lx, lx, lx+0.10, 1.55, D, 0.0015, 0.004, P["yellow"], bevel=0)
    box("lane_x", 0.20, 2.40, 1.55, 1.65, 0.0015, 0.004, P["yellow"], bevel=0)

    for cx in (1.00, 2.815, 4.63):
        box("tray%.2f" % cx, cx-0.09, cx+0.09, 1.30, D-0.30, H-0.14, H-0.05, P["dsteel"])
        box("pend%.2f" % cx, cx-0.055, cx+0.055, 1.60, D-0.55, 3.00, 3.06, P["dsteel"])
        box("lampf%.2f" % cx, cx-0.048, cx+0.048, 1.62, D-0.57, 2.962, 3.00, P["lamp"], bevel=0)
        for py in (2.20, 6.20):
            cyl("rod%.2f_%.1f" % (cx, py), cx, py, 3.06, H, 0.006, P["dsteel"], verts=8)

    box("desk", 1.78, 4.18, 0.30, 1.00, 0.0, 1.00, P["anth"], bevel=0.006)
    box("desk_top", 1.72, 4.24, 0.24, 1.06, 1.00, 1.05, P["top"], bevel=0.008)
    box("desk_reveal", 1.78, 4.18, 0.292, 0.308, 0.10, 0.13, P["steel"])
    box("plinth", 4.42, 5.22, 2.40, 3.20, 0.0, 0.88, P["anth"], bevel=0.006)
    box("plinth_top", 4.38, 5.26, 2.36, 3.24, 0.88, 0.92, P["top"], bevel=0.008)
    cyl("part_body", 4.82, 2.80, 0.92, 1.28, 0.17, P["dsteel"], verts=40)
    cyl("part_bore", 4.82, 2.80, 1.27, 1.33, 0.085, P["plastic"], verts=28)
    box("part_flange", 4.62, 5.02, 2.60, 3.00, 0.92, 0.99, P["steel"], bevel=0.010)
    box("bench", 3.62, 5.02, 2.52, 2.96, 0.0, 0.40, P["anth"], bevel=0.006)
    box("bench_top", 3.57, 5.07, 2.47, 3.01, 0.40, 0.45, P["top"], bevel=0.012)

    pt = props.import_plant(SP + "assets/plant.glb")
    if pt:
        pt.location = (4.98, 5.62, 0.0); pt.rotation_euler = (0, 0, math.radians(40))
        props.instance(pt, 5.08, 1.95, 0.0, math.radians(-25))

    area("day", (dx0+dx1)/2, D + 1.3, 1.60, 3.30, 2.85, 90,
         rot=(math.radians(90), 0, math.radians(180)), color=(0.90, 0.95, 1.0))
    area("bounce", W/2, D*0.52, H-0.30, 4.8, 5.4, 330,
         rot=(math.radians(180), 0, 0), color=(1.0, 0.97, 0.93))
    area("wallfill", W/2, 1.50, 2.60, 4.6, 1.1, 260,
         rot=(math.radians(152), 0, 0), color=(1.0, 0.96, 0.90))
    # clutter: this hall is also the goods route, so it should look used
    detail.doormat((dx0+dx1)/2, D - 0.62, 2.10, 1.05, P["rubber"])
    carton = mats.paint("carton", "#B08D63", 0.86)
    for (bx, by, bw, bd, bh, brz) in ((0.92, 1.72, 0.52, 0.42, 0.40, 6),
                                      (1.48, 1.62, 0.44, 0.38, 0.34, -9),
                                      (0.96, 1.70, 0.46, 0.36, 0.28, 3)):
        z0 = 0.40 if bh == 0.28 else 0.0
        box("carton%.2f_%.2f" % (bx, bh), bx-bw/2, bx+bw/2, by-bd/2, by+bd/2,
            z0, z0+bh, carton, bevel=0.010)
    detail.papers(2.55, 0.66, 1.05, P["paper"], n=5, rz=math.radians(8))
    detail.mug(3.42, 0.60, 1.05, P["cup"], P["coffee"])
    detail.books(3.86, 0.68, 1.05, [P["ink"], P["anthp"], P["birch"]], rz=math.radians(-11))
    detail.bin_(4.62, 1.32, P["anthp"], h=0.32, r=0.135)
    camera((2.42, 6.78, 1.52), (math.radians(90), 0, math.radians(184.5)),
           lens=20.0, shift_y=0.010, dof_dist=6.2, fstop=6.0)

# ============================================================== OFFICE
def office():
    newscene(); P = M(); sky(1.15, 30, 150)
    detail.sun(elev_deg=36.0, azim_deg=201.0, energy=24.0, color=(1.0, 0.93, 0.80))
    set_emit(P["lamp"], 6.5); set_emit(P["screenon"], 0.9)
    W, D, H, T = 7.56, 7.54, 2.80, 0.18
    box("floor", -T, W+T, -T, D+T, -0.15, 0.0, P["floor"], bevel=0)
    box("ceil",  -T, W+T, -T, D+T, H, H+0.15, P["tile"], bevel=0)
    yard(P["yardm"], -0.16, 170.0, W/2, D + 32.0)
    sill, head = 0.95, 2.42

    def window_wall(axis, wins, length, other, dado=0.90):
        prev = 0.0
        for i, (a, b) in enumerate(wins):
            if axis == 'N':
                box("nw%d" % i, prev, a, D, D+T, sill, head, P["wall"], bevel=0)
                box("ngl%d" % i, a+0.05, b-0.05, D+0.06, D+0.10, sill+0.05, head-0.05, P["glass"], bevel=0)
                box("nfb%d" % i, a, b, D+0.02, D+0.15, sill, sill+0.06, P["dsteel"])
                box("nft%d" % i, a, b, D+0.02, D+0.15, head-0.06, head, P["dsteel"])
                box("nfl%d" % i, a, a+0.06, D+0.02, D+0.15, sill, head, P["dsteel"])
                box("nfr%d" % i, b-0.06, b, D+0.02, D+0.15, sill, head, P["dsteel"])
                for k in (1, 2):
                    mx = a + (b-a)*k/3.0
                    box("nmu%d_%d" % (i, k), mx-0.03, mx+0.03, D+0.02, D+0.15, sill, head, P["dsteel"])
                box("nmh%d" % i, a, b, D+0.02, D+0.15, 1.71, 1.77, P["dsteel"])
                box("nsill%d" % i, a-0.04, b+0.04, D-0.03, D+0.06, sill-0.03, sill, P["top"])
                area("sunN%d" % i, (a+b)/2, D+1.1, (sill+head)/2, (b-a)*0.92, head-sill, 55,
                     rot=(math.radians(90), 0, math.radians(180)), color=(0.90, 0.95, 1.0))
            else:
                box("ww%d" % i, -T, 0, prev, a, sill, head, P["wall2"], bevel=0)
                box("wgl%d" % i, -0.10, -0.06, a+0.05, b-0.05, sill+0.05, head-0.05, P["glass"], bevel=0)
                box("wfb%d" % i, -0.15, -0.02, a, b, sill, sill+0.06, P["dsteel"])
                box("wft%d" % i, -0.15, -0.02, a, b, head-0.06, head, P["dsteel"])
                box("wsill%d" % i, -0.06, 0.03, a-0.04, b+0.04, sill-0.03, sill, P["top"])
                area("sunW%d" % i, -1.1, (a+b)/2, (sill+head)/2, (b-a)*0.92, head-sill, 35,
                     rot=(math.radians(90), 0, math.radians(-90)), color=(0.92, 0.96, 1.0))
            prev = b
        return prev

    box("n_bot", 0, W, D, D+T, 0, sill, P["wall"], bevel=0)
    box("n_top", 0, W, D, D+T, head, H, P["wall"], bevel=0)
    box("n_dado", 0, W, D-0.008, D, 0, 0.90, P["anthp"], bevel=0)
    box("n_line", 0, W, D-0.012, D, 0.90, 0.928, P["steel"])
    pv = window_wall('N', [(0.35, 3.20), (4.10, 7.00)], W, None)
    box("n_end", pv, W, D, D+T, sill, head, P["wall"], bevel=0)

    box("w_bot", -T, 0, 0, D, 0, sill, P["wall2"], bevel=0)
    box("w_top", -T, 0, 0, D, head, H, P["wall2"], bevel=0)
    box("w_dado", 0, 0.008, 0, D, 0, 0.90, P["anthp"], bevel=0)
    box("w_line", 0, 0.012, 0, D, 0.90, 0.928, P["steel"])
    pv = window_wall('W', [(1.00, 3.40), (4.20, 6.00)], D, None)
    box("w_end", -T, 0, pv, D, sill, head, P["wall2"], bevel=0)

    box("e_wall", W, W+T, 0, D, 0, H, P["wall2"], bevel=0)
    box("e_dado", W-0.008, W, 0, D, 0, 0.90, P["anthp"], bevel=0)
    box("e_line", W-0.012, W, 0, D, 0.90, 0.928, P["steel"])
    box("board_f", W-0.038, W-0.010, 2.70, 5.30, 1.15, 2.28, P["top"])
    box("board_t", W-0.040, W-0.010, 2.70, 5.30, 2.28, 2.34, P["anthp"])
    box("store", W-0.62, W-0.04, 4.30, 6.90, 0.0, 0.86, P["anth"], bevel=0.006)
    box("store_t", W-0.66, W-0.02, 4.26, 6.94, 0.86, 0.90, P["top"], bevel=0.008)
    box("s_wall", 0, W, -T, 0, 0, H, P["wall2"], bevel=0)
    box("s_dado", 0, W, 0, 0.008, 0, 0.90, P["anthp"], bevel=0)

    for lx in (2.70, 4.40):
        box("lane%.2f" % lx, lx, lx+0.10, 0.30, D-0.30, 0.0015, 0.004, P["yellow"], bevel=0)

    for cx in (1.05, 2.35, 5.21, 6.51):
        box("pend%.2f" % cx, cx-0.07, cx+0.07, 1.60, D-0.55, 2.50, 2.56, P["dsteel"])
        box("lampf%.2f" % cx, cx-0.06, cx+0.06, 1.62, D-0.57, 2.457, 2.50, P["lamp"], bevel=0)
        for py in (2.30, 6.20):
            cyl("rod%.2f_%.1f" % (cx, py), cx, py, 2.56, H, 0.005, P["dsteel"], verts=8)

    chair = props.task_chair(P["fabric"], P["plastic"], P["steel"])
    chair.location = (30, 30, 0)
    for ci, (dx0, dx1) in enumerate([(1.40, 2.60), (4.60, 5.80)]):
        y0, y1 = 2.10, 6.60
        mid = (dx0 + dx1)/2
        box("dtop%d" % ci, dx0, dx1, y0, y1, 0.72, 0.75, P["top"], bevel=0.006)
        for gy in (y0+0.32, y1-0.32):
            box("dga%d_%.2f" % (ci, gy), dx0+0.05, dx0+0.11, gy-0.03, gy+0.03, 0, 0.72, P["anth"])
            box("dgb%d_%.2f" % (ci, gy), dx1-0.11, dx1-0.05, gy-0.03, gy+0.03, 0, 0.72, P["anth"])
        box("scr%d" % ci, mid-0.02, mid+0.02, y0+0.05, y1-0.05, 0.75, 1.08, P["divider"], bevel=0)
        for k, gy in enumerate((2.90, 4.35, 5.80)):
            for sgn in (-1, 1):
                mx = mid + sgn*0.30
                box("mon%d%d%d" % (ci,k,sgn), mx-0.19, mx+0.19, gy-0.028, gy+0.008, 0.80, 1.08, P["screen"], bevel=0.004)
                box("scn%d%d%d" % (ci,k,sgn), mx-0.172, mx+0.172, gy-0.032, gy-0.026, 0.822, 1.062, P["screenon"], bevel=0)
                cyl("mst%d%d%d" % (ci,k,sgn), mx, gy+0.06, 0.75, 0.81, 0.045, P["plastic"], verts=12)
                box("mbs%d%d%d" % (ci,k,sgn), mx-0.11, mx+0.11, gy+0.01, gy+0.14, 0.75, 0.765, P["plastic"])
                kx = mid + sgn*0.44
                detail.keyboard(kx, gy, 0.75, P["ink"], P["plastic"], rz=math.radians(90))
                detail.mouse(kx, gy + sgn*0.29, 0.75, P["ink"], rz=math.radians(90))
                if (ci + k + sgn) % 2 == 0:
                    detail.mug(mid + sgn*0.50, gy - sgn*0.30, 0.75, P["cup"], P["coffee"])
                if (ci * 3 + k) % 3 == 0:
                    detail.papers(mid + sgn*0.50, gy + sgn*0.33, 0.75, P["paper"],
                                  n=3, rz=math.radians(90 + 7*sgn))
                if (ci + k) % 3 == 1:
                    detail.laptop(mid + sgn*0.46, gy, 0.75, P["plastic"], P["screenon"],
                                  rz=math.radians(90 if sgn < 0 else -90))
                cxp = dx0 - 0.46 if sgn < 0 else dx1 + 0.46
                props.instance(chair, cxp, gy, 0.0,
                               math.radians(90 + sgn*(-90) + (12 if k % 2 else -9)))
    area("fill", W/2, D*0.5, H-0.25, 6.0, 5.6, 55,
         rot=(math.radians(180), 0, 0), color=(1.0, 0.98, 0.95))
    detail.bin_(3.35, 1.55, P["anthp"], h=0.33, r=0.14)
    detail.bin_(6.95, 3.30, P["anthp"], h=0.33, r=0.14)
    detail.papers(6.90, 5.40, 0.90, P["paper"], n=6, rz=math.radians(-6))
    detail.books(6.95, 6.30, 0.90, [P["ink"], P["birch"], P["anthp"]], rz=math.radians(9))
    pt = props.import_plant(SP + "assets/plant.glb")
    if pt: pt.location = (0.62, 6.55, 0.0); pt.rotation_euler = (0, 0, math.radians(25))
    camera((3.28, 0.34, 1.64), (math.radians(90), 0, math.radians(-5.0)),
           lens=17.0, shift_y=0.005, dof_dist=5.6, fstop=8.0)

# ============================================================== RECEPTION
def reception():
    newscene(); P = M(); sky(0.95, 32, 165)
    detail.sun(elev_deg=33.0, azim_deg=196.0, energy=19.0, color=(1.0, 0.93, 0.80))
    set_emit(P["lamp"], 6.0); set_emit(P["screenon"], 0.9)
    W, D, H, T = 3.92, 3.48, 2.80, 0.18
    box("floor", -T, W+T, -T, D+T, -0.15, 0.0, P["floor"], bevel=0)
    box("ceil",  -T, W+T, -T, D+T, H, H+0.15, P["tile"], bevel=0)
    yard(P["yardm"], -0.16, 150.0, W/2, D + 28.0)
    sill, head = 0.95, 2.42
    box("n_bot", 0, W, D, D+T, 0, sill, P["wall"], bevel=0)
    box("n_top", 0, W, D, D+T, head, H, P["wall"], bevel=0)
    box("n_l", 0, 0.26, D, D+T, sill, head, P["wall"], bevel=0)
    box("n_r", 3.66, W, D, D+T, sill, head, P["wall"], bevel=0)
    box("gl", 0.31, 3.61, D+0.06, D+0.10, sill+0.05, head-0.05, P["glass"], bevel=0)
    box("fb", 0.26, 3.66, D+0.02, D+0.15, sill, sill+0.06, P["dsteel"])
    box("ft", 0.26, 3.66, D+0.02, D+0.15, head-0.06, head, P["dsteel"])
    box("fl", 0.26, 0.32, D+0.02, D+0.15, sill, head, P["dsteel"])
    box("fr", 3.60, 3.66, D+0.02, D+0.15, sill, head, P["dsteel"])
    for i, mx in enumerate((1.36, 2.56)):
        box("mu%d" % i, mx-0.03, mx+0.03, D+0.02, D+0.15, sill, head, P["dsteel"])
    box("sillb", 0.22, 3.70, D-0.04, D+0.06, sill-0.035, sill, P["top"])
    box("pelmet", 0.20, 3.72, D-0.07, D-0.02, head+0.02, head+0.19, P["wall"])
    box("dado_n", 0, W, D-0.008, D, 0, 0.90, P["anthp"], bevel=0)
    box("dline_n", 0, W, D-0.012, D, 0.90, 0.928, P["steel"])
    box("skirt_n", 0, W, D-0.010, D, 0, 0.09, P["steel"])
    area("sun", W/2, D+1.15, 1.72, 3.30, 1.45, 32,
         rot=(math.radians(90), 0, math.radians(180)), color=(0.90, 0.95, 1.0))

    box("p_glass", -0.010, 0.010, 0.10, D-0.10, 1.00, 2.66, P["glass"], bevel=0)
    box("p_solid", -0.020, 0.020, 0.10, D-0.10, 0.06, 1.00, P["wall2"], bevel=0)
    box("p_head", -0.034, 0.034, 0.06, D-0.06, 2.66, 2.74, P["black"])
    box("p_base", -0.034, 0.034, 0.06, D-0.06, 0.0, 0.06, P["black"])
    box("p_tr", -0.032, 0.032, 0.06, D-0.06, 0.975, 1.025, P["black"])
    for i, my in enumerate((0.10, 1.20, 2.30, D-0.10)):
        box("pm%d" % i, -0.032, 0.032, my-0.026, my+0.026, 0.0, 2.74, P["black"])
    box("w_above", -T, 0, 0, D, 2.74, H, P["wall2"], bevel=0)
    area("borrow", -1.4, D/2, 1.70, 3.0, 1.9, 40,
         rot=(math.radians(90), 0, math.radians(-90)), color=(0.96, 0.98, 1.0))

    box("e_wall", W, W+T, 0, D, 0, H, P["wall2"], bevel=0)
    box("ply", W-0.030, W-0.004, 0.30, D-0.05, 0.0, 2.45, P["birch"], bevel=0.003)
    for i, gy in enumerate((1.00, 1.70, 2.40)):
        box("plyj%d" % i, W-0.032, W-0.027, gy-0.005, gy+0.005, 0.0, 2.45, P["anthp"], bevel=0)
    box("tvf", W-0.078, W-0.030, 0.95, 2.40, 0.98, 1.86, P["black"], bevel=0.005)
    box("tv", W-0.081, W-0.072, 1.00, 2.35, 1.02, 1.82, P["screen"], bevel=0)
    box("skirt_e", W-0.034, W-0.004, 0.30, D-0.05, 0.0, 0.09, P["steel"])

    box("pend", W/2-0.085, W/2+0.085, 1.05, 2.65, 2.30, 2.37, P["dsteel"])
    box("lampf", W/2-0.070, W/2+0.070, 1.07, 2.63, 2.257, 2.30, P["lamp"], bevel=0)
    for py in (1.35, 2.35):
        cyl("rod%.2f" % py, W/2, py, 2.37, H, 0.005, P["dsteel"], verts=8)

    tx0, tx1, ty0, ty1 = W/2-0.50, W/2+0.50, 0.85, 2.85
    box("ttop", tx0, tx1, ty0, ty1, 0.71, 0.74, P["top"], bevel=0.010)
    for gy in (ty0+0.28, ty1-0.28):
        box("tga%.2f" % gy, tx0+0.06, tx0+0.12, gy-0.03, gy+0.03, 0, 0.71, P["anth"])
        box("tgb%.2f" % gy, tx1-0.12, tx1-0.06, gy-0.03, gy+0.03, 0, 0.71, P["anth"])
    chair = props.task_chair(P["fabric"], P["plastic"], P["steel"])
    chair.location = (30, 30, 0)
    for k, gy in enumerate((1.22, 1.87, 2.52)):
        for sgn in (-1, 1):
            props.instance(chair, W/2 + sgn*0.97, gy, 0.0,
                           math.radians(90 if sgn < 0 else -90) + math.radians(10 if k % 2 else -7))
    pt = props.import_plant(SP + "assets/plant.glb")
    if pt: pt.location = (0.46, 0.46, 0.0); pt.rotation_euler = (0, 0, math.radians(-30))
    for k, gy in enumerate((1.22, 1.87, 2.52)):
        for sgn in (-1, 1):
            if (k + sgn) % 2 == 0:
                detail.papers(W/2 + sgn*0.33, gy, 0.74, P["paper"], n=2,
                              rz=math.radians(90 + 6*sgn))
    detail.mug(W/2 - 0.30, 1.60, 0.74, P["cup"], P["coffee"])
    detail.mug(W/2 + 0.31, 2.35, 0.74, P["cup"], P["coffee"])
    detail.laptop(W/2 - 0.02, 2.72, 0.74, P["plastic"], P["screenon"], rz=math.radians(180))
    detail.books(W/2 + 0.26, 1.18, 0.74, [P["ink"], P["birch"]], rz=math.radians(-8), n=2)
    area("fill", W/2, D*0.45, H-0.25, 3.2, 3.0, 16,
         rot=(math.radians(180), 0, 0), color=(1.0, 0.98, 0.95))
    camera((W/2 - 0.26, -0.95, 1.58), (math.radians(90), 0, math.radians(-4.0)),
           lens=21.0, shift_y=-0.030, dof_dist=3.4, fstop=6.0)

SCENES = {"hall": hall, "office": office, "reception": reception}
if __name__ == "__main__":
    which, wpx, samples = sys.argv[1], int(sys.argv[2]), int(sys.argv[3])
    t = time.time()
    SCENES[which]()
    raw = SP + "raw_%s.png" % which
    setup(wpx, int(wpx*0.625), samples, raw)
    bpy.ops.render.render(write_still=True)
    detail.post_process(raw, SP + "v3_%s.png" % which)
    print("DONE %s %.1f min" % (which, (time.time()-t)/60.0))
