// @vitest-environment jsdom
import {act} from 'react';
import {createRoot} from 'react-dom/client';
import {expect,it,vi} from 'vitest';
import {branchCurve,currentRoute,storyPath,STORY_CARD_WIDTH as W,STORY_CARD_HEIGHT as H} from '../src/product/path';
import {Tree} from '../src/ui/product/Tree';
import {mapFixture,longName,tailFixture} from './fixtures/storyMap';

function sample(parents:number[],anchors:number[]=[]){
  const p=mapFixture(parents.length+1);
  p.edges=p.edges.map((e,i)=>({...e,parent:'n'+parents[i],anchor:anchors[i]??14}));
  return p;
}

it('노드·선마다 저장된 실체가 하나 있다: 단일 원본, 같은/다른 메시지 형제, 혼합 계보',()=>{
  for(const [parents,anchors,levels] of [
    [[],[],[0]],[[0,0,0],[14,14,14],[0,1,1,1]],[[0,0,0],[3,19,9],[0,1,1,1]],
    [[0,0,0,1,1,3,5],[3,12,27,3,8,7,1],[0,1,1,1,2,2,2,3]]
  ]){
    const p=sample(parents,anchors),g=storyPath(p);
    expect([...g.points.keys()]).toEqual(p.nodes.map(n=>n.id));
    expect(g.links.map(l=>l.edge)).toEqual(p.edges);
    expect(p.nodes.map(n=>g.points.get(n.id)!.depth)).toEqual(levels);
    g.links.forEach(({edge,parent,child})=>{
      expect(g.parents.get(edge.child)).toBe(edge);
      expect(parent).toBe(g.points.get(edge.parent));expect(child).toBe(g.points.get(edge.child));
      expect(child.depth).toBe(parent.depth+1);expect(child.y-parent.y).toBeGreaterThan(H);
    });
    for(const n of p.nodes){
      const kids=p.edges.filter(e=>e.parent===n.id).map(e=>g.points.get(e.child)!);
      if(!kids.length)continue;
      const xx=kids.map(k=>k.x);expect(xx).toEqual(xx.slice().sort((a,b)=>a-b));
      expect(new Set(xx).size).toBe(xx.length);expect(g.points.get(n.id)!.x).toBe((xx[0]+xx[xx.length-1])/2);
    }
  }
});

it('마지막 메시지 재분기는 매번 한 세대 아래이며 예전 메시지에서 분기해도 부모는 그대로다',()=>{
  const p=tailFixture(),g=storyPath(p),points=p.nodes.map(n=>g.points.get(n.id)!);
  expect(points.map(v=>v.depth)).toEqual([0,1,2,3,4]);expect(new Set(points.map(v=>v.x)).size).toBe(1);
  const changed=structuredClone(p);changed.edges[3].anchor=2;changed.edges[3].shape='middle';changed.edges[3].origin=null;
  expect([...storyPath(changed).points]).toEqual([...g.points]);expect(storyPath(changed).parents.get('n4')?.parent).toBe('n3');
});

it('경로는 현재 노드와 실제 조상만 포함하며, 읽기·이름 변경·메모·책갈피는 계보를 재정렬하지 않는다',()=>{
  const p=sample([0,0,0,1,1,3,5]),copy=structuredClone(p),g=storyPath(p);
  expect(currentRoute(g,'n7')).toEqual({nodes:new Set(['n7','n5','n1','n0']),edges:new Set(['e6','e4','e0'])});
  expect(currentRoute(g,null)).toEqual({nodes:new Set(),edges:new Set()});
  expect(p).toEqual(copy);
  p.nodes.reverse();p.nodes.forEach((n,i)=>{n.title=i?'같은 이름':'이름 바꾼 원본';n.high+=20;});
  p.scenes=[];p.edges.forEach((e,i)=>{e.choice='메모';e.anchor=99-i;});
  const renamed=storyPath(p);for(const [id,v] of g.points){const r=renamed.points.get(id)!;expect([r.x,r.y,r.depth]).toEqual([v.x,v.y,v.depth]);}
  const extra=sample([0,0,0,1,1,3,5,0]);const xs=storyPath(extra).points;
  expect(['n1','n2','n3','n8'].map(n=>xs.get(n)!.x)).toEqual(['n1','n2','n3','n8'].map(n=>xs.get(n)!.x).sort((a,b)=>a-b));
});

