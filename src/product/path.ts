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

/** A lane owns a strip of rows. Sibling subtrees reuse its horizontal space.
 * A shared branch bus stays to the left of every child's labels, including
 * older bookmarks on the child that predate its entry. No stored order changes. */
export function storyPath(p:Plot,available=320){
  const nodes=new Map(p.nodes.map(n=>[n.id,n])),incoming=new Map(p.edges.map(e=>[e.child,e]));
  const outgoing=group(p.edges,e=>e.parent),scenes=group(p.scenes,s=>s.node);
  const vertices=new Map<string,Vertex>(),points=new Map<string,Vertex>();
  const lines:{a:Vertex;b:Vertex;historic:boolean}[]=[];
  const step=available<350?18:available<450?21:24;
  let bottom=8,right=0;
  function walk(id:string,depth:number,sibling:number,tone:number){
    const n=nodes.get(id)!,edge=incoming.get(id),children=group(outgoing.get(id)??[],forkKey);
    const siblings=new Map((outgoing.get(id)??[]).map((e,i)=>[e.id,i]));
    const x=20+depth*step+(sibling%2)*3;
    const entry:Item={key:(edge?'entry:':'start:')+id,lane:id,index:edge?.anchor??null,kind:edge?'entry':'start',
      label:edge?(edge.anchor==null?'분기 · 시점 미확인':'분기 #'+edge.anchor):'이야기 시작',rank:0};
    const items:Item[]=[entry,...(scenes.get(id)??[]).map(s=>({key:s.id,lane:id,index:s.index,kind:'scene' as const,label:s.title,rank:2})),
      ...[...children].map(([key,list])=>({key,lane:id,index:list[0].anchor,kind:'fork' as const,
        label:list[0].anchor===null?'분기 시점 미확인':'이야기가 갈라진 위치 #'+list[0].anchor,rank:3}))];
    items.sort(byIndex);let last:Vertex|undefined,entered=false;
    for(const item of items){
      const head=item===entry,h=head?48:item.kind==='fork'?28:30;
      const v:Vertex={...item,x,y:bottom+h/2,tone};bottom+=h;
      vertices.set(v.key,v);
      if(last)lines.push({a:last,b:v,historic:!entered});
      last=v;
      if(head){
        entered=true;
        const tip:Vertex={...v,kind:'tip',key:id,index:n.high,label:n.title,rank:4};
        vertices.set(id,tip);points.set(id,tip);right=Math.max(right,x+152);
      }
      for(const branch of children.get(item.key)??[]){
        const ordinal=siblings.get(branch.id)!;
        walk(branch.child,depth+1,ordinal,(tone+1+ordinal)%4);
      }
    }
  }
  for(const n of p.nodes)if(!incoming.has(n.id))walk(n.id,0,0,0);
  const forks=p.edges.map(e=>({e,a:vertices.get(forkKey(e))!,b:vertices.get('entry:'+e.child)!}));
  return {vertices,points,lines,forks,width:Math.max(available,right+12),height:bottom+8};
}

/** Some stories branch from a scene *before* their own entry. Highlight only
 * the walked interval, not the remainder of every ancestor's timeline. */
export function currentRoute(p:Plot,graph:ReturnType<typeof storyPath>,current:string|null){
  const ranges=new Map<string,[number,number]>(),edges=new Set<string>(),parents=new Map(p.edges.map(e=>[e.child,e]));
  let id=current,end=id?graph.points.get(id)?.y:undefined;
  while(id&&end!==undefined&&!ranges.has(id)){
    const e=parents.get(id),start=graph.vertices.get((e?'entry:':'start:')+id)!.y;
    ranges.set(id,[Math.min(start,end),Math.max(start,end)]);
    if(!e)break;
    edges.add(e.id);end=graph.vertices.get(forkKey(e))!.y;id=e.parent;
  }
  return {ranges,edges};
}

export function branchCurve(a:Vertex,b:Vertex){
  const bus=a.x+8;
  return `M${a.x},${a.y} Q${bus},${a.y} ${bus},${a.y+8} V${b.y-8} Q${bus},${b.y} ${bus+8},${b.y} H${b.x}`;
}
