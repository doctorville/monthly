import test from 'node:test';import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';
import {summaryMetrics,summaryMetricTable,detailMetricTables,workItems,buildSummaryModel,finalSummaryModel,summaryBody,summaryDocModel,weeksInRange} from '../summary-report.mjs';
import {parseReportText} from '../report-text.mjs';
const P='2026-12-07',W='2026-12-14';
const it=(id,title,project,service,progress,target,extra={})=>({id,title,project,service,progress,state:progress>=100?'완료':'진행',target_date:target,start_date:P,week_done:title+' 진행\n세부 검토',next_todo:title+' 후속',...extra});
const reports=[{id:'p',user_id:'a',week_start:P,status:'submitted',items:[it('T1','출석체크 기획','플랫폼 신규','팜빌',60,'2026-12-20')],issues:'',next_plan:''},
 {id:'c',user_id:'a',week_start:W,status:'submitted',items:[it('T1','출석체크 기획','플랫폼 신규','팜빌',60,'2026-12-27',{progress_reason:'회신 지연',week_done:'개발 협의'}),it('T2','이벤트 운영','플랫폼 운영','닥터빌',100,'2026-12-18')],issues:'1. 설문 개선 1) 저장 오류 수정 (12.15) 2) url 접속 제한 2. 제로샵 배너 게재',next_plan:'1. 설문 개선: 배포 (12.22)'},
 {id:'x',user_id:'b',week_start:W,status:'draft',items:[it('Z','임시저장 업무','플랫폼 운영','닥터빌',10,'')],issues:'',next_plan:''}];
const members=[{id:'a',name:'가나다'},{id:'b',name:'라마바'}];
const mk=w=>({week:w,m:{sections:[{rows:[{platform:'닥터빌',label:'전체 회원 (가입 누적)',value:65934,previous:65785},{platform:'닥터빌',label:'신규 가입',value:149,previous:107},{platform:'닥터빌',label:'WAU (주 평균)',value:10120,previous:9876},{platform:'팜빌',label:'전체 회원',value:13987,previous:13958},{platform:'팜빌',label:'신규 회원',value:31,previous:55},{platform:'팜빌',label:'WAU',value:675,previous:621}]},
 {rows:[{platform:'닥터빌',label:'편성 건수',value:2},{platform:'닥터빌',label:'완료 건수',value:1},{platform:'닥터빌',label:'신청자 수 합계',value:3502},{platform:'닥터빌',label:'시청자 수 합계',value:2226},{platform:'닥터빌',label:'평균 만족도',value:91.9}],platform_details:[{platform:'닥터빌',detail_rows:[['강의A','연자A',3502,2226,91.9,89.8]]}]},
 {rows:[{platform:'닥터빌',label:'포인트 적립',value:163374700,previous:198554300},{platform:'닥터빌',label:'포인트 사용',value:130307950},{platform:'팜빌',label:'지급 포인트',value:3817110},{platform:'팜빌',label:'사용 포인트',value:3474310}],platform_details:[{platform:'닥터빌',detail_rows:[['제로샵','4,248,300P','',85],['하늘맛','0P','',0],['비즈마켓','117,875,463P','',6156]]},{platform:'팜빌',detail_rows:[['빌마켓','0P','',0],['기타 사용','3,474,310P','',81]]}]}]}});
