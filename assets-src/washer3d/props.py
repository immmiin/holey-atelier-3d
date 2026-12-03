"""Clay props for the sections under the washer: receipt printer, lost-sock basket, 3D clothesline.
Run: PART=printer|basket|line python3 props.py out_dir [samples]   (EXPORT=file.glb to export instead)"""
import os, sys, math, random
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lib import *  # noqa  (bpy, scn, M, clay, finish, box, cyl, torus, sphere, text, sock, NOLINE, hexc, Vector ...)

OUT = sys.argv[1] if len(sys.argv) > 1 else '.'
SAMPLES = int(sys.argv[2]) if len(sys.argv) > 2 else 64
PART = os.environ.get('PART', 'printer')
HERE = os.path.dirname(os.path.abspath(__file__))
os.makedirs(OUT, exist_ok=True)
random.seed(7)

PROD = [('#F2A7B5', '#1E6B3A'), ('#A9C6EE', '#5A1F14'), ('#D4B8EE', '#1E2440'), ('#F6E7A0', '#4E7FB8'), ('#F2A7B5', '#7A1424'), ('#EDE6D8', '#1F5B3A')]

def imgmat(name, path, rough=0.7, alpha=False):
    m = bpy.data.materials.new(name); m.use_nodes = True
    nt = m.node_tree; b = nt.nodes['Principled BSDF']
    tx = nt.nodes.new('ShaderNodeTexImage'); tx.image = bpy.data.images.load(path)
    nt.links.new(tx.outputs['Color'], b.inputs['Base Color'])
    if alpha: nt.links.new(tx.outputs['Alpha'], b.inputs['Alpha'])
    b.inputs['Roughness'].default_value = rough
    return m

def strip(name, pts, width, mat, segs=48):
    """a ribbon of paper along a 2D path in the XZ plane (y = width), uv v runs along the path"""
    import bmesh
    me = bpy.data.meshes.new(name); bm = bmesh.new()
    # resample the polyline
    L = [0]
    for a, b in zip(pts, pts[1:]): L.append(L[-1] + math.dist(a, b))
    vs = []
    for i in range(segs + 1):
        t = L[-1] * i / segs
        k = max(j for j in range(len(L) - 1) if L[j] <= t + 1e-9) if t < L[-1] else len(L) - 2
        f = (t - L[k]) / (L[k + 1] - L[k])
        x = pts[k][0] + (pts[k + 1][0] - pts[k][0]) * f; z = pts[k][1] + (pts[k + 1][1] - pts[k][1]) * f
        vs.append((bm.verts.new((-width / 2, x, z)), bm.verts.new((width / 2, x, z)), i / segs))
    uv = bm.loops.layers.uv.new()
    for (a0, a1, v0), (b0, b1, v1) in zip(vs, vs[1:]):
        f = bm.faces.new((a0, a1, b1, b0))
        for lp, (u, v) in zip(f.loops, ((0, 1 - v0), (1, 1 - v0), (1, 1 - v1), (0, 1 - v1))): lp[uv].uv = (u, v)
    bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new(name, me); scn.collection.objects.link(o)
    me.materials.append(mat)
    s = o.modifiers.new('thick', 'SOLIDIFY'); s.thickness = 0.008
    for p in me.polygons: p.use_smooth = True
    return o

def stage():
    bpy.ops.mesh.primitive_plane_add(size=40, location=(0, 0, 0))
    floor = bpy.context.object; floor.data.materials.append(clay('floor', CREAM, rough=0.9, sss=0))
    floor.is_shadow_catcher = True
    fc = bpy.data.collections.new('Floor'); scn.collection.children.link(fc); fc.objects.link(floor); scn.collection.objects.unlink(floor)
    world = bpy.data.worlds.new('w'); scn.world = world; world.use_nodes = True
    world.node_tree.nodes['Background'].inputs['Color'].default_value = hexc(CREAM)
    world.node_tree.nodes['Background'].inputs['Strength'].default_value = 0.65
    def light(name, loc, energy, size, rot):
        bpy.ops.object.light_add(type='AREA', location=loc, rotation=rot)
        l = bpy.context.object; l.name = name; l.data.energy = energy; l.data.size = size
    light('Key', (-3.2, -4.2, 5.0), 230, 4.0, (math.radians(52), 0, math.radians(-38)))
    light('Fill', (4.0, -3.0, 2.4), 70, 5.0, (math.radians(70), 0, math.radians(52)))
    light('Rim', (0.5, 3.5, 4.5), 160, 3.0, (math.radians(-40), 0, math.radians(180)))
    scn.render.engine = 'CYCLES'; scn.cycles.device = 'CPU'; scn.cycles.samples = SAMPLES; scn.cycles.use_denoising = True
    scn.view_settings.view_transform = 'Standard'; scn.view_settings.look = 'None'
    scn.render.film_transparent = True
    scn.render.use_freestyle = True; scn.render.line_thickness_mode = 'ABSOLUTE'; scn.render.line_thickness = 2.4
    vl = scn.view_layers[0]; vl.use_freestyle = True
    ls = vl.freestyle_settings.linesets[0] if vl.freestyle_settings.linesets else vl.freestyle_settings.linesets.new('L')
    ls.select_by_visibility = True; ls.select_silhouette = True; ls.select_border = True; ls.select_crease = False; ls.select_contour = True
    if ls.linestyle is None: ls.linestyle = bpy.data.linestyles.new('Ink')
    ls.linestyle.color = hexc(INK)[:3]; ls.linestyle.thickness = 2.4
    for o in NOLINE:
        for c in list(o.users_collection): c.objects.unlink(o)
        fc.objects.link(o)
    ls.select_by_collection = True; ls.collection = fc; ls.collection_negation = 'EXCLUSIVE'

