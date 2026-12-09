# R2 medina alley: builds the modular kit at real scale (1 unit = 1 m, Z up),
# lights it to match the reference, renders a preview and exports FBX for Unreal.
# Run: /Applications/Blender.app/Contents/MacOS/Blender -b -P unreal/blender/r2_alley.py -- [--samples N] [--no-render]
import bpy, bmesh, math, random, sys, os
from mathutils import Vector, Matrix

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
SAMPLES = int(ARGS[ARGS.index('--samples') + 1]) if '--samples' in ARGS else 96
RENDER = '--no-render' not in ARGS
rng = random.Random(36)

bpy.ops.wm.read_factory_settings(use_empty=True)
scn = bpy.context.scene
kit = bpy.data.collections.new('R2_Kit'); scn.collection.children.link(kit)
cols = bpy.data.collections.new('R2_Collision'); scn.collection.children.link(cols)

ALLEY_W = 2.6        # wall to wall
L, R = -ALLEY_W / 2, ALLEY_W / 2
LENGTH = 34.0

# ---------------------------------------------------------------- helpers
def link(obj, coll=kit): coll.objects.link(obj); return obj

def box(name, size, loc, mat=None, rot=(0, 0, 0), coll=kit, bevel=0.0):
    me = bpy.data.meshes.new(name); bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=Vector(size), verts=bm.verts)
    if bevel: bmesh.ops.bevel(bm, geom=bm.edges[:] + bm.verts[:], offset=bevel, segments=2, affect='EDGES')
    bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new(name, me); o.location = loc; o.rotation_euler = rot
    if mat: me.materials.append(mat)
    return link(o, coll)

def merge_boxes(name, items, mat, bevel=0.0):
    """items: list of (size, loc, rotZ). One mesh, cheap to render and export."""
    me = bpy.data.meshes.new(name); bm = bmesh.new()
    for size, loc, rz in items:
        g = bmesh.ops.create_cube(bm, size=1.0)['verts']
        bmesh.ops.scale(bm, vec=Vector(size), verts=g)
        bmesh.ops.rotate(bm, verts=g, cent=(0, 0, 0), matrix=Matrix.Rotation(rz, 3, 'Z'))
        bmesh.ops.translate(bm, vec=Vector(loc), verts=g)
    if bevel: bmesh.ops.bevel(bm, geom=bm.edges[:], offset=bevel, segments=2, affect='EDGES', clamp_overlap=True)
    bm.to_mesh(me); bm.free()
    me.materials.append(mat)
    return link(bpy.data.objects.new(name, me))

