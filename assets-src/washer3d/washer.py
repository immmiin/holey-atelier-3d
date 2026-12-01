"""Holey washer — clay toy x brand outline. Run: python3 washer.py [out_dir] [samples]"""
import bpy, bmesh, math, sys, os
from mathutils import Vector

OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.dirname(os.path.abspath(__file__))
SAMPLES = int(sys.argv[2]) if len(sys.argv) > 2 else 48
os.makedirs(OUT, exist_ok=True)

def hexc(h, a=1.0):
    h = h.lstrip('#'); c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    lin = [(x / 12.92) if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c]
    return (*lin, a)

CREAM, INK, GREEN, PINK, YEL, PAPER = '#FBF1E8', '#1A0F1F', '#1F5B3A', '#F4A9BC', '#F5F56A', '#FFFAF3'
PINKD, GREY = '#E58FA6', '#CFC8C2'

bpy.ops.wm.read_factory_settings(use_empty=True)
scn = bpy.context.scene

# ---------- materials ----------
def clay(name, col, rough=0.62, sss=0.12):
    m = bpy.data.materials.new(name); m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = hexc(col)
    b.inputs['Roughness'].default_value = rough
    b.inputs['Subsurface Weight'].default_value = sss
    b.inputs['Subsurface Radius'].default_value = (0.25, 0.12, 0.1)
    b.inputs['Subsurface Scale'].default_value = 0.04
    b.inputs['Specular IOR Level'].default_value = 0.35
    return m

def outline_mat():
    m = bpy.data.materials.new('Outline'); m.use_nodes = True
    nt = m.node_tree; nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    geo = nt.nodes.new('ShaderNodeNewGeometry')
    mix = nt.nodes.new('ShaderNodeMixShader')
    tr = nt.nodes.new('ShaderNodeBsdfTransparent')
    em = nt.nodes.new('ShaderNodeEmission'); em.inputs['Color'].default_value = hexc(INK); em.inputs['Strength'].default_value = 1.0
    nt.links.new(geo.outputs['Backfacing'], mix.inputs['Fac'])
    nt.links.new(em.outputs[0], mix.inputs[1]); nt.links.new(tr.outputs[0], mix.inputs[2])
    nt.links.new(mix.outputs[0], out.inputs['Surface'])
    m.use_backface_culling = False
    return m

M = {k: clay(k, v) for k, v in dict(cream=CREAM, green=GREEN, pink=PINK, yel=YEL, paper=PAPER, pinkd=PINKD, grey=GREY, ink=INK).items()}
M['glass'] = clay('glass', PINK, rough=0.25, sss=0.3)
OUTL = outline_mat()

def finish(o, mat, bevel=0.0, seg=6, outline=0.018, smooth=True):
    o.data.materials.append(mat)
    if bevel:
        b = o.modifiers.new('bevel', 'BEVEL'); b.width = bevel; b.segments = seg; b.limit_method = 'ANGLE'
    if smooth:
        for p in o.data.polygons: p.use_smooth = True
    if outline:
        o.data.materials.append(OUTL)
        s = o.modifiers.new('outline', 'SOLIDIFY'); s.thickness = outline; s.offset = 1; s.use_flip_normals = True
        s.material_offset = 1; s.use_rim = False
    return o

def box(name, size, loc, mat, bevel=0.1, **kw):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc)
    o = bpy.context.object; o.name = name; o.scale = size
    bpy.ops.object.transform_apply(scale=True)
    return finish(o, mat, bevel, **kw)

def cyl(name, r, d, loc, mat, rot=(math.pi / 2, 0, 0), bevel=0.03, verts=64, **kw):
    bpy.ops.mesh.primitive_cylinder_add(radius=r, depth=d, location=loc, rotation=rot, vertices=verts)
    o = bpy.context.object; o.name = name
    return finish(o, mat, bevel, **kw)

def torus(name, R, r, loc, mat, **kw):
    bpy.ops.mesh.primitive_torus_add(major_radius=R, minor_radius=r, location=loc, rotation=(math.pi / 2, 0, 0), major_segments=96, minor_segments=24)
    o = bpy.context.object; o.name = name
    return finish(o, mat, 0, **kw)

