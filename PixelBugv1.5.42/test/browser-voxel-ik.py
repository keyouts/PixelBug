from pathlib import Path
from math import dist
import os
import re
import json
import subprocess
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent / "src"
html = (ROOT / "index.html").read_text(encoding="utf8")
scripts = re.findall(r'<script src="([^"]+)"\s*></script>', html)
markup = re.sub(r'<script src="[^"]+"\s*></script>', "", html)
markup = re.sub(r'<meta[^>]*http-equiv="Content-Security-Policy"[^>]*>', "", markup)

with sync_playwright() as pw:
    browser = pw.chromium.launch(headless=True, executable_path=os.environ.get("CHROMIUM_EXECUTABLE") or None,
                                 args=["--no-sandbox", "--disable-dev-shm-usage"])
    try:
        page = browser.new_page(viewport={"width": 1440, "height": 960})
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.set_content(markup, wait_until="domcontentloaded")
        for stylesheet in ("styles.css", "styles-workspaces.css"):
            page.add_style_tag(content=(ROOT / stylesheet).read_text(encoding="utf8"))
        page.evaluate("""() => {
          const data = new Map();
          Object.defineProperty(window, "localStorage", {configurable:true, value:{
            getItem:k=>data.get(k)||null, setItem:(k,v)=>data.set(k,String(v)), removeItem:k=>data.delete(k)
          }});
          window.pixelBug = {getSessionRecovery:async()=>null,saveRecovery:async()=>true};
        }""")
        for script in scripts:
            page.add_script_tag(content=(ROOT / script.removeprefix("./")).read_text(encoding="utf8"))
        page.locator("#voxel-mode-btn").click()
        page.locator("#voxel-workspace-rigging-btn").click()
        page.locator(".voxel-ik-section summary").click()
        assert page.locator("#voxel-ik-apply").is_disabled()
        assert "two connected bones" in page.locator("#voxel-ik-status").inner_text()
        page.evaluate("""() => {
          state.voxelModel = normalizeVoxelModel({width:32,height:32,depth:32,parts:[
            {id:"part-upper",name:"Upper Arm",rigBone:true,rigHead:{x:10,y:10,z:10},pivot:{x:10,y:15,z:10}},
            {id:"part-lower",name:"Forearm",rigBone:true,parentId:"part-upper",pivot:{x:10,y:19,z:10}},
            {id:"part-other",name:"Other",pivot:{x:4,y:4,z:4}}
          ],cubes:[
            {x:10,y:12,z:10,color:"#cc3344",partId:"part-upper"},
            {x:10,y:16,z:10,color:"#33cc44",partId:"part-lower"}
          ]});
          voxelModeCubeMap = null;
          invalidateVoxelModePreviewBlocks();
          renderVoxelMode();
          window.ikTestState = () => {
            const bone = voxelModeBoneByPartId("part-lower"), upper = voxelModeBoneByPartId("part-upper");
            const head = voxelModeBoneJoint(upper.headJointId).position, elbow = voxelModeBoneJoint(upper.tailJointId).position, tail = voxelModeBoneJoint(bone.tailJointId).position;
            const coords = p => [p.x,p.y,p.z];
            return {root:coords(voxelModeBoneTransformPoint(head,upper.id,true)),
              elbow:coords(voxelModeBoneTransformPoint(elbow,upper.id,true)),
              tip:coords(voxelModeBoneTransformPoint(tail,bone.id,true)),
              parts:structuredClone(voxelModeParts()),joints:structuredClone(voxelModeArmature().joints),
              cubes:structuredClone(voxelModel().cubes)};
          };
        }""")
        assert page.locator("#voxel-ik-bone").input_value() == "bone-part-lower"
        assert not page.locator("#voxel-ik-apply").is_disabled()
        page.locator("#voxel-ik-current").click()
        assert [float(page.locator("#voxel-ik-"+a).input_value()) for a in "xyz"] == [10,19,10]
        before = page.evaluate("ikTestState()")
        for axis, value in zip("xyz", (14,14,12)):
            page.locator("#voxel-ik-"+axis).fill(str(value))
        page.locator("#voxel-ik-apply").click()
        after = page.evaluate("ikTestState()")
        assert dist(after["tip"], (14,14,12)) < 0.001, after
        assert abs(dist(after["root"], after["elbow"])-5) < 0.001
        assert abs(dist(after["elbow"], after["tip"])-4) < 0.001
        assert before["joints"] == after["joints"] and before["cubes"] == after["cubes"]
        assert before["parts"][2] == after["parts"][2]
        assert "IK applied" in page.locator("#voxel-ik-status").inner_text()
        page.locator("#voxel-mode-pose-name").fill("Reach")
        page.locator("#voxel-mode-pose-save-btn").click()
        assert page.evaluate("voxelModel().poseLibrary[0].name") == "Reach"
        page.evaluate("undoVoxelModeEdit()")
        assert dist(page.evaluate("ikTestState().tip"), before["tip"]) < 0.001
        page.evaluate("redoVoxelModeEdit()")
        assert dist(page.evaluate("ikTestState().tip"), after["tip"]) < 0.001
        page.locator("#voxel-ik-y").fill("95")
        page.locator("#voxel-ik-apply").click()
        clamped = page.evaluate("ikTestState()")
        assert abs(dist(clamped["root"],clamped["tip"])-9) < 0.001
        assert "outside reach" in page.locator("#voxel-ik-status").inner_text()
        page.evaluate("""() => {voxelModePartById("part-lower").locked = true; renderVoxelModePartControls();}""")
        assert page.locator("#voxel-ik-apply").is_disabled()
        assert "Unlock" in page.locator("#voxel-ik-status").inner_text()
        sample = json.loads(subprocess.check_output(["node", "-e", "process.stdout.write(JSON.stringify(require('./test/fixtures/voxel-ik-character.cjs').character()))"], cwd=ROOT.parent, text=True))
        page.evaluate("""sample => {
          state.voxelModel = normalizeVoxelModel(sample);
          Object.assign(voxelModel(),{cameraYaw:0,cameraPitch:0,cameraPreset:-1,cameraZoom:1,cameraPanX:0,cameraPanY:0,projection:"orthographic",turntable:false});
          voxelModeCubeMap = null;
          invalidateVoxelModePreviewBlocks();
          renderVoxelMode();
        }""", sample)
        page.locator("#voxel-pose-activate").click()
        page.locator("#voxel-pose-grab-axis").select_option("y")
        coords = page.evaluate("""() => {
          const root = voxelModeBoneByPartId("root");
          const head = voxelModeBoneJoint(root.headJointId).position;
          const tail = voxelModeBoneJoint(root.tailJointId).position;
          const mid = {x:(head.x+tail.x)/2,y:(head.y+tail.y)/2,z:(head.z+tail.z)/2};
          const start = voxelModeProjectedWorldPoint(mid);
          const end = voxelModeProjectedWorldPoint({...mid,y:mid.y+3});
          const rect = voxelModePreviewCanvas.getBoundingClientRect();
          const screen = p => [rect.left+p.x*rect.width/voxelModePreviewCanvas.width,rect.top+p.y*rect.height/voxelModePreviewCanvas.height];
          return {start:screen(start),end:screen(end)};
        }""")
        page.mouse.move(*coords["start"])
        page.mouse.down()
        page.mouse.move(*coords["end"], steps=6)
        page.mouse.up()
        posed = page.evaluate("""() => {
          const root=voxelModeBoneByPartId("root");
          const joint=voxelModeBoneJoint(root.headJointId);
          return {root:voxelModeBoneTransformPoint(joint.position,root.id,true),rest:joint.position,
            feet:voxelModel().armature.ikChains.map(chain=>{
              const bone=voxelModeBoneById(chain.endBoneId);
              return {tip:voxelModeBoneTransformPoint(voxelModeBoneJoint(bone.tailJointId).position,bone.id,true),target:chain.target};
            })};
        }""")
        assert abs(posed["root"]["y"]-posed["rest"]["y"]-3) < 0.1, posed
        for foot in posed["feet"]:
            assert dist(list(foot["tip"].values()),list(foot["target"].values())) < 0.01, foot
        assert not errors, errors
        print("PASS voxel IK controls, endpoint, lengths, pose saving, undo, redo, reach and locks")
    finally:
        browser.close()
