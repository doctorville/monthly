import {emptyMetrics,activityMetrics,activityLastWeek,pointMetrics,isoWeek,dayShift,numberValue,loadSeminarMetrics} from './metrics.mjs?v=20261118-ia';
// 통계 DB(Dashboard_DV)는 같은 Nhost(doctorville) DB에 있어 로그인한 계정 그대로 조회합니다.
// 조회 권한은 대시보드와 같은 기준(profiles.active, role super/admin/dv)을 DB 함수(teamwork.dashboard_*)가 확인합니다.
let database,profile,disconnected=false;
const allowed=p=>!!(p&&p.active&&['super','admin','dv'].includes(p.role));
export function useDashboardClient(client){database=client;profile=undefined;disconnected=false;}
export async function dashboardClient(){if(!database)throw Error('업무보고 사이트에 로그인한 뒤 이용해주세요.');return database;}
export async function dashboardSession(){if(!database||disconnected)return null;const {data,error}=await database.auth.getSession();if(error)throw error;if(!data.session)return null;
 if(profile===undefined){const r=await database.rpc('dashboard_profile');if(r.error)throw Error('통계 DB 권한을 확인하지 못했습니다: '+r.error.message);profile=r.data?.[0]||null;}
 return allowed(profile)?data.session:null;}
