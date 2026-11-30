import test from 'node:test';import assert from 'node:assert/strict';
import {activityMetrics,activityLastWeek} from '../metrics.mjs';import {databaseSummary,dashboardKeys,pickActivity} from '../dashboard-db.mjs';
const pvCols=['주차','기간','구분','신규','방문수','재방문수','재방문비율','MAU','WAU','DAU','DAU/WAU','DAU/MAU','WAU/MAU','회원수','조회수','YTD 신규','YTD 방문수','YTD 재방문수','YTD 재방문비율','YTD 활성사용자'];
const row=(w,dev,mau,wau,dau,views,ytd)=>[w,'',dev,0,0,0,0,mau,wau,dau,0,0,0,null,views,0,0,0,0,ytd];
const pv=rows=>({weekly:{cols:pvCols,rows}});
test('팜빌 활동성(주차 형식·구분 열)도 닥터빌과 같은 항목으로 계산하고 YTD 활성사용자를 YTD MAU로 표시한다',()=>{
 const s=activityMetrics(pv([row('2026-W41','전체',1432,640,144,6360,6284),row('2026-W42','PC',1,1,1,1,1),row('2026-W42','전체',1421,225,225,1680,6291)]),'2026-10-12');
 assert.deepEqual(s.rows.map(r=>[r.label,r.value,r.previous]),[['DAU',225,144],['WAU',225,640],['MAU',1421,1432],['YTD MAU (연초 누적)',6291,6284],['조회수',1680,6360]]);
});
test('자료가 없는 주는 저장된 마지막 주를 안내한다',()=>{
 const d=pv([row('2026-W41','전체',1,1,1,1,1),row('2026-W42','전체',1,1,1,1,1),row('2026-W43','MO',1,1,1,1,1)]);
 assert.equal(activityLastWeek(d),'2026-10-12');
 const s=activityMetrics(d,'2026-11-23');assert.equal(s.rows.length,0);assert.match(s.note,/저장된 자료는 2026-10-12 주까지 · 통계 사이트에서 갱신 필요/);
});
test('팜빌은 자동 시트(api|activityPv)를 함께 읽고, 선택 주간이 있는 저장본을 고른다',()=>{
 assert.ok(dashboardKeys('2026-11-23').includes('api|activityPv'));
 const old={key:'file|data/pv_activity.enc.json',fetched_at:'2026-10-13',data:pv([row('2026-W42','전체',1421,225,225,1680,6291)])};
 const fresh={key:'api|activityPv',fetched_at:'2026-11-30',data:{activity:pv([row('2026-W47','전체',1500,600,150,6000,7000),row('2026-W48','전체',1510,610,160,6100,7100)])}};
 const map=new Map([old,fresh].map(r=>[r.key,r]));
 assert.equal(pickActivity(['api|activityPv','file|data/pv_activity.enc.json'],map,'2026-11-23').key,'api|activityPv');
 assert.equal(pickActivity(['api|activityPv','file|data/pv_activity.enc.json'],map,'2026-10-12').key,'file|data/pv_activity.enc.json');
 const sum=databaseSummary([old,fresh],'2026-11-23'),pvRows=sum.sections[0].rows.filter(r=>r.platform==='팜빌').map(r=>[r.label,r.value,r.previous]);
 assert.deepEqual(pvRows,[['DAU',160,150],['WAU',610,600],['MAU',1510,1500],['YTD MAU (연초 누적)',7100,7000],['조회수',6100,6000]]);
 const only=databaseSummary([old],'2026-11-23');assert.match(only.sections[0].platform_notes['팜빌'],/2026-10-12 주까지/);
});