def sphere(name, r, loc, mat, scale=(1, 1, 1), **kw):
    bpy.ops.mesh.primitive_uv_sphere_add(radius=r, location=loc, segments=48, ring_count=24)
    o = bpy.context.object; o.name = name; o.scale = scale
    bpy.ops.object.transform_apply(scale=True)
    return finish(o, mat, 0, **kw)

def text(name, body, size, loc, mat, extrude=0.02, rot=(math.pi / 2, 0, 0)):
    bpy.ops.object.text_add(location=loc, rotation=rot)
    o = bpy.context.object; o.name = name
    o.data.body = body; o.data.size = size; o.data.extrude = extrude; o.data.bevel_depth = 0.004
    o.data.align_x = 'CENTER'; o.data.align_y = 'CENTER'
    o.data.materials.append(mat)
    return o

# ---------- the machine (front faces -Y) ----------
W, H, D = 2.1, 2.4, 1.7
body = box('Body', (W, D, H), (0, 0, H / 2 + 0.12), M['cream'], bevel=0.42, seg=12, outline=0)
FRONT = -D / 2
NOLINE = []

# panel groove + control strip
box('Groove', (W - 0.3, 0.04, 0.035), (0, FRONT - 0.005, 1.92), M['ink'], bevel=0.012, outline=0)
dial = cyl('Dial', 0.2, 0.16, (-0.58, FRONT - 0.07, 2.17), M['yel'], outline=0)
box('DialMark', (0.035, 0.03, 0.15), (-0.58, FRONT - 0.155, 2.24), M['ink'], bevel=0.012, outline=0)
scr = box('Screen', (0.74, 0.08, 0.24), (0.05, FRONT - 0.02, 2.17), M['green'], bevel=0.06, outline=0)
t = text('ScreenText', 'SPIN · 2 SOCKS', 0.085, (0.05, FRONT - 0.065, 2.165), M['yel'], extrude=0.008)
for i, c in enumerate([M['pink'], M['yel'], M['green']]):
    sphere(f'Btn{i}', 0.045, (0.52 + i * 0.11, FRONT - 0.02, 2.17), c, scale=(1, 0.7, 1), outline=0)

# porthole -----------------------------------------------------------
CZ = 1.05
OPEN = os.environ.get('OPEN', '0') == '1'
NOLINE = NOLINE if 'NOLINE' in dir() else []
def glassmat():
    m = bpy.data.materials.new('Glass'); m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = hexc('#FFE3EA')
    b.inputs['Transmission Weight'].default_value = 1.0
    b.inputs['Roughness'].default_value = 0.04
    b.inputs['IOR'].default_value = 1.35
    b.inputs['Coat Weight'].default_value = 0.6
    return m
def shine():
    m = clay('shine', '#FFFFFF', rough=0.3, sss=0)
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Emission Color'].default_value = (1, 1, 1, 1); b.inputs['Emission Strength'].default_value = 0.6
    return m
GL, SH = glassmat(), shine()
M['drum'] = clay('drum', '#4A3442', rough=0.75, sss=0)
M['drumdot'] = clay('drumdot', '#6B5262', rough=0.75, sss=0)

# drum (fixed to the body): dark plum hole with a steel lip and perforations
bpy.ops.object.empty_add(location=(0, FRONT - 0.02, CZ)); spin = bpy.context.object; spin.name = 'DrumSpin'
_before = set(bpy.data.objects)
cyl('Drum', 0.6, 0.03, (0, FRONT - 0.005, CZ), M['drum'], bevel=0.01, outline=0)
torus('DrumLip', 0.6, 0.05, (0, FRONT - 0.03, CZ), M['grey'], outline=0)
for R, n in ((0.47, 24), (0.33, 17), (0.19, 10)):
    for k in range(n):
        a = k / n * 2 * math.pi + R
        bpy.ops.mesh.primitive_uv_sphere_add(radius=0.018, location=(math.cos(a) * R, FRONT - 0.022, CZ + math.sin(a) * R), segments=12, ring_count=6)
        p = bpy.context.object; p.scale = (1, 0.4, 1); p.data.materials.append(M['drumdot']); NOLINE.append(p)

