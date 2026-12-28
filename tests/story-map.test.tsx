// @vitest-environment jsdom
import {act} from 'react';
import {createRoot} from 'react-dom/client';
import {expect,it,vi} from 'vitest';
import {branchCurve,currentRoute,storyPath,STORY_CARD_WIDTH,STORY_CARD_HEIGHT,type Vertex} from '../src/product/path';
import {Tree} from '../src/ui/product/Tree';
import {mapFixture,longName,tailFixture} from './fixtures/storyMap';

// Conservative enclosures of the rounded connector's straight portions and
// bends; they encompass the actual curves without raster approximations.
function parts(a:Vertex,b:Vertex){
  const box=(x:number,y:number,xx:number,yy:number)=>({l:Math.min(x,xx),r:Math.max(x,xx),t:Math.min(y,yy),b:Math.max(y,yy)});
  const dx=b.x-a.x;if(!dx)return [box(a.x,a.y,b.x,b.y)];
  const bus=a.y+19,r=Math.min(9,Math.abs(dx)/2),sgn=Math.sign(dx);
  return [box(a.x,a.y,a.x,bus-r),box(a.x,bus-r,a.x+sgn*r,bus),
    box(a.x+sgn*r,bus,b.x-sgn*r,bus),box(b.x-sgn*r,bus,b.x,bus+r),box(b.x,bus+r,b.x,b.y)];
}
const overlaps=(a:{l:number;r:number;t:number;b:number},b:{l:number;r:number;t:number;b:number})=>
  a.l<b.r&&b.l<a.r&&a.t<b.b&&b.t<a.b;

for(const width of [320,400,500]){
  it(width+'px: terminal lanes, shared fan, chronology and disjoint subtree intervals',()=>{
    for(const size of [1,3,4,7,9,13]){
      const p=mapFixture(size),g=storyPath(p,width),pts=[...g.points.values()];
      // World coordinates are independent of panel width; viewport zoom
      // determines what is seen. No reversion to a row/list layout.
      expect(g.width).toBe(16+128*size);
      expect(new Set(pts.map(v=>v.x)).size).toBe(size);
      const boxes=[...g.vertices.values()].filter(v=>v.kind!=='entry').map(v=>{
        const w=v.kind==='tip'?STORY_CARD_WIDTH/2:10,h=v.kind==='tip'?STORY_CARD_HEIGHT/2:10;
        return {key:v.key,l:v.x-w,r:v.x+w,t:v.y-h,b:v.y+h};
      });
      for(const [i,box] of boxes.entries()){
        expect(box.l).toBeGreaterThanOrEqual(0);expect(box.r).toBeLessThanOrEqual(g.width);
        for(const other of boxes.slice(i+1))expect(overlaps(box,other),box.key+'/'+other.key).toBe(false);
      }
      const connectors=[...g.lines,...g.forks];
      for(const {a,b} of connectors){
        expect(b.y).toBeGreaterThan(a.y);
        for(const box of boxes)if(box.key!==a.key&&box.key!==b.key)
          for(const part of parts(a,b))expect(overlaps(part,box),a.key+'>'+b.key+' intersects '+box.key).toBe(false);
        if(a.x!==b.x)expect(branchCurve(a,b)).toContain(' Q');
      }
      // Independently verify that every decision's centre lies between its
      // continuation and derived paths, and no other subtree occupies either.
      const bySource=new Map<string,Vertex[]>();
      for(const {a,b} of connectors)bySource.set(a.key,[...(bySource.get(a.key)??[]),b]);
      for(const [key,children] of bySource){
        if(children.length<2)continue;
        const fork=g.vertices.get(key)!;expect(fork.kind).toBe('fork');expect(children.some(c=>c.lane===fork.lane)).toBe(true);
        expect(fork.x).toBeGreaterThan(Math.min(...children.map(c=>c.x)));expect(fork.x).toBeLessThan(Math.max(...children.map(c=>c.x)));
        const span=(v:Vertex):number[]=>{const ch=bySource.get(v.key);return ch?ch.flatMap(span):[v.x];};
        const spans=children.map(span).map(xs=>[Math.min(...xs),Math.max(...xs)] as const).sort((a,b)=>a[0]-b[0]);
        for(const [i,s] of spans.entries())if(i)expect(s[0]-spans[i-1][1]).toBeGreaterThanOrEqual(128);
      }
      expect(pts).toHaveLength(size);
    }
  });
}

