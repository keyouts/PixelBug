import bpy
import math
from mathutils import Vector

rig = bpy.context.view_layer.objects.active
assert rig.type == "ARMATURE"
mesh = next(obj for obj in rig.children if obj.type == "MESH")
root = rig.pose.bones["Root"]
limbs = []
for side in ("L", "R"):
    upper = rig.pose.bones["Thigh." + side]
    lower = rig.pose.bones["Shin." + side]
    foot = rig.pose.bones["Foot." + side]
    constraint = next(c for c in lower.constraints if c.type == "IK")
    target = rig.pose.bones[constraint.subtarget]
    pole = rig.pose.bones[constraint.pole_subtarget]
    assert constraint.chain_count == 2 and not constraint.use_stretch
    assert target.parent is None and pole.parent is None
    assert not target.bone.use_deform and not pole.bone.use_deform
    assert upper.bone.bbone_segments == 4 and lower.bone.bbone_segments == 4
    assert upper.bone.bbone_custom_handle_end == lower.bone
    assert lower.bone.bbone_custom_handle_start == upper.bone
    assert any(c.type == "COPY_ROTATION" for c in foot.constraints)
    limbs.append((upper, lower, foot, target, pole))

def update():
    bpy.context.view_layer.update()

def close(a, b, tolerance=0.015):
    assert (a-b).length < tolerance, (tuple(a),tuple(b),(a-b).length)

def check_limb(upper, lower, foot, target, pole):
    close(lower.tail, target.head)
    close(foot.head, target.head)
    close(foot.tail-foot.head, target.tail-target.head)
    assert abs((upper.tail-upper.head).length-upper.bone.length) < 0.02
    assert abs((lower.tail-lower.head).length-lower.bone.length) < 0.02
    assert upper.tail.y < upper.head.y - 0.1, (upper.name,tuple(upper.tail),tuple(upper.head))
    assert pole.head.y < target.head.y

update()
for limb in limbs:
    check_limb(*limb)
initial = [(upper.tail.copy(), target.head.copy(), foot.tail.copy()) for upper,lower,foot,target,pole in limbs]
foot_groups = {mesh.vertex_groups["Foot.L"].index,mesh.vertex_groups["Foot.R"].index}
foot_vertices = [vertex.index for vertex in mesh.data.vertices if any(group.group in foot_groups and group.weight > 0.99 for group in vertex.groups)]
assert foot_vertices
initial_mesh = mesh.evaluated_get(bpy.context.evaluated_depsgraph_get()).data
initial_feet = {index:initial_mesh.vertices[index].co.copy() for index in foot_vertices}
old_root = root.head.copy()
root.location += root.bone.matrix_local.to_3x3().inverted() @ Vector((0,0,-3))
update()
close(root.head,old_root+Vector((0,0,-3)))
for index, limb in enumerate(limbs):
    upper,lower,foot,target,pole = limb
    check_limb(*limb)
    close(target.head,initial[index][1])
    close(foot.tail,initial[index][2])
    assert upper.tail.y < initial[index][0].y-0.5, (upper.name,tuple(upper.tail),tuple(initial[index][0]))
evaluated = mesh.evaluated_get(bpy.context.evaluated_depsgraph_get())
assert len(evaluated.data.vertices)>0
for index in foot_vertices:
    close(evaluated.data.vertices[index].co,initial_feet[index],0.03)
root.location = Vector((0,0,0))
update()
for limb in limbs:
    check_limb(*limb)
print("PASS Blender IK root movement, planted feet, bend direction, fixed lengths, B-Bones and level feet")
