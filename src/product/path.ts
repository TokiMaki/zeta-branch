import type {Edge,Plot} from './model';

type Item={key:string;lane:string;index:number|null;kind:'start'|'entry'|'fork'|'scene'|'tip';label:string;rank:number};
export type Vertex=Item&{x:number;y:number;tone:number};
const forkKey=(e:Edge)=>'fork:'+e.parent+':'+(e.anchor??('?:'+e.id));
const byIndex=(a:Item,b:Item)=>(a.index??-1)-(b.index??-1)||a.rank-b.rank;
const group=<T,>(items:T[],key:(t:T)=>string)=>{
  const map=new Map<string,T[]>();
  for(const t of items){const k=key(t);if(!map.has(k))map.set(k,[]);map.get(k)!.push(t);}
  return map;
};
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
  const vertices=new Map<string,Vertex>(),points=new Map<string,Vertex>(),first=new Map<string,Vertex>();
  const lines:Line[]=[],forks:Fork[]=[],next=new Map<string,Vertex[]>();
  // Colour is derived from the saved order, not the potentially changing position.
  const tones=new Map(p.nodes.map((n,i)=>[n.id,i%4]));
  for(const n of p.nodes){
    const e=incoming.get(n.id),lane=n.id,children=group(outgoing.get(lane)??[],forkKey);
    const entry:Item={key:(e?'entry:':'start:')+lane,lane,index:e?.anchor??null,kind:e?'entry':'start',
      label:e?(e.anchor==null?'분기 · 시점 미확인':'분기 #'+e.anchor):'이야기 시작',rank:0};
    const items:Item[]=[entry,...(scenes.get(lane)??[]).map(s=>({key:s.id,lane,index:s.index,kind:'scene' as const,label:s.title,rank:2})),
      ...[...children].map(([key,list])=>({key,lane,index:list[0].anchor,kind:'fork' as const,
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
    const a=vertices.get(forkKey(e))!,b=first.get(e.child)!;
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
export function currentRoute(p:Plot,graph:ReturnType<typeof storyPath>,current:string|null){
  const ranges=new Map<string,[number,number]>(),edges=new Set<string>(),parents=new Map(p.edges.map(e=>[e.child,e]));
  let id=current,end=id?graph.points.get(id)?.y:undefined;
  while(id&&end!==undefined&&!ranges.has(id)){
    const start=graph.first.get(id)!.y;
    ranges.set(id,[start,end]);
    const e=parents.get(id);
    if(!e)break;
    edges.add(e.id);end=graph.vertices.get(forkKey(e))!.y;id=e.parent;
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