export async function loginDashboard(){disconnected=false;profile=undefined;if(!await dashboardSession())throw Error('이 계정에는 통계 DB 내부 담당자 권한(super·admin·dv)이 없습니다. 통계 사이트 관리자에게 권한을 요청해주세요.');return profile;}
export async function disconnectDashboard(){disconnected=true;profile=undefined;}
export function dashboardKeys(week){const keys=['api|activity','api|activityPv','file|data/pv_activity.enc.json','file|data/points.enc.json','file|data/pv_points.enc.json'];for(const svc of ['dv','pv']){keys.push('api|get|'+svc);for(const day of [week,dayShift(week,-7)]){const w=isoWeek(day);keys.push('api|get|'+svc+'|'+JSON.stringify({week:w}),'file|data/'+(svc==='pv'?'pv/':'')+'snapshots/'+w+'.enc.json');}}return keys;}
// 활동성 저장본 선택: 선택 주간 자료가 있는 저장본을 우선, 없으면 가장 최근 주까지 있는 저장본(팜빌은 api|activityPv(자동 시트) → 예전 스크래핑 저장본 순)
export function pickActivity(keys,map,week){const list=keys.map(k=>map.get(k)).filter(r=>r?.data&&(r.data.activity||r.data)?.weekly);if(!list.length)return null;const last=r=>activityLastWeek(r.data.activity||r.data);return list.find(r=>activityMetrics(r.data.activity||r.data,week).rows.length)||list.slice().sort((a,b)=>last(b).localeCompare(last(a)))[0];}
export function databaseSummary(records,week){const summary=emptyMetrics(week),map=new Map(records.map(r=>[r.key,r]));summary.source='Dashboard_DV.datasets';summary.sections[0].note='Dashboard_DV DB 저장본 · 원본을 갱신하려면 통계 사이트에서 갱신해주세요.';summary.sections[0].platform_notes={};const notes=[],details=[];
for(const [svc,platform] of [['dv','닥터빌'],['pv','팜빌']]){
 const pick=day=>{const w=isoWeek(day),dir=svc==='pv'?'pv/':'';for(const key of ['api|get|'+svc+'|'+JSON.stringify({week:w}),'api|get|'+svc,'file|data/'+dir+'snapshots/'+w+'.enc.json']){const row=map.get(key),payload=row?.data,snap=payload?.snap||payload;if(snap?.weekStart===day&&(snap.svc||'dv')===svc)return {snap,prev:payload?.prev,at:row.fetched_at};}return null;};
 const current=pick(week),previous=pick(dayShift(week,-7))?.snap||(current?.prev?.weekStart===dayShift(week,-7)?current.prev:null);
 if(current){for(const [label,k] of [['전체 회원','total'],['신규 회원','newWeek']])summary.sections[0].rows.push({label,platform,value:numberValue(current.snap.kpi?.[k]),unit:'명',previous:numberValue(previous?.kpi?.[k]??(k==='newWeek'?current.snap.kpi?.newPrevWeek:null))});summary.sections[0].platform_notes[platform]='회원 DB 저장: '+(current.at||'시각 미확인');}else summary.sections[0].platform_notes[platform]='선택한 주간의 회원 DB 저장본이 없습니다.';
 const act=pickActivity(svc==='dv'?['api|activity']:['api|activityPv','file|data/pv_activity.enc.json'],map,week);if(act){let data=act.data.activity||act.data;
 const part=activityMetrics(data,week);summary.sections[0].rows.push(...part.rows.map(r=>({...r,platform})));summary.sections[0].platform_notes[platform]+=' · 활동성 DB 저장: '+(act.fetched_at||'시각 미확인')+(part.note?' · '+part.note:'');}else summary.sections[0].platform_notes[platform]+=' · 활동성 DB 저장본 없음';
 const record=map.get(svc==='dv'?'file|data/points.enc.json':'file|data/pv_points.enc.json');const part=record?pointMetrics(record.data,week):{rows:[],note:'포인트 DB 저장본이 없습니다.'};part.platform=platform;part.rows=part.rows.map(r=>({...r,platform}));if(part.detail_headers)details.push({...part,detail_title:platform+' · '+part.detail_title});notes.push([platform,part.note+(record?' · DB 저장: '+record.fetched_at:'')]);summary.sections[2].rows.push(...part.rows);
}
summary.sections[2].platform_details=details;summary.sections[2].platform_notes=Object.fromEntries(notes);summary.sections[2].note='Dashboard_DV DB 저장본 · '+notes.map(([p,n])=>p+': '+n).join('\n');summary.fetched_at=new Date().toISOString();return summary;
}
export async function loadDatabaseMetrics(week,options={}){let rows;if(options.records)rows=options.records;else{const db=await dashboardClient();const session=await dashboardSession();if(!session)throw Error('통계 DB 계정으로 연결해주세요.');const result=await db.rpc('dashboard_datasets',{dataset_keys:dashboardKeys(week)});if(result.error)throw Error('통계 DB 조회 실패: '+result.error.message);rows=result.data||[];}let summary=databaseSummary(rows,week);if(options.packs||!options.records)try{let packs=options.packs;if(!packs){const db=await dashboardClient();const res=await Promise.all(['dv','pv'].map(svc=>db.rpc('dashboard_latest_report',{svc})));packs=res.flatMap(r=>r.error?[]:(r.data||[]));}summary=weeklyPackSummary(packs,week,summary);summary.sections[0].trends=activityTrends(packs,rows,week);}catch(err){summary.sections[0].note=(summary.sections[0].note?summary.sections[0].note+' · ':'')+'분석 리포트 조회 실패: '+err.message;}
 try{summary.sections[1]=await (options.seminar||loadSeminarMetrics)(week)}catch(err){summary.sections[1].note='세미나 조회 실패: '+err.message}return summary;}


