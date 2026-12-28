import {validPast,type Past} from './branchPast';
import {activeRoom,rootRegistration,branchDestination,shortSourceNode,verifiedRoomMarks} from './room';
import {isProof,locate,type Proof,type Scene} from './scenes';
import {compareMarks,digest,enrich,identify,MAX_MARKS,sameShortMarks,type Mark} from './identity';
export const KEY='zeta.product.v1';
export type TitleOptions={hint?:string;pending?:string};
export type Reservation={slot:string;name:string;link:boolean};
export type Node={roomKey?:string;syncSubmission?:{old:string;next:string};memo?:string;firstSave?:{name:string;status:'submitted'|'verified'};autoOff?:true;plans?:Reservation[];undone?:string[];titles?:TitleOptions;id:string;title:string;created:number;updated:number;seen:number;high:number;marks:Mark[]};
export type Origin={automatic?:true;parent:string;anchor:number;basis:'direct'|'indirect-contextmenu';shape:'middle'|'observed-tail'|'unknown';candidate:string};
export type Edge={past?:Past;origin:Origin|null;id:string;parent:string;child:string;checkpoint:string|null;anchor:number|null;shape:'middle'|'observed-tail'|'unknown';basis:'direct'|'indirect-contextmenu'|'manual';method:'confirmed'|'manual'|'auto';choice:string;created:number;candidate:string|null};
export type Plot={id:string;name:string;created:number;updated:number;nodes:Node[];edges:Edge[];scenes:Scene[]};
export type Book={syncAllTitles?:true;version:2;revision:number;plots:Plot[]};
export type Binding={past?:Past;short?:true;sourceRoomKey?:string;destRoomKey?:string;confirmed?:true;id:string;sourceAt:number;source:Mark[];dest:Mark[];anchor:number;shape:Edge['shape'];basis:'direct'|'indirect-contextmenu'};
const err=(s:string):never=>{throw Error(s);};
const num=(n:unknown):n is number=>Number.isSafeInteger(n)&&Number(n)>=0;
const uid=(v:unknown):v is string=>typeof v==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(v);
const str=(v:unknown,max:number,empty=false):v is string=>typeof v==='string'&&v.length<=max&&v.trim()===v&&(empty||v.length>0);
const keys=(v:unknown,k:string):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).sort().join(' ')===k.split(' ').sort().join(' ');
const unique=(xs:unknown[])=>new Set(xs).size===xs.length;
function marks(v:unknown,min=3):v is Mark[]{return Array.isArray(v)&&v.length>=min&&v.length<=MAX_MARKS&&v.every(m=>keys(m,'i h')&&num(m.i)&&digest(m.h))&&unique(v.map(m=>m.h))&&unique(v.map(m=>m.i))&&v.every((m,i)=>!i||m.i>v[i-1].i);}
function node(raw:unknown):raw is Node{
  if(!raw||typeof raw!=='object'||Array.isArray(raw))return false;
  const {roomKey,syncSubmission,managedTitle,approvedSyncTitle,memo,firstSave,plans,undone,autoOff,...rest}=raw as Record<string,unknown>;if(roomKey!==undefined&&!digest(roomKey))return false;if(syncSubmission!==undefined&&(!keys(syncSubmission,'old next')||!str(syncSubmission.old,120)||!str(syncSubmission.next,30)))return false;if([managedTitle,approvedSyncTitle].some(x=>x!==undefined&&!str(x,120)))return false;if(memo!==undefined&&!str(memo,240,true))return false;if(firstSave!==undefined&&(!keys(firstSave,'name status')||!str(firstSave.name,120)||!['submitted','verified'].includes(String(firstSave.status))))return false;if(autoOff!==undefined&&autoOff!==true)return false;const v:unknown=rest;
  if(plans!==undefined&&(!Array.isArray(plans)||plans.length>64||!plans.every(p=>keys(p,'slot name link')&&uid(p.slot)&&typeof p.name==='string'&&p.name.length<=80&&!/[\u0000-\u001f\u007f]/.test(p.name)&&typeof p.link==='boolean')||!unique(plans.map(p=>p.slot))))return false;
  if(undone!==undefined&&(!Array.isArray(undone)||undone.length>64||!undone.every(uid)||!unique(undone)))return false;
  return (keys(v,'id title created updated seen marks high')||keys(v,'id title created updated seen marks high titles')&&validTitles(v.titles))&&num(v.high)&&uid(v.id)&&str(v.title,80)&&num(v.created)&&num(v.updated)&&num(v.seen)&&marks(v.marks,roomKey?0:3);}
