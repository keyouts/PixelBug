from pathlib import Path
import os
import re
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent / 'src'
html = (ROOT / 'index.html').read_text(encoding='utf8')
scripts = re.findall(r'<script src="([^\"]+)"\s*></script>', html)
markup = re.sub(r'<script src="[^\"]+"\s*></script>', '', html)
markup = re.sub(r'<meta[^>]*http-equiv="Content-Security-Policy"[^>]*>', '', markup)

with sync_playwright() as playwright:
    browser = playwright.chromium.launch(headless=True, executable_path=os.environ.get('CHROMIUM_EXECUTABLE') or None, args=['--no-sandbox', '--disable-dev-shm-usage'])
    try:
        page = browser.new_page(viewport={'width': 1400, 'height': 900})
        errors = []
        page.on('pageerror', lambda error: errors.append(str(error)))
        page.set_content(markup, wait_until='domcontentloaded')
        page.evaluate('''() => {
          const data = new Map([['pixel-bug-layout', JSON.stringify({left:['pixelizer'],right:['project-actions','project-actions','unknown','x"]']})]]);
          Object.defineProperty(window, 'localStorage', {configurable:true,value:{getItem:k=>data.get(k)||null,setItem:(k,v)=>data.set(k,String(v)),removeItem:k=>data.delete(k)}});
          window.pixelBug = {getSessionRecovery:async()=>null};
        }''')
        for script in scripts:
            page.add_script_tag(content=(ROOT / script.removeprefix('./')).read_text(encoding='utf8'))
        page.wait_for_timeout(200)
        assert not errors, errors
        assert page.evaluate('document.querySelector("[data-dock-id=project-actions]").parentElement.dataset.zone') == 'right'
        assert page.locator('[data-dock-id=project-actions]').count() == 1
        print('PASS bounded saved layout restores cross-sidebar placement')
        page.evaluate('document.querySelector("#rearrange-btn").click()')
        move = page.get_by_role('button', name='Move Project', exact=True)
        assert move.count() == 1
        move.focus()
        page.keyboard.press('ArrowLeft')
        assert page.evaluate('document.querySelector("[data-dock-id=project-actions]").parentElement.dataset.zone') == 'left'
        assert move.evaluate('(button) => button === document.activeElement')
        assert 'project-actions' in page.evaluate('JSON.parse(localStorage.getItem("pixel-bug-layout")).left')
        page.keyboard.press('ArrowUp')
        assert move.evaluate('(button) => button === document.activeElement')
        assert 'position' in page.locator('#status').inner_text()
        print('PASS keyboard movement, focus, status and persistence')
        page.evaluate('document.querySelector("#rearrange-btn").click()')
        assert page.evaluate('Array.from(document.querySelectorAll(".dock-move-control")).every(button=>button.hidden)')
        page.evaluate('''() => {
          const tab=document.createElement('div');tab.id='example-tab';tab.setAttribute('role','tab');document.body.append(tab);
          const slider=document.createElement('div');slider.id='sample-level';slider.setAttribute('role','slider');document.body.append(slider);
        }''')
        page.wait_for_timeout(50)
        assert page.locator('#example-tab').get_attribute('aria-label') == 'example tab'
        assert page.locator('#sample-level').get_attribute('aria-label') == 'sample level'
        assert not errors, errors
        print('PASS move controls hidden outside arrangement and dynamic role labels')
        print('DOCK LAYOUT CHECKS: 3/3 passed')
    finally:
        browser.close()
