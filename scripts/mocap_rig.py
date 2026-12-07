# Rig a static A-pose character (AI-generated GLB) onto the Mixamo skeleton from Xbot and
# Usage: XBOT=Xbot.glb python -c 'import bpy' … or: blender -b -P mocap_rig.py -- in.glb out.glb
# transfer Xbot's motion-capture clips (idle, walk, run, agree, headShake) onto it.
import bpy, sys, mathutils, math
src_glb, out_glb = sys.argv[sys.argv.index('--') + 1:][:2]
bpy.ops.wm.read_factory_settings(use_empty=True)
# Xbot.glb: https://github.com/mrdoob/three.js/tree/r170/examples/models/gltf (set XBOT to its path)
import os
bpy.ops.import_scene.gltf(filepath=os.environ.get('XBOT', 'Xbot.glb'))
src = next(o for o in bpy.data.objects if o.type == 'ARMATURE'); src.name = 'SRC'
for o in list(bpy.data.objects):
    if o.type == 'MESH': bpy.data.objects.remove(o, do_unlink=True)
XB_H = 1.797
# --- character mesh
before = set(bpy.data.objects)
bpy.ops.import_scene.gltf(filepath=src_glb)
mesh = next(o for o in bpy.data.objects if o not in before and o.type == 'MESH')
bpy.ops.object.select_all(action='DESELECT'); mesh.select_set(True); bpy.context.view_layer.objects.active = mesh
mw = mesh.matrix_world.copy(); mesh.parent = None; mesh.matrix_world = mathutils.Matrix.Identity(4); mesh.data.transform(mw); mesh.data.update()
def bounds(o):
    ws = [o.matrix_world @ v.co for v in o.data.vertices]
    return ws, [min(w[k] for w in ws) for k in range(3)], [max(w[k] for w in ws) for k in range(3)]
ws, mn, mx = bounds(mesh)
# face -Y: the thin horizontal axis is depth; the nose sticks out the front
H = mx[2] - mn[2]
depth_is_x = (mx[0] - mn[0]) < (mx[1] - mn[1])
head = [w for w in ws if w[2] > mn[2] + 0.88 * H and w[2] < mn[2] + 0.94 * H]
cx, cy = (mn[0] + mx[0]) / 2, (mn[1] + mx[1]) / 2
front = sum((w[0] - cx) if depth_is_x else (w[1] - cy) for w in head)
if depth_is_x: rot = -math.pi / 2 if front > 0 else math.pi / 2   # +X → -Y
else: rot = 0 if front < 0 else math.pi                               # already along Y
mesh.data.transform(mathutils.Matrix.Rotation(rot, 4, 'Z')); mesh.data.update()
ws, mn, mx = bounds(mesh); H = mx[2] - mn[2]
s = XB_H / H; mesh.data.transform(mathutils.Matrix.Scale(s, 4)); mesh.data.update()
ws, mn, mx = bounds(mesh)
mesh.data.transform(mathutils.Matrix.Translation((-(mn[0] + mx[0]) / 2, -(mn[1] + mx[1]) / 2, -mn[2]))); mesh.data.update()
ws, mn, mx = bounds(mesh)
# hand tips (furthest lateral points between 35% and 80% height)
band = [w for w in ws if 0.35 * XB_H < w[2] < 0.8 * XB_H]
tipL = max(band, key=lambda w: w[0]); tipR = min(band, key=lambda w: w[0])
print('bounds', [round(v,3) for v in mn], [round(v,3) for v in mx]); print('hand tips', [round(v, 3) for v in tipL], [round(v, 3) for v in tipR])
# --- target armature = copy of the source, arms posed to the model's A-pose, then made rest
bpy.ops.object.select_all(action='DESELECT'); src.select_set(True); bpy.context.view_layer.objects.active = src
bpy.ops.object.duplicate(); tgt = bpy.context.active_object; tgt.name = 'Armature'
tgt.animation_data_clear()
bpy.ops.object.mode_set(mode='POSE')
for b in tgt.pose.bones: b.rotation_mode = 'QUATERNION'; b.rotation_quaternion = (1, 0, 0, 0); b.location = (0, 0, 0)
bpy.context.view_layer.update()
def aim(arm_name, hand_name, tip):
    pb = tgt.pose.bones[arm_name]
    a = tgt.matrix_world @ pb.head; h = tgt.matrix_world @ tgt.pose.bones[hand_name].head
    cur = (h - a).normalized(); want = (mathutils.Vector(tip) - a)
    want = want.normalized() * 1.0
    # aim slightly short of the fingertip: hand bone sits at the wrist
    q = cur.rotation_difference(want)
    M = tgt.matrix_world.inverted() @ (mathutils.Matrix.Translation(a) @ q.to_matrix().to_4x4() @ mathutils.Matrix.Translation(-a)) @ tgt.matrix_world @ pb.matrix
    pb.matrix = M; bpy.context.view_layer.update()
