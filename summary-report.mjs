// 주간업무요약 리포트 — 저장된 주간업무성과 리포트(리포트 저장소)를 기반으로, 주요 업무·주요 업무 외 구분 없이 항목별 한 일·할 일로 정리
// 기간 안의 주마다 마지막으로 저장된 주간 리포트의 본문(편집 내용 그대로)·지표·보고요약을 사용합니다.
// 구성: ■ 보고요약 · Ⅰ. 요약(1. 주요 지표 표 · 2. 업무 요약) · Ⅱ. 상세(1. 지표 상세 표 · 2. 업무 상세)
// 지표: 닥터빌·팜빌별 전체 회원수 / 회원수 증가 / 활동 회원수(WAU) / 포인트 적립 / 포인트 사용(실제 사용한 사용처만) / 비학술 세미나 현황
// 초안(브라우저 보관) → 편집 → 저장(report_documents kind='summary', save_summary_report RPC)
import {escapeHTML as e,monday} from './core.mjs?v=20261118-ia';
import {dayShift} from './metrics.mjs?v=20261118-ia';
import {serviceOrder,pvDocStyles} from './weekly.mjs?v=20261118-ia';
import {weeklyDraftModel,finalReportModel} from './weekly-draft.mjs?v=20261118-ia';
import {reportTextHTML,reportTextStyles,parseReportText} from './report-text.mjs?v=20261118-ia';
import {textBlocks} from './weekly-model.mjs?v=20261118-ia';

export const PLATFORMS=['닥터빌','팜빌'];
const dot=d=>String(d||'').replaceAll('-','.');
// 공백만 정리하고 내용은 자르지 않습니다('…'·'외 N건'으로 줄이지 않음)
const clip=v=>String(v??'').replace(/\s+/g,' ').trim();
const num=v=>{if(v===null||v===undefined||v==='')return null;const n=Number(String(v).replace(/[^\d.\-]/g,''));return Number.isFinite(n)&&/\d/.test(String(v))?n:null;};
const fmt=(v,unit='')=>v===null||v===undefined?'자료 없음':Math.round(v*10)/10===Math.round(v)?Math.round(v).toLocaleString('ko-KR')+unit:(Math.round(v*10)/10).toLocaleString('ko-KR')+unit;
// 선택 기간에 걸친 주(월요일) 목록
export function weeksInRange(start,end){const out=[];for(let w=monday(start);w<=end;w=dayShift(w,7))out.push(w);return out;}
export const periodText=(start,end)=>dot(start)+' ~ '+dot(end);

