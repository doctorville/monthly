// 주간 업무성과 보고서 초안 — 팜빌 협업 관리 보고서 초안 방식
// 생성 → 초안(편집·미리보기) → 보고서 저장. 참고자료(appendix)는 초안에만 있고 저장되는 보고서에서는 빠집니다.
// 구성: ■ 보고요약 · 1. 주요 지표(닥터빌·팜빌 나란히, 원본 수치 자동) · 2. 주요 보고 내용(완료·일정/진척 변동 업무 자동) · 3. 주요 업무(플랫폼 → 신규·운영·AX) · 4. 주요 업무 외(항목별 한 일·할 일)
import {dayShift} from './metrics.mjs?v=20261118-ia';
import {weeklyStats,weeklyTaskRows,taskSummary,serviceOf,serviceOrder,taskFlags,weeklyReportTitles,weeklyOverview} from './weekly.mjs?v=20261118-ia';

export const workClasses=['신규','운영','AX','기타'];
// 업무 분야(예: 플랫폼 신규, 콘텐츠 운영, AX/업무 효율화) → 신규·운영·AX
export const workClass=project=>{const v=String(project||'');return /AX/i.test(v)?'AX':/신규/.test(v)?'신규':/운영/.test(v)?'운영':'기타';};
const platformRank=v=>{const n=serviceOrder.indexOf(v);return v==='서비스 미지정'?99:n<0?50:n;};
export const platformsOf=rows=>[...new Set(rows.map(serviceOf))].sort((a,b)=>platformRank(a)-platformRank(b)||a.localeCompare(b,'ko'));
const dot=d=>String(d||'').replaceAll('-','.');
const clip=(v,n)=>{const t=String(v??'').replace(/\s+/g,' ').trim();return t.length>n?t.slice(0,n-1)+'…':t;};
// 요약 글을 (1) 항목 줄로
const itemsOf=text=>String(text||'').split('\n').map(x=>x.replace(/^\s*(?:[-•·]|\(\d+\)|\d+[.)])\s*/,'').trim()).filter(x=>x&&x!=='없음');
const numbered=list=>list.map((x,i)=>'('+(i+1)+') '+x);
function taskLines(s,i,n,{withPlatform=false}={}){
 const sum=taskSummary(s,i),head=n+') '+i.title+' ('+[withPlatform?serviceOf(i)+' · '+workClass(i.project):i.project||'업무 분야 미지정',i.ownerName,(i.state||'진행')+' '+(i.progress??0)+'%',(i.start?dot(i.start)+' ~ ':'')+(i.target_date?dot(i.target_date):'목표 미정')].join(' · ')+')';
 const out=[head];
 for(const f of taskFlags(s,i))out.push('※ '+f.text+' — 사유: '+(f.reason||'미입력'));
 const done=itemsOf(sum.done),todo=itemsOf(sum.todo);
 if(done.length)out.push('한 일',...numbered(done));
 if(todo.length)out.push('할 일',...numbered(todo));
 return out;
}
// 2. 주요 보고 내용(자동): 1) 이번 주 완료 업무 · 2) 일정·진척 변동 업무(사유는 팀원이 주간 업무 작성 때 입력). 초안에서 자유롭게 고칩니다.
const byPlatform=list=>[...list].sort((a,b)=>platformRank(serviceOf(a))-platformRank(serviceOf(b))||serviceOf(a).localeCompare(serviceOf(b),'ko')||a.ownerName.localeCompare(b.ownerName,'ko'));
export function highlightText(s){const rows=weeklyTaskRows(s),done=byPlatform(rows.filter(i=>i.state==='완료'||Number(i.progress)>=100)),moved=byPlatform(rows.filter(i=>taskFlags(s,i).length));
 if(!done.length&&!moved.length)return '이번 주 완료 업무와 일정·진척 변동 업무가 없음';const L=[];
 if(done.length){L.push('1) 완료 업무 ('+done.length+'건)',...done.map((i,n)=>'('+(n+1)+') ['+serviceOf(i)+'] '+i.title+' ('+i.ownerName+(i.target_date?' · 목표 '+dot(i.target_date):'')+')'));}
 if(moved.length){if(L.length)L.push('');L.push((done.length?'2':'1')+') 일정·진척 변동 업무 ('+moved.length+'건)');moved.forEach((i,n)=>{L.push('('+(n+1)+') ['+serviceOf(i)+'] '+i.title+' ('+i.ownerName+' · '+(i.state||'진행')+' '+(i.progress??0)+'%)');for(const f of taskFlags(s,i))L.push('- '+f.text+' — 사유: '+(f.reason||'미입력'));});}
 return L.join('\n');}