aim('mixamorig:LeftArm', 'mixamorig:LeftHand', tipL)
aim('mixamorig:RightArm', 'mixamorig:RightHand', tipR)
bpy.ops.pose.armature_apply(selected=False)
bpy.ops.object.mode_set(mode='OBJECT')
# --- weld the mesh first: AI meshes are split at UV seams, which breaks heat weighting (UVs survive)
import bmesh
bm = bmesh.new(); bm.from_mesh(mesh.data)
before_v = len(bm.verts)
bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.0008)
bm.to_mesh(mesh.data); bm.free(); mesh.data.update()
print('welded', before_v, '->', len(mesh.data.vertices))
# --- skin: bone-segment distance weights with anatomical gating + smoothing
# (Blender's heat solver fails on AI meshes with interpenetrating clothing and returns garbage)
import numpy as np
bpy.ops.object.select_all(action='DESELECT'); mesh.select_set(True); tgt.select_set(True); bpy.context.view_layer.objects.active = tgt
bpy.ops.object.parent_set(type='ARMATURE_NAME')
for g in list(mesh.vertex_groups): mesh.vertex_groups.remove(g)
P = lambda b: tgt.matrix_world @ tgt.data.bones['mixamorig:' + b].head_local
T = lambda b: tgt.matrix_world @ tgt.data.bones['mixamorig:' + b].tail_local
segs = {  # bone -> (start, end)
  'Hips': (P('Hips'), P('Spine')), 'Spine': (P('Spine'), P('Spine1')), 'Spine1': (P('Spine1'), P('Spine2')),
  'Spine2': (P('Spine2'), P('Neck')), 'Neck': (P('Neck'), P('Head')), 'Head': (P('Head'), P('HeadTop_End')),
}
for s in ('Left', 'Right'):
  segs[s + 'Shoulder'] = (P(s + 'Shoulder'), P(s + 'Arm'))
  segs[s + 'Arm'] = (P(s + 'Arm'), P(s + 'ForeArm'))
  segs[s + 'ForeArm'] = (P(s + 'ForeArm'), P(s + 'Hand'))
  segs[s + 'Hand'] = (P(s + 'Hand'), P(s + 'Hand') + (P(s + 'Hand') - P(s + 'ForeArm')) * 0.55)
  segs[s + 'UpLeg'] = (P(s + 'UpLeg'), P(s + 'Leg'))
  segs[s + 'Leg'] = (P(s + 'Leg'), P(s + 'Foot'))
  segs[s + 'Foot'] = (P(s + 'Foot'), P(s + 'ToeBase'))
  segs[s + 'ToeBase'] = (P(s + 'ToeBase'), P(s + 'ToeBase') + (P(s + 'ToeBase') - P(s + 'Foot')) * 0.8)
names = list(segs)
V = np.array([v.co[:] for v in mesh.data.vertices])            # mesh is at identity
A = np.array([segs[n][0][:] for n in names]); B = np.array([segs[n][1][:] for n in names])
AB = B - A; L2 = np.maximum((AB ** 2).sum(1), 1e-9)
t = np.clip(np.einsum('vbk,bk->vb', V[:, None, :] - A[None], AB) / L2, 0, 1)
D = np.linalg.norm(V[:, None, :] - (A[None] + t[..., None] * AB[None]), axis=2)
hipZ = P('Hips')[2]; armX = abs(P('LeftArm')[0])
x, z = V[:, 0], V[:, 2]
for i, n in enumerate(names):
  side = 1 if n.startswith('Left') else -1 if n.startswith('Right') else 0
  bad = np.zeros(len(V), bool)
  if any(k in n for k in ('Arm', 'Hand')) and 'Shoulder' not in n:
    bad |= side * x < armX * 0.85                                # arm bones: only outside the shoulder line
  if any(k in n for k in ('UpLeg', 'Leg', 'Foot', 'Toe')):
    bad |= z > hipZ + 0.04
    if 'UpLeg' not in n: bad |= side * x < -0.01                 # lower leg stays on its side
    else: bad |= side * x < -0.04
  if n == 'Head': bad |= z < P('Neck')[2]
  if side and 'Shoulder' in n: bad |= side * x < 0
  D[bad, i] = 1e3