def maybe_export():
    path = os.environ.get('EXPORT')
    if not path: return
    for o in list(bpy.data.objects):
        if o.name.startswith('Receipt'): bpy.data.objects.remove(o)
    for o in list(bpy.data.objects):
        if o.type in ('CURVE', 'FONT'):
            bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
            bpy.ops.object.convert(target='MESH')
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', export_apply=True, export_lights=False, export_cameras=False)
    print('exported', path); sys.exit(0)

def cam(loc, target, lens=50):
    bpy.ops.object.camera_add(location=loc)
    c = bpy.context.object; c.data.lens = lens
    c.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
    scn.camera = c; return c

def render(name, w, h):
    scn.render.resolution_x = w; scn.render.resolution_y = h
    scn.render.filepath = os.path.join(OUT, name); bpy.ops.render.render(write_still=True)

# ------------------------------------------------------------------ receipt printer
if PART == 'printer':
    root = bpy.data.objects.new('Printer', None); scn.collection.objects.link(root)
    def own(o): o.parent = root; return o
    own(box('PBody', (1.9, 1.35, 0.95), (0, 0, 0.6), M['paper'], bevel=0.3, seg=10, outline=0))
    own(box('PLid', (1.75, 1.0, 0.3), (0, 0.12, 1.08), M['cream'], bevel=0.14, seg=8, outline=0))
    own(box('PSlot', (1.12, 0.12, 0.06), (0, -0.36, 1.21), M['ink'], bevel=0.025, outline=0))
    own(box('PPlate', (1.2, 0.06, 0.34), (-0.12, -0.69, 0.58), M['green'], bevel=0.05, outline=0))
    t = own(text('PLabel', 'ATELIER HOLEY', 0.12, (-0.12, -0.73, 0.58), M['yel'], extrude=0.008)); NOLINE.append(t)
    own(sphere('PBtn', 0.13, (0.68, -0.66, 0.6), M['pink'], scale=(1, 0.6, 1), outline=0))
    own(sphere('PLed', 0.045, (0.68, -0.66, 0.86), M['yel'], scale=(1, 0.6, 1), outline=0))
    for x in (-0.72, 0.72):
        own(box(f'PFoot{x}', (0.32, 0.9, 0.14), (x, 0, 0.07), M['ink'], bevel=0.05, outline=0))
    rec = imgmat('receipt', os.path.join(HERE, 'tex', 'receipt.png'), rough=0.8)
    # the paper comes up out of the slot, leans back, then curls over toward the viewer
    pts = [(-0.36, 1.1), (-0.36, 1.5), (-0.33, 1.9), (-0.27, 2.3), (-0.2, 2.62), (-0.2, 2.66), (-0.27, 2.78), (-0.4, 2.82)]
    p = own(strip('Receipt', pts[::-1], 0.95, rec))
    maybe_export()
    stage()
    for nm, loc in (('front', (2.4, -6.4, 2.6)), ('three_q', (-3.6, -5.6, 3.1))):
        cam(loc, (0, 0, 1.25), lens=58); render(f'printer_{nm}.png', 1000, 1000)

