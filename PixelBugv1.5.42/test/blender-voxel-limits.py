import bpy, math
from mathutils import Vector
rig=bpy.context.view_layer.objects.active
lower=rig.pose.bones["Shin.L"]
right=rig.pose.bones["Shin.R"]
root=rig.pose.bones["Root"]
foot=rig.pose.bones["Foot.L"]
ik=next(c for c in lower.constraints if c.type=="IK")
limit=next(c for c in lower.constraints if c.type=="LIMIT_ROTATION")
orient=next(c for c in foot.constraints if c.type=="COPY_ROTATION")
assert lower["IK"]==0 and ik.influence==0 and orient.influence==0 and limit.influence==1
assert lower.use_ik_limit_x and lower.lock_ik_y and lower.lock_ik_z
assert abs(limit.max_x-math.radians(45))<1e-6
lower.rotation_euler.x=math.radians(85)
bpy.context.view_layer.update()
local=lower.parent.matrix.inverted()@lower.matrix
rest=lower.parent.bone.matrix_local.inverted()@lower.bone.matrix_local
angle=(rest.inverted()@local).to_euler("XYZ").x
assert abs(angle-math.radians(45))<0.001,angle
lower.rotation_euler.x=0
bpy.context.view_layer.update()
old=lower.tail.copy()
root.location+=root.bone.matrix_local.to_3x3().inverted()@Vector((0,0,-1))
bpy.context.view_layer.update()
assert (lower.tail-old-Vector((0,0,-1))).length<0.01
target=rig.pose.bones[next(c for c in right.constraints if c.type=="IK").subtarget]
assert (right.tail-target.head).length>0.05
local=right.parent.matrix.inverted()@right.matrix
rest=right.parent.bone.matrix_local.inverted()@right.bone.matrix_local
angles=(rest.inverted()@local).to_euler("XYZ")
assert abs(angles.x)<math.radians(11) and abs(angles.y)<.02 and abs(angles.z)<.02
lower["IK"]=1
rig.update_tag()
bpy.context.view_layer.update()
assert abs(ik.influence-1)<1e-6 and abs(orient.influence-1)<1e-6 and limit.influence<1e-6
print("PASS Native FK clamp, saved mode, independent IK limb, mode drivers")
