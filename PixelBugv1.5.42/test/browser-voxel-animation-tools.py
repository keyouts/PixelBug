from pathlib import Path
import os
import re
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
        page.evaluate("""() => {
          state.voxelModel = normalizeVoxelModel({width:16,height:16,depth:8,
            parts:[{id:"root",name:"Root",rigBone:true,rigHead:{x:8,y:3,z:4},pivot:{x:8,y:9,z:4}}],
            cubes:Array.from({length:7},(_,i)=>({x:8,y:3+i,z:4,color:"#cc3344",partId:"root"}))});
          const model=voxelModel();
          const poses=x=>({root:{translation:{x,y:0,z:0},rotation:{x:0,y:0,z:0},scale:{x:1,y:1,z:1}}});
          model.animationFrames=[0,4,8].map((x,index)=>({index,duration:120,cubes:structuredClone(model.cubes),poses:poses(x)}));
          model.animationAutoCapture=false;
          model.animationInterpolation="linear";
          model.animationLoopMode="loop";
          voxelModeCubeMap=null;
          invalidateVoxelModePreviewBlocks();
          jumpVoxelModeAnimationFrame(0);
        }""")
        page.locator('[data-voxel-workspace-open="animation"]').first.click()
        page.locator("#voxel-breakdown-insert").click()
        assert page.evaluate("voxelModeAnimationFrames().map(f=>f.duration)") == [60,60,120,120]
        assert page.evaluate("voxelModeAnimationFrames()[1].poses.root.translation.x") == 2
        assert page.evaluate("voxelModeAnimationActiveIndex()") == 1
        page.evaluate("undoVoxelModeEdit()")
        assert page.evaluate("voxelModeAnimationFrames().length") == 3
        page.evaluate("redoVoxelModeEdit()")
        assert page.evaluate("voxelModeAnimationFrames().length") == 4
        assert page.evaluate("voxelModeAnimationActiveIndex()") == 1
        key=page.locator("#voxel-animation-dopesheet [data-frame-index='1']")
        page.wait_for_function("""() => document.querySelector("#voxel-animation-dopesheet [data-frame-index='1']")?.dataset.duration === "60" """)
        page.wait_for_timeout(100)
        key.scroll_into_view_if_needed()
        box=key.bounding_box()
        page.mouse.move(box["x"]+box["width"]/2,box["y"]+box["height"]/2)
        page.mouse.down()
        page.mouse.move(box["x"]+box["width"]/2+8,box["y"]+box["height"]/2,steps=5)
        page.mouse.up()
        assert page.evaluate("voxelModeAnimationFrames().map(f=>f.duration)") == [70,50,120,120]
        key.focus()
        key.press("Alt+ArrowLeft")
        assert page.evaluate("voxelModeAnimationFrames().map(f=>f.duration)") == [60,60,120,120]
        page.locator("#voxel-mode-zoom").evaluate("el=>{el.value=35;el.dispatchEvent(new Event('input',{bubbles:true}));}")
        page.locator("#voxel-motion-trail-toggle").check()
        page.locator("#voxel-motion-trail-bone").select_option("bone-root")
        assert "Root · 4 keys" in page.locator("#voxel-motion-trail-status").text_content()
        points=page.evaluate("""() => {
          const ctx=voxelModePreviewCtx, arc=ctx.arc;
          let count=0;
          ctx.arc=function(...args){if(args[2]===4.5||args[2]===10)count++;return arc.apply(this,args);};
          try { drawVoxelModePreview(); } finally {ctx.arc=arc;}
          return count;
        }""")
        assert points >= 4, points
        page.locator("#voxel-motion-trail-play").click()
        page.wait_for_timeout(200)
        assert page.locator("#voxel-motion-trail-play").inner_text() == "Stop"
        playing=page.evaluate("""() => {
          const ctx=voxelModePreviewCtx;
          const pixels=ctx.getImageData(0,0,ctx.canvas.width,ctx.canvas.height).data;
          for(let i=0;i<pixels.length;i+=4)if(pixels[i]===255 && pixels[i+1]===57 && pixels[i+2]===132 && pixels[i+3]===255)return true;
          return false;
        }""")
        assert playing, "Pink motion trail missing during playback"
        page.locator("#voxel-motion-trail-play").click()
        page.locator("#voxel-motion-trail-toggle").uncheck()
        timeline=page.locator("#voxel-mode-timeline")
        timeline.focus()
        timeline.press("Home")
        timeline.press("ArrowRight")
        assert page.evaluate("""() => {const el=document.querySelector("#voxel-mode-timeline"), option=document.getElementById(el.getAttribute("aria-activedescendant"));return document.activeElement===el && option?.getAttribute("aria-selected")==="true" && option?.dataset.frameIndex==="1";}""")
        assert not errors, errors
        print("PASS animation breakdown, undo/redo, pointer and keyboard retiming, and motion trail")
    finally:
        browser.close()
