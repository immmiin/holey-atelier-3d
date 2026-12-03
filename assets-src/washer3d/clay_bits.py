"""Clay bits for the pages under the 3D hero (same materials, light and ink line as washer.py).
Run: PART=logo|peg|pin|stitch python3 clay_bits.py out_dir [samples]"""
import bpy, math, sys, os, random, addon_utils
from mathutils import Vector

OUT = sys.argv[1] if len(sys.argv) > 1 else '.'
SAMPLES = int(sys.argv[2]) if len(sys.argv) > 2 else 64
PART = os.environ.get('PART', 'logo')
SVG = os.environ.get('SVG', '')
os.makedirs(OUT, exist_ok=True)
random.seed(4)

def hexc(h, a=1.0):
    h = h.lstrip('#'); c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return (*[(x / 12.92) if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c], a)

CREAM, INK, GREEN, PINK, YEL, PAPER, RED = '#FBF1E8', '#1A0F1F', '#1F5B3A', '#F4A9BC', '#F5F56A', '#FFFAF3', '#E5394F'

bpy.ops.wm.read_factory_settings(use_empty=True)
scn = bpy.context.scene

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

def yarn(name, col):
    """clay with a twisted-ply bump (diagonal wave bands)"""
    m = clay(name, col, rough=0.75, sss=0.05)
    nt = m.node_tree; b = nt.nodes['Principled BSDF']
    tc = nt.nodes.new('ShaderNodeTexCoord'); mp = nt.nodes.new('ShaderNodeMapping')
    mp.inputs['Rotation'].default_value = (0, 0, math.radians(35))
    w = nt.nodes.new('ShaderNodeTexWave'); w.inputs['Scale'].default_value = 6.0; w.inputs['Distortion'].default_value = 0.6
    bump = nt.nodes.new('ShaderNodeBump'); bump.inputs['Strength'].default_value = 0.55
    nt.links.new(tc.outputs['Object'], mp.inputs['Vector']); nt.links.new(mp.outputs[0], w.inputs['Vector'])
    nt.links.new(w.outputs['Fac'], bump.inputs['Height']); nt.links.new(bump.outputs['Normal'], b.inputs['Normal'])
    return m

def smooth(o):
    for p in o.data.polygons: p.use_smooth = True

def bevel(o, w, seg=8):
    b = o.modifiers.new('bevel', 'BEVEL'); b.width = w; b.segments = seg; b.limit_method = 'ANGLE'

def box(name, size, loc, mat, bw=0.1):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc)
    o = bpy.context.object; o.name = name; o.scale = size
    bpy.ops.object.transform_apply(scale=True)
    o.data.materials.append(mat); bevel(o, bw); smooth(o); return o

def light(name, loc, energy, size, rot):
    bpy.ops.object.light_add(type='AREA', location=loc, rotation=rot)
    l = bpy.context.object; l.name = name; l.data.energy = energy; l.data.size = size

def cam(loc, target, lens=50, ortho=None):
    bpy.ops.object.camera_add(location=loc)
    c = bpy.context.object; c.data.lens = lens
    if ortho: c.data.type = 'ORTHO'; c.data.ortho_scale = ortho
    c.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
    scn.camera = c; return c

def floor(z=0.0):
    global noline
    bpy.ops.mesh.primitive_plane_add(size=60, location=(0, 0, z))
    f = bpy.context.object; f.is_shadow_catcher = True
    f.data.materials.append(clay('floor', CREAM, rough=0.9, sss=0)); unlined(f); return f

# same rig as the washer
world = bpy.data.worlds.new('w'); scn.world = world; world.use_nodes = True
world.node_tree.nodes['Background'].inputs['Color'].default_value = hexc(CREAM)
world.node_tree.nodes['Background'].inputs['Strength'].default_value = 0.65
light('Key', (-3.2, -4.2, 5.0), 230, 4.0, (math.radians(52), 0, math.radians(-38)))
light('Fill', (4.0, -3.0, 2.4), 70, 5.0, (math.radians(70), 0, math.radians(52)))
light('Rim', (0.5, 3.5, 4.5), 160, 3.0, (math.radians(-40), 0, math.radians(180)))