it('복합 트리에서 카드가 겹치지 않고 연결선의 모든 직선 구간이 무관한 카드를 통과하지 않는다',()=>{
  for(const p of [sample([0,0,0,1,1,3,5]),mapFixture(),tailFixture('ten'),tailFixture('mixed')]){
    const g=storyPath(p),pts=[...g.points];
    for(const [i,[id,a]] of pts.entries()){
      expect(a.x-W/2).toBeGreaterThanOrEqual(0);expect(a.x+W/2).toBeLessThanOrEqual(g.width);
      for(const [other,b] of pts.slice(i+1))expect(Math.abs(a.x-b.x)>=W||Math.abs(a.y-b.y)>=H,id+'/'+other).toBe(true);
    }
    for(const {edge,parent:a,child:b} of g.links){
      const top=a.y+H/2,bottom=b.y-H/2,mid=(top+bottom)/2;
      const expected=a.x===b.x?'M'+a.x+','+top+'V'+bottom:'M'+a.x+','+top+'V'+mid+'H'+b.x+'V'+bottom;
      expect(branchCurve(a,b)).toBe(expected);
      for(const [id,c] of pts){if(id===edge.parent||id===edge.child)continue;
        const left=c.x-W/2,right=c.x+W/2,lo=c.y-H/2,hi=c.y+H/2;
        const vCross=(x:number,l:number,h:number)=>x>left&&x<right&&l<hi&&h>lo;
        const cross=vCross(a.x,top,mid)||vCross(b.x,mid,bottom)||(mid>lo&&mid<hi&&Math.min(a.x,b.x)<right&&Math.max(a.x,b.x)>left);
        expect(cross,edge.id+' / '+id).toBe(false);
      }
    }
  }
});

it('product SVG: no ordinary-wheel cancellation; Ctrl zoom fixes cursor coordinates, selection does not navigate or pan',async()=>{
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);
  const host=document.createElement('div');document.body.append(host);const root=createRoot(host);
  let signalResize:(()=>void)|undefined;
  vi.stubGlobal('ResizeObserver',class {
    constructor(readonly update:()=>void){}
    observe(){signalResize=this.update;}
    disconnect(){}
  });
  const select=vi.fn(),bbox={left:23,top:37,width:400,height:300,right:423,bottom:337,x:23,y:37,toJSON(){}};
  const spy=vi.spyOn(SVGElement.prototype,'getBoundingClientRect').mockReturnValue(bbox);
  try{
    await act(async()=>root.render(<Tree plot={mapFixture()} current="n5" selected="n2" select={select}/>));
    const svg=host.querySelector('svg')!,g=svg.firstElementChild!;
    const camera=()=>g.getAttribute('transform')!.match(/-?\d+(?:\.\d+)?(?:e[+-]?\d+)?/gi)!.map(Number);
    expect(svg.querySelectorAll('.node')).toHaveLength(13);expect(svg.querySelector('.live.node title')?.textContent).toContain(longName);
    expect(svg.querySelector('.node.picked')?.getAttribute('aria-label')).toBe('모래의 문');
    expect(svg.querySelector('.bookmark-badge')).not.toBeNull();expect(svg.querySelector('.route.live')).not.toBeNull();
    const wheel=async(ctrlKey:boolean,deltaY:number)=>{const e=new WheelEvent('wheel',{ctrlKey,deltaY,clientX:103,clientY:137,bubbles:true,cancelable:true});
      await act(async()=>svg.dispatchEvent(e));return e;};
    const [x,y,k]=camera();expect(k).toBe(1);expect((await wheel(false,80)).defaultPrevented).toBe(false);expect(camera()).toEqual([x,y,k]);
    expect((await wheel(true,-80)).defaultPrevented).toBe(true);const [xx,yy,kk]=camera();expect(kk).toBeGreaterThan(k);
    expect((80-xx)/kk).toBeCloseTo((80-x)/k,8);expect((100-yy)/kk).toBeCloseTo((100-y)/k,8);
    const chosen=svg.querySelector('.node.picked')!;await act(async()=>chosen.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true})));
    expect(select).toHaveBeenCalledExactlyOnceWith('n2');expect(camera()).toEqual([xx,yy,kk]);
    const positions=()=>Array.from(svg.querySelectorAll('.node'),n=>n.getAttribute('transform'));
    const beforeResize=positions();bbox.height=610;bbox.width=470;
    await act(async()=>signalResize!());
    expect(svg.getAttribute('viewBox')).toBe('0 0 470 610');
    expect(camera()).toEqual([xx,yy,kk]);expect(positions()).toEqual(beforeResize);
    expect(svg.querySelector('.node.picked')?.getAttribute('aria-label')).toBe('모래의 문');
    const five=tailFixture();await act(async()=>root.render(<Tree plot={five} current="n4" selected="n2" select={select}/>));
    const beforeAppend=camera();await act(async()=>root.render(<Tree plot={tailFixture('ten')} current="n4" selected="n2" select={select}/>));
    expect(camera()).toEqual(beforeAppend);expect(svg.querySelector('.node.picked')?.getAttribute('aria-label')).toBe('분기 2');
    expect(svg.querySelectorAll('.node.live')).toHaveLength(1);expect(svg.querySelectorAll('.story-point')).toHaveLength(0);
    expect(svg.querySelectorAll('.route.live')).toHaveLength(4);
  }finally{await act(async()=>root.unmount());host.remove();spy.mockRestore();vi.unstubAllGlobals();}
});

