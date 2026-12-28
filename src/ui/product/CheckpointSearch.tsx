import {CopyDiag} from '../diagnostics/CopyDiag';
import {useEffect,useRef,useState} from 'react';
import {savedTravel,type SavedRequest} from '../../application/panel';
import type {Status} from '../../product/savedJourney';

const labels={'title-working':'목적지 제목 변경 중','title-submitted':'제목 제출 · 재확인 대기','title-review':'제목 변경 전 확인','title-confirmed':'제타 제목 재확인 및 연결 완료',opening:'메뉴 여는 중', 'manual-menu':'제타의 이어하기 목록을 직접 열어 주세요', 'manual-return':'저장 목록으로 직접 돌아가 주세요',
  'save-check':'제타 확인창 · 사용자 선택 대기',transition:'대화 전환 중',finding:'저장 대화 찾는 중',preview:'미리보기 확인 중',found:'일치하는 대화를 찾았습니다. 제타에서 대화 이어하기를 직접 눌러 주세요.',
  waiting:'대화 전환 확인 중',arrived:'목적지 대화 도착 확인',moved:'책갈피 이동 완료',offscreen:'대화를 찾았어요. 책갈피 메시지는 화면에 없으니 직접 스크롤해 주세요.',
  changed:'목표 메시지나 활성 답변이 바뀌어 스크롤하지 않았어요.',stopped:'대상 미확인 · 수동 찾기를 이용할 수 있어요.'};