def sock(name, loc, rot, ca, cb, s=1.0):
    """a proper little sock: ribbed cream cuff with two stripes, pink leg, heel bulge,
    foot, green heel + toe, and the hole at the toe"""
    cu = bpy.data.curves.new(name, 'CURVE'); cu.dimensions = '3D'
    sp = cu.splines.new('BEZIER')
    pts = [((0, 0, 0.30), 1.0), ((0, 0, 0.08), 1.02), ((0.03, 0, -0.04), 1.12), ((0.19, 0, -0.08), 0.98), ((0.31, 0, -0.07), 0.9)]
    sp.bezier_points.add(len(pts) - 1)
    for bp, (p, r) in zip(sp.bezier_points, pts):
        bp.co = Vector(p) * s; bp.radius = r; bp.handle_left_type = bp.handle_right_type = 'AUTO'
    cu.bevel_depth = 0.075 * s; cu.bevel_resolution = 8; cu.use_fill_caps = True
    o = bpy.data.objects.new(name, cu); scn.collection.objects.link(o)
    o.location = loc; o.rotation_euler = rot
    cu.materials.append(ca)
    def child(obj, mat):
        obj.data.materials.append(mat); obj.parent = o; NOLINE.append(obj); return obj
    # cuff: cream rib tube with two green stripes, a touch wider than the leg
    bpy.ops.mesh.primitive_cylinder_add(radius=0.083 * s, depth=0.16 * s, location=(0, 0, 0.36 * s), vertices=40)
    cf = bpy.context.object; cf.data.materials.append(M['cream']); cf.parent = o
    bv = cf.modifiers.new('b', 'BEVEL'); bv.width = 0.02 * s; bv.segments = 4
    for z in (0.40, 0.355):
        bpy.ops.mesh.primitive_torus_add(major_radius=0.084 * s, minor_radius=0.012 * s, location=(0, 0, z * s), major_segments=48, minor_segments=10)
        child(bpy.context.object, cb)
    # opening of the sock: a dark rim so it reads as a tube, not a cap
    bpy.ops.mesh.primitive_cylinder_add(radius=0.062 * s, depth=0.01 * s, location=(0, 0, 0.441 * s), vertices=32)
    child(bpy.context.object, M['drum'])
    # heel + toe in the accent colour
    bpy.ops.mesh.primitive_uv_sphere_add(radius=0.08 * s, location=(-0.012 * s, 0, -0.045 * s), segments=32, ring_count=16)
    child(bpy.context.object, cb).scale = (0.95, 0.98, 0.9)
    bpy.ops.mesh.primitive_uv_sphere_add(radius=0.078 * s, location=(0.315 * s, 0, -0.07 * s), segments=32, ring_count=16)
    child(bpy.context.object, cb).scale = (1.12, 0.98, 0.95)
    # the hole at the toe, with two loose threads
    bpy.ops.mesh.primitive_uv_sphere_add(radius=0.03 * s, location=(0.37 * s, -0.052 * s, -0.06 * s), segments=24, ring_count=12)
    child(bpy.context.object, M['drum']).scale = (0.9, 0.45, 1.15)
    for k, (dx, dz) in enumerate(((0.02, 0.03), (0.035, -0.02))):
        c2 = bpy.data.curves.new(f'{name}_thr{k}', 'CURVE'); c2.dimensions = '3D'
        sp2 = c2.splines.new('BEZIER'); sp2.bezier_points.add(1)
        sp2.bezier_points[0].co = (0.37 * s, -0.06 * s, -0.06 * s)
        sp2.bezier_points[1].co = ((0.37 + dx) * s + 0.03 * s, -0.08 * s, (-0.06 + dz) * s)
        for bp in sp2.bezier_points: bp.handle_left_type = bp.handle_right_type = 'AUTO'
        c2.bevel_depth = 0.006 * s
        t2 = bpy.data.objects.new(f'{name}_thr{k}', c2); scn.collection.objects.link(t2); child(t2, M['cream'])
    return o

# two socks inside (or one falling out when open)
if OPEN:
    sock('SockIn', (0.05, FRONT - 0.2, CZ - 0.3), (0, math.radians(-25), 0), M['pink'], M['green'], 1.0)
    sock('SockOut', (0.62, FRONT - 0.45, 0.42), (0, math.radians(-95), math.radians(-30)), M['pink'], M['green'], 1.0)
else:
    sock('SockA', (-0.28, FRONT - 0.1, CZ + 0.05), (0, math.radians(-20), 0), M['pink'], M['green'], 1.15)
    sock('SockB', (0.18, FRONT - 0.12, CZ - 0.12), (0, math.radians(-150), 0), M['pink'], M['green'], 1.15)

