import {activeRoom,rootRegistration,branchDestination} from '../../product/room';
import {useDisplayLocation} from './useDisplayLocation';
import {AutoBranchTrace,type SaveTrace} from './AutoBranchTrace';
import {automaticOperation,autoEvidence} from '../../product/autoBranch';
import {NextBranch} from './NextBranch';
import {CheckpointSearch} from './CheckpointSearch';
import type {SavedRequest} from '../../application/panel';
import {useEffect,useRef,useState} from 'react';
import type {Dashboard} from '../../application/observation';
import {queryDashboard,resetBranch} from '../../application/panel';
import {identify,compareMarks,evidence} from '../../product/identity';
import {KEY,nextTitle,type Book,type Op,type Reservation} from '../../product/model';
import {readBook,commit} from '../../product/repository';
import type {TreeCameraMemory} from './Tree';
import {Scenes} from './Scenes';
import {lastIndex,locate} from '../../product/scenes';
import './styles.css';

const unverifiedTitleNotice='이름은 이 기기에 저장했어요. 열린 대화를 확인할 수 없어 제타 제목은 바꾸지 않았어요.';
type Form='root'|'candidate'|'rename'|'plot'|'drop-node'|'drop-plot'|null;
type Journey={tab:number;target:string;preview:boolean;checkpoint?:string;origin?:string};
type Props={view:Dashboard|null;panelTab?:number|null;leftRoom?:boolean;busy:boolean;refresh:()=>void;toggle:()=>void;diagnostics:()=>void;warning:string};
function doc(v:Dashboard|null){return v?.frames.find(f=>f.frameId===v.selectedFrameId)?.documentId;}
const topDoc=(v:Dashboard|null)=>v?.frames.find(f=>f.frameId===0&&f.visible)?.documentId;
function sameChat(a:Dashboard|null,b:Dashboard|null){
  return !!a&&!!b&&a.tabId!=null&&a.tabId===b.tabId&&!!doc(a)&&doc(a)===doc(b)&&topDoc(a)===topDoc(b)&&a.screen==='chat'&&b.screen==='chat'&&!!b.capture?.visible&&!b.roomBlocked&&
    (a.roomKey||b.roomKey?a.roomKey===b.roomKey:compareMarks(evidence(a.capture),evidence(b.capture))==='same');
}
// 현재 대화 지문이 검증된 두 표본이 있을 때만 전진한 창을 저장한다. 과거 위치/미리보기는 기록을 갱신하지 않는다.
function learnSample(v:Dashboard){
  const c=v.capture;if(!v.roomKey||!topDoc(v)||!doc(v)||v.screen!=='chat'||!c?.visible||c.screen!=='chat'||
    v.roomBlocked||v.waitingForWindow||v.loadingGap||v.menuPending||v.displayOrigin||v.branchPending)return [];
  const rows=evidence(c,c.rows.length);
  return rows.length===c.rows.filter(r=>!r.special).length?rows:[];
}
export function Product({view:incoming,panelTab,leftRoom,busy,refresh,toggle,diagnostics,warning}:Props){
  const v=panelTab===undefined||incoming?.tabId===panelTab?incoming:null; // 늦은 다른 탭의 표본/작업 상태에는 현재 탭 권한이 없다.
  const [book,setBook]=useState<Book|null>(null),[fault,setFault]=useState(''),[note,setNote]=useState('');
  const [selections,setSelections]=useState<Record<string,string>>({});
  const [form,setForm]=useState<Form>(null),[title,setTitle]=useState(''),[name,setName]=useState(''),[choice,setChoice]=useState('');
  const [saving,setSaving]=useState(false),[ignored,ignore]=useState(''),[journey,travel]=useState<Journey|null>(null);
  const [finishedRun,setFinishedRun]=useState<string|null>(null);
  const [manage,setManage]=useState(false),[removePlot,setRemovePlot]=useState<string|null>(null);
  const [hint,setHint]=useState(''),[applyTitle,wantTitle]=useState(false);
  const [cross,setCross]=useState<(SavedRequest&{node:string})|null>(null);
  const crossOrigin=useRef<string|null>(null);
  const moving=!!cross&&finishedRun!==cross.run&&(panelTab??v?.tabId??cross.expectedTabId)===cross.expectedTabId;
  const latest=useRef(v);latest.current=v;
  const learnEpoch=useRef(0); // 클릭 즉시 이전 관찰 보강을 폐기한다. 이동은 이 저장을 기다리지 않는다.
  const frame=useRef<{v:Dashboard|null;candidate?:string;plot?:string;node?:string;scope?:string;tab?:number|null}|null>(null),alive=useRef(true),lock=useRef(false),registering=useRef(false);
  const seq=useRef(0);async function reload(){const n=++seq.current;try{const next=await readBook();if(alive.current&&seq.current===n){setBook(next);setFault('');}}catch(e){if(alive.current&&seq.current===n){setBook(null);setFault(e instanceof Error?e.message:'로컬 기록을 읽지 못했습니다.');}}}
  useEffect(()=>{alive.current=true;void reload();const changed=(d:Record<string,unknown>,a:string)=>{if(a==='local'&&KEY in d&&!registering.current)void reload();};
    chrome.storage.onChanged.addListener(changed);return ()=>{alive.current=false;seq.current++;chrome.storage.onChanged.removeListener(changed);};},[]);
  const away=v?.waitingForWindow||v?.observationReason==='window-not-focused'||v?.observationReason==='window-unverified'||v?.observationReason==='tab-not-active';
  const plots=book?.plots??[],nodes=plots.flatMap(p=>p.nodes),m=evidence(v?.capture),chat=!away&&(panelTab===undefined||v?.tabId===panelTab)&&!leftRoom&&v?.screen==='chat'&&v.capture?.visible;
  const match=chat?activeRoom(plots,m,v?.roomKey):locate(plots,m,v?.screen==='preview'),current=chat&&!v?.roomBlocked?match.id:null;
  const binding=v?.productBinding,source=binding?(binding.sourceRoomKey?activeRoom(plots,binding.source,binding.sourceRoomKey).id:identify(nodes,binding.source).id):null,sourcePlot=plots.find(p=>p.nodes.some(n=>n.id===source));
  const savedBinding=!!binding&&plots.some(p=>p.edges.some(e=>e.candidate===binding.id||e.origin?.candidate===binding.id));
  const autoProof=autoEvidence(v);
  const destination=branchDestination(plots,m,{confirmed:autoProof?.confirmed,roomKey:binding?.destRoomKey,short:autoProof?.short,requireRoom:binding?.confirmed===true&&!!v?.roomBlocked});
  const manualDestination=branchDestination(plots,m,{roomKey:binding?.destRoomKey,requireRoom:binding?.confirmed===true&&!!v?.roomBlocked});
  const candidate=!!binding&&!!source&&!!sourcePlot&&sourcePlot.nodes.some(n=>n.id===source&&n.created<=binding.sourceAt)&&chat&&!current&&destination.allowed&&ignored!==binding.id&&!savedBinding;
  const branchPending=!!(v?.branchPending||binding&&ignored!==binding.id&&!savedBinding||v?.displayOrigin||v?.menuPending||v?.loadingGap);
  const currentTitle=nodes.find(n=>n.id===current)?.title,currentPlot=plots.find(p=>p.nodes.some(n=>n.id===current));
  const journeyPending=moving||!!journey&&(panelTab??v?.tabId??journey.tab)===journey.tab;
  const external=!!leftRoom||!!v&&(v.screen==='not-connected'||v.screen==='main'&&!v.roomBlocked&&!branchPending&&!journeyPending&&v.frames.filter(f=>f.frameId!==0).length===0);
  const activeRegistration=!!book&&!!chat&&!current&&!branchPending&&!journeyPending&&!v?.roomBlocked;
  const registration=rootRegistration(plots,m,v?.roomKey),allow=activeRegistration&&registration.allowed;
  const {displayCurrent,retained,tab:displayTab}=useDisplayLocation(v,current,nodes,panelTab,external,allow,branchPending||journeyPending);
  const plot=plots.find(p=>p.nodes.some(n=>n.id===displayCurrent));
  const scope=displayCurrent&&displayTab!=null?displayTab+':'+displayCurrent:'';
  const cameras=useRef<TreeCameraMemory>(new Map()),slots=useRef(new Map<string,string>());
  useEffect(()=>{if(scope&&current&&v?.autoSlot)slots.current.set(scope,v.autoSlot);},[scope,current,v?.autoSlot]);
  const displaySlot=current?v?.autoSlot??(v?.observationIntent===false?undefined:slots.current.get(scope)):slots.current.get(scope);
  const selected=scope?selections[scope]??'':'';
  const select=(id:string)=>{if(scope)setSelections(previous=>({...previous,[scope]:id}));};
  const clearSelection=()=>select('');
  const selectedScene=plot?.scenes.find(s=>s.id===selected);
  const chosen=plot?.nodes.find(n=>n.id===(selectedScene?.node??selected))??plot?.nodes.find(n=>n.id===displayCurrent);
  const bookmarks=plot?.scenes.filter(s=>s.node===chosen?.id)??[];
  const edge=plot?.edges.find(e=>e.child===chosen?.id),from=plot?.nodes.find(n=>n.id===edge?.parent);
  const storedForm=frame.current,localForm=form&&form!=='root'&&form!=='candidate';
  const visibleForm=form&&(form==='candidate'?candidate&&storedForm?.candidate===binding?.id:
    form==='root'?allow&&sameChat(storedForm?.v??null,v):!!scope&&storedForm?.scope===scope&&storedForm.plot===plot?.id&&storedForm.node===chosen?.id)?form:null;
  const contextStamp=chat&&!v?.roomBlocked&&v?.tabId!=null?v.tabId+':'+(v.roomKey??current??doc(v)??''):null;
  const previousContext=useRef<{tab:number;stamp:string}|null>(null);
  useEffect(()=>{if(external&&displayTab!=null){
    if(frame.current?.tab===displayTab)setForm(null);
    if(cross?.expectedTabId===displayTab)setCross(null);if(journey?.tab===displayTab)travel(null);setNote('');setFault('');
  }},[external,displayTab]);
  useEffect(()=>{if(!contextStamp||v?.tabId==null)return;
    const old=previousContext.current;
    if(old?.tab===v.tabId&&old.stamp!==contextStamp){if(form&&!visibleForm&&frame.current?.tab===v.tabId)setForm(null);setNote('');setFault('');
      const unrelatedNew=!!v.roomKey&&!current&&!branchPending;
      if(cross?.expectedTabId===v.tabId&&(unrelatedNew||current&&current!==cross.node&&current!==crossOrigin.current))setCross(null);
      if(journey?.tab===v.tabId&&(unrelatedNew||current&&current!==journey.target&&current!==journey.origin))travel(null);}
    previousContext.current={tab:v.tabId,stamp:contextStamp};
  },[contextStamp]);
  const locationPending=!current||branchPending;
  const target=journey?.tab===v?.tabId?nodes.find(n=>n.id===journey?.target):undefined;
  const preview=target&&v?.screen==='preview'?compareMarks(target.marks,m,true):null;
  const arrived=!!target&&!!journey?.preview&&chat&&current===journey.target;
  useEffect(()=>{if(!journey||!v||v.tabId!==journey.tab)return;
    if(preview==='same'&&match.id===journey.target&&!journey.preview)travel({...journey,preview:true});
    else if((v.screen==='preview' && (preview!=='same'||match.id!==journey.target) || v.screen==='saved-rooms'||chat&&current&&current!==journey.target)&&journey.preview)travel({...journey,preview:false});
    else if(arrived){if(journey.checkpoint)select(journey.checkpoint);setNote('목적지 대화를 다시 확인했어요.');travel(null);}
  },[v,journey,preview,arrived,match.id]);

  useEffect(()=>{let valid=true;const id=binding?.id,k='zeta.product.ignore.'+v?.tabId;
    if(id)void chrome.storage.session.get(k).then(x=>{if(valid&&x[k]===id)ignore(id);}).catch(()=>{});
    return ()=>{valid=false;};},[binding?.id,v?.tabId]);
  const writes=useRef<Promise<void>>(Promise.resolve()),autoRun=useRef<{id:string;tries:number;last:Dashboard;done:boolean}|null>(null);
  const [undo,setUndo]=useState<{plot:string;node:string;candidate:string;name:string;tab:number}|null>(null);
  const [localTrace,setLocalTrace]=useState<SaveTrace|null>(null);
  async function changeObservation(){
    if(!currentPlot||!current||!v||v.tabId===null){toggle();return;}
    const off=!!(v.observationIntent||v.observing),tab=v.tabId;
    if(off)toggle();
    try{const before=await readBook();await commit(before.revision,async()=>({kind:'observe-choice',plot:currentPlot.id,node:current,enabled:!off}));
      if(!off&&alive.current&&latest.current?.tabId===tab)toggle();
    }catch{if(alive.current)setFault(off?'이 탭의 관찰은 중지했지만 재방문 설정은 저장하지 못했어요.':'관찰 설정을 저장하지 못해 켜지 않았어요.');}
  }
  function reserve(plotId:string,node:string,plan:Reservation){
    writes.current=writes.current.catch(()=>{}).then(async()=>{const previous=await readBook();await commit(previous.revision,async()=>({kind:'reserve',plot:plotId,node,plan}));}).catch(()=>{if(alive.current)setFault('이름 예약을 저장하지 못했어요. 출발 이야기에서 다시 입력하세요.');throw Error('예약 저장 실패');});void writes.current.catch(()=>{});
  }
  // 독립된 패널 표본에서만 재시도한다. 같은 렌더의 반복은 소비하지 않고 확정 저장만 완료 표시한다.
  useEffect(()=>{const x=autoEvidence(v);if(!v||!x||!candidate||busy||saving||visibleForm&&!localForm||moving||!book||lock.current)return;
    const before=v,prior=autoRun.current;
    if(prior?.id===x.id&&(prior.done||prior.tries>=3||prior.last===before))return;
    const run={id:x.id,tries:prior?.id===x.id?prior.tries+1:1,last:before,done:false};autoRun.current=run;
    const serial=before.branchTrace?.serial??0;
    let stage:'대기 중 변경 저장'|'리비전 확인'|'목적지 재수집'|'목적지 재검증'|'로컬 저장'='대기 중 변경 저장';
    lock.current=true;setSaving(true);
    void (async()=>{try{await writes.current;stage='리비전 확인';const base=await readBook();let command:Extract<Op,{kind:'branch'}>|null=null;
      const next=await commit(base.revision,async()=>{stage='목적지 재수집';const fresh=await queryDashboard(true,before.tabId!);
        if(!alive.current||latest.current?.tabId!==before.tabId||latest.current?.productBinding?.id!==x.id||!latest.current?.observationIntent)throw Error('대화 또는 관찰 상태가 달라졌어요.');
        stage='목적지 재검증';command=automaticOperation(base,before,fresh);if(!command)throw Error('목적지 근거를 다시 확인할 수 없어요.');stage='로컬 저장';return command;});
      if(!alive.current)return;const saved=next.plots.find(p=>p.edges.some(e=>e.candidate===x.id));const edge=saved?.edges.find(e=>e.candidate===x.id),node=saved?.nodes.find(n=>n.id===edge?.child);
      if(!saved||!node)return;run.done=true;seq.current++;setBook(next);setLocalTrace({tab:before.tabId!,serial,saved:true,reason:'저장 확인'});
      if(latest.current?.tabId===before.tabId&&latest.current?.productBinding?.id===x.id){clearSelection();setForm(null);refresh();setUndo({plot:saved.id,node:node.id,candidate:x.id,name:node.title,tab:before.tabId!});setFault('');}
    }catch{if(alive.current){const live=latest.current;
      if(!live||live.tabId!==before.tabId||live.waitingForWindow||live.loadingGap||live.branchPending==='pending'&&!live.observing){run.tries=Math.max(0,run.tries-1);return;}
      const reason=stage+' 실패 · '+run.tries+'/3';setLocalTrace({tab:before.tabId!,serial,saved:false,reason});setFault(run.tries<3?'새 분기를 다시 확인하고 있어요.':'새 분기를 확인하지 못했어요. 출발 이야기를 확인해 주세요.');}}
    finally{lock.current=false;if(alive.current)setSaving(false);}})();
  },[v,book?.revision,candidate,busy,saving,visibleForm,moving]);
  function open(f:Form){
    if(lock.current)return;
    setHint(f==='rename'?chosen?.titles?.hint??'':'');wantTitle(false);
    frame.current={v,candidate:binding?.id,plot:plot?.id,node:chosen?.id,scope,tab:displayTab};setForm(f);setNote('');setFault('');
    setTitle(f==='root'?'원본':f==='rename'?chosen?.title??'':f==='plot'?plot?.name??'':(f==='candidate'?sourcePlot:plot)?nextTitle((f==='candidate'?sourcePlot:plot)!):'분기 1');
    setName('새 이야기');setChoice(f==='rename'?chosen?.memo??edge?.choice??'':'');
  }
  async function mutate(build:()=>Promise<Op>){
    if(!book||lock.current)return false;const editOrigin=frame.current?.v;lock.current=true;registering.current=form==='root';setSaving(true);setFault('');
    try{let op:Op|null=null;const next=await commit(book.revision,async()=>{op=await build();return op;});
      if(!alive.current)return false;
      const savedOp=op as Op|null;
      // 원본 저장 성공 보고 전에 등록한 탭을 즉시 다시 확인해 기본 관찰/입력 리스를 준비한다.
      // 명시적 관찰 중지나 실제 다른 탭은 강제로 시작하지 않는다.
      let prepared:Dashboard|null=null,preparing=false;
      if(savedOp?.kind==='root'&&frame.current?.v?.tabId!=null){
        const origin=frame.current.v;
        prepared=await queryDashboard(true,origin.tabId!).catch(()=>null);
        preparing=!!origin.capture?.rows.some(r=>!r.special)&&(!sameChat(origin,prepared)||prepared?.observationIntent!==false&&!prepared?.branchInputReady);
      }
      if(!alive.current)return false;const latestBook=savedOp?.kind==='root'?await readBook().catch(()=>next):next;
      if(!alive.current)return false;seq.current++;setBook(latestBook);setForm(null);setNote(preparing?'원본은 저장했어요. 현재 대화의 관찰을 다시 확인하고 있어요.':'');
      if(savedOp?.kind==='root'){clearSelection();refresh();}
      if((op as Op|null)?.kind==='branch'){clearSelection();refresh();}
      // 방금 성공한 저장에서만 권한을 만들고, 저장소를 읽거나 패널을 다시 열 때는 복원하지 않는다.
      const saved=op as Op|null;
      if(saved&&(saved.kind==='root'||saved.kind==='branch'||saved.kind==='rename')&&saved.titles?.pending){
        const node=saved.kind==='root'?next.plots.at(-1)?.nodes[0]:saved.kind==='branch'?next.plots.find(p=>p.id===saved.plot)?.nodes.at(-1):next.plots.find(p=>p.id===saved.plot)?.nodes.find(n=>n.id===saved.node);
        if(node&&node.title===saved.titles.pending&&node.titles?.pending===node.title){
          // 기존 편집은 저장 시 열려 있던 탭·문서에만 이어 붙인다. pending을 다시 읽어 권한을 복원하지 않는다.
          const origin=saved.kind==='rename'?editOrigin:v;
          let snapshot=origin;const tab=origin?.tabId,source=doc(origin??null);
          if(tab!=null&&source&&!origin?.frames.some(f=>f.frameId===0&&f.visible)){
            const fresh=await queryDashboard(true,tab).catch(()=>null);
            snapshot=fresh?.tabId===tab&&doc(fresh)===source&&fresh.screen===origin?.screen&&compareMarks(evidence(origin?.capture),evidence(fresh.capture),fresh.screen==='preview')==='same'?fresh:null;
          }
          if(!alive.current)return false;
          if(tab==null||!snapshot||latest.current?.tabId!==tab||saved.kind==='rename'&&!sameChat(snapshot,latest.current)&&!sameChat(origin??null,latest.current)){setNote(unverifiedTitleNotice);}
          else startSearch(node.id,undefined,true,node.title,false,snapshot);
        }
      }
      return true;
    }catch(e){if(alive.current){setFault(e instanceof Error?e.message:'저장하지 못했습니다.');}return false;}
    finally{registering.current=false;lock.current=false;if(alive.current)setSaving(false);}
  }
  async function save(){
    const start=frame.current;if(!start||!form)return;
    if(form==='rename'&&applyTitle&&current&&v&&!branchPending&&!away)start.v=v;
    if(!visibleForm){setFault('현재 대화가 바뀌었어요. 다시 확인해 주세요.');return;}
    const alreadyVerified=form==='rename'&&chosen?.firstSave?.status==='verified'&&chosen.firstSave.name===title.trim()&&chosen.title===title.trim()&&chosen.titles?.hint===title.trim();
    const titles={...(hint.trim()?{hint:hint.trim()}:{}),...(applyTitle&&!book?.syncAllTitles&&!alreadyVerified?{pending:title.trim()}:{})};
    await mutate(async()=>{
      if(form==='plot'||form==='rename'||form==='drop-node'||form==='drop-plot'){
        if(start.scope!==scope||start.tab!==displayTab||plot?.id!==start.plot||chosen?.id!==start.node||!plot||!chosen||applyTitle&&!current)throw Error('선택이 바뀌었습니다. 다시 선택해 주세요.');
        return form==='plot'||form==='rename'?{kind:'rename',plot:plot.id,node:form==='rename'?chosen.id:undefined,title,...(form==='rename'?{memo:choice,titles}:{})}:{kind:'remove',plot:plot.id,node:form==='drop-node'?chosen.id:undefined};
      }
      if(start.v?.tabId==null)throw Error('제타 채팅을 먼저 열어 주세요.');
      const fresh=await queryDashboard(true,start.v.tabId),marks=evidence(fresh.capture);
      const key=start.v.roomKey,verifiedKey=!!key&&key===fresh.roomKey&&key===latest.current?.roomKey&&latest.current?.tabId===start.v.tabId&&
        fresh.frames.find(f=>f.frameId===0)?.documentId===start.v.frames.find(f=>f.frameId===0)?.documentId;
      if(fresh.tabId!==start.v.tabId||!doc(fresh)||doc(fresh)!==doc(start.v)||fresh.screen!=='chat'||form==='root'&&(start.v.roomBlocked||fresh.roomBlocked||fresh.branchPending||latest.current?.branchPending||!!key&&!verifiedKey)||!(verifiedKey&&form==='root')&&compareMarks(evidence(start.v.capture),marks)!=='same')throw Error('현재 대화가 바뀌었거나 근거가 부족합니다. 다시 확인해 주세요.');
      if(form==='root'){if(!sameChat(start.v,latest.current)||!rootRegistration(book!.plots,marks,fresh.roomKey).allowed)throw Error('이미 등록된 대화거나 다른 기록과 충돌해요.');return {kind:'root',name,title,marks,titles,...(verifiedKey?{roomKey:key}:{})};}
      if(form==='candidate'){
        if(!fresh.productBinding||fresh.productBinding.id!==start.candidate||!sourcePlot||!source)throw Error('후보를 다시 확인할 수 없습니다. 수동 등록을 이용해 주세요.');
        return {kind:'branch',plot:sourcePlot.id,parent:source,title,choice,marks,titles,binding:fresh.productBinding};
      }
      throw Error('분기 관계를 확인할 수 없어요.');
    });
  }
  async function learn(){
    if(!current||v?.tabId==null)return;
    const p=plots.find(p=>p.nodes.some(n=>n.id===current));if(!p)return;
    await mutate(async()=>{const fresh=await queryDashboard(true,v.tabId!),marks=evidence(fresh.capture),node=p.nodes.find(n=>n.id===current)!;
      if(!sameChat(v,fresh)||!sameChat(v,latest.current)||activeRoom(plots,marks,fresh.roomKey).id!==current)throw Error('현재 대화를 다시 확인해 주세요.');
      if(fresh.roomKey&&!node.roomKey)return {kind:'bind-room',plot:p.id,node:current,marks,roomKey:fresh.roomKey};
      if(fresh.roomKey&&node.roomKey===fresh.roomKey){
        const prior=learnSample(v),currentMarks=learnSample(fresh);
        if(!prior.length||!currentMarks.length||fresh.manualCollectedAt==null||fresh.manualCollectedAt!==fresh.capture?.collectedAt)throw Error('활성 대화를 다시 확인해 주세요.');
        return {kind:'learn',plot:p.id,node:current,prior,marks:currentMarks,roomKey:fresh.roomKey};
      }
      return {kind:'learn',plot:p.id,node:current,marks,roomKey:fresh.roomKey};});
  }
  const high=lastIndex(v?.capture),highNode=currentPlot?.nodes.find(n=>n.id===current);
  const bindKey=v?.roomKey&&!highNode?.roomKey?v.roomKey:undefined;
  useEffect(()=>{
    // 같은 방이 확인되고 진행 위치가 증가했을 때만 저장한다. 과거 스크롤은 뒤로 갱신하지 않는다.
    if(!book||!currentPlot||!highNode||!v||v.tabId===null||lock.current||visibleForm)return;
    const needsMarks=v.roomKey&&highNode.roomKey===v.roomKey&&highNode.marks.length<3&&m.length>=3;
    const owned=!!v.roomKey&&v.roomKey===highNode.roomKey;
    const forward=owned&&m.length>=3&&m.at(-1)!.i>(highNode.marks.at(-1)?.i??-1)&&m.at(-1)!.i>=highNode.high;
    if(branchPending||journeyPending||v.observationIntent===false||owned&&!learnSample(v).length)return;
    if(!bindKey&&!needsMarks&&!forward&&(high===null||high<=highNode.high))return;
    let active=true;const epoch=learnEpoch.current,live=()=>active&&alive.current&&epoch===learnEpoch.current;
    // 패널의 강제 조회는 저장 잠금 밖에서 수행한다. 출발 확인과의 탭/저장 잠금 역순을 만들지 않는다.
    const prepare=async():Promise<Op>=>{
      const fresh=await queryDashboard(true,v.tabId!),marks=evidence(fresh.capture);
      if(!live()||fresh.tabId!==v.tabId||fresh.screen!=='chat'||!doc(fresh)||doc(fresh)!==doc(v)||latest.current?.tabId!==v.tabId||
        fresh.frames.find(f=>f.frameId===0)?.documentId!==v.frames.find(f=>f.frameId===0)?.documentId||
        (v.roomKey||fresh.roomKey)&&(v.roomKey!==fresh.roomKey||v.roomKey!==latest.current?.roomKey)||activeRoom(plots,marks,fresh.roomKey).id!==highNode.id)throw Error();
      if(bindKey){if(fresh.roomKey!==bindKey||locate(plots,marks).id!==highNode.id||compareMarks(m,marks)!=='same')throw Error();
        return {kind:'bind-room',plot:currentPlot.id,node:highNode.id,roomKey:bindKey,marks};}
      if(owned){
        const now=latest.current;
        if(!now||!sameChat(v,now)||!sameChat(v,fresh)||!learnSample(now).length||now.observationIntent===false||fresh.observationIntent===false||
          fresh.manualCollectedAt==null||fresh.manualCollectedAt!==fresh.capture?.collectedAt)throw Error();
        const prior=learnSample(v),current=learnSample(fresh);
        if(!prior.length||!current.length)throw Error();
        return {kind:'learn',plot:currentPlot.id,node:highNode.id,prior,marks:current,roomKey:fresh.roomKey,high:lastIndex(fresh.capture)??0};
      }
      return {kind:'learn',plot:currentPlot.id,node:highNode.id,marks,roomKey:fresh.roomKey,high:Math.max(high??0,lastIndex(fresh.capture)??0)};
    };
    const timer=setTimeout(()=>{if(!live())return;
      void prepare().then(op=>{
        if(!live())throw Error();
        return commit(book.revision,async()=>{if(!live())throw Error();return op;});
      }).then(b=>{if(live())setBook(prev=>prev&&prev.revision>b.revision?prev:b);}).catch(()=>{});
    },250);
    return ()=>{active=false;clearTimeout(timer);};
  },[book?.revision,current,high,v?.tabId,v?.roomKey,doc(v),topDoc(v),v?.observationIntent,branchPending,journeyPending,visibleForm,m.length,m.at(-1)?.h]);
  function startSearch(node:string,checkpoint?:string,reviewTitle=false,saveTitle?:string,verifyOnly=false,view=v){
    if(!reviewTitle&&(!currentPlot||!currentPlot.nodes.some(n=>n.id===node))){setNote('현재 대화의 이야기 모음에서 이동해 주세요.');return;}
    if(locationPending&&!reviewTitle){setNote('현재 대화를 다시 확인한 뒤 이동해 주세요.');return;}
    const root=view?.frames.find(f=>f.frameId===0&&f.visible)?.documentId;
    if(view?.tabId==null){setNote('현재 탭을 확인한 뒤 다시 시도해 주세요.');return;}
    if(!root&&reviewTitle){setNote(unverifiedTitleNotice);return;}
    if(!root){setCross(null);travel({tab:view.tabId,target:node,preview:false,checkpoint,origin:current??undefined});setNote('열린 대화를 확인할 수 없어요. 제타의 저장 목록에서 직접 찾아 주세요.');return;}
    const expectedOriginDoc=view.screen==='chat'?doc(view):undefined;
    const origin=!reviewTitle&&current&&expectedOriginDoc?{expectedOrigin:current,expectedOriginDoc}:{};
    learnEpoch.current++;travel(null);setNote('');crossOrigin.current=current;setCross({run:crypto.randomUUID(),expectedTabId:view.tabId,expectedDoc:root,...origin,checkpoint,node,reviewTitle,saveTitle,verifyOnly});
  }
  const crossVisible=!!cross&&displayTab===cross.expectedTabId&&!external&&(displayCurrent===crossOrigin.current||displayCurrent===cross.node||!displayCurrent&&topDoc(v)===cross.expectedDoc);
  const liveActions=!!current&&!branchPending&&!away&&!external;
  const sameContext=!contextStamp||!previousContext.current||contextStamp===previousContext.current.stamp;
  const message=currentTitle?'현재 · '+currentTitle:retained?'현재 · '+nodes.find(n=>n.id===retained)?.title+' (확인 중)':
    away?'대화방으로 돌아오면 자동으로 이어져요.':branchPending?'새 분기를 확인하고 있어요.':allow?'아직 등록하지 않은 대화예요.':
    external?'제타에서 대화방에 들어가 주세요.':'대화를 확인하고 있어요.';
  const memo=chosen?.memo??edge?.choice??'';
  const editor=visibleForm&&form&&<section className="surface" aria-label="등록 및 편집"><h2>{{root:'현재 대화 등록',candidate:'감지한 분기 등록',rename:'이야기 편집',plot:'이야기 모음 이름 편집','drop-node':'이 이야기 기록을 지울까요?','drop-plot':'이 이야기 모음 전체를 지울까요?'}[form]}</h2>
      {form.startsWith('drop')?<p>확장에 저장된 {form==='drop-plot'?'이 이야기 모음의 모든 분기와 연결':'선택한 분기'}만 삭제해요. 되돌릴 수 없으며 제타 대화와 진단 스냅샷은 그대로예요.</p>:<>
        {form==='root'&&registration.legacyUncertain&&<p>등록한 적 있는 대화라면 이전 메시지가 보이도록 스크롤해 주세요. 새 대화가 맞으면 그대로 저장하세요.</p>}
        {form==='root'&&<label>이야기 모음 이름<input maxLength={80} value={name} onChange={e=>setName(e.target.value)}/></label>}

        {form==='candidate'&&<p>출발: {nodes.find(n=>n.id===source)?.title??'미확인'} · 기준 {binding?.anchor??'미확인'}번. 이 관계가 맞는지 확인해 주세요.</p>}
        <label>{form==='plot'?'이야기 모음 이름':'이야기 이름'}<input maxLength={80} value={title} onChange={e=>setTitle(e.target.value)}/></label>
        {form!=='plot'&&<> <details><summary>탐색 제목 지정 (선택)</summary>
          <label>제타에서 이미 지정한 탐색 제목<input maxLength={120} value={hint} onChange={e=>setHint(e.target.value)} placeholder="미등록 시 이야기 이름 우선"/></label></details>
          {!book?.syncAllTitles&&<><label><input type="checkbox" checked={applyTitle} onChange={e=>wantTitle(e.target.checked)}/>제타 저장 대화 제목에도 적용</label>
          {applyTitle&&<p>저장하면 확인된 제타 대화의 제목도 ‘{title}’로 한 번 변경해요.</p>}</>}</>}
        {(form==='candidate'||form==='rename')&&<label>이야기 메모 (선택)<input maxLength={240} value={choice} onChange={e=>setChoice(e.target.value)}/></label>}</>}
      <div className="actions"><button onClick={()=>setForm(null)} disabled={saving}>취소</button><button disabled={saving||form==='candidate'&&!candidate||!!localForm&&applyTitle&&!liveActions} className="primary" onClick={()=>void save()}>{form.startsWith('drop')?'삭제 확인':form==='candidate'?'분기 등록':'저장'}</button></div></section>;
  return <main className="story"><header className="story-heading"><h1 className="plot-name" title={plot?.name}>{plot?.name??'스토리맵'}</h1>
    <p className="chip" role="status" title={message}>{message}</p>
    <details className="product-settings"><summary aria-label="설정" title="설정"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m9.5 3-.6 2-1.7 1-2-.5-2 3.4 1.4 1.5v2.1l-1.4 1.6 2 3.4 2-.5 1.7 1 .6 2h4l.6-2 1.8-1 2 .5 2-3.4-1.4-1.6v-2.1l1.4-1.5-2-3.4-2 .5-1.8-1-.6-2z"/><circle cx="11.5" cy="11.6" r="3.2"/></svg><span className="sr-only">설정</span></summary><div className="settings-body"><h2>설정</h2>
      <label><input type="checkbox" disabled={!book||saving} checked={!!book?.syncAllTitles} onChange={e=>{const enabled=e.target.checked;void mutate(async()=>({kind:'sync-options',enabled}));}}/>분기 이름과 제타 저장 제목 자동 동기화</label>
      <p>켜면 이동할 때 제타에서 직접 지은 제목도 트리의 이야기 이름으로 변경해요.</p>
      {displayCurrent&&plot&&chosen&&<details><summary>이야기 모음 및 기록 관리</summary>
        {edge&&<><span className="chip">{edge.method==='auto'?'자동 감지한 분기':edge.method==='confirmed'?'감지 후 사용자 확인':'사용자 직접 등록'}</span>{edge.origin&&edge.method==='manual'&&<p>{edge.origin.automatic?'최초 자동 감지 출발':'최초 감지 후 확인한 출발'}: {plot.nodes.find(n=>n.id===edge.origin!.parent)?.title} · #{edge.origin.anchor}. 지금 표시한 연결은 사용자가 재지정했어요.</p>}</>}

        {chosen.firstSave&&<p>{chosen.firstSave.status==='submitted'?'저장 제목 제출 · 목록 확인 대기':'저장 목록에서 같은 대화 확인'}: {chosen.firstSave.name}</p>}
        {chosen.titles?.hint&&<p>연결된 탐색 제목: {chosen.titles.hint}</p>}
        {!book?.syncAllTitles&&chosen.titles?.pending&&<p>제타 제목 적용 대기: {chosen.titles.pending} · 제목 연동 대기 {!moving&&!saving&&<button disabled={!liveActions} onClick={()=>startSearch(chosen.id,undefined,true)}>대상 확인 및 제목 적용 안내</button>}</p>}
        <div className="actions"><button onClick={()=>open('plot')}>이야기 모음 이름 변경</button>
          <button disabled={!current} onClick={()=>void learn()}>현재 식별 근거 갱신</button><button onClick={()=>open('drop-node')}>선택 이야기 삭제</button><button onClick={()=>open('drop-plot')}>이야기 모음 삭제</button></div>
      </details>}
      <details onToggle={e=>setManage(e.currentTarget.open)}><summary>로컬 기록 삭제</summary>{manage&&<div>{plots.map(p=><div key={p.id}><span>{p.name}</span> <button onClick={()=>setRemovePlot(p.id)} disabled={saving}>삭제</button>{removePlot===p.id&&<p>이 모음의 로컬 이야기와 책갈피만 삭제합니다. 제타 대화는 그대로예요. <button disabled={saving} onClick={()=>void mutate(async()=>({kind:'remove',plot:p.id})).then(ok=>{if(ok)setRemovePlot(null);})}>삭제 확인</button> <button onClick={()=>setRemovePlot(null)}>취소</button></p>}</div>)}</div>}</details>
      <details className="observe-tools"><summary>관찰 관리</summary>
        <div className="actions"><button disabled={busy||!liveActions||v?.tabId==null} onClick={()=>void changeObservation()}>{v?.observationIntent||v?.observing?'관찰 중지':'관찰 시작'}</button><button disabled={busy} onClick={()=>{refresh();if(!book)void reload();}}>다시 확인</button></div>
        <AutoBranchTrace view={v} displayTab={displayTab} location={external?'outside':v?.branchPending==='recovery'?'recovery':branchPending?'pending':current?'registered':allow?'new':'waiting'} local={localTrace} savedChild={!!undo&&current===undo.node}/>
      </details>
      <p>메시지 원문은 저장하지 않아요. 입력한 이름·메모와 식별 지문은 이 기기에만 남아요. 확장을 제거하면 기록도 사라질 수 있어요.</p>
      <details><summary>고급 진단</summary>{sameContext&&!away&&note===unverifiedTitleNotice&&<p>제타 제목 변경 중단: <code>title-root-unverified</code></p>}<button onClick={diagnostics}>개발자 진단 열기</button></details>
      </div></details>
    </header>
    {undo&&current===undo.node&&undo.tab===v?.tabId&&book?.plots.some(p=>p.id===undo.plot&&p.edges.some(e=>e.candidate===undo.candidate))&&<p role="status">‘{undo.name}’ 분기가 추가됐어요. <button disabled={saving} onClick={()=>{void mutate(async()=>({kind:'undo-auto',plot:undo.plot,node:undo.node,candidate:undo.candidate})).then(ok=>{if(ok){setUndo(null);ignore(undo.candidate);select('');setNote('자동으로 추가한 로컬 분기만 취소했어요. 제타 대화는 그대로예요.');}});}}>실행 취소</button></p>}
    {book&&sameContext&&(current||allow||candidate||manage)&&fault&&<p role="alert" className="alert">{fault}</p>}{!book&&(fault||warning)&&<p role="alert" className="alert">{fault||warning}</p>}{sameContext&&!away&&note&&(current||allow||crossVisible||journey&&target)&&<p role="status">{note}</p>}
    {activeRegistration&&!registration.allowed&&<p>전에 등록한 대화라면 당시 메시지가 보이도록 스크롤해 주세요. 새 대화라면 대화 내용을 조금 더 진행해 주세요.</p>}
    {!book&&!fault&&<p>로컬 이야기를 읽고 있어요…</p>}
    {allow&&!visibleForm&&<section className="surface empty"><h2>{plots.length?'새로운 이야기를 시작해 보세요.':'첫 번째 이야기를 시작해 보세요.'}</h2><button className="primary" disabled={saving} onClick={()=>open('root')}>현재 대화 등록</button></section>}
    {displayCurrent&&plot&&chosen&&<>
      <Scenes nextBranch={displayCurrent&&displaySlot&&<NextBranch autoSync={!!book?.syncAllTitles} key={scope+displaySlot} plan={plot.nodes.find(n=>n.id===displayCurrent)?.plans?.find(r=>r.slot===displaySlot)??{slot:displaySlot,name:'',link:false}} change={plan=>reserve(plot.id,displayCurrent,plan)}/>} key={displayTab+':'+plot.id} book={book!} plot={plot} view={liveActions?v:null} displayTab={displayTab} cameraMemory={cameras.current} current={liveActions?current:null} displayCurrent={displayCurrent} selected={selectedScene?.id??chosen.id} select={id=>{select(id);if(frame.current?.tab===displayTab)setForm(null);}} save={mutate} saving={saving} find={sc=>startSearch(sc.node,sc.id)}/>
      {!selectedScene&&<section key={chosen.id} className="selected-story" aria-label="선택한 이야기">{visibleForm==='rename'?editor:<><div className="selected-heading"><div><small className="eyebrow">선택한 이야기</small><h2 title={chosen.title}>{chosen.title}</h2></div><button className="small-edit" onClick={()=>open('rename')}><span className="sr-only">이름 및 메모 </span>편집</button></div>
      {from&&edge&&<p className="parent-story">{from.title}{edge.anchor!=null?'의 '+edge.anchor+'번 메시지에서 시작':'에서 시작'}</p>}
      {memo&&(memo.length>68?<details className="story-memo"><summary>메모 · {Array.from(memo).slice(0,36).join('')}…</summary><p>{memo}</p></details>:<p className="memo">{memo}</p>)}</>}
      {(!moving||cross?.expectedTabId!==displayTab)&&chosen.id!==displayCurrent&&<button className="primary travel-button" disabled={!liveActions||v?.tabId==null||locationPending} onClick={()=>startSearch(chosen.id)}>이 대화로 이동</button>}
      {bookmarks.length>0&&<div className="story-bookmarks" aria-label="선택한 이야기의 책갈피"><small>책갈피 {bookmarks.length}개</small>{bookmarks.map(s=><button type="button" key={s.id} aria-label={s.title+' · #'+s.index} title={s.title} onClick={()=>{setForm(null);select(s.id);}}><span>{s.title}</span><small>#{s.index}</small></button>)}</div>}</section>}

      </>}
    {((v?.branchPending==='recovery'&&!candidate)||(candidate&&!manualDestination.allowed&&autoRun.current?.id===binding?.id&&(autoRun.current?.tries??0)>=3))&&<section className="surface"><h2>새 분기를 확인하지 못했어요.</h2><p>기존 이야기는 그대로예요. 설정의 최근 자동 분기 진단을 확인하거나 제타에서 출발 대화로 돌아가 주세요.</p><button disabled={away||v.tabId==null} onClick={()=>{if(v.tabId!=null)void resetBranch(v.tabId).then(()=>refresh()).catch(()=>setFault('분기 확인을 종료하지 못했어요.'));}}>분기 확인 종료</button></section>}
    {candidate&&manualDestination.allowed&&!visibleForm&&(!autoEvidence(v)||autoRun.current?.id===binding?.id&&(autoRun.current?.tries??0)>=3)&&<section className="surface candidate"><h2>새로운 분기를 감지했어요</h2><p>{nodes.find(n=>n.id===source)?.title}의 {binding!.anchor}번 메시지에서 시작한 분기인가요?</p><div className="actions"><button onClick={()=>{ignore(binding!.id);void chrome.storage.session.set({['zeta.product.ignore.'+v?.tabId]:binding!.id}).catch(()=>setFault('무시 상태를 이번 화면에서만 유지합니다.'));}}>무시</button><button className="primary" onClick={()=>open('candidate')}>분기 확인</button></div></section>}

    {cross&&<div hidden={!crossVisible}><CheckpointSearch key={cross.run} request={cross} paused={!!away||!v||v.tabId!==cross.expectedTabId||external} settled={()=>setFinishedRun(cross.run)}
      retry={cross.saveTitle?(verifyOnly)=>startSearch(cross.node,undefined,true,cross.saveTitle,verifyOnly):undefined} close={()=>setCross(null)} manual={()=>{setCross(null);travel({tab:cross.expectedTabId,target:cross.node,preview:false,checkpoint:cross.checkpoint,origin:crossOrigin.current??undefined});}}/></div>}
    {journey&&target&&!away&&v?.screen!=='not-connected'&&(!current||current===journey.target||current===journey.origin)&&<section className="surface"><small className="eyebrow">저장 대화 찾기</small><h2>{target.title} 찾는 중</h2><p>{v?.screen==='saved-rooms'?'저장 항목을 선택해 미리보기를 확인해 주세요.':v?.screen==='preview'?preview==='same'&&match.id===target.id?'선택한 대화가 일치합니다. 제타에서 대화 이어하기를 눌러 주세요.':preview==='different'?'다른 이야기입니다. 다른 저장 항목을 확인해 주세요.':'등록한 이야기와 같은 대화인지 아직 확인할 수 없어요. 제목만으로는 자동 이동하지 않아요.':journey.preview?'도착 대화를 확인 중입니다. 일치하지 않으면 다른 저장 항목을 확인해 주세요.':'현재 대화의 보존 상태를 먼저 확인하고 제타의 이어하기 목록을 열어 주세요.'}</p>{!v?.observing&&<p>관찰을 중지한 상태라면 화면을 바꾼 뒤 ‘다시 확인’을 눌러 주세요.</p>}{journey.checkpoint&&<p>목적지 도착 후 ‘이 책갈피로 이동’을 누르면 검증된 행으로 이동해요.</p>}<button onClick={()=>travel(null)}>찾기 취소</button></section>}
    {visibleForm!=='rename'&&editor}
  </main>;
}
