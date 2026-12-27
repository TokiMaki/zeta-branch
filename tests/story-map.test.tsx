// @vitest-environment jsdom
import {act} from 'react';
import {createRoot} from 'react-dom/client';
import {expect,it,vi} from 'vitest';
import {branchCurve,currentRoute,storyPath,STORY_CARD_WIDTH,STORY_CARD_HEIGHT,type Vertex} from '../src/product/path';
import {Tree} from '../src/ui/product/Tree';
import {mapFixture,longName} from './fixtures/storyMap';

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
  try{
    for(const width of [298,376,470]){
      measuredWidth=width;
      const small=mapFixture(3);small.id='small'+width;small.scenes=[];
      await act(async()=>root.render(<Tree key={small.id} plot={small} current="n1" selected="n0" select={()=>{}}/>));
      const g=storyPath(small),[x,y,k]=camera();
      expect(k).toBeGreaterThanOrEqual(.70);expect(x).toBeCloseTo((width-k*g.width)/2);expect(y).toBeCloseTo((490-k*g.height)/2);
      const big=mapFixture(13);big.id='big'+width;
      await act(async()=>root.render(<Tree key={big.id} plot={big} current="n10" selected="n0" select={()=>{}}/>));
      const layout=storyPath(big),point=layout.points.get('n10')!,[bx,by,bk]=camera();
      expect(bk).toBe(1);expect(bx+point.x).toBeCloseTo(width/2);
      expect(by+point.y).toBeGreaterThan(0);expect(by+point.y).toBeLessThan(490);
      await act(async()=>[...host.querySelectorAll('button')].find(b=>b.textContent==='전체 맞춤')!.click());
      const [fx,fy,fk]=camera();expect(fk).toBeLessThan(.7);
      expect(fx).toBeGreaterThanOrEqual(-1e-6);expect(fy).toBeGreaterThanOrEqual(-1e-6);
      expect(fx+fk*layout.width).toBeLessThanOrEqual(width+1e-6);expect(fy+fk*layout.height).toBeLessThanOrEqual(490+1e-6);
    }
  }finally{await act(async()=>root.unmount());host.remove();spy.mockRestore();vi.unstubAllGlobals();}
});