it('known same-position siblings share a junction; earlier anchors and original continuation stay ordered; existing leaf placements remain stable on appended sibling',()=>{
  const p=mapFixture(),g=storyPath(p);expect(g.forks[0].a).toBe(g.forks[1].a);expect(g.forks[1].a).toBe(g.forks[2].a);
  expect(g.vertices.get('fork:n0:5')!.y).toBeLessThan(g.vertices.get('fork:n0:22')!.y);
  expect(g.vertices.get('fork:n0:22')!.y).toBeLessThan(g.points.get('n0')!.y);
  const r=currentRoute(p,g,'n6');expect([...r.edges].sort()).toEqual(['e0','e3','e4','e5']);
  expect(r.ranges.get('n0')![1]).toBe(g.forks[0].a.y);expect(r.ranges.get('n6')![1]).toBe(g.points.get('n6')!.y);
  for(const e of g.forks.filter(f=>r.edges.has(f.e.id))){
    expect(r.ranges.get(e.a.lane)![1]).toBe(e.a.y);expect(r.ranges.get(e.b.lane)![0]).toBe(e.b.y);
  }
  const copy=structuredClone(p);copy.edges[1].anchor=null;copy.edges[2].anchor=null;
  const unknown=storyPath(copy);expect(unknown.forks[1].a.key).not.toBe(unknown.forks[2].a.key);
  const extended=structuredClone(p);extended.nodes.push({...p.nodes[0],id:'added'});extended.edges.push({...p.edges[0],id:'added-edge',child:'added'});
  const next=storyPath(extended);for(const [id,v] of g.points){expect(next.points.get(id)?.x).toBe(v.x);expect(next.points.get(id)?.y).toBe(v.y);expect(next.points.get(id)?.tone).toBe(v.tone);}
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
    const camera=()=>g.getAttribute('transform')!.match(/-?\d+(?:\.\d+)?/g)!.map(Number);
    expect(svg.querySelectorAll('.node')).toHaveLength(13);expect(svg.querySelector('.live.node title')?.textContent).toContain(longName);
    expect(svg.querySelector('.node.picked')?.getAttribute('aria-label')).toBe('모래의 문');
    expect(svg.querySelector('.story-point.scene .bookmark')).not.toBeNull();expect(svg.querySelector('.route.live')).not.toBeNull();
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
    expect(svg.querySelectorAll('.node.live')).toHaveLength(1);expect(svg.querySelectorAll('.story-point.fork.on-route')).toHaveLength(1);
    expect(svg.querySelectorAll('.route.live')).toHaveLength(1);
  }finally{await act(async()=>root.unmount());host.remove();spy.mockRestore();vi.unstubAllGlobals();}
});


