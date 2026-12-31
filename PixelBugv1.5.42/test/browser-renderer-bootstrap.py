from pathlib import Path
import os
import re
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent / "src"
html = (ROOT / "index.html").read_text(encoding="utf8")
scripts = re.findall(r'<script src="([^"]+)"\s*></script>', html)
markup = re.sub(r'<script src="[^"]+"\s*></script>', "", html)
markup = re.sub(r'<meta[^>]*http-equiv="Content-Security-Policy"[^>]*>', "", markup)
assert len(scripts) > 60

with sync_playwright() as playwright:
    browser = playwright.chromium.launch(headless=True, executable_path=os.environ.get("CHROMIUM_EXECUTABLE") or None,
                                         args=["--no-sandbox", "--disable-dev-shm-usage"])
    try:
        page = browser.new_page(viewport={"width": 1300, "height": 900})
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.set_content(markup, wait_until="domcontentloaded")
        page.evaluate("""() => {
          const data = new Map();
          Object.defineProperty(window, 'localStorage', {configurable:true, value: {
            getItem:k=>data.get(k)||null,
            setItem:(k,v)=>data.set(k,String(v)),
            removeItem:k=>data.delete(k)
          }});
          window.pixelBug = {getSessionRecovery:async()=>null,saveRecovery:async()=>true};
        }""")
        for script in scripts:
            source = (ROOT / script.removeprefix("./")).read_text(encoding="utf8")
            page.add_script_tag(content=source)
        page.wait_for_timeout(250)
        assert not errors, errors[:5]
        assert page.locator("#status").inner_text() == "Ready."
        assert page.evaluate("typeof window.PixelBugVoxelModelSchema") == "object"
        print(f"PASS renderer startup with {len(scripts)} ordered modules")
        page.evaluate('document.querySelector("#open-voxel-btn").click()')
        assert page.evaluate('document.querySelector("#voxel-overlay").hidden') is False
        assert not errors, errors[:5]
        print("PASS voxel mode after extracted schema load")
        exports = page.evaluate("""() => {
          voxelModeSetCube(0, 0, 0, "#ff0000", "matte");
          voxelModeSetCube(1, 0, 0, "#ff0000", "matte");
          const obj = buildVoxelModeOBJ();
          const glb = buildVoxelModeGLB();
          const stl = buildVoxelModeSTL();
          const vox = buildVoxelModeVOX();
          return { quads: obj.quadCount, triangles: stl.triangleCount,
            glb: new DataView(glb.bytes.buffer).getUint32(0, true),
            vox: new TextDecoder().decode(vox.slice(0, 4)) };
        }""")
        assert exports == {"quads": 6, "triangles": 12, "glb": 0x46546c67, "vox": "VOX "}, exports
        assert not errors, errors[:5]
        print("PASS voxel mesh export wiring")
        page.evaluate('document.querySelector("#close-voxel-btn").click()')
        page.evaluate('document.querySelector("#play-mode-btn").click()')
        assert not errors, errors[:5]
        print("PASS switch back to Play Mode without initialization errors")
        page.evaluate('document.querySelector("#play-scene-add-btn").click()')
        order = "state.playMode.scenes.map(scene => scene.id)"
        initial = page.evaluate(order)
        assert len(initial) == 2
        page.evaluate("""() => {
          const field = document.querySelector("#play-scene-name");
          field.value = "<b>Second</b>";
          field.dispatchEvent(new Event("change"));
          document.querySelector("#play-scene-earlier").click();
        }""")
        assert page.evaluate(order) == initial[::-1]
        assert page.locator("#play-scene-select").input_value() == initial[1]
        assert page.locator("#play-scene-earlier").is_disabled()
        status = page.locator("#play-scene-order-status")
        assert status.text_content() == "<b>Second</b> moved to position 1 of 2."
        assert status.locator("b").count() == 0
        page.evaluate('document.querySelector("#undo-btn").click()')
        assert page.evaluate(order) == initial
        page.evaluate('document.querySelector("#redo-btn").click()')
        assert page.evaluate(order) == initial[::-1]
        page.evaluate('document.querySelector("#play-scene-later").click()')
        assert page.evaluate(order) == initial
        assert not errors, errors[:5]
        print("PASS scene ordering, active identity, announcements and history")
        page.evaluate('document.querySelector("#play-mode-btn").click()')
        page.evaluate('document.querySelector("#document-new-tab-btn").click()')
        assert page.locator("#document-tabs .document-tab-main").count() == 2
        assert len(page.evaluate(order)) == 1
        active = page.locator("#document-tabs .document-tab-main[aria-pressed='true']")
        active.focus()
        active.press("ArrowLeft")
        assert page.evaluate("""() => document.activeElement.matches("#document-tabs .document-tab-main[aria-pressed='true']")""")
        assert page.evaluate(order) == initial
        assert page.evaluate("state.playMode.scenes[1].name") == "<b>Second</b>"
        assert not errors, errors[:5]
        print("PASS scene and palette restoration across document tabs")
        print("RENDERER BOOTSTRAP CHECKS: 6/6 passed (in-memory Chromium harness)")
    finally:
        browser.close()