// ---- 지표: 주별 대시보드 DB 지표(loadDatabaseMetrics 결과)를 기간으로 합칩니다 ----
const find=(rows,p,re)=>(rows||[]).find(r=>r.platform===p&&re.test(String(r.label||'')));
const RE={total:/^전체 회원/,growth:/^신규 (회원|가입)$/,active:/^WAU/,earn:/^(포인트 적립|지급 포인트)$/,use:/^(포인트 사용|사용 포인트)$/};
const sumOf=list=>{const ns=list.filter(v=>v!==null&&v!==undefined);return ns.length?ns.reduce((a,b)=>a+b,0):null;};
export function summaryMetrics(list,{saved=false}={}){
 const weeks=(list||[]).filter(x=>x?.m).sort((a,b)=>a.week.localeCompare(b.week)),single=weeks.length===1,out={weeks:weeks.map(x=>x.week),single,platforms:{},notes:[]};
 for(const p of PLATFORMS){
  const row=(x,i,re)=>find(x.m.sections?.[i]?.rows,p,re),val=(x,i,re)=>num(row(x,i,re)?.value),prev=(x,i,re)=>num(row(x,i,re)?.previous);
  const last=weeks.at(-1),first=weeks[0];
  const item=(i,re,how)=>{if(!weeks.length)return {value:null,previous:null};const vs=weeks.map(x=>val(x,i,re));
   const value=how==='level'?(last?val(last,i,re):null):how==='avg'?(()=>{const ns=vs.filter(v=>v!==null);return ns.length?ns.reduce((a,b)=>a+b,0)/ns.length:null;})():sumOf(vs);
   return {value,previous:single?prev(first,i,re):null};};
  const useBy=new Map();
  for(const x of weeks){const d=(x.m.sections?.[2]?.platform_details||[]).find(v=>v.platform===p);for(const r of d?.detail_rows||[]){const amt=num(r[1]),cnt=num(r[3]);if(!amt)continue;const cur=useBy.get(r[0])||{name:String(r[0]),amount:0,count:0};cur.amount+=amt;cur.count+=cnt||0;useBy.set(r[0],cur);}}
  const sem={plan:null,done:null,signup:null,view:null,satisfaction:null,lectures:[]};
  for(const x of weeks){const rows=x.m.sections?.[1]?.rows||[],g=re=>num(find(rows,p,re)?.value);
   for(const [k,re] of [['plan',/^편성 건수$/],['done',/^완료 건수$/],['signup',/^신청자 수 합계$/],['view',/^시청자 수 합계$/]]){const v=g(re);if(v!==null)sem[k]=(sem[k]||0)+v;}
   const sat=g(/^평균 만족도$/);if(sat!==null)(sem._sat||=[]).push(sat);
   const d=(x.m.sections?.[1]?.platform_details||[]).find(v=>v.platform===p);for(const r of d?.detail_rows||[])sem.lectures.push(r.slice(0,6).map(c=>String(c??'')));}
  if(sem._sat?.length)sem.satisfaction=sem._sat.reduce((a,b)=>a+b,0)/sem._sat.length;delete sem._sat;
  out.platforms[p]={total:item(0,RE.total,'level'),growth:item(0,RE.growth,'sum'),active:item(0,RE.active,'avg'),earn:item(2,RE.earn,'sum'),use:item(2,RE.use,'sum'),useBy:[...useBy.values()].sort((a,b)=>b.amount-a.amount),seminar:sem};
 }
 const missing=PLATFORMS.flatMap(p=>['total','growth','active','earn','use'].filter(k=>out.platforms[p][k].value===null).map(k=>p+' '+metricLabel(k,single)));
 if(!weeks.length)out.notes.push(saved?'저장된 주간 리포트에 지표가 없습니다.':'지표를 불러오지 못했습니다(대시보드 DB 조회 권한·연결 확인).');else if(missing.length)out.notes.push((saved?'저장된 주간 리포트에 자료가 없는 항목: ':'대시보드 DB에 해당 기간 자료가 없는 항목: ')+missing.join(', ')+'.');
 if(!single&&weeks.length)out.notes.push('기간이 '+weeks.length+'주에 걸쳐 증가·적립·사용·세미나는 주별 합계, 전체 회원수는 마지막 주, 활동 회원수는 주 평균입니다.');
 return out;
}
const metricLabel=(k,single)=>({total:'전체 회원수',growth:'회원수 증가',active:single?'활동 회원수(WAU)':'활동 회원수(WAU 주 평균)',earn:'포인트 적립',use:'포인트 사용'}[k]);
const unitOf=k=>k==='earn'||k==='use'?'P':'명';
function compare(v,unit){if(v.value===null||v.previous===null||v.previous===undefined)return '';const d=v.value-v.previous;if(!d)return '전주 대비 변동 없음';return '전주 대비 '+(d>0?'▲ ':'▼ ')+fmt(Math.abs(d),unit)+(v.previous?' ('+(d>0?'+':'-')+(Math.abs(d)/v.previous*100).toFixed(1)+'%)':'');}
const cellOf=(v,unit)=>v.value===null?'자료 없음':fmt(v.value,unit)+(compare(v,unit)?'\n'+compare(v,unit):'');
const seminarCell=s=>s.plan===null&&s.done===null&&s.signup===null?'자료 없음':'편성 '+fmt(s.plan??0,'건')+' · 완료 '+fmt(s.done??0,'건')+'\n신청 '+fmt(s.signup??0,'명')+' · 시청 '+fmt(s.view??0,'명')+(s.satisfaction!==null?'\n평균 만족도 '+fmt(s.satisfaction,'점'):'');
// 요약 표: 지표 | 닥터빌 | 팜빌
export function summaryMetricTable(M){const P=M?.platforms||{},single=!!M?.single,rows=[];
 for(const k of ['total','growth','active','earn'])rows.push([metricLabel(k,single),...PLATFORMS.map(p=>P[p]?cellOf(P[p][k],unitOf(k)):'자료 없음')]);
 rows.push(['포인트 사용(사용처)',...PLATFORMS.map(p=>{const x=P[p];if(!x)return '자료 없음';const by=x.useBy.map(u=>u.name+' '+fmt(u.amount,'P'));return cellOf(x.use,'P')+(by.length?'\n'+by.join(' · '):'');})]);
 rows.push(['비학술 세미나 현황',...PLATFORMS.map(p=>P[p]?seminarCell(P[p].seminar):'자료 없음')]);
 return {head:['지표',...PLATFORMS],rows,widths:[22,39,39]};}