it('small maps center at readable scale; complex maps center the current endpoint at 100% and explicit fit bounds the entire graph',async()=>{
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);
  const host=document.createElement('div');document.body.append(host);const root=createRoot(host);
  let measuredWidth=298;
  const spy=vi.spyOn(SVGElement.prototype,'getBoundingClientRect').mockImplementation(()=>({
    x:0,y:0,left:0,top:0,width:measuredWidth,height:490,right:measuredWidth,bottom:490,toJSON(){}
  }));
  const camera=()=>host.querySelector('svg>g')!.getAttribute('transform')!.match(/-?\d+(?:\.\d+)?/g)!.map(Number);
  const nodeY=(el:Element)=>Number(el.getAttribute('transform')!.match(/translate\([^ ]+ ([^)]+)\)/)![1]);
  const renderedHeight=()=>Math.max(...Array.from(host.querySelectorAll('.node'),nodeY))+55;
  try{
    for(const width of [298,376,470]){
      measuredWidth=width;
      for(const count of [3,5]){
      const small=mapFixture(count);small.id='small'+width+count;small.scenes=[];
      await act(async()=>root.render(<Tree key={small.id} plot={small} current="n1" selected="n0" select={()=>{}}/>));
      const g=storyPath(small),[x,y,k]=camera();
      expect(k).toBeGreaterThanOrEqual(.70);const cards=Array.from(host.querySelectorAll('.node')).map(n=>{
        const left=Number(n.getAttribute('transform')!.match(/translate\(([^ ]+)/)![1]);
        const half=Number(n.querySelector('rect')!.getAttribute('width'))/2;return [x+k*(left-half),x+k*(left+half)];
      });
      const left=Math.min(...cards.map(c=>c[0])),right=Math.max(...cards.map(c=>c[1]));
      expect(left).toBeGreaterThanOrEqual(0);expect(right).toBeLessThanOrEqual(width);
      expect(left).toBeCloseTo(width-right);
      // More gap between events in this tall viewport, with cards still their native size.
      expect(renderedHeight()).toBeGreaterThan(g.height);expect(y).toBeCloseTo((490-k*renderedHeight())/2);
      expect(host.querySelector('.node rect')?.getAttribute('height')).toBe(String(STORY_CARD_HEIGHT));
      }
      const big=mapFixture(13);big.id='big'+width;
      await act(async()=>root.render(<Tree key={big.id} plot={big} current="n10" selected="n0" select={()=>{}}/>));
      const layout=storyPath(big),point=layout.points.get('n10')!,[bx,by,bk]=camera();
      expect(bk).toBe(1);expect(bx).toBeCloseTo(Math.max(width-layout.width,Math.min(0,width/2-point.x)));
      const activeY=nodeY(host.querySelector('.node.live')!);expect(by+activeY).toBeGreaterThan(0);expect(by+activeY).toBeLessThan(490);
      await act(async()=>[...host.querySelectorAll('button')].find(b=>b.textContent==='전체 맞춤')!.click());
      const [fx,fy,fk]=camera();expect(fk).toBeLessThan(.7);
      expect(fx).toBeGreaterThanOrEqual(-1e-6);expect(fy).toBeGreaterThanOrEqual(-1e-6);
      expect(fx+fk*layout.width).toBeLessThanOrEqual(width+1e-6);expect(fy+fk*renderedHeight()).toBeLessThanOrEqual(490+1e-6);
    }
  }finally{await act(async()=>root.unmount());host.remove();spy.mockRestore();vi.unstubAllGlobals();}
});

