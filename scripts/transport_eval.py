"""Exercise the live WASM controller using a real WebGL browser and save raw observations."""
import argparse,json
from pathlib import Path
from playwright.sync_api import sync_playwright
p=argparse.ArgumentParser()
p.add_argument('--url',default='http://localhost:8294/transport.html')
p.add_argument('--seeds',type=int,nargs='+',required=True)
p.add_argument('--conditions',nargs='+',default=['normal','friction','force','drop'])
p.add_argument('--output',type=Path,required=True)
p.add_argument('--multi',action='store_true')
p.add_argument('--chromium',default='/usr/bin/chromium')
p.add_argument('--ignore-https-errors',action='store_true')
args=p.parse_args()
args.output.mkdir(parents=True,exist_ok=True)
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=args.chromium,args=['--no-sandbox','--enable-unsafe-swiftshader'])
 page=b.new_page(viewport={'width':680,'height':480},ignore_https_errors=args.ignore_https_errors)
 page.on('pageerror',lambda e:print(e,flush=True))
 page.goto(args.url+'?test');page.wait_for_function('window.transportCell',timeout=90000)
 for seed in args.seeds:
  for cond in args.conditions:
   for on in ([True] if args.multi else [False,True]):
    r=page.evaluate('([s,c,monitor,single])=>transportCell.run(s,c,{monitor,single,fast:true})',[seed,cond,on,not args.multi])
    name=f'{"multi" if args.multi else "single"}-{seed}-{cond}-{int(on)}'
    print(name,r['results'],[(e['event'],e['t']) for e in r['events'] if e['event'] in ('stop','regrasp','lost','slip_suspected')],flush=True)
    (args.output/(name+'.json')).write_text(json.dumps(r,ensure_ascii=False,indent=1))