// 상세 표: 플랫폼별 지표 · 포인트 사용처 · 세미나 완료 강의
export function detailMetricTables(M){const P=M?.platforms||{},single=!!M?.single,out=[];
 for(const p of PLATFORMS){const x=P[p];if(!x)continue;
  out.push({title:p+' 지표',head:['지표','값','전주 대비'],widths:[30,30,40],rows:['total','growth','active','earn','use'].map(k=>[metricLabel(k,single),x[k].value===null?'자료 없음':fmt(x[k].value,unitOf(k)),compare(x[k],unitOf(k))||(single?'-':'기간 합산')])});
  out.push({title:p+' 포인트 사용처 (사용 실적이 있는 곳만)',head:['사용처','사용 포인트','사용 건수'],widths:[40,35,25],rows:x.useBy.map(u=>[u.name,fmt(u.amount,'P'),fmt(u.count,'건')]),empty:'해당 기간 포인트 사용 실적 자료 없음'});
  const s=x.seminar;out.push({title:p+' 비학술 세미나',head:['편성','완료','신청자 수','시청자 수','평균 만족도'],widths:[18,18,22,22,20],rows:s.plan===null&&s.done===null&&s.signup===null?[]:[[fmt(s.plan??0,'건'),fmt(s.done??0,'건'),fmt(s.signup??0,'명'),fmt(s.view??0,'명'),s.satisfaction===null?'-':fmt(s.satisfaction,'점')]],empty:'해당 기간 세미나 자료 없음'});
  if(s.lectures.length)out.push({title:p+' 완료 강의',head:['강의명','연자','신청자 수','시청자 수','만족도','유용도'],widths:[30,20,12,12,13,13],rows:s.lectures});}
 return out;}

// ---- 업무: 저장된 주간 리포트 본문을 항목으로 (주요 업무·주요 업무 외 구분 없이) ----
const lines=t=>String(t||'').replace(/\r/g,'').split('\n').map(x=>x.replace(/^\s*(?:[-•·]|\(\d+\)|\d+[.)])\s*/,'').trim()).filter(x=>x&&x!=='없음'&&x!=='-');
const platformOfText=t=>/팜빌/.test(t)?'팜빌':/닥터빌/.test(t)?'닥터빌':'공통';
const platformRank=p=>{const i=serviceOrder.indexOf(p);return i<0?50:i;};
// 같은 주제의 한 일·할 일을 묶기 위한 키(앞부분 핵심어)
const topicKey=t=>String(t).replace(/^\[[^\]]+\]\s*/,'').split(/\s*(?:[:：(（]| - | – |\d+\))\s*/)[0].replace(/\s+/g,'').slice(0,16);
const lineOf=t=>{const s=String(t).replace(/^\[[^\]]+\]\s*/,'');const m=/^[^:：]{1,40}[:：]\s*(.+)$/.exec(s);if(m)return clip(m[1]);const parts=s.split(/\s+\d{1,2}\)\s*/);return clip(parts.length>1&&parts[0]?parts.slice(1).join(' · '):s);};
const topicTitle=t=>{const s=String(t).replace(/^\[([^\]]+)\]\s*/,'$1 · ');return clip(s.split(/\s*(?:[:：]| - | – )\s*|\s+\d{1,2}\)\s*/)[0]);};
// '외 N건'·'외 N곳'으로 저장된 줄(이전 버전 요약)은 쓰지 않고, 같은 주 원본 보고에서 전체 줄을 채웁니다
const isOe=t=>/^외\s*\d+\s*(건|곳)$/.test(String(t).replace(/^-\s*/,'').trim());
const normTitle=t=>String(t).replace(/\s+/g,'').toLowerCase();
// "업무명 (분야 · 담당 · 진행 60% · 기간)" → 제목 / 메타
const splitMeta=t=>{const m=/^(.*\S)\s+\(([^()]*)\)$/.exec(t);return m&&m[2].includes('·')?{title:m[1].trim(),meta:m[2].trim()}:{title:t.trim(),meta:''};};
// 주마다 마지막으로 저장된 주간 리포트(초안 제외)
export function weeklyDocsInRange(documents,start,end){const weeks=new Set(weeksInRange(start,end)),by=new Map();
 for(const d of documents||[]){if(d.kind!=='weekly'||d.snapshot?.draft===true||!weeks.has(d.period))continue;const cur=by.get(d.period);if(!cur||String(d.created_at)>String(cur.created_at))by.set(d.period,d);}
 return [...by.values()].sort((a,b)=>a.period.localeCompare(b.period));}
