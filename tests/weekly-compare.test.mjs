import test from 'node:test';import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';
import {taskComparisons,withReasons,weeklyTaskRows,weeklyBody,weeklyStats,taskFlags} from '../weekly.mjs';
import {weeklyExcelRows} from '../excel.mjs';
const prev={id:'p1',user_id:'a',week_start:'2026-11-30',status:'submitted',items:[
 {id:'T-done',title:'끝난 업무',progress:100,target_date:'2026-12-01'},
 {id:'T-stall',title:'멈춘 업무',progress:60,target_date:'2026-12-20'},
 {id:'T-date',title:'일정 바뀐 업무',progress:30,target_date:'2026-12-10'},
 {id:'T-move',title:'진행한 업무',progress:20,target_date:'2026-12-31'},
 {id:'T-newdate',title:'처음 일정 정한 업무',progress:10,target_date:''}]};
const draft={...prev,id:'old-draft',week_start:'2026-12-07',status:'draft',items:[{id:'T-move',progress:0}]};
const cur={id:'c1',user_id:'a',week_start:'2026-12-07',status:'submitted',items:[
 {id:'T-done',title:'끝난 업무',project:'운영',service:'닥터빌',progress:100,state:'완료',target_date:'2026-12-01'},
 {id:'T-stall',title:'멈춘 업무',project:'운영',service:'팜빌',progress:60,state:'진행',target_date:'2026-12-20'},
 {id:'T-date',title:'일정 바뀐 업무',project:'운영',service:'닥터빌',progress:50,state:'진행',target_date:'2026-12-24'},
 {id:'T-move',title:'진행한 업무',project:'운영',service:'닥터빌',progress:40,state:'진행',target_date:'2026-12-31'},
 {id:'T-newdate',title:'처음 일정 정한 업무',project:'운영',service:'닥터빌',progress:15,state:'진행',target_date:'2026-12-28'},
 {id:'T-new',title:'새 업무',project:'운영',service:'닥터빌',progress:100,state:'완료'},
 {title:'ID 없는 업무',progress:100}]};
