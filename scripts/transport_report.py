"""Validate the paired runs and integration cases, then print a Markdown table."""
import json
from pathlib import Path
from statistics import mean

raw = Path('docs/transport/raw')
def read(mode, seed, condition, enabled):
    return json.loads((raw / f'{mode}-{seed}-{condition}-{int(enabled)}.json').read_text())

def events(row, name):
    return [e for e in row['events'] if e['event'] == name]

def placed(row):
    return row['results']['red'] == 'placed'

print('| 조건 | 감시 끔 낙하 | 켬 낙하 | 끔 / 켬 배치 | 켬 중단 | 켬 재집기 후 배치 | 평균 추가 시간 |')
print('|---|---:|---:|---:|---:|---:|---:|')
for cond in ['normal','friction','force']:
    pairs = [(read('single',s,cond,False),read('single',s,cond,True)) for s in range(701,707)]
    off,on = zip(*pairs)
    for a,b in pairs:
        assert events(a,'refresh') == events(b,'refresh')
        assert len(events(b,'regrasp')) <= 1
    recovered = [r for r in on if events(r,'regrasp')]
    n=len(on)
    drops=lambda rows:sum(bool(r['drops'].get('red')) for r in rows)
    recovery_rate=f'{sum(map(placed,recovered))}/{len(recovered)}' if recovered else '미시도(0건)'
    print(f"| {cond} | {drops(off)}/{n} | {drops(on)}/{n} | {sum(map(placed,off))}/{n} · {sum(map(placed,on))}/{n} | "
          f"{sum(bool(events(r,'stop')) for r in on)}/{n} | {recovery_rate} | "
          f"{mean(b['duration_s']-a['duration_s'] for a,b in pairs):+.2f} s |")
for cond in ['normal','mixed','hidden','wrong','unverified','drop','shift','outside']:
    row=read('multi',41,cond,True)
    r=row['results']
    assert len(r)==3
    if cond=='normal': assert all(v=='placed' for v in r.values())
    if cond=='mixed':
        assert r==dict(red='placed',green='placed',blue='hidden')
        assert [e['color'] for e in events(row,'regrasp')]==['green']
    if cond=='hidden':
        assert r==dict(red='hidden',green='placed',blue='placed')
        assert len(events(row,'revisit'))==1
    if cond in ['wrong','unverified']: assert r['red']=={'wrong':'wrong_tray','unverified':'unverified'}[cond]
    if cond=='drop': assert r['green'] in ['lost','unrecoverable'] and r['blue']=='placed'
    if cond=='shift': assert events(row,'refresh')[0]['shift_mm']>25 and r['red']=='placed'
    if cond=='outside': assert r['red']=='outside_workspace' and len(events(row,'revisit'))==1
    print(cond,r)
