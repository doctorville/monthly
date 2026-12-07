import test from 'node:test';import assert from 'node:assert/strict';
import {weeklyMetricRow,weeklyPackSummary,databaseSummary} from '../dashboard-db.mjs';
const pack={key:'report|dv|2026-11-26T00:47:02.491Z',data:{generatedAt:'2026-11-26T00:47:02.491Z',anchor:'2026-11-22',m:{
 total:{label:'전체 회원 (가입 누적)',kind:'level',unit:'명',src:{w:[['2026-11-09',65490],['2026-11-16',65559]],end:'2026-11-22'}},
 newM:{label:'신규 가입',kind:'sum',unit:'명',src:{w:[['2026-11-09',80],['2026-11-16',69]],end:'2026-11-22'}},
 dau:{label:'DAU (일 평균)',kind:'avg',how:'dau',unit:'명',src:{w:[['2026-11-09',8100.4],['2026-11-16',8287.6]],end:'2026-11-22'}},
 wau:{label:'WAU (주 평균)',kind:'avg',how:'wau',unit:'명',src:{w:[['2026-11-09',9700],['2026-11-16',9781]],end:'2026-11-22'}},
 earn:{label:'포인트 적립',kind:'sum',unit:'P',src:{w:[['2026-11-09',200000000],['2026-11-16',207752300]],end:'2026-11-22'}},
 sem:{label:'세미나 진행',kind:'sum',src:{m:[['2026-09',3]],end:'2026-09-30'}},
 sales:{label:'매출 (실적)',kind:'sum',src:{m:[['2026-10',1]],end:'2026-10-31'}}}}};
test('분석 리포트 지표를 주 단위(금주 vs 전주)로 대시보드와 같은 규칙으로 계산한다',()=>{
 const r=k=>weeklyMetricRow(k,pack.data.m[k],'닥터빌','2026-11-16');
 assert.deepEqual([r('total').value,r('total').previous],[65559,65490]);
 assert.deepEqual([r('newM').value,r('newM').previous],[69,80]);
 assert.deepEqual([r('dau').value,r('dau').previous],[8288,8100]);
 assert.equal(r('wau').value,9781);assert.equal(r('earn').value,207752300);
 const late=weeklyMetricRow('newM',pack.data.m.newM,'닥터빌','2026-11-23');assert.equal(late.value,null);assert.equal(late.note,'선택 주 자료 없음');
});
test('분석 리포트를 우선 쓰고, 없거나 선택 주를 포함하지 않으면 그 플랫폼만 원천 저장본으로 표시한다',()=>{
 const fb=()=>{const s=databaseSummary([],'2026-11-16');s.sections[0].rows=[{platform:'닥터빌',label:'DAU',value:1,group:'활동성'},{platform:'팜빌',label:'DAU',value:154,previous:174,unit:'명'}];s.sections[2].rows=[{platform:'팜빌',label:'적립',value:5}];return s;};
 const s=weeklyPackSummary([pack],'2026-11-16',fb());
 const dv=s.sections[0].rows.filter(r=>r.platform==='닥터빌').map(r=>r.label);
 assert.deepEqual(dv,['전체 회원 (가입 누적)','신규 가입','DAU (일 평균)','WAU (주 평균)']);
 assert.ok(!JSON.stringify(s.sections).includes('세미나 진행')&&!JSON.stringify(s.sections).includes('매출'));
 assert.deepEqual(s.sections[2].rows.filter(r=>r.platform==='닥터빌').map(r=>r.label),['포인트 적립']);
 assert.deepEqual(s.sections[0].rows.filter(r=>r.platform==='팜빌').map(r=>[r.label,r.value]),[['DAU',154]]);
 assert.match(s.sections[0].platform_notes['닥터빌'],/분석 리포트 2026-11-26 00:47 생성본\(자료 2026-11-22까지\) 기준/);
 assert.match(s.sections[0].platform_notes['팜빌'],/분석 리포트 저장본 없음 → 통계 사이트 원천 저장본으로 표시/);
 const later=weeklyPackSummary([pack],'2026-11-23',fb());
 assert.deepEqual(later.sections[0].rows.filter(r=>r.platform==='닥터빌').map(r=>r.value),[1]);
 assert.match(later.sections[0].platform_notes['닥터빌'],/2026-11-22까지\)에 선택 주 자료 없음/);
});
test('분석 리포트가 선택 주 일부(월요일)만 포함하면 값이 더 많은 원천 저장본을 쓴다',()=>{
 const partial={key:'report|dv|2026-12-01T06:30:02Z',data:{generatedAt:'2026-12-01T06:30:02Z',anchor:'2026-11-30',m:{
  total:{label:'전체 회원 (가입 누적)',kind:'level',unit:'명',src:{d:[['2026-11-29',65654],['2026-11-30',65655]],end:'2026-11-30'}},
  mau:{label:'MAU',kind:'level',unit:'명',src:{w:[['2026-11-23',10878]],end:'2026-11-29'}},
  earn:{label:'포인트 적립',kind:'sum',unit:'P',src:{w:[['2026-11-23',225286401]],end:'2026-11-29'}}}}};
 const fb=()=>{const s=databaseSummary([],'2026-11-30');s.sections[0].rows=[{platform:'닥터빌',label:'MAU',value:10991,group:'활동성'},{platform:'닥터빌',label:'DAU',value:8454,group:'활동성'}];s.sections[2].rows=[{platform:'닥터빌',label:'포인트 적립',value:230000000}];return s;};
 const s=weeklyPackSummary([partial],'2026-11-30',fb());
 assert.deepEqual(s.sections[0].rows.filter(r=>r.platform==='닥터빌').map(r=>[r.label,r.value]),[['MAU',10991],['DAU',8454]]);
 assert.equal(s.sections[2].rows[0].value,230000000);
 assert.match(s.sections[0].platform_notes['닥터빌'],/선택 주 일부만 포함/);
 // 원천 저장본에 값이 없으면 일부만 포함한 분석 리포트라도 쓴다(진행 중인 주)
 const empty=databaseSummary([],'2026-11-30');empty.sections[0].rows=[{platform:'닥터빌',label:'MAU',value:null,group:'활동성'}];
 const s2=weeklyPackSummary([partial],'2026-11-30',empty);assert.ok(s2.sections[0].rows.some(r=>r.label==='전체 회원 (가입 누적)'&&r.value===65655));
});
