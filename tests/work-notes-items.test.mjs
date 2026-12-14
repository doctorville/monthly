import test from 'node:test';import assert from 'node:assert/strict';
import {weeklyWorkNotes,weeklyBody} from '../weekly.mjs';import {weeklyExcelRows} from '../excel.mjs';
const s={week:'2026-11-23',created_at:'2026-11-30',author:'a',members:[{id:'a',name:'가'},{id:'b',name:'나'},{id:'c',name:'다'}],reports:[
 {user_id:'a',week_start:'2026-11-23',items:[{title:'제휴 계약',week_done:'2곳 미팅',next_todo:'계약서 초안 공유'},{title:'랜딩 개편',week_done:'시안 확정',next_todo:''},{title:'세미나',week_done:'',next_todo:'12월 일정 확정'}],issues:'정기 회의 2건',next_plan:'신규 입사자 교육'},
 {user_id:'b',week_start:'2026-11-23',items:[{title:'콘텐츠 이관',week_done:'<b>원고</b> 정리'}],issues:'',next_plan:''},
 {user_id:'c',week_start:'2026-11-23',items:[{title:'X'}],issues:'문의 대응',next_plan:''}]};
test('주요 업무별 금주 한 일·차주 할 일과 주요 업무 외 한 일·할 일을 담당자별로 모두 취합한다',()=>{
 const n=weeklyWorkNotes(s);
 assert.deepEqual(n.map(x=>x.name),['가','나','다']);
 assert.equal(n[0].done,'[제휴 계약] 2곳 미팅\n[랜딩 개편] 시안 확정\n[주요 업무 외] 정기 회의 2건');
 assert.equal(n[0].todo,'[제휴 계약] 계약서 초안 공유\n[세미나] 12월 일정 확정\n[주요 업무 외] 신규 입사자 교육');
 assert.deepEqual([n[1].done,n[1].todo],['[콘텐츠 이관] <b>원고</b> 정리','']);
 assert.deepEqual([n[2].done,n[2].todo],['문의 대응','']);
});
test('리포트와 Excel에 취합 결과가 한 일 | 할 일로 표시된다(HTML 안전)',()=>{
 const html=weeklyBody(s),tail=html.slice(html.indexOf('4. 주요 업무 외'));
 assert.match(tail,/<th>담당자<\/th><th>주요 업무 외 한 일<\/th><th>주요 업무 외 할 일<\/th>/);
 assert.match(tail,/\[제휴 계약\] 2곳 미팅\n\[랜딩 개편\] 시안 확정\n\[주요 업무 외\] 정기 회의 2건/);
 assert.match(tail,/&lt;b&gt;원고&lt;\/b&gt;/);
 const r=weeklyExcelRows(s);assert.deepEqual(r.notes[0],['담당자','한 일','할 일']);assert.equal(r.notes[1][2],'[제휴 계약] 계약서 초안 공유\n[세미나] 12월 일정 확정\n[주요 업무 외] 신규 입사자 교육');
});
