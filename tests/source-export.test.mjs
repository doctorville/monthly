import test from 'node:test';import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';
import {extractSourceRecords,lastCompletedWeek,loadDatabaseMetrics,overlayRecords} from '../dashboard-db.mjs';
import {weeklyDocModel,cellText} from '../weekly-model.mjs';import {weeklyBody} from '../weekly.mjs';import {emptyMetrics} from '../metrics.mjs';
const snap=(svc,weekStart,total)=>({ok:true,snap:{svc,weekStart,week:'x',kpi:{total,newWeek:7}},prev:{svc,weekStart:'2026-11-30',kpi:{total:total-7}}});
const activity={ok:true,activity:{weekly:{cols:['주','DAU'],rows:[['2026-12-07',100]]}}};
function fakeFetch(log,{pointOn=false,wrongPw=false}={}){return async(url,opt={})=>{const body=opt.body?JSON.parse(opt.body):{};log.push([url,body.action||'',body.svc||'',body.week||'']);
 const json=v=>({json:async()=>v});
 if(url.startsWith('http://127.0.0.1')){if(!pointOn)throw Error('connection refused');if(url.endsWith('/ping'))return json({ok:true});return json({ok:true,data:{range:{to:'2026-12-13'}},pv:{ok:true,data:{p:1}}});}
 if(wrongPw)return json({ok:false,error:'unauthorized'});
 if(body.action==='refresh')return json(snap(body.svc||'dv','2026-12-07',body.svc==='pv'?13958:65830));
 if(body.action==='get')return json(snap(body.svc||'dv','2026-11-30',body.svc==='pv'?13900:65700));
 if(body.action==='activity'||body.action==='activityPv')return json(activity);
 return json({ok:false,error:'unknown'});};}
