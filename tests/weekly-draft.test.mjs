import test from 'node:test';import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';
import {weeklyDraftModel,finalReportModel,workClass,splitItems,tasksText,notesText} from '../weekly-draft.mjs';
import {weeklyBody} from '../weekly.mjs';import {weeklyDocModel,blockText,cellText} from '../weekly-model.mjs';import {weeklyExcelLayout} from '../excel.mjs';import {parseReportText} from '../report-text.mjs';import {emptyMetrics} from '../metrics.mjs';
const fx=()=>{const metrics=emptyMetrics('2026-12-07');metrics.sections[0].rows=[{label:'전체 회원',platform:'닥터빌',value:65830,previous:65738,unit:'명'},{label:'전체 회원',platform:'팜빌',value:13958,previous:13907,unit:'명'}];
 const r1={id:'c1',user_id:'a',week_start:'2026-12-07',status:'submitted',items:[
  {id:'T1',title:'출석체크 기획',project:'플랫폼 신규',service:'팜빌',progress:60,state:'진행',target_date:'2026-12-20',week_done:'문항 검토\n개발 협의',next_todo:'개발 착수'},
  {id:'T2',title:'자동메일',project:'AX/업무 효율화',service:'닥터빌',progress:85,state:'진행',target_date:'2026-12-24',week_done:'테스트 발송',next_todo:'피드백 반영'},
  {id:'T3',title:'이벤트 운영',project:'플랫폼 운영',service:'닥터빌',progress:90,state:'진행',target_date:'2026-12-31',week_done:'콘서트 개최',next_todo:'포인트 처리'},
  {id:'T4',title:'라이브세미나',project:'콘텐츠 신규',service:'닥터빌',progress:25,state:'진행',week_done:'기획 정리',next_todo:'화면 기획'}],
  issues:'1. 설문 개선 1) 저장 오류 개선 배포 (12.02) 2) url 접속 제한 2. 제로샵 배너 게재(12/2)',next_plan:'1. 설문 개선사항 배포 (12.9) 2. 유튜브 활성화 방안 공유'};
 return {id:'d1',week:'2026-12-07',created_at:'2026-12-15T00:48:00Z',author:'오정인',members:[{id:'a',name:'가나다'}],reports:[r1],metrics,highlights:[],task_meta:{'c1#0':{prev_week:'2026-11-30',prev_progress:60,prev_target:'2026-12-20',stalled:true,stall_reason:'회신 지연'}}};};
