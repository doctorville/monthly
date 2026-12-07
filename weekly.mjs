import {aiNotes} from './report-ai.mjs?v=20261118-ia';
export function reporterNotes(s,field){const people=new Map();for(const r of s.reports){if(!people.has(r.user_id))people.set(r.user_id,[]);const value=String(r[field]||'').split(/\r?\n/).map(line=>line.replace(/^\s*(?:[•●○▪▫◦∙·‣⁃]+\s*|[-*]\s+)/u,'').trim()).filter(Boolean).join('\n');if(value&&!people.get(r.user_id).includes(value))people.get(r.user_id).push(value)}return [...people].map(([id,values])=>({name:s.members.find(m=>m.id===id)?.name||'알 수 없는 팀원',team:s.members.find(m=>m.id===id)?.team||'',text:values.join('\n')||'없음'}))}
import {reportStyles} from './report-design.mjs?v=20261118-ia';
import {metricsBody,dayShift} from './metrics.mjs?v=20261118-ia';
import {escapeHTML as e,latestTeamReports} from './core.mjs?v=20261118-ia';
export function weeklySnapshot(reports,members,week,author){
 const selected=latestTeamReports(reports,week);
 if(!selected.length)throw Error('선택한 주간까지 제출된 보고가 없습니다.');
 return {version:1,id:crypto.randomUUID(),week,created_at:new Date().toISOString(),author,members:structuredClone(members.map(({id,name,team})=>({id,name,team}))),reports:structuredClone(selected)};
}
export function groupedNotes(reports,field){
 const groups=new Map();
 for(const r of reports){let category='일반';for(let line of String(r[field]||'').split(/\r?\n/)){line=line.trim();if(!line||/^(없음|해당 없음|-)$/u.test(line))continue;
 const heading=line.match(/^\[([^\]]+)\]\s*(.*)$/u)||line.match(/^([^:：]{1,50})[:：]\s*(.*)$/u);
 if(heading){category=heading[1].trim();line=heading[2].trim();if(!line)continue;}
 if(!groups.has(category))groups.set(category,new Map());const key=line.replace(/\s+/g,' ').trim(),entries=groups.get(category);if(!entries.has(key))entries.set(key,{text:line,owners:new Set()});entries.get(key).owners.add(r.user_id);
 }}return [...groups].map(([category,entries])=>({category,entries:[...entries.values()].map(x=>({...x,owners:[...x.owners]}))}));
}
export const overviewAreas=['주요 지표','주요 업무','금주 이슈 및 대응'];
// 1. 보고서 요약: GPT가 작성한 영역별 핵심 요약을 구분 순서대로 묶습니다.
export function weeklyOverview(s){const ai=s.ai_summary;if(!ai)return {status:'pending',rows:[]};if(!Array.isArray(ai.overview))return {status:'legacy',rows:[]};return {status:'ready',rows:overviewAreas.map(area=>({area,text:ai.overview.filter(r=>r.area===area).map(r=>String(r.summary||'').trim()).filter(Boolean).join('\n')})).filter(r=>r.text)};}
export function overviewMessage(status){return status==='legacy'?'이 문서는 핵심 요약 기능 이전에 생성되었습니다. 통합 문서를 다시 생성하면 핵심 요약이 포함됩니다.':status==='pending'?'핵심 요약이 아직 생성되지 않았습니다. 통합 문서를 생성하면 주요 지표·주요 업무·금주 이슈를 요약합니다.':'요약할 내용이 없습니다.';}
export const weeklySectionTitles=['1. 보고서 요약','2. 주요 지표','3. 주요 업무','4. 금주 이슈 및 대응','5. 차주 계획'];
export function weeklyStats(s){const items=s.reports.flatMap(r=>r.items||[]),count=state=>items.filter(i=>i.state===state).length;return {people:new Set(s.reports.map(r=>r.user_id)).size,members:(s.members||[]).length,items:items.length,done:count('완료'),doing:count('진행'),hold:count('보류')};}
const weeklyExtraStyles='.weekly-report .report-group{font-size:15px;margin:18px 0 8px;color:#1E1E1E}.weekly-report .report-service{font-size:13px;margin:12px 0 6px 2px;color:#4B55C4;border-left:3px solid #626EE6;padding-left:8px}.weekly-report .report-service span{font-size:12px;font-weight:400}.weekly-report .report-group span{font-size:12px;font-weight:400}.weekly-report .work-notes-table td{vertical-align:top}.weekly-report .work-notes-table td.detail{white-space:pre-wrap}';
export const weeklyReportTitles=['1. 주요 지표','2. 금주 주요 업무','3. 한 일 · 할 일'];
// 금주 주요 업무: 업무 분야 → 담당자 순, 시작일이 없으면 보고 주간부터
// 업무별 금주 한 일(예전 보고처럼 금주 한 일이 비어 있으면 주요 성과를 표시)
export const taskDone=i=>String(i.week_done||'').trim()||(String(i.result||'').trim()?'[주요 성과] '+String(i.result).trim():'');
// 서비스 표시 순서(나머지는 가나다순, 미지정은 맨 뒤)
export const serviceOrder=['닥터빌','팜빌','배터빌','공통'];
export const serviceOf=i=>String(i.service||'').trim()||'서비스 미지정';
const serviceRank=v=>{const n=serviceOrder.indexOf(v);return v==='서비스 미지정'?99:n<0?50:n;};
export function weeklyTaskRows(s){const person=id=>s.members.find(m=>m.id===id)||{name:'알 수 없는 팀원',team:''};return s.reports.flatMap(r=>(r.items||[]).map((i,n)=>({...i,key:String(r.id)+'#'+n,owner:r.user_id,ownerName:person(r.user_id).name,start:i.start_date||r.week_start}))).sort((a,b)=>String(a.project||'').localeCompare(String(b.project||''),'ko')||serviceRank(serviceOf(a))-serviceRank(serviceOf(b))||serviceOf(a).localeCompare(serviceOf(b),'ko')||a.ownerName.localeCompare(b.ownerName,'ko'));}
// 규칙 기반 요약: 글머리표·빈 줄·'없음'·중복을 빼고 앞의 핵심 줄만(줄당 길이 제한), 나머지는 '외 N건'
export function briefText(text,{lines=3,chars=90}={}){
 const seen=new Set(),list=String(text||'').split(/\r?\n/).map(l=>l.replace(/^\s*(?:[•●○▪▫◦∙·‣⁃]+\s*|[-*]\s+|\d+[.)]\s+)/u,'').replace(/\s+/g,' ').trim()).filter(l=>l&&!/^(없음|해당 ?없음|-)$/u.test(l)&&!seen.has(l)&&seen.add(l));
 const cut=l=>l.length>chars?l.slice(0,chars-1).trimEnd()+'…':l;
 return list.slice(0,lines).map(cut).join('\n')+(list.length>lines?'\n외 '+(list.length-lines)+'건':'');
}
// 업무별 금주 한 일·차주 할 일 요약: GPT 요약(ai_summary.tasks)이 있으면 그 문장, 없으면 규칙 기반 요약
export function taskSummary(s,row){const ai=(s.ai_summary?.tasks||[]).find(t=>t.task_key===row.key);return {done:String(ai?.done||'').trim()||briefText(taskDone(row)),todo:String(ai?.todo||'').trim()||briefText(row.next_todo),source:ai?'ai':'rule'};}
// 한 일 · 할 일: 담당자별로 주요 업무 외 한 일(issues)과 할 일(next_plan)을 나란히
// 한 일 · 할 일: 담당자별로 주요 업무마다 입력한 금주 한 일·차주 할 일([업무명])과 주요 업무 외 한 일·할 일([주요 업무 외])을 모두 모음
export function weeklyWorkNotes(s){const person=id=>s.members.find(m=>m.id===id)||{name:'알 수 없는 팀원',team:''};return s.reports.map(r=>{const items=r.items||[],tag=i=>'['+(String(i.title||'').trim()||'업무')+'] ',extra=v=>String(v||'').trim(),pick=f=>items.filter(i=>extra(i[f])).map(i=>tag(i)+extra(i[f]));const doneItems=pick('week_done'),todoItems=pick('next_todo'),issues=extra(r.issues),plan=extra(r.next_plan);const join=(list,other)=>list.length?[...list,...(other?['[주요 업무 외] '+other]:[])].join('\n'):other;return {name:person(r.user_id).name,team:person(r.user_id).team||'',done:join(doneItems,issues),todo:join(todoItems,plan)};}).filter(x=>x.done||x.todo).sort((a,b)=>a.name.localeCompare(b.name,'ko'));}
export function weeklyBody(s,{includeMetricMetadata=true}={}){
 const stats=weeklyStats(s),person=id=>s.members.find(m=>m.id===id)||{name:'알 수 없는 팀원',team:''};
 const sources='<p class="report-footnote">취합 기준: 선택 주간까지 팀원별 최신 제출본. 이전 주 보고는 원래 주간을 표시합니다.</p><div class="table-wrap"><table><thead><tr><th>팀원</th><th>원본 보고 주간</th><th>최종 수정</th></tr></thead><tbody>'+s.reports.map(r=>'<tr><td>'+e(person(r.user_id).name)+'</td><td>'+e(r.week_start)+(r.week_start<s.week?' · 이전 주 보고':'')+'</td><td>'+e(r.updated_at?new Date(r.updated_at).toLocaleString('ko-KR',{timeZone:'Asia/Seoul'}):'미기록')+'</td></tr>').join('')+'</tbody></table></div>';
 const stat=(label,value)=>'<p class="report-stat">'+label+'<strong>'+value+'</strong></p>';
 const intro='<section class="report-section report-intro"><p class="report-period">'+e(s.week)+' ~ '+e(dayShift(s.week,6))+'</p><p class="report-muted">주간 보고 제출 마감: '+e(dayShift(s.week,4))+' 금요일</p><div class="report-stats report-stats-4">'+stat('보고 인원',stats.people+'명'+(stats.members?' / '+stats.members+'명':''))+stat('주요 업무',stats.items+'건')+stat('완료',stats.done+'건')+stat('진행 · 보류',stats.doing+'건 · '+stats.hold+'건')+'</div><details class="report-original"><summary>펼쳐보기 · 취합 원본 보고 목록</summary>'+sources+'</details></section>';
 const rows=weeklyTaskRows(s),groups=[...new Set(rows.map(i=>i.project||'업무 분야 미지정'))],aiTasks=(s.ai_summary?.tasks||[]).length>0;
 const taskTable=list=>'<div class="table-wrap"><table class="task-report-table"><colgroup><col style="width:19%"><col style="width:9%"><col style="width:11%"><col style="width:11%"><col style="width:25%"><col style="width:25%"></colgroup><thead><tr><th>업무내용</th><th>담당자</th><th>상태/진행률</th><th>기간</th><th>금주 한 일</th><th>차주 할 일</th></tr></thead><tbody>'+list.map(i=>{const sum=taskSummary(s,i);return '<tr><td>'+e(i.title)+'</td><td>'+e(i.ownerName)+'</td><td><span class="report-state '+(i.state==='완료'?'done':i.state==='보류'?'hold':'')+'">'+e(i.state)+'</span> / '+e(i.progress)+'%</td><td>'+e(i.start)+'<br>→ '+e(i.target_date||'목표 미정')+'</td><td class="detail">'+e(sum.done||'없음')+'</td><td class="detail">'+e(sum.todo||'없음')+'</td></tr>';}).join('')+'</tbody></table></div>';
 const tasks='<section class="report-section"><h2>'+weeklyReportTitles[1]+'</h2>'+(rows.length?'<p class="report-footnote">업무 분야 → 서비스별로 묶었습니다. 금주 한 일·차주 할 일은 '+(aiTasks?'GPT가 업무별 원문을 요약한 내용입니다(요약이 없는 업무는 원문 핵심 줄).':'업무별 원문에서 핵심 줄만 간추린 요약입니다.')+'</p>'+groups.map(g=>{const list=rows.filter(i=>(i.project||'업무 분야 미지정')===g),services=[...new Set(list.map(serviceOf))];return '<h3 class="report-group">'+e(g)+' <span class="report-muted">'+list.length+'건</span></h3>'+services.map(sv=>{const sub=list.filter(i=>serviceOf(i)===sv);return '<h4 class="report-service">'+e(sv)+' <span class="report-muted">'+sub.length+'건</span></h4>'+taskTable(sub);}).join('');}).join(''):'<p class="report-muted">입력된 주요 업무가 없습니다.</p>')+'</section>';
 const notes=weeklyWorkNotes(s),work='<section class="report-section"><h2>'+weeklyReportTitles[2]+'</h2><div class="table-wrap"><table class="work-notes-table"><colgroup><col style="width:14%"><col style="width:43%"><col style="width:43%"></colgroup><thead><tr><th>담당자</th><th>한 일</th><th>할 일</th></tr></thead><tbody>'+(notes.length?notes.map(n=>'<tr><td>'+e(n.name)+'</td><td class="detail">'+e(n.done||'없음')+'</td><td class="detail">'+e(n.todo||'없음')+'</td></tr>').join(''):'<tr><td colspan="3">작성된 내용이 없습니다.</td></tr>')+'</tbody></table></div></section>';
 return '<style>'+reportStyles+weeklyExtraStyles+'</style><article class="weekly-report"><div class="report-hero"><p class="report-eyebrow">DOCTORVILLE · WEEKLY REPORT</p><h1>주간 업무성과 리포트</h1><p class="report-meta">생성: '+e(new Date(s.created_at).toLocaleString('ko-KR',{timeZone:'Asia/Seoul'}))+' · 작성: '+e(s.author)+'</p></div>'+intro+metricsBody(s,{includeMetadata:includeMetricMetadata,number:'1'})+tasks+work+'</article>';
}
export function weeklyFile(s){return `<!doctype html><html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${e(s.week)} 주간 업무성과 리포트</title><style>body{font:15px Arial,'Malgun Gothic',sans-serif;color:#182944;max-width:1100px;margin:40px auto;padding:20px}h1{border-bottom:3px solid #2464dd;padding-bottom:20px}section{margin:32px 0}table{border-collapse:collapse;width:100%}th,td{border:1px solid #dce5ef;padding:12px;text-align:left;vertical-align:top;white-space:pre-wrap;overflow-wrap:anywhere}th{background:#eef3fb}p{white-space:pre-wrap;line-height:1.7}li{margin:10px 0}.detail{white-space:pre-wrap}@media print{@page{size:A4;margin:14mm}body{margin:0;padding:0}tr{break-inside:avoid}}</style><body>${weeklyBody(s)}<script type="application/json" id="weekly-data">${JSON.stringify(s).replaceAll('<','\\u003c')}</script></body></html>`}