W = 1.0 / (D + 0.01) ** 4
top = np.argsort(-W, axis=1)[:, 3:]; np.put_along_axis(W, top, 0, axis=1)
W /= W.sum(1, keepdims=True)
# smooth across mesh edges so seams between bones bend softly (clothes don't tear)
ed = np.array([e.vertices[:] for e in mesh.data.edges])
deg = np.bincount(ed.ravel(), minlength=len(V)).astype(float)[:, None]
for _ in range(6):
  acc = np.zeros_like(W); np.add.at(acc, ed[:, 0], W[ed[:, 1]]); np.add.at(acc, ed[:, 1], W[ed[:, 0]])
  W = np.where(deg > 0, 0.5 * W + 0.5 * acc / np.maximum(deg, 1), W)
top = np.argsort(-W, axis=1)[:, 4:]; np.put_along_axis(W, top, 0, axis=1)
W[W < 0.02] = 0; W /= W.sum(1, keepdims=True)
groups = [mesh.vertex_groups.new(name='mixamorig:' + n) for n in names]
for i, g in enumerate(groups):
  idx = np.nonzero(W[:, i])[0]
  for v in idx: g.add([int(v)], float(W[v, i]), 'REPLACE')
print('weights: bones', len(names), 'verts', len(V))
# --- transfer each clip: target copies source world rotations, hips copy location too
bpy.ops.object.select_all(action='DESELECT'); tgt.select_set(True); bpy.context.view_layer.objects.active = tgt
bpy.ops.object.mode_set(mode='POSE')
for pb in tgt.pose.bones:
    c = pb.constraints.new('COPY_ROTATION'); c.target = src; c.subtarget = pb.name; c.target_space = 'WORLD'; c.owner_space = 'WORLD'
    if pb.name == 'mixamorig:Hips':
        c2 = pb.constraints.new('COPY_LOCATION'); c2.target = src; c2.subtarget = pb.name; c2.target_space = 'WORLD'; c2.owner_space = 'WORLD'
keep = ['idle', 'walk', 'run', 'agree', 'headShake']
baked = []
for name in keep:
    act = bpy.data.actions[name]
    src.animation_data.action = act
    f0, f1 = int(act.frame_range[0]), int(math.ceil(act.frame_range[1]))
    tgt.animation_data_create(); tgt.animation_data.action = None
    bpy.ops.nla.bake(frame_start=f0, frame_end=f1, only_selected=False, visual_keying=True, clear_constraints=False, use_current_action=False, bake_types={'POSE'})
    a2 = tgt.animation_data.action; a2.name = name + '_char'; a2.use_fake_user = True; baked.append(a2)
for pb in tgt.pose.bones:
    for c in list(pb.constraints): pb.constraints.remove(c)
bpy.ops.object.mode_set(mode='OBJECT')
# NLA tracks so the exporter writes every clip
tgt.animation_data.action = None
for a in baked:
    tr = tgt.animation_data.nla_tracks.new(); tr.name = a.name.replace('_char', ''); st = tr.strips.new(tr.name, int(a.frame_range[0]), a); st.name = tr.name
bpy.data.objects.remove(src, do_unlink=True)
for a in list(bpy.data.actions):
    if a not in baked: bpy.data.actions.remove(a)
for o in list(bpy.data.objects):
    if o.type == 'MESH' and o != mesh: bpy.data.objects.remove(o, do_unlink=True)
bpy.ops.object.select_all(action='DESELECT'); tgt.select_set(True); mesh.select_set(True)
bpy.ops.export_scene.gltf(filepath=out_glb, use_selection=True, export_format='GLB', export_animations=True, export_animation_mode='NLA_TRACKS', export_image_format='JPEG', export_jpeg_quality=82, export_yup=True)
print('exported', out_glb)
