// 주간 업무성과 리포트의 "문서 구조"를 화면(weeklyBody)과 같은 순서·같은 문구로 만든 모델입니다.
// Word·Excel 출력은 이 모델을 그대로 옮겨, 생성된 리포트와 같은 구성(1. 주요 지표 → 2. 주요 보고 내용 → 3. 주요 업무 → 4. 주요 업무 외)으로 나옵니다.
// 블록 종류
//  hero{eyebrow,title,meta} · period{text} · muted{text} · note{text} · stats{items:[[이름,값]]} · h2/h3/h4/h5{text,count?}
//  table{kind,widths:[%],head:[...],rows:[[셀]],empty?}  셀 = 문자열 또는 {lines:[{text,bold?,muted?}],flags?:[{kind,text,reason}]}
//  columns{cols:[{title,blocks:[...]}]}  (닥터빌·팜빌 나란히) · chart{title,weeks,values,color}
import {emptyMetrics,numberedMetricTitles,dayShift,metricRows,trendChartSVG} from './metrics.mjs?v=20261118-ia';
import {weeklyStats,weeklyReportTitles,weeklyTaskRows,weeklyWorkNotes,highlightRows,taskSummary,serviceOf,taskFlags} from './weekly.mjs?v=20261118-ia';
import {parseReportText} from './report-text.mjs?v=20261118-ia';

const flagsOf=(s,i)=>taskFlags(s,i).map(f=>({kind:f.kind,text:f.text,reason:f.reason||''}));
export const blockText=b=>b.t==='doctitle'||b.t==='right'?b.text:b.t==='box'?[b.title,...b.lines].join('\n'):b.text||'';
export const cellText=c=>typeof c==='string'?c:[...(c.lines||[]).map(l=>l.text),...(c.flags||[]).map(f=>f.text+'\n사유: '+(f.reason||'미입력'))].join('\n');

function metricDetails(part,platform){
 const list=part.platform_details?part.platform_details.filter(p=>p.platform===platform):(part.platform||'닥터빌')===platform?[part]:[];
 return list.filter(p=>p.detail_headers).flatMap(p=>[{t:'h5',text:p.detail_title||'상세'},{t:'table',kind:'detail',widths:p.detail_headers.map(()=>100/p.detail_headers.length),head:p.detail_headers.map(String),rows:(p.detail_rows||[]).map(r=>p.detail_headers.map((_,i)=>String(r[i]??''))),empty:'해당 기간 상세 자료 없음'}]);
}
function metricBlocks(s,includeMetadata,num='1'){
 const summary=s.metrics||emptyMetrics(s.week),out=[{t:'h2',text:num?num+'. 주요 지표':'주요 지표'}];
 numberedMetricTitles(num).forEach((title,i)=>{
  const part=summary.sections?.[i]||{};
  out.push({t:'h3',text:title},{t:'muted',text:'집계 기간: '+(part.period||s.week+' ~ '+dayShift(s.week,6))});
  out.push({t:'columns',cols:['닥터빌','팜빌'].map(platform=>{
   const blocks=[{t:'table',kind:'metric',widths:[31,17,17,35],head:['지표명','전주 값','금주 값','증감 비교'],rows:metricRows(summary,i,platform)}];
   const trend=i===0?part.trends?.[platform]:null;
   if(trend){blocks.push({t:'chart',title:'MAU 추이 (최근 '+trend.weeks.length+'주)',weeks:trend.weeks,values:trend.mau,color:'#626EE6'},{t:'chart',title:'DAU 추이 (최근 '+trend.weeks.length+'주)',weeks:trend.weeks,values:trend.dau,color:'#2F9E6E'},{t:'muted',text:'그래프 기준: '+trend.source+' · 주 단위(월요일 시작) · 세로축 0부터'});}
   blocks.push(...metricDetails(part,platform));
   if(includeMetadata){if(part.platform_notes?.[platform])blocks.push({t:'muted',text:part.platform_notes[platform]});}
   return {title:platform,blocks};
  })});
  if(includeMetadata&&part.note)out.push({t:'note',text:part.note});
 });
 if(includeMetadata)out.push({t:'muted',text:'지표 조회: '+(summary.fetched_at||'미조회')});
 return out;
}
const stateText=i=>i.state||'';
// 초안 방식으로 저장한 보고서(report_model) → 블록. box{title,lines} · p{style:work|sub|label|item|bul|note|plain,text}
const textStyle={work:'work',sub:'work',label:'label',item:'item',num:'item',bul:'bul',note:'note',p:'plain'};
export function textBlocks(text){return parseReportText(text).filter(l=>l.k!=='gap').map(l=>l.k==='cat'?{t:'h3',text:l.t}:l.k==='goal'?{t:'h4',text:l.t}:{t:'p',style:textStyle[l.k]||'plain',text:l.t});}
function reportModelBlocks(s,m,includeMetadata){const blocks=[{t:'doctitle',text:m.title||'주간 업무성과 보고'}];if(m.dateLine)blocks.push({t:'right',text:m.dateLine});if(m.metaLine)blocks.push({t:'right',text:m.metaLine});
 const sum=(m.summary||[]).filter(x=>String(x).trim());if(sum.length)blocks.push({t:'box',title:'■ 보고요약',lines:sum.map((x,i)=>(i+1)+'. '+x)});
 for(const x of m.sections||[]){if(x.key==='metrics')blocks.push(...metricBlocks(s,includeMetadata,(/^\s*(\d+)\s*\./.exec(String(x.title||''))||[])[1]||''));else blocks.push({t:'h2',text:x.title});blocks.push(...textBlocks(x.body));}
 return {title:m.title||s.week+' 주간 업무성과 보고',blocks};}