for o in set(bpy.data.objects) - _before:
    if o.parent is None and o.name not in ('DrumLip', 'DrumSpin'):
        o.parent = spin; o.matrix_parent_inverse = spin.matrix_world.inverted()
# the door: everything hangs off a hinge on the left
bpy.ops.object.empty_add(location=(-0.74, FRONT - 0.08, CZ)); hinge = bpy.context.object; hinge.name = 'DoorHinge'
door = []
door.append(torus('DoorRing', 0.66, 0.11, (0, FRONT - 0.08, CZ), M['paper'], outline=0))
door.append(torus('InnerRing', 0.55, 0.045, (0, FRONT - 0.12, CZ), M['grey'], outline=0))
g = sphere('Glass', 0.56, (0, FRONT - 0.13, CZ), GL, scale=(1, 0.24, 1), outline=0); door.append(g)
# cartoon glass shine: a fat arc and a dot, sitting on the dome
cu = bpy.data.curves.new('Shine', 'CURVE'); cu.dimensions = '3D'
spn = cu.splines.new('POLY'); arc = [math.radians(d) for d in range(108, 158, 4)]
spn.points.add(len(arc) - 1)
for pnt, th in zip(spn.points, arc): pnt.co = (math.cos(th) * 0.4, 0, math.sin(th) * 0.4, 1)
cu.bevel_depth = 0.034; cu.bevel_resolution = 4; cu.use_fill_caps = True
hl = bpy.data.objects.new('Shine', cu); scn.collection.objects.link(hl); hl.location = (0, FRONT - 0.26, CZ)
hl.data.materials.append(SH); door.append(hl); NOLINE.append(hl)
bpy.ops.mesh.primitive_uv_sphere_add(radius=0.045, location=(-0.08, FRONT - 0.25, CZ + 0.42), segments=16, ring_count=8)
dot = bpy.context.object; dot.scale = (1, 0.5, 1); dot.data.materials.append(SH); door.append(dot); NOLINE.append(dot)
door.append(box('Handle', (0.09, 0.1, 0.32), (0.74, FRONT - 0.1, CZ), M['paper'], bevel=0.04, outline=0))
for o in door:
    o.parent = hinge; o.matrix_parent_inverse = hinge.matrix_world.inverted()
if OPEN:
    hinge.rotation_euler = (0, 0, math.radians(-112))
    # soap bubbles drifting out
    bub = bpy.data.materials.new('Bubble'); bub.use_nodes = True
    bb = bub.node_tree.nodes['Principled BSDF']
    bb.inputs['Base Color'].default_value = (1, 1, 1, 1); bb.inputs['Transmission Weight'].default_value = 0.92
    bb.inputs['Roughness'].default_value = 0.02; bb.inputs['IOR'].default_value = 1.1; bb.inputs['Coat Weight'].default_value = 1.0
    bb.inputs['Thin Film Thickness'].default_value = 420
    for (x, y, z, r) in [(0.55, -1.25, 1.75, 0.13), (0.95, -1.0, 2.25, 0.08), (0.25, -1.45, 2.35, 0.06), (1.25, -1.35, 1.55, 0.1), (-0.2, -1.2, 1.9, 0.05), (0.75, -1.6, 1.15, 0.06)]:
        sphere('Bubble', r, (x, y, z), bub, outline=0)

# H badge (sticker, tilted, top-right corner)
bdg = box('Badge', (0.46, 0.12, 0.5), (0, 0, 0), M['pink'], bevel=0.12, outline=0)
bdg.location = (W / 2 - 0.22, FRONT - 0.06, H + 0.02); bdg.rotation_euler = (0, math.radians(-14), 0)
ht = text('BadgeH', 'H', 0.36, (0, 0, 0), M['green'], extrude=0.03)
ht.parent = bdg; ht.location = (0, -0.1, 0.0); ht.rotation_euler = (math.pi / 2, 0, 0)
NOLINE.append(ht)
# door handle

# feet
for x in (-0.7, 0.7):
    box(f'Foot{x}', (0.36, 0.5, 0.16), (x, 0, 0.08), M['ink'], bevel=0.05, outline=0)