scn.render.engine = 'CYCLES'; scn.cycles.device = 'CPU'; scn.cycles.samples = SAMPLES; scn.cycles.use_denoising = True
scn.view_settings.view_transform = 'Standard'; scn.view_settings.look = 'None'
scn.render.film_transparent = True
LINE = float(os.environ.get('LINE', '2.4'))
scn.render.use_freestyle = LINE > 0
scn.render.line_thickness_mode = 'ABSOLUTE'; scn.render.line_thickness = LINE
vl = scn.view_layers[0]; vl.use_freestyle = LINE > 0
ls = vl.freestyle_settings.linesets[0] if vl.freestyle_settings.linesets else vl.freestyle_settings.linesets.new('L')
ls.select_by_visibility = True; ls.select_silhouette = True; ls.select_border = True; ls.select_crease = False; ls.select_contour = True
if ls.linestyle is None: ls.linestyle = bpy.data.linestyles.new('Ink')
ls.linestyle.color = hexc(INK)[:3]; ls.linestyle.thickness = LINE
noline = bpy.data.collections.new('NoLine'); scn.collection.children.link(noline)
ls.select_by_collection = True; ls.collection = noline; ls.collection_negation = 'EXCLUSIVE'
def unlined(o):
    for c in list(o.users_collection): c.objects.unlink(o)
    noline.objects.link(o)

def res(w, h): scn.render.resolution_x = w; scn.render.resolution_y = h

# ---------------------------------------------------------------- parts
if PART == 'logo':
    # the real bubble wordmark (svg), puffed into clay: ink slab + pink letters on top
    addon_utils.enable('io_curve_svg', default_set=True)
    bpy.ops.import_curve.svg(filepath=SVG)
    curves = [o for o in bpy.data.objects if o.type == 'CURVE']
    mins = Vector((1e9, 1e9, 0)); maxs = Vector((-1e9, -1e9, 0))
    for o in curves:
        for s in o.data.splines:
            for p in s.bezier_points:
                v = o.matrix_world @ p.co; mins.x = min(mins.x, v.x); mins.y = min(mins.y, v.y); maxs.x = max(maxs.x, v.x); maxs.y = max(maxs.y, v.y)
    ctr = (mins + maxs) / 2; S = 4.2 / (maxs.x - mins.x)
    bpy.ops.object.empty_add(location=(0, 0, 0)); root = bpy.context.object
    m_ink = clay('ink', INK, rough=0.55); m_pink = clay('pink', PINK, rough=0.38, sss=0.18); m_hi = clay('hi', PAPER, rough=0.3)
    letters = []
    for o in curves:
        mat = o.data.materials[0].name if o.data.materials else ''
        o.data.materials.clear()
        col = o.data.materials
        if mat.endswith('.001'):      # outline group
            col.append(m_ink); o.data.extrude = 0.010; o.data.bevel_depth = 0.006; z = 0
        elif mat.endswith('.002'):    # letters
            col.append(m_pink); o.data.extrude = 0.004; o.data.bevel_depth = 0.011
            # letters stack left to right (each sits a hair in front of the last) so they never intersect
            xs = [(o.matrix_world @ p.co).x for sp in o.data.splines for p in sp.bezier_points]
            z = 0.012 + (sum(xs) / len(xs) - mins.x) / (maxs.x - mins.x) * 0.012
            unlined(o); letters.append(o)
        else:                          # highlights: tiny raised gloss
            col.append(m_hi); o.data.extrude = 0.0008; o.data.bevel_depth = 0.0025; z = 0.036
            unlined(o)
        o.data.bevel_resolution = 6; o.data.resolution_u = 24
        o.parent = root; o.location = (o.location.x - ctr.x, o.location.y - ctr.y, z)
    root.scale = (S, S, S); root.rotation_euler = (math.radians(90), 0, 0); root.location = (0, 0, (maxs.y - mins.y) * S / 2 + 0.12)
    floor()
    cam((0.4, -11.5, 3.2), (0, 0, 1.15), lens=60)
    res(1600, 960)
    scn.render.filepath = os.path.join(OUT, 'logo-clay.png'); bpy.ops.render.render(write_still=True)
    # id map: one flat colour per letter, no AA -> the seams between letters get inked in post
    scn.render.engine = 'BLENDER_WORKBENCH'; scn.render.use_freestyle = False
    sh = scn.display.shading; sh.light = 'FLAT'; sh.color_type = 'OBJECT'
    scn.display.render_aa = 'OFF'
    for o in bpy.data.objects:
        o.color = (0, 0, 0, 1)
    for i, o in enumerate(letters):
        o.color = (((i + 1) * 40) / 255, 0, 0, 1)
    for o in bpy.data.objects:
        if o.type == 'CURVE' and o not in letters and o.data.materials and o.data.materials[0].name == 'hi':
            o.hide_render = True
    scn.render.filepath = os.path.join(OUT, 'logo-id.png'); bpy.ops.render.render(write_still=True)

