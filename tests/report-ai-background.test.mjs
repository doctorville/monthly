import test from 'node:test';import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';
import {invokeAI,summarizeDocument,generateExecutiveReport} from '../report-ai.mjs';
const fake=replies=>{const calls=[];return {calls,client:{functions:{invoke:async(name,{body})=>{calls.push([name,body]);return replies.shift();}}}};};
const fast={sleep:async()=>{}};
test('GPT 작업은 start로 접수하고 같은 티켓으로 끝날 때까지 poll한다',async()=>{
 const {calls,client}=fake([{data:{pending:true,ticket:'T'},error:null},{data:{pending:true,status:'in_progress'},error:null},{data:{document:{id:'d',snapshot:{ai_summary:{}}}},error:null}]);
 const r=await invokeAI(client,{document_id:'d'},fast);
 assert.equal(r.data.document.id,'d');
 assert.deepEqual(calls,[['report-ai',{document_id:'d',action:'start'}],['report-ai',{action:'poll',ticket:'T'}],['report-ai',{action:'poll',ticket:'T'}]]);
});
test('예전 서버(바로 결과)·오류·시간 초과도 처리한다',async()=>{
 let f=fake([{data:{document:{snapshot:{ai_summary:{}}}},error:null}]);assert.ok((await invokeAI(f.client,{document_id:'d'},fast)).data.document);assert.equal(f.calls.length,1);
 f=fake([{data:{pending:true,ticket:'T'},error:null},{data:null,error:{message:'함수 오류 (HTTP 400)'}}]);assert.equal((await invokeAI(f.client,{},fast)).error.message,'함수 오류 (HTTP 400)');
 let t=0;f=fake([{data:{pending:true,ticket:'T'},error:null},...Array(5).fill({data:{pending:true},error:null})]);
 const r=await invokeAI(f.client,{},{sleep:async()=>{},now:()=>(t+=200000)});assert.match(r.data.error,/6분/);
});
test('요약·경영진 보고서·월 업무 정리가 모두 백그라운드 경로를 쓴다',async()=>{
 let f=fake([{data:{pending:true,ticket:'T'},error:null},{data:{document:{id:'d',snapshot:{ai_summary:{tasks:[]}}}},error:null}]);
 assert.equal((await summarizeDocument(f.client,'d')).id,'d');assert.equal(f.calls[0][1].action,'start');
 f=fake([{data:{pending:true,ticket:'T'},error:null},{data:{executive:{headline:'h'},source_document_id:'d'},error:null}]);
 assert.equal((await generateExecutiveReport(f.client,'d')).executive.headline,'h');assert.deepEqual(f.calls[0][1],{document_id:'d',mode:'executive',action:'start'});
 const app=await readFile(new URL('../app.js',import.meta.url),'utf8');assert.match(app,/invokeAI\(client,\{mode:'monthly-review',month,member_id:target\}\)/);assert.ok(!app.includes("functions.invoke('report-ai'"));
});
