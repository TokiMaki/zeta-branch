import {inheritsAt,pairAt,type Past} from './branchPast';
import type {Edge,Plot} from './model';

type Item={key:string;lane:string;index:number|null;kind:'start'|'entry'|'fork'|'scene'|'tip';label:string;rank:number;alternatives?:number;projected?:boolean};
export type Vertex=Item&{x:number;y:number;tone:number};
const forkKey=(e:Edge,owner=e.parent)=>'fork:'+owner+':'+(e.anchor??('?:'+e.id));
const byIndex=(a:Item,b:Item)=>(a.index??-1)-(b.index??-1)||a.rank-b.rank;
const group=<T,>(items:T[],key:(t:T)=>string)=>{
  const map=new Map<string,T[]>();
  for(const t of items){const k=key(t);if(!map.has(k))map.set(k,[]);map.get(k)!.push(t);}
  return map;
};

/** 실제 Edge와 방은 그대로 두고 동일 말단 및 증명된 과거 재분기만 표시상 펼친다. */
function visualOwners(p:Plot,incoming:Map<string,Edge>,outgoing:Map<string,Edge[]>){
  const owners=new Map<string,string>(),heads=new Map<string,Edge>(),seen=new Map<string,string>(),conflicts=new Set<string>();
  const sceneHashes=new Map<string,Set<string>>();
  for(const s of p.scenes){
    const key=s.node+':'+s.index,set=sceneHashes.get(key)??new Set<string>();set.add(s.textHash);sceneHashes.set(key,set);
  }
  const eligible=(e:Edge)=>!e.past?.offset&&e.method==='auto'&&e.checkpoint===null&&e.shape==='observed-tail'&&e.anchor!==null&&
    e.origin?.automatic===true&&e.origin.parent===e.parent&&e.origin.anchor===e.anchor&&e.origin.shape===e.shape&&
    e.basis!=='manual'&&e.origin.basis===e.basis&&!!e.candidate&&e.origin.candidate===e.candidate;
  const queue=p.nodes.filter(n=>!incoming.has(n.id)).map(n=>n.id);
  for(let i=0;i<queue.length;i++)for(const e of outgoing.get(queue[i])??[]){
    queue.push(e.child);
    if(!eligible(e))continue;
    const prev=incoming.get(e.parent),head=(prev&&prev.anchor===e.anchor&&heads.get(prev.id))||e;
    heads.set(e.id,head);
    const key=forkKey(head);
    if(prev&&head!==e&&prev.past&&e.past&&!inheritsAt(prev.past,e.past,e.anchor!))conflicts.add(key);
    for(const id of [e.parent,e.child])for(const hash of sceneHashes.get(id+':'+e.anchor)??[]){
      if(seen.has(key)&&seen.get(key)!==hash||e.past&&pairAt(e.past,e.anchor!)?.[2]!==hash)conflicts.add(key);
      seen.set(key,hash);
    }
  }
  // 서로 다른 답변 지문은 반증이다. 방마다 달라지는 행 ID나 변동하는 high는 과거 장면의 증거가 아니다.
  for(const e of p.edges){const head=heads.get(e.id);owners.set(e.id,head&&!conflicts.has(forkKey(head))?head.parent:e.parent);}
  const proofs=new Map<string,{owner:string;signature:string}>(),bookmarks=group(p.scenes,s=>s.node);
  const intact=(e:Edge)=>e.method==='auto'&&e.checkpoint===null&&e.anchor!==null&&e.shape!=='unknown'&&
    e.origin?.automatic===true&&e.origin.parent===e.parent&&e.origin.anchor===e.anchor&&e.origin.shape===e.shape&&
    e.origin.basis===e.basis&&e.origin.candidate===e.candidate&&!!e.candidate&&!!e.past;
  const consistent=(node:string,window:Past,side:0|1,index:number)=>(bookmarks.get(node)??[]).every(s=>{
    const i=s.index-(side===1?(window.offset??0):0),r=pairAt(window,i);return i>index||!r||s.idHash===r[side]&&s.textHash===r[2];
  });
  for(const e of p.edges){
    if(!intact(e))continue;
    const i=e.anchor!;let cur=e,owner=e.parent,window=e.past!;
    if(!consistent(e.parent,window,0,i)||!consistent(e.child,window,1,i))continue;
    while(true){
      const prev=incoming.get(cur.parent);
      if(!prev||!intact(prev)||prev.anchor!<i||
        prev.anchor===i&&(!eligible(prev)||!eligible(cur)||heads.get(prev.id)!==heads.get(cur.id)||conflicts.has(forkKey(heads.get(prev.id)!)))||
        !inheritsAt(prev.past!,window,i)||
        !consistent(prev.parent,prev.past!,0,i)||!consistent(prev.child,prev.past!,1,i))break;
      owner=prev.parent;cur=prev;window=prev.past!;
    }
    const row=pairAt(window,i);
    proofs.set(e.id,{owner,signature:[row[0],row[2],row[3]].join(':')});
  }
  // 같은 번호에 다른 답변 또는 검증할 수 없는 기존 갈림길이 있으면 공유 위치로 합치지 않는다.
  const groups=group(p.edges,e=>forkKey(e,proofs.get(e.id)?.owner??owners.get(e.id)));
  for(const list of groups.values()){
    const moved=list.filter(e=>{const w=proofs.get(e.id);return w&&w.owner!==e.parent;});
    if(!moved.length)continue;
    const w=proofs.get(moved[0].id)!;
    if(!list.every(e=>{const v=proofs.get(e.id);return v?.owner===w.owner&&v.signature===w.signature;}))continue;
    for(const e of moved)owners.set(e.id,w.owner);
  }
  const junctions=new Map<string,string>();
  for(const [key,arr] of group(p.edges,e=>forkKey(e,owners.get(e.id)))) {
    const signatures=arr.map(e=>{const pr=proofs.get(e.id);
      if(pr?.owner===owners.get(e.id))return pr?.signature;
      if(owners.get(e.id)===e.parent&&e.past){const row=pairAt(e.past,e.anchor!);if(row)return [row[0],row[2],row[3]].join(':');}
      return undefined;});
    const ambiguous=new Set(signatures.filter(Boolean)).size>1;
    // 같은 실제 부모에서도 활성 답변이 바뀐 반증이 있으면 서로 다른 갈림길이다.
    arr.forEach(e=>junctions.set(e.id,ambiguous?key+':'+e.id:key));
  }
  return {owners,junctions};
}
export const STORY_CARD_WIDTH=108;
export const STORY_CARD_HEIGHT=42;
const PITCH=128;
const MARGIN=8;
type Line={a:Vertex;b:Vertex;historic:boolean};
type Fork={e:Edge;a:Vertex;b:Vertex};