// 저장된 보고서 본문: 초안 방식으로 저장한 report_model, 없으면(이전 저장본) 저장된 스냅샷으로 같은 형식을 만듭니다
export const savedModelOf=d=>d.snapshot?.report_model||finalReportModel(weeklyDraftModel(d.snapshot||{}));
function fillFromRaw(it,snapshot){const owner=(it.meta.split('·')[1]||'').trim(),members=snapshot?.members||[],ids=members.filter(m=>m.name===owner).map(m=>m.id);
 for(const r of snapshot?.reports||[]){if(ids.length&&!ids.includes(r.user_id))continue;const raw=(r.items||[]).find(i=>normTitle(i.title)===normTitle(it.title));if(!raw)continue;
  for(const x of lines(raw.week_done||raw.result))if(!it.done.includes(x))it.done.push(x);for(const x of lines(raw.next_todo))if(!it.todo.includes(x))it.todo.push(x);return;}}
export function itemsFromSaved(docs){
 const map=new Map(),order=[];
 const get=(key,init,week)=>{if(!map.has(key)){map.set(key,{...init,done:[],todo:[],notes:[],week});order.push(key);}const it=map.get(key);if(it.week!==week){it.todo=[];it.notes=[];it.week=week;}return it;};
 const push=(arr,x)=>{x=clip(x);if(x&&!isOe(x)&&!arr.includes(x))arr.push(x);};
 for(const d of docs){const week=d.period,m=savedModelOf(d),cut=new Set();
  for(const sec of m.sections||[]){if(sec.key!=='tasks'&&sec.key!=='notes')continue; // 1. 지표·2. 주요 보고 내용(주요 업무 재정리)은 항목에서 제외 — 중복 방지
   const free=sec.key==='notes';let platform='공통',cls='',cur=null,label='',owner='';
   for(const l of parseReportText(sec.body)){const t=l.t;if(l.k==='gap')continue;
    if(l.k==='cat'){const x=t.slice(1,-1).trim();if(x==='한 일'||x==='할 일'){label=x;continue;}platform=x;cls='';cur=null;label='';continue;}
    if(l.k==='goal'){cls=t.replace(/^\d+\.\s*/,'').replace(/\s*\(\d+건\)$/,'');cur=null;label='';continue;}
    if(l.k==='label'){label=t==='한 일'||t==='할 일'?t:'note:'+t;continue;}
    if(l.k==='work'||l.k==='sub'){const raw=t.replace(/^\d+\)\s*/,'');if(free&&raw.length<=10&&!raw.includes('(')){owner=raw;cur=null;continue;}
     const {title,meta}=splitMeta(raw);cur=get(platform+'|'+normTitle(title),{kind:meta?'task':'note',platform,title,meta,cls},week);if(meta){cur.meta=meta;cur.kind='task';}if(cls&&!cur.cls)cur.cls=cls;continue;}
    if(l.k==='note'){if(cur)push(cur.notes,t.replace(/^※\s*/,''));continue;}
    const text=(l.k==='bul'?'- ':'')+t.replace(/^\(\d+\)\s*/,'');
    if(isOe(text)){if(cur)cut.add(cur);continue;}
    if(cur){if(label==='할 일')push(cur.todo,text);else if(label.startsWith('note:'))push(cur.notes,label.slice(5)+': '+text);else if(label==='한 일'||l.k!=='p')push(cur.done,text);continue;}
    if(l.k==='p'||l.k==='bul'||(label!=='한 일'&&label!=='할 일'))continue;
    const plat=platform!=='공통'?platform:platformOfText(text),it=get(plat+'|n|'+topicKey(text),{kind:'note',platform:plat,title:topicTitle(text),meta:owner,cls:''},week);push(label==='할 일'?it.todo:it.done,lineOf(text));}
  }
  for(const it of cut)fillFromRaw(it,d.snapshot);
 }
 return order.map(k=>map.get(k)).filter(x=>x.done.length||x.todo.length||x.kind==='task');
}
const platformsOf=items=>[...new Set(items.map(i=>i.platform))].sort((a,b)=>platformRank(a)-platformRank(b)||a.localeCompare(b,'ko'));
// 주요 업무 외 한 줄 항목은 제목과 내용이 같으므로 줄을 반복하지 않고 제목 옆에 한 일·할 일로 표시합니다
const sameAs=(i,list)=>i.kind==='note'&&list.includes(i.title);
const restOf=(i,list)=>i.kind==='note'?list.filter(x=>x!==i.title):list;
const shortMeta=m=>{const p=String(m||'').split('·').map(x=>x.trim()).filter(Boolean);return p.length>=3?p.filter(x=>!/~|\d{4}\.\d{2}\.\d{2}$/.test(x)).slice(1).join(' · '):p.join(' · ');};
const metaOf=(i,full)=>i.kind==='task'?(full?i.meta:shortMeta(i.meta)):[i.meta,sameAs(i,i.done)?'한 일':'',sameAs(i,i.todo)?'할 일':''].filter(Boolean).join(' · ');
// 업무 요약: [플랫폼] → 1) 항목 (담당·진척) → - 한 일: … / - 할 일: …
export function workSummaryText(items){if(!items.length)return '저장된 주간업무성과 리포트에 업무 내용이 없음';const L=[];
 for(const p of platformsOf(items)){if(L.length)L.push('');L.push('['+p+']');items.filter(i=>i.platform===p).forEach((i,n)=>{const mt=metaOf(i,false);L.push((n+1)+') '+i.title+(mt?' ('+mt+')':''));const d=restOf(i,i.done).filter(x=>!x.startsWith('- ')),t=restOf(i,i.todo).filter(x=>!x.startsWith('- '));if(d.length)L.push('- 한 일: '+d.join(', '));if(t.length)L.push('- 할 일: '+t.join(', '));});}
 return L.join('\n');}
