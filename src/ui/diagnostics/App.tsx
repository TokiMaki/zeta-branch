import {safeMembershipPair} from '../../zeta/titleMembership';
import {CopyDiag} from './CopyDiag';
import {safeTitle,safeProtection} from './safeProbe';
import {Product} from '../product/Product';
import {parseReview,REVIEW_TTL} from '../../domain/branch/review';
import {needsRecheck,RECOVERY_CHECKS} from '../../application/observation';
import {safeDiagnostic} from '../../domain/message/idDiagnostics';
import {useCallback, useEffect, useRef, useState, type ReactNode} from 'react';
import {ownProductPanel,titleProbe,clearReview,clearSnapshots, deleteSnapshot, listSnapshots, makeSafeExport, panelGate, queryDashboard, resetBranch, resetDiagnostics, saveSnapshot, setObservation, type Dashboard} from '../../application/panel';
import {compareSnapshots, type Comparison} from '../../domain/branch/compare';
import {emptyBranch,type BranchView} from '../../domain/branch/diagnostics';
import type {FrameCapture, Screen, Snapshot} from '../../domain/message/model';

const screens:Record<Screen,string>={'not-connected':'미접속',main:'제타 메인',chat:'채팅','saved-rooms':'이어하기 목록',preview:'미리보기',loading:'불러오는 중',unknown:'판정 불가'};
const tabs=['관찰','스냅샷','비교','로그'] as const;
type Tab=typeof tabs[number];
const short=(v:string|null)=>v?v.slice(0,8)+'…':'미확인';
const stamp=(n:number)=>new Date(n).toLocaleString('ko-KR',{hour12:false});
const span=(a:number|null,b:number|null)=>a===null||b===null?'미관찰':a===b?String(a):a+'~'+b;
const flag=(v:boolean|null)=>v===null?'미확인':v?'일치':'불일치';
const status={matched:'내용 일치',different:'내용 다름',unobserved:'한쪽 미관찰',unknown:'판정 불가'};

const observationLabels={active:'관찰 중',stopped:'사용자 관찰 중지',paused:'일시 정지 · 창 또는 탭 복귀 대기',
  reconnecting:'자동 재개 중 · 현재 문서 검증',unavailable:'채팅 화면 확인 대기'};