function distance(a:Vertex,b:Vertex){
  if(a.kind==='fork')return b.kind==='tip'?66:44;
  if(a.kind==='entry')return b.kind==='tip'?22:24;
  if(a.kind==='start')return b.kind==='tip'?74:52;
  return b.kind==='tip'?52:36;
}

/** Expand the stored relations into a tree of decision events. Every decision
 * has a continuation (the original story's remaining events) AND the child
 * stories. Each owns a disjoint, contiguous horizontal slice. The center of
 * a unary path stays on the next event's axis; only a decision spreads it.
 * Child order is creation order, so adding a last sibling doesn't reorder
 * existing leaves. Old bookmarks before a child's entry remain on a dashed
 * prefix, not duplicated or merged into another story's records. */
export function storyPath(p:Plot,_available?:number){
  const incoming=new Map(p.edges.map(e=>[e.child,e])),outgoing=group(p.edges,e=>e.parent),scenes=group(p.scenes,s=>s.node);
  const {owners,junctions}=visualOwners(p,incoming,outgoing),visualOutgoing=group(p.edges,e=>owners.get(e.id)!);
  const vertices=new Map<string,Vertex>(),points=new Map<string,Vertex>(),first=new Map<string,Vertex>();
  const lines:Line[]=[],forks:Fork[]=[],next=new Map<string,Vertex[]>();
  // Colour is derived from the saved order, not the potentially changing position.
  const tones=new Map(p.nodes.map((n,i)=>[n.id,i%4]));
  for(const n of p.nodes){
    const e=incoming.get(n.id),lane=n.id,children=group(visualOutgoing.get(lane)??[],e=>junctions.get(e.id)!);
    const entry:Item={key:(e?'entry:':'start:')+lane,lane,index:e?.anchor??null,kind:e?'entry':'start',
      label:e?(e.anchor==null?'분기 · 시점 미확인':'분기 #'+e.anchor):'이야기 시작',rank:0};
    const items:Item[]=[entry,...(scenes.get(lane)??[]).map(s=>({key:s.id,lane,index:s.index,kind:'scene' as const,label:s.title,rank:2})),
      ...[...children].map(([key,list])=>({key,lane,index:list[0].anchor,kind:'fork' as const,alternatives:list.length+1,projected:list.some(e=>e.parent!==lane),
        label:list[0].anchor===null?'분기 시점 미확인':'이야기가 갈라진 위치 #'+list[0].anchor,rank:3}))];
    items.sort(byIndex);
    items.push({key:lane,lane,index:n.high,kind:'tip',label:n.title,rank:4});
    let previous:Vertex|undefined,entered=false;
    for(const item of items){
      const v:Vertex={...item,x:0,y:0,tone:tones.get(lane)!};vertices.set(v.key,v);
      if(previous){lines.push({a:previous,b:v,historic:!entered});next.set(previous.key,[v]);}
      else first.set(lane,v);
      if(item===entry)entered=true;
      if(v.kind==='tip')points.set(lane,v);
      previous=v;
    }
  }
  for(const e of p.edges){
    const a=vertices.get(junctions.get(e.id)!)!,b=first.get(e.child)!;
    forks.push({e,a,b});next.get(a.key)!.push(b);
  }
  // Iterative traversal also handles dense saved maps without recursive depth
  // proportional to the number of checkpoints.
  const roots=p.nodes.filter(n=>!incoming.has(n.id)).map(n=>first.get(n.id)!);
  const order:Vertex[]=[],stack=roots.slice().reverse();
  let leaves=0,height=0;
  for(const root of roots)root.y=32;
  while(stack.length){
    const v=stack.pop()!,children=next.get(v.key)??[];
    order.push(v);
    if(!children.length){v.x=MARGIN+PITCH*(leaves+++.5);height=Math.max(height,v.y+55);}
    for(let j=children.length-1;j>=0;j--){const child=children[j];child.y=v.y+distance(v,child);stack.push(child);}
  }
  for(let j=order.length-1;j>=0;j--){const v=order[j],children=next.get(v.key);
    if(children?.length)v.x=(children[0].x+children[children.length-1].x)/2;}
  return {vertices,points,lines,forks,first,width:MARGIN*2+Math.max(1,leaves)*PITCH,height:Math.max(92,height)};
}

