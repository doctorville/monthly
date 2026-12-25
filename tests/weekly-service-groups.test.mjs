import test from 'node:test';import assert from 'node:assert/strict';
import {weeklyBody,weeklyTaskRows,briefText,taskSummary} from '../weekly.mjs';
const snap=(extra={})=>({week:'2026-11-30',created_at:'2026-12-04',author:'팀장',members:[{id:'a',name:'가'},{id:'b',name:'나'}],reports:[
 {id:'r1',user_id:'a',week_start:'2026-11-30',items:[{project:'콘텐츠 운영',service:'팜빌',title:'팜빌 세미나',state:'진행',progress:50,week_done:'• 연자 섭외 완료\n• 홍보 배너 제작\n\n없음',next_todo:'- 사전 신청 오픈'},{project:'콘텐츠 운영',service:'닥터빌',title:'닥터빌 세미나',state:'진행',progress:30,week_done:'1. 주제 확정',next_todo:''}]},
 {id:'r2',user_id:'b',week_start:'2026-11-30',items:[{project:'콘텐츠 운영',service:'닥터빌',title:'뉴스레터',state:'완료',progress:100,result:'발송 1회'},{project:'플랫폼 운영',service:'',title:'시스템 점검',state:'진행',progress:10,week_done:'점검 일정 수립'}]}],...extra});
test('금주 주요 업무: 업무 분야 안에서 서비스별(닥터빌→팜빌→…→미지정)로 묶는다',()=>{
 const html=weeklyBody(snap()),sec=html.slice(html.indexOf('3. 주요 업무'),html.indexOf('4. 주요 업무 외'));
 const at=t=>sec.indexOf(t);
 assert.ok(at('report-group">콘텐츠 운영')<at('report-service">닥터빌')&&at('report-service">닥터빌')<at('report-service">팜빌')&&at('report-service">팜빌')<at('report-group">플랫폼 운영')&&at('report-group">플랫폼 운영')<at('report-service">서비스 미지정'));
 assert.match(sec,/report-service">닥터빌 <span class="report-muted">2건/);assert.match(sec,/report-group">콘텐츠 운영 <span class="report-muted">3건/);
 assert.ok(at('닥터빌 세미나')<at('report-service">팜빌')&&at('뉴스레터')<at('report-service">팜빌')&&at('팜빌 세미나')>at('report-service">팜빌'));
 assert.ok(!/<th>서비스<\/th>/.test(sec),'서비스는 소제목으로 표시');
});
test('규칙 기반 정리: 글머리표·빈 줄·없음·중복만 제거하고 모든 줄을 그대로(외 N건·말줄임 없음)',()=>{
 assert.equal(briefText('• 연자 섭외 완료\n• 홍보 배너 제작\n\n없음'),'연자 섭외 완료\n홍보 배너 제작');
 assert.equal(briefText('a\nb\nc\nd\ne\na'),'a\nb\nc\nd\ne');
 assert.equal(briefText('가'.repeat(100)),'가'.repeat(100),'긴 줄도 자르지 않음');
 assert.equal(briefText(''),'');assert.equal(briefText('1) 첫째\n2. 둘째'),'첫째\n둘째');
 const html=weeklyBody(snap());assert.match(html,/<td class="detail">연자 섭외 완료\n홍보 배너 제작<\/td><td class="detail">사전 신청 오픈<\/td>/);
 assert.match(html,/\[주요 성과\] 발송 1회/);assert.match(html,/원문에서 핵심 줄만 간추린 요약/);
});
test('GPT 요약(ai_summary.tasks)이 있으면 업무별로 그 문장을 쓰고, 없는 업무는 규칙 기반으로 채운다',()=>{
 const s=snap({ai_summary:{tasks:[{task_key:'r1#0',done:'연자 섭외·배너 제작 완료함',todo:'사전 신청 오픈 예정'}]}});
 const rows=weeklyTaskRows(s);assert.deepEqual(rows.map(r=>r.key).sort(),['r1#0','r1#1','r2#0','r2#1']);
 const pharm=rows.find(r=>r.key==='r1#0');assert.deepEqual(taskSummary(s,pharm),{done:'연자 섭외·배너 제작 완료함',todo:'사전 신청 오픈 예정',source:'ai'});
 assert.equal(taskSummary(s,rows.find(r=>r.key==='r1#1')).source,'rule');
 const html=weeklyBody(s);assert.match(html,/연자 섭외·배너 제작 완료함/);assert.match(html,/GPT가 업무별 원문을 요약/);assert.match(html,/주제 확정/);
});
test('리포트 구조 1~4와 주요 보고 내용(선택 업무, 닥터빌 → 팜빌 순, 7개 항목)',()=>{
 const s=snap({highlights:['r2#1','r1#0','r1#1','없는키']});const html=weeklyBody(s);
 let last=-1;for(const t of ['1. 주요 지표','2. 주요 보고 내용','3. 주요 업무','4. 주요 업무 외']){const p=html.indexOf('<h2>'+t);assert.ok(p>last,t);last=p;}
 const sec=html.slice(html.indexOf('2. 주요 보고 내용'),html.indexOf('3. 주요 업무'));
 assert.match(sec,/<th>업무분야<\/th><th>서비스<\/th><th>업무내용<\/th><th>진행률<\/th><th>목표일정<\/th><th>금주 한 일<\/th><th>차주 할 일<\/th>/);
 const at=t=>sec.indexOf(t);assert.ok(at('닥터빌 세미나')<at('팜빌 세미나')&&at('팜빌 세미나')<at('시스템 점검'),'닥터빌 → 팜빌 → 미지정');
 assert.ok(!sec.includes('뉴스레터'),'선택하지 않은 업무는 제외');assert.match(sec,/연자 섭외 완료\n홍보 배너 제작/);assert.match(sec,/선택한 3건/);
 assert.match(weeklyBody(snap()),/선택한 주요 보고 내용이 없습니다/);
});
test('주요 지표는 닥터빌·팜빌을 양옆(2열)으로 배치한다',()=>{
 const html=weeklyBody(snap());assert.equal((html.match(/<div class="metric-platforms">/g)||[]).length,3);
 assert.match(html,/<div class="metric-platforms"><div class="metric-platform"><h4>닥터빌<\/h4>[\s\S]*?<\/div><div class="metric-platform"><h4>팜빌<\/h4>/);
 assert.match(html,/\.metric-platforms\{display:grid;grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);
});
import {weeklyExcelLayout,weeklyExcelRows} from '../excel.mjs';
test('Excel도 1~4 구조이고 주요 보고 내용에 선택 업무가 들어간다',()=>{
 const s=snap({highlights:['r1#0','r1#1']}),rows=weeklyExcelRows(s);
 assert.deepEqual(rows.highlights[0],['업무분야','서비스','업무내용','진행률','목표일정','금주 한 일','차주 할 일']);
 assert.deepEqual(rows.highlights.slice(1).map(r=>r[1]),['닥터빌','팜빌']);assert.equal(rows.highlights[2][3],0.5);
 const titles=weeklyExcelLayout(s).rows.filter(r=>r.kind==='section').map(r=>r.cells[0].value);
 assert.deepEqual(titles,['1. 주요 지표','2. 주요 보고 내용','3. 주요 업무','4. 주요 업무 외']);
});
