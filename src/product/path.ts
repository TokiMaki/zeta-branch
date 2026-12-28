import type {Edge,Plot} from './model';

export const STORY_CARD_WIDTH=136;
export const STORY_CARD_HEIGHT=56;
export const STORY_COLUMN_PITCH=160;
const LEVEL_PITCH=116, SIDE=12, TOP=46, BOTTOM=54;

type Point={x:number;y:number;depth:number;tone:number};

/** 저장 모델이 검증한 실제 부모·자식 트리만 배치한다. 메시지·책갈피·이름은 좌표의 입력이 아니다. */
export function storyPath(plot:Plot){
  const parents=new Map<string,Edge>(),children=new Map<string,string[]>();
  for(const edge of plot.edges){
    parents.set(edge.child,edge);
    const list=children.get(edge.parent);
    if(list)list.push(edge.child);else children.set(edge.parent,[edge.child]);
  }
  const points=new Map<string,Point>(plot.nodes.map((n,i)=>[n.id,{x:0,y:TOP,depth:0,tone:i%4}]));
  let leaves=0,maxDepth=0;
  // 각 하위 트리의 잎에 연속된 열을 배정한다. 같은 부모의 자식 순서는 저장된 Edge 순서 그대로다.
  function place(id:string,depth:number):number{
    const p=points.get(id)!,kids=children.get(id);
    p.depth=depth;p.y=TOP+depth*LEVEL_PITCH;maxDepth=Math.max(maxDepth,depth);
    if(kids?.length){
      const xs=kids.map(child=>place(child,depth+1));
      p.x=(xs[0]+xs[xs.length-1])/2;
    }else p.x=SIDE+STORY_COLUMN_PITCH*(leaves++ + .5);
    return p.x;
  }
  for(const n of plot.nodes)if(!parents.has(n.id))place(n.id,0);
  const links=plot.edges.map(edge=>({edge,parent:points.get(edge.parent)!,child:points.get(edge.child)!}));
  return {points,links,parents,width:SIDE*2+Math.max(1,leaves)*STORY_COLUMN_PITCH,height:TOP+maxDepth*LEVEL_PITCH+BOTTOM};
}

export function currentRoute(graph:ReturnType<typeof storyPath>,current:string|null){
  const nodes=new Set<string>(),edges=new Set<string>();
  let id=current;
  while(id&&graph.points.has(id)){
    nodes.add(id);
    const edge=graph.parents.get(id);
    if(!edge)break;
    edges.add(edge.id);id=edge.parent;
  }
  return {nodes,edges};
}

/** 같은 부모의 연결선은 중간 높이를 공유한다. 접점은 노드가 아니며 선택되지 않는다. */
export function branchCurve(a:{x:number;y:number},b:{x:number;y:number}){
  const top=a.y+STORY_CARD_HEIGHT/2,bottom=b.y-STORY_CARD_HEIGHT/2;
  const bus=(top+bottom)/2;
  return a.x===b.x?`M${a.x},${top}V${bottom}`:`M${a.x},${top}V${bus}H${b.x}V${bottom}`;
}