// ---- 월간 지표: 통합 통계(Dashboard_DV) 리포트 저장본(report|svc|생성시각)의 월간 지표 정의를 그대로 사용 ----
// 집계 방식은 통계 사이트 리포트(rSum·rLevel·rAvg)와 동일: 합계(sum)·기말(level)·평균(avg)
const DAY=86400000;
const dn=s=>Math.floor(Date.UTC(+s.slice(0,4),+s.slice(5,7)-1,+s.slice(8,10))/DAY);
const ds=n=>new Date(n*DAY).toISOString().slice(0,10);
export const monthEnd=ym=>new Date(Date.UTC(+ym.slice(0,4),+ym.slice(5,7),0)).toISOString().slice(0,10);
export function previousMonth(ym){const d=new Date(ym+'-01T12:00:00Z');d.setUTCMonth(d.getUTCMonth()-1);return d.toISOString().slice(0,7);}
export function unpackSource(p){
 if(!p)return null;const src={m:[],w:[],d:[]};let last='';
 const push=(g,s,e,v)=>{v=numberValue(v);if(v===null||!/^\d{4}-\d{2}-\d{2}$/.test(s||''))return;src[g].push({s,e,a:dn(s),b:dn(e),v});if(e>last)last=e;};
 for(const [ym,v] of p.m||[])push('m',ym+'-01',monthEnd(ym),v);
 for(const [d,v] of p.w||[])push('w',d,ds(dn(d)+6),v);
 for(const [d,v] of p.d||[])push('d',d,d,v);
 src.end=p.end||last||null;src.en=src.end?dn(src.end):-1e9;return src;
}
function sumOf(src,a,b){
 const b2=Math.min(b,src.en);if(b2<a)return {val:null,a,b:b2,est:0,miss:b-a+1,none:true};
 const n=b2-a+1,cov=new Uint8Array(n);let val=0,any=false,est=0;
 for(const g of ['m','w','d'])for(const it of src[g]){if(it.a<a||it.b>b2)continue;let taken=false;for(let x=it.a;x<=it.b;x++)if(cov[x-a]){taken=true;break;}if(taken)continue;for(let x=it.a;x<=it.b;x++)cov[x-a]=1;val+=it.v;any=true;}
 for(const g of ['d','w','m'])for(const it of src[g]){if(it.b>src.en||it.b<a||it.a>b2)continue;const len=it.b-it.a+1;for(let x=Math.max(it.a,a);x<=Math.min(it.b,b2);x++)if(!cov[x-a]){cov[x-a]=2;val+=it.v/len;est++;any=true;}}
 let miss=0;for(let i=0;i<n;i++)if(!cov[i])miss++;
 return {val:any?val:null,a,b:b2,est,miss:miss+(b-b2)};
}
const AVG={dau:[['d',1],['w',1],['m',1]],wau:[['w',4]],mau:[['m',15],['w',4]],mavg:[['m',15]]};
function avgOf(src,a,b,how){
 const b2=Math.min(b,src.en);if(b2<a)return {val:null,a,b:b2,none:true};
 if(how==='dau'&&!src.d.length){const fm=src.m.filter(it=>it.a>=a&&it.b<=b2);let days=0,sv=0;for(const it of fm){const len=it.b-it.a+1;days+=len;sv+=it.v*len;}if(fm.length&&days===b2-a+1)return {val:sv/days,a,b:b2,g:'m',cnt:fm.length};}
 for(const [g,minO] of AVG[how]||AVG.mavg){let sw=0,sv=0,cnt=0;for(const it of src[g]){if(it.b>src.en)continue;const o=Math.min(it.b,b2)-Math.max(it.a,a)+1;if(o<minO)continue;const w=how==='dau'?o:1;sw+=w;sv+=it.v*w;cnt++;}if(sw)return {val:sv/sw,a,b:b2,g,cnt};}
 return {val:null,a,b:b2};
}
function levelOf(src,a,b){const b2=Math.min(b,src.en);let best=null;for(const g of ['m','w','d'])for(const it of src[g])if(it.b<=b2&&it.b>=a-31&&(!best||it.b>=best.b))best=it;return {val:best?best.v:null,a,b:b2,at:best?best.e:null,none:!best};}
export function evaluateMetric(mt,a,b){if(!mt?.src)return null;const r=mt.kind==='sum'?sumOf(mt.src,a,b):mt.kind==='avg'?avgOf(mt.src,a,b,mt.how):levelOf(mt.src,a,b);
 // 통계 사이트와 같이 기간의 절반 이상 미집계인 합계는 값으로 쓰지 않음
 if(mt.kind==='sum'&&r.val!==null&&r.miss>(b-a+1)/2)r.val=null;return r;}