// 업무 상세: [플랫폼] → 1) 항목 (분야·담당·진척·기간) → ※ 사유 → 한 일 (1)… → 할 일 (1)…
export function workDetailText(items){if(!items.length)return '저장된 주간업무성과 리포트에 업무 내용이 없음';const L=[];
 for(const p of platformsOf(items)){if(L.length)L.push('');L.push('['+p+']');items.filter(i=>i.platform===p).forEach((i,n)=>{const mt=metaOf(i,true);L.push((n+1)+') '+i.title+(mt?' ('+mt+')':''));for(const t of i.notes||[])L.push('※ '+t);const num=list=>{let k=0;return list.map(x=>x.startsWith('- ')?x:'('+(++k)+') '+x);};const d=restOf(i,i.done),td=restOf(i,i.todo);if(d.length)L.push('한 일',...num(d));if(td.length)L.push('할 일',...num(td));});}
 return L.join('\n');}
function summaryLines(items,M,docs,start,end){const L=[],weeks=weeksInRange(start,end),have=new Set(docs.map(d=>d.period)),miss=weeks.filter(w=>!have.has(w)),done=items.filter(i=>i.kind==='task'&&/완료|100%/.test(i.meta)),moved=items.filter(i=>(i.notes||[]).length);
 L.push('보고 기간('+periodText(start,end)+')에 저장된 주간업무성과 리포트 '+docs.length+'건('+docs.map(d=>dot(d.period)).join(', ')+' 주간)을 기반으로 업무 '+items.length+'개 항목으로 정리함');
 if(miss.length)L.push('저장된 주간업무성과 리포트가 없는 주('+miss.map(dot).join(', ')+')는 포함되지 않음');
 for(const p of PLATFORMS){const x=M?.platforms?.[p];if(!x)continue;const parts=[x.total.value!==null?'전체 회원 '+fmt(x.total.value,'명'):'',x.growth.value!==null?'증가 '+fmt(x.growth.value,'명'):'',x.active.value!==null?'활동 '+fmt(x.active.value,'명'):'',x.earn.value!==null?'포인트 적립 '+fmt(x.earn.value,'P'):'',x.use.value!==null?'사용 '+fmt(x.use.value,'P'):''].filter(Boolean);if(parts.length)L.push(p+' : '+parts.join(', '));}
 if(done.length)L.push('완료 업무('+done.length+'건)는 '+done.map(i=>i.title).join(', ')+'임');
 if(moved.length)L.push('진척·일정 변동 등 사유가 있는 업무 '+moved.length+'건은 상세에 기재함');
 return L;}
