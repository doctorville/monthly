import test from 'node:test';import assert from 'node:assert/strict';
import {weeklyBody,weeklyTaskRows,briefText,taskSummary} from '../weekly.mjs';
const snap=(extra={})=>({week:'2026-11-30',created_at:'2026-12-04',author:'팀장',members:[{id:'a',name:'가'},{id:'b',name:'나'}],reports:[
 {id:'r1',user_id:'a',week_start:'2026-11-30',items:[{project:'콘텐츠 운영',service:'팜빌',title:'팜빌 세미나',state:'진행',progress:50,week_done:'• 연자 섭외 완료\n• 홍보 배너 제작\n\n없음',next_todo:'- 사전 신청 오픈'},{project:'콘텐츠 운영',service:'닥터빌',title:'닥터빌 세미나',state:'진행',progress:30,week_done:'1. 주제 확정',next_todo:''}]},
 {id:'r2',user_id:'b',week_start:'2026-11-30',items:[{project:'콘텐츠 운영',service:'닥터빌',title:'뉴스레터',state:'완료',progress:100,result:'발송 1회'},{project:'플랫폼 운영',service:'',title:'시스템 점검',state:'진행',progress:10,week_done:'점검 일정 수립'}]}],...extra});
test('금주 주요 업무: 업무 분야 안에서 서비스별(닥터빌→팜빌→…→미지정)로 묶는다',()=>{
 const html=weeklyBody(snap()),sec=html.slice(html.indexOf('2. 금주 주요 업무'),html.indexOf('3. 한 일'));
 const at=t=>sec.indexOf(t);
 assert.ok(at('report-group">콘텐츠 운영')<at('report-service">닥터빌')&&at('report-service">닥터빌')<at('report-service">팜빌')&&at('report-service">팜빌')<at('report-group">플랫폼 운영')&&at('report-group">플랫폼 운영')<at('report-service">서비스 미지정'));
 assert.match(sec,/report-service">닥터빌 <span class="report-muted">2건/);assert.match(sec,/report-group">콘텐츠 운영 <span class="report-muted">3건/);
 assert.ok(at('닥터빌 세미나')<at('report-service">팜빌')&&at('뉴스레터')<at('report-service">팜빌')&&at('팜빌 세미나')>at('report-service">팜빌'));
 assert.ok(!/<th>서비스<\/th>/.test(sec),'서비스는 소제목으로 표시');
});
test('규칙 기반 요약: 글머리표·빈 줄·없음·중복 제거, 핵심 줄만, 길면 자르고 외 N건',()=>{
 assert.equal(briefText('• 연자 섭외 완료\n• 홍보 배너 제작\n\n없음'),'연자 섭외 완료\n홍보 배너 제작');
 assert.equal(briefText('a\nb\nc\nd\ne\na'),'a\nb\nc\n외 2건');
 assert.equal(briefText('가'.repeat(100),{chars:10}),'가'.repeat(9)+'…');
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