function validTitles(x:unknown):x is TitleOptions{
  return (keys(x,'hint')||keys(x,'pending')||keys(x,'hint pending'))&&Object.values(x).every(s=>str(s,120)&&!/[\u0000-\u001f\u007f]/.test(String(s)));
}
function assignTitles(n:Node,options:TitleOptions|undefined){
  if(options===undefined)return;
  if(!Object.keys(options).length){delete n.titles;return;}
  if(!validTitles(options))err('탐색 제목 또는 변경할 제목을 확인해 주세요.');
  n.titles={...options};
}
function origin(v:unknown):v is Origin{return (keys(v,'parent anchor basis shape candidate')||keys(v,'parent anchor basis shape candidate automatic')&&v.automatic===true)&&uid(v.parent)&&num(v.anchor)&&uid(v.candidate)&&(v.basis==='direct'||v.basis==='indirect-contextmenu')&&['middle','observed-tail','unknown'].includes(String(v.shape));}
function edge(raw:unknown):raw is Edge{if(!raw||typeof raw!=='object'||Array.isArray(raw))return false;const {past,...v}=raw as Record<string,unknown>;return (past===undefined||v.method==='auto'&&num(v.anchor)&&validPast(past,v.anchor))&&keys(v,'origin id parent child checkpoint anchor shape basis method choice created candidate')&&(v.origin===null||origin(v.origin))&&(v.checkpoint===null||uid(v.checkpoint))&&uid(v.id)&&uid(v.parent)&&uid(v.child)&&(v.anchor===null||num(v.anchor))&&['middle','observed-tail','unknown'].includes(String(v.shape))&&str(v.choice,240,true)&&num(v.created)&&(v.method==='manual'?v.basis==='manual'&&v.candidate===null&&v.shape==='unknown':(v.method==='confirmed'||v.method==='auto')&&uid(v.candidate)&&num(v.anchor)&&(v.basis==='direct'||v.basis==='indirect-contextmenu'));}
function scene(v:unknown):v is Scene{return keys(v,'id node title memo created index idHash textHash witness')&&uid(v.id)&&uid(v.node)&&str(v.title,80)&&str(v.memo,240,true)&&num(v.created)&&marks(v.witness)&&v.witness.length<=6&&isProof(v);}
function plot(v:unknown):v is Plot{
  if(!keys(v,'id name created updated nodes edges scenes')||!Array.isArray(v.scenes)||v.scenes.length>5000||!v.scenes.every(scene)||!uid(v.id)||!str(v.name,80)||!num(v.created)||!num(v.updated)||!Array.isArray(v.nodes)||!v.nodes.length||v.nodes.length>500||!v.nodes.every(node)||!Array.isArray(v.edges)||!v.edges.every(edge)||v.edges.length!==v.nodes.length-1)return false;
  const ids=new Set(v.nodes.map(n=>n.id)),parents=new Map(v.edges.map(e=>[e.child,e.parent]));
  const scenes=v.scenes;
  if(v.edges.some(e=>e.origin&&(!ids.has(e.origin.parent)||e.origin.parent===e.child))||scenes.some(s=>!ids.has(s.node))||v.edges.some(e=>e.checkpoint!==null&&!scenes.some(s=>s.id===e.checkpoint&&s.node===e.parent&&s.index===e.anchor)))return false;
  if(ids.size!==v.nodes.length||parents.size!==v.edges.length||v.edges.some(e=>!ids.has(e.child)||!ids.has(e.parent)))return false;
  for(const n of ids){let k=n;const seen=new Set<string>();while(parents.has(k)){if(seen.has(k))return false;seen.add(k);k=parents.get(k)!;}}
  return true;
}
export function parseBook(v:unknown):Book{
  // 기존 기록에는 동기화를 끈 경우에도 옵션이 없으므로 새 저장소에만 기본값을 적용한다.
  if(v===undefined)return {version:2,revision:0,plots:[],syncAllTitles:true};
  // 기존 키를 삭제하거나 초기화하지 않는다. 구버전 필드가 정확할 때만 복사본을 확장한다.
  if(keys(v,'version revision plots')&&v.version===1&&Array.isArray(v.plots)){
    const migrated=v.plots.map((p:unknown)=>{
      if(!keys(p,'id name created updated nodes edges')||!Array.isArray(p.nodes)||!Array.isArray(p.edges))return null;
      const nodes=p.nodes.map((n:unknown)=>keys(n,'id title created updated seen marks')&&marks(n.marks)?{...n,high:n.marks[n.marks.length-1].i}:null);
      const edges=p.edges.map((e:unknown)=>keys(e,'id parent child anchor shape basis method choice created candidate')?{...e,checkpoint:null,origin:e.method==='confirmed'?{parent:e.parent,anchor:e.anchor,basis:e.basis,shape:e.shape,candidate:e.candidate}:null}:null);
      return {...p,nodes,edges,scenes:[]};
    });
    return parseBook({version:2,revision:v.revision,plots:migrated});
  }
  // 2.6.1 이전의 좁은 동의를 전체 제목 변경 동의로 확대하지 않는다.
  const opts=v as (Partial<Book>&{syncNames?:unknown;syncDatePattern?:unknown})|null;
  if(opts&&(opts.syncAllTitles!==undefined||opts.syncNames!==undefined||opts.syncDatePattern!==undefined)){
    const {syncAllTitles,syncNames,syncDatePattern,...rest}=opts;
    if(rest.version!==2||syncAllTitles!==undefined&&syncAllTitles!==true||syncNames!==undefined&&syncNames!==true||
      syncDatePattern!==undefined&&(syncDatePattern!==true||syncNames!==true))return err('제목 동기화 설정을 확인할 수 없어요.');
    return {...parseBook(rest),...(syncAllTitles?{syncAllTitles:true as const}:{})};
  }
  if(keys(v,'version revision plots')&&v.version===2&&num(v.revision)&&Array.isArray(v.plots)&&v.plots.length<=100&&v.plots.every(plot)){
    const plots=v.plots; if(unique(plots.flatMap(p=>[p.id,...p.nodes.map(n=>n.id),...p.edges.map(e=>e.id),...p.scenes.map(s=>s.id)]))&&unique(plots.flatMap(p=>p.edges.flatMap(e=>[...new Set([e.candidate,e.origin?.candidate].filter((x):x is string=>!!x))]))))return {version:2,revision:v.revision,plots:plots.map(p=>({...p,nodes:p.nodes.map(n=>{const {managedTitle:_managed,approvedSyncTitle:_approved,...current}=n as Node&{managedTitle?:string;approvedSyncTitle?:string};return current;})}))};
  }
  return err('저장 형식을 읽을 수 없습니다. 기존 자료는 그대로 보존했습니다.');
}
const label=(s:string,n:number,allow=false)=>str(s.trim(),n,allow)?s.trim():err('입력한 이름 또는 선택 기록의 길이를 확인해 주세요.');
export function nextTitle(p:Plot){let i=1;while(p.nodes.some(n=>n.title==='분기 '+i))i++;return '분기 '+i;}
export type Op={kind:'bind-room';plot:string;node:string;roomKey:string;marks:Mark[]}|{kind:'sync-submitting';plot:string;node:string;old:string;next:string}|{kind:'sync-options';enabled:boolean}|{kind:'sync-verified';plot:string;node:string;name:string}|{kind:'first-save-state';plot:string;node:string;name:string;verified:boolean}|{kind:'observe-choice';plot:string;node:string;enabled:boolean}|{kind:'reserve';plot:string;node:string;plan:Reservation}|{kind:'undo-auto';plot:string;node:string;candidate:string}|{kind:'title-verified';plot:string;node:string;approved:string}|{kind:'root';roomKey?:string;titles?:TitleOptions;name:string;title:string;marks:Mark[]}|{kind:'branch';autoSlot?:string;titles?:TitleOptions;plot:string;parent:string;title:string;choice:string;marks:Mark[];binding?:Binding;checkpoint?:string}|{kind:'rename';titles?:TitleOptions;plot:string;node?:string;title:string;memo?:string;choice?:string}|{kind:'remove';plot:string;node?:string}|{kind:'learn';prior?:Mark[];roomKey?:string;plot:string;node:string;marks:Mark[];high?:number}|{kind:'scene';plot:string;node:string;title:string;memo:string;proof:Proof;witness:Mark[]}|{kind:'scene-edit';plot:string;id:string;title:string;memo:string}|{kind:'scene-drop';plot:string;id:string}|{kind:'relink';plot:string;child:string;checkpoint:string};
export function apply(old:Book,op:Op,at=Date.now()):Book{
  const b:Book=structuredClone(old),nodes=b.plots.flatMap(p=>p.nodes);
  const makeNode=(title:string,m:Mark[],roomKey?:string,branch?:{confirmed:boolean;roomKey?:string;short?:boolean}):Node=>{
    if(roomKey!==undefined&&!digest(roomKey))return err('현재 대화를 확인할 수 없어요.');
    if(!marks(m,roomKey?0:3))return err('대화를 구별할 안정적인 메시지가 3개 이상 필요합니다.');
    if(!(branch?branchDestination(b.plots,m,branch):rootRegistration(b.plots,m,roomKey)).allowed)return err('이미 등록된 이야기이거나 다른 이야기와 구별할 수 없습니다.');
    return {...(roomKey?{roomKey}:{}),id:crypto.randomUUID(),title:label(title,80),created:at,updated:at,seen:at,high:m.at(-1)?.i??0,marks:m};
  };
  if(op.kind==='sync-options'){
    if(op.enabled)b.syncAllTitles=true;else delete b.syncAllTitles;
  }else if(op.kind==='root'){const n=makeNode(op.title||'원본',op.marks,op.roomKey);assignTitles(n,op.titles);b.plots.push({id:crypto.randomUUID(),name:label(op.name||'새 이야기',80),created:at,updated:at,nodes:[n],edges:[],scenes:[]});}
  else{
    const p=b.plots.find(p=>p.id===op.plot);if(!p)return err('이야기 모음이 변경되었습니다.');
    if(op.kind==='bind-room'){
      const n=p.nodes.find(n=>n.id===op.node);
      if(!n||n.roomKey||!digest(op.roomKey)||nodes.some(x=>x.roomKey===op.roomKey)||locate(b.plots,op.marks).id!==n.id)return err('대화를 연결할 수 없어 기존 기록을 유지했어요.');
      n.roomKey=op.roomKey;
    }else if(op.kind==='sync-submitting'){
      const n=p.nodes.find(n=>n.id===op.node);if(!n||!b.syncAllTitles||n.syncSubmission)return err('이미 제출했거나 설정이 변경되었어요.');
      n.syncSubmission={old:op.old,next:op.next};
    }else if(op.kind==='sync-verified'){
      const n=p.nodes.find(n=>n.id===op.node);if(!n||!validTitles({hint:op.name}))return err('확인한 제목이 유효하지 않아요.');
      delete n.syncSubmission;
      n.firstSave={name:op.name,status:'verified'};n.titles={hint:op.name};n.updated=at;
    }else if(op.kind==='first-save-state'){
      const n=p.nodes.find(x=>x.id===op.node);if(!n||!validTitles({hint:op.name}))return err('저장 제목을 확인할 수 없어요.');
      if(op.verified&&n.syncSubmission?.next===op.name)delete n.syncSubmission;
      n.firstSave={name:op.name,status:op.verified?'verified':'submitted'};if(op.verified)n.titles=n.titles?.pending===op.name?{hint:op.name}:{...n.titles,hint:op.name};n.updated=at;
    }else if(op.kind==='observe-choice'){
      const n=p.nodes.find(n=>n.id===op.node);if(!n)return err('관찰할 이야기를 다시 선택해 주세요.');if(op.enabled)delete n.autoOff;else n.autoOff=true;
    }else if(op.kind==='reserve'){
      const n=p.nodes.find(n=>n.id===op.node);if(!n||!uid(op.plan.slot))return err('예약할 출발 이야기를 다시 확인해 주세요.');
      const others=(n.plans??[]).filter(v=>v.slot!==op.plan.slot);if(op.plan.name||op.plan.link)others.push({...op.plan});if(others.length)n.plans=others;else delete n.plans;
    }else if(op.kind==='undo-auto'){
      const edge=p.edges.find(e=>e.child===op.node&&e.candidate===op.candidate&&e.method==='auto'),n=p.nodes.find(n=>n.id===op.node);
      if(!edge||!n||n.updated!==n.created||edge.choice||edge.checkpoint||n.titles?.hint||n.plans?.length||p.scenes.some(s=>s.node===n.id)||p.edges.some(e=>e.parent===n.id||e.origin?.parent===n.id))return err('후속 기록이나 편집이 있어 실행 취소하지 않았어요. 관리에서 연결을 확인하세요.');
      const source=p.nodes.find(n=>n.id===edge.parent)!;source.undone=[...new Set([...(source.undone??[]),op.candidate])].slice(-64);
      p.edges=p.edges.filter(e=>e!==edge);p.nodes=p.nodes.filter(v=>v!==n);
    }else if(op.kind==='scene'){
      if(!p.nodes.some(n=>n.id===op.node)||!isProof(op.proof)||!marks(op.witness)||op.witness.length>6||locate(b.plots,op.witness).id!==op.node)return err('행 또는 대화를 확인할 수 없습니다.');
      const {index,idHash,textHash}=op.proof;
      p.scenes.push({id:crypto.randomUUID(),node:op.node,title:label(op.title,80),memo:label(op.memo,240,true),created:at,index,idHash,textHash,witness:op.witness});
    }else if(op.kind==='scene-edit'||op.kind==='scene-drop'){
      const s=p.scenes.find(s=>s.id===op.id);if(!s)return err('책갈피가 없습니다.');
      if(op.kind==='scene-edit'){s.title=label(op.title,80);s.memo=label(op.memo,240,true);}
      else{p.scenes=p.scenes.filter(x=>x!==s);for(const e of p.edges)if(e.checkpoint===s.id)e.checkpoint=null;}
    }else if(op.kind==='relink'){
      const s=p.scenes.find(x=>x.id===op.checkpoint),e=p.edges.find(x=>x.child===op.child);
      if(!s||!e||e.child===s.node||e.checkpoint===s.id)return err('시작 이야기, 자기 자신, 이미 연결한 이야기나 다른 이야기 모음은 연결할 수 없습니다.');
      for(let n:string|undefined=s.node;n;n=p.edges.find(x=>x.child===n)?.parent)if(n===op.child)return err('순환하는 연결은 저장할 수 없습니다.');
      delete e.past; // 수동 재연결은 기존 자동 Edge의 표시 근거를 승계하지 않는다.
      Object.assign(e,{parent:s.node,anchor:s.index,checkpoint:s.id,method:'manual',basis:'manual',shape:'unknown',candidate:null});
    }else if(op.kind==='branch'){
      if(!p.nodes.some(n=>n.id===op.parent))return err('출발 이야기를 다시 선택해 주세요.');
      const x=op.binding,cp=op.checkpoint?p.scenes.find(s=>s.id===op.checkpoint&&s.node===op.parent):null;
      if(op.checkpoint&&(!cp||x&&cp.index!==x.anchor))return err('출발 책갈피가 달라졌습니다.');
      if(x&&((x.sourceRoomKey!==undefined&&!digest(x.sourceRoomKey))||!num(x.sourceAt)||p.nodes.find(n=>n.id===op.parent)!.created>x.sourceAt||(x.sourceRoomKey?activeRoom(b.plots,x.source,x.sourceRoomKey).id:identify(nodes,x.source).id)!==op.parent||!(x.short===true&&op.autoSlot!==undefined?sameShortMarks(x.dest,op.marks):compareMarks(x.dest,op.marks)==='same')||b.plots.some(p=>p.edges.some(e=>e.candidate===x.id||e.origin?.candidate===x.id))))return err('후보가 달라졌거나 이미 등록되었습니다.');
      const parent=p.nodes.find(n=>n.id===op.parent)!,automatic=op.autoSlot!==undefined;
      if(automatic&&(!uid(op.autoSlot)||parent.autoOff||!x||!['middle','observed-tail'].includes(x.shape)||op.checkpoint||(x.sourceRoomKey?activeRoom(b.plots,x.source,x.sourceRoomKey).id:locate(b.plots,x.source).id)!==op.parent||parent.undone?.includes(x.id)))return err('자동 등록 근거가 만료되었거나 취소되었어요.');
      const plan=automatic?parent.plans?.find(s=>s.slot===op.autoSlot):undefined;
      // 이 완화는 자동 등록의 독립 목적지 검증을 통과한 명령에만 적용한다.
      const confirmed=automatic&&x?.confirmed===true,short=confirmed&&x.short===true;
      if(short&&(!digest(x.sourceRoomKey)||!digest(x.destRoomKey)||shortSourceNode(b.plots,x.source,x.sourceRoomKey)!==parent.id||
        !sameShortMarks(x.source,x.source)||!sameShortMarks(x.dest,x.dest)||!x.source.some(m=>m.i===x.anchor)||!x.dest.some(m=>m.i===x.anchor)))return err('짧은 분기 근거가 유효하지 않아요.');
      if(confirmed&&(!marks(x.source,short?1:3)||!marks(x.dest,short?1:3)||x.source.some(a=>x.dest.some(d=>d.h===a.h))||
        x.destRoomKey!==undefined&&(!digest(x.destRoomKey)||x.destRoomKey===x.sourceRoomKey)))return err('분기 목적지 근거가 유효하지 않아요.');
      const n=makeNode(automatic?plan?.name.trim()||nextTitle(p):op.title||nextTitle(p),op.marks,confirmed?x.destRoomKey:undefined,{confirmed,roomKey:x?.destRoomKey,short});
      assignTitles(n,automatic?(!b.syncAllTitles&&plan?.link&&n.title.length<=30?{pending:n.title}:undefined):op.titles);
      if(automatic&&x){parent.high=Math.max(parent.high,...x.source.map(r=>r.i));parent.marks=short?x.source:enrich(parent.marks,x.source);}
      if(plan){parent.plans=parent.plans!.filter(d=>d!==plan);if(!parent.plans.length)delete parent.plans;}
      p.nodes.push(n);p.edges.push({...(confirmed&&x?.sourceRoomKey&&x.destRoomKey&&validPast(x.past,x.anchor)?{past:x.past}:{}),id:crypto.randomUUID(),parent:op.parent,child:n.id,origin:x?{...(automatic?{automatic:true as const}:{}),parent:op.parent,anchor:x.anchor,basis:x.basis,shape:x.shape,candidate:x.id}:null,created:at,anchor:cp?.index??x?.anchor??null,checkpoint:cp?.id??null,shape:x?.shape??'unknown',basis:x?.basis??'manual',method:automatic?'auto':x?'confirmed':'manual',choice:label(op.choice,240,true),candidate:x?.id??null});
    }else if(op.kind==='title-verified'){
      const n=p.nodes.find(n=>n.id===op.node);
      if(!n||!n.titles?.pending||n.titles.pending!==op.approved)return err('승인한 제목이 변경됐어요.');
      assignTitles(n,{hint:op.approved});if(n.syncSubmission?.next===op.approved)delete n.syncSubmission;if(n.firstSave)n.firstSave={status:'verified',name:op.approved};n.updated=at;
    }else if(op.kind==='rename'){
      if(op.node){const n=p.nodes.find(n=>n.id===op.node);if(!n)return err('이야기가 없습니다.');n.title=label(op.title,80);assignTitles(n,op.titles);n.updated=at;const e=p.edges.find(e=>e.child===n.id);if(op.memo!==undefined){const memo=label(op.memo,240,true);if(e)e.choice=memo;else if(memo)n.memo=memo;else delete n.memo;}else if(e&&op.choice!==undefined)e.choice=label(op.choice,240,true);}
      else p.name=label(op.title,80);
    }else if(op.kind==='remove'){
      if(!op.node)b.plots=b.plots.filter(x=>x!==p);
      else{if(!p.edges.some(e=>e.child===op.node)||p.edges.some(e=>e.parent===op.node||e.origin?.parent===op.node))return err('시작 이야기 또는 자식이 있는 이야기는 단독 삭제할 수 없습니다.');p.nodes=p.nodes.filter(n=>n.id!==op.node);p.scenes=p.scenes.filter(s=>s.node!==op.node);p.edges=p.edges.filter(e=>e.child!==op.node);}
    }else{
      const n=p.nodes.find(n=>n.id===op.node);if(!n||op.roomKey!==undefined&&(!digest(op.roomKey)||op.roomKey!==n.roomKey)||activeRoom(b.plots,op.marks,op.roomKey).id!==n.id)return err('현재 대화를 확인할 수 없습니다.');
      if(op.prior){
        const next=op.roomKey&&verifiedRoomMarks(b.plots,n.id,op.roomKey,op.prior,op.marks);
        if(!next)return err('활성 대화의 근거가 달라 기존 기록을 유지했어요.');
        n.marks=next;
      }else n.marks=enrich(n.marks,op.marks);
      n.seen=at;n.high=Math.max(n.high,op.high??0,...op.marks.map(m=>m.i));
    }
    p.updated=at;
  }
  b.revision++;return parseBook(b);
}
