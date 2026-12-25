import test from 'node:test';import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';
import {summaryMetrics,summaryMetricTable,detailMetricTables,itemsFromSaved,buildSummaryFromSaved,weeklyDocsInRange,finalSummaryModel,summaryBody,summaryDocModel,weeksInRange} from '../summary-report.mjs';
import {weeklyDraftModel,finalReportModel} from '../weekly-draft.mjs';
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
// 저장된 주간업무성과 리포트: W주는 초안 방식(report_model, 편집 내용 포함), P주는 이전 방식(스냅샷만)
const snap=(week,list,metrics)=>({week,author:'오정인',members,reports:list.filter(r=>r.week_start===week&&r.status==='submitted'),metrics,highlights:[],task_meta:{}});
const sW=snap(W,reports,mk(W).m),rmW=finalReportModel(weeklyDraftModel(sW,{title:'12월 3주 주간 보고'}));
rmW.summary=['편집한 보고요약 문장'];
rmW.sections=rmW.sections.map(x=>x.key==='tasks'?{...x,body:x.body.replace('개발 협의','개발 협의 (편집 반영)')}:x);
const docs=[{id:'dP',kind:'weekly',period:P,created_at:'2026-12-08T00:00:00Z',snapshot:snap(P,reports,mk(P).m)},
 {id:'dW0',kind:'weekly',period:W,created_at:'2026-12-21T00:00:00Z',snapshot:{...sW,report_model:{...rmW,summary:['예전 저장본']}}},
 {id:'dW',kind:'weekly',period:W,created_at:'2026-12-22T00:00:00Z',snapshot:{...sW,report_model:rmW}},
 {id:'dD',kind:'weekly',period:W,created_at:'2026-12-23T00:00:00Z',snapshot:{...sW,draft:true,report_model:{...rmW,summary:['초안']}}},
 {id:'dM',kind:'monthly',period:'2026-12',created_at:'2026-12-23T00:00:00Z',snapshot:{}}];