elif PART == 'peg':
    # a clothespin: two prongs + a wire spring, seen nearly front-on
    for nm, col in (('pink', PINK), ('yel', YEL)):
        for o in list(bpy.data.objects):
            if o.type in ('MESH', 'CURVE'): bpy.data.objects.remove(o)
        m = clay(nm, col, rough=0.5)
        box('Back', (0.72, 0.26, 2.0), (0, 0.15, 0), m, 0.16)
        box('Front', (0.72, 0.26, 2.0), (0, -0.15, 0), m, 0.16)
        g = box('Groove', (0.07, 0.03, 1.6), (0, -0.29, -0.1), clay('d' + nm, col, rough=0.6), 0.01)
        g.data.materials[0].node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = tuple(c * 0.55 for c in hexc(col)[:3]) + (1,)
        unlined(g)
        bpy.ops.curve.primitive_bezier_circle_add(radius=0.26, location=(0, 0, 0.3))
        sp = bpy.context.object; sp.rotation_euler = (0, math.radians(90), 0); sp.scale = (1, 1.15, 1)
        sp.data.bevel_depth = 0.045; sp.data.bevel_resolution = 6; sp.data.materials.append(clay('wire', '#C9C2BC', rough=0.3))
        for x in (-0.44, 0.44):
            bpy.ops.mesh.primitive_uv_sphere_add(radius=0.08, location=(x, -0.02, 0.3)); s = bpy.context.object; s.data.materials.append(sp.data.materials[0]); smooth(s)
        cam((3.4, -8.4, 1.6), (0, 0, 0), lens=72)
        res(260, 480)
        scn.render.filepath = os.path.join(OUT, f'peg-{nm}.png'); bpy.ops.render.render(write_still=True)

elif PART == 'pin':
    m = clay('red', RED, rough=0.35, sss=0.15)
    bpy.ops.mesh.primitive_uv_sphere_add(radius=0.5, location=(0, 0, 0.55), segments=64, ring_count=32)
    h = bpy.context.object; h.scale = (1, 1, 0.62); h.data.materials.append(m); smooth(h)
    bpy.ops.mesh.primitive_cylinder_add(radius=0.62, depth=0.16, location=(0, 0, 0.16), vertices=64)
    c = bpy.context.object; c.data.materials.append(m); bevel(c, 0.07); smooth(c)
    cam((0, -4.2, 5.6), (0, 0, 0.3), lens=80)
    res(240, 240)
    scn.render.filepath = os.path.join(OUT, 'pin.png'); bpy.ops.render.render(write_still=True)

elif PART == 'stitch':
    # a seamless strip of running stitches in yarn: period 13 units = 13 css px
    col = os.environ.get('COL', INK)
    m = yarn('yarn', col)
    N = 4; P = 13.0
    for i in range(N):
        bpy.ops.mesh.primitive_uv_sphere_add(radius=0.5, location=(i * P - (N - 1) * P / 2, 0, 0), segments=48, ring_count=24)
        s = bpy.context.object; s.scale = (4.6, 1.8, 1.8); s.rotation_euler = (0, math.radians(random.uniform(-7, 7)), 0); s.data.materials.append(m); smooth(s)
    bpy.ops.object.camera_add(location=(0, -40, 0)); c = bpy.context.object; c.data.type = 'ORTHO'; c.data.ortho_scale = N * P
    c.rotation_euler = (math.radians(90), 0, 0); scn.camera = c
    res(int(N * P * 4), 40)  # 4x: displayed 52 x 10 css px
    scn.render.filepath = os.path.join(OUT, 'stitch.png'); bpy.ops.render.render(write_still=True)
print('done', PART)