export const metricGroups=[['회원',['total','newM','gaMem']],['활동성',['mau','dau','wau','views','visits','newU']],['포인트',['earn','use','cancel','expire','bal']]];
// 월 성과 보고서에서 제외하는 지표: 세미나(원본 시트로 별도 집계), 매출(보고 대상 아님)
export const excludedMonthlyMetrics=['sem','sales'];
const groupOf=key=>metricGroups.find(([,keys])=>keys.includes(key))?.[0]||'기타';
const orderOf=key=>{const flat=metricGroups.flatMap(([,k])=>k),i=flat.indexOf(key);return i<0?999:i;};
// 선택 월과 직전 월 비교. 진행 중인 달의 합계 지표는 직전 월의 같은 기간(1~D일)과 비교합니다.
export function monthlyMetricRow(key,def,platform,month){
 const mt={kind:def.kind||'level',how:def.how||undefined,src:unpackSource(def.src)},label=String(def.label||key),unit=String(def.unit||'');
 const row={key,label,platform,group:groupOf(key),kind:mt.kind,unit,value:null,previous:null,partial:false,through:'',basis:'month',note:''};
 if(!mt.src){row.note='원천 자료 없음';return row;}
 const ms=dn(month+'-01'),me=dn(monthEnd(month)),cur=evaluateMetric(mt,ms,me);
 const pm=previousMonth(month);let pa=dn(pm+'-01'),pb=dn(monthEnd(pm));
 if(cur&&cur.b>=ms&&cur.b<me){row.partial=true;row.through=ds(cur.b);if(mt.kind==='sum'){pb=Math.min(pb,pa+(cur.b-ms));row.basis='same-days';}}
 const prev=evaluateMetric(mt,pa,pb);
 row.value=cur?.val??null;row.previous=prev?.val??null;
 if(cur?.est)row.note=cur.est+'일 일할 추정';
 if(row.value===null)row.note=cur?.none?'선택 월 자료 없음':'선택 월 집계 부족';
 return row;
}
export function monthlyDatabaseSummary(records,month,seminars){
 const previous=previousMonth(month);
 const summary=emptyMetrics(month+'-01');summary.month=month;summary.previous_month=previous;summary.source='Dashboard_DV.datasets · report';summary.fetched_at=new Date().toISOString();summary.packs=[];
 const sections=summary.sections;sections.forEach(s=>{s.period=month;s.rows=[];s.note='';});
 for(const [svc,platform] of [['dv','닥터빌'],['pv','팜빌']]){
  const record=records.find(r=>String(r.key).startsWith('report|'+svc+'|')&&r.data?.m);
  summary.packs.push({platform,key:record?.key||'',generated_at:record?.data?.generatedAt||record?.fetched_at||'',anchor:record?.data?.anchor||''});
  if(!record)continue;
  for(const key of Object.keys(record.data.m).filter(k=>!excludedMonthlyMetrics.includes(k)).sort((a,b)=>orderOf(a)-orderOf(b))){
   const row=monthlyMetricRow(key,record.data.m[key],platform,month);sections[row.group==='포인트'?2:0].rows.push(row);
  }
 }
 sections[0].note=summary.packs.map(p=>p.platform+': '+(p.key?'통합 통계 리포트 '+(p.generated_at||'')+' 생성본':'통합 통계 리포트 저장본 없음')).join(' · ');
 sections[2].note=sections[0].note;
 const complete=r=>r[7]===true||/^(true|완료|y|예|1)$/i.test(String(r[7]).trim());
 const selected=m=>(seminars||[]).filter(r=>String(r[0]).slice(0,7)===m);
 const stat=(m,pv)=>{const rows=selected(m).filter(r=>!pv||numberValue(r.pv_signup)!==null||numberValue(r.pv_view)!==null),done=rows.filter(complete);
  const vals=index=>done.map(r=>numberValue(pv?(index===8?r.pv_signup:r.pv_view):r[index])).filter(x=>x!==null);
  const sum=i=>{const v=vals(i);return v.length?v.reduce((a,b)=>a+b,0):done.length?null:0};
  const avg=i=>{const v=vals(i);return v.length?v.reduce((a,b)=>a+b,0)/v.length:null};
  return {done,values:[rows.length,done.length,sum(8),sum(9),avg(10),avg(11)]};
 };
 const detail=[];
 for(const [platform,pv] of [['닥터빌',false],['팜빌',true]]){
  if(pv&&!(seminars||[]).some(r=>numberValue(r.pv_signup)!==null||numberValue(r.pv_view)!==null))continue;
  const now=stat(month,pv),before=stat(previous,pv);
  const labels=[['편성 건수','건','sum'],['완료 건수','건','sum'],['신청자 수 합계','명','sum'],['시청자 수 합계','명','sum'],['평균 만족도','점','avg'],['평균 유용도','점','avg']];
  sections[1].rows.push(...labels.slice(0,pv?4:6).map(([label,unit,kind],i)=>({key:'seminar'+i,label,unit,kind,platform,group:'세미나',value:now.values[i],previous:before.values[i],partial:false,basis:'month',note:''})));
  detail.push({platform,detail_title:platform+' · 완료 강의 상세',detail_headers:['강의일','강의명','연자명','신청자 수','시청자 수','만족도','유용도'],detail_rows:now.done.map(r=>[String(r[0]||''),r.title||'미입력',r.speaker||'미입력',...(pv?[r.pv_signup,r.pv_view,null,null]:[r[8],r[9],r[10],r[11]]).map(x=>numberValue(x)??'-')])});
 }
 sections[1].platform_details=detail;sections[1].note='비학술 세미나 Google Sheets raw · 강의일 기준 월 집계 · 완료 강의의 신청·시청 합계와 평균 점수';
 return summary;
}
// ---- 주간 지표: 통계 사이트 '분석 리포트' 저장본(report|svc|생성시각)의 지표 정의·집계 규칙을 그대로 사용 ----
// 금주(월~일)와 전주 비교. 진행 중인 주의 합계 지표는 전주의 같은 요일 범위와 비교합니다. 세미나·매출은 제외(세미나는 기존 경로 유지).
export function weeklyMetricRow(key,def,platform,week){
 const mt={kind:def.kind||'level',how:def.how||undefined,src:unpackSource(def.src)},label=String(def.label||key),unit=String(def.unit||'');
 const row={key,label,platform,group:groupOf(key),kind:mt.kind,unit,value:null,previous:null,partial:false,through:'',basis:'week',note:''};
 if(!mt.src){row.note='원천 자료 없음';return row;}
 const a=dn(week),b=a+6,cur=evaluateMetric(mt,a,b);let pa=a-7,pb=a-1;
 if(cur&&cur.b>=a&&cur.b<b){row.partial=true;row.through=ds(cur.b);if(mt.kind==='sum'){pb=pa+(cur.b-a);row.basis='same-days';}}
 const prev=evaluateMetric(mt,pa,pb),round=v=>v===null||v===undefined?null:mt.kind==='avg'?Math.round(v):v;
 row.value=round(cur?.val);row.previous=round(prev?.val);
 if(row.value===null)row.note=cur?.none?'선택 주 자료 없음':'선택 주 집계 부족';
 return row;
}
// packs: dashboard_latest_report 결과, fallback: 기존 원천 저장본 요약(databaseSummary) — 분석 리포트가 없거나 선택 주를 포함하지 않으면 그 플랫폼만 원천 저장본으로 표시
export function weeklyPackSummary(packs,week,fallback){
 const summary=fallback||emptyMetrics(week);summary.week=week;summary.packs=[];
 const sec=summary.sections,notes0=sec[0].platform_notes=sec[0].platform_notes||{},notes2=sec[2].platform_notes=sec[2].platform_notes||{};
 for(const [svc,platform] of [['dv','닥터빌'],['pv','팜빌']]){
  const record=(packs||[]).find(r=>String(r.key).startsWith('report|'+svc+'|')&&r.data?.m);
  const gen=record?.data?.generatedAt||record?.fetched_at||'',anchor=record?.data?.anchor||'';
  summary.packs.push({platform,key:record?.key||'',generated_at:gen,anchor});
  const rows=record?Object.keys(record.data.m).filter(k=>!excludedMonthlyMetrics.includes(k)).sort((a,b)=>orderOf(a)-orderOf(b)).map(k=>weeklyMetricRow(k,record.data.m[k],platform,week)):[];
  const packEnd=record?Object.values(record.data.m).map(d=>unpackSource(d.src)?.end||'').filter(Boolean).sort().at(-1)||'':'';
  // 분석 리포트가 선택 주 전체(월~일)를 포함할 때만 그대로 쓰고, 일부만 포함하면 원천 저장본에 값이 더 많을 때 원천 저장본을 씁니다.
  const full=packEnd>=dayShift(week,6),filled=list=>list.filter(r=>r.value!==null&&r.value!==undefined&&r.value!=='').length;
  for(const [i,notes,group] of [[0,notes0,['회원','활동성']],[2,notes2,['포인트']]]){
   const packRows=rows.filter(r=>group.includes(r.group)),rawRows=sec[i].rows.filter(r=>r.platform===platform);
   const usable=packEnd>=week&&packRows.some(r=>r.value!==null)&&(full||filled(packRows)>filled(rawRows));
   const why=!record?'통계 사이트 분석 리포트 저장본 없음':packEnd>=week&&!full?'분석 리포트 저장본('+(anchor||gen.slice(0,10))+'까지)이 선택 주 일부만 포함':'분석 리포트 저장본('+(anchor||gen.slice(0,10))+'까지)에 선택 주 자료 없음';
   if(!usable){notes[platform]=why+' → 통계 사이트 원천 저장본으로 표시'+(notes[platform]?' · '+notes[platform]:'');continue;}
   sec[i].rows=sec[i].rows.filter(r=>r.platform!==platform).concat(packRows);
   notes[platform]='통계 사이트 분석 리포트 '+gen.replace('T',' ').slice(0,16)+' 생성본(자료 '+(anchor||'')+'까지) 기준';
  }
 }
 summary.source='doctorville_dash 분석 리포트(report|svc) · 없으면 원천 저장본';
 return summary;
}