export function weeklyDocModel(s,{includeMetadata=false}={}){
 if(s.report_model)return reportModelBlocks(s,s.report_model,includeMetadata);
 const stats=weeklyStats(s),blocks=[];
 blocks.push({t:'hero',eyebrow:'DOCTORVILLE · WEEKLY REPORT',title:'주간 업무성과 리포트',meta:'생성: '+new Date(s.created_at).toLocaleString('ko-KR',{timeZone:'Asia/Seoul'})+' · 작성: '+(s.author||'')});
 blocks.push({t:'period',text:s.week+' ~ '+dayShift(s.week,6)},{t:'muted',text:'주간 보고 제출 마감: '+dayShift(s.week,4)+' 금요일'});
 blocks.push({t:'stats',items:[['보고 인원',stats.people+'명'+(stats.members?' / '+stats.members+'명':'')],['주요 업무',stats.items+'건'],['완료',stats.done+'건'],['진행 · 보류',stats.doing+'건 · '+stats.hold+'건']]});
 blocks.push(...metricBlocks(s,includeMetadata));
 // 2. 주요 보고 내용
 const picked=highlightRows(s);blocks.push({t:'h2',text:weeklyReportTitles[1]});
 if(picked.length){
  blocks.push({t:'note',text:'금주 주요 업무 중 이슈로 선택한 '+picked.length+'건을 닥터빌 → 팜빌 순으로 정리했습니다. 금주 한 일·차주 할 일은 '+(picked.some(i=>taskSummary(s,i).source==='ai')?'GPT 요약':'원문 핵심 줄 요약')+'입니다.'});
  blocks.push({t:'table',kind:'highlight',widths:[11,8,19,8,10,22,22],head:['업무분야','서비스','업무내용','진행률','목표일정','금주 한 일','차주 할 일'],rows:picked.map(i=>{const sum=taskSummary(s,i);return [i.project||'업무 분야 미지정',serviceOf(i),{lines:[{text:i.title,bold:true},{text:i.ownerName,muted:true}],flags:flagsOf(s,i)},{lines:[{text:i.progress+'%'},{text:stateText(i),muted:true}]},i.target_date||'목표 미정',sum.done||'없음',sum.todo||'없음'];})});
 }else blocks.push({t:'muted',text:'선택한 주요 보고 내용이 없습니다. 리포트 생성 화면에서 이슈가 되는 업무를 골라주세요.'});
 // 3. 주요 업무
 const rows=weeklyTaskRows(s),groups=[...new Set(rows.map(i=>i.project||'업무 분야 미지정'))],aiTasks=(s.ai_summary?.tasks||[]).length>0;
 blocks.push({t:'h2',text:weeklyReportTitles[2]});
 if(rows.length){
  blocks.push({t:'note',text:'업무 분야 → 서비스별로 묶었습니다. 금주 한 일·차주 할 일은 '+(aiTasks?'GPT가 업무별 원문을 요약한 내용입니다(요약이 없는 업무는 원문 핵심 줄).':'업무별 원문에서 핵심 줄만 간추린 요약입니다.')});
  for(const g of groups){const list=rows.filter(i=>(i.project||'업무 분야 미지정')===g);blocks.push({t:'h3',text:g,count:list.length+'건'});
   for(const sv of [...new Set(list.map(serviceOf))]){const sub=list.filter(i=>serviceOf(i)===sv);blocks.push({t:'h4',text:sv,count:sub.length+'건'});
    blocks.push({t:'table',kind:'task',widths:[19,9,11,11,25,25],head:['업무내용','담당자','상태/진행률','기간','금주 한 일','차주 할 일'],rows:sub.map(i=>{const sum=taskSummary(s,i);return [{lines:[{text:i.title}],flags:flagsOf(s,i)},i.ownerName,stateText(i)+' / '+i.progress+'%',(i.start||'')+'\n→ '+(i.target_date||'목표 미정'),sum.done||'없음',sum.todo||'없음'];})});}}
 }else blocks.push({t:'muted',text:'입력된 주요 업무가 없습니다.'});
 // 4. 주요 업무 외
 const notes=weeklyWorkNotes(s);blocks.push({t:'h2',text:weeklyReportTitles[3]});
 blocks.push({t:'table',kind:'notes',widths:[14,43,43],head:['담당자','주요 업무 외 한 일','주요 업무 외 할 일'],rows:notes.map(n=>[n.name,n.done||'없음',n.todo||'없음']),empty:'작성된 내용이 없습니다.'});
 return {title:s.week+' 주간 업무성과 리포트',blocks};
}
// 그래프(SVG) — 화면과 같은 그림을 Word·Excel에 이미지로 넣을 때 씁니다.
export const chartSVG=b=>trendChartSVG(b.title,b.weeks,b.values,b.color);
