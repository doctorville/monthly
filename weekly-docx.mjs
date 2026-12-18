// 주간 업무성과 리포트 Word(.docx): 문서 모델(weeklyDocModel)을 화면·PDF와 같은 순서·모양으로 옮깁니다.
// A4 가로, 머리 띠(보라), 요약 카드 4칸, 1. 주요 지표는 닥터빌·팜빌 나란히(그래프 그림 포함), 2~4 표는 화면과 같은 열 비율.
// D = docx 라이브러리(브라우저에서는 esm.sh로 불러옴), images = 그래프 블록 → {data:Uint8Array,width,height}
const FONT='맑은 고딕',BRAND='626EE6',INK='1E1E1E',MUTED='6B7280',LINE='D5DBE5',HEAD='EAEEF2';
const PAGE_W=16838,PAGE_H=11906,MARGIN=720,CONTENT=PAGE_W-MARGIN*2; // twip(dxa): A4 가로(폭 16838), 여백 0.5인치 · docx는 가로 지정 시 폭·높이를 바꿔 쓰므로 세로 값으로 넘김
export function buildWeeklyDocx(D,model,{images}={}){
 const {Document,Paragraph,TextRun,Table,TableRow,TableCell,WidthType,BorderStyle,ShadingType,ImageRun,PageOrientation,TableLayoutType,AlignmentType}=D;
 const run=(text,o={})=>new TextRun({text:String(text??''),font:FONT,size:o.size||19,bold:!!o.bold,color:o.color||INK});
 // 줄바꿈(\n)은 한 문단 안의 줄바꿈으로
 const para=(text,o={})=>new Paragraph({spacing:{before:o.before??0,after:o.after??60,line:o.line||276},indent:o.indent,alignment:o.align,shading:o.fill?{type:ShadingType.CLEAR,color:'auto',fill:o.fill}:undefined,border:o.bottom?{bottom:{style:BorderStyle.SINGLE,size:12,color:o.bottom,space:4}}:undefined,keepNext:!!o.keepNext,children:String(text??'').split('\n').map((t,i)=>new TextRun({text:t,break:i?1:0,font:FONT,size:o.size||19,bold:!!o.bold,color:o.color||INK}))});
 const none={style:BorderStyle.NONE,size:0,color:'FFFFFF'},noBorders={top:none,bottom:none,left:none,right:none,insideHorizontal:none,insideVertical:none};
 const thin={style:BorderStyle.SINGLE,size:4,color:LINE},grid={top:thin,bottom:thin,left:thin,right:thin,insideHorizontal:thin,insideVertical:thin};
 const cellPad={top:60,bottom:60,left:90,right:90};
 const widthsOf=(perc,total)=>{const sum=perc.reduce((a,b)=>a+b,0)||1;return perc.map(p=>Math.round(p/sum*total));};
 const flagPara=f=>{const fill=f.kind==='date'?'EEF0FF':'FFF4E5',color=f.kind==='date'?'2729D9':'7A4A0B';return new Paragraph({spacing:{before:60,after:0},shading:{type:ShadingType.CLEAR,color:'auto',fill},children:[new TextRun({text:f.text,font:FONT,size:16,color}),new TextRun({text:'사유: ',break:1,font:FONT,size:16,color}),new TextRun({text:f.reason||'미입력',font:FONT,size:16,color:f.reason?color:'C53030'})]});};
 const cellParas=c=>{if(typeof c==='string')return [para(c,{size:17,after:0})];return [...(c.lines||[]).map(l=>para(l.text,{size:17,after:0,bold:l.bold,color:l.muted?MUTED:INK})),...(c.flags||[]).map(flagPara)];};
 function table(b,total){
  const w=widthsOf(b.widths,total),n=w.length;
  const head=new TableRow({tableHeader:true,cantSplit:true,children:b.head.map((h,i)=>new TableCell({width:{size:w[i],type:WidthType.DXA},shading:{type:ShadingType.CLEAR,color:'auto',fill:HEAD},margins:cellPad,children:[para(h,{size:17,bold:true,after:0})]}))});
  const body=b.rows.length?b.rows.map(r=>new TableRow({cantSplit:true,children:Array.from({length:n},(_,i)=>new TableCell({width:{size:w[i],type:WidthType.DXA},margins:cellPad,children:cellParas(r[i]??'')}))})):[new TableRow({children:[new TableCell({columnSpan:n,width:{size:total,type:WidthType.DXA},margins:cellPad,children:[para(b.empty||'자료 없음',{size:17,after:0,color:MUTED})]})]})];
  return new Table({width:{size:total,type:WidthType.DXA},columnWidths:w,layout:TableLayoutType.FIXED,borders:grid,rows:[head,...body]});
 }
 const spacer=()=>new Paragraph({spacing:{before:0,after:80},children:[]});
 function chartPair(list,total){const w=widthsOf(list.map(()=>1),total);return new Table({width:{size:total,type:WidthType.DXA},columnWidths:w,layout:TableLayoutType.FIXED,borders:noBorders,rows:[new TableRow({cantSplit:true,children:list.map((c,i)=>{const img=images?.(c);const px=Math.floor(w[i]/15)-12;return new TableCell({width:{size:w[i],type:WidthType.DXA},margins:{top:40,bottom:40,left:40,right:40},children:img?[new Paragraph({children:[new ImageRun({type:'png',data:img.data,transformation:{width:px,height:Math.round(px*img.height/img.width)}})]})]:[para(c.title,{size:17,bold:true,after:20}),para(c.weeks.map((wk,k)=>wk.slice(5)+'  '+(c.values[k]??'-')).join('\n'),{size:16,color:MUTED})]});})})]});}
 function blocks(list,total){const out=[];for(let i=0;i<list.length;i++){const b=list[i];
  switch(b.t){
   case 'hero':out.push(new Table({width:{size:total,type:WidthType.DXA},columnWidths:[total],borders:noBorders,rows:[new TableRow({children:[new TableCell({width:{size:total,type:WidthType.DXA},shading:{type:ShadingType.CLEAR,color:'auto',fill:BRAND},margins:{top:260,bottom:260,left:360,right:360},children:[para(b.eyebrow,{size:16,bold:true,color:'E8EAFF',after:160}),para(b.title,{size:40,bold:true,color:'FFFFFF',after:60}),para(b.meta,{size:18,color:'E8EAFF',after:0})]})]})]}),spacer());break;
   case 'period':out.push(para(b.text,{size:28,bold:true,color:'2729D9',before:120,after:40}));break;
   case 'muted':out.push(para(b.text,{size:17,color:MUTED}));break;
   case 'note':out.push(para(b.text,{size:17,color:'4B5563',fill:'F5F6FA',after:100}));break;
   case 'h2':out.push(para(b.text,{size:28,bold:true,before:280,after:120,bottom:BRAND,keepNext:true}));break;
   case 'h3':out.push(new Paragraph({spacing:{before:200,after:80},keepNext:true,children:[run(b.text,{size:23,bold:true,color:BRAND}),...(b.count?[run('  '+b.count,{size:18,color:MUTED})]:[])]}));break;
   case 'h4':out.push(new Paragraph({spacing:{before:120,after:60},keepNext:true,children:[run(b.text,{size:21,bold:true}),...(b.count?[run('  '+b.count,{size:17,color:MUTED})]:[])]}));break;
   case 'h5':out.push(para(b.text,{size:18,bold:true,before:100,after:40,keepNext:true}));break;
   case 'stats':{const w=widthsOf(b.items.map(()=>1),total);out.push(new Table({width:{size:total,type:WidthType.DXA},columnWidths:w,layout:TableLayoutType.FIXED,borders:grid,rows:[new TableRow({children:b.items.map(([k,v],n)=>new TableCell({width:{size:w[n],type:WidthType.DXA},shading:{type:ShadingType.CLEAR,color:'auto',fill:'F8F9FC'},margins:{top:120,bottom:120,left:160,right:160},children:[para(k,{size:17,color:MUTED,after:20}),para(v,{size:26,bold:true,after:0})]}))})]}),spacer());break;}
   case 'table':out.push(table(b,total),spacer());break;
   case 'doctitle':out.push(para(b.text,{size:28,bold:true,align:AlignmentType.CENTER,after:200,color:'111111'}));break;
   case 'right':out.push(para(b.text,{size:20,bold:true,align:AlignmentType.RIGHT,after:40,color:'111111'}));break;
   case 'box':{const g={style:BorderStyle.SINGLE,size:4,color:'9A9A9A'};out.push(new Paragraph({spacing:{after:120},children:[]}),new Table({width:{size:total,type:WidthType.DXA},columnWidths:[total],borders:{top:g,bottom:g,left:g,right:g,insideHorizontal:none,insideVertical:none},rows:[new TableRow({children:[new TableCell({width:{size:total,type:WidthType.DXA},shading:{type:ShadingType.CLEAR,color:'auto',fill:'EDEDED'},margins:{top:140,bottom:140,left:220,right:220},children:[para(b.title,{size:20,bold:true,color:'111111',after:80}),...b.lines.map(l=>para(l,{size:19,after:40,color:'111111',indent:{left:280,hanging:280}}))]})]})]}),spacer());break;}
   case 'p':{const st={work:{size:19,bold:true,before:120,after:30,indent:{left:200}},label:{size:17,bold:true,color:BRAND,before:40,after:10,indent:{left:400}},item:{size:18,after:20,indent:{left:640,hanging:260}},bul:{size:18,after:20,indent:{left:860}},note:{size:17,color:'7A4A0B',after:20,indent:{left:400}},plain:{size:19,after:60}}[b.style]||{size:19};out.push(para(b.text,st));break;}
   case 'chart':{const pair=list[i+1]?.t==='chart'?[b,list[++i]]:[b];out.push(chartPair(pair,total));break;}
   case 'columns':{const gapW=240,half=Math.floor((total-gapW)/2);out.push(new Table({width:{size:total,type:WidthType.DXA},columnWidths:[half,gapW,half],layout:TableLayoutType.FIXED,borders:noBorders,rows:[new TableRow({children:[b.cols[0],null,b.cols[1]].map((c,n)=>new TableCell({width:{size:n===1?gapW:half,type:WidthType.DXA},margins:{top:0,bottom:0,left:0,right:0},children:c?[para(c.title,{size:21,bold:true,after:60}),...blocks(c.blocks,half)]:[new Paragraph({children:[]})]}))})]}),spacer());break;}
  }}
  return out;}
 return new Document({creator:'팀워크',title:model.title,styles:{default:{document:{run:{font:FONT,size:19,color:INK}}}},sections:[{properties:{page:{size:{width:PAGE_H,height:PAGE_W,orientation:PageOrientation.LANDSCAPE},margin:{top:MARGIN,bottom:MARGIN,left:MARGIN,right:MARGIN}}},children:blocks(model.blocks,CONTENT)}]});
}
