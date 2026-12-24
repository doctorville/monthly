import {emptyMetrics,numberedMetricTitles,dayShift,numberValue,comparison} from './metrics.mjs?v=20261118-ia';
import {weeklyStats,weeklyReportTitles,weeklyTaskRows,weeklyWorkNotes,taskDone,highlightRows,taskSummary,serviceOf,taskFlags} from './weekly.mjs?v=20261118-ia';
import {weeklyDocModel,cellText} from './weekly-model.mjs?v=20261118-ia';
export function weeklyExcelRows(s){const date=d=>d?new Date(d+'T00:00:00Z'):null,flags=i=>taskFlags(s,i).map(f=>'\n['+f.text+'] 사유: '+(f.reason||'미입력')).join('');return {
 highlights:[['업무분야','서비스','업무내용','진행률','목표일정','금주 한 일','차주 할 일'],...highlightRows(s).map(i=>{const sum=taskSummary(s,i);return [i.project||'업무 분야 미지정',serviceOf(i),i.title+' ('+i.ownerName+')'+flags(i),i.progress/100,date(i.target_date),sum.done||'없음',sum.todo||'없음'];})],
 tasks:[['업무 분야','업무내용','서비스','담당자','상태','진행률','시작일','목표 일정','금주 한 일','차주 할 일'],...weeklyTaskRows(s).map(i=>[i.project||'업무 분야 미지정',i.title+flags(i),i.service||'',i.ownerName,i.state,i.progress/100,date(i.start),date(i.target_date),taskDone(i)||'',String(i.next_todo||'').trim()])],
 notes:[['담당자','한 일','할 일'],...weeklyWorkNotes(s).map(n=>[n.name,n.done||'없음',n.todo||'없음'])]
};}
const full=[[2,14]],metricSpans=[[2,4],[5,6],[7,7],[8,14]],taskSpans=[[2,2],[3,3],[4,4],[5,5],[6,6],[7,7],[8,8],[9,9],[10,12],[13,14]],noteSpans=[[2,3],[4,8],[9,14]],highlightSpans=[[2,3],[4,4],[5,6],[7,7],[8,8],[9,11],[12,14]];
// ---- Excel 레이아웃: 생성된 리포트(화면·PDF)와 같은 구성 ----
// B~O 14칸. 1. 주요 지표는 닥터빌(B~H)·팜빌(I~O)을 나란히, 2~4는 화면과 같은 열·문구로 옮깁니다(문서 모델 weeklyDocModel 기준).
const FIRST=2,LAST=15,width=19.15,bodyLine=15.5,maxLines=22;
function charWidth(c){return /[^\u0000-\u00ff]/u.test(c)?2:1;}
function wrappedLines(text,capacity){let count=1,line=0;for(const c of String(text)){if(c==='\n'){count++;line=0;}else{const next=charWidth(c);if(line+next>capacity){count++;line=0;}line+=next;}}return count;}
export function splitExcelText(value,capacity,limit=maxLines){if(typeof value!=='string')return [value];const chars=Array.from(value),chunks=[];let start=0,line=0,lines=1;for(let i=0;i<chars.length;i++){const c=chars[i],cost=charWidth(c);if(c==='\n'){lines++;line=0;}else{if(line+cost>capacity){lines++;line=0;}line+=cost;}if(lines>limit){const cut=c==='\n'?i+1:i;if(cut>start){chunks.push(chars.slice(start,cut).join(''));start=cut;}lines=1;line=cut>i?0:cost;}}if(start<chars.length||!chunks.length)chunks.push(chars.slice(start).join(''));return chunks;}
const capacity=([first,last])=>(last-first+1)*width-3;
// 화면 표시값("65,738명", "4.5점")은 숫자+표시 형식으로 저장해 계산할 수 있게 하되 보이는 모양은 같게 둡니다.
export function typedDisplay(text){const m=/^(-?\d{1,3}(?:,\d{3})*|-?\d+)(\.\d+)?(명|회|건|점|원|개|P|%)?$/.exec(String(text).trim());if(!m)return {value:text};const n=Number((m[1]+(m[2]||'')).replace(/,/g,'')),unit=m[3]||'';if(unit==='%')return {value:n/100,numFmt:m[2]?'0.0#%':'0%'};return {value:n,numFmt:(m[2]?'#,##0.0#':'#,##0')+(unit?'"'+unit+'"':'')};}
// 칸 나누기: 비율(weights)에 맞춰 from~to를 나눕니다(칸마다 최소 1칸).
export function spread(from,to,weights){const n=to-from+1,k=Math.min(weights.length,n),w=weights.slice(0,k),total=w.reduce((a,b)=>a+b,0)||1,out=[];let start=from,acc=0;for(let i=0;i<k;i++){acc+=w[i];const left=k-i-1;let end=i===k-1?to:Math.round(from-1+acc/total*n);end=Math.max(end,start);end=Math.min(end,to-left);out.push([start,end]);start=end+1;}return out;}
const fixedSpans={metric:[3,1,1,2],highlight:[2,1,3,1,1,3,3],task:[3,1,2,2,3,3],notes:[2,6,6]};
const textOf=c=>cellText(c);
export function weeklyExcelLayout(s,given){
 const model=given||weeklyDocModel(s,{includeMetadata:false}),rows=[],charts=[];let cursor=5;
 // 한 줄(여러 칸)을 만들어 반환. 긴 글은 이어지는 줄로 나눕니다.
 const lines=(cells)=>{const chunks=cells.map(c=>splitExcelText(c.value,capacity([c.from,c.to]))),count=Math.max(1,...chunks.map(c=>c.length)),out=[];for(let part=0;part<count;part++){const cs=cells.map((c,i)=>({from:c.from,to:c.to,kind:c.kind,value:chunks[i]?.[part]??'',numFmt:part?undefined:c.numFmt}));const h=Math.max(1,...cs.map(c=>wrappedLines(c.value instanceof Date?'2026-12-31':c.value,capacity([c.from,c.to]))));out.push({kind:cs[0]?.kind||'body',cells:cs,height:Math.max(c0(cs),Math.min(409.5,h*bodyLine+8))});}return out;};
 function c0(cs){return cs.some(c=>c.kind==='hero')?34:cs.some(c=>['section','subsection','platform'].includes(c.kind))?28:22;}
 // 블록 → 줄 목록(from~to 범위 안에서)
 function render(block,from,to){
  const one=(value,kind)=>lines([{from,to,value,kind}]);
  switch(block.t){
   case 'hero':return [...one(block.title,'hero'),...one(block.meta,'meta')];
   case 'period':return one(block.text,'period');
   case 'muted':return one(block.text,'muted');
   case 'note':return one(block.text,'note');
   case 'h2':return one(block.text,'section');
   case 'h3':return one(block.text+(block.count?' · '+block.count:''),'subsection');
   case 'h4':return one(block.text+(block.count?' · '+block.count:''),'platform');
   case 'h5':return one(block.text,'muted');
   case 'stats':{const sp=spread(from,to,block.items.map(()=>1));return lines(block.items.map(([k,v],i)=>({from:sp[i][0],to:sp[i][1],value:k+'\n'+v,kind:'stat'})));}
   case 'table':{const sp=fixedSpans[block.kind]&&fixedSpans[block.kind].reduce((a,b)=>a+b,0)===to-from+1?spread(from,to,fixedSpans[block.kind]):spread(from,to,block.widths);
    const fit=vals=>{if(vals.length<=sp.length)return vals;return [...vals.slice(0,sp.length-1),vals.slice(sp.length-1).join(' / ')];};
    const out=[...lines(fit(block.head).map((v,i)=>({from:sp[i][0],to:sp[i][1],value:v,kind:'tableHeader'})))];
    if(!block.rows.length)out.push(...lines([{from,to,value:block.empty||'자료 없음',kind:'body'}]));
    for(const r of block.rows)out.push(...lines(fit(r.map(textOf)).map((v,i)=>{const t=block.kind==='metric'&&(i===1||i===2)?typedDisplay(v):{value:v};return {from:sp[i][0],to:sp[i][1],value:t.value,numFmt:t.numFmt,kind:'body'};})));
    return out;}
   case 'doctitle':return []; // 제목은 시트 머리글(2행)에 이미 표시
   case 'right':return one(block.text,'right');
   case 'box':return one(block.title+'\n'+block.lines.join('\n'),'box');
   case 'p':return one(block.text,'p_'+(block.style||'plain'));
   case 'chart':return [];
   default:return [];
  }
 }
 // 한 쪽(플랫폼) 블록들: 그래프 두 개(MAU·DAU)는 한 줄에 나란히, 9줄 높이의 그림 자리로 둡니다.
 function side(blocks,from,to){const out=[];for(let i=0;i<blocks.length;i++){const b=blocks[i];if(b.t==='chart'){const pair=blocks[i+1]?.t==='chart'?[b,blocks[++i]]:[b];const sp=spread(from,to,pair.map(()=>1));const mark={chart:true,items:pair.map((c,n)=>({block:c,from:sp[n][0],to:sp[n][1]}))};for(let r=0;r<9;r++)out.push({kind:'chart',cells:[],height:18,chartMark:r===0?mark:null});continue;}out.push(...render(b,from,to));}return out;}
 const push=list=>{for(const r of list){const row={row:cursor++,kind:r.kind,cells:r.cells,height:r.height};if(r.chartMark)for(const it of r.chartMark.items)charts.push({row:row.row,rows:9,from:it.from,to:it.to,block:it.block});rows.push(row);}};
 const gap=()=>rows.push({row:cursor++,kind:'gap',height:12,cells:[]});
 for(const b of model.blocks){
  if(b.t==='hero')continue; // 제목은 시트 머리(B2)에 씀
  if(b.t==='h2'&&rows.length)gap();
  if(b.t==='columns'){const mid=FIRST+Math.floor((LAST-FIRST+1)/2)-1;const L=side(b.cols[0].blocks,FIRST,mid),R=side(b.cols[1].blocks,mid+1,LAST);
   push(lines([{from:FIRST,to:mid,value:b.cols[0].title,kind:'platform'},{from:mid+1,to:LAST,value:b.cols[1].title,kind:'platform'}]));
   const n=Math.max(L.length,R.length),merged=[];for(let k=0;k<n;k++){const a=L[k],c=R[k],marks=[a?.chartMark,c?.chartMark].filter(Boolean);merged.push({kind:a?.kind||c?.kind||'body',cells:[...(a?.cells||[]),...(c?.cells||[])],height:Math.max(a?.height||0,c?.height||0,16),chartMark:marks.length?{items:marks.flatMap(m=>m.items)}:null});}
   push(merged);continue;}
  push(render(b,FIRST,LAST));
  if(b.t==='period'||b.t==='stats')continue;
 }
 const hero=model.blocks.find(b=>b.t==='hero');
 return {title:model.title,meta:hero?.meta||'',rows,charts,lastRow:cursor-1,firstCol:FIRST,lastCol:LAST};
}
const styleOf={hero:{size:16,bold:true,fill:'FF626EE6',color:'FFFFFFFF'},meta:{size:10,color:'FF6B7280'},period:{size:13,bold:true,color:'FF2729D9'},muted:{size:10,color:'FF6B7280'},note:{size:10,color:'FF4B5563',fill:'FFF5F6FA'},section:{size:14,bold:true,color:'FF1E1E1E',bottom:'FF626EE6'},subsection:{size:12,bold:true,color:'FF626EE6'},platform:{size:11,bold:true,color:'FF1E1E1E',fill:'FFF1F3F8'},stat:{size:11,bold:true,fill:'FFF8F9FC',border:true},tableHeader:{size:10,bold:true,fill:'FFEAEEF2',border:true,center:true},body:{size:10,border:true},doctitle:{size:16,bold:true,color:'FF111111',center:true},right:{size:10.5,bold:true,color:'FF111111',right:true},box:{size:10.5,fill:'FFEDEDED',color:'FF111111',boxBorder:'FF9A9A9A'},p_work:{size:10.5,bold:true,indent:1},p_label:{size:10,bold:true,color:'FF626EE6',indent:2},p_item:{size:10,indent:3},p_bul:{size:10,indent:4},p_note:{size:10,color:'FF7A4A0B',indent:2},p_plain:{size:10.5}};
export function buildWeeklyExcel(ExcelJS,s,{chartImage,model,sheetName}={}){
 const book=new ExcelJS.Workbook(),layout=weeklyExcelLayout(s,model);book.creator=s.author;book.created=new Date(s.created_at);
 const col=n=>String.fromCharCode(64+n);
 const sheet=book.addWorksheet(sheetName||'주간 업무성과 리포트',{views:[{state:'frozen',ySplit:3,showGridLines:false}],pageSetup:{paperSize:9,orientation:'landscape',fitToPage:true,fitToWidth:1,fitToHeight:0,printTitlesRow:'2:3',margins:{left:.5,right:.5,top:.6,bottom:.6,header:.3,footer:.3}}});
 sheet.columns=[{width:1.625},...Array.from({length:layout.lastCol-1},()=>({width}))];sheet.getRow(1).height=9.95;sheet.getRow(2).height=34;sheet.getRow(3).height=20;
 const line={style:'thin',color:{argb:'FFD5DBE5'}},border={top:line,bottom:line,left:line,right:line};
 sheet.mergeCells(2,layout.firstCol,2,layout.lastCol);const title=sheet.getCell(2,layout.firstCol);title.value=s.report_model?.title||'주간 업무성과 리포트 · '+s.week;title.font={name:'맑은 고딕',size:18,bold:true,color:{argb:'FFFFFFFF'}};title.fill={type:'pattern',pattern:'solid',fgColor:{argb:'FF626EE6'}};title.alignment={horizontal:'left',vertical:'middle',indent:1};
 sheet.mergeCells(3,layout.firstCol,3,layout.lastCol);const meta=sheet.getCell(3,layout.firstCol);meta.value=layout.meta;meta.font={name:'맑은 고딕',size:10,color:{argb:'FFFFFFFF'}};meta.fill={type:'pattern',pattern:'solid',fgColor:{argb:'FF626EE6'}};meta.alignment={horizontal:'left',vertical:'middle',indent:1};
 for(const record of layout.rows){const row=sheet.getRow(record.row);row.height=record.height;
  for(const data of record.cells){if(data.to>data.from)sheet.mergeCells(record.row,data.from,record.row,data.to);const st=styleOf[data.kind]||styleOf.body,cell=sheet.getCell(record.row,data.from);cell.value=data.value===''?null:data.value;cell.font={name:'맑은 고딕',size:st.size,bold:!!st.bold,color:{argb:st.color||'FF1F2937'}};cell.alignment={vertical:data.kind==='body'||data.kind==='box'?'top':'middle',horizontal:st.right?'right':st.center||typeof data.value==='number'?'center':'left',wrapText:true,...(st.indent?{indent:st.indent}:{})};if(st.fill)cell.fill={type:'pattern',pattern:'solid',fgColor:{argb:st.fill}};if(st.border)cell.border=border;if(st.boxBorder){const b={style:'medium',color:{argb:st.boxBorder}};cell.border={top:b,bottom:b,left:b,right:b};}else if(st.bottom)cell.border={bottom:{style:'medium',color:{argb:st.bottom}}};if(data.numFmt)cell.numFmt=data.numFmt;}
 }
 for(const c of layout.charts){const img=chartImage?.(c.block);if(img){const id=book.addImage({base64:img.base64,extension:'png'});sheet.addImage(id,{tl:{col:c.from-1+.1,row:c.row-1+.1},br:{col:c.to-.1,row:c.row-1+c.rows-.1},editAs:'oneCell'});}
  else{sheet.mergeCells(c.row,c.from,c.row+c.rows-1,c.to);const cell=sheet.getCell(c.row,c.from);cell.value=c.block.title+'\n'+c.block.weeks.map((w,i)=>w.slice(5)+'  '+(c.block.values[i]??'-').toLocaleString?.('ko-KR')).join('\n');cell.font={name:'맑은 고딕',size:9};cell.alignment={vertical:'top',wrapText:true};cell.border=border;}}
 sheet.pageSetup.printArea=col(layout.firstCol)+'1:'+col(layout.lastCol)+layout.lastRow;return book;
}
let excelModule;
export async function weeklyExcelBlob(s,{chartImage,model,sheetName}={}){if(!globalThis.ExcelJS)excelModule||=new Promise((resolve,reject)=>{const script=document.createElement('script');script.src='https://cdn.jsdelivr.net/npm/exceljs@4.4.0/dist/exceljs.min.js';script.onload=()=>resolve(globalThis.ExcelJS);script.onerror=()=>{excelModule=null;reject(Error('Excel 모듈을 불러오지 못했습니다. 네트워크를 확인해주세요.'));};document.head.append(script);});const ExcelJS=globalThis.ExcelJS||await excelModule,book=buildWeeklyExcel(ExcelJS,s,{chartImage,model,sheetName});return new Blob([await book.xlsx.writeBuffer()],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});}
