import test from 'node:test';import assert from 'node:assert/strict';
import {activityTrends} from '../dashboard-db.mjs';import {trendChartSVG,emptyMetrics} from '../metrics.mjs';import {weeklyBody} from '../weekly.mjs';import {weeklyExcelLayout} from '../excel.mjs';
const w=(d,v)=>[d,v];
const pack={key:'report|dv|2026-11-30T00:00:00Z',data:{generatedAt:'2026-11-30T00:00:00Z',anchor:'2026-11-29',m:{
 mau:{label:'MAU',kind:'avg',how:'mau',src:{w:[w('2026-11-09',10500),w('2026-11-16',10773),w('2026-11-23',10878)],end:'2026-11-29'}},
 dau:{label:'DAU (일 평균)',kind:'avg',how:'dau',src:{w:[w('2026-11-09',8100),w('2026-11-16',8287),w('2026-11-23',8349)],end:'2026-11-29'}}}}};
const pvCols=['주차','기간','구분','신규','방문수','재방문수','재방문비율','MAU','WAU','DAU'];
const pvRaw={key:'api|activityPv',fetched_at:'2026-11-30',data:{activity:{weekly:{cols:pvCols,rows:[['2026-W47','','전체',0,0,0,0,1386,587,154],['2026-W48','','전체',0,0,0,0,1310,596,160]]}}}};
test('MAU·DAU 추이는 분석 리포트가 선택 주를 포함하면 그 값을, 아니면 원천 저장본을 쓴다',()=>{
 const t=activityTrends([pack],[pvRaw],'2026-11-23',4);
 assert.deepEqual(t['닥터빌'].weeks,['2026-11-02','2026-11-09','2026-11-16','2026-11-23']);
 assert.deepEqual([t['닥터빌'].mau,t['닥터빌'].dau,t['닥터빌'].source],[[null,10500,10773,10878],[null,8100,8287,8349],'분석 리포트']);
 assert.deepEqual([t['팜빌'].mau.slice(-2),t['팜빌'].dau.slice(-2),t['팜빌'].source],[[1386,1310],[154,160],'원천 저장본']);
 assert.equal(activityTrends([],[],'2026-11-23')['닥터빌'],undefined);
});
test('리포트·Excel에 MAU·DAU 그래프와 추이 표가 들어간다',async()=>{
 const svg=trendChartSVG('MAU 추이',['2026-11-16','2026-11-23'],[10773,10878],'#626EE6');assert.match(svg,/<polyline/);assert.match(svg,/10,878/);assert.match(svg,/11\/23/);
 assert.match(trendChartSVG('DAU',['2026-11-16'],[null],'#000'),/자료 없음/);
 assert.match(svg,/text-anchor="end" font-size="10" fill="#888">0<\/text>/);assert.match(svg,/width="100%"/);
 const {niceStep}=await import('../metrics.mjs');assert.deepEqual([niceStep(2700),niceStep(40),niceStep(0)],[5000,50,1]);
 const metrics=emptyMetrics('2026-11-23');metrics.sections[0].trends=activityTrends([pack],[pvRaw],'2026-11-23',4);
 const html=weeklyBody({week:'2026-11-23',created_at:'2026-11-30',author:'a',members:[],reports:[],metrics});
 const sec=html.slice(html.indexOf('1-1.'),html.indexOf('1-2.'));assert.equal((sec.match(/<svg /g)||[]).length,4);assert.match(sec,/MAU 추이 \(최근 4주\)/);assert.match(sec,/DAU 추이/);assert.equal((sec.match(/flex:1 1 0;min-width:0/g)||[]).length,4);assert.ok(!html.slice(html.indexOf('1-2.')).includes('<svg '));
 const layout=weeklyExcelLayout({week:'2026-11-23',created_at:'2026-11-30',author:'a',members:[],reports:[],metrics});
 assert.ok(layout.charts.length>=2);assert.ok(layout.charts.every(c=>c.rows===9&&c.to>=c.from));assert.match(layout.charts[0].block.title,/MAU 추이 \(최근 4주\)/);assert.match(layout.charts[1].block.title,/DAU 추이/);assert.equal(layout.charts[0].row,layout.charts[1].row);const mau=layout.charts[0].block;assert.equal(mau.weeks.at(-1),'2026-11-23');assert.equal(mau.values.at(-1),10878);
});