test('주요 업무는 플랫폼별로, 그 안에서 신규·운영·AX로 나눈다',()=>{
 assert.deepEqual(['플랫폼 신규','콘텐츠 운영','AX/업무 효율화','AX/신규','기타',''].map(workClass),['신규','운영','AX','AX','기타','기타']);
 const t=tasksText(fx()),L=t.split('\n');
 assert.ok(L.indexOf('[닥터빌]')<L.indexOf('[팜빌]'));const dv=L.slice(L.indexOf('[닥터빌]'),L.indexOf('[팜빌]')).filter(l=>/^\d+\. /.test(l));assert.deepEqual(dv,['1. 신규 (1건)','2. 운영 (1건)','3. AX (1건)']);
 assert.match(t,/1\) 출석체크 기획 \(플랫폼 신규 · 가나다 · 진행 60% · 2026\.12\.07 ~ 2026\.12\.20\)\n※ 진척 정체 · 전주\(2026-11-30\)와 같은 60% — 사유: 회신 지연\n한 일\n\(1\) 문항 검토\n\(2\) 개발 협의\n할 일\n\(1\) 개발 착수/);
 assert.ok(!/외 \d+건|…/.test(t),'주요 업무에 외 N건·말줄임 없음');
 const kinds=parseReportText(t).map(l=>l.k);assert.ok(kinds.includes('cat')&&kinds.includes('goal')&&kinds.includes('work')&&kinds.includes('label')&&kinds.includes('item')&&kinds.includes('note'));
});
test('주요 업무 외는 항목별로 요약해 한 일·할 일로 정리한다(GPT 주제별 요약 우선)',()=>{
 assert.deepEqual(splitItems('1. 설문 개선 1) 저장 오류 2) url 제한 2. 배너 게재'),['설문 개선 1) 저장 오류 2) url 제한','배너 게재']);
 assert.deepEqual(splitItems('[콘텐츠 운영] 1. 강의 진행 2. 강의 준비 [콘텐츠 신규] 1. 오프라인 세미나'),['[콘텐츠 운영] 강의 진행','[콘텐츠 운영] 강의 준비','[콘텐츠 신규] 오프라인 세미나']);
 assert.equal(notesText(fx()),'1) 가나다\n한 일\n(1) 설문 개선 1) 저장 오류 개선 배포 (12.02) 2) url 접속 제한\n(2) 제로샵 배너 게재(12/2)\n할 일\n(1) 설문 개선사항 배포 (12.9)\n(2) 유튜브 활성화 방안 공유');
 const s=fx();s.ai_summary={issues:[{topic:'설문 개선',summary:'저장 오류를 개선해 배포했습니다.',report_ids:['c1']}],plans:[{topic:'배포',summary:'개선사항을 배포할 예정입니다.',report_ids:['c1']}],tasks:[]};
 assert.equal(notesText(s),'한 일\n(1) 설문 개선 : 저장 오류를 개선해 배포했습니다. (가나다)\n할 일\n(1) 배포 : 개선사항을 배포할 예정입니다. (가나다)');
});
test('참고자료는 초안에만 있고, 저장되는 보고서·PDF·Word·Excel에서는 빠진다',()=>{
 const s=fx(),m=weeklyDraftModel(s,{now:new Date('2026-12-18T01:00:00Z')});
 assert.equal(m.dateLine,'보고일 : 2026년 12월 18일');assert.deepEqual(m.sections.map(x=>x.title),['1. 주요 지표','2. 주요 보고 내용','3. 주요 업무','4. 주요 업무 외']);assert.ok(m.appendix.length>=3);
 const draft=weeklyBody(s,{model:m,draft:true});assert.match(draft,/■ 참고자료/);assert.match(draft,/주요 업무 목록/);
 const fin=finalReportModel(m);assert.ok(!('appendix' in fin));const saved={...s,report_model:fin},html=weeklyBody(saved);
 assert.ok(!html.includes('참고자료')&&!html.includes('주요 업무 목록'));assert.match(html,/■ 보고요약/);assert.match(html,/metric-platforms/,'지표는 닥터빌·팜빌 나란히 유지');
 const blocks=weeklyDocModel(saved).blocks,text=blocks.map(b=>b.t==='table'?[...b.head,...b.rows.flat().map(cellText)].join(' '):b.t==='columns'?b.cols.map(c=>c.title).join(' '):blockText(b)).join('\n');
 assert.ok(!text.includes('참고자료')&&!text.includes('주요 업무 목록'));assert.ok(blocks.some(b=>b.t==='columns'&&b.cols.map(c=>c.title).join()==='닥터빌,팜빌'));assert.ok(blocks.some(b=>b.t==='box'));assert.ok(blocks.some(b=>b.t==='h3'&&b.text==='[닥터빌]'));
 const xl=JSON.stringify(weeklyExcelLayout(saved));assert.ok(!xl.includes('참고자료'));assert.match(xl,/\[팜빌\]/);assert.match(xl,/p_label/);
 // 편집한 문구가 그대로 저장본·출력에 반영
 fin.sections[2].body='[닥터빌]\n1. 신규 (1건)\n1) 편집한 업무 제목';const html2=weeklyBody({...s,report_model:fin});assert.match(html2,/편집한 업무 제목/);assert.ok(weeklyDocModel({...s,report_model:fin}).blocks.some(b=>b.text==='1) 편집한 업무 제목'));
});
test('생성 화면: 팜빌 협업 관리 방식(목록·보기 → + 보고서 생성 → 초안 편집·미리보기 → 저장), 초안은 저장소에서 빠진다',async()=>{
 const app=await readFile(new URL('../app.js',import.meta.url),'utf8'),portalSrc=await readFile(new URL('../build.mjs',import.meta.url),'utf8');
 assert.match(app,/id="pv-new"[^>]*>\+ 보고서 생성<\/button>/);assert.match(app,/>초안 만들기<\/button>/);assert.match(app,/id="wd-save" class="btn primary">'\+\(isNew\?'보고서 저장':'저장'\)/);assert.match(app,/id="wd-toggle"/);assert.match(app,/id="wd-regen"[^>]*>초안 다시 만들기/);assert.match(app,/id="wd-addsec">\+ 섹션 추가/);
 assert.match(app,/details:\{report_model:model,draft:false\}/);assert.match(app,/function splitDrafts\(list\)\{summaryDocs=list\.filter\(d=>d\.kind==='summary'\);list=list\.filter\(d=>d\.kind!=='summary'\);draftDocs=list\.filter\(d=>d\.snapshot\?\.draft===true\);return list\.filter\(d=>d\.snapshot\?\.draft!==true\);\}/);
 for(const m of ['weekly-draft.mjs','report-text.mjs'])assert.ok(portalSrc.includes("'"+m+"'"),m);
});