const done=(s:Status)=>['title-review','title-submitted','title-confirmed','moved','arrived','stopped','offscreen','changed'].includes(s.stage);
export function CheckpointSearch({request,close,manual,retry,settled:onSettled,paused=false}:{request:SavedRequest;paused?:boolean;settled?:()=>void;close:()=>void;manual:()=>void;retry?:(verifyOnly:boolean)=>void}){
  const [status,show]=useState<Status|null>(null),alive=useRef(true),started=useRef(false),timer=useRef<ReturnType<typeof setTimeout>|undefined>(undefined);
  const pausedRef=useRef(paused);pausedRef.current=paused;
  const settled=useRef(false),verifyRetry=useRef(!!request.verifyOnly);
  const [lastMenu,keepMenu]=useState<Status['diagnostic']>();
  const closeRef=useRef(close);closeRef.current=close;
  const notify=useRef(onSettled);notify.current=onSettled;
  useEffect(()=>{if(status&&done(status)&&status.stage!=='title-review')notify.current?.();},[status?.stage]);
  // 정상 도착은 위치 표시가 이어받는다. 문제가 있거나 결과가 불확실하면 닫지 않는다.
  useEffect(()=>{if(!status||!['arrived','moved','title-confirmed'].includes(status.stage))return;
    const t=setTimeout(()=>closeRef.current(),1800);return ()=>clearTimeout(t);},[status?.stage]);
  function cancel(){alive.current=false;clearTimeout(timer.current);if(started.current)void savedTravel('saved-cancel',request).catch(()=>{});}
  useEffect(()=>{alive.current=true;const boot=setTimeout(()=>void tick(true),0);const leave=()=>{if(!started.current||settled.current)return;cancel();show(old=>({stage:'stopped',count:old?.count??0,sourceTrace:old?.sourceTrace,listTrace:old?.listTrace,diagnostic:old?.diagnostic,returnTrace:old?.returnTrace,reason:'패널이 숨겨져 탐색을 취소했어요.'}));};
    window.addEventListener('pagehide',leave);
    return ()=>{clearTimeout(boot);window.removeEventListener('pagehide',leave);cancel();};},[request.run]);
  async function tick(first=false,titles?:{approvedOld:string;approvedNew:string}){
    if(!alive.current||first&&started.current)return;
    if(pausedRef.current){if(!titles)timer.current=setTimeout(()=>void tick(first),1200);return;}
    if(first){started.current=true;keepMenu(undefined);show({stage:'finding',count:0});}
    if(document.hidden&&!titles){if(first)started.current=false;timer.current=setTimeout(()=>void tick(first),1200);return;}
    try{
      let out=await (titles?savedTravel('saved-approve-title',request,titles):savedTravel(first?'saved-start':'saved-step',request));
      if(!alive.current)return;
      if(!out)throw Error();
      if(request.saveTitle!==undefined&&out.stage==='title-review'){
        cancel();settled.current=true;show({stage:'stopped',count:out.count,reason:'[title-save-scope-lost] 방금 저장한 승인과 탐색 요청이 일치하지 않아 제목을 변경하지 않았어요.'});return;
      }
      if(out.verifyOnly||out.stage==='title-working'&&out.reason?.includes('[title-populated]'))verifyRetry.current=true;
       if(out.stage==='stopped'){const ended=await savedTravel('saved-result',request).catch(()=>null);if(!alive.current)return;if(ended&&(ended.stage!=='stopped'||!out.sourceTrace&&!!ended.sourceTrace))out=ended;}
      if(out.diagnostic?.structure&&['dialog','menu','multiple','alert'].includes(out.diagnostic.structure.surface))keepMenu(out.diagnostic);
      settled.current=done(out)&&out.stage!=='title-review';show(old=>({...out,arrivalTrace:out.arrivalTrace??old?.arrivalTrace,sourceTrace:out.sourceTrace??old?.sourceTrace,listTrace:out.listTrace??old?.listTrace,titleTrace:out.titleTrace??old?.titleTrace,finalTrace:out.finalTrace??old?.finalTrace,candidateTrace:out.candidateTrace??old?.candidateTrace,count:Math.max(old?.count??0,out.count),diagnostic:out.diagnostic??old?.diagnostic,returnTrace:out.returnTrace??old?.returnTrace}));if(!done(out))timer.current=setTimeout(()=>void tick(),out.nextPollMs===800?800:out.stage==='finding'&&['rebuilt-list','same-list'].includes(out.returnTrace?.result??'')?480:1200);
    }catch{if(alive.current){
      let wait:ReturnType<typeof setTimeout>|undefined;
      const terminal=await Promise.race([savedTravel('saved-result',request).catch(()=>null),new Promise<null>(ok=>{wait=setTimeout(()=>ok(null),1500);})]);clearTimeout(wait);
      if(!alive.current)return;if(terminal&&done(terminal)&&terminal.stage!=='title-review'&&(terminal.stage!=='stopped'||!!terminal.sourceTrace)){settled.current=true;show(terminal);return;}
      cancel();show(old=>({stage:'stopped',count:old?.count??0,sourceTrace:old?.sourceTrace,listTrace:old?.listTrace,diagnostic:old?.diagnostic,returnTrace:old?.returnTrace,reason:'탭 연결이 끊겼거나 응답 제한 시간을 넘겼어요.'}));}}

  }
  return <section className="surface" aria-label="책갈피 저장 대화 찾기"><h2>{request.reviewTitle&&status?.stage==='stopped'?'제타 제목 연동 중단':status?labels[status.stage]:'메뉴 여는 중'}</h2>
    {status&&<p role="status">{request.reviewTitle&&status.stage==='stopped'?'제타 제목을 확인하지 못했어요. 로컬 기록은 그대로예요.':status.stage==='finding'&&status.reason?status.reason:['finding','preview'].includes(status.stage)?(status.count?'대화 '+status.count+'개를 열어봤어요.':'저장된 대화를 찾고 있어요.'):['opening','transition','arrived','moved','title-working','title-confirmed'].includes(status.stage)?'':status.reason?.replace(/\[[^\]]+\]/g,'').trim()}</p>}
    {status?.titleTrace?.skip&&['arrived','moved'].includes(status.stage)&&<p>대화로 이동했어요. 제목은 변경하지 못했어요.</p>}
    {status?.stage==='title-review'&&<div><p>현재 제목: {status.oldTitle}<br/>승인한 새 제목: {status.newTitle}</p><p>두 제목과 대상을 확인한 경우에만 승인하세요. ⋮는 직접 열고, 확장은 검증된 수정창에서만 입력과 완료를 한 번 수행해요.</p><button disabled={paused} onClick={()=>{if(!status.oldTitle||!status.newTitle)return;const titles={approvedOld:status.oldTitle,approvedNew:status.newTitle};show({...status,stage:'title-working'});void tick(false,titles);}}>이 대화의 제목 변경 승인</button><p>제출 후 목록에 다시 들어가 같은 대화의 새 제목을 확인해야 연결돼요. 저장이 확인되지 않으면 자동으로 다시 제출하지 않아요.</p></div>}
    {retry&&status?.stage==='stopped'&&<button disabled={paused} onClick={()=>{cancel();retry(verifyRetry.current);}}>{verifyRetry.current?'제출 결과만 다시 확인':'제목 연동 다시 시도'}</button>}
    {status?.stage==='title-confirmed'&&<p>다음부터 이 제목으로 찾아요.</p>}
    {status?.stage==='manual-menu'&&<p>{status.diagnostic?.dialogs||status.diagnostic?.menus?'메뉴가 열려 있어요. 자동 선택되지 않으면 제타 메뉴의 이어하기를 직접 눌러 주세요.':'우측 상단 ☰를 열어 주세요. 확인된 메뉴에서는 이어하기만 한 번 선택해요.'}</p>}
    {status?.stage==='manual-return'&&<p>미리보기가 목적지와 달라요. 원래 목록을 확인할 수 있을 때만 계속해요.</p>}
    {status?.stage==='found'&&<details><summary>왜 직접 이어가야 하나요?</summary>
      <p>{status.shape?.control==='verified-structure'?'이어하기 버튼 구조는 확인했어요.':'현재 화면의 유일한 이어하기 버튼 구조를 확정하지 못했어요.'} 출발 이야기, 검증된 미리보기, 실측 이어하기 버튼 구조가 모두 일치해야 자동 전환해요. 이번에는 직접 저장 여부를 확인해 주세요.</p>
      {status.shape&&<CopyDiag label="이어하기 버튼 진단" text={JSON.stringify(status.shape,null,2)}/>}
      {status.shape&&<p>표시 이름 일치: {status.shape.labels===2?'2개 이상':status.shape.labels+'개'} · 기본 버튼: {status.shape.nativeButton?'예':'아니요'} · 목록 내부: {status.shape.insideList?'예':'아니요'} · 목록 대화상자 내부: {status.shape.insideDialog?'예':'아니요'} · 비활성: {status.shape.disabled?'예':'아니요'} · 폼: {status.shape.form?'예':'아니요'} · 추가 알림: {status.shape.unexpectedNotice?'있음':'미감지'}</p>}</details>}
    {status&&<details><summary>고급 진단</summary><p>{status.count}개 항목 확인</p>
    {status.sourceTrace&&<details><summary>출발 이야기 식별 진단</summary><pre>{JSON.stringify(status.sourceTrace,null,2)}</pre><CopyDiag label="출발 이야기 식별 진단" text={JSON.stringify(status.sourceTrace,null,2)}/><p>현재 방을 확인한 결과와 이 기기에 메시지 근거를 보강한 결과를 따로 표시해요.</p></details>}
    {status.listTrace&&<details><summary>저장 목록 탐색 상태</summary><pre>{JSON.stringify(status.listTrace,null,2)}</pre><CopyDiag label="저장 목록 탐색 진단" text={JSON.stringify(status.listTrace,null,2)}/><p>현재 불러온 대화 수와 화면에 보이는 수를 구분해요. 저장된 전체 대화 수는 추정하지 않아요.</p></details>}
    {status.titleTrace&&<details><summary>제목 처리 및 이동 재검증</summary><pre>{JSON.stringify(status.titleTrace,null,2)}</pre><CopyDiag label="제목 처리 진단" text={JSON.stringify(status.titleTrace,null,2)}/></details>}
    {status.candidateTrace&&<details><summary>미리보기 목적지 비교</summary><pre>{JSON.stringify(status.candidateTrace,null,2)}</pre><CopyDiag label="후보 비교 진단" text={JSON.stringify(status.candidateTrace,null,2)}/></details>}
    {status.finalTrace&&<details><summary>최종 자동 이어하기 판정</summary><pre>{JSON.stringify(status.finalTrace,null,2)}</pre><CopyDiag label="최종 이어하기 진단" text={JSON.stringify(status.finalTrace,null,2)}/></details>}
    {status.arrivalTrace&&<details><summary>도착 대화 식별 진단</summary><pre>{JSON.stringify(status.arrivalTrace,null,2)}</pre><CopyDiag label="도착 대화 식별 진단" text={JSON.stringify(status.arrivalTrace,null,2)}/></details>}
    {status?.searchMode&&<details><summary>탐색 정보</summary><p>{status.searchMode==='priority'?'제목 일치 후보 우선':'목록 순서로 탐색'} · {((status.elapsedMs??0)/1000).toFixed(1)}초{status.sequentialPosition!=null?' · 원래 목록 '+status.sequentialPosition+'번째':''}</p></details>}
    {request.reviewTitle&&status?.reason&&<details><summary>제목 처리 진단</summary><p>{status.reason}</p></details>}
    {status?.returnTrace&&<details><summary>최근 목록 복귀 · {status.returnTrace.result}</summary><p>{status.returnTrace.attempt}번째 후보 불일치 · {status.returnTrace.mode==='auto'?'자동 복귀':'직접 복귀'} · 확인 {status.count}개</p><pre>{JSON.stringify(status.returnTrace,null,2)}</pre><CopyDiag label="구조 진단" text={JSON.stringify(status.returnTrace,null,2)}/><p>same-list는 같은 목록, rebuilt-list는 재생성된 목록을 재검증한 결과예요. 중단돼도 패널을 닫기 전까지 남아요.</p></details>}
    {status?.diagnostic&&<details><summary>비식별 화면 진단</summary><p>열린 메뉴 {status.diagnostic.menus} · 추가 알림 {status.diagnostic.dialogs} · 알림의 버튼 {status.diagnostic.actions} · 저장 목록 {status.diagnostic.list?'있음':'없음'}. 최대값은 그 이상을 포함해요.</p><pre>{JSON.stringify({top:{structure:status.diagnostic.structure,clicks:status.diagnostic.clicks},frame:status.diagnostic.child??null},null,2)}</pre><CopyDiag label="구조 진단" text={JSON.stringify({top:{structure:status.diagnostic.structure,clicks:status.diagnostic.clicks},frame:status.diagnostic.child??null},null,2)}/><p>누르기 전·후의 구조만 표시해요. 항목 개수 순서: 새로하기, 이어하기, 대화 프로필, 책갈피 목록, 대화 삭제. reason은 판정 코드, wholeCategories는 전체 이름 일치, categories는 말단까지 고려한 컨트롤 수, leafNames는 말단 표식 수예요. 대화 내용이나 식별자는 수집하지 않아요.</p></details>}
    {lastMenu?.structure&&<details><summary>최근 메뉴 판정: {lastMenu.structure.reason}</summary><pre>{JSON.stringify(lastMenu.structure,null,2)}</pre><CopyDiag label="구조 진단" text={JSON.stringify(lastMenu.structure,null,2)}/><p>이 이동 요청에서 최근 본 메뉴나 알림의 판정이에요. 패널을 닫기 전까지 남아 있어요.</p></details>}
    </details>}
    {!request.reviewTitle&&(status&&(status.stage==='stopped'||status.stage==='manual-menu'||status.stage==='manual-return'||status.stage==='save-check'))&&<button disabled={paused} onClick={()=>{cancel();manual();}}>수동 찾기</button>}
    <button onClick={()=>{cancel();close();}}>{status&&done(status)?'닫기':'찾기 취소'}</button>
  </section>;
}
