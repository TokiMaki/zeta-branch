import {AutoBranchTrace,type SaveTrace} from './AutoBranchTrace';
import {automaticOperation,autoEvidence} from '../../product/autoBranch';
import {NextBranch} from './NextBranch';
import {CheckpointSearch} from './CheckpointSearch';
import type {SavedRequest} from '../../application/panel';
import {useEffect,useRef,useState} from 'react';
import type {Dashboard} from '../../application/observation';
import {queryDashboard} from '../../application/panel';
import {identify,compareMarks,evidence} from '../../product/identity';
import {KEY,nextTitle,type Book,type Op,type Reservation} from '../../product/model';
import {readBook,commit} from '../../product/repository';
import {Scenes} from './Scenes';
import {lastIndex,locate} from '../../product/scenes';
import './styles.css';

type Form='root'|'manual'|'candidate'|'rename'|'plot'|'drop-node'|'drop-plot'|null;
type Journey={tab:number;target:string;preview:boolean;previous:string};
type Props={view:Dashboard|null;busy:boolean;refresh:()=>void;toggle:()=>void;diagnostics:()=>void;warning:string};
const selectedKey='zeta.product.selection';
function lastSelected(){try{return sessionStorage.getItem(selectedKey)??'';}catch{return '';}}
function doc(v:Dashboard|null){return v?.frames.find(f=>f.frameId===v.selectedFrameId)?.documentId;}
export function Product({view:v,busy,refresh,toggle,diagnostics,warning}:Props){
  const [book,setBook]=useState<Book|null>(null),[fault,setFault]=useState(''),[note,setNote]=useState('');
  const [plotId,pick]=useState(lastSelected),[selected,select]=useState(''),[settings,setSettings]=useState(false);
  const [form,setForm]=useState<Form>(null),[title,setTitle]=useState(''),[name,setName]=useState(''),[choice,setChoice]=useState(''),[parent,setParent]=useState('');
  const [saving,setSaving]=useState(false),[ignored,ignore]=useState(''),[journey,travel]=useState<Journey|null>(null);
  const [sequential,setSequential]=useState(false);
  const [hint,setHint]=useState(''),[applyTitle,wantTitle]=useState(false);
  const [cross,setCross]=useState<(SavedRequest&{node:string})|null>(null);
  const latest=useRef(v);latest.current=v;
  const frame=useRef<{v:Dashboard|null;candidate?:string;plot?:string;node?:string}|null>(null),alive=useRef(true),lock=useRef(false);
  const seq=useRef(0);async function reload(){const n=++seq.current;try{const next=await readBook();if(alive.current&&seq.current===n){setBook(next);setFault('');}}catch(e){if(alive.current&&seq.current===n){setBook(null);setFault(e instanceof Error?e.message:'로컬 기록을 읽지 못했습니다.');}}}
  useEffect(()=>{alive.current=true;void reload();const changed=(d:Record<string,unknown>,a:string)=>{if(a==='local'&&KEY in d)void reload();};
    chrome.storage.onChanged.addListener(changed);return ()=>{alive.current=false;seq.current++;chrome.storage.onChanged.removeListener(changed);};},[]);
  const plots=book?.plots??[],nodes=plots.flatMap(p=>p.nodes),m=evidence(v?.capture),chat=v?.screen==='chat'&&v.capture?.visible;
  const match=locate(plots,m,v?.screen==='preview'),current=chat?match.id:null;
  // 마지막으로 확정된 위치는 표시 전용이다. 저장/이동/분기 권한에는 current(신선한 표본)만 사용한다.
  const remembered=useRef<{id:string;tab:number;root:string;doc:string}|null>(null);
  const root=v?.frames.find(f=>f.frameId===0)?.documentId,child=doc(v);
  const old=remembered.current;
  const sameAttempt=!!old&&v?.displayOrigin?.root===old.root&&v.displayOrigin.doc===old.doc;
  const sameFrames=old&&v&&old.root===root&&v.frames.some(f=>f.documentId===old.doc)&&
    (v.menuPending||v.screen==='unknown'||v.screen==='loading'||v.screen==='main'||chat&&(match.ambiguous||match.insufficient)&&child===old.doc);
  const retained=!current&&old&&old.tab===v?.tabId&&(sameAttempt||sameFrames)&&nodes.some(n=>n.id===old.id)?old.id:null;
  const locationPending=!!retained||(!current&&!!v?.displayOrigin)||!!v?.menuPending||!!v?.loadingGap||!v||v.screen==='unknown'||v.screen==='loading';
  const displayCurrent=current??retained;
  useEffect(()=>{
    if(current&&v?.tabId!=null&&root&&child)remembered.current={id:current,tab:v.tabId,root,doc:child};
    else if(v&&!retained&&v.tabId!==null)remembered.current=null;
  },[current,v?.tabId,root,child,retained]);
  const plot=plots.find(p=>p.id===plotId)??plots.find(p=>p.nodes.some(n=>n.id===displayCurrent))??plots[0];
  const chosen=plot?.nodes.find(n=>n.id===selected)??plot?.nodes.find(n=>n.id===displayCurrent)??plot?.nodes[0];
  const edge=plot?.edges.find(e=>e.child===chosen?.id),from=plot?.nodes.find(n=>n.id===edge?.parent);
  const binding=v?.productBinding,source=binding?identify(nodes,binding.source).id:null,sourcePlot=plots.find(p=>p.nodes.some(n=>n.id===source));
  const candidate=!!binding&&!!source&&!!sourcePlot&&sourcePlot.nodes.some(n=>n.id===source&&n.created<=binding.sourceAt)&&chat&&!current&&!match.ambiguous&&!match.insufficient&&ignored!==binding.id&&
    !plots.some(p=>p.edges.some(e=>e.candidate===binding.id||e.origin?.candidate===binding.id));
  const currentTitle=nodes.find(n=>n.id===current)?.title,currentPlot=plots.find(p=>p.nodes.some(n=>n.id===current));
  const target=journey?.tab===v?.tabId?nodes.find(n=>n.id===journey?.target):undefined;
  const preview=target&&v?.screen==='preview'?compareMarks(target.marks,m,true):null;
  const arrived=!!target&&!!journey?.preview&&chat&&current===journey.target;
  useEffect(()=>{if(!journey||!v||v.tabId!==journey.tab)return;
    if(preview==='same'&&match.id===journey.target&&!journey.preview)travel({...journey,preview:true,previous:'preview'});
    else if((v.screen==='preview' && (preview!=='same'||match.id!==journey.target) || v.screen==='saved-rooms'||chat&&current&&current!==journey.target)&&journey.preview)travel({...journey,preview:false,previous:v.screen});
    else if(arrived){setNote('목적지 대화를 다시 확인했어요.');travel(null);}
  },[v,journey,preview,arrived,match.id]);
  const tab=useRef<number|null>(null);
  useEffect(()=>{if(v?.tabId==null)return;if(tab.current!==null&&tab.current!==v.tabId){travel(null);setForm(null);setNote('');}tab.current=v.tabId;},[v?.tabId]);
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
  useEffect(()=>{const x=autoEvidence(v);if(!v||!x||!candidate||busy||saving||form||cross||!book||lock.current)return;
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
      if(latest.current?.tabId===before.tabId&&latest.current?.productBinding?.id===x.id){switchPlot(saved.id);select(node.id);setUndo({plot:saved.id,node:node.id,candidate:x.id,name:node.title,tab:before.tabId!});setFault('');}
    }catch{if(alive.current&&latest.current?.tabId===before.tabId){
      if(latest.current.waitingForWindow||latest.current.loadingGap){run.tries--;return;}
      const reason=stage+' 실패 · '+run.tries+'/3';setLocalTrace({tab:before.tabId!,serial,saved:false,reason});setFault('자동 등록 보류: '+reason+(run.tries<3?' · 다음 관찰에서 재확인합니다.':' · 수동 확인이 필요해요.'));}}
    finally{lock.current=false;if(alive.current)setSaving(false);}})();
  },[v,book?.revision,candidate,busy,saving,form,cross]);
  function switchPlot(id:string){setCross(null);pick(id);select('');travel(null);setForm(null);setNote('');try{sessionStorage.setItem(selectedKey,id);}catch{/* 선택 복원 없이 사용 가능 */}}
  function open(f:Form){
    setHint(f==='rename'?chosen?.titles?.hint??'':'');wantTitle(false);
    frame.current={v,candidate:binding?.id,plot:plot?.id,node:chosen?.id};setForm(f);setNote('');setFault('');
    setTitle(f==='root'?'원본':f==='rename'?chosen?.title??'':f==='plot'?plot?.name??'':(f==='candidate'?sourcePlot:plot)?nextTitle((f==='candidate'?sourcePlot:plot)!):'분기 1');
    setName('새 이야기');setChoice(f==='rename'?edge?.choice??'':'');setParent(f==='candidate'?source??'':'');
  }
  async function mutate(build:()=>Promise<Op>){
    if(!book||lock.current)return false;const editOrigin=frame.current?.v;lock.current=true;setSaving(true);setFault('');
    try{let op:Op|null=null;const next=await commit(book.revision,async()=>{op=await build();return op;});
      if(!alive.current)return false;seq.current++;setBook(next);setForm(null);setNote('이 기기에 저장했어요.');
      if((op as Op|null)?.kind==='root'){const p=next.plots.at(-1)!;switchPlot(p.id);select(p.nodes[0].id);refresh();}
      if((op as Op|null)?.kind==='branch'){const p=next.plots.find(p=>p.id===(op as Extract<Op,{kind:'branch'}>).plot)!;switchPlot(p.id);select(p.nodes.at(-1)!.id);}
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
          if(tab==null||!snapshot||latest.current?.tabId!==tab){setNote('로컬 저장 완료 · 저장한 탭과 문서를 다시 확인할 수 없어요 [title-root-unverified]. 제타 제목은 변경하지 않았어요.');}
          else startSearch(node.id,undefined,true,node.title,false,snapshot);
        }
      }
      return true;
    }catch(e){if(alive.current){setFault(e instanceof Error?e.message:'저장하지 못했습니다.');}return false;}
    finally{lock.current=false;if(alive.current)setSaving(false);}
  }
  async function save(){
    const start=frame.current;if(!start||!form)return;
    const titles={...(hint.trim()?{hint:hint.trim()}:{}),...(applyTitle?{pending:title.trim()}:{})};
    await mutate(async()=>{
      if(form==='plot'||form==='rename'||form==='drop-node'||form==='drop-plot'){
        if(plot?.id!==start.plot||chosen?.id!==start.node||!plot||!chosen)throw Error('선택이 바뀌었습니다. 다시 선택해 주세요.');
        return form==='plot'||form==='rename'?{kind:'rename',plot:plot.id,node:form==='rename'?chosen.id:undefined,title,choice,...(form==='rename'?{titles}:{})}:{kind:'remove',plot:plot.id,node:form==='drop-node'?chosen.id:undefined};
      }
      if(start.v?.tabId==null)throw Error('제타 채팅을 먼저 열어 주세요.');
      const fresh=await queryDashboard(true,start.v.tabId),marks=evidence(fresh.capture);
      if(fresh.tabId!==start.v.tabId||!doc(fresh)||doc(fresh)!==doc(start.v)||fresh.screen!=='chat'||compareMarks(evidence(start.v.capture),marks)!=='same')throw Error('현재 대화가 바뀌었거나 근거가 부족합니다. 다시 확인해 주세요.');
      if(form==='root')return {kind:'root',name,title,marks,titles};
      if(form==='candidate'){
        if(!fresh.productBinding||fresh.productBinding.id!==start.candidate||!sourcePlot||!source)throw Error('후보를 다시 확인할 수 없습니다. 수동 등록을 이용해 주세요.');
        return {kind:'branch',plot:sourcePlot.id,parent:source,title,choice,marks,titles,binding:fresh.productBinding};
      }
      if(!plot||plot.id!==start.plot||!parent)throw Error('출발 이야기를 직접 지정해 주세요.');
      return {kind:'branch',plot:plot.id,parent,title,choice,marks,titles};
    });
  }
  async function learn(){
    if(!current||v?.tabId==null)return;
    const p=plots.find(p=>p.nodes.some(n=>n.id===current));if(!p)return;
    await mutate(async()=>{const fresh=await queryDashboard(true,v.tabId!);if(!chat||fresh.screen!=='chat'||fresh.tabId!==v.tabId||!doc(fresh)||doc(fresh)!==doc(v))throw Error('현재 대화를 다시 확인해 주세요.');return {kind:'learn',plot:p.id,node:current,marks:evidence(fresh.capture)};});
  }
  const high=lastIndex(v?.capture),highNode=currentPlot?.nodes.find(n=>n.id===current);
  useEffect(()=>{
    // 같은 방이 확인되고 진행 위치가 증가했을 때만 저장한다. 과거 스크롤은 뒤로 갱신하지 않는다.
    if(!book||!currentPlot||!highNode||high===null||high<=highNode.high||lock.current||form||!v||v.tabId===null)return;
    let active=true;const timer=setTimeout(()=>{void commit(book.revision,async()=>{
      const fresh=await queryDashboard(true,v.tabId!),marks=evidence(fresh.capture);
      if(!active||fresh.screen!=='chat'||!doc(fresh)||doc(fresh)!==doc(v)||locate(plots,marks).id!==highNode.id)throw Error();
      return {kind:'learn',plot:currentPlot.id,node:highNode.id,marks,high:Math.max(high,lastIndex(fresh.capture)??0)};
    }).then(b=>{if(active&&alive.current)setBook(b);}).catch(()=>{});},250);
    return ()=>{active=false;clearTimeout(timer);};
  },[book?.revision,current,high,v?.tabId,form]);
  function startSearch(node:string,checkpoint?:string,reviewTitle=false,saveTitle?:string,verifyOnly=false,view=v){
    if(locationPending){setNote('현재 대화를 다시 확인한 뒤 이동해 주세요.');return;}
    const root=view?.frames.find(f=>f.frameId===0&&f.visible)?.documentId;
    if(view?.tabId==null){setNote('현재 탭을 확인한 뒤 다시 시도해 주세요.');return;}
    if(!root&&reviewTitle){setNote('로컬 저장 완료 · 상위 문서 미확인 [title-root-unverified]. 실제 제타 제목은 변경하지 않았어요.');return;}
    if(!root){setCross(null);travel({tab:view.tabId,target:node,preview:false,previous:''});setNote('상위 문서를 검증하지 못해 자동 탐색 대신 수동 찾기로 전환했어요.');return;}
    travel(null);setNote('');setCross({run:crypto.randomUUID(),expectedTabId:view.tabId,expectedDoc:root,checkpoint,node,reviewTitle,saveTitle,verifyOnly,sequential});
  }
  const allow=!!book&&!!chat&&!current&&!match.ambiguous&&!match.insufficient&&m.length>=3;
  const message=retained?'현재 · '+nodes.find(n=>n.id===retained)?.title+' (식별 재확인 대기)':v?.waitingForWindow?'원래 창으로 돌아오면 계속 진행해요.':v?.loadingGap?'대화 전환을 기다리고 있어요.':chat?(currentTitle?'현재 · '+currentTitle:candidate?'새 분기 · 등록 대기':match.ambiguous||match.insufficient?'현재 이야기를 확인할 수 없어요':'등록되지 않은 대화'):v?.screen==='preview'?'저장 대화 미리보기':v?.screen==='saved-rooms'?'저장 대화 목록':'제타에서 대화를 열어 주세요.';
  return <main className="story"><header><div><h1>Zeta Branch</h1></div><button onClick={()=>setSettings(!settings)} aria-expanded={settings}>설정</button></header>
    {settings&&<section className="surface"><h2>로컬 설정</h2><p>메시지 원문은 저장하지 않아요. 직접 입력한 이름·선택과 제한된 ID 지문만 이 기기에 보관해요. 지문도 민감한 자료이며 확장을 제거하면 기록이 사라질 수 있어요.</p><label><input type="checkbox" checked={sequential} onChange={e=>setSequential(e.target.checked)}/>비교용: 연결한 제목 대신 목록 순서대로 탐색</label><button onClick={diagnostics}>개발자 진단 열기</button></section>}
    <p className="chip" role="status">{message}</p><details className="observe-tools"><summary>관찰 관리</summary><AutoBranchTrace view={v} local={localTrace} savedChild={!!undo&&current===undo.node}/><div className="actions"><button disabled={busy||v?.tabId==null} onClick={()=>void changeObservation()}>{v?.observationIntent||v?.observing?'관찰 중지':'관찰 시작'}</button><button disabled={busy} onClick={()=>{refresh();if(!book)void reload();}}>다시 확인</button></div></details>
    {!v?.observationIntent&&!v?.observing&&<p>등록된 이야기에서는 열린 패널이 분기를 관찰해요. 직접 중지했다면 ‘관찰 시작’으로 다시 켜세요.</p>}
    {(v?.observationIntent||v?.observing)&&<small>{v.observing?'분기 관찰 켜짐':'분기 관찰 대기'}</small>}
    {undo&&undo.tab===v?.tabId&&book?.plots.some(p=>p.id===undo.plot&&p.edges.some(e=>e.candidate===undo.candidate))&&<p role="status">‘{undo.name}’ 분기가 추가됐어요. <button disabled={saving} onClick={()=>{void mutate(async()=>({kind:'undo-auto',plot:undo.plot,node:undo.node,candidate:undo.candidate})).then(ok=>{if(ok){setUndo(null);ignore(undo.candidate);select('');setNote('자동으로 추가한 로컬 분기만 취소했어요. 제타 대화는 그대로예요.');}});}}>실행 취소</button></p>}
    {v?.waitingForWindow&&<p>일시 정지 · 이 창으로 돌아오면 다시 확인해요.</p>}
    {(fault||warning)&&<p role="alert" className="alert">{fault||warning}</p>}{note&&<p role="status">{note}</p>}
    {chat&&!current&&(match.ambiguous||match.insufficient)&&<p>지금 보이는 메시지로는 이야기를 구별할 수 없어요. 이전에 등록할 때 보았던 일반 메시지가 여러 개 보이도록 이동한 뒤 ‘다시 확인’을 눌러 주세요. 근거가 겹치지 않으면 새 플롯이나 수동 연결도 잠시 막아요.</p>}
    {currentPlot&&plot&&currentPlot.id!==plot.id&&<p>현재 대화는 다른 플롯 ‘{currentPlot.name}’에 있어요. <button onClick={()=>switchPlot(currentPlot.id)}>현재 플롯 보기</button></p>}
    {!book&&!fault&&<p>로컬 이야기를 읽고 있어요…</p>}
    {book&&!plot&&<section className="surface empty"><small className="eyebrow">첫 번째 플롯</small><h2>첫 번째 이야기를 시작해 보세요.</h2><p>현재 제타 대화를 등록하면 여기서 갈라지는 이야기를 한눈에 볼 수 있어요.</p><button className="primary" disabled={!allow} onClick={()=>open('root')}>현재 대화 등록</button></section>}
    {plot&&chosen&&<><div className="plotbar"><label>이야기 모음<select aria-label="이야기 모음 선택" value={plot.id} onChange={e=>switchPlot(e.target.value)}>{plots.map(p=><option value={p.id} key={p.id}>{p.name}</option>)}</select></label><button disabled={!allow} onClick={()=>open('root')}>새 플롯</button></div>
      {currentPlot?.id===plot.id&&current&&v?.autoSlot&&<NextBranch key={plot.id+current+v.autoSlot} plan={currentPlot.nodes.find(n=>n.id===current)?.plans?.find(r=>r.slot===v.autoSlot)??{slot:v.autoSlot,name:'',link:false}} change={plan=>reserve(plot.id,current,plan)}/>}
      <Scenes key={plot.id} book={book!} plot={plot} view={v} current={current} displayCurrent={displayCurrent} selected={plot.scenes.some(s=>s.id===selected)||/^(start|entry|fork):/.test(selected)?selected:chosen.id} select={id=>{setCross(null);select(id);setForm(null);}} save={mutate} saving={saving} find={sc=>startSearch(sc.node,sc.id)}/>
      {!plot.scenes.some(s=>s.id===selected)&&!/^(start|entry|fork):/.test(selected)&&<section className="surface"><small className="eyebrow">선택한 이야기</small><h2>{chosen.title}</h2><p>{from?from.title+' · '+(edge?.anchor!=null?edge.anchor+'번 메시지에서 분기':'사용자가 지정한 갈래'):'이 플롯의 시작 이야기'}</p>
      {edge&&<><span className="chip">{edge.method==='auto'?'자동 감지한 분기':edge.method==='confirmed'?'감지 후 사용자 확인':'사용자 직접 등록'}</span>{edge.choice&&<p>{edge.choice}</p>}{edge.origin&&edge.method==='manual'&&<p>{edge.origin.automatic?'최초 자동 감지 출발':'최초 감지 후 확인한 출발'}: {plot.nodes.find(n=>n.id===edge.origin!.parent)?.title} · #{edge.origin.anchor}. 지금 표시한 연결은 사용자가 재지정했어요.</p>}</>}
      {chosen.firstSave&&<p>{chosen.firstSave.status==='submitted'?'저장 제목 제출 · 목록 확인 대기':'저장 목록에서 같은 대화 확인'}: {chosen.firstSave.name}</p>}
      {chosen.titles?.hint&&<p>연결된 탐색 제목: {chosen.titles.hint}</p>}
      {chosen.titles?.pending&&<p>제타 제목 적용 대기: {chosen.titles.pending} · 제목 연동 대기 {!cross&&!saving&&<button disabled={v?.tabId==null} onClick={()=>startSearch(chosen.id,undefined,true)}>대상 확인 및 제목 적용 안내</button>}</p>}
      <div className="actions"><button onClick={()=>open('rename')}>이름 편집</button>{chosen.id!==displayCurrent&&<button className="primary" disabled={v?.tabId==null||locationPending} onClick={()=>startSearch(chosen.id)}>이 대화로 이동</button>}</div></section>}
      <details><summary>이야기 모음 및 기록 관리</summary><div className="actions"><button onClick={()=>open('plot')}>플롯 이름 변경</button><button disabled={!allow} onClick={()=>open('manual')}>기존 대화 연결</button><button disabled={!current} onClick={()=>void learn()}>현재 식별 근거 갱신</button><button onClick={()=>open('drop-node')}>선택 이야기 삭제</button><button onClick={()=>open('drop-plot')}>플롯 삭제</button></div></details></>}
    {candidate&&!form&&<section className="surface candidate"><h2>새로운 분기를 감지했어요</h2><p>출발: {nodes.find(n=>n.id===source)?.title} · {binding!.anchor}번 메시지 · {binding!.shape==='observed-tail'?'마지막 관찰 메시지':binding!.shape==='middle'?'중간 메시지':'기준점 확인'} · {binding!.basis==='direct'?'직접 근거':'우클릭 간접 근거'}</p><div className="actions"><button onClick={()=>{ignore(binding!.id);void chrome.storage.session.set({['zeta.product.ignore.'+v?.tabId]:binding!.id}).catch(()=>setFault('무시 상태를 이번 화면에서만 유지합니다.'));}}>무시</button><button className="primary" onClick={()=>open('candidate')}>분기 확인</button></div></section>}
    {v?.recentCandidate&&ignored!==v.recentCandidate.id&&!candidate&&!current&&chat&&!form&&<p>이전 후보 요약만으로 관계를 저장하지 않아요. 출발을 아는 경우 수동으로 연결할 수 있어요.</p>}
    {cross&&<CheckpointSearch key={cross.run} request={cross}
      retry={cross.saveTitle?(verifyOnly)=>startSearch(cross.node,undefined,true,cross.saveTitle,verifyOnly):undefined} close={()=>setCross(null)} manual={()=>{setCross(null);travel({tab:cross.expectedTabId,target:cross.node,preview:false,previous:''});}}/>}
    {journey&&target&&<section className="surface"><small className="eyebrow">저장 대화 찾기</small><h2>{target.title} 찾는 중</h2><p>{v?.screen==='saved-rooms'?'저장 항목을 선택해 미리보기를 확인해 주세요.':v?.screen==='preview'?preview==='same'&&match.id===target.id?'선택한 대화가 일치합니다. 제타에서 대화 이어하기를 눌러 주세요.':preview==='different'?'다른 이야기입니다. 다른 저장 항목을 확인해 주세요.':'현재 미리보기만으로는 확인할 수 없습니다.':journey.preview?'도착 대화를 확인 중입니다. 일치하지 않으면 다른 저장 항목을 확인해 주세요.':'현재 대화의 보존 상태를 먼저 확인하고 제타의 이어하기 목록을 열어 주세요.'}</p>{!v?.observing&&<p>관찰을 중지한 상태라면 화면을 바꾼 뒤 ‘다시 확인’을 눌러 주세요.</p>}<p>저장된 갈래를 찾는 기능이에요. 목적지 도착 후 체크포인트의 ‘이 장면으로 이동’을 누르면 검증된 행만 찾아가요.</p><button onClick={()=>travel(null)}>찾기 취소</button></section>}
    {form&&<section className="surface" aria-label="등록 및 편집"><h2>{{root:'현재 대화 등록',candidate:'감지한 분기 등록',manual:'출발 이야기 직접 지정',rename:'이야기 편집',plot:'플롯 이름 편집','drop-node':'이 이야기 기록을 지울까요?','drop-plot':'이 플롯 전체를 지울까요?'}[form]}</h2>
      {form.startsWith('drop')?<p>확장에 저장된 {form==='drop-plot'?'이 플롯의 모든 갈래와 연결':'선택한 갈래'}만 삭제해요. 되돌릴 수 없으며 제타 대화와 진단 스냅샷은 그대로예요.</p>:<>
        {form==='root'&&<label>플롯 이름<input maxLength={80} value={name} onChange={e=>setName(e.target.value)}/></label>}
        {form==='manual'&&<label>출발 이야기<select value={parent} onChange={e=>setParent(e.target.value)}><option value="">직접 선택해 주세요</option>{plot?.nodes.map(n=><option key={n.id} value={n.id}>{n.title}</option>)}</select></label>}
        {form==='candidate'&&<p>출발: {nodes.find(n=>n.id===source)?.title??'미확인'} · 기준 {binding?.anchor??'미확인'}번. 이 관계가 맞는지 확인해 주세요.</p>}
        <label>{form==='plot'?'플롯 이름':'이야기 이름'}<input maxLength={80} value={title} onChange={e=>setTitle(e.target.value)}/></label>
        {form!=='plot'&&<> <details><summary>탐색 제목 지정 (선택)</summary>
          <label>제타에서 이미 지정한 탐색 제목<input maxLength={120} value={hint} onChange={e=>setHint(e.target.value)} placeholder="미등록 시 순차 탐색"/></label></details>
          <label><input type="checkbox" checked={applyTitle} onChange={e=>wantTitle(e.target.checked)}/>제타 저장 대화 제목에도 적용</label>
          <p>{applyTitle?'변경할 제목: '+title+' · 저장 후 대상 미리보기에서 기존 제목을 대조해요. 이 상태로 저장하면 확인된 해당 제타 대화의 실제 제목을 이 이름으로 한 번 변경해요.':'체크하지 않으면 제타 제목을 변경하지 않아요. 탐색 제목은 순서에만 쓰며 체크포인트 이름과는 별개예요.'}</p></>}
        {(form==='manual'||form==='candidate'||form==='rename'&&edge)&&<label>선택 기록 (선택)<input maxLength={240} value={choice} onChange={e=>setChoice(e.target.value)}/></label>}</>}
      <div className="actions"><button onClick={()=>setForm(null)} disabled={saving}>취소</button><button disabled={saving||form==='candidate'&&!candidate} className="primary" onClick={()=>void save()}>{form.startsWith('drop')?'삭제 확인':form==='candidate'||form==='manual'?'분기 등록':'저장'}</button></div></section>}
  </main>;
}