# ------------------------------------------------------------------ lost-sock basket
elif PART == 'basket':
    root = bpy.data.objects.new('Basket', None); scn.collection.objects.link(root)
    R, Hh = 1.15, 1.0
    M['bask'] = clay('bask', '#A9C6EE', rough=0.55)
    bpy.ops.mesh.primitive_cylinder_add(radius=R * 0.92, depth=0.12, location=(0, 0, 0.1), vertices=64)
    b = bpy.context.object; finish(b, M['bask'], 0.05, outline=0); b.parent = root
    n = 22
    for k in range(n):
        a = k / n * 2 * math.pi
        x, y = math.cos(a), math.sin(a)
        bpy.ops.mesh.primitive_cube_add(size=1, location=(x * R * 0.97, y * R * 0.97, Hh / 2 + 0.06), rotation=(0, 0, a))
        o = bpy.context.object; o.scale = (0.08, 0.15, Hh - 0.1); bpy.ops.object.transform_apply(scale=True)
        o.rotation_euler = (0, math.radians(-6), a); finish(o, M['bask'], 0.035, outline=0); o.parent = root
    for z, r in ((0.2, 0.07), (Hh + 0.04, 0.13)):
        bpy.ops.mesh.primitive_torus_add(major_radius=R * (1.0 if z > 0.5 else 0.93), minor_radius=r, location=(0, 0, z), major_segments=96, minor_segments=24)
        o = bpy.context.object; finish(o, M['bask'], 0, outline=0); o.parent = root
    # the socks nobody claimed: a heap inside + one hanging over the rim
    S = []
    for i, (ca, cb) in enumerate(PROD[:5]):
        a = i / 5 * 2 * math.pi
        m1 = clay(f'sa{i}', ca); m2 = clay(f'sb{i}', cb)
        r = 0.25 + (i % 2) * 0.35
        S.append(sock(f'Sock{i}', (math.cos(a) * r - 0.2, math.sin(a) * r * 0.8, Hh - 0.05 + i * 0.07),
                      (math.radians(90 + random.uniform(-15, 15)), math.radians(random.uniform(-15, 15)), a * 1.7), m1, m2, 1.7))
    S.append(sock('SockOver', (0.78, -0.78, Hh + 0.12), (math.radians(0), math.radians(155), math.radians(-40)), clay('so', '#F2A7B5'), clay('sob', '#1E6B3A'), 1.6))
    # no dark cuff openings in the heap: from above they read as pipes
    for so in S:
        for ch in list(so.children):
            if ch.data and getattr(ch.data, 'materials', None) and ch.data.materials and ch.data.materials[0] == M['drum'] and ch.location.z > 0.3:
                if ch in NOLINE: NOLINE.remove(ch)
                bpy.data.objects.remove(ch)
        so.scale = (1, 0.55, 1)  # flattened like fabric, not a tube
    # filler so the heap reads as full
    for i in range(7):
        sphere(f'Fill{i}', random.uniform(0.25, 0.35), (random.uniform(-0.55, 0.55), random.uniform(-0.55, 0.55), Hh - 0.3), clay(f'f{i}', random.choice(PROD)[0]), scale=(1.4, 1, 0.6), outline=0)
    maybe_export()
    stage()
    cam((1.8, -5.2, 5.0), (0, 0, 0.7), lens=50); render('basket.png', 1000, 1000)

# ------------------------------------------------------------------ the clothesline in 3D (photos as cloth)
elif PART == 'line':
    from math import sin, pi
    W2 = 6.0
    cu = bpy.data.curves.new('Rope', 'CURVE'); cu.dimensions = '3D'
    sp = cu.splines.new('BEZIER'); N = 9; sp.bezier_points.add(N - 1)
    for i, bp in enumerate(sp.bezier_points):
        t = i / (N - 1); bp.co = (-W2 / 2 + W2 * t, 0, 2.4 - sin(pi * t) * 0.35); bp.handle_left_type = bp.handle_right_type = 'AUTO'
    cu.bevel_depth = 0.022; cu.bevel_resolution = 6
    rope = bpy.data.objects.new('Rope', cu); scn.collection.objects.link(rope); cu.materials.append(clay('rope', '#E9DCCB', rough=0.8))
    for x in (-W2 / 2, W2 / 2):
        cyl(f'Post{x}', 0.07, 2.5, (x, 0, 1.25), M['yel'], rot=(0, 0, 0), bevel=0.02, outline=0)
        sphere(f'PostTop{x}', 0.12, (x, 0, 2.5), M['yel'], outline=0)
    for i in range(6):
        t = (i + 0.5) / 6; x = -W2 / 2 + W2 * t; z = 2.4 - sin(pi * t) * 0.35
        mat = imgmat(f'sock{i}', os.path.join(HERE, '..', 'v3d', 'public', 'img', 'socks', f'sock-{i + 1}-800.webp'), alpha=True)
        mat.blend_method = 'HASHED' if hasattr(mat, 'blend_method') else None
        bpy.ops.mesh.primitive_plane_add(size=1, location=(x, 0.02, z - 0.55), rotation=(pi / 2, 0, 0))
        pl = bpy.context.object; pl.scale = (0.88, 1.1, 1); bpy.ops.object.transform_apply(scale=True)
        sd = pl.modifiers.new('sub', 'SUBSURF'); sd.subdivision_type = 'SIMPLE'; sd.levels = 4
        bd = pl.modifiers.new('bend', 'SIMPLE_DEFORM'); bd.deform_method = 'BEND'; bd.angle = math.radians(25); bd.deform_axis = 'Z'
        pl.rotation_euler = (pi / 2, 0, math.radians(random.uniform(-14, 14)))
        pl.data.materials.append(mat); NOLINE.append(pl)
        pg = box(f'Peg{i}', (0.12, 0.08, 0.28), (x, -0.03, z - 0.02), M['pink' if i % 2 else 'yel'], bevel=0.04, outline=0)
    maybe_export()
    stage()
    cam((0.6, -9.5, 2.4), (0, 0, 1.75), lens=50); render('line.png', 1600, 800)
print('done', PART)
