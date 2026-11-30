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
    for width, condition, color in [(1280,None,'all'),(390,'x42','green'),(1024,'x42','blue'),(1024,'x42','red')]:
        page=browser.new_page(viewport={'width':width,'height':850},ignore_https_errors=args.ignore_https_errors)
        errors=[]
        page.on('pageerror', lambda error: errors.append(str(error)))
        page.goto(args.url+'transport.html',wait_until='domcontentloaded')
        page.get_by_role('link',name='같은 장면에서 복구 비교').click()
        assert page.locator('#color').input_value()=='all'
        if color!='all': page.locator('#color').select_option(color)
        if condition:
            page.locator('#condition').select_option(condition)
        page.get_by_role('button',name='비교 시작').click(timeout=90000)
        page.wait_for_function("document.querySelector('#status').innerText.startsWith('비교 완료')",timeout=300000)
        assert not errors,errors
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
        with page.expect_download() as info:
            page.locator('#download').click()
        payload=json.loads(Path(info.value.path()).read_text())
        pairs=payload.get('pairs',[payload])
        assert [p['color'] for p in pairs]==(['red','green','blue'] if color=='all' else [color])
        for pair in pairs:
            assert all(pair['proof'].values())
            selected=pair['color']
            for i,run in enumerate(pair['runs']):
                assert list(run['results'])==[selected]
                assert run['input']['target']==[{'red':.48,'green':.33,'blue':.62}[selected],.24]
                assert run['input']['forceSteps']==(14 if condition=='x42' else 0)
                if condition is None: assert run['results'][selected]=='placed'
                if selected=='red':
                    ref=Path('docs/transport-pairs/eval')/f"single-{run['seed']}-{run['scenario']}-{i}.json"
                    assert run==json.loads(ref.read_text()),ref
        print([(p['color'],[r['results'] for r in p['runs']]) for p in pairs],flush=True)
        print(width,payload['scenario'],page.locator('#status').inner_text(),page.locator('#audit').inner_text(),flush=True)
        if args.screens:
            args.screens.mkdir(parents=True,exist_ok=True)
            page.screenshot(path=str(args.screens/f'pair-{width}-{color}.png'),full_page=True)
        page.close()
