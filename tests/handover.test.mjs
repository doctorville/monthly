import test from 'node:test';import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';
import {sanitizeRichText,handoverItems,visibleHandovers,saveHandover,parseUrls,handoverBody,handoverTitle,handoverFiles,checkPickedFiles,filesHTML,uploadFile,uploadUrlOf,MAX_FILE_BYTES} from '../handover.mjs';
import {workMenus,navigationHTML} from '../portal.mjs';
test('인수인계서 is the last 업무 관리 menu and is routed',async()=>{
 assert.deepEqual(workMenus.at(-1),['kpi-handover','인수인계서']);
 assert.match(navigationHTML('kpi-handover',false),/data-view="kpi-handover" class="active"/);
 const app=await readFile(new URL('../app.js',import.meta.url),'utf8');assert.match(app,/'kpi-handover':kpiHandoverPage/);
 const build=await readFile(new URL('../build.mjs',import.meta.url),'utf8');assert.match(build,/'handover\.mjs'/);
});
test('rich text keeps tables, colors and font sizes but strips scripts, handlers and bad links',()=>{
 const html=sanitizeRichText('<p style="color:#d81b1b;font-size:18px;position:fixed">빨강</p><table class="MsoTable"><tr><td colspan="2" onclick="x()" style="background-color:yellow">셀</td></tr></table><script>alert(1)</script><img src=x onerror=alert(1)><a href="javascript:alert(1)">나쁜</a><a href="https://a.com/?q=1&amp;b=2">좋은</a><!--[if gte mso 9]><xml>w</xml><![endif]--><o:p></o:p><span style="background:url(x)">u</span>');
 assert.match(html,/<p style="color:#d81b1b;font-size:18px">빨강<\/p>/);
 assert.match(html,/<table><tr><td colspan="2" style="background-color:yellow">셀<\/td><\/tr><\/table>/);
 assert.match(html,/<a href="https:\/\/a\.com\/\?q=1&amp;b=2" target="_blank" rel="noopener noreferrer">좋은<\/a>/);
 for(const bad of ['script','alert','<img','onerror','onclick','javascript','MsoTable','o:p','xml','url('])assert(!html.includes(bad),bad);
});
test('rich text closes unbalanced tags and escapes stray angle brackets',()=>{
 assert.equal(sanitizeRichText('<table><tr><td>a'),'<table><tr><td>a</td></tr></table>');
 assert.equal(sanitizeRichText('1 < 2 <img src=x onerror=alert(1)'),'1 &lt; 2 &lt;img src=x onerror=alert(1)');
 assert.equal(sanitizeRichText('</div><b>x</b></span>'),'<b>x</b>');
});
test('handover items need a main task, drop blank sets and validate URLs',()=>{
 assert.deepEqual(handoverItems([{task:' 세미나 운영 ',details:'<p><br></p>',urls:'https://a.com\n\n http://b.kr '},{task:'',details:'',urls:''}]),[{task:'세미나 운영',details:'',urls:['https://a.com','http://b.kr'],files:[]}]);
 assert.throws(()=>handoverItems([{task:'',details:'',urls:''}]),/한 개 이상/);
 assert.throws(()=>handoverItems([{task:'',details:'<p>내용만</p>',urls:''}]),/1번째 업무의 주요 업무/);
 assert.throws(()=>parseUrls('javascript:alert(1)'),/http/);assert.throws(()=>parseUrls('없는주소'),/형식/);
});
test('owners see until confirmed, receivers after sharing, managers see everything',()=>{
 const rows=[{id:1,owner_id:'a',receiver_id:'b',status:'draft'},{id:2,owner_id:'a',receiver_id:'b',status:'shared'},{id:3,owner_id:'a',receiver_id:'b',status:'confirmed'},{id:4,owner_id:'c',receiver_id:'d',status:'shared'}];
 const ids=m=>visibleHandovers(rows,m).map(r=>r.id);
 assert.deepEqual(ids({id:'a'}),[1,2]);assert.deepEqual(ids({id:'b'}),[2,3]);assert.deepEqual(ids({id:'c'}),[4]);assert.deepEqual(ids({id:'z'}),[]);
 assert.deepEqual(ids({id:'z',role:'admin'}),[1,2,3,4]);
});
test('saving guards ownership, status, receiver and uses optimistic concurrency',async()=>{
 const me={id:'a'},items=[{task:'업무',details:'',urls:''}];
 await assert.rejects(saveHandover({member:me},{id:'1',owner_id:'b',status:'draft',items}),/본인/);
 await assert.rejects(saveHandover({member:me},{id:'1',owner_id:'a',status:'shared',items}),/회수/);
 await assert.rejects(saveHandover({member:me},{items},{share:true}),/인수받을 사람/);
 await assert.rejects(saveHandover({member:me},{items,receiver_id:'a'},{share:true}),/본인에게는/);
 const calls=[];const q={eq:(k,v)=>{calls.push([k,v]);return q},select:()=>q,single:async()=>({data:{id:'1'},error:null})};
 const ctx={member:me,client:{from:t=>{assert.equal(t,'handovers');return {update:v=>{calls.push(['values',v]);return q}}}}};
 await saveHandover(ctx,{id:'1',owner_id:'a',status:'draft',updated_at:'t0',items,receiver_id:'b'},{share:true});
 assert.deepEqual(calls,[['values',{items:[{task:'업무',details:'',urls:[],files:[]}],receiver_id:'b',status:'shared'}],['id','1'],['updated_at','t0']]);
});
test('read-only view escapes task names and links only http(s) URLs',()=>{
 const h={owner_id:'a',receiver_id:'b',status:'shared',items:[{task:'<b>업무</b>',details:'<p style="color:red">본문</p><script>x</script>',urls:['https://a.com/"x']},{task:'둘',details:'',urls:[]}]};
 const html=handoverBody(h,[{id:'a',name:'김'},{id:'b',name:'이'}]);
 assert.match(html,/&lt;b&gt;업무/);assert.match(html,/<p style="color:red">본문<\/p>/);assert(!html.includes('<script'));assert.match(html,/href="https:\/\/a\.com\/&quot;x"/);
 assert.equal(handoverTitle(h),'<b>업무</b> 외 1건');
});
test('database policy hides confirmed handovers from the owner and lets admins read all',async()=>{
 const sql=await readFile(new URL('../supabase/handovers.sql',import.meta.url),'utf8');
 assert.match(sql,/owner_id=\(select auth\.uid\(\)\) and status<>'confirmed'/);
 assert.match(sql,/receiver_id=\(select auth\.uid\(\)\) and status<>'draft'/);
 assert.match(sql,/exists\(select 1 from public\.members m where m\.id=\(select auth\.uid\(\)\) and m\.role='admin'\)/);
 assert.match(sql,/me=old\.receiver_id and new\.status='confirmed'/);
});
import {quarterOf,needsRefresh,staleHandovers,refreshReminder,markReviewed} from '../handover.mjs';
test('quarters follow the calendar in KST and documents need one refresh per quarter',()=>{
 assert.deepEqual(quarterOf('2026-11-05'),{year:2026,quarter:4,label:'2026년 4분기',start:'2026-10-01',end:'2026-12-31'});
 assert.equal(quarterOf('2024-02-10').end,'2024-03-31');assert.equal(quarterOf('2026-05-01').start,'2026-04-01');
 const today='2026-11-05';
 assert.equal(needsRefresh({status:'draft',reviewed_at:'2026-10-01T00:30:00+09:00'},today),false);
 assert.equal(needsRefresh({status:'shared',reviewed_at:'2026-09-30T23:30:00+09:00'},today),true);
 assert.equal(needsRefresh({status:'shared',reviewed_at:'2026-09-30T15:30:00Z'},today),false,'KST 10/1 00:30');
 assert.equal(needsRefresh({status:'confirmed',reviewed_at:'2025-01-01T00:00:00Z'},today),false);
 assert.equal(needsRefresh({status:'draft',updated_at:'2026-07-01T00:00:00Z'},today),true,'falls back to updated_at');
 const rows=[{owner_id:'a',status:'draft',reviewed_at:'2026-07-01T00:00:00Z'},{owner_id:'a',status:'draft',reviewed_at:'2026-11-01T00:00:00Z'},{owner_id:'b',status:'shared',reviewed_at:'2026-07-01T00:00:00Z'}];
 assert.equal(staleHandovers(rows,'a',today).length,1);
 assert.equal(refreshReminder(2,today),'2026년 4분기에 최신화하지 않은 인수인계서가 2건 있습니다. 12월 31일까지 내용을 확인하고 최신화해주세요.');
 assert.equal(refreshReminder(0,today),'');
});
test('only the owner can mark an unconfirmed handover as reviewed, guarded by status',async()=>{
 await assert.rejects(markReviewed({member:{id:'b'}},{owner_id:'a',status:'draft'}),/본인/);
 await assert.rejects(markReviewed({member:{id:'a'}},{owner_id:'a',status:'confirmed'}),/본인/);
 const calls=[];const q={eq:(k,v)=>{calls.push([k,v]);return q},select:async()=>({data:[{}],error:null})};
 await markReviewed({member:{id:'a'},client:{from:()=>({update:v=>{calls.push(Object.keys(v));return q}})}},{id:'1',owner_id:'a',status:'shared'});
 assert.deepEqual(calls,[['reviewed_at'],['id','1'],['status','shared']]);
});
test('app shows a reminder banner, menu badge and login toast; SQL records reviews',async()=>{
 const app=await readFile(new URL('../app.js',import.meta.url),'utf8'),sql=await readFile(new URL('../supabase/handovers.sql',import.meta.url),'utf8');
 assert.match(app,/인수인계서 최신화 알림/);assert.match(app,/'kpi-handover':handoverReminder/);assert.match(app,/checkHandoverReminder\(\)/);
 assert.match(navigationHTML('dashboard',false,{'kpi-handover':2}),/nav-badge[^>]*>2</);
 assert.match(sql,/add column if not exists reviewed_at/);assert.match(sql,/old\.status='shared' and me=old\.owner_id and new\.status='shared'/);
});
const driveFile={id:'1AbC_d-9',name:'계약 검토.pdf',size:2048,mime:'application/pdf',url:'https://drive.google.com/file/d/1AbC_d-9/view?usp=drivesdk'};
test('attachments: only Google Drive links are stored, and a file-only task still needs a main task',()=>{
 assert.deepEqual(handoverFiles([driveFile]),[driveFile]);
 assert.deepEqual(handoverItems([{task:'세미나',details:'',urls:'',files:[driveFile]}])[0].files,[driveFile]);
 assert.throws(()=>handoverItems([{task:'',details:'',urls:'',files:[driveFile]}]),/1번째 업무의 주요 업무/);
 assert.throws(()=>handoverFiles([{...driveFile,url:'https://evil.com/x'}]),/주소/);
 assert.throws(()=>handoverFiles([{...driveFile,url:'javascript:alert(1)'}]),/주소/);
 assert.throws(()=>handoverFiles([{...driveFile,id:'../x'}]),/정보/);
 assert.equal(handoverFiles([{...driveFile,url:''}])[0].url,'');
 assert.throws(()=>handoverFiles(Array(11).fill(driveFile)),/10개/);
 assert.deepEqual(handoverFiles(undefined),[]);
});
test('picked files: size, count and executable checks before upload',()=>{
 assert.equal(checkPickedFiles([{name:'a.xlsx',size:10}],9).length,1);
 assert.throws(()=>checkPickedFiles([{name:'a.xlsx',size:10},{name:'b.xlsx',size:10}],9),/10개/);
 assert.throws(()=>checkPickedFiles([{name:'big.zip',size:MAX_FILE_BYTES+1}]),/20MB/);
 assert.throws(()=>checkPickedFiles([{name:'run.EXE',size:10}]),/실행 파일/);
 assert.throws(()=>checkPickedFiles([{name:'empty.txt',size:0}]),/빈 파일/);
});
test('view lists attachments as escaped links; body shows the attachment section',()=>{
 const html=filesHTML([{...driveFile,name:'<b>x</b>.pdf'}]);
 assert.match(html,/<a href="https:\/\/drive\.google\.com\/file\/d\/1AbC_d-9\/view\?usp=drivesdk" target="_blank" rel="noopener noreferrer">&lt;b&gt;x&lt;\/b&gt;\.pdf<\/a>/);
 assert.match(html,/2KB/);assert.match(filesHTML([]),/없음/);
 assert.match(handoverBody({owner_id:'a',status:'draft',items:[{task:'t',details:'',urls:[],files:[driveFile]}]},[]),/<h4>첨부 파일<\/h4><ul class="handover-files">/);
 assert.match(handoverBody({owner_id:'a',status:'draft',items:[{task:'t',details:'',urls:[]}]},[]),/<h4>첨부 파일<\/h4><p class="muted">없음/);
});
test('upload: gets a ticket from teamwork/upload, posts the file as text to Apps Script, returns drive info',async()=>{
 const calls=[];const client={functions:{invoke:async(name,{body})=>{calls.push([name,body]);return {data:{ok:true,ticket:'T',expiresIn:900},error:null};}}};
 const fetchImpl=async(url,init)=>{calls.push([url,JSON.parse(init.body),init.headers]);return {json:async()=>({ok:true,file:driveFile})};};
 const ctx={client,member:{id:'u1'},config:{uploadUrl:'https://script.google.com/macros/s/AK/exec'}};
 const got=await uploadFile(ctx,{name:'계약 검토.pdf',size:2048,type:'application/pdf'},fetchImpl,async()=>'QUJD');
 assert.deepEqual(got,driveFile);
 assert.deepEqual(calls[0],['upload',{action:'ticket'}]);
 assert.equal(calls[1][0],'https://script.google.com/macros/s/AK/exec');assert.deepEqual(calls[1][1],{ticket:'T',name:'계약 검토.pdf',mime:'application/pdf',b64:'QUJD'});
 assert.equal(calls[1][2],undefined,'text/plain body avoids a CORS preflight');
 await uploadFile(ctx,{name:'b.txt',size:1,type:''},fetchImpl,async()=>'QQ');assert.equal(calls.filter(c=>c[0]==='upload').length,1,'ticket is reused');
 await assert.rejects(uploadFile(ctx,{name:'c.txt',size:1},async()=>({json:async()=>({ok:false,error:'파일당 20MB 이하만'})}),async()=>'QQ'),/20MB/);
 await assert.rejects(uploadFile({...ctx,config:{}},{name:'c.txt',size:1}),/주소가 설정되지/);
 const demo=await uploadFile({demo:true},{name:'d.txt',size:3,type:'text/plain'});assert.equal(demo.url,'');assert.equal(handoverFiles([demo]).length,1);
 assert.equal(uploadUrlOf({}),'');
});
test('editor shows the approval notice and file picker; app passes config; build validates the upload URL',async()=>{
 const src=await readFile(new URL('../handover.mjs',import.meta.url),'utf8');
 assert.match(src,/팀장 또는 사업부장의 사전 승인/);assert.match(src,/「팀워크」 폴더/);assert.match(src,/data-ho-files/);
 const app=await readFile(new URL('../app.js',import.meta.url),'utf8');assert.match(app,/handoverPage\(\{[^}]*config:cfg/);
 const build=await readFile(new URL('../build.mjs',import.meta.url),'utf8');assert.match(build,/TEAMWORK_UPLOAD_URL/);
});