/** Connected path from the first visible origin to the selected current tip.
 * If an inherited bookmark predates its entry, the displayed historical
 * prefix is kept dashed and the highlighted segment stops at its actual fork. */
export function currentRoute(_p:Plot,graph:ReturnType<typeof storyPath>,current:string|null){
  const ranges=new Map<string,[number,number]>(),edges=new Set<string>(),parents=new Map(graph.forks.map(f=>[f.e.child,f]));
  let id=current,end=id?graph.points.get(id)?.y:undefined;
  while(id&&end!==undefined&&!ranges.has(id)){
    const start=graph.first.get(id)!.y;
    ranges.set(id,[start,end]);
    const arm=parents.get(id);
    if(!arm)break;
    edges.add(arm.e.id);end=arm.a.y;id=arm.a.lane;
  }
  return {ranges,edges};
}

/** At one decision every outgoing arm uses the same bus height. Curves are
 * confined to the gap between that decision and the children's first row. */
export function branchCurve(a:Vertex,b:Vertex){
  const dx=b.x-a.x;
  if(!dx)return `M${a.x},${a.y}V${b.y}`;
  const bus=a.y+19,sign=Math.sign(dx),r=Math.min(9,Math.abs(dx)/2);
  return `M${a.x},${a.y} V${bus-r} Q${a.x},${bus} ${a.x+sign*r},${bus} H${b.x-sign*r} Q${b.x},${bus} ${b.x},${bus+r} V${b.y}`;
}
