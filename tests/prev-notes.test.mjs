import test from 'node:test';import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';
import {weeklyBody,taskDone} from '../weekly.mjs';
test('금주 주요 업무 표는 업무별 금주 한 일·차주 할 일을 보여주고, 예전 보고는 주요 성과로 대신한다',()=>{
 assert.equal(taskDone({week_done:' 미팅 2건 '}),'미팅 2건');assert.equal(taskDone({result:'계약 3건'}),'[주요 성과] 계약 3건');assert.equal(taskDone({}),'');
 const html=weeklyBody({week:'2026-11-23',created_at:'2026-11-30',author:'a',members:[{id:'a',name:'가'}],reports:[{user_id:'a',week_start:'2026-11-23',items:[{project:'운영',title:'제휴',state:'진행',progress:50,week_done:'2곳 미팅',next_todo:'계약서 공유',result:'옛 성과'},{project:'운영',title:'예전 업무',state:'진행',progress:10,result:'계약 3건'}]}]});
 const sec=html.slice(html.indexOf('3. 주요 업무'),html.indexOf('4. 주요 업무 외'));
 assert.match(sec,/<td class="detail">2곳 미팅<\/td><td class="detail">계약서 공유<\/td>/);assert.ok(!sec.includes('옛 성과'));
 assert.match(sec,/<td class="detail">\[주요 성과\] 계약 3건<\/td><td class="detail">없음<\/td>/);
});
test('업무 편집 창은 주요 성과 입력칸 대신 같은 업무의 이전 보고 한 일·할 일을 보여준다',async()=>{
 const app=await readFile(new URL('../app.js',import.meta.url),'utf8');
 assert.match(app,/function prevItemNotes\(item\)/);assert.match(app,/이전 보고 내용 \(한 일 · 할 일\)/);assert.match(app,/itemId\(r,x,n\)===item\.id/);assert.match(app,/r\.week_start<ref/);
});
