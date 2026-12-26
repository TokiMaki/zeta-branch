import type {Plot} from './model';

type Item={key:string;lane:string;index:number|null;kind:'start'|'entry'|'fork'|'scene'|'tip';label:string;rank:number};
export type Vertex=Item&{x:number;y:number};
export function storyPath(p:Plot){
  const items:Item[]=[],roots=p.nodes.filter(n=>!p.edges.some(e=>e.child===n.id)), lanes:string[]=[];
  const visit=(id:string)=>{lanes.push(id);for(const e of p.edges.filter(e=>e.parent===id))visit(e.child);};
  roots.forEach(n=>visit(n.id));
  for(const n of p.nodes){
    const incoming=p.edges.find(e=>e.child===n.id);
    if(!incoming)items.push({key:'start:'+n.id,lane:n.id,index:null,kind:'start',label:'이야기 시작',rank:0});
    else items.push({key:'entry:'+n.id,lane:n.id,index:incoming.anchor,kind:'entry',label:incoming.anchor==null?'분기 · 시점 미확인':'분기 #'+incoming.anchor,rank:1});
    for(const s of p.scenes.filter(s=>s.node===n.id))items.push({key:s.id,lane:n.id,index:s.index,kind:'scene',label:s.title,rank:2});
    for(const e of p.edges.filter(e=>e.parent===n.id&&!e.checkpoint)){
      const key='fork:'+n.id+':'+(e.anchor??'?');if(!items.some(i=>i.key===key))items.push({key,lane:n.id,index:e.anchor,kind:'fork',label:e.anchor===null?'분기 시점 미확인':'분기점 #'+e.anchor,rank:3});
    }
    items.push({key:n.id,lane:n.id,index:n.high,kind:'tip',label:n.title,rank:4});
  }
  // 생성 부모는 좌우, 실제 관찰 인덱스는 상하에 배치한다. 앞 시점의 재분기도 그대로 표시된다.
  const groups=new Map<number,Map<string,Item[]>>();
  for(const item of items){
    const k=item.index??-1,g=groups.get(k)??new Map<string,Item[]>();const a=g.get(item.lane)??[];
    a.push(item);g.set(item.lane,a);groups.set(k,g);
  }
  const vertices=new Map<string,Vertex>();let row=0;
  for(const [,byLane] of [...groups].sort(([a],[b])=>a-b)){
    let levels=0;for(const group of byLane.values()){
      group.sort((a,b)=>a.rank-b.rank);levels=Math.max(levels,group.length);
      group.forEach((i,j)=>vertices.set(i.key,{...i,x:86+lanes.indexOf(i.lane)*174,y:44+(row+j)*72}));
    }row+=levels;
  }
  const lines=lanes.flatMap(lane=>{const vs=[...vertices.values()].filter(v=>v.lane===lane).sort((a,b)=>a.y-b.y);return vs.slice(1).map((v,i)=>({a:vs[i],b:v,historic:vs[i].y<(vertices.get('entry:'+lane)?.y??0)}));});
  const forks=p.edges.map(e=>({e,a:vertices.get(e.checkpoint??('fork:'+e.parent+':'+(e.anchor??'?')))!,
    b:vertices.get('entry:'+e.child)!}));
  const points=new Map(p.nodes.map(n=>[n.id,vertices.get(n.id)!]));
  return {vertices,points,lines,forks,width:lanes.length*174,height:Math.max(1,row)*72+15};
}
