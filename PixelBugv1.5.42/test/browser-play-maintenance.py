from pathlib import Path
import os,re
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parent.parent
SRC=ROOT/'src'
source=(SRC/'index.html').read_text(encoding='utf8')
scripts=re.findall(r'<script src="([^"]+)"\s*></script>',source)
markup=re.sub(r'<script src="[^"]+"\s*></script>','',source)
markup=re.sub(r'<meta[^>]*http-equiv="Content-Security-Policy"[^>]*>','',markup)

def storage(page,initial):
    page.evaluate('''initial=>{const m=new Map(Object.entries(initial));Object.defineProperty(window,'localStorage',{configurable:true,value:{getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,String(v)),removeItem:k=>m.delete(k)}});window.preferenceRecords=()=>Object.fromEntries([...m].filter(([k])=>k.startsWith('pixelbug.play-preferences.v1:')));window.pixelBug={getSessionRecovery:async()=>null,saveRecovery:async()=>({ok:true}),bindProjectPath:async()=>true};}''',initial)

def editor(browser,initial={}):
    page=browser.new_page(viewport={'width':1440,'height':1000});page.set_default_timeout(12000)
    errors=[];page.on('pageerror',lambda error:errors.append(str(error)))
    page.set_content(markup,wait_until='domcontentloaded');storage(page,initial)
    for css in ['styles.css','styles-workspaces.css']:page.add_style_tag(content=(SRC/css).read_text(encoding='utf8'))
    for script in scripts:page.add_script_tag(content=(SRC/script.removeprefix('./')).read_text(encoding='utf8'))
    return page,errors

def open_example(page,name):
    text=(ROOT/'examples'/name).read_text(encoding='utf8')
    page.evaluate('''text=>{const project=PixelBugProjectGuard.parse(text);createProjectDocument(project,project.name); }''',text)
    if not page.evaluate('playModeScreen'):page.locator('#play-mode-btn').click()
    assert page.evaluate('state.playMode.scenes.length')==2

def run(page):
    page.locator('#play-run-btn').click()
    page.wait_for_function('playRunning && playTick>3')
    assert page.locator('#play-run-btn').inner_text()=='Stop'
    assert page.evaluate('document.activeElement===playCanvas')