test('지표: 닥터빌·팜빌별 전체 회원·증가·활동·적립·사용(0원 사용처 제외)·세미나, 여러 주는 합산',()=>{
 const M=summaryMetrics([mk(W)]),t=summaryMetricTable(M);
 assert.deepEqual(t.head,['지표','닥터빌','팜빌']);assert.deepEqual(t.rows.map(r=>r[0]),['전체 회원수','회원수 증가','활동 회원수(WAU)','포인트 적립','포인트 사용(사용처)','비학술 세미나 현황']);
 assert.match(t.rows[0][1],/^65,934명\n전주 대비 ▲ 149명/);assert.match(t.rows[4][1],/비즈마켓 117,875,463P · 제로샵 4,248,300P/);assert.ok(!t.rows[4][1].includes('하늘맛'),'0원 사용처 제외');
 assert.match(t.rows[5][1],/편성 2건 · 완료 1건/);assert.equal(t.rows[5][2],'자료 없음');
 assert.deepEqual(M.platforms['팜빌'].useBy.map(u=>u.name),['기타 사용']);
 const two=summaryMetrics([mk(P),mk(W)]);assert.equal(two.platforms['닥터빌'].growth.value,298);assert.equal(two.platforms['닥터빌'].total.value,65934);assert.equal(two.platforms['닥터빌'].useBy.find(u=>u.name==='비즈마켓').amount,235750926);assert.match(two.notes.join(),/주별 합계/);
 assert.ok(detailMetricTables(M).some(x=>x.title==='닥터빌 포인트 사용처 (사용 실적이 있는 곳만)'&&x.rows.length===2));
 assert.match(summaryMetrics([]).notes[0],/불러오지 못했습니다/);
});
test('업무: 주요 업무·주요 업무 외를 구분 없이 항목별 한 일·할 일, 제출본만, 사유 표시',()=>{
 const items=workItems(reports,reports,members,W,'2026-12-20');
 assert.ok(!items.some(i=>i.title==='임시저장 업무'),'임시저장 보고 제외');
 const t1=items.find(i=>i.title==='출석체크 기획');assert.deepEqual(t1.done,['개발 협의']);assert.match(t1.notes.join(),/진척 정체 \(전주 60% → 60%\) — 사유: 회신 지연/);assert.match(t1.notes.join(),/목표일정 변경 \(2026\.12\.20 → 2026\.12\.27\) — 사유: 미입력/);
 const survey=items.find(i=>i.title==='설문 개선');assert.deepEqual(survey.done,['저장 오류 수정 (12.15) · url 접속 제한']);assert.deepEqual(survey.todo,['배포 (12.22)'],'같은 주제의 할 일과 한 항목으로 묶음');
 const m=buildSummaryModel({reports,members,start:W,end:'2026-12-20',metrics:summaryMetrics([mk(W)]),author:'오정인',now:new Date('2026-12-25T00:00:00Z')});
 assert.deepEqual(m.sections.map(x=>x.part+' '+x.title),['요약 1. 주요 지표','요약 2. 업무 요약','상세 1. 지표 상세','상세 2. 업무 상세']);
 assert.match(m.sections[1].body,/\[닥터빌\]\n1\) 이벤트 운영 \(가나다 · 완료 100% · 목표 2026\.12\.18\)\n- 한 일: /);
 assert.match(m.sections[3].body,/1\) 출석체크 기획 \(플랫폼 신규 · 가나다 · 진행 60% · 2026\.12\.07 ~ 2026\.12\.27\)\n※ 진척 정체/);
 const kinds=parseReportText(m.sections[3].body).map(l=>l.k);assert.ok(['cat','work','note','label','item'].every(k=>kinds.includes(k)),'계층 구조 글');
 assert.match(m.sections[1].body,/\d\) 제로샵 배너 게재 \(가나다 · 한 일\)(\n|$)/,'한 줄 항목은 제목 옆에 한 일로 표시하고 반복하지 않음');assert.ok(!/- 한 일: 제로샵 배너 게재/.test(m.sections[1].body));
 for(const txt of [m.sections[1].body,m.sections[3].body,m.summary.join('\n'),...summaryMetricTable(m.metrics).rows.flat()])assert.ok(!/외 \d+(건|곳)|…/.test(txt),'외 N건·말줄임으로 줄이지 않음: '+txt);
 assert.equal(m.dateLine,'보고일 : 2026년 12월 25일');assert.match(m.summary[1],/^닥터빌 : 전체 회원 65,934명/);
 assert.deepEqual(weeksInRange('2026-12-10','2026-12-27'),['2026-12-07','2026-12-14','2026-12-21']);
});
test('출력: 요약/상세 구분, 지표는 표·업무는 글, Word·Excel 블록',()=>{
 const m=finalSummaryModel(buildSummaryModel({reports,members,start:W,end:'2026-12-20',metrics:summaryMetrics([mk(W)]),author:'오정인'}));
 assert.deepEqual(Object.keys(m).sort(),['dateLine','end','kind','metaLine','metrics','sections','source','start','summary','title','v'].sort(),'DB 허용 항목만');
 const html=summaryBody(m);assert.match(html,/Ⅰ\. 요약/);assert.match(html,/Ⅱ\. 상세/);assert.match(html,/class="sr-tbl"/);assert.match(html,/rb-work/);
 const blocks=summaryDocModel(m).blocks;assert.equal(blocks[0].t,'doctitle');assert.ok(blocks.some(b=>b.t==='table'&&b.head.join()==='지표,닥터빌,팜빌'));assert.ok(blocks.some(b=>b.t==='box'));
});
test('화면: 좌측 메뉴(관리자) · 달력 기간 선택 · 초안 → 편집 → 저장',async()=>{
 const app=await readFile(new URL('../app.js',import.meta.url),'utf8'),portal=await readFile(new URL('../portal.mjs',import.meta.url),'utf8'),build=await readFile(new URL('../build.mjs',import.meta.url),'utf8');
 assert.match(portal,/\['weekly-summary','주간업무요약 리포트'\]/);assert.match(portal,/adminOnlyMenus=\['report-brief','weekly-summary'\]/);
 assert.match(app,/'weekly-summary':summaryPage/);assert.match(app,/function sumCalendarHTML\(month,start,end\)/);assert.match(app,/data-day="/);assert.match(app,/id="sum-go"/);
 assert.match(app,/client\.rpc\('save_summary_report',\{document_id:ed\.docId\|\|null,document_period:period,summary:model\}\)/);assert.match(app,/id="sd-toggle"/);
 assert.match(portal,/if\(kind==='summary'\)return summaryBody\(s\)/);assert.ok(build.includes("'summary-report.mjs'"));
});