function Card({title,children}:{title:string;children:ReactNode}) {
  return <section className="card"><h2>{title}</h2>{children}</section>;
}
function KV({values}:{values:[string,ReactNode][]}) {
  return <dl className="kv">{values.map(([k,v])=><div key={k} style={{display:'contents'}}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>;
}
function Rows<T>({items,render}:{items:T[];render:(v:T,i:number)=>ReactNode}) {
  const [n,limit]=useState(30);
  return <><ul className="rows">{items.slice(0,n).map((v,i)=><li key={i}>{render(v,i)}</li>)}</ul>
    {items.length>n&&<button onClick={()=>limit(v=>v+30)}>30개 더 보기 ({Math.min(n,items.length)}/{items.length})</button>}</>;
}
function CaptureDetails({value:c}:{value:FrameCapture}) {
  const ordinary=c.rows.filter(r=>!r.special);
  return <><KV values={[[ '화면',screens[c.screen]],['수집 시각',stamp(c.collectedAt)],['표시 행 / 일반 메시지',c.rows.length+' / '+ordinary.length],
    ['현재 DOM 인덱스',span(c.rows[0]?.index??null,c.rows.at(-1)?.index??null)]]}/>
    {c.rows.length>0&&<details><summary>행별 지문 · 슬라이드 ({c.rows.length})</summary><Rows items={c.rows} render={r=><>
      <b>#{r.index}</b> {r.special?'특수 행':r.normalized?'ID 정규화됨':r.textHash?'내용 확인됨 · ID 형식 미확인':'ID 형식 미확인'}<br/>
      ID <code>{short(r.idHash)}</code> · 텍스트 <code>{short(r.textHash)}</code> ({r.textLength}자)
      {r.slideCount>0&&<span> · 슬라이드 {r.slideCount}개 / {r.activeSlide?'활성 확인':'활성 미확인'}</span>}{r.idDiagnostic&&<details><summary>ID 형식 진단 (원본 제외)</summary><code>{JSON.stringify(safeDiagnostic(r.idDiagnostic))}</code></details>}</>}/></details>}
    {c.rooms.length>0&&<details><summary>이어하기 목록 ({c.rooms.length})</summary><Rows items={c.rooms} render={r=><>
      <b>#{r.index}</b> {r.title??'제목 미저장'} · {r.selectable?'선택 가능':'선택 미확인'}<br/>
      {r.titleDuplicate?'중복 제목 · ':''}{r.previewDuplicate?'중복 미리보기 · ':''}미리보기 <code>{short(r.previewHash)}</code></>}/></details>}</>;
}
function ComparisonDetails({value:v}:{value:Comparison}) {
  const alignment={'same-index':'같은 화면의 인덱스','id-anchor':'고유 ID 지문','text-anchor':'고유 텍스트 지문','undetermined':'판정 불가'};
  return <Card title="비교 결과"><KV values={[[ '정렬 근거',alignment[v.alignment]],['A / B 관찰 행',v.rowsA+' / '+v.rowsB],
    ['A / B 인덱스',[v.rangeA,v.rangeB].map(r=>r?span(...r):'미관찰').join(' / ')],['ID / 텍스트 일치',v.idMatches+' / '+v.textMatches],
    ['최초 내용 불일치',v.firstMismatch?'A '+v.firstMismatch.aIndex+' · B '+v.firstMismatch.bIndex:v.alignment==='undetermined'?'판정 불가':'양쪽 관찰 행에서 없음']]}/>
    <p>{v.reason}</p><p>공통 구간: {v.commonRuns.map(r=>'A '+span(r.aStart,r.aStart+r.length-1)+' ↔ B '+span(r.bStart,r.bStart+r.length-1)).join(', ')||'확인되지 않음'}</p>
    <p>B에서 미관찰(A 인덱스): {v.onlyA.join(', ')||(v.alignment==='undetermined'?'판정 불가':'없음')}</p>
    <p>A에서 미관찰(B 인덱스): {v.onlyB.join(', ')||(v.alignment==='undetermined'?'판정 불가':'없음')}</p>
    <p className="subtle">한쪽에서 보이지 않은 행은 삭제나 분기의 증거가 아닙니다. 일치 구간만으로 부모·자식 관계를 정하지 않습니다.</p>
    <details><summary>행별 결과 ({v.details.length})</summary><Rows items={v.details} render={r=><>
      <b>A {r.aIndex??'—'} / B {r.bIndex??'—'}</b> · {status[r.status]}<br/>ID {flag(r.idMatch)} · 텍스트 {flag(r.textMatch)}</>}/></details></Card>;
}


const branchPhase={idle:'대기','row-observed':'행 상호작용 관찰 (분기 시작 아님)','command-observed':'분기 명령 후보 관찰','waiting-after':'이후 화면 확인 대기',comparable:'전후 비교 가능',insufficient:'근거 부족',expired:'시도 만료 · 취소 여부 미확인'};
const branchLink={none:'행 연결 근거 없음','direct-row':'행 내부 (이전 ID 대조 미확인)','captured-id':'행 내부 · 이전 수집 ID 일치'};
const branchScope={top:'상위 문서',chat:'채팅 프레임'};
function BranchDetails({value:v,reset,busy}:{value:BranchView;reset:()=>void;busy:boolean}){
  const a=v.attempt,c=a?.comparison,lastRow=[...v.events].reverse().find(e=>e.inRow);
  const range=(value:[number,number]|null)=>value?span(...value):'미관찰';
  const reasons={
    'direct-candidate':'명령이 실제 행에 직접 연결됐고 공통 내용과 정상 ID 변화를 확인했습니다.',
    'indirect-candidate':'같은 채팅 문서의 우클릭과 행 외부 명령을 연결한 뒤, 교체된 채팅에서 기준점까지의 내용과 정상 ID 변화를 확인했습니다.',
    'indirect-tail-candidate':'마지막으로 관찰한 메시지에서 분기한 정황입니다. 실제 대화의 끝과 부모 관계는 사용자 확인이 필요합니다.',
    'no-anchor':'직접 또는 검증된 간접 기준점이 없습니다. 최근 클릭 행과 자동 연결하지 않습니다.',
    'anchor-conflict':'직접 기준 행과 직전 우클릭 행이 달라 어느 쪽도 비교 기준으로 쓰지 않습니다.',
    'navigation':'이어하기 목록 또는 미리보기를 거쳤습니다.', 'root-changed':'상위 문서가 바뀌어 F5를 배제할 수 없습니다.',
    'no-replacement':'간접 판정에 필요한 채팅 문서 또는 프레임 교체가 관찰되지 않았습니다.',
    limited:'표본 상한으로 잘려 판정을 보류합니다.', 'ambiguous-anchor':'같은 기준 내용이 반복되어 위치가 모호합니다.',
    'anchor-missing':'양쪽에서 일반 기준 행이 모두 관찰되지 않았습니다.', 'anchor-text':'기준 행 내용이 다르거나 미확인입니다.',
    gap:'공통 구간 안에 빠진 인덱스나 특수 행이 있습니다.', 'prefix-text':'공통 구간에 내용 불일치 또는 미확인 행이 있습니다.',
    'anchor-unobserved':'기준 행의 선택된 본문을 확인하지 못했습니다.', 'partial-text-unverified':'일부 본문이 미확인이고 고유한 대응 순서·방·ID 근거가 충분하지 않습니다.',
    'few-texts':'서로 다른 공통 내용이 충분하지 않습니다.', 'id-evidence':'복수의 정상 ID 변경을 연속 공통 구간에서 확인하지 못했습니다.',
    shape:'기준점 전후의 관찰 구조가 후보 정책과 맞지 않습니다.'
  };
  const why=!a?'우클릭만으로는 분기 시도를 만들지 않습니다.':
    a.sourceStatus!=='fresh'?'출발 자료가 없거나 오래되었습니다. 수동 재수집 후 다시 확인하세요.':
    a.anchorEvidence==='conflict'?reasons['anchor-conflict']:a.blockedByNavigation?reasons.navigation:
    c?.candidate&&c.partialText?'비기준 행의 미확인 본문은 제외하고, 기준점과 고유 본문의 순서 및 ID 교체로 분기 후보를 확인했습니다.':
    c?.decision?reasons[c.decision]:a.indirectRowIndex!=null?'직전 우클릭은 명령 자체의 직접 연결이 아닌 간접 근거일 뿐입니다. 이후 채팅 표본을 기다립니다.':
    a.anchorIndex===null?reasons['no-anchor']:'이후 채팅 표본을 기다립니다.';
  const kind=a?.anchorEvidence??(a?.link==='captured-id' && a.anchorIndex!=null?'direct':'none');
  const verdict=c?.candidate?c.branchShape==='observed-tail'?'분기 후보 · 마지막 관찰 메시지':
    c.branchShape==='middle'?'분기 후보 · 중간 메시지':c.branchShape==='diverged'?'분기 후보 · 기준점 이후 내용 불일치':
    kind==='indirect-contextmenu'?'분기 후보 · 간접 근거':kind==='direct'?'분기 후보 · 직접 근거':'분기 후보 · 근거 유형 미확인':
    kind==='conflict' || c?.repeatedAnchor?'근거 충돌 또는 모호':v.phase==='insufficient' && c?'비교 가능 · 근거 부족':branchPhase[v.phase];
  return <Card title="실시간 분기 관찰"><KV values={[
    ['입력 진단',v.active?'관찰 활성':'관찰 비활성 / 프레임 확인 필요'],['현재 판정',verdict],
    ['최근 상호작용 행',lastRow?.rowIndex??'미확인'],['분기 명령 후보',a?'감지됨':v.events.some(e=>e.command)?'이전 후보 만료':'감지되지 않음'],
    ['우클릭 기준점 후보',v.recentRightClick?.rowIndex??'없음'],['외부 명령의 간접 후보',a?.indirectRowIndex??'미확인'],
    ['기준 메시지',a?.anchorIndex??'미확인'],['실제 비교 기준점',(a?.effectiveAnchorIndex===undefined && kind==='direct'?a?.anchorIndex:a?.effectiveAnchorIndex)??'미확인'],
    ['기준점 유형',kind==='direct'?'직접':kind==='indirect-contextmenu'?'우클릭 간접 연결':kind==='conflict'?'충돌':'미확인'],['직접 연결 근거',a?branchLink[a.link]:'—'],
    ['출발 자료',a?{fresh:'확보',stale:'시점 오래됨',missing:'미확보'}[a.sourceStatus]:'미확보'],
    ['명령 프레임',a?branchScope[a.commandScope]:'미확인'],['화면 전환',a?.screenChanged?'관찰됨':'미확인']]}/>
    {a&&<KV values={[[ '임시 시도 / 시각','T'+a.alias+' · '+stamp(a.at)],['출발 화면',screens[a.sourceScreen]],['출발 인덱스',range(a.sourceRange)],
      ['출발 안정 ID 수',a.sourceIdCount],['출발 수집 시각',a.sourceCollectedAt===null?'미확인':stamp(a.sourceCollectedAt)]]}/>}
    {c&&<KV values={[[ '기준 행 포함',c.anchorIncluded===null?'미확인':c.anchorIncluded?'관찰됨':'미관찰'],['기준 내용',flag(c.anchorTextMatch)],
      ['전 / 후 관찰 범위',range(c.rangeBefore)+' / '+range(c.rangeAfter)],['공통 관찰 범위 (기준점까지)',range(c.commonRange??null)],['공통 내용 일치',c.commonPairs==null?'미확인':c.commonTextMatches+' / '+c.commonPairs],
      ['공통 정상 ID 변경',c.commonPairs==null?'미확인':c.commonIdChanges+' / '+c.commonPairs],['전체 대응 내용 일치',c.textMatches],
      ['정규화 ID 일치 / 불일치',c.idMatches+' / '+c.idMismatches],['ID 미확인 전 / 후 (대응)',c.sourceUnknownIds+' / '+c.afterUnknownIds+' ('+c.pairedUnknownIds+')'],
      ['전 / 후 미대응 행',c.unobservedBefore+' / '+c.unobservedAfter],['기준점 이후 내용 불일치',c.firstMismatchAfter??'관찰되지 않음'],
      ...(c.branchShape==='observed-tail'?[['양쪽 마지막 관찰 행',String(a?.effectiveAnchorIndex??'미확인')],['관계 확인','사용자 확인 필요']] as [string,string][]:[]),
      ['프레임 / 문서 변경',(c.frameChanged?'변경':'동일')+' / '+(c.documentChanged?'변경':'동일')],['표본 상한',c.limited?'일부 행만 비교':'상한 이내']]}/>}
    <p className="subtle">{why} 관찰한 마지막 행이 대화의 끝을 뜻하지 않으며, 미관찰 행은 삭제의 증거가 아닙니다. 실제 부모·자식 관계는 미확정입니다. 임시 정보만 보관하며 성공이나 관계를 자동 등록하지 않습니다.</p>
    <button disabled={busy||(!v.events.length&&!a&&v.phase==='idle')} onClick={reset}>임시 분기 기록 초기화</button>
    <details><summary>최근 입력 구조 진단 ({v.events.length}개)</summary><Rows items={[...v.events].reverse()} render={e=><>
      #{e.order} · {stamp(e.at)} · {branchScope[e.scope]} / {screens[e.screen]}<br/>
      {e.kind} · {e.tag} / {e.role} · {e.inRow?'행 '+e.rowIndex:'행 외부'} · {e.command?'명령 후보':'일반 입력'}<br/>
      {branchLink[e.link]} · ID {e.idObserved?short(e.capturedIdHash):'미확인'} · 내용 {e.textObserved?'지문 있음':'미확인'}
      {e.special?' · 특수 행':''}{e.activeSlide?' · 활성 슬라이드':''}</>}/></details>
    <p className="subtle">최근 입력은 최대 24개이며, 검증한 명령은 대상이 바뀔 때까지 유지해요. 안전 JSON에는 입력 문구·실제 문서/탭 식별자·분기 지문 값을 넣지 않습니다.</p></Card>;
}

export function App({product=false}:{product?:boolean}={}) {
  const [titleDiag,setTitleDiag]=useState(''),[protect,setProtect]=useState(''),[membership,setMembership]=useState('');
  const probeEpoch=useRef(0);
  const [developer,setDeveloper]=useState(false);
  const [tab,choose]=useState<Tab>('관찰'), [view,setView]=useState<Dashboard|null>(null),[panelTab,setPanelTab]=useState<number|null>(null),[leftRooms,setLeftRooms]=useState<Set<number>>(()=>new Set()), [items,setItems]=useState<Snapshot[]>([]);
  const [fault,setFault]=useState(''), [storeFault,setStoreFault]=useState(''), [note,setNote]=useState(''), [name,setName]=useState('');
  const [busy,setBusy]=useState(false),[reading,setReading]=useState(false),[pending,confirm]=useState<{id:string|null}|null>(null);
  const [a,selectA]=useState(''),[b,selectB]=useState(''),[result,showResult]=useState<{a:string;b:string;v:Comparison}|null>(null);
  const alive=useRef(false),epoch=useRef(0),storeEpoch=useRef(0),line=useRef<Promise<void>>(Promise.resolve());
  const active=useRef<Dashboard|null>(null), inFlight=useRef<number|null>(null),locked=useRef(false);
  const retries=useRef(0),lastFocusProbe=useRef<number|null>(null);
  const manualScope=useRef<{documentId:string|null;contextHash:string|null;tabId:number|null}|null>(null);
  const refresh=useCallback((force=false)=>{
    const e=epoch.current;if(!alive.current||document.hidden||inFlight.current===e||locked.current)return;
    inFlight.current=e;setReading(true);if(force){setNote('');retries.current=0;}
    const run=async()=>{
      try {
        if(alive.current&&e===epoch.current&&!document.hidden){
          const v=await queryDashboard(force,force?active.current?.tabId??undefined:undefined);
          if(alive.current&&e===epoch.current){
            const scope={tabId:v.tabId,documentId:v.frames.find(f=>f.frameId===v.selectedFrameId)?.documentId??null,contextHash:v.capture?.contextHash??null};
            const last=manualScope.current;
            if(last && (last.tabId!==scope.tabId || last.documentId!==scope.documentId || last.contextHash!==scope.contextHash)){
              setNote('');manualScope.current=null;
            }
            // 배경 검증 당시의 비활성은 실패가 아니다. 현재 복귀 여부는 별도 창/탭 확인에서 판단한다.
            const waitingForWindow=(product||v.observationIntent===true) && v.observationReason==='window-not-focused';
            if(v.observing || v.observationIntent===false)lastFocusProbe.current=null;
            retries.current=needsRecheck(v) && !waitingForWindow?Math.min(RECOVERY_CHECKS,retries.current+1):0;
            const next={...v,recoveryChecks:retries.current,waitingForWindow};
            active.current=next;if(v.tabId!=null)setPanelTab(v.tabId);if(v.tabId!=null&&(v.roomKey||v.screen==='chat'&&v.capture?.visible&&!v.roomBlocked)){const id=v.tabId;setLeftRooms(old=>{if(!old.has(id))return old;const next=new Set(old);next.delete(id);return next;});}setView(next);setFault('');
            if(force){manualScope.current=scope;setNote(v.manualCollectedAt!=null?'수동 재수집 완료 · '+stamp(v.manualCollectedAt):'수동 재수집 실패 · 현재 프레임을 확인할 수 없습니다.');}
          }
        }
      } catch { if(alive.current&&e===epoch.current){active.current=null;setView(null);setFault('현재 탭의 진단 정보를 읽지 못했습니다. 제타 탭을 새로고침한 뒤 다시 수집하세요.');} }
      finally{if(inFlight.current===e){inFlight.current=null;if(alive.current)setReading(false);}}
    };
    line.current=line.current.then(run,run);
  },[product]);
  // 미연결/일시 정지로 조회가 멎은 열린 패널에서도 만료된 과거 후보를 계속 표시하지 않는다.
  const recent=parseReview(view?.recentCandidate);
  useEffect(()=>{
    if(!recent)return;
    const timer=window.setTimeout(()=>setView(v=>v?.recentCandidate?.id===recent.id?{...v,recentCandidate:null}:v),
      Math.max(1,recent.at+REVIEW_TTL-Date.now()));
    return ()=>window.clearTimeout(timer);
  },[recent?.id,recent?.at]);
  const reload=useCallback(async()=>{
    const e=++storeEpoch.current;
    try {const values=await listSnapshots();if(alive.current&&e===storeEpoch.current){setItems(values);setStoreFault('');}}
    catch{if(alive.current&&e===storeEpoch.current){setItems([]);showResult(null);setStoreFault('저장 목록을 읽지 못했습니다. 다시 불러오세요.');}}
  },[]);
  useEffect(()=>{if(!product)return;
    let queued=false,closed=false;
    const close=ownProductPanel(id=>{
      if(closed||queued||active.current?.tabId!==id||!active.current.observationIntent)return;
      queued=true;void line.current.finally(()=>{queued=false;if(!closed&&active.current?.tabId===id)refresh();});
    });return ()=>{closed=true;close();};
  },[product,refresh]);
  useEffect(()=>{
    alive.current=true;refresh();
    function changed(){probeEpoch.current++;setTitleDiag('');setProtect('');setMembership('');retries.current=0;epoch.current++;inFlight.current=null;active.current=null;setView(null);setFault('');setNote('');setReading(false);if(!document.hidden)refresh();}
    const updated=(id:number,info:chrome.tabs.TabChangeInfo)=>{
      if(product&&info.url){try{const u=new URL(info.url);if(u.origin!=='https://zeta-ai.io'||['/','/ko','/ko/'].includes(u.pathname))setLeftRooms(old=>new Set(old).add(id));}catch{/* 주소 미확인은 이탈 근거가 아니다. */}}
      if(id===active.current?.tabId&&(info.status||info.url))changed();};
    let ownerWindow:number|undefined,disposed=false,lastFocus:number|undefined;
    void chrome.windows.getCurrent().then(w=>{if(!disposed)ownerWindow=w.id;}).catch(()=>{});
    const activated=(info:chrome.tabs.TabActiveInfo)=>{if(ownerWindow===undefined || info.windowId===ownerWindow){setPanelTab(info.tabId);changed();}};
    const removed=(id:number)=>{setLeftRooms(old=>new Set(old).add(id));setPanelTab(old=>old===id?null:old);if(active.current?.tabId===id)changed();};
    const visibility=()=>changed();
    const surface=()=>{if(!document.hidden && !active.current?.observing&&!active.current?.menuPending)changed();};
    const focus=(id:number)=>{const previous=lastFocus;lastFocus=id;
      // 이탈 신호가 누락되면 복귀 ID가 직전과 같을 수 있다. 대기 중 소유 창 신호는 재확인한다.
      if(id===previous && !(id===ownerWindow && needsRecheck(active.current)))return;
      if(ownerWindow===undefined || id===ownerWindow || previous===ownerWindow || previous===undefined || id===chrome.windows.WINDOW_ID_NONE)changed();};
    chrome.tabs.onRemoved.addListener(removed);window.addEventListener('focus',surface);window.addEventListener('pageshow',surface);
    chrome.tabs.onActivated.addListener(activated);chrome.tabs.onUpdated.addListener(updated);
    chrome.windows.onFocusChanged.addListener(focus);document.addEventListener('visibilitychange',visibility);
    return ()=>{disposed=true;alive.current=false;epoch.current++;storeEpoch.current++;inFlight.current=null;
      chrome.tabs.onRemoved.removeListener(removed);window.removeEventListener('focus',surface);window.removeEventListener('pageshow',surface);
      chrome.tabs.onActivated.removeListener(activated);chrome.tabs.onUpdated.removeListener(updated);
      chrome.windows.onFocusChanged.removeListener(focus);document.removeEventListener('visibilitychange',visibility);};
  },[refresh,product]);
  useEffect(()=>{
    if(product&&!developer)return;
    void reload();
    const changedStorage=(changes:Record<string,unknown>,area:string)=>{if(area==='local'&&Object.keys(changes).some(k=>k.startsWith('zeta.spike.v1.snapshot.')))void reload();};
    chrome.storage.onChanged.addListener(changedStorage);
    return ()=>{storeEpoch.current++;chrome.storage.onChanged.removeListener(changedStorage);};
  },[product,developer,reload]);
  useEffect(()=>{
    const retry=needsRecheck(view) && retries.current>0 && retries.current<RECOVERY_CHECKS;
    const productIdle=product&&!view?.waitingForWindow&&(!view||!view.observationIntent||view.observationStatus!=='paused'&&view.recoveryChecks!==RECOVERY_CHECKS);
    if((!view?.observing&&!retry&&!view?.loadingGap&&!view?.menuPending&&!productIdle)||busy||reading||document.hidden)return;
    const e=epoch.current;
    const timer=window.setTimeout(()=>{if(epoch.current===e && !locked.current)refresh();},view?.loadingGap&&retries.current>=RECOVERY_CHECKS?6000:productIdle&&!view?.observing&&!retry&&!view?.menuPending?6000:1800);return ()=>clearTimeout(timer);
  },[view,busy,reading,refresh,product]);
  // 이벤트 누락 대비: 보이는 대기 패널만 초기에 한 번, 이후 12초 간격으로 창/탭 메타데이터를 확인한다.
  // 빠른 재확인 이후에는 활성 탭임을 확인했을 때만 낮은 빈도로 다시 표집한다.
  useEffect(()=>{
    if(!(view?.observationIntent||product&&view?.waitingForWindow) || !(view.waitingForWindow || view.recoveryChecks===RECOVERY_CHECKS) || busy || reading || document.hidden)return;
    const e=epoch.current,target=view.tabId;
    let disposed=false,timer:number,unverified=0;
    const valid=()=>!disposed && alive.current && e===epoch.current && !document.hidden && !locked.current;
    const check=async()=>{
      if(!valid() || inFlight.current!==null)return;
      const gate=await panelGate(target);
      if(!valid())return;
      unverified=gate==='unverified'?unverified+1:0;
      if(view.waitingForWindow && unverified>=3){
        // 패널 쪽 창 API만 일시 실패했을 수 있다. 한 번의 독립된 배경 검사도 활성 검증을 우회하지 않는다.
        lastFocusProbe.current=Date.now();refresh();return;
      }
      if(gate==='away'){
        lastFocusProbe.current=null;
        // 소진 이후 정상 이탈을 새로 관측한 경우, 배경의 일시 정지와 의사를 다시 확인한다.
        if(!view.waitingForWindow){retries.current=0;refresh();return;}
      }else if(gate==='tab-changed'||gate==='ready'){lastFocusProbe.current=Date.now();if(view.waitingForWindow||gate==='tab-changed')retries.current=0;refresh();return;}
      timer=window.setTimeout(()=>{void check();},12_000);
    };
    // 두 API의 포커스 정보가 계속 엇갈려도 실수집 요청을 빠르게 반복하지 않는다.
    const recentlyProbed=lastFocusProbe.current!==null && Date.now()-lastFocusProbe.current<12_000;
    timer=window.setTimeout(()=>{void check();},view.waitingForWindow && !recentlyProbed?1800:12_000);
    return ()=>{disposed=true;clearTimeout(timer);};
  },[view,busy,reading,refresh,product]);
  async function action(fn:(e:number)=>Promise<void>,failure:string,urgent=false) {
    if(locked.current)return;locked.current=true;setBusy(true);setNote('');
    const e=++epoch.current;inFlight.current=null;
    const run=async()=>{if(alive.current&&e===epoch.current)await fn(e);};
    // 직접 중지는 이전 조회 완료를 기다리지 않는다. 늦은 결과는 세대로 폐기한다.
    const next=urgent?run():line.current.then(run,run);if(!urgent)line.current=next.catch(()=>{});
    try{await next;}catch{if(alive.current&&epoch.current===e){active.current=null;setView(null);setNote(failure);}}
    finally{locked.current=false;if(alive.current){setBusy(false);setReading(false);refresh();}}
  }
  function tabAction(kind:'toggle'|'reset'|'branch-reset'|'review-clear'){
    const v=active.current;if(v?.tabId==null)return;
    void action(async()=>{if(kind==='toggle')await setObservation(!(v.observationIntent??v.observing),v.tabId!);else if(kind==='branch-reset')await resetBranch(v.tabId!);else if(kind==='review-clear')await clearReview(v.tabId!);else await resetDiagnostics(v.tabId!);},'탭이 바뀌었거나 진단 명령이 실패했습니다. 현재 탭에서 다시 시도하세요.',kind==='toggle' && !!(v.observationIntent??v.observing));
  }
  const capture=view?.capture, saveable=!!capture&&capture.visible&&!['unknown','loading','not-connected'].includes(capture.screen);
  function save(){if(!saveable||!capture||!name.trim())return;
    void action(async e=>{await saveSnapshot(name,capture);await reload();if(alive.current&&epoch.current===e){setName('');setNote('스냅샷을 저장했습니다.');}},'스냅샷을 저장하지 못했습니다. 저장 공간을 확인하세요.');}
  function remove(){if(!pending)return;const id=pending.id;confirm(null);
    void action(async e=>{if(id===null)await clearSnapshots();else await deleteSnapshot(id);
      await reload();if(alive.current&&e===epoch.current){showResult(null);setNote('삭제했습니다. 제타 대화는 변경하지 않았습니다.');}},'스냅샷을 삭제하지 못했습니다.');}
  function compare(){const left=items.find(x=>x.id===a), right=items.find(x=>x.id===b);if(left&&right&&a!==b)showResult({a,b,v:compareSnapshots(left,right)});}
  const chosen=(side:'A'|'B',id:string,setId:(s:string)=>void)=><label className="field">{side}
    <select value={id} onChange={e=>{setId(e.target.value);showResult(null);}}><option value="">스냅샷 선택</option>
      {items.map(s=><option value={s.id} key={s.id}>{s.name} · {stamp(s.createdAt)}</option>)}</select></label>;
  const details=result&&items.some(s=>s.id===result.a)&&items.some(s=>s.id===result.b)?result.v:null;
  if(product&&!developer)return <Product view={view} panelTab={panelTab} leftRoom={panelTab!=null&&leftRooms.has(panelTab)} busy={busy||reading} refresh={()=>refresh(true)} toggle={()=>tabAction('toggle')} diagnostics={()=>setDeveloper(true)} warning={fault}/>;
  return <main>{product&&<button onClick={()=>setDeveloper(false)}>이야기 트리로 돌아가기</button>}<header><small>ZETA BRANCH / LOCAL</small><h1>분기 관찰 도구</h1></header>
    <nav role="tablist" aria-label="진단 화면">{tabs.map((t,i)=><button key={t} role="tab" id={'tab-'+i} aria-controls="content" aria-selected={tab===t} tabIndex={t===tab?0:-1}
      onClick={()=>{choose(t);confirm(null);setNote('');}} onKeyDown={e=>{const j=e.key==='ArrowRight'?(i+1)%4:e.key==='ArrowLeft'?(i+3)%4:e.key==='Home'?0:e.key==='End'?3:-1;
        if(j>=0){e.preventDefault();choose(tabs[j]);confirm(null);document.getElementById('tab-'+j)?.focus();}}}>{t}</button>)}</nav>
    <div role="status" aria-live="polite">{fault&&<p className="warn">{fault}</p>}{storeFault&&<p className="warn">{storeFault}</p>}{note&&<p className="note">{note}</p>}</div>
    <div role="tabpanel" id="content" aria-labelledby={'tab-'+tabs.indexOf(tab)}>
    {tab==='관찰'&&<><Card title="현재 연결"><KV values={[[ '연결 상태',!view?(reading?'확인 중':'확인 실패'):view.screen==='not-connected'?'제타에 연결되지 않음':view.capture?'연결됨':'프레임 확인 필요'],
      ['화면',view?screens[view.screen]:'미확인'],['활성 탭 / 선택 프레임',(view?.tabId??'—')+' / '+(view?.selectedFrameId??'—')],['변화 관찰',needsRecheck(view) && view?.observationStatus==='unavailable' && retries.current<RECOVERY_CHECKS?observationLabels.reconnecting:view?.observationStatus?observationLabels[view.observationStatus]:view?.observing?'관찰 중':'중지됨']]}/>
      {view?.frames.length? <details><summary>프레임 {view.frames.length}개</summary>{view.frames.map(f=><p key={f.documentId}>#{f.frameId} · {screens[f.screen]} · {f.visible?'표시':'숨김'}{f.frameId===view.selectedFrameId?' · 선택됨':''}</p>)}</details>:null}
      {view?.newSession&&<p className="subtle">문서와 프레임을 다시 검증했습니다. 이전 누적 범위와 분리해 새로 수집합니다.</p>}
      {view?.waitingForWindow&&<p className="subtle">창 복귀 대기 · 제타 창으로 돌아오면 현재 탭을 다시 확인해 자동 재개합니다.</p>}
      {needsRecheck(view)&&retries.current>0&&<p className={retries.current>=RECOVERY_CHECKS?'warn':'subtle'}>{retries.current>=RECOVERY_CHECKS?'대화 준비를 기다리고 있어요.':'활성 창·탭·프레임 재확인 대기'} ({retries.current}/{RECOVERY_CHECKS}{view?.observationReason?' · '+view.observationReason:''})</p>}
      {view?.warnings.map(w=><p className="warn" key={w}>{w}</p>)}
      <div className="actions"><button disabled={busy||view?.tabId==null||(view.screen==='not-connected'&&!view.observationIntent)} onClick={()=>tabAction('toggle')}>{(view?.observationIntent??view?.observing)?'관찰 중지':'관찰 시작'}</button>
      <button disabled={busy||reading} onClick={()=>refresh(true)}>{reading?'수집 중…':'수동 새로고침'}</button></div></Card>
      <Card title="메시지 관찰 범위">{view&&capture?<><KV values={[[ '현재 일반 메시지',capture.rows.filter(r=>!r.special).length],['누적 고유 메시지',view.stats.unique],
        ['누적 인덱스',span(view.stats.min,view.stats.max)],['누적 범위 내 미관찰',view.stats.gaps.map(r=>span(...r)).join(', ')||(view.stats.min===null?'아직 집계 없음':'없음')]]}/>
        <CaptureDetails value={capture}/></>:<p>현재 확인된 수집 자료가 없습니다.</p>}
        <p className="subtle">현재 DOM과 누적 관찰은 다릅니다. 스크롤로 사라진 행을 삭제로 보지 않습니다.</p></Card>
      <BranchDetails value={view?.branch??emptyBranch()} reset={()=>tabAction('branch-reset')} busy={busy}/>
      <Card title="최근 감지한 분기 후보">{recent?<><KV values={[
        ['감지 시각',stamp(recent.at)],['분기 유형',{middle:'중간 메시지','observed-tail':'마지막 관찰 메시지',diverged:'기준점 이후 내용 변경'}[recent.shape]],
        ['비교 기준 메시지',recent.anchor+'번'],['입력 근거',recent.evidence==='direct'?'직접 연결':'우클릭 간접 연결'],
        ['공통 내용',recent.textMatches+' / '+recent.pairs],['정상 ID 변경',recent.idChanges+' / '+recent.pairs]]}/>
        <p className="subtle">이 탭의 과거 기록입니다. 현재 시도가 아니며 사용자 확인이 필요합니다. 최대 10분간 보관합니다.</p>
        <button disabled={busy} onClick={()=>tabAction('review-clear')}>최근 후보 지우기</button></>:<p>검토할 최근 후보가 없습니다.</p>}</Card>
      <Card title="현재 스냅샷 저장"><label className="field">이름<input maxLength={80} value={name} onChange={e=>setName(e.target.value)} placeholder="예: 첫 번째 분기"/></label>
        <button disabled={busy||!saveable||!name.trim()} onClick={save}>현재 스냅샷 저장</button></Card></>}
    {tab==='스냅샷'&&<Card title={'로컬 스냅샷 · '+items.length+'개'}><div className="actions"><button onClick={()=>void reload()}>목록 새로고침</button>
      <button className="danger" disabled={busy||!items.length} onClick={()=>confirm({id:null})}>전체 삭제</button></div>
      {pending&&<div role="alert"><p>{pending.id===null?'모든 로컬 스냅샷을':'선택한 로컬 스냅샷을'} 삭제할까요? 되돌릴 수 없습니다.</p>
        <div className="actions"><button className="danger" onClick={remove} disabled={busy}>삭제 확인</button><button onClick={()=>confirm(null)}>취소</button></div></div>}
      {!items.length&&<p>저장된 스냅샷이 없습니다.</p>}{items.map(s=><article key={s.id}><h3>{s.name}</h3><p>{stamp(s.createdAt)} · {screens[s.capture.screen]} · 일반 메시지 {s.capture.rows.filter(r=>!r.special).length}개</p>
        <details><summary>스냅샷 상세</summary><CaptureDetails value={s.capture}/></details><button disabled={busy} onClick={()=>confirm({id:s.id})}>개별 삭제</button></article>)}</Card>}
    {tab==='비교'&&<><Card title="두 시점 비교">{chosen('A',a,selectA)}{chosen('B',b,selectB)}
      <button disabled={!items.some(s=>s.id===a)||!items.some(s=>s.id===b)||a===b} onClick={compare}>비교 실행</button>
      {items.length<2&&<p className="subtle">비교하려면 스냅샷 두 개를 저장하세요.</p>}</Card>{details&&<ComparisonDetails value={details}/>}</>}
    {tab==='로그'&&<details><summary>제목 수정 구조 진단 (읽기 전용)</summary><button disabled={view?.tabId==null} onClick={async()=>{if(view?.tabId==null)return;const gen=++probeEpoch.current,id=view.tabId;const current=()=>alive.current&&gen===probeEpoch.current&&active.current?.tabId===id;
      try{const result=await titleProbe(id);if(!current())return;const samples=safeMembershipPair(result?.membership);setMembership(result&&(samples.current||samples.lastFailure)?JSON.stringify(samples,null,2):'');setTitleDiag(result?JSON.stringify(safeTitle(result),null,2):'표면 미확인');setProtect(result?.protection?JSON.stringify(safeProtection(result.protection),null,2):'');}catch{if(current()){setTitleDiag('연결 미확인');setProtect('');setMembership('');}}}}>현재 구조만 확인</button><pre>{titleDiag}</pre><CopyDiag text={titleDiag} label="제목 진단"/><p>top은 상위 문서, frame은 현재 유일하게 보이는 승인된 프레임이에요. 자동 입력이나 저장 증거가 아니에요.</p>
      <h3>메뉴 소속 구조 · 읽기 전용</h3><p>메뉴를 연 채 ‘현재 구조만 확인’을 누르세요. current는 현재, lastFailure는 같은 문서에서 보존한 직전 실패입니다. 이전 입력 자료가 없으면 unknown으로 표시합니다.</p><pre>{membership||'구조 표본 없음'}</pre><CopyDiag text={membership} label="메뉴 소속 구조"/>
      <h3>직전 직접 이어하기 · 저장 보호 진단</h3><pre>{protect||'기록 미확인'}</pre><CopyDiag text={protect} label="저장 보호 진단"/><p>이동 안내에서 직접 누른 뒤 같은 탭에서 확인하세요. 저장 선택지를 조작하지 않아요. 확인창 미관찰은 저장 완료를 뜻하지 않아요.</p></details>}
    {tab==='로그'&&<Card title="진단 이벤트"><p className="subtle">{view?.observing?'관찰 중 · 자동 갱신':'관찰 중지 · 자동 갱신 안 함'}</p>
      <div className="actions"><button disabled={busy||!view?.events.length} onClick={()=>tabAction('reset')}>로그 초기화</button>
      <button disabled={!view||!!storeFault} onClick={async()=>{if(!view)return;try{await navigator.clipboard.writeText(JSON.stringify(makeSafeExport(view,items),null,2));setNote('개인정보를 제외한 진단 JSON을 복사했습니다. 지문도 공유에 주의하세요.');}
        catch{setNote('클립보드에 복사하지 못했습니다. 브라우저의 권한을 확인하세요.');}}}>안전한 JSON 복사</button></div>
      {view?.events.length?<Rows items={[...view.events].reverse()} render={e=><div className="log"><time>{new Date(e.at).toLocaleTimeString('ko-KR',{hour12:false})}</time><span>{e.type}</span><b>{e.count}건</b></div>}/>:<p>현재 표시할 이벤트가 없습니다.</p>}</Card>}
    </div></main>;
}
