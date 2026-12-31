import bpy
import runpy
from pathlib import Path
from mathutils import Matrix

# Animation validation
DATA = runpy.run_path(str(Path(__file__).resolve().parent.parent / "examples" / "Mallow-Walk-Cycle.py"))["DATA"]
HEIGHT = DATA["dimensions"][1]
rig = bpy.context.view_layer.objects.active
scene = bpy.context.scene
assert rig.type == "ARMATURE"
assert scene.render.fps == 24 and scene.frame_start == 1 and scene.frame_end == 24
assert rig.animation_data.action and rig.animation_data.action.fcurves
assert all(bone["IK"] == 0 for bone in rig.pose.bones if "IK" in bone)
assert all(rig.pose.bones["Shin."+side].bone.bbone_segments == 4 for side in ("L","R"))
assert all(any(c.type == "IK" for c in rig.pose.bones["Shin."+side].constraints) for side in ("L","R"))
convert = Matrix(((1,0,0,0),(0,0,-1,0),(0,-1,0,HEIGHT),(0,0,0,1)))
inverse = convert.inverted()
bones = {bone.bone["pixel_bug_bone_id"]:bone for bone in rig.pose.bones if "pixel_bug_bone_id" in bone.bone}
positions = []
for sample in DATA["animation"]["samples"]:
    time = 1 + sample["milliseconds"] * 24 / 1000
    scene.frame_set(int(time), subframe=time-int(time))
    bpy.context.view_layer.update()
    for item in sample["skin"]:
        bone = bones[item["id"]]
        values = item["matrix"]
        transform = Matrix(tuple(tuple(values[c*4+r] for c in range(4)) for r in range(4)))
        expected = convert @ transform @ inverse @ bone.bone.matrix_local
        difference = max(abs(bone.matrix[r][c]-expected[r][c]) for r in range(4) for c in range(4))
        assert difference < .035, (time,bone.name,difference)
    positions.append([rig.pose.bones["Shin.L"].tail.copy(),rig.pose.bones["Shin.R"].tail.copy()])
assert (positions[0][0]-positions[-1][0]).length < .01
assert (positions[0][1]-positions[-1][1]).length < .01
assert positions[0][0].y < positions[0][1].y-5
assert positions[len(positions)//2][0].y > positions[len(positions)//2][1].y+5
assert max(point[0].z for point in positions)-min(point[0].z for point in positions)>2
assert max(point[1].z for point in positions)-min(point[1].z for point in positions)>2
scene.frame_set(1)
print("PASS Mallow walk keys, loop, alternating steps, foot lift, editable action and preserved IK rig")
