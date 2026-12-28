import {SavedPicker} from '../../src/zeta/savedPicker';
export async function run(mode:'priority'|'sequential'|'boundary'|'append'){
 const token='offline-list-test',host=document.querySelector<HTMLElement>('[data-testid]')!,visits:number[]=[],decisions:string[]=[],positions:number[]=[];
 const row=(n:number)=>{const el=document.createElement('div');el.dataset.ordinal=String(n);el.innerHTML='<button><span></span><span>합성<span> · </span>항목</span></button><button aria-expanded="false">⋮</button>';
   const body=el.querySelector('button')!;body.children[0].textContent='시험 '+n;body.children[1].append(' '+n);
   body.onclick=()=>{if(host.getAttribute('aria-busy')==='true')throw Error('로딩 중 방문');visits.push(n);};return el;};
 host.replaceChildren(...Array.from({length:30},(_,i)=>row(i+1)));const tail=document.createElement('div');tail.dataset.tail='';host.append(tail);
 host.scrollTop=0;const size=[host.children.length,host.scrollHeight,host.clientHeight];host.scrollTop=500;const middle=host.scrollHeight-host.clientHeight-host.scrollTop;host.scrollTop=1e4;const max=host.scrollTop;host.scrollTop=0;
 const target=mode==='priority'?27:mode==='boundary'?13:mode==='append'?31:30;
 let now=0;const picker=new SavedPicker(document,()=>now);if(!picker.begin(token,true,mode==='priority'||mode==='boundary'?'시험 '+target:undefined))throw Error('시작 거부');
 let appended=false;
 for(let i=0;i<220&&visits.at(-1)!==target;i++){
   now+=2100;const ordinal=visits.length,decision=await picker.nextReady(token,ordinal,()=>true);decisions.push(decision);positions.push(host.scrollTop);
   await new Promise<void>(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve())));
   if(decision==='picked'){
      if(visits.length!==ordinal+1)throw Error('클릭 횟수 불일치');
      if(visits.at(-1)!==target){const before=host.scrollTop;const rebind=await picker.returned(token);if(rebind!=='same-list'||host.scrollTop!==before)throw Error('동일 목록 복귀 '+rebind);}
   }else if(['end','unsafe','stalled'].includes(decision))break;
   if(mode==='append'&&visits.length===30&&host.scrollTop>=host.scrollHeight-host.clientHeight-1&&!appended){
     host.setAttribute('aria-busy','true');now+=2100;const hold=await picker.nextReady(token,visits.length,()=>true);if(hold!=='loading'||visits.length!==30)throw Error('로딩 대기 '+hold);
     tail.before(row(31));host.setAttribute('aria-busy','false');appended=true;
   }
 }
 const expected=mode==='priority'||mode==='boundary'?[target]:Array.from({length:target},(_,i)=>i+1);
 if(size.join()!=='31,2028,867'||middle!==661||max!==1161||visits.join()!==expected.join()||!positions.some(v=>v>0)||window.scrollY!==0)
   throw Error(JSON.stringify({mode,size,middle,max,visits,decisions,positions,outer:window.scrollY}));
 return {mode,size,middle,max,visits,scrolls:decisions.filter(v=>v==='scrolling').length,outer:window.scrollY};
}