it('전체 맞춤은 모든 카드의 사각형을 포함하고 큰 트리의 기본 시야는 읽을 수 있는 크기로 현재 카드를 보여 준다',async()=>{
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);
  const host=document.createElement('div');document.body.append(host);const root=createRoot(host);
  let w=300;const h=490,spy=vi.spyOn(SVGElement.prototype,'getBoundingClientRect').mockImplementation(()=>({x:0,y:0,left:0,top:0,width:w,height:h,right:w,bottom:h,toJSON(){}}));
  const coords=(n:Element)=>n.getAttribute('transform')!.match(/-?\d+(?:\.\d+)?(?:e[+-]?\d+)?/gi)!.map(Number);
  const box=(n:Element)=>{const [x,y,k]=coords(host.querySelector('svg>g')!),[nx,ny]=coords(n),r=n.querySelector('rect.card')!,hw=Number(r.getAttribute('width'))/2,hh=Number(r.getAttribute('height'))/2;return [x+k*(nx-hw),x+k*(nx+hw),y+k*(ny-hh),y+k*(ny+hh)];};
  const inside=(n:Element)=>{const [l,r,t,b]=box(n);expect(l).toBeGreaterThanOrEqual(-.01);expect(r).toBeLessThanOrEqual(w+.01);expect(t).toBeGreaterThanOrEqual(-.01);expect(b).toBeLessThanOrEqual(h+.01);};
  try{
    for(w of [298,376,470])for(const p of [mapFixture(1),mapFixture(3),tailFixture('mixed')]){
      const current=p.nodes[p.nodes.length-1].id;
      await act(async()=>root.render(<Tree key={w+':'+p.nodes.length} plot={p} current={current} selected={current} select={()=>{}}/>));
      const active=host.querySelector('.node.live')!;inside(active);
      expect(coords(host.querySelector('svg>g')!)[2]).toBeGreaterThanOrEqual(.82);
      await act(async()=>[...host.querySelectorAll('button')].find(b=>b.textContent==='전체 맞춤')!.click());
      host.querySelectorAll('.node').forEach(inside);
    }
  }finally{await act(async()=>root.unmount());host.remove();spy.mockRestore();vi.unstubAllGlobals();}
});