// 상세 3: 주간 리포트별 보고요약·주요 보고 내용(저장된 내용 그대로)
function weeklySummaryText(docs){return docs.map(d=>{const m=savedModelOf(d),sum=(m.summary||[]).filter(x=>String(x).trim()),hl=String((m.sections||[]).find(x=>x.key==='highlights')?.body||'').trim();return ['['+dot(d.period)+' 주간] '+(m.title||'주간 업무성과 보고'),'보고요약',...(sum.length?sum.map((x,i)=>'('+(i+1)+') '+x):['(1) 보고요약 없음']),...(hl?['주요 보고 내용',hl]:[])].join('\n');}).join('\n\n')||'저장된 주간업무성과 리포트 없음';}
export function buildSummaryFromSaved({docs=[],start,end,author='',title,now=new Date()}){
 const items=itemsFromSaved(docs),M=summaryMetrics(docs.filter(d=>d.snapshot?.metrics).map(d=>({week:d.period,m:d.snapshot.metrics})),{saved:true}),k=new Date(now.getTime()+9*3600e3);
 return {v:1,kind:'summary',start,end,title:String(title||'').trim()||'주간업무요약 리포트 ('+periodText(start,end)+')',dateLine:'보고일 : '+k.getUTCFullYear()+'년 '+(k.getUTCMonth()+1)+'월 '+k.getUTCDate()+'일',metaLine:'보고기간 : '+periodText(start,end)+' · 작성 : '+author+' · 기반 주간업무성과 리포트 '+docs.length+'건',summary:summaryLines(items,M,docs,start,end),metrics:M,
  sections:[{key:'sum-metrics',part:'요약',title:'1. 주요 지표',body:''},{key:'sum-work',part:'요약',title:'2. 업무 요약',body:workSummaryText(items)},{key:'det-metrics',part:'상세',title:'1. 지표 상세',body:''},{key:'det-work',part:'상세',title:'2. 업무 상세',body:workDetailText(items)},{key:'det-weekly',part:'상세',title:'3. 주간 리포트 보고요약·주요 보고 내용',body:weeklySummaryText(docs)}],
  source:{documents:docs.map(d=>d.id),weeks:weeksInRange(start,end)}};}
// 저장용으로 길이를 제한합니다(DB 함수도 같은 한도를 확인)
export function finalSummaryModel(m){const t=(v,n)=>String(v??'').slice(0,n);return {v:1,kind:'summary',start:m.start,end:m.end,title:t(m.title,200),dateLine:t(m.dateLine,200),metaLine:t(m.metaLine,300),summary:(m.summary||[]).map(x=>t(x,1000)).filter(x=>x.trim()).slice(0,20),metrics:m.metrics||null,sections:(m.sections||[]).slice(0,12).map(x=>({key:t(x.key,20),part:x.part==='상세'?'상세':'요약',title:t(x.title,200),body:t(x.body,40000)})),source:{documents:(m.source?.documents||[]).slice(0,20),weeks:(m.source?.weeks||[]).slice(0,10)}};}