// 3. 주요 업무: [플랫폼] → 1. 신규 / 2. 운영 / 3. AX → 1) 업무
export function tasksText(s){const rows=weeklyTaskRows(s);if(!rows.length)return '입력된 주요 업무 없음';const L=[];
 for(const p of platformsOf(rows)){const inP=rows.filter(i=>serviceOf(i)===p);if(L.length)L.push('');L.push('['+p+']');let c=0;
  for(const k of workClasses){const list=inP.filter(i=>workClass(i.project)===k);if(!list.length)continue;L.push(++c+'. '+k+' ('+list.length+'건)');list.forEach((i,n)=>L.push(...taskLines(s,i,n+1)));}}
 return L.join('\n');}
// 주요 업무 외 원문을 항목(1. / - / [분류])별로 나눕니다(요약이 없을 때 사용)
export function splitItems(text){const src=String(text||'').replace(/\r/g,'').trim();if(!src)return [];let parts=src.split('\n').map(x=>x.trim()).filter(Boolean);
 if(parts.length===1)parts=src.split(/\s+(?=(?:\d{1,2}\.\s|-\s|\[[^\]]{1,20}\]))/).map(x=>x.trim()).filter(Boolean);
 const out=[];let tag='';for(const p of parts){const m=/^\[([^\]]{1,20})\]\s*(.*)$/.exec(p);if(m){tag=m[1];if(m[2])out.push(clip('['+tag+'] '+m[2].replace(/^(?:\d{1,2}\.|-)\s*/,''),160));continue;}
  const body=p.replace(/^(?:\d{1,2}\.|-|•|·)\s*/,'');if(/^(?:\d{1,2}\)|\(\d{1,2}\))/.test(p)&&out.length){out[out.length-1]=clip(out[out.length-1]+' · '+body,160);continue;}out.push(clip((tag?'['+tag+'] ':'')+body,160));}
 return out;}
// 4. 주요 업무 외: GPT 주제별 요약(issues·plans)이 있으면 그것으로, 없으면 팀원별 원문을 항목별로 요약
export function notesText(s){const who=ids=>[...new Set((ids||[]).map(id=>s.reports.find(r=>r.id===id)).filter(Boolean).map(r=>s.members.find(m=>m.id===r.user_id)?.name).filter(Boolean))].join('·');
 const ai=s.ai_summary,rowsOf=list=>(Array.isArray(list)?list:[]).map(r=>clip((r.topic?r.topic+' : ':'')+String(r.summary||'').trim(),300)+(who(r.report_ids)?' ('+who(r.report_ids)+')':'')).filter(x=>x.trim());
 const aiDone=rowsOf(ai?.issues),aiTodo=rowsOf(ai?.plans);
 if(aiDone.length||aiTodo.length){const L=[];if(aiDone.length)L.push('한 일',...numbered(aiDone));if(aiTodo.length)L.push('할 일',...numbered(aiTodo));return L.join('\n');}
 const person=id=>s.members.find(m=>m.id===id)?.name||'알 수 없는 팀원';const L=[];let n=0;
 for(const r of [...s.reports].sort((a,b)=>person(a.user_id).localeCompare(person(b.user_id),'ko'))){const done=splitItems(r.issues),todo=splitItems(r.next_plan);if(!done.length&&!todo.length)continue;if(L.length)L.push('');L.push(++n+') '+person(r.user_id));if(done.length)L.push('한 일',...numbered(done));if(todo.length)L.push('할 일',...numbered(todo));}
 return L.length?L.join('\n'):'작성된 주요 업무 외 내용 없음';}
