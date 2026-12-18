// 보고서 초안 본문 표기(팜빌 협업 관리 보고서 초안 방식)
//  [닥터빌]  플랫폼 · 1. 신규  분류 · 1) 업무 · 한 일 / 할 일 / 사유  소제목 · (1) 항목 · ① 번호 항목 · - 하위 항목 · ※ 주석 · 그 외 일반 문단
// 화면(HTML)·Word·Excel이 같은 규칙으로 줄 종류를 나눠 씁니다.
export const reportLabels=['한 일','할 일','사유','진행하지 못한 사유','목표일정 변경 사유','이슈','결과물'];
export function parseReportText(text){let deep=false;return String(text||'').split('\n').map(raw=>{const t=raw.trim();
 if(!t)return {k:'gap',t:''};
 if(/^\[[^\]]+\]$/.test(t)){deep=true;return {k:'cat',t};}
 if(/^\d+\.\s/.test(t)){deep=true;return {k:'goal',t};}
 if(/^\d+\)\s*/.test(t))return {k:deep?'work':'sub',t};
 if(reportLabels.includes(t))return {k:'label',t};
 if(/^\(\d+\)/.test(t))return {k:'item',t};
 if(/^[①-⑳]/.test(t))return {k:'num',t};
 if(/^[-•·]\s*/.test(t))return {k:'bul',t:t.replace(/^[-•·]\s*/,'')};
 if(/^※/.test(t))return {k:'note',t};
 return {k:'p',t};});}
export function reportTextHTML(text,esc){return parseReportText(text).map(l=>l.k==='gap'?'<div class="rb-gap"></div>':'<p class="rb-'+l.k+'">'+esc(l.t)+'</p>').join('');}
export const reportTextStyles='.rb-gap{height:6px}.rb-cat{margin:16px 0 6px;font-size:15px;font-weight:800;color:#2729D9}.rb-goal{margin:12px 0 4px;font-size:14px;font-weight:800;color:#1E1E1E}.rb-work,.rb-sub{margin:10px 0 2px;font-weight:700;color:#1E1E1E}.rb-work{padding-left:10px}.rb-label{margin:4px 0 1px;padding-left:20px;font-size:12.5px;font-weight:700;color:#626EE6}.rb-item,.rb-num{margin:1px 0;padding-left:30px;text-indent:-12px;line-height:1.6}.rb-bul{margin:1px 0;padding-left:42px;line-height:1.6;position:relative}.rb-bul:before{content:"-";position:absolute;left:32px}.rb-note{margin:2px 0;padding-left:20px;font-size:12.5px;color:#7A4A0B}.rb-p{margin:4px 0;line-height:1.65}';