// ---- 화면·PDF·HTML ----
const tableHTML=t=>'<div class="table-wrap"><table class="sr-tbl"><thead><tr>'+t.head.map(h=>'<th>'+e(h)+'</th>').join('')+'</tr></thead><tbody>'+(t.rows.length?t.rows.map(r=>'<tr>'+r.map((c,i)=>'<td'+(i===0?' class="sr-k"':'')+'>'+e(c).replace(/\n/g,'<br>')+'</td>').join('')+'</tr>').join(''):'<tr><td colspan="'+t.head.length+'">'+e(t.empty||'자료 없음')+'</td></tr>')+'</tbody></table></div>';
const srStyles='.sr-doc .sr-part{font-size:17px;font-weight:800;color:#13213b;margin:30px 0 4px;padding:0 0 6px;border-bottom:2px solid #13213b}.sr-doc .sr-tbl{width:100%;border-collapse:collapse;font-size:13px;margin:4px 0 10px}.sr-doc .sr-tbl th,.sr-doc .sr-tbl td{border:1px solid #808080;padding:6px 9px;vertical-align:top;line-height:1.55;color:#111}.sr-doc .sr-tbl th{background:#EDEDED;text-align:center;font-weight:700}.sr-doc .sr-tbl .sr-k{font-weight:700;background:#FAFAFA;white-space:nowrap}.sr-doc .sr-note{font-size:12.5px;color:#555;margin:2px 0 8px}.sr-doc .table-wrap{overflow-x:auto}';
export function summaryBody(m){const sum=(m.summary||[]).filter(x=>String(x).trim()),M=m.metrics;let part='';
 const sec=(m.sections||[]).map(x=>{const head=x.part!==part?'<h2 class="sr-part">'+(x.part==='상세'?'Ⅱ. 상세':'Ⅰ. 요약')+'</h2>':'';part=x.part;
  const body=x.key==='sum-metrics'?tableHTML(summaryMetricTable(M))+(M?.notes||[]).map(n=>'<p class="sr-note">※ '+e(n)+'</p>').join(''):x.key==='det-metrics'?detailMetricTables(M).map(t=>'<p class="rd-th">'+e(t.title)+'</p>'+tableHTML(t)).join(''):'';
  return head+'<section class="report-section"><h2>'+e(x.title)+'</h2>'+body+(String(x.body||'').trim()?reportTextHTML(x.body,e):'')+'</section>';}).join('');
 return '<style>'+reportTextStyles+pvDocStyles+srStyles+'</style><article class="weekly-report pv-doc sr-doc"><h1 class="rd-title">'+e(m.title||'주간업무요약 리포트')+'</h1>'+(m.dateLine?'<p class="rd-meta">'+e(m.dateLine)+'</p>':'')+(m.metaLine?'<p class="rd-meta">'+e(m.metaLine)+'</p>':'')+(sum.length?'<div class="rd-box"><p class="rd-boxh">■ 보고요약</p>'+sum.map((x,i)=>'<p class="rd-sum">'+(i+1)+'. '+e(x)+'</p>').join('')+'</div>':'')+sec+'</article>';}
// ---- Word·Excel: 주간 리포트와 같은 블록 형식 ----
const tbl=(t,kind='summary')=>({t:'table',kind,widths:t.widths,head:t.head,rows:t.rows,empty:t.empty||'자료 없음'});
export function summaryDocModel(m){const blocks=[{t:'doctitle',text:m.title||'주간업무요약 리포트'}];if(m.dateLine)blocks.push({t:'right',text:m.dateLine});if(m.metaLine)blocks.push({t:'right',text:m.metaLine});
 const sum=(m.summary||[]).filter(x=>String(x).trim());if(sum.length)blocks.push({t:'box',title:'■ 보고요약',lines:sum.map((x,i)=>(i+1)+'. '+x)});let part='';
 for(const x of m.sections||[]){if(x.part!==part){blocks.push({t:'h2',text:x.part==='상세'?'Ⅱ. 상세':'Ⅰ. 요약'});part=x.part;}blocks.push({t:'h2',text:x.title});
  if(x.key==='sum-metrics'){blocks.push(tbl(summaryMetricTable(m.metrics)));for(const n of m.metrics?.notes||[])blocks.push({t:'p',style:'note',text:'※ '+n});}
  if(x.key==='det-metrics')for(const t of detailMetricTables(m.metrics))blocks.push({t:'h3',text:t.title},tbl(t,'detail'));
  if(String(x.body||'').trim())blocks.push(...textBlocks(x.body));}
 return {title:m.title||'주간업무요약 리포트',blocks};}
