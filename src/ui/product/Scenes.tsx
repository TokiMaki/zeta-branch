import {useEffect,useRef,useState} from 'react';
import type {Dashboard} from '../../application/observation';
import {jumpScene,queryDashboard} from '../../application/panel';
import {compareMarks,evidence} from '../../product/identity';
import {nextTitle,type Book,type Op,type Plot} from '../../product/model';
import {atRow,lastIndex,locate,nearby,nextCheckpoint,sameRow,type Proof,type Scene} from '../../product/scenes';
import {Tree} from './Tree';
import {storyPath} from '../../product/path';

type Props={book:Book;plot:Plot;view:Dashboard|null;current:string|null;displayCurrent?:string|null;selected:string;select:(id:string)=>void;find:(scene:Scene)=>void;save:(build:()=>Promise<Op>)=>Promise<boolean>;saving:boolean};
type Action={kind:'add';node:string;doc:string;context:string|null;tab:number;proof:Proof}|{kind:'edit'|'drop';id:string}|{kind:'choose'}|
  {kind:'link';id:string;tab:number;purpose:'fork'|'existing'}|{kind:'confirm';id:string;tab:number;doc:string;context:string|null;marks:ReturnType<typeof evidence>;destination:string|null};
const documentOf=(v:Dashboard|null)=>v?.frames.find(f=>f.frameId===v.selectedFrameId)?.documentId;
export function Scenes({book,plot,view:v,current,displayCurrent=current,selected,select,find,save,saving}:Props){
  const [applyTitle,wantTitle]=useState(false);
  const [action,setAction]=useState<Action|null>(null),[title,setTitle]=useState(''),[memo,setMemo]=useState(''),[notice,tell]=useState('');
  const node=plot.nodes.find(n=>n.id===current),sc=plot.scenes.find(s=>s.id===selected),doc=documentOf(v),tab=v?.tabId??null;
  const marks=evidence(v?.capture),observed=lastIndex(v?.capture),clicked=v?.sceneSelection?.proof;
  const point=/^(start|entry|fork):/.test(selected)?storyPath(plot).vertices.get(selected):undefined;
  const chosen=action&&'id' in action?plot.scenes.find(s=>s.id===action.id):undefined;
  const prev=useRef(tab),latest=useRef({selected,tab,plot:plot.id});latest.current={selected,tab,plot:plot.id};
  useEffect(()=>{if(prev.current!==tab){prev.current=tab;setAction(null);tell('');}},[tab]);
  function startAdd(proof:Proof|null){
    if(!proof||!node||!doc||tab===null||!v?.capture){tell('확인된 일반 메시지 ID와 활성 답변이 필요해요. 현재 보이는 행을 다시 확인하세요.');return;}
    setAction({kind:'add',node:node.id,doc,context:v.capture.contextHash,tab,proof});setTitle(nextCheckpoint(plot.scenes,node.id));setMemo('');tell('');
  }
  function link(s:Scene,purpose:'fork'|'existing'){
    if(tab===null)return;
    setAction({kind:'link',id:s.id,tab,purpose});tell('');
  }
  function confirmLink(){
    if(action?.kind!=='link'||!chosen||tab!==action.tab||!doc||!v?.capture||v.screen!=='chat')return;
    const dest=locate(book.plots,marks);
    if(dest.id===chosen.node||dest.ambiguous||dest.insufficient||dest.id&&!plot.nodes.some(n=>n.id===dest.id)){tell('출발과 다른 같은 플롯의 목적 대화를 확인해야 해요. 현재 식별 근거가 부족하거나 연결할 수 없는 대화입니다.');return;}
    wantTitle(false);setAction({kind:'confirm',id:chosen.id,tab,doc,context:v.capture.contextHash,marks,destination:dest.id});setTitle(nextTitle(plot));setMemo('');tell('');
  }
  async function submit(){
    if(!action)return;
    const a=action,ok=await save(async()=>{
      if(a.kind==='edit')return {kind:'scene-edit',plot:plot.id,id:a.id,title,memo};
      if(a.kind==='drop')return {kind:'scene-drop',plot:plot.id,id:a.id};
      if(a.kind!=='add'&&a.kind!=='confirm')throw Error('저장 대상을 다시 선택해 주세요.');
      const fresh=await queryDashboard(true,a.tab),m=evidence(fresh.capture);
      if(fresh.tabId!==a.tab||documentOf(fresh)!==a.doc||fresh.screen!=='chat'||!fresh.capture||fresh.capture.contextHash!==a.context)throw Error('대화 또는 문서가 바뀌었습니다. 다시 선택해 주세요.');
      const who=locate(book.plots,m);
      if(a.kind==='add'){
        if(who.id!==a.node||!sameRow(atRow(fresh.capture,a.proof.index),a.proof))throw Error('선택한 행이 사라졌거나 답변 또는 ID가 바뀌었습니다. 다시 선택해 주세요.');
        return {kind:'scene',plot:plot.id,node:a.node,title,memo,proof:a.proof,witness:nearby(m,a.proof.index)};
      }
      if(!chosen||chosen.id!==a.id||compareMarks(a.marks,m)!=='same'||who.ambiguous||who.insufficient||who.id!==a.destination)throw Error('목적 대화를 다시 확인해 주세요.');
      return who.id?{kind:'relink',plot:plot.id,child:who.id,checkpoint:chosen.id}:{kind:'branch',plot:plot.id,parent:chosen.node,checkpoint:chosen.id,marks:m,title,choice:memo,...(applyTitle?{titles:{pending:title.trim()}}:{})};
    });
    if(ok){setAction(null);tell(a.kind==='drop'?'체크포인트만 삭제했어요. 실제 대화와 기존 분기는 그대로예요.':'저장했어요.');}
  }
  async function go(s:Scene){
    if(tab===null)return;
    if(s.node!==current){find(s);tell('');return;}
    if(!doc||!v?.capture)return;
    const range=v.capture.rows.map(r=>r.index),hint=range.length?Math.min(...range)+'–'+Math.max(...range):'없음';
    try{const result=await jumpScene(s.id,tab,doc);
      if(latest.current.selected!==s.id||latest.current.tab!==tab||latest.current.plot!==plot.id)return;
      tell(result==='moved'?'검증한 메시지로 스크롤했어요. 대화 내용은 바뀌지 않았어요.':result==='offscreen'?'목표 #'+s.index+' · 최근 관찰 범위 '+hint+'. 가상 목록에 목표가 없어 자동 탐색하지 않았어요. 직접 스크롤한 뒤 다시 시도하세요.':result==='changed'?'행의 ID 또는 활성 답변이 바뀌어 이동하지 않았어요.':'같은 대화와 행을 확인할 수 없어 이동하지 않았어요.');
    }catch{tell('현재 탭과 대화를 확인할 수 없어 이동하지 않았어요.');}
  }
  return <>
    {!plot.scenes.length&&plot.nodes.length===1&&<p>기억하고 싶은 순간을 기록해 보세요. 현재 대화에서 체크포인트를 추가하거나, 원하는 말풍선을 우클릭해 기록할 수 있어요.</p>}
    <div className="scene-tools"><button disabled={!node} onClick={()=>startAdd(observed===null?null:atRow(v?.capture,observed))}>장면 저장</button>
    </div>
    {node&&clicked&&<div className="mini">우클릭한 메시지 #{clicked.index} <button onClick={()=>startAdd(clicked)}>이 메시지를 체크포인트로 저장</button></div>}
    {v?.sceneRejectedIndex!=null&&<p className="mini">우클릭한 #{v.sceneRejectedIndex} 행의 ID 또는 활성 답변을 확인할 수 없어 기록하지 않았어요.</p>}
    {node&&!v?.observing&&<small>말풍선 우클릭을 기록하려면 관찰을 시작하세요.</small>}
    <Tree plot={plot} current={plot.nodes.some(n=>n.id===displayCurrent)?displayCurrent:null} selected={selected} select={id=>{select(id);setAction(null);tell('');}}/>
    {point&&<section className="surface scene-detail"><small>이야기 경로 · {plot.nodes.find(n=>n.id===point.lane)?.title}</small><h2>{point.label}</h2><p>{point.kind==='start'?'이 플롯에 등록된 첫 갈래예요.':point.kind==='entry'?'이 갈래를 만든 출발 장면이에요. 같은 번호가 다른 대화에서 같은 장면임을 뜻하지 않아요.':'이 위치에서 다른 갈래가 시작됐어요. 기록된 체크포인트가 아니므로 장면 이동은 제공하지 않아요.'}</p></section>}
    {sc&&<section className="surface scene-detail"><small>체크포인트 · {plot.nodes.find(n=>n.id===sc.node)?.title} · #{sc.index}</small><h2>{sc.title}</h2>{sc.memo&&<p>{sc.memo}</p>}
      <div className="actions"><button disabled={tab===null} onClick={()=>void go(sc)}>이 장면으로 이동</button><details><summary>연결 관리</summary><button disabled={tab===null} onClick={()=>link(sc,'fork')}>여기서 분기하기</button><button disabled={tab===null} onClick={()=>link(sc,'existing')}>기존 이야기 연결</button></details>
      <button onClick={()=>{setTitle(sc.title);setMemo(sc.memo);setAction({kind:'edit',id:sc.id});}}>이름 및 메모 편집</button><button onClick={()=>setAction({kind:'drop',id:sc.id})}>체크포인트 삭제</button></div></section>}
    {action&&<section className="surface scene-detail" aria-label="장면 작업">
      {action.kind==='choose'?<><p>{plot.scenes.length?'출발 체크포인트를 선택하세요.':'먼저 출발할 체크포인트를 기록하세요.'}</p>{plot.scenes.map(s=><button key={s.id} onClick={()=>{select(s.id);link(s,'fork');}}>{s.title} · #{s.index}</button>)}</>:
       action.kind==='link'?<><h2>{chosen?.title}에서 연결</h2><p>{action.purpose==='fork'?'제타에서 해당 메시지의 ‘여기서부터 새로하기’를 직접 실행하세요.':'제타 이어하기에서 연결할 저장 대화를 직접 여세요.'} 자동 감지가 없어도 목적 대화를 확인한 뒤 연결할 수 있어요.</p>{v?.productBinding&&chosen&&v.productBinding.anchor===chosen.index&&locate(book.plots,v.productBinding.source).id===chosen.node&&<p>자동 후보의 출발 갈래와 번호가 일치해요. 실제 선택한 장면과 목적지도 직접 확인하세요.</p>}<button onClick={confirmLink}>열린 대화를 목적지로 확인</button></>:
       action.kind==='drop'?<><p>체크포인트만 삭제합니다. 연결된 갈래와 분기 번호, 실제 제타 대화는 남습니다.</p><button disabled={saving} onClick={()=>void submit()}>체크포인트 삭제 확인</button></>:
       <><h2>{action.kind==='add'?'체크포인트 기록':action.kind==='edit'?'체크포인트 편집':'분기 연결 확인'}</h2>
       {action.kind==='add'&&<p>{action.proof.index===observed?'현재 관찰된 마지막 메시지':'선택한 메시지'} · #{action.proof.index}</p>}
       {action.kind==='confirm'&&<p>출발: {chosen?.title} (#{chosen?.index}) → {action.destination?plot.nodes.find(n=>n.id===action.destination)?.title:'새로 등록할 대화'}. {action.destination?'기존 부모 연결을 이 장면으로 재지정합니다.':'직접 확인한 관계로 저장합니다.'}</p>}
       {!(action.kind==='confirm'&&action.destination)&&<><label>{action.kind==='confirm'?'새 갈래 이름':'체크포인트 제목'}<input maxLength={80} value={title} onChange={e=>setTitle(e.target.value)}/></label><label>한 줄 메모 (선택)<input maxLength={240} value={memo} onChange={e=>setMemo(e.target.value)}/></label></>}
       {action.kind==='confirm'&&!action.destination&&<label><input type="checkbox" checked={applyTitle} onChange={e=>wantTitle(e.target.checked)}/>제타 저장 대화 제목에도 적용 (연결 확인을 누르면 이 갈래의 실제 제타 제목을 입력한 이름으로 한 번 변경)</label>}
       <button className="primary" disabled={saving} onClick={()=>void submit()}>{action.kind==='confirm'?'이 관계로 연결 확인':'체크포인트 저장'}</button></>}
      <button disabled={saving} onClick={()=>setAction(null)}>취소</button></section>}
    {notice&&<p role="status">{notice}</p>}
  </>;
}