with sync_playwright() as pw:
    browser=pw.chromium.launch(headless=True,executable_path=os.environ.get('CHROMIUM_EXECUTABLE') or '/usr/bin/chromium',args=['--no-sandbox','--disable-dev-shm-usage'])
    page,errors=editor(browser)
    open_example(page,'Hybrid-2D-Voxel-Editable-Starter.pxbuild')
    run(page)
    page.keyboard.down('d');page.wait_for_function('state.playMode.activeSceneId==="scene-b"');page.keyboard.up('d')
    assert page.evaluate('state.playMode.nodeEditor.runtime.inventory.includes("courtyard_key")')
    assert 'Voxel 3D' in page.locator('#play-access-scene').inner_text()
    page.keyboard.down('d');page.wait_for_function('state.playMode.activeSceneId==="scene-a"');page.keyboard.up('d')
    assert page.evaluate('state.playMode.nodeEditor.runtime.inventory.includes("courtyard_key")')
    page.locator('#play-run-btn').click();assert not page.evaluate('playRunning')
    assert page.evaluate('state.playMode.activeSceneId')=='scene-a'
    print('PASS bundled editable hybrid: Run, keyboard movement, both transitions, inventory, Stop',flush=True)
    open_example(page,'Crystal-Ridge-Hybrid-Adventure-Pass-3.pxbuild')
    run(page)
    page.keyboard.down('d');page.wait_for_function('state.playMode.nodeEditor.runtime.inventory.includes("crystal_key")');page.keyboard.up('d')
    page.wait_for_function('document.getElementById("play-access-inventory").textContent.includes("crystal_key")')
    page.keyboard.down('d');page.wait_for_function('state.playMode.activeSceneId==="scene-b"',timeout=15000);page.keyboard.up('d')
    assert page.evaluate('state.playMode.nodeEditor.runtime.variables.visited_voxel')=='yes'
    assert page.evaluate('state.playMode.nodeEditor.runtime.inventory.includes("crystal_key")')
    page.locator('#play-run-btn').click()
    print('PASS Crystal Ridge: normal project opening, Run, key, gate, portal, 3D arrival',flush=True)
    controls=page.locator('#play-access-controls');controls.get_by_role('button',name='Controls',exact=True).click()
    panel=controls.get_by_role('dialog',name='Controls',exact=True)
    right=panel.locator('[data-control=right]')
    assert panel.is_visible() and panel.locator('select').count()==2
    page.set_viewport_size({'width':1280,'height':720})
    assert panel.evaluate('(el)=>el.scrollHeight <= el.clientHeight+1')
    right.click();assert right.inner_text()=='Press a key…'
    page.keyboard.press('a');assert 'reserved' in panel.get_by_role('status').inner_text()
    page.keyboard.press('F3');assert 'Choose a letter' in panel.get_by_role('status').inner_text()
    page.keyboard.press('Escape');assert panel.is_visible() and right.inner_text()=='Right arrow / D'
    right.click();page.keyboard.press('Tab');assert right.inner_text()=='Right arrow / D'
    right.focus();page.keyboard.press('Enter');page.keyboard.press('l');assert right.inner_text()=='L'
    panel.locator('[data-control=left]').click();page.keyboard.press('l');assert 'reserved' in panel.get_by_role('status').inner_text()
    page.keyboard.press('Escape');assert panel.locator('[data-control=left]').inner_text()=='Left arrow / A'
    panel.locator('[data-control=jump]').click();page.keyboard.press('Space');assert panel.locator('[data-control=jump]').inner_text()=='Space'
    panel.get_by_role('button',name='Restore defaults',exact=True).click();assert right.inner_text()=='Right arrow / D'
    right.click();page.keyboard.press('l');controls.get_by_label('2D dialogue speed',exact=True).select_option('0');controls.get_by_label('Motion',exact=True).select_option('true')
    page.set_viewport_size({'width':400,'height':600});assert panel.evaluate('(el)=>el.scrollWidth <= el.clientWidth+1')
    page.set_viewport_size({'width':1440,'height':1000})
    print('PASS Controls dialog layout, keyboard capture, conflict handling, cancel and reset',flush=True)
    controls.get_by_role('button',name='Done',exact=True).click()
    records=page.evaluate('preferenceRecords()');assert records
    assert not errors,errors
    page.close()
    page,errors=editor(browser,records)
    open_example(page,'Hybrid-2D-Voxel-Editable-Starter.pxbuild')
    controls=page.locator('#play-access-controls');controls.get_by_role('button',name='Controls',exact=True).click()
    assert controls.locator('[data-control=right]').inner_text()=='L'
    assert controls.get_by_label('2D dialogue speed',exact=True).input_value()=='0'
    assert controls.get_by_label('Motion',exact=True).input_value()=='true'
    controls.get_by_role('button',name='Done',exact=True).click()
    run(page);x=page.evaluate('playActor.x');page.keyboard.down('l');page.wait_for_function('playActor.x>'+str(x+12));page.keyboard.up('l')
    assert 'L' in page.locator('#play-canvas-help').inner_text()
    page.locator('#play-run-btn').click();assert not errors,errors
    print('PASS editor preference persistence across fresh renderer and remapped input',flush=True)
    page.close()
    for name in ['Hybrid-2D-Voxel-Browser-Demo.html','voxel-poses-demo.html','voxel-hybrid-demo.html','voxel-phases-demo.html','Crystal-Ridge-Hybrid-Adventure-Pass-3.html']:
        html=(ROOT/'examples'/name).read_text(encoding='utf8');page=browser.new_page(viewport={"width":1280,"height":1400});page.set_default_timeout(8000);errors=[];page.on('pageerror',lambda error:errors.append(str(error)));storage(page,{})
        page.set_content(html,wait_until='load');page.get_by_role('button',name='Controls',exact=True).click();page.locator('[data-control=right]').click();page.keyboard.press('l');page.get_by_label('2D dialogue speed',exact=True).select_option('0');page.get_by_label('Motion',exact=True).select_option('true')
        records=page.evaluate('preferenceRecords()');assert records and not errors,errors
        page.close();page=browser.new_page(viewport={"width":1280,"height":1400});page.set_default_timeout(8000);errors=[];page.on('pageerror',lambda error:errors.append(str(error)));storage(page,records);page.set_content(html,wait_until='load');page.get_by_role('button',name='Controls',exact=True).click()
        assert page.locator('[data-control=right]').inner_text()=='L';assert page.get_by_label('2D dialogue speed',exact=True).input_value()=='0';assert page.get_by_label('Motion',exact=True).input_value()=='true'
        page.get_by_role('button',name='Done',exact=True).click()
        if page.locator('#runtime').count():
            page.wait_for_function('() => childReady');child=page.frames[1];assert child.evaluate('preferences.bindings.right')=='KeyL'
            if name.startswith('Hybrid-2D'):
                child.locator('#game').focus();page.keyboard.down('l');page.wait_for_function('() => currentSceneId==="scene-b"');page.keyboard.up('l');page.wait_for_function('() => childReady');assert page.frames[1].evaluate('preferences.bindings.right')=='KeyL'
        assert not errors,errors;page.close();print('PASS bundled export reload:',name,flush=True)
    browser.close()