test('원본 직접 추출: 지난주면 refresh, 이전 주면 해당 주 get · 활동성 2종 · 포인트 서버 꺼짐은 저장본 대체',async()=>{
 assert.equal(lastCompletedWeek(new Date('2026-12-15T00:00:00Z')),'2026-12-07');
 const log=[];const x=await extractSourceRecords('2026-12-07',{password:'pw',fetchImpl:fakeFetch(log),now:new Date('2026-12-15T00:00:00Z')});
 assert.deepEqual(x.records.map(r=>r.key),['api|get|dv','api|get|pv','api|activity','api|activityPv']);assert.ok(x.records.every(r=>r.origin&&r.fetched_at));
 assert.deepEqual(log.filter(l=>!l[0].startsWith('http://127')).map(l=>l.slice(1,3)),[['refresh',''],['refresh','pv'],['activity',''],['activityPv','']]);
 assert.deepEqual(x.steps.map(s=>[s.name,s.ok]),[['닥터빌 회원',true],['팜빌 회원',true],['닥터빌 활동성',true],['팜빌 활동성',true],['포인트',false]]);assert.match(x.steps[4].msg,/포인트 갱신 서버가 꺼져/);
 const old=[];const y=await extractSourceRecords('2026-11-30',{password:'pw',fetchImpl:fakeFetch(old,{pointOn:true}),now:new Date('2026-12-15T00:00:00Z')});
 assert.deepEqual(old.filter(l=>l[1]==='get').map(l=>l.slice(1)),[['get','','2026-W49'],['get','pv','2026-W49']]);assert.ok(!old.some(l=>l[1]==='refresh'));
 assert.ok(y.records.some(r=>r.key==='api|get|dv|{"week":"2026-W49"}'));assert.ok(y.records.some(r=>r.key==='file|data/points.enc.json')&&y.records.some(r=>r.key==='file|data/pv_points.enc.json'));
 await assert.rejects(extractSourceRecords('2026-12-07',{password:'bad',fetchImpl:fakeFetch([],{wrongPw:true}),now:new Date('2026-12-15T00:00:00Z')}),/비밀번호가 맞지 않습니다/);
});
test('추출 결과가 통계 DB 저장본보다 우선하고, 지표 메모에 원본 추출로 표시된다',async()=>{
 const stale=[{key:'api|get|dv',data:snap('dv','2026-11-30',1),fetched_at:'2026-12-01'}];
 const x=await extractSourceRecords('2026-12-07',{password:'pw',fetchImpl:fakeFetch([]),now:new Date('2026-12-15T00:00:00Z'),points:false});
 assert.equal(overlayRecords(stale,x.records).find(r=>r.key==='api|get|dv').data.snap.weekStart,'2026-12-07');
 const m=await loadDatabaseMetrics('2026-12-07',{records:stale,extraction:x,seminar:async()=>({...emptyMetrics('2026-12-07').sections[1]})});
 const dv=m.sections[0].rows.find(r=>r.platform==='닥터빌'&&r.label==='전체 회원');assert.equal(dv.value,65830);assert.match(m.sections[0].platform_notes['닥터빌'],/회원 원본 추출: /);
 assert.match(m.sections[0].note,/원본 직접 추출 .* 성공: 닥터빌 회원, 팜빌 회원, 닥터빌 활동성, 팜빌 활동성/);assert.equal(m.extraction.steps.length,4);
 const none=await loadDatabaseMetrics('2026-12-07',{records:stale,extraction:{records:[],steps:[],at:'t',reason:'보안 키 없음'},seminar:async()=>({...emptyMetrics('2026-12-07').sections[1]})});assert.match(none.sections[0].note,/원본 직접 추출 안 함 · 보안 키 없음/);
});
test('생성 흐름은 매번 원본 추출(fresh)로 지표를 읽고, 연동 비밀번호는 입력받아 메모리에서만 쓴다',async()=>{
 const app=await readFile(new URL('../app.js',import.meta.url),'utf8'),db=await readFile(new URL('../dashboard-db.mjs',import.meta.url),'utf8');
 assert.match(app,/loadDatabaseMetrics\(f\.week,\{fresh:!opt\.noSource,password:sourcePassword/);assert.match(app,/let sourcePassword='';/);assert.match(app,/id="wg-source-pw" type="password" autocomplete="off"/);
 assert.ok(!/localStorage[^;]*sourcePassword|sourcePassword[^;]*localStorage/.test(app));assert.ok(!db.includes('localStorage'));assert.ok(!db.includes('dashboard_sheet_secret')&&!db.includes('app_secrets'));assert.match(db,/rpc\('dashboard_save_datasets'/);
});
test('refreshFromSources: 비밀번호가 없으면 저장본, 틀리면 다시 입력, 성공하면 추출 결과를 통계 DB에 한 건씩 저장',async()=>{
 const {useDashboardClient,refreshFromSources}=await import('../dashboard-db.mjs');const calls=[];useDashboardClient({rpc:async(fn,args)=>{calls.push([fn,args.entries[0].key]);return {data:[{key:args.entries[0].key}],error:null};}});
 const none=await refreshFromSources('2026-12-07',{});assert.equal(none.records.length,0);assert.match(none.reason,/입력하지 않아/);
 const bad=await refreshFromSources('2026-12-07',{password:'x',fetchImpl:fakeFetch([],{wrongPw:true}),now:new Date('2026-12-15T00:00:00Z')});assert.equal(bad.authFailed,true);assert.match(bad.error,/비밀번호가 맞지 않습니다/);assert.equal(calls.length,0);
 const ok=await refreshFromSources('2026-12-07',{password:'pw',fetchImpl:fakeFetch([]),now:new Date('2026-12-15T00:00:00Z'),points:false});assert.deepEqual(calls.map(c=>c[1]),['api|get|dv','api|get|pv','api|activity','api|activityPv']);assert.ok(calls.every(c=>c[0]==='dashboard_save_datasets'));assert.deepEqual(ok.saved,calls.map(c=>c[1]));
});
const fixture=()=>{const metrics=emptyMetrics('2026-12-07');metrics.sections[0].rows=[{label:'전체 회원',platform:'닥터빌',value:65830,previous:65738,unit:'명'},{label:'DAU',platform:'팜빌',value:161,previous:167,unit:'명'}];metrics.sections[0].trends={'닥터빌':{weeks:['2026-11-30','2026-12-07'],mau:[10900,10991],dau:[8300,8454],source:'원천 저장본'}};metrics.sections[2].platform_details=[{platform:'팜빌',detail_title:'팜빌 · 지급 상세',detail_headers:['구분','건수'],detail_rows:[['출석','3']]}];
 return {week:'2026-12-07',created_at:'2026-12-15T00:48:00Z',author:'오정인',members:[{id:'a',name:'가'}],metrics,highlights:['c1#1'],task_meta:{'c1#0':{prev_week:'2026-11-30',prev_progress:60,prev_target:'2026-12-20',stalled:true,stall_reason:'회신 <지연>'},'c1#1':{prev_week:'2026-11-30',prev_progress:30,prev_target:'2026-12-10',date_changed:true,date_reason:''}},
  reports:[{id:'c1',user_id:'a',week_start:'2026-12-07',status:'submitted',items:[{id:'T1',title:'멈춘 업무',project:'운영',service:'팜빌',progress:60,state:'진행',target_date:'2026-12-20',week_done:'검토',next_todo:'협의'},{id:'T2',title:'일정 & 바뀐 업무',project:'운영',service:'닥터빌',progress:50,state:'진행',target_date:'2026-12-24',week_done:'발송',next_todo:'반영'}],issues:'이슈',next_plan:'계획'}]};};
const plain=html=>html.replace(/<style>[\s\S]*?<\/style>/g,'').replace(/<br>/g,'\n').replace(/<[^>]+>/g,'').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&#39;/g,"'").replace(/&amp;/g,'&');
test('Word·Excel 공통 문서 모델은 화면 리포트와 같은 순서·같은 문구다',()=>{
 const s=fixture(),model=weeklyDocModel(s),text=plain(weeklyBody(s,{includeMetricMetadata:false}));
 const pieces=[];const walk=bs=>bs.forEach(b=>{if(b.t==='columns')return b.cols.forEach(c=>{pieces.push(c.title);walk(c.blocks);});if(b.t==='table'){pieces.push(...b.head);b.rows.forEach(r=>r.forEach(c=>pieces.push(cellText(c))));return;}if(b.t==='stats')return b.items.forEach(([k,v])=>pieces.push(k,v));for(const k of ['eyebrow','title','meta','text'])if(b[k])pieces.push(b[k]);});walk(model.blocks);
 const lines=pieces.flatMap(p=>String(p).split('\n')).map(x=>x.trim()).filter(Boolean);assert.ok(lines.length>40);
 for(const l of lines)assert.ok(text.includes(l),'화면에 없는 문구: '+l);
 const order=['1. 주요 지표','2. 주요 보고 내용','3. 주요 업무','4. 주요 업무 외'].map(t=>model.blocks.findIndex(b=>b.t==='h2'&&b.text===t));assert.deepEqual([...order].sort((a,b)=>a-b),order);assert.ok(order.every(i=>i>0));
 const cols=model.blocks.find(b=>b.t==='columns');assert.deepEqual(cols.cols.map(c=>c.title),['닥터빌','팜빌']);assert.equal(cols.cols[0].blocks.filter(b=>b.t==='chart').length,2);
 assert.ok(!JSON.stringify(model).includes('통계 DB')&&!JSON.stringify(model).includes('https://'),'출력물에는 지표 메타 정보가 없음(PDF와 같음)');
});
test('Word는 문서 모델로 만들고(A4 가로·그래프 그림), Excel·Word 모두 화면 그래프를 그림으로 넣는다',async()=>{
 const portal=await readFile(new URL('../portal.mjs',import.meta.url),'utf8'),docx=await readFile(new URL('../weekly-docx.mjs',import.meta.url),'utf8');
 assert.match(portal,/if\(kind==='weekly'\)\{const D=await docxModule,charts=await weeklyChartImages\(s\);saveBlob\(await D\.Packer\.toBlob\(buildWeeklyDocx\(D,weeklyDocModel\(s\)/);
 assert.match(portal,/weeklyExcelBlob\(s,\{chartImage:b=>charts\.get\(chartKey\(b\)\)\}\)/);assert.match(docx,/PageOrientation\.LANDSCAPE/);assert.match(docx,/new ImageRun/);
});
test('저장소 화면은 열 때마다 공용 저장소의 최신 리포트를 다시 읽는다',async()=>{
 const app=await readFile(new URL('../app.js',import.meta.url),'utf8');
 for(const fn of ['function filePage(){refreshDocuments();','function monthlyFilesPage(){refreshDocuments();','function reportBriefPage(){refreshDocuments();'])assert.ok(app.includes(fn),fn);
 assert.match(app,/function refreshDocuments\(\)\{if\(demo\|\|!client/);
});
test('새 모듈(문서 모델·Word)도 배포 빌드와 로컬 서버 목록에 들어간다',async()=>{
 for(const f of ['build.mjs','server.mjs']){const src=await readFile(new URL('../'+f,import.meta.url),'utf8');for(const m of ['weekly-model.mjs','weekly-docx.mjs'])assert.ok(src.includes("'"+m+"'"),f+' '+m);}
});
