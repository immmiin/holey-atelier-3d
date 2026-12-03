"""shared clay helpers (from washer.py)"""
"""Holey washer — clay toy x brand outline. Run: python3 washer.py [out_dir] [samples]"""
import bpy, bmesh, math, sys, os
from mathutils import Vector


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


NOLINE = []
M['drum'] = clay('drum', '#4A3442', rough=0.75, sss=0)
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

