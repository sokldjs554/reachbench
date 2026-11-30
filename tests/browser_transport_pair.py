"""Click the live UI; compare its downloaded episodes with the archived evaluation."""
import argparse
import json
from pathlib import Path
from playwright.sync_api import sync_playwright

parser = argparse.ArgumentParser()
parser.add_argument('--url', default='http://localhost:8294/')
parser.add_argument('--ignore-https-errors', action='store_true')
parser.add_argument('--screens', type=Path)
args = parser.parse_args()
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path='/usr/bin/chromium',
                                 args=['--no-sandbox', '--enable-unsafe-swiftshader'])
    for width, condition in [(1280,None),(390,'slick'),(1024,'x42')]:
        page=browser.new_page(viewport={'width':width,'height':850},ignore_https_errors=args.ignore_https_errors)
        errors=[]
        page.on('pageerror', lambda error: errors.append(str(error)))
        page.goto(args.url+'transport.html',wait_until='domcontentloaded')
        page.get_by_role('link',name='같은 장면에서 복구 비교').click()
        if condition:
            page.locator('#condition').select_option(condition)
        page.get_by_role('button',name='두 실행 시작').click(timeout=90000)
        page.wait_for_function("document.querySelector('#status').innerText.startsWith('비교 완료')",timeout=300000)
        assert not errors,errors
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
        with page.expect_download() as info:
            page.locator('#download').click()
        payload=json.loads(Path(info.value.path()).read_text())
        assert all(payload['proof'].values())
        for i,run in enumerate(payload['runs']):
            ref=Path('docs/transport-pairs/eval')/f"single-{run['seed']}-{run['scenario']}-{i}.json"
            assert run==json.loads(ref.read_text()),ref
        print(width,payload['scenario'],page.locator('#status').inner_text(),page.locator('#audit').inner_text(),flush=True)
        if args.screens:
            args.screens.mkdir(parents=True,exist_ok=True)
            page.screenshot(path=str(args.screens/f'pair-{width}.png'),full_page=True)
        page.close()