function summaryLines(s){const ov=weeklyOverview(s);if(ov.status==='ready'&&ov.rows.length)return ov.rows.flatMap(r=>r.text.split('\n')).map(x=>x.trim()).filter(Boolean).slice(0,9);
 const st=weeklyStats(s),rows=weeklyTaskRows(s),flags=rows.flatMap(i=>taskFlags(s,i)),L=[];
 L.push('보고 기간('+dot(s.week)+' ~ '+dot(dayShift(s.week,6))+') 보고 인원 '+st.people+'명'+(st.members?'/'+st.members+'명':'')+', 주요 업무 '+st.items+'건(완료 '+st.done+', 진행 '+st.doing+', 보류 '+st.hold+')임');
 const byP=platformsOf(rows).map(p=>p+' '+rows.filter(i=>serviceOf(i)===p).length+'건');if(byP.length>1)L.push('플랫폼별 주요 업무는 '+byP.join(', ')+'임');
 const done=rows.filter(i=>i.state==='완료'||Number(i.progress)>=100);if(done.length)L.push('완료 업무는 '+done.slice(0,3).map(i=>i.title).join(', ')+(done.length>3?' 외 '+(done.length-3)+'건':'')+'임');
 const stall=flags.filter(f=>f.kind==='stall').length,date=flags.filter(f=>f.kind==='date').length;if(stall||date)L.push('진척 정체·감소 '+stall+'건, 목표일정 변경 '+date+'건은 사유를 함께 기재함');
 return L;}
export function weeklyDraftModel(s,{now=new Date(),title}={}){
 const st=weeklyStats(s),rows=weeklyTaskRows(s),person=id=>s.members.find(m=>m.id===id)?.name||'알 수 없는 팀원';
 const today=new Date(now.getTime()+9*3600e3),dateLine='보고일 : '+today.getUTCFullYear()+'년 '+(today.getUTCMonth()+1)+'월 '+today.getUTCDate()+'일';
 const sections=[{key:'metrics',title:weeklyReportTitles[0],body:''},{key:'highlights',title:weeklyReportTitles[1],body:highlightText(s)},{key:'tasks',title:weeklyReportTitles[2],body:tasksText(s)},{key:'notes',title:weeklyReportTitles[3],body:notesText(s)}];
 const appendix=[];
 if(rows.length)appendix.push({title:'주요 업무 목록',head:['플랫폼','분류','업무 분야','업무','담당자','상태','진행률','기간'],rows:rows.map(i=>[serviceOf(i),workClass(i.project),i.project||'',i.title,i.ownerName,i.state||'',(i.progress??0)+'%',(i.start?dot(i.start):'')+' ~ '+(i.target_date?dot(i.target_date):'미정')])});
 if(rows.length)appendix.push({title:'주간 보고 원문 · 주요 업무',head:['담당자','업무','금주 한 일','차주 할 일'],rows:rows.map(i=>[i.ownerName,i.title,clip(i.week_done||i.result||'',300),clip(i.next_todo||'',300)])});
 const extra=s.reports.filter(r=>String(r.issues||'').trim()||String(r.next_plan||'').trim());
 if(extra.length)appendix.push({title:'주간 보고 원문 · 주요 업무 외',head:['담당자','주요 업무 외 한 일','주요 업무 외 할 일'],rows:extra.map(r=>[person(r.user_id),clip(r.issues,600),clip(r.next_plan,600)])});
 appendix.push({title:'취합 원본 보고',head:['팀원','원본 보고 주간','최종 수정'],rows:s.reports.map(r=>[person(r.user_id),r.week_start+(r.week_start<s.week?' (이전 주 보고)':''),r.updated_at?new Date(r.updated_at).toLocaleString('ko-KR',{timeZone:'Asia/Seoul'}):'미기록'])});
 return {v:1,title:String(title||'').trim()||'주간 업무성과 보고 ('+dot(s.week)+' ~ '+dot(dayShift(s.week,6))+')',dateLine,metaLine:'보고기간 : '+dot(s.week)+' ~ '+dot(dayShift(s.week,6))+' · 작성 : '+(s.author||'')+' · 보고 인원 '+st.people+'명'+(st.members?' / '+st.members+'명':'')+' · 주요 업무 '+st.items+'건',summary:summaryLines(s),sections,appendix};
}
// 저장되는 보고서: 참고자료를 빼고 글자 수를 제한합니다.
export function finalReportModel(m){const t=(v,n)=>String(v??'').slice(0,n);return {v:1,title:t(m.title,200),dateLine:t(m.dateLine,200),metaLine:t(m.metaLine,300),summary:(m.summary||[]).map(x=>t(x,1000)).filter(x=>x.trim()).slice(0,20),sections:(m.sections||[]).slice(0,12).map(x=>({key:t(x.key,20),title:t(x.title,200),body:t(x.body,30000)}))};}