// ---- 활동성 추이(MAU·DAU, 최근 n주): 지표 값과 같은 출처 — 분석 리포트가 선택 주를 포함하면 그 저장본, 아니면 통계 사이트 원천 저장본 ----
export function activityTrends(packs,records,week,n=8){
 const weeks=Array.from({length:n},(_,i)=>dayShift(week,-7*(n-1-i))),map=new Map((records||[]).map(r=>[r.key,r])),out={};
 for(const [svc,platform] of [['dv','닥터빌'],['pv','팜빌']]){
  const record=(packs||[]).find(r=>String(r.key).startsWith('report|'+svc+'|')&&r.data?.m),m=record?.data?.m;
  const packEnd=m?Object.values(m).map(x=>unpackSource(x.src)?.end||'').filter(Boolean).sort().at(-1)||'':'';
  let mau,dau,source;
  if(m&&packEnd>=dayShift(week,6)&&(m.mau||m.dau)){
   const val=(k,w)=>m[k]?weeklyMetricRow(k,m[k],platform,w).value:null;
   mau=weeks.map(w=>val('mau',w));dau=weeks.map(w=>val('dau',w));source='분석 리포트';
  }else{
   const act=pickActivity(svc==='dv'?['api|activity']:['api|activityPv','file|data/pv_activity.enc.json'],map,week),data=act?(act.data.activity||act.data):null;
   const pick=(rows,label)=>rows.find(r=>r.label===label)?.value??null;
   const per=weeks.map(w=>data?activityMetrics(data,w).rows:[]);
   mau=per.map(r=>pick(r,'MAU'));dau=per.map(r=>pick(r,'DAU'));source='원천 저장본';
  }
  if([...mau,...dau].some(v=>v!==null&&v!==undefined))out[platform]={weeks,mau,dau,source};
 }
 return out;
}

export async function loadMonthlyDatabaseMetrics(month,options={}){
 const {querySeminarSheet,parseGVizResponse,seminarRowsFromTable}=await import('./metrics.mjs?v=20261118-ia');
 let records=options.records;
 if(!records){const db=await dashboardClient();if(!await dashboardSession())throw Error('통계 DB 계정을 연결해주세요.');
  const result=await Promise.all(['dv','pv'].map(svc=>db.rpc('dashboard_latest_report',{svc})));
  for(const r of result)if(r.error)throw Error('통계 DB 조회 실패: '+r.error.message);
  records=result.flatMap(r=>r.data||[]);
 }
 const response=options.seminars?null:await querySeminarSheet();
 const rows=options.seminars||seminarRowsFromTable(typeof response==='string'?parseGVizResponse(response):response);
 return monthlyDatabaseSummary(records,month,rows);
}
