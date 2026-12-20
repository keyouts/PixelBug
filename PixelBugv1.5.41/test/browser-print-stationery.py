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
        page.evaluate("""() => {
          window.savedPrintFiles=[];
          window.pixelBug.saveFile=async data=>{window.savedPrintFiles.push(data);return {ok:true};};
          setPixelDirect(3,3,"#ff0000"); setPixelDirect(4,3,"#ff0000"); setPixelDirect(3,4,"#ff0000");
          invalidateArtworkCaches();
          document.querySelector("#print-mode-btn").click();
          document.querySelector("#print-dpi").value="100";
          document.querySelector("#print-width").value="1";
          document.querySelector("#print-bleed").value="0.1";
        }""")
        def set_mode(mode):
            page.locator("#print-repeat").select_option(mode)
            page.wait_for_timeout(120)
            assert not errors, errors[:5]
            assert page.locator("#export-print-btn").is_enabled(), page.locator("#print-info").inner_text()
        set_mode("tile")
        page.locator("#print-pattern-cols").fill("4")
        page.locator("#print-pattern-cols").press("Tab")
        page.locator("#print-pattern-rows").fill("2")
        page.locator("#print-pattern-rows").press("Tab")
        for style in ["straight", "half-drop", "brick", "mirror"]:
            page.locator("#print-pattern-style").select_option(style)
            page.wait_for_timeout(100)
            assert page.evaluate("[largePrintPreviewCache.width,largePrintPreviewCache.height]") == [420,220]
            assert page.evaluate("printSettings().patternStyle") == style
        print("PASS all four pattern layouts render at selected dimensions")
        set_mode("washi")
        assert page.locator('#print-pattern-style option[value="half-drop"]').is_disabled()
        assert not page.locator("#print-pattern-cols").is_visible()
        print("PASS washi controls hide unsupported repeat layouts")
        for mode, size in [("bookmark",[120,320]),("topper",[220,220]),("stationery",[340,340])]:
            set_mode(mode)
            assert page.evaluate("[largePrintPreviewCache.width,largePrintPreviewCache.height]") == size
            page.evaluate("exportPrintPNG()")
            assert page.evaluate("savedPrintFiles.at(-1).defaultPath") == f"pixel-bug-{mode}.png"
            assert page.evaluate("savedPrintFiles.at(-1).data.startsWith('iVBOR')")
        print("PASS three stationery presets export real PNGs through the save boundary")
        set_mode("sticker")
        page.locator("#print-sticker-cutline").select_option("contour")
        page.wait_for_timeout(100)
        result=page.evaluate("""() => {
          const settings=printSettings(), l=PixelBugPrintContours.layout(compositedFrameCanvas(),settings);
          const svg=makeCutlineSVG(settings);
          return {paths:l.paths.length,stamps:l.placements.length,closed:(svg.match(/ Z/g)||[]).length,width:l.width,viewBox:svg.includes(`viewBox="0 0 ${l.width} ${l.height}"`),hasPreview:!!largePrintPreviewDocument.cutline};
        }""")
        assert result["paths"]>0 and result["closed"]==result["paths"]*result["stamps"] and result["hasPreview"] and result["viewBox"],result
        page.evaluate("exportCutlineSVG()")
        assert page.evaluate("savedPrintFiles.at(-1).encoding") == "utf8"
        page.locator("#print-page-size").select_option("letter")
        page.wait_for_timeout(150)
        assert page.evaluate("makeCutlineSVG(printSettings()).includes('viewBox=\"0 0 850 1100\"')")
        assert page.evaluate("[largePrintPreviewDocument.cutline.width,largePrintPreviewDocument.cutline.height]") == [850,1100]
        print("PASS sticker contour, sheet placement and SVG save agree")
        page.locator("#print-sticker-cutline").select_option("rectangle")
        page.wait_for_timeout(100)
        assert page.evaluate("PixelBugPrintContours.layout(compositedFrameCanvas(),printSettings()).paths[0].length") == 4
        print("PASS rectangle cutline remains available")
        page.locator("#print-page-size").select_option("none")
        page.locator("#print-width").fill("60")
        page.locator("#print-width").press("Tab")
        page.wait_for_timeout(100)
        assert page.locator("#export-print-btn").is_disabled()
        assert "limit" in page.locator("#print-info").inner_text()
        page.locator("#print-width").fill("1")
        page.locator("#print-width").press("Tab")
        page.wait_for_timeout(100)
        assert page.locator("#export-print-btn").is_enabled()
        print("PASS oversized canvas is rejected and corrected settings recover")
        page.locator("#open-print-preview-btn").click()
        assert page.locator("#print-preview-overlay").is_visible()
        assert not errors, errors[:5]
        print("PASS large preview opens after recovery")
        page.evaluate("closeLargePrintPreview(); addFrame(false); setPixelDirect(10,10,'#0000ff'); invalidateArtworkCaches();")
        set_mode("sticker")
        page.locator("#print-sticker-cols").fill("2")
        page.locator("#print-sticker-rows").fill("1")
        page.locator("#print-sticker-frames").fill("1,2")
        page.locator("#print-sticker-frames").press("Tab")
        page.locator("#print-sticker-cutline").select_option("contour")
        page.locator("#print-sticker-finish").select_option("kiss")
        page.wait_for_timeout(150)
        result=page.evaluate("""() => {
          const s=printSettings(), runtime=printSources(s), l=PixelBugPrintContours.layout(compositedFrameCanvas(),runtime), out=makePrintCanvas({...s,showCutline:false},false), pixels=out.getContext('2d').getImageData(0,0,out.width,out.height).data;
          let red=0,blue=0; for(let i=0;i<pixels.length;i+=4){if(pixels[i]>200&&pixels[i+1]<50&&pixels[i+2]<50)red++;if(pixels[i]<50&&pixels[i+1]<50&&pixels[i+2]>200)blue++;}
          return {red,blue,shape:l.placements.map(p=>p.paths),size:[out.width,out.height],layout:[l.width,l.height],svg:makeCutlineSVG(s)};
        }""")
        assert result['red']>0 and result['blue']>0,result
        assert result['shape'][0]!=result['shape'][1] and result['size']==result['layout'],result
        assert 'id="backing"' in result['svg'] and 'id="contours"' in result['svg']
        page.evaluate("exportCutlineSVG()")
        print("PASS mixed artwork, distinct contours and kiss-cut backing agree with PNG")
        page.locator("#print-sticker-frames").fill("9999")
        page.locator("#print-sticker-frames").press("Tab")
        page.wait_for_timeout(150)
        assert page.locator("#export-print-btn").is_disabled() and "frame numbers" in page.locator("#print-info").inner_text()
        page.locator("#print-sticker-frames").fill("1,2")
        page.locator("#print-sticker-frames").press("Tab")
        page.wait_for_timeout(100)
        assert page.locator("#export-print-btn").is_enabled()
        print("PASS invalid frame references reject and recover")
        set_mode("tray")
        assert page.evaluate("[largePrintPreviewCache.width,largePrintPreviewCache.height]")==[320,320]
        svg=page.evaluate("makeCutlineSVG(printSettings())")
        assert 'id="cut"' in svg and 'id="fold"' in svg and 'viewBox="0 0 320 320"' in svg
        page.evaluate("exportPrintPNG();")
        page.evaluate("exportCutlineSVG();")
        assert page.evaluate("savedPrintFiles.at(-1).defaultPath") == "pixel-bug-tray-dieline.svg"
        page.locator("#print-page-size").select_option("letter")
        page.wait_for_timeout(100)
        assert page.evaluate("makeCutlineSVG(printSettings()).includes('viewBox=\"0 0 850 1100\"')")
        page.locator("#print-page-size").select_option("none")
        print("PASS tray dieline cut, fold, slits and physical export")
        set_mode("mini-wallpaper")
        assert page.evaluate("[largePrintPreviewCache.width,largePrintPreviewCache.height]")==[400,300]
        page.locator("#print-mini-scale").select_option("24")
        page.wait_for_timeout(100)
        assert page.evaluate("[largePrintPreviewCache.width,largePrintPreviewCache.height]")==[200,150]
        set_mode("mini-rug")
        page.evaluate("exportPrintPNG()")
        assert page.evaluate("savedPrintFiles.at(-1).defaultPath") == "pixel-bug-mini-rug.png"
        print("PASS miniature wallpaper and rug scale and export")
        page.locator("#print-collection-name").fill("<b>Mini Rug</b>")
        page.locator("#print-collection-save").click()
        assert page.locator("#print-collection-select option").last.inner_text()=="<b>Mini Rug</b>"
        set_mode("tile")
        page.locator("#print-collection-load").click()
        page.wait_for_timeout(150)
        assert page.evaluate("printSettings().mode")=="mini-rug" and page.evaluate("printSettings().miniScale")=="24"
        page.locator("#print-collection-delete").click()
        assert page.locator("#print-collection-load").is_disabled()
        print("PASS named product settings save, restore and remove as text")
        page.locator("#open-print-preview-btn").click()
        artwork=page.locator('[data-layer-id="artwork"][data-layer-action="select"]')
        artwork.focus();artwork.press("Enter")
        assert page.evaluate("document.activeElement.dataset.layerId") == "artwork"
        page.locator("#large-print-preview").focus()
        x=page.evaluate("printLayerState.artwork.x")
        page.locator("#large-print-preview").press("Shift+ArrowRight")
        assert page.evaluate("printLayerState.artwork.x")==x+10
        page.evaluate("undoPrintLayerEdit()")
        assert page.evaluate("printLayerState.artwork.x")==x
        print("PASS layer focus restoration and keyboard interaction")
        page.evaluate("Object.assign(printLayerState.artwork, {rotation:35,scale:0.6,x:12,y:9})")
        page.locator('[data-align-edge="right"]').click()
        error = page.evaluate("""() => {
          const doc = largePrintPreviewDocument;
          const corners = PrintWorkspace.corners(doc.layers.artwork.bounds, printLayerState.artwork);
          return Math.max(...corners.map(point => point.x)) - doc.width;
        }""")
        assert abs(error) < 1e-7
        aligned = page.evaluate("printLayerState.artwork.x")
        page.locator("#print-layer-undo").click()
        assert page.evaluate("printLayerState.artwork.x") == 12
        page.locator("#print-layer-redo").click()
        assert page.evaluate("printLayerState.artwork.x") == aligned
        assert page.evaluate("printLayerState.artwork.y") == 9
        print("PASS rotated layer edge alignment with undo and redo")
        page.evaluate("""() => { const s=printLayerState.artwork;s.x=0;s.y=0;s.rotation=0;s.scale=1;s.visible=true;s.opacity=1;schedulePrintPreview(); }""")
        page.wait_for_timeout(100)
        canvas=page.locator("#large-print-preview")
        canvas.scroll_into_view_if_needed()
        rect=canvas.bounding_box()
        px,py=rect["x"]+rect["width"]/2,rect["y"]+rect["height"]/2
        page.mouse.move(px,py);page.mouse.down();page.mouse.move(px+25,py+10,steps=5);page.mouse.up()
        assert page.evaluate("printLayerState.artwork.x")>0
        page.evaluate("undoPrintLayerEdit()")
        page.wait_for_timeout(100)
        assert page.evaluate("printLayerState.artwork.x")==0
        print("PASS pointer movement and undo through extracted controller")
        page.evaluate("closeLargePrintPreview()")
        set_mode("tray")
        result=page.evaluate("""async()=>{ printLayerState.artwork.x=2; try{await exportCutlineSVG();return false;}catch(e){return e.message.includes('Reset the artwork');}finally{printLayerState.artwork.x=0;} }""")
        assert result
        result=page.evaluate("""async()=>{try{await PixelBugPrintTemplate.load({name:'bad.png',size:33*1024*1024},{});return false;}catch(e){return e instanceof RangeError;}}""")
        assert result
        assert not errors, errors[:5]
        print("PASS cutline alignment and template import bounds")
        result=page.evaluate("""async()=>{
          const canvas=document.createElement('canvas');canvas.width=16;canvas.height=12;canvas.getContext('2d').fillRect(0,0,16,12);
          const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
          await loadPrintTemplate(new File([blob],'sample.png',{type:'image/png'}));
          const result=printTemplateImage?.naturalWidth===16&&printTemplateImage?.naturalHeight===12;
          clearPrintTemplate();return result;
        }""")
        assert result
        assert not errors, errors[:5]
        print("PASS real PNG template import and cleanup")
        print("PRINT BROWSER CHECKS: 17/17 passed")
    finally:
        browser.close()
