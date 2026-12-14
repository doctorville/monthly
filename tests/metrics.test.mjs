import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {activityMetrics,seminarMetrics,pointMetrics,emptyMetrics,numberValue,isoWeek,displayMetric} from '../metrics.mjs';
import {weeklyBody} from '../weekly.mjs';
test('browser code has valid JavaScript syntax',()=>{for(const path of ['app.js','metrics.mjs','weekly.mjs','excel.mjs','portal.mjs'])execFileSync(process.execPath,['--check',path]);});
test('missing values remain distinct from zero and weeks cross year boundaries',()=>{
 assert.equal(numberValue(''),null);assert.equal(numberValue('0'),0);assert.equal(numberValue('1,000명'),1000);
 assert.equal(displayMetric({value:null}),'자료 미확인');assert.equal(isoWeek('2025-12-29'),'2026-W01');
});
test('activity uses latest all-device row and never sums device users',()=>{
 const data={weekly:{cols:['주 시작일(월)','기기','WAU','조회수'],rows:[['2026-10-05','전체',100,400],['2026-10-05','PC',80,200],['2026-10-05','MO',60,200],['2026-10-05','전체',110,410],['2026-09-28','전체',90,300]]}};
 const result=activityMetrics(data,'2026-10-05');assert.equal(result.rows[0].value,110);assert.equal(result.rows[0].previous,90);
 assert.equal(activityMetrics(data,'2026-10-12').rows.length,0);
});
test('seminar counts use exact week, completed sessions and nonempty score averages',()=>{
 const row=(date,done,signup,view,score)=>[date,'','','','','','',done,signup,view,score,''];
 const result=seminarMetrics([row('2026. 10. 5',true,'1,000명',800,90),row('2026. 10. 6',true,200,100,''),row('2026. 10. 7',false,900,800,100),row('2026. 10. 12',true,600,500,100)],'2026-10-05');
 assert.equal(result.rows[0].value,3);assert.equal(result.rows[1].value,2);assert.equal(result.detail_rows.length,2);assert.equal(result.detail_rows[0][2],1000);assert.equal(result.detail_rows[0][4],90);assert.equal(result.detail_rows[1][4],'미입력');
});
test('points compare exact previous week and never substitute monthly totals',()=>{
 const source={weekly:{weeks:['2026-09-28','2026-10-05'],earn:{amt:[80,100]},use:{amt:[40,30]},expire:{amt:[5,7]},balanceTotal:[90,100],methods:{use:{교환:{amt:[40,30],cnt:[4,3]}}}}};
 const p=pointMetrics(source,'2026-10-05');assert.equal(p.rows[0].value,100);assert.equal(p.rows[0].previous,80);assert.match(p.period,/주 집계/);assert.equal(p.detail_rows[0][0],'교환');assert.match(p.detail_rows[0][2],/하락/);
 assert.equal(pointMetrics(source,'2026-09-21').rows.length,0);assert.equal(pointMetrics({months:['2026-10']},'2026-10-05').rows.length,0);
});
test('weekly body includes numbered sections and escapes manually entered text',()=>{
 const s={week:'2026-10-05',created_at:'2026-10-07T00:00:00Z',author:'test',members:[],reports:[],metrics:emptyMetrics('2026-10-05')};
 s.metrics.sections[0].rows=[{label:'<script>',value:0,unit:'명'}];
 const html=weeklyBody(s);assert(!html.includes('<script>'));assert(html.includes('&lt;script&gt;'));let last=-1;
 for(const title of ['1. 주요 지표','1-1. 회원 및 활동성','1-2. 비학술 세미나','1-3. 포인트','2. 주요 보고 내용','3. 주요 업무','4. 주요 업무 외']){const pos=html.indexOf(title);assert(pos>last,title);last=pos;}
 for(const old of ['1. 보고서 요약','4. 금주 이슈 및 대응','5. 차주 계획','2-1. 회원'])assert(!html.includes(old),old);
 assert.equal(html.split('<h2>').length-1,4);
});

test('direct seminar response decodes Google dates, formatted counts and zero scores',async()=>{
 const {seminarRowsFromTable,loadSeminarMetrics,parseGVizResponse}=await import('../metrics.mjs');
 const cols=Array.from({length:12},(_,i)=>({label:({0:'일자',7:'완료',8:'신청자 수',9:'시청자 수',10:'만족도',11:'유용도'})[i]||'기타'}));
 const cells=Array.from({length:12},()=>({v:''}));cells[0]={v:'Date(2026,9,5)'};cells[7]={v:true};cells[8]={v:1234,f:'1,234명'};cells[9]={v:0};cells[10]={v:0};cells[11]={v:null};
 const response={status:'ok',table:{cols,rows:[{c:cells}]}};
 const rows=seminarRowsFromTable(response);assert.equal(rows[0][0],'2026-10-05');
 const summary=await loadSeminarMetrics('2026-10-05',async()=>response);
 assert.equal(summary.detail_rows[0][2],1234);assert.equal(summary.detail_rows[0][4],0);assert.equal(summary.detail_rows[0][3],0);assert.equal(summary.detail_rows[0][5],'미입력');
 assert.equal(parseGVizResponse('/*O_o*/\ncallback('+JSON.stringify(response)+');').status,'ok');
 assert.throws(()=>seminarRowsFromTable({status:'error'}));cols[8].label='변경';assert.throws(()=>seminarRowsFromTable(response),/열 구성/);
});
test('seminar loader works without a password or Apps Script request',async()=>{
 const {loadSeminarMetrics}=await import('../metrics.mjs');
 const originalDocument=globalThis.document,originalWindow=globalThis.window,originalFetch=globalThis.fetch;
 const cols=Array.from({length:12},(_,i)=>({label:({0:'일자',7:'완료',8:'신청자 수',9:'시청자 수',10:'만족도',11:'유용도'})[i]||'기타'}));
 let source='';
 try{
  globalThis.window={};globalThis.document={createElement:()=>({remove(){}}),head:{append(script){source=script.src;const handler=new URL(source).searchParams.get('tqx').split('responseHandler:')[1];queueMicrotask(()=>window[handler]({status:'ok',table:{cols,rows:[]}}));}}};
  globalThis.fetch=()=>{throw Error('비밀번호 없는 조회가 Apps Script를 호출했습니다.');};
  const m=await loadSeminarMetrics('2026-10-05');assert.equal(m.rows[0].value,0);assert.match(source,/gid=1830918551/);assert(!source.includes('password'));assert.equal(Object.keys(window).length,0);
 }finally{if(originalDocument===undefined)delete globalThis.document;else globalThis.document=originalDocument;if(originalWindow===undefined)delete globalThis.window;else globalThis.window=originalWindow;globalThis.fetch=originalFetch;}
});