it('저장된 자동 말단 계보는 한 갈림길이고 이동·현재 경로와 후속 사건은 실제 이야기에 남는다',()=>{
  const p=tailFixture(),original=structuredClone(p),g=storyPath(p);
  const forkKeys=(graph:typeof g)=>[...graph.vertices.values()].filter(v=>v.kind==='fork').map(v=>v.key).sort();
  expect(forkKeys(g)).toEqual(['fork:n0:14']);expect(g.points.size).toBe(5);
  expect(g.forks).toHaveLength(4);expect(g.vertices.get('fork:n0:14')?.alternatives).toBe(5);
  expect(new Set([...g.points.values()].map(v=>v.y)).size).toBe(1);
  const r=currentRoute(p,g,'n3');expect([...r.edges]).toEqual(['e2']);expect([...r.ranges.keys()]).toEqual(['n3','n0']);
  expect(r.ranges.get('n0')?.[1]).toBe(g.vertices.get('fork:n0:14')?.y);expect(p).toEqual(original);
  p.nodes.forEach((n,i)=>n.high=200+i);p.edges.reverse();expect(forkKeys(storyPath(p))).toEqual(forkKeys(g));
  const q=tailFixture('nested'),before=structuredClone(q),nested=storyPath(q);
  expect(forkKeys(nested)).toEqual(['fork:n0:14','fork:n2:20']);
  expect(nested.points.get('n5')?.y).toBe(nested.points.get('n2')?.y);expect(nested.points.get('n6')?.y).toBe(nested.points.get('n2')?.y);
  expect([...currentRoute(q,nested,'n6').edges]).toEqual(['e5','e1']);expect(q).toEqual(before);
  // 옆 이야기에서도 #20으로 나눴지만 진입한 선택은 다르다.
  q.edges[5]={...q.edges[5],parent:'n1',origin:{...q.edges[5].origin!,parent:'n1'}};
  expect(forkKeys(storyPath(q))).toEqual(['fork:n0:14','fork:n1:20','fork:n2:20']);
  const old=mapFixture(4);old.edges.forEach((e,i)=>{e.anchor=[14,20,35][i];});
  expect(forkKeys(storyPath(old))).toEqual(['fork:n0:14','fork:n0:20','fork:n0:35']);
  const big=tailFixture('ten'),many=storyPath(big);
  expect(forkKeys(many)).toEqual(forkKeys(g));expect(many.height).toBe(g.height);
  for(const [id,v] of g.points)expect(many.points.get(id)).toMatchObject({x:v.x,y:v.y,tone:v.tone});
});
it('수동 변경/근거 누락/중간·미확인/실제 답변 반증이 있으면 연속 번호를 통합하지 않는다',()=>{
  const breaks=[{method:'manual'},{method:'confirmed'},{origin:null},{shape:'unknown'},{anchor:null},{shape:'middle'},{candidate:'other'},{checkpoint:'manual-scene'}] as const;
  for(const change of breaks){
    const p=tailFixture();Object.assign(p.edges[1],change);
    const g=storyPath(p);expect(g.forks[1].a).not.toBe(g.forks[0].a);expect(g.forks[2].a).not.toBe(g.forks[1].a);
  }
  const p=tailFixture();
  p.edges[1].origin={...p.edges[1].origin!,parent:'n3'};expect(storyPath(p).forks[1].a.lane).toBe('n1');
  const q=tailFixture(),sample=tailFixture('mixed').scenes[0];
  q.scenes=['n0','n3'].map((node,i)=>({...sample,node,id:'s'+i,index:14,textHash:(i?'c':'b').repeat(64)}));
  const g=storyPath(q);expect(new Set(g.forks.map(f=>f.a.key)).size).toBe(4);
  expect(g.vertices.get('s1')?.lane).toBe('n3');
  q.scenes[1].textHash=q.scenes[0].textHash;expect(new Set(storyPath(q).forks.map(f=>f.a.key)).size).toBe(1);
  // 같은 말단이라도 새 기록에 실제 답변 변경 근거가 있으면 합쳐선 안 된다.
  const newer=tailFixture(),h=(n:number)=>n.toString(16).padStart(64,'0');
  newer.edges.forEach((e,k)=>{e.past={start:12,rows:[12,13,14].map(i=>[h(k*100+i),h((k+1)*100+i),h(10000+i),4,0,false])};});
  expect(new Set(storyPath(newer).forks.map(f=>f.a.key)).size).toBe(1);
  newer.scenes=[{...sample,node:'n2',index:14,idHash:h(214),textHash:h(88887)}];
  expect(storyPath(newer).forks[1].a.key).not.toBe(storyPath(newer).forks[0].a.key);
  newer.scenes=[];
  newer.edges[1].past!.rows[2][2]=h(88888);
  expect(storyPath(newer).forks[1].a.key).not.toBe(storyPath(newer).forks[0].a.key);
  const sibling=newer.edges[1];sibling.parent=sibling.origin!.parent=newer.edges[0].parent;
  sibling.past!.rows.forEach((r,i)=>{r[0]=newer.edges[0].past!.rows[i][0];});
  expect(storyPath(newer).forks[1].a.key).not.toBe(storyPath(newer).forks[0].a.key);
});
