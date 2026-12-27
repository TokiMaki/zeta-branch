// @vitest-environment jsdom
import {act} from 'react';
import {createRoot} from 'react-dom/client';
import {expect,it,vi} from 'vitest';
import {branchCurve,currentRoute,storyPath} from '../src/product/path';
import {Tree} from '../src/ui/product/Tree';
import {mapFixture,longName} from './fixtures/storyMap';

for(const width of [320,400,500]){
  it(width+'px: graph/labels fit; no connector enters a story card or a bookmark label',()=>{
    for(const size of [1,3,13]){
      const p=mapFixture(size),g=storyPath(p,width),pts=[...g.points.values()];
      expect(g.width).toBe(width);
      const boxes=[...g.vertices.values()].filter(v=>['tip','scene','fork'].includes(v.kind)).map(v=>({
        left:v.x+14,right:g.width-14,top:v.y-(v.kind==='tip'?18:11),bottom:v.y+(v.kind==='tip'?18:11)}));
      for(const [i,box] of boxes.entries()){
        expect(box.right-box.left).toBeGreaterThanOrEqual(140);
        for(const other of boxes.slice(i+1))expect(box.bottom<=other.top||other.bottom<=box.top).toBe(true);
      }
      for(const f of g.forks){
        const {a,b}=f;expect(branchCurve(a,b)).toContain('V'+(b.y-8));
        // Both rounded bends lie in the 8px squares at the ends of this bus.
        for(const box of boxes){
          for(const [x0,x1,y0,y1] of [[a.x,a.x+8,a.y,a.y+8],[a.x+8,a.x+8,a.y+8,b.y-8],[a.x+8,b.x,b.y-8,b.y]])
            expect(x1<=box.left||x0>=box.right||y1<=box.top||y0>=box.bottom).toBe(true);
        }
      }
      for(const {a,b} of g.lines)for(const box of boxes)expect(a.x<=box.left||a.x>=box.right||a.y>=box.bottom||b.y<=box.top).toBe(true);
      expect(pts).toHaveLength(size);
    }
  });
}

it('known same-position siblings share a junction; unverified positions stay independent; old lanes do not jitter',()=>{
  const p=mapFixture(),g=storyPath(p);expect(g.forks[0].a).toBe(g.forks[1].a);
  const r=currentRoute(p,g,'n6');expect([...r.edges].sort()).toEqual(['e0','e3','e4','e5']);expect(r.ranges.get('n0')![1]).toBe(g.forks[0].a.y);
  const copy=structuredClone(p);copy.edges[1].anchor=null;copy.edges[2].anchor=null;
  const unknown=storyPath(copy);expect(unknown.forks[1].a.key).not.toBe(unknown.forks[2].a.key);
  const extended=structuredClone(p);extended.nodes.push({...p.nodes[0],id:'added'});extended.edges.push({...p.edges[0],id:'added-edge',child:'added'});
  const next=storyPath(extended);for(const [id,v] of g.vertices){expect(next.vertices.get(id)?.x).toBe(v.x);expect(next.vertices.get(id)?.tone).toBe(v.tone);}
  expect(next.points.get('n1')!.y).toBe(g.points.get('n1')!.y);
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