type RaceMode='즉시'|'직전'|'직후'|'재생성'|'연속추가'|'복귀'|'경쟁'|'취소'|'가림'|'위치복구'|'무진행'|'새제목';
export async function runRace(mode:RaceMode){
  const host=document.querySelector<HTMLElement>('[data-testid]')!,token='경합',visits:number[]=[],times:number[]=[];
  let now=10000,count=0;const picker=new SavedPicker(document,()=>now),tail=document.createElement('div');tail.dataset.tail='';
  const fail=(reason:string):never=>{throw Error(JSON.stringify({mode,reason,visits,times,trace:picker.diagnostics(token)}));};
  function row(n:number){
    const el=document.createElement('div');el.dataset.ordinal=String(n);el.style.height=(n<=10?71:n<=20?70:n<=25?69:68)+'px';
    el.innerHTML='<button><span></span><span>합성<span> · </span>항목</span></button><button aria-expanded="false">⋮</button>';
    const b=el.querySelector('button')!;b.firstElementChild!.textContent=n===18||mode==='복귀'&&n===19?'목적지':mode==='새제목'&&n===29?'새 우선 제목':'시험 '+n;
    b.children[1].append(' '+n);b.onclick=()=>{visits.push(n);times.push(now);};return el;
  }
  function fill(n:number,rebuild=false){if(rebuild)count=0;if(!count)host.replaceChildren(tail);while(count<n)tail.before(row(++count));}
  const step=()=>picker.nextReady(token,visits.length);
  try{
    host.setAttribute('aria-busy','false');fill(20);host.scrollTop=0;
    if(!picker.begin(token,true,mode==='새제목'?['새 우선 제목','목적지']:'목적지')||await step()!=='scrolling'||host.scrollTop!==544||visits.length)fail('초기 스크롤');
    if(mode==='위치복구'||mode==='무진행'){
      fill(20,true);host.scrollTop=0;now+=1499;if(await step()!=='waiting-gap'||visits.length)fail('재생성 간격');
      ++now;if(await step()!=='scrolling'||host.scrollTop!==544)fail('1회 위치 복구');
      if(mode==='무진행'){fill(20,true);host.scrollTop=0;}
      now+=1500;const code=await step();if(mode==='위치복구'?code!=='picked'||visits.join()!=='18':code!=='stalled'||visits.length||picker.diagnostics(token)?.reason!=='scroll-no-progress')fail('반복 위치 초기화');
      return {mode,code,visits,scrolls:picker.diagnostics(token)?.scrolls};
    }
    if(mode==='연속추가'){fill(24);++now;if(await step()!=='waiting-gap'||visits.length)fail('중간 추가 대기');}
    if(mode==='직전')now+=1499;if(mode==='직후')now+=1501;
    if(mode==='재생성')fill(29,true);else fill(29);
    if(mode==='경쟁'){const copy=host.cloneNode(true) as HTMLElement;host.after(copy);try{if(await step()!=='unsafe'||visits.length)fail('경쟁 차단');}finally{copy.remove();}return {mode,visits};}
    if(mode==='취소'){picker.cancel();if(await step()!=='unsafe'||visits.length)fail('취소 차단');return {mode,visits};}
    if(mode!=='직후'){
      if(await step()!=='waiting-gap'||visits.length)fail('간격 대기');
      const d=picker.diagnostics(token);if(!d||d.cursor!==18||d.loaded!==29||d.visited!==0||d.scrolls!==1||d.visible!==14||d.remaining!==617||d.reason!=='waiting-for-layout')fail('대기 진단');
      now=11500;
    }
    if(mode==='가림'){
      const shield=document.createElement('div');shield.style.cssText='position:fixed;inset:0;z-index:999';document.body.append(shield);
      try{if(await step()!=='unsafe'||visits.length||picker.diagnostics(token)?.reason!=='body-hit-blocked')fail('가림 재검증');}finally{shield.remove();}return {mode,visits};
    }
    if(await step()!=='picked'||visits.join()!=='18'||host.scrollTop!==544)fail('첫 방문');
    if(mode==='복귀'){
      if(await picker.returned(token)!=='same-list')fail('복귀 거부');
      ++now;if(await step()!=='waiting-gap'||visits.length!==1)fail('클릭 간격');
      now+=1500;if(await step()!=='picked'||visits.join()!=='18,19')fail('다음 방문');
    }
    if(mode==='새제목'){
      if(await picker.returned(token)!=='same-list')fail('제목 후보 복귀');
      now+=1500;if(await step()!=='scrolling'||picker.diagnostics(token)?.cursor!==29)fail('신규 우선 후보');
      now+=1500;if(await step()!=='picked'||visits.join()!=='18,29')fail('신규 방문 순서');
    }
    if(await step()!=='unsafe'||new Set(visits).size!==visits.length||window.scrollY!==0)fail('중복 또는 바깥 스크롤');
    return {mode,visits,times,top:host.scrollTop,height:host.scrollHeight};
  }finally{picker.cancel();}
}
