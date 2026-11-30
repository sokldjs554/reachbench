// Regenerate the complete tables; fail on missing episodes or unequal paired inputs.
import {readFileSync,readdirSync} from 'node:fs';
import {conditions, heldOut} from '../dist/pair-conditions.mjs';
import {auditPair} from '../dist/pair-audit.mjs';
const groups={dev:[41,45791],eval:heldOut};
const labels={clean:'정상',slick:'마찰 0.015',moderate:'마찰 0.24',x34:'+X 3.4 N',x38:'+X 3.8 N',x40:'+X 4.0 N',x42:'+X 4.2 N',reverse:'−X 3.8 N',lateral:'+Y 4.2 N',downward:'−Z 4.2 N',combined:'마찰 0.24 · +X 3.4 N'};
function has(r,event){return r.events.some(e=>e.event===event);}
function placed(r){return r.results.red==='placed';}
const total=(rows,predicate)=>rows.filter(predicate).length;
for(const [group,seeds] of Object.entries(groups)){
 const folder=new URL('../docs/transport-pairs/'+group+'/',import.meta.url);
 const n=seeds.length;
 if(readdirSync(folder).filter(f=>f.endsWith('.json')).length!==n*2*Object.keys(conditions).length)throw Error('Unexpected run count: '+group);
 console.log('## '+(group==='dev'?'개발용 탐색':'고정 조건 최종 평가')+'\n');
 console.log('| 조건 | 낙하 끔 → 켬 | 배치 끔 → 켬 | 켬 정지 | 재집기 시도 | 재집기 확인 / 시도 | 재집기 후 배치 / 시도 | 배치 실패→성공 / 성공→실패 | 평균 추가 시간 |');
 console.log('|---|---:|---:|---:|---:|---:|---:|---:|---:|');
 for(const key of Object.keys(conditions)){
  const off=[],on=[];
  for(const seed of seeds){
   const read=flag=>JSON.parse(readFileSync(new URL('single-'+seed+'-pair-'+key+'-'+flag+'.json',folder)));
   const a=read(0),b=read(1),check=auditPair(a,b);
   if(a.seed!==seed||a.input.key!==key||a.input.friction!==conditions[key][0]||JSON.stringify(a.input.force)!==JSON.stringify(conditions[key][1])||!check.settings||!check.exposure||!check.observations||!check.count)throw Error('Pair audit failed '+[seed,key,JSON.stringify(check)]);
   if(has(a,'stop')||has(a,'regrasp')||b.events.filter(e=>e.event==='regrasp').length>1)throw Error('Invalid intervention log');
   off.push(a);on.push(b);
  }
  const attempts=total(on,r=>has(r,'regrasp'));
  const ratio=fn=>total(off,fn)+'/'+n+' → '+total(on,fn)+'/'+n;
  const changed=(from,to)=>on.filter((r,i)=>placed(off[i])===from&&placed(r)===to).length;
  const delta=on.reduce((sum,r,i)=>sum+r.duration_s-off[i].duration_s,0)/n;
  const perAttempt=k=>attempts?k+'/'+attempts:'— (0회)';
  console.log('| '+[labels[key],ratio(r=>r.drops.red),ratio(placed),total(on,r=>has(r,'stop'))+'/'+n,attempts+'/'+n,perAttempt(total(on,r=>has(r,'regrasp_verified'))),perAttempt(total(on,r=>has(r,'regrasp')&&placed(r))),changed(false,true)+' / '+changed(true,false),(delta<0?'':'+')+delta.toFixed(2)+'초'].join(' | ')+' |');
 }
 console.log('');
}