test('소스: 기간 안 주마다 최신 저장본(초안·월간 제외)',()=>{
 assert.deepEqual(weeklyDocsInRange(docs,P,'2026-12-20').map(d=>d.id),['dP','dW']);
 assert.deepEqual(weeklyDocsInRange(docs,W,'2026-12-20').map(d=>d.id),['dW']);
});
test('업무: 저장된 주간 리포트 본문을 주요 업무·주요 업무 외 구분 없이 항목별 한 일·할 일로, 편집 내용 반영',()=>{
 const items=itemsFromSaved([docs[2]]);
 assert.ok(!items.some(i=>/^완료 업무/.test(i.title)),'주요 보고 내용(재정리)은 항목에서 제외');assert.equal(items.filter(i=>i.title==='이벤트 운영').length,1);assert.ok(!items.some(i=>i.title==='임시저장 업무'),'저장 리포트에 없는 임시저장 보고 제외');
 const t1=items.find(i=>i.title==='출석체크 기획');assert.ok(t1.done.includes('개발 협의 (편집 반영)'),'저장된 편집 내용 사용');assert.match(t1.meta,/진행 60%/);
 const ev=items.find(i=>i.title==='이벤트 운영');assert.equal(ev.platform,'닥터빌');assert.ok(ev.done.length&&ev.todo.length);
 assert.ok(items.some(i=>i.kind==='note'&&/설문 개선/.test(i.title)),'주요 업무 외도 항목으로 포함');
 // 이전 버전에서 '외 N건'으로 저장된 줄은 쓰지 않고 같은 주 원본 보고에서 전체를 채움
 const cut={...docs[2],snapshot:{...sW,report_model:{...rmW,sections:rmW.sections.map(x=>x.key==='tasks'?{...x,body:x.body.replace(/(\(1\) 개발 협의 \(편집 반영\))[\s\S]*?(\n할 일)/,'$1\n(2) 외 1건$2')}:x)}}};
 const t2=itemsFromSaved([cut]).find(i=>i.title==='출석체크 기획');assert.ok(!t2.done.some(x=>/외 \d+건/.test(x)));
 const old=itemsFromSaved([docs[0]]);assert.ok(old.find(i=>i.title==='출석체크 기획'),'report_model 없는 이전 저장본도 사용');
 const m=buildSummaryFromSaved({docs:weeklyDocsInRange(docs,P,'2026-12-20'),start:P,end:'2026-12-20',author:'오정인',now:new Date('2026-12-25T00:00:00Z')});
 assert.deepEqual(m.sections.map(x=>x.part+' '+x.title),['요약 1. 주간 리포트 보고요약·주요 보고 내용','요약 2. 주요 지표','상세 1. 업무 요약','상세 2. 지표 상세']);
 assert.match(m.summary[0],/저장된 주간업무성과 리포트 2건\(2026\.12\.07, 2026\.12\.14 주간\)/);
 assert.match(m.sections[0].body,/\[2026\.12\.14 주간\] 12월 3주 주간 보고\n보고요약\n\(1\) 편집한 보고요약 문장/);assert.ok(!m.sections[0].body.includes('예전 저장본'));
 assert.match(m.sections[2].body,/\[닥터빌\]/);assert.match(m.sections[2].body,/출석체크 기획 \(가나다 · 진행 60%\)/);assert.ok(!m.sections.some(x=>/업무 상세/.test(x.title)),'업무 상세 삭제');
 const kinds=parseReportText(m.sections[2].body).map(l=>l.k);assert.ok(['cat','work','bul'].every(k=>kinds.includes(k)),'계층 구조 글');
 for(const txt of [m.sections[0].body,m.sections[2].body,m.summary.join('\n'),...summaryMetricTable(m.metrics).rows.flat()])assert.ok(!/외 \d+(건|곳)|…/.test(txt),'외 N건·말줄임으로 줄이지 않음: '+txt);
 assert.equal(m.metrics.platforms['닥터빌'].growth.value,298,'저장된 리포트 지표를 주별 합산');assert.equal(m.dateLine,'보고일 : 2026년 12월 25일');
 assert.deepEqual(m.source.documents,['dP','dW']);
 const one=buildSummaryFromSaved({docs:[docs[2]],start:P,end:'2026-12-20',author:'오정인'});assert.match(one.summary[1],/저장된 주간업무성과 리포트가 없는 주\(2026\.12\.07\)/);
 assert.deepEqual(weeksInRange('2026-12-10','2026-12-27'),['2026-12-07','2026-12-14','2026-12-21']);
});
test('출력: 요약/상세 구분, 지표는 표·업무는 글, Word·Excel 블록',()=>{
 const m=finalSummaryModel(buildSummaryFromSaved({docs:[docs[2]],start:W,end:'2026-12-20',author:'오정인'}));
 assert.deepEqual(Object.keys(m).sort(),['dateLine','end','kind','metaLine','metrics','sections','source','start','summary','title','v'].sort(),'DB 허용 항목만');
 const html=summaryBody(m);assert.match(html,/Ⅰ\. 요약/);assert.match(html,/Ⅱ\. 상세/);assert.match(html,/class="sr-tbl"/);assert.match(html,/rb-work/);
 const blocks=summaryDocModel(m).blocks;assert.equal(blocks[0].t,'doctitle');assert.ok(blocks.some(b=>b.t==='table'&&b.head.join()==='지표,닥터빌,팜빌'));assert.ok(blocks.some(b=>b.t==='box'));
});
test('화면: 좌측 메뉴(관리자) · 달력 기간 선택 · 초안 → 편집 → 저장',async()=>{
 const app=await readFile(new URL('../app.js',import.meta.url),'utf8'),portal=await readFile(new URL('../portal.mjs',import.meta.url),'utf8'),build=await readFile(new URL('../build.mjs',import.meta.url),'utf8');
 assert.match(portal,/\['weekly-summary','주간업무요약 리포트'\]/);assert.match(portal,/adminOnlyMenus=\['report-brief','weekly-summary'\]/);
 assert.match(app,/'weekly-summary':summaryPage/);assert.match(app,/function sumCalendarHTML\(month,start,end\)/);assert.match(app,/data-day="/);assert.match(app,/id="sum-go"/);
 assert.match(app,/client\.rpc\('save_summary_report',\{document_id:ed\.docId\|\|null,document_period:period,summary:model\}\)/);assert.match(app,/id="sd-toggle"/);assert.match(app,/weeklyDocsInRange\(documents,start,end\)/);assert.match(app,/buildSummaryFromSaved\(\{docs,/);
 assert.match(portal,/if\(kind==='summary'\)return summaryBody\(s\)/);assert.ok(build.includes("'summary-report.mjs'"));
});