# ---------- stage ----------
bpy.ops.mesh.primitive_plane_add(size=40, location=(0, 0, 0))
floor = bpy.context.object; floor.data.materials.append(clay('floor', CREAM, rough=0.9, sss=0))
floor.is_shadow_catcher = True
floor_coll = bpy.data.collections.new('Floor'); scn.collection.children.link(floor_coll); floor_coll.objects.link(floor); scn.collection.objects.unlink(floor)
world = bpy.data.worlds.new('w'); scn.world = world; world.use_nodes = True
world.node_tree.nodes['Background'].inputs['Color'].default_value = hexc(CREAM)
world.node_tree.nodes['Background'].inputs['Strength'].default_value = 0.65

def light(name, loc, energy, size, rot):
    bpy.ops.object.light_add(type='AREA', location=loc, rotation=rot)
    l = bpy.context.object; l.name = name; l.data.energy = energy; l.data.size = size
light('Key', (-3.2, -4.2, 5.0), 230, 4.0, (math.radians(52), 0, math.radians(-38)))
light('Fill', (4.0, -3.0, 2.4), 70, 5.0, (math.radians(70), 0, math.radians(52)))
light('Rim', (0.5, 3.5, 4.5), 160, 3.0, (math.radians(-40), 0, math.radians(180)))

def cam(name, loc, target, lens=50):
    bpy.ops.object.camera_add(location=loc)
    c = bpy.context.object; c.name = name; c.data.lens = lens
    d = Vector(target) - Vector(loc); c.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
    return c

scn.render.engine = 'CYCLES'
scn.cycles.device = 'CPU'; scn.cycles.samples = SAMPLES; scn.cycles.use_denoising = True
scn.render.resolution_x = 1200; scn.render.resolution_y = 1200
scn.view_settings.view_transform = 'Standard'; scn.view_settings.look = 'None'
scn.render.film_transparent = True
scn.render.use_freestyle = True
scn.render.line_thickness_mode = 'ABSOLUTE'; scn.render.line_thickness = 2.4
vl = scn.view_layers[0]; vl.use_freestyle = True
ls = vl.freestyle_settings.linesets[0] if vl.freestyle_settings.linesets else vl.freestyle_settings.linesets.new('L')
ls.select_by_visibility = True; ls.select_silhouette = True; ls.select_border = True; ls.select_crease = False; ls.select_contour = True
if ls.linestyle is None: ls.linestyle = bpy.data.linestyles.new('Ink')
ls.linestyle.color = hexc(INK)[:3]; ls.linestyle.thickness = 2.4
nl = bpy.data.collections['Floor']
for o in NOLINE + [t]:
    for c in list(o.users_collection): c.objects.unlink(o)
    nl.objects.link(o)
ls.select_by_collection = True; ls.collection = nl; ls.collection_negation = 'EXCLUSIVE'

if os.environ.get('EXPORT'):
    for o in list(bpy.data.objects):
        if o.type in ('CURVE', 'FONT'):
            bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
            bpy.ops.object.convert(target='MESH')
    for o in list(bpy.data.objects):
        if o.type == 'MESH':
            for m in list(o.modifiers):
                if m.type == 'SOLIDIFY': o.modifiers.remove(m)
            if len(o.data.materials) > 1 and o.data.materials[-1] and o.data.materials[-1].name.startswith('Outline'):
                o.data.materials.pop(index=len(o.data.materials) - 1)
    floor.hide_set(True); bpy.data.objects.remove(floor)
    bpy.ops.export_scene.gltf(filepath=os.environ['EXPORT'], export_format='GLB', export_apply=True, export_lights=False, export_cameras=False, use_selection=False)
    print('exported'); sys.exit(0)
VIEWS = {'front': ((0.0, -8.2, 1.55), (0, 0, 1.35), 58), 'three_q': ((-4.6, -6.6, 3.0), (0, 0, 1.3), 56), 'three_q_r': ((4.4, -6.8, 2.9), (0.1, 0, 1.3), 52)}
for name in os.environ.get('VIEWS', 'front,three_q').split(','):
    loc, tgt, lens = VIEWS[name]
    c = cam(name, loc, tgt, lens); scn.camera = c
    tag = 'open' if OPEN else 'closed'
    scn.render.filepath = os.path.join(OUT, f'washer_{tag}_{name}.png')
    bpy.ops.render.render(write_still=True)

bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT, 'holey_washer_open.blend' if OPEN else 'holey_washer.blend'))
print('done')