const meta=taskComparisons([prev,draft,cur],[cur]);
test('전주 비교: 둘 다 100%는 제외, 100% 미만 동일 진행률은 정체, 정해 둔 목표일정이 바뀌면 일정 변경',()=>{
 assert.deepEqual(meta['c1#0'],{prev_week:'2026-11-30',prev_progress:100,prev_target:'2026-12-01',excluded:true});
 assert.deepEqual(meta['c1#1'],{prev_week:'2026-11-30',prev_progress:60,prev_target:'2026-12-20',stalled:true});
 assert.deepEqual(meta['c1#2'],{prev_week:'2026-11-30',prev_progress:30,prev_target:'2026-12-10',date_changed:true});
 for(const k of ['c1#3','c1#4','c1#5','c1#6'])assert.equal(meta[k],undefined,k+' 해당 없음(진행·첫 일정·새 업무·ID 없음, 임시저장 보고는 비교 안 함)');
 const both=taskComparisons([{...prev,items:[{id:'X',progress:50,target_date:'2026-12-01'}]},{...cur,items:[{id:'X',progress:50,target_date:'2026-12-05'}]}],[{...cur,items:[{id:'X',progress:50,target_date:'2026-12-05'}]}]);
 assert.ok(both['c1#0'].stalled&&both['c1#0'].date_changed);
});
test('제외 업무는 리포트 업무 목록·통계에서 빠지고, 사유는 해당 업무 아래 표시된다',()=>{
 const s={week:'2026-12-07',created_at:'2026-12-11',author:'팀장',members:[{id:'a',name:'가'}],reports:[cur],highlights:['c1#1','c1#2'],task_meta:withReasons(meta,{'c1#1':{stall_reason:'협력사 회신 <지연>'},'c1#2':{date_reason:''},'c1#9':{stall_reason:'무시'}})};
 assert.ok(!weeklyTaskRows(s).some(r=>r.title==='끝난 업무'));assert.equal(weeklyTaskRows(s).length,6);assert.equal(weeklyStats(s).items,6);
 assert.equal(s.task_meta['c1#1'].stall_reason,'협력사 회신 <지연>');assert.ok(!('c1#9' in s.task_meta));assert.ok(!('date_reason' in s.task_meta['c1#1']));
 const html=weeklyBody(s);assert.ok(!html.includes('끝난 업무'));
 assert.match(html,/진척 정체 · 전주\(2026-11-30\)와 같은 60%<br>사유: 협력사 회신 &lt;지연&gt;/);
 assert.match(html,/목표일정 변경 · 2026-12-10 → 2026-12-24<br>사유: <em>미입력<\/em>/);
 const hl=html.slice(html.indexOf('2. 주요 보고 내용'),html.indexOf('3. 주요 업무'));assert.match(hl,/report-flag stall/);assert.match(hl,/report-flag date/);
 assert.deepEqual(taskFlags({},{key:'c1#1'}),[]);
 const x=weeklyExcelRows(s);assert.ok(x.tasks.some(r=>/\[진척 정체 · 전주\(2026-11-30\)와 같은 60%\] 사유: 협력사 회신 <지연>/.test(r[1])));assert.ok(!x.tasks.some(r=>/끝난 업무/.test(r[1])));
});
test('주간 업무 작성: 진척이 같거나 줄거나 목표일정이 바뀌면 사유 필수, 사유는 리포트에 표시',async()=>{
 const {reasonNeeds}=await import('../weekly.mjs');
 assert.deepEqual(reasonNeeds(null,{progress:10}),{progress:false,date:false});
 assert.equal(reasonNeeds({progress:60},{progress:60}).progress,true,'같음');assert.equal(reasonNeeds({progress:60},{progress:40}).progress,true,'감소');assert.equal(reasonNeeds({progress:60},{progress:65}).progress,false,'증가');
 assert.equal(reasonNeeds({progress:100},{progress:100}).progress,false,'둘 다 100%는 제외');assert.equal(reasonNeeds({progress:100},{progress:90}).progress,true,'100%에서 감소');
 assert.equal(reasonNeeds({progress:10,target_date:'2026-12-10'},{progress:20,target_date:'2026-12-24'}).date,true);assert.equal(reasonNeeds({progress:10,target_date:''},{progress:20,target_date:'2026-12-24'}).date,false,'처음 정한 일정');
 const down=taskComparisons([{...prev,items:[{id:'D',progress:60,target_date:'2026-12-10'}]},{...cur,items:[{id:'D',progress:40,target_date:'2026-12-20',progress_reason:'범위 재산정',date_reason:'요구사항 추가'}]}],[{...cur,items:[{id:'D',progress:40,target_date:'2026-12-20',progress_reason:'범위 재산정',date_reason:'요구사항 추가'}]}]);
 assert.deepEqual(down['c1#0'],{prev_week:'2026-11-30',prev_progress:60,prev_target:'2026-12-10',stalled:true,stall_reason:'범위 재산정',date_changed:true,date_reason:'요구사항 추가'});
 assert.deepEqual(taskFlags({task_meta:down},{key:'c1#0',progress:40,target_date:'2026-12-20'}).map(f=>f.text),['진척 감소 · 전주(2026-11-30) 60% → 40%','목표일정 변경 · 2026-12-10 → 2026-12-20']);
 const app=await readFile(new URL('../app.js',import.meta.url),'utf8');
 assert.match(app,/data-field="progress_reason"/);assert.match(app,/data-field="date_reason"/);assert.match(app,/const miss=missingReason\(formItems\);if\(miss\)throw/);
 assert.ok(!/data-pick=|data-reason=|reasonsPanelHTML|picksPanelHTML/.test(app),'생성 화면의 사유 입력란·보고 업무 선택은 삭제');
 assert.match(app,/s\.task_meta=weekMeta\(s\.reports\);s\.highlights=\[\];/);
});
