"""Follow the public entry button and let the live animation finish at both widths."""
import argparse
from pathlib import Path
from playwright.sync_api import sync_playwright

parser = argparse.ArgumentParser()
parser.add_argument('--url',default='http://localhost:8294/')
parser.add_argument('--screens',type=Path)
parser.add_argument('--ignore-https-errors',action='store_true')
args=parser.parse_args()
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox','--enable-unsafe-swiftshader'])
    for width in [1280,390]:
        page=browser.new_page(viewport={'width':width,'height':850},ignore_https_errors=args.ignore_https_errors)
        errors=[]
        page.on('pageerror',lambda error:errors.append(str(error)))
        page.goto(args.url,wait_until='domcontentloaded')
        page.get_by_role('link',name='운반 중 복구 · 라이브 분류 실행').click()
        page.get_by_text('라이브 물리 계산 중',exact=True).wait_for(timeout=90000)
        page.wait_for_function("document.querySelector('#log').innerText.includes('받침대에서 다시 집기')",timeout=240000)
        if args.screens:
            args.screens.mkdir(parents=True,exist_ok=True)
            page.screenshot(path=str(args.screens/f'transport-{width}.png'))
        page.wait_for_function("document.querySelector('#status').textContent.includes('파랑 · 보류')",timeout=180000)
        assert page.locator('#red').inner_text()=='배치 확인 완료'
        assert page.locator('#green').inner_text()=='배치 확인 완료'
        assert page.locator('#blue').inner_text()=='보류 · 계속 가려짐'
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
        assert not errors,errors
        print(width,page.url,page.locator('#status').inner_text(),flush=True)
        page.close()