def curve(name, pts, radius, mat):
    cu = bpy.data.curves.new(name, 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = radius; cu.bevel_resolution = 2
    sp = cu.splines.new('BEZIER'); sp.bezier_points.add(len(pts) - 1)
    for bp, p in zip(sp.bezier_points, pts): bp.co = p; bp.handle_left_type = bp.handle_right_type = 'AUTO'
    o = bpy.data.objects.new(name, cu); cu.materials.append(mat); return link(o)

def collider(name, size, loc):  # Unreal picks up UCX_ meshes as simple collision on FBX import
    o = box('UCX_' + name, size, loc, coll=cols); o.hide_render = True; return o

# ---------------------------------------------------------------- materials (procedural previews; Unreal gets Megascans)
def nodes_mat(name):
    m = bpy.data.materials.new(name); m.use_nodes = True
    nt = m.node_tree; bsdf = nt.nodes['Principled BSDF']; return m, nt, bsdf

def plaster(name, base, stain, band=None, band_h=1.3, rough=0.88):
    m, nt, b = nodes_mat(name); N = nt.nodes; Lk = nt.links.new
    tc = N.new('ShaderNodeNewGeometry'); tc.outputs['Position'].name  # world position
    class _W: outputs = {'Object': tc.outputs['Position']}
    tc = _W
    n1 = N.new('ShaderNodeTexNoise'); n1.inputs['Scale'].default_value = 1.6; n1.inputs['Detail'].default_value = 8; n1.inputs['Roughness'].default_value = 0.6
    Lk(tc.outputs['Object'], n1.inputs['Vector'])
    ramp = N.new('ShaderNodeValToRGB'); ramp.color_ramp.elements[0].position = 0.38; ramp.color_ramp.elements[1].position = 0.62
    Lk(n1.outputs['Fac'], ramp.inputs['Fac'])
    mix = N.new('ShaderNodeMix'); mix.data_type = 'RGBA'
    mix.inputs[6].default_value = (*base, 1); mix.inputs[7].default_value = (*stain, 1)
    Lk(ramp.outputs['Color'], mix.inputs[0])
    col = mix.outputs[2]
    # peeled patches reveal rough stone underneath
    vor = N.new('ShaderNodeTexNoise'); vor.inputs['Scale'].default_value = 0.9; vor.inputs['Detail'].default_value = 12
    Lk(tc.outputs['Object'], vor.inputs['Vector'])
    peel = N.new('ShaderNodeValToRGB'); peel.color_ramp.elements[0].position = 0.64; peel.color_ramp.elements[1].position = 0.66
    Lk(vor.outputs['Fac'], peel.inputs['Fac'])
    mix2 = N.new('ShaderNodeMix'); mix2.data_type = 'RGBA'; mix2.inputs[7].default_value = (0.42, 0.34, 0.26, 1)
    Lk(col, mix2.inputs[6]); Lk(peel.outputs['Color'], mix2.inputs[0]); col = mix2.outputs[2]
    if band:  # painted dado along the bottom of the wall
        sep = N.new('ShaderNodeSeparateXYZ'); Lk(tc.outputs['Object'], sep.inputs[0])
        wob = N.new('ShaderNodeTexNoise'); wob.inputs['Scale'].default_value = 3; Lk(tc.outputs['Object'], wob.inputs['Vector'])
        add = N.new('ShaderNodeMath'); add.operation = 'MULTIPLY_ADD'; Lk(wob.outputs['Fac'], add.inputs[0]); add.inputs[1].default_value = 0.25
        Lk(sep.outputs['Z'], add.inputs[2])
        lt = N.new('ShaderNodeMath'); lt.operation = 'LESS_THAN'; lt.inputs[1].default_value = band_h; Lk(add.outputs[0], lt.inputs[0])
        mix3 = N.new('ShaderNodeMix'); mix3.data_type = 'RGBA'; mix3.inputs[7].default_value = (*band, 1)
        Lk(col, mix3.inputs[6]); Lk(lt.outputs[0], mix3.inputs[0]); col = mix3.outputs[2]
    Lk(col, b.inputs['Base Color']); b.inputs['Roughness'].default_value = rough
    bump = N.new('ShaderNodeBump'); bump.inputs['Strength'].default_value = 0.35; bump.inputs['Distance'].default_value = 0.02
    Lk(n1.outputs['Fac'], bump.inputs['Height']); Lk(bump.outputs['Normal'], b.inputs['Normal'])
    crack = N.new('ShaderNodeTexVoronoi'); crack.feature = 'DISTANCE_TO_EDGE'; crack.inputs['Scale'].default_value = 2.2
    Lk(tc.outputs['Object'], crack.inputs['Vector'])
    bump2 = N.new('ShaderNodeBump'); bump2.inputs['Strength'].default_value = 0.25; bump2.inputs['Distance'].default_value = 0.01
    Lk(crack.outputs['Distance'], bump2.inputs['Height']); Lk(bump.outputs['Normal'], bump2.inputs['Normal']); Lk(bump2.outputs['Normal'], b.inputs['Normal'])
    return m

def simple(name, color, rough=0.6, metal=0.0, noise=0.0):
    m, nt, b = nodes_mat(name)
    b.inputs['Base Color'].default_value = (*color, 1); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    if noise:
        N = nt.nodes; n = N.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = 6; n.inputs['Detail'].default_value = 6
        bp = N.new('ShaderNodeBump'); bp.inputs['Strength'].default_value = noise
        nt.links.new(n.outputs['Fac'], bp.inputs['Height']); nt.links.new(bp.outputs['Normal'], b.inputs['Normal'])
    return m

def wood(name, color):
    m, nt, b = nodes_mat(name); N = nt.nodes; Lk = nt.links.new
    tc = N.new('ShaderNodeTexCoord'); mp = N.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (1, 1, 8)
    Lk(tc.outputs['Object'], mp.inputs['Vector'])
    w = N.new('ShaderNodeTexWave'); w.wave_type = 'BANDS'; w.bands_direction = 'Z'; w.inputs['Scale'].default_value = 3; w.inputs['Distortion'].default_value = 6; w.inputs['Detail'].default_value = 6
    Lk(mp.outputs['Vector'], w.inputs['Vector'])
    ramp = N.new('ShaderNodeValToRGB'); ramp.color_ramp.elements[0].color = (*[c * 0.55 for c in color], 1); ramp.color_ramp.elements[1].color = (*color, 1)
    Lk(w.outputs['Fac'], ramp.inputs['Fac']); Lk(ramp.outputs['Color'], b.inputs['Base Color'])
    b.inputs['Roughness'].default_value = 0.72
    bp = N.new('ShaderNodeBump'); bp.inputs['Strength'].default_value = 0.4; Lk(w.outputs['Fac'], bp.inputs['Height']); Lk(bp.outputs['Normal'], b.inputs['Normal'])
    return m

def zellige(name, px=1024, tiles=22):
    """Diamond-star lattice painted into an image: green, cobalt, ochre, white, with white grout."""
    import numpy as np
    img = bpy.data.images.new(name + '_tex', px, px)
    y, x = np.mgrid[0:px, 0:px] / px * tiles
    u, v = (x + y) / 2, (x - y) / 2
    cu, cv = np.floor(u), np.floor(v)
    fu, fv = u - cu, v - cv
    grout = (np.minimum(np.minimum(fu, 1 - fu), np.minimum(fv, 1 - fv)) < 0.06)
    palette = np.array([[0.05, 0.36, 0.22], [0.06, 0.16, 0.48], [0.78, 0.52, 0.12], [0.06, 0.36, 0.22], [0.9, 0.88, 0.82], [0.12, 0.2, 0.5]])
    idx = ((cu * 3 + cv * 5) % len(palette)).astype(int)
    col = palette[idx]
    col[grout] = [0.88, 0.86, 0.8]
    jitter = (np.sin(cu * 12.9 + cv * 78.2) * 43758.5) % 1 * 0.12 - 0.06
    col = np.clip(col + jitter[..., None], 0, 1)
    rgba = np.concatenate([col, np.ones((px, px, 1))], axis=2).astype(np.float32)
    img.pixels.foreach_set(rgba.ravel())
    img.pack()
    m, nt, b = nodes_mat(name); N = nt.nodes
    t = N.new('ShaderNodeTexImage'); t.image = img
    nt.links.new(t.outputs['Color'], b.inputs['Base Color']); b.inputs['Roughness'].default_value = 0.18
    bp = N.new('ShaderNodeBump'); bp.inputs['Strength'].default_value = 0.6; bp.invert = True
    nt.links.new(t.outputs['Color'], bp.inputs['Height']); nt.links.new(bp.outputs['Normal'], b.inputs['Normal'])
    return m

M = dict(
    white=plaster('M_Plaster_White', (0.86, 0.83, 0.76), (0.62, 0.57, 0.5), band=(0.27, 0.42, 0.72)),
    white2=plaster('M_Plaster_Lime', (0.82, 0.79, 0.73), (0.58, 0.52, 0.46)),
    ochre=plaster('M_Plaster_Ochre', (0.78, 0.55, 0.24), (0.55, 0.42, 0.26), band=(0.25, 0.4, 0.7), band_h=0.9),
    stone=plaster('M_Sandstone', (0.66, 0.5, 0.33), (0.5, 0.38, 0.26), rough=0.92),
    cobble=simple('M_Cobble', (0.42, 0.37, 0.32), 0.85, noise=0.6),
    cedar=wood('M_Cedar', (0.36, 0.2, 0.11)),
    iron=simple('M_WroughtIron', (0.05, 0.05, 0.05), 0.55, 0.85),
    stud=simple('M_IronStud', (0.08, 0.07, 0.06), 0.45, 0.9),
    blue=simple('M_ShutterBlue', (0.12, 0.25, 0.5), 0.6, noise=0.2),
    terracotta=simple('M_Terracotta', (0.55, 0.24, 0.13), 0.8),
    leaf=simple('M_Leaf', (0.08, 0.22, 0.06), 0.6),
    glass=simple('M_LanternGlass', (0.85, 0.85, 0.8), 0.1),
    dark=simple('M_Recess', (0.03, 0.03, 0.03), 0.9),
    zellige=zellige('M_Zellige'),
)

# ---------------------------------------------------------------- floor: cobbles + gutter kerbs
stones = []
y = -2.0
while y < LENGTH:
    d = rng.uniform(0.16, 0.22); x = L + 0.25
    off = rng.uniform(0, 0.08)
    x += off
    while x < R - 0.25:
        w = rng.uniform(0.17, 0.26)
        stones.append(((w - 0.018, d - 0.018, rng.uniform(0.07, 0.1)), (x + w / 2, y + d / 2, rng.uniform(-0.015, 0.012)), rng.uniform(-0.08, 0.08)))
        x += w
    y += d
merge_boxes('SM_Cobbles', stones, M['cobble'], bevel=0.02)
box('SM_Bed', (ALLEY_W, LENGTH + 4, 0.1), (0, LENGTH / 2, -0.06), simple('M_Sand', (0.33, 0.29, 0.24), 0.95))
for side in (L, R):
    merge_boxes('SM_Kerb' + ('L' if side < 0 else 'R'), [((0.26, 0.6, 0.12), (side - math.copysign(0.13, side), y0 + 0.3, 0.03), 0) for y0 in [i * 0.6 for i in range(-3, int(LENGTH / 0.6))]], M['stone'], bevel=0.015)
collider('Floor', (ALLEY_W, LENGTH + 4, 0.2), (0, LENGTH / 2, -0.1))

# ---------------------------------------------------------------- facades: irregular house segments down both sides
def house(side, y0, length, h, mat, windows=True):
    x = side + math.copysign(0.25, side)
    lean = rng.uniform(-0.04, 0.04)
    o = box(f'SM_House_{"L" if side < 0 else "R"}_{y0:.0f}', (0.5, length, h), (x + math.copysign(lean, side), y0 + length / 2, h / 2), mat)
    collider(o.name[3:], (0.5, length, 3.2), (x, y0 + length / 2, 1.6))
    if windows:
        for k in range(rng.randint(1, 2)):
            wy = y0 + rng.uniform(0.5, max(0.6, length - 1.2)); wz = rng.choice([3.6, 4.2, 6.4])
            if wz + 1.4 > h: continue
            box(o.name + f'_Win{k}', (0.12, 0.8, 1.2), (side - math.copysign(0.0, side), wy, wz), M['dark'])
            for s in (-1, 1):  # open shutters
                box(o.name + f'_Shut{k}{s}', (0.05, 0.42, 1.3), (side - math.copysign(0.05, side), wy + s * 0.62, wz), M['blue'], rot=(0, 0, math.copysign(0.35, side) * s))
    return o

# right side, near camera: zellige panel, then the stone portal, then lime houses
yy = 6.6
while yy < LENGTH:
    ln = rng.uniform(3.0, 5.5); house(R, yy, ln, rng.uniform(7.5, 10.5), rng.choice([M['white'], M['white2'], M['white']])); yy += ln
house(R, -3, 2.0, 9.5, M['white2'], windows=False)
# left side
yy = -2
while yy < LENGTH:
    ln = rng.uniform(3.5, 6.0); house(L, yy, ln, rng.uniform(5.5, 8.5) if yy < 12 else rng.uniform(7.0, 10.5), rng.choice([M['ochre'], M['white'], M['ochre'], M['white2']])); yy += ln
# closing wall at the far end with an arched passage
box('SM_EndWall', (ALLEY_W + 1, 0.5, 6.5), (0, LENGTH + 0.2, 3.25), M['white2'])
box('SM_EndPassage', (1.4, 0.55, 2.6), (0.2, LENGTH, 1.3), M['dark'])

# ---------------------------------------------------------------- hero: horseshoe stone portal + studded cedar door (right wall, y 1.2 .. 5.6)
PX, PY, PW = R, 4.0, 2.2   # portal centre on the wall, door width
wall = box('SM_PortalWall', (0.6, 4.4, 9.0), (PX + 0.3, PY, 4.5), M['white2'])
collider('PortalWall', (0.6, 4.4, 3.2), (PX + 0.3, PY, 1.6))
blocks = []
spring = 2.6; rad = PW / 2 + 0.05
# jambs: coursed blocks
z = 0.0
while z < spring:
    hgt = rng.uniform(0.32, 0.42)
    for s in (-1, 1):
        w = rng.uniform(0.42, 0.55)
        blocks.append(((0.34, w, hgt - 0.02), (PX - 0.12, PY + s * (rad + w / 2), z + hgt / 2), 0))
    z += hgt
# horseshoe voussoirs (arc goes past the semicircle)
n = 15
for i in range(n):
    a0 = math.radians(-20 + i * 220 / n); a1 = math.radians(-20 + (i + 1) * 220 / n); am = (a0 + a1) / 2
    r_mid = rad + 0.28
    cy, cz = PY + math.cos(am) * r_mid, spring + math.sin(am) * r_mid
    me_name = f'SM_Voussoir_{i}'
    o = box(me_name, (0.34, 0.5, (a1 - a0) * r_mid - 0.03), (PX - 0.12, cy, cz), M['stone'], rot=(am - math.pi / 2, 0, 0), bevel=0.02)
# alfiz frame (rectangular moulding around the arch) and scalloped inner edge
for dy, dz, sy, sz in [(0, spring + rad + 0.75, 2 * rad + 1.6, 0.36), (-(rad + 0.82), spring + 0.4, 0.36, 2.8), (rad + 0.82, spring + 0.4, 0.36, 2.8)]:
    blocks.append(((0.3, sy, sz), (PX - 0.15, PY + dy, dz), 0))
for i in range(16):
    a = math.radians(-10 + i * 200 / 15)
    box(f'SM_Scallop_{i}', (0.12, 0.13, 0.13), (PX - 0.2, PY + math.cos(a) * (rad - 0.02), spring + math.sin(a) * (rad - 0.02)), M['stone'], rot=(a, 0, 0), bevel=0.03)
merge_boxes('SM_PortalStones', blocks, M['stone'], bevel=0.012)
# door leaves: planks + iron studs + ring knocker, fitted under the arch
door_pts = []
planks = []
for i in range(8):
    py = PY - rad + 0.05 + i * (2 * rad - 0.1) / 8 + (2 * rad - 0.1) / 16
    top = spring + math.sqrt(max(0.0, rad ** 2 - (py - PY) ** 2)) - 0.08
    planks.append(((0.1, (2 * rad - 0.1) / 8 - 0.008, top), (PX - 0.04, py, top / 2), 0))
door = merge_boxes('SM_CedarDoor', planks, M['cedar'], bevel=0.006)
studs = []
for zz in [0.3 + 0.3 * k for k in range(12)]:
    for k in range(8):
        sy = PY - rad + 0.18 + k * (2 * rad - 0.36) / 7
        if zz < spring + math.sqrt(max(0, rad ** 2 - (sy - PY) ** 2)) - 0.25:
            studs.append(((0.05, 0.05, 0.05), (PX - 0.1, sy, zz), 0.785))
merge_boxes('SM_DoorStuds', studs, M['stud'], bevel=0.018)
ring = bpy.data.objects.new('SM_Knocker', bpy.data.meshes.new('knock')); bm = bmesh.new()
bmesh.ops.create_circle(bm, segments=24, radius=0.11); bm.to_mesh(ring.data); bm.free()
link(ring); ring.location = (PX - 0.12, PY + 0.3, 1.45); ring.rotation_euler = (0, math.pi / 2, 0)
sk = ring.modifiers.new('tube', 'SKIN'); ring.data.materials.append(M['iron'])
for v in ring.data.skin_vertices[0].data: v.radius = (0.012, 0.012)
box('SM_Threshold', (0.6, 2 * rad + 0.6, 0.2), (PX - 0.1, PY, 0.1), M['stone'], bevel=0.02)

# ---------------------------------------------------------------- zellige dado panel (right foreground)
zp = box('SM_ZelligePanel', (0.04, 2.2, 1.7), (R - 0.02, 0.9, 1.15), M['zellige'])
bm = bmesh.new(); bm.from_mesh(zp.data); uv = bm.loops.layers.uv.new()
for f in bm.faces:
    for lp in f.loops: lp[uv].uv = ((lp.vert.co.y + 0.5) * 2.2 / 1.7, lp.vert.co.z + 0.5)
bm.to_mesh(zp.data); bm.free()
box('SM_ZelligeFrame', (0.07, 2.3, 0.08), (R - 0.03, 0.9, 2.04), M['blue'])
box('SM_ZelligeWall', (0.5, 3.0, 9.5), (R + 0.25, 0.5, 4.75), M['white2'])
box('SM_StepBench', (0.55, 0.9, 0.4), (R - 0.28, 7.2, 0.2), M['stone'], bevel=0.04)  # the cat's step

# ---------------------------------------------------------------- left foreground: cedar door with ring
box('SM_LeftDoor', (0.1, 1.1, 2.4), (L + 0.03, 1.2, 1.2), M['cedar'])
box('SM_LeftDoorFrame', (0.14, 1.3, 0.14), (L + 0.03, 1.2, 2.45), M['stone'])

# ---------------------------------------------------------------- tiled awning (right, mid)
aw_y, aw_z = 9.5, 3.4
box('SM_AwningBoard', (0.9, 1.8, 0.06), (R - 0.42, aw_y, aw_z), M['cedar'], rot=(0, math.radians(18), 0))
merge_boxes('SM_AwningTiles', [((0.24, 0.1, 0.045), (R - 0.78 + row * 0.2, aw_y - 0.85 + j * 0.112, aw_z + 0.13 + row * 0.065), 0) for row in range(4) for j in range(16)], M['terracotta'])

# ---------------------------------------------------------------- balconies with plants (right, upper)
def balcony(y0, z0, side=R):
    s = -1 if side > 0 else 1
    box(f'SM_BalcSlab_{y0}', (0.5, 1.2, 0.08), (side + s * 0.25, y0, z0), M['white2'])
    bars = [((0.02, 0.02, 0.9), (side + s * 0.48, y0 - 0.55 + k * 0.1, z0 + 0.45), 0) for k in range(12)]
    bars += [((0.04, 1.2, 0.04), (side + s * 0.48, y0, z0 + 0.9), 0), ((0.5, 0.04, 0.04), (side + s * 0.25, y0 - 0.6, z0 + 0.9), 0)]
    merge_boxes(f'SM_BalcRail_{y0}', bars, M['iron'])
    for k in range(2):
        pot = box(f'SM_Pot_{y0}_{k}', (0.24, 0.24, 0.22), (side + s * 0.25, y0 - 0.3 + k * 0.6, z0 + 0.15), M['terracotta'])
        leaves = [((0.18, 0.08, 0.04), (side + s * 0.25 + rng.uniform(-0.12, 0.12), y0 - 0.3 + k * 0.6 + rng.uniform(-0.12, 0.12), z0 + 0.32 + rng.uniform(0, 0.25)), rng.uniform(0, 6.28)) for _ in range(14)]
        merge_boxes(f'SM_Leaves_{y0}_{k}', leaves, M['leaf'])
balcony(8.2, 4.6); balcony(12.5, 5.4); balcony(15.5, 4.2, L)

# ---------------------------------------------------------------- lanterns on scroll brackets, cables, hanging pots
def lantern(y0, z0, side):
    s = -1 if side > 0 else 1
    curve(f'SM_Bracket_{y0}', [(side, y0, z0 + 0.35), (side + s * 0.35, y0, z0 + 0.55), (side + s * 0.7, y0, z0 + 0.4)], 0.015, M['iron'])
    box(f'SM_LanternCap_{y0}', (0.24, 0.24, 0.06), (side + s * 0.7, y0, z0 + 0.12), M['iron'])
    box(f'SM_LanternGlass_{y0}', (0.18, 0.18, 0.3), (side + s * 0.7, y0, z0 - 0.08), M['glass'])
    box(f'SM_LanternBase_{y0}', (0.2, 0.2, 0.04), (side + s * 0.7, y0, z0 - 0.25), M['iron'])
lantern(3.2, 4.8, L); lantern(11.0, 3.9, L); lantern(19.5, 4.1, R)
for i in range(9):
    y0 = 1.5 + i * 3.4 + rng.uniform(-0.6, 0.6); z0 = rng.uniform(4.2, 6.8); dy = rng.uniform(-2.5, 2.5)
    curve(f'SM_Cable_{i}', [(L, y0, z0), (0, y0 + dy / 2, z0 - rng.uniform(0.3, 0.8)), (R, y0 + dy, z0 + rng.uniform(-0.4, 0.4))], 0.012, M['iron'])
for i in range(5):  # cables bundled along the left wall
    curve(f'SM_WallCable_{i}', [(L + 0.04, -2, 5.2 + i * 0.07), (L + 0.06, 8, 5.0 + i * 0.09), (L + 0.04, 20, 5.3 + i * 0.05)], 0.01, M['iron'])
for y0, z0, side in [(7.2, 3.1, R), (13.8, 3.3, L)]:
    s = -1 if side > 0 else 1
    curve(f'SM_PotHook_{y0}', [(side, y0, z0 + 0.6), (side + s * 0.4, y0, z0 + 0.65)], 0.01, M['iron'])
    box(f'SM_HangPot_{y0}', (0.26, 0.26, 0.2), (side + s * 0.4, y0, z0), M['terracotta'])
    merge_boxes(f'SM_HangLeaves_{y0}', [((0.2, 0.06, 0.03), (side + s * 0.4 + rng.uniform(-0.15, 0.15), y0 + rng.uniform(-0.15, 0.15), z0 + 0.15 + rng.uniform(-0.2, 0.15)), rng.uniform(0, 6.28)) for _ in range(18)], M['leaf'])

# ---------------------------------------------------------------- light: hard high sun from the left over the roofs, sky fill, light haze
world = bpy.data.worlds.new('R2_Sky'); scn.world = world; world.use_nodes = True
wn = world.node_tree.nodes; bg = wn['Background']
sky = wn.new('ShaderNodeTexSky')
for t in ('MULTIPLE_SCATTERING', 'SINGLE_SCATTERING', 'NISHITA'):
    try: sky.sky_type = t; break
    except TypeError: pass
try:
    sky.sun_elevation = math.radians(52); sky.sun_rotation = math.radians(200); sky.sun_disc = False
except AttributeError: pass
world.node_tree.links.new(sky.outputs['Color'], bg.inputs['Color']); bg.inputs['Strength'].default_value = 0.1
sun = bpy.data.objects.new('Sun', bpy.data.lights.new('Sun', 'SUN')); scn.collection.objects.link(sun)
sun.data.energy = 6.5; sun.data.angle = math.radians(0.6); sun.data.color = (1.0, 0.88, 0.72)
sun.rotation_euler = Vector((0.3, -0.12, -0.95)).normalized().to_track_quat('-Z', 'Y').to_euler()  # high sun from the upper left, slightly behind the alley
haze = box('VOL_Haze', (ALLEY_W, LENGTH + 6, 12), (0, LENGTH / 2, 6), coll=scn.collection)
vm = bpy.data.materials.new('M_Haze'); vm.use_nodes = True; vn = vm.node_tree.nodes; vn.remove(vn['Principled BSDF'])
pv = vn.new('ShaderNodeVolumePrincipled'); pv.inputs['Density'].default_value = 0.012; pv.inputs['Color'].default_value = (1, 0.95, 0.88, 1)
vm.node_tree.links.new(pv.outputs[0], vn['Material Output'].inputs['Volume']); haze.data.materials.append(vm)

# ---------------------------------------------------------------- camera matched to R2: eye height, 24 mm, looking down the alley, slightly right
cam = bpy.data.objects.new('CAM_R2', bpy.data.cameras.new('CAM_R2')); scn.collection.objects.link(cam); scn.camera = cam
cam.data.lens = 22; cam.data.sensor_width = 36
cam.location = (-0.75, -1.8, 1.6); cam.rotation_euler = (math.radians(91), 0, math.radians(-13))

# ---------------------------------------------------------------- render + export
r = scn.render; r.engine = 'CYCLES'; r.resolution_x, r.resolution_y = 1376, 768
cy = scn.cycles; cy.samples = SAMPLES; cy.use_denoising = True
try:
    prefs = bpy.context.preferences.addons['cycles'].preferences; prefs.compute_device_type = 'METAL'; prefs.get_devices()
    for d in prefs.devices: d.use = True
    cy.device = 'GPU'
except Exception as e: print('GPU not available, using CPU:', e)
scn.view_settings.view_transform = 'AgX'
os.makedirs(os.path.join(ROOT, 'renders'), exist_ok=True); os.makedirs(os.path.join(ROOT, 'export'), exist_ok=True)
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(ROOT, 'blender', 'r2_alley.blend'))
# FBX for Unreal: kit + UCX colliders, metres, Z up, no lights/camera/haze
bpy.ops.object.select_all(action='DESELECT')
for o in list(kit.objects) + list(cols.objects): o.select_set(True)
bpy.ops.export_scene.fbx(filepath=os.path.join(ROOT, 'export', 'R2_MedinaAlley.fbx'), use_selection=True, apply_unit_scale=True,
                         apply_scale_options='FBX_SCALE_UNITS', axis_forward='-Y', axis_up='Z', mesh_smooth_type='FACE', use_mesh_modifiers=True, add_leaf_bones=False)
if RENDER:
    r.filepath = os.path.join(ROOT, 'renders', 'r2_blender.png')
    bpy.ops.render.render(write_still=True)
print('R2 done:', len(kit.objects), 'kit objects,', len(cols.objects), 'colliders,', len(stones), 'cobbles')
