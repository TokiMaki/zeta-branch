import {useEffect,useMemo,useRef,useState,type CSSProperties,type KeyboardEvent} from 'react';
import type {Plot} from '../../product/model';
import {branchCurve,currentRoute,storyPath,STORY_CARD_WIDTH,STORY_CARD_HEIGHT,STORY_COLUMN_PITCH} from '../../product/path';
export {storyPath as arrange} from '../../product/path';

type Camera={x:number;y:number;k:number};
export type TreeCameraMemory=Map<string,{cam:Camera;touched:boolean;rowScale?:number;columnScale?:number}>;
const clamp=(n:number,min:number,max:number)=>Math.min(max,Math.max(min,n));
const tone=(n:number)=>({'--lane':['#a58fc7','#869cdb','#be89b5','#85adaa'][n]} as CSSProperties);
function activate(e:KeyboardEvent,action:()=>void){if(e.key==='Enter'||e.key===' '){e.preventDefault();action();}}

export function Tree({plot,current,selected,select,cameraMemory,cameraKey}:{plot:Plot;current:string|null;selected:string|null;select:(s:string)=>void;cameraMemory?:TreeCameraMemory;cameraKey?:string}){
  const svg=useRef<SVGSVGElement>(null),[{width,height},setSize]=useState({width:320,height:300});
  const layout=useMemo(()=>storyPath(plot),[plot]),route=useMemo(()=>currentRoute(layout,current),[layout,current]);
  const bookmarks=useMemo(()=>{const counts=new Map<string,number>();for(const s of plot.scenes)counts.set(s.node,(counts.get(s.node)??0)+1);return counts;},[plot.scenes]);
  const cached=cameraKey?cameraMemory?.get(cameraKey):undefined;
  const [cam,setCam]=useState<Camera>(()=>cached?.cam??{x:0,y:0,k:1}),drag=useRef<{id:number;x:number;y:number;cam:Camera}|null>(null);
  const touched=useRef(cached?.touched??false);
  // 수동으로 움직인 후에는 창 크기가 바뀌어도 같은 세계 좌표와 선택을 유지한다.
  const lockedRows=useRef(cached?.touched?cached.rowScale:undefined),lockedCols=useRef(cached?.touched?cached.columnScale:undefined);
  const singleton=plot.nodes.length===1,compact=plot.nodes.length<=8;
  const columnScale=lockedCols.current??(compact?clamp((width-24)/Math.max(1,layout.width-24),.57,1):1);
  const rowScale=lockedRows.current??(singleton?1:clamp((height*.87-100)/Math.max(1,layout.height-100),1,1.65));
  const xy=(p:{x:number;y:number})=>({x:12+(p.x-12)*columnScale,y:46+(p.y-46)*rowScale});
  const worldWidth=24+(layout.width-24)*columnScale,worldHeight=100+(layout.height-100)*rowScale;
  const cardWidth=Math.min(STORY_CARD_WIDTH,STORY_COLUMN_PITCH*columnScale-12);
  const touch=()=>{touched.current=true;lockedRows.current=rowScale;lockedCols.current=columnScale;};
  useEffect(()=>{if(cameraKey)cameraMemory?.set(cameraKey,{cam,touched:touched.current,rowScale,columnScale});},[cameraKey,cameraMemory,cam,rowScale,columnScale]);
  useEffect(()=>{const el=svg.current;if(!el)return;
    const size=()=>{const r=el.getBoundingClientRect();if(r.width&&r.height)setSize(old=>old.width===r.width&&old.height===r.height?old:{width:r.width,height:r.height});};
    size();if(typeof ResizeObserver==='undefined')return;const obs=new ResizeObserver(size);obs.observe(el);return ()=>obs.disconnect();},[]);
  const fitted=Math.min(1.12,width/worldWidth,height/worldHeight);
  const centered=(k:number)=>({k,x:(width-worldWidth*k)/2,y:(height-worldHeight*k)/2});
  const frame=(id:string|null,k:number)=>{
    const p=id?layout.points.get(id):undefined,c=centered(k);if(!p)return c;
    const pos=xy(p);
    if(worldWidth*k>width)c.x=clamp(width/2-pos.x*k,width-worldWidth*k,0);
    if(worldHeight*k>height)c.y=clamp(height*.55-pos.y*k,height-worldHeight*k,0);
    return c;
  };
  const focus=(id:string|null)=>{if(id)setCam(c=>frame(id,c.k));};
  const fit=()=>{touch();setCam(centered(fitted));};
  const previous=useRef({plot:plot.id,current});
  useEffect(()=>{
    const prev=previous.current;previous.current={plot:plot.id,current};
    if(prev.plot!==plot.id){touched.current=false;lockedRows.current=undefined;lockedCols.current=undefined;}
    // 전체 맞춤은 명시적 요청에서만 글자를 아주 작게 줄인다.
    if(!touched.current)setCam(fitted>=.82?centered(fitted):frame(current,1));
    else if(current!==prev.current&&plot.edges.some(e=>e.child===current&&e.method==='auto'))focus(current);
  },[plot.id,current,width,height,layout.width,layout.height,rowScale,columnScale]);
  const zoom=(ratio:number,point={x:width/2,y:height/2})=>{touch();
    setCam(c=>{const k=clamp(c.k*ratio,.02,4);return {k,x:point.x-(point.x-c.x)*k/c.k,y:point.y-(point.y-c.y)*k/c.k};});};
  useEffect(()=>{
    const el=svg.current;if(!el)return;
    const wheel=(e:WheelEvent)=>{
      if(!e.ctrlKey||!e.cancelable)return;
      e.preventDefault();
      const r=el.getBoundingClientRect(),units=e.deltaMode===1?16:e.deltaMode===2?height:1;
      zoom(Math.exp(-clamp(e.deltaY*units,-240,240)*.005),{x:(e.clientX-r.left)*width/(r.width||width),y:(e.clientY-r.top)*height/(r.height||height)});
    };
    el.addEventListener('wheel',wheel,{passive:false});return ()=>el.removeEventListener('wheel',wheel);
  },[width,height,rowScale,columnScale]);
  const links=useMemo(()=>[...layout.links].sort((a,b)=>Number(route.edges.has(a.edge.id))-Number(route.edges.has(b.edge.id))),[layout,route]);
  return <section className="tree" data-density={singleton?'single':plot.nodes.length>6?'dense':'branched'} aria-label="이야기 분기 트리">
    <svg ref={svg} viewBox={`0 0 ${width} ${height}`} aria-label="노드를 선택하거나 빈 공간을 끌어 탐색하세요"
      onPointerDown={e=>{if(e.button!==0||(e.target as Element).closest('[role=button]'))return;touch();drag.current={id:e.pointerId,x:e.clientX,y:e.clientY,cam};e.currentTarget.setPointerCapture?.(e.pointerId);}}
      onPointerMove={e=>{const d=drag.current;if(d?.id===e.pointerId)setCam({...d.cam,x:d.cam.x+e.clientX-d.x,y:d.cam.y+e.clientY-d.y});}}
      onPointerUp={()=>{drag.current=null;}} onPointerCancel={()=>{drag.current=null;}}>
      <g transform={`translate(${cam.x} ${cam.y}) scale(${cam.k})`}>
        {links.map(({edge,parent,child})=><path key={edge.id} aria-hidden="true" data-edge-id={edge.id} style={tone(child.tone)} className={'route'+(route.edges.has(edge.id)?' live':'')} d={branchCurve(xy(parent),xy(child))}/>)}
        {plot.nodes.map(n=>{const v=layout.points.get(n.id)!,pos=xy(v),live=n.id===current,pick=()=>select(n.id),w=cardWidth,h=STORY_CARD_HEIGHT,count=bookmarks.get(n.id)??0;
          return <g key={n.id} role="button" tabIndex={0} aria-label={n.title+(live?' · 현재':'')} aria-pressed={n.id===selected}
            className={'node'+(live?' live':route.nodes.has(n.id)?' ancestor':'')+(n.id===selected?' picked':'')} style={tone(v.tone)} transform={`translate(${pos.x} ${pos.y})`} onClick={pick} onKeyDown={e=>activate(e,pick)}>
            <title>{n.title}{count>0?' · 책갈피 '+count+'개':''}</title>
            <rect className="card" x={-w/2} y={-h/2} width={w} height={h} rx="10"/>
            <foreignObject x={-w/2+6} y={-h/2+4} width={w-12} height={h-8}><div className="story-label"><span>{n.title}</span></div></foreignObject>
            {live&&<g aria-hidden="true" transform={`translate(${-w/2+5} ${-h/2-3})`}><text className="current-label">● 현재</text></g>}
            {count>0&&<g className="bookmark-badge" aria-hidden="true" transform={`translate(${w/2-3} ${h/2-1})`}><rect x="-21" y="-7" width="23" height="13" rx="4"/><path d="M-18 -4h5v7l-2.5-1.8L-18 3z"/><text x="-7" y="2.5" textAnchor="middle">{count>9?'9+':count}</text></g>}
          </g>;})}
      </g>
    </svg><div className="map-tools"><button aria-label="축소" onClick={()=>zoom(1/1.25)}>−</button><button aria-label="확대" onClick={()=>zoom(1.25)}>＋</button>
    <button disabled={!current} onClick={()=>{touch();focus(current);}}>현재 위치</button><button onClick={fit}>전체 맞춤</button></div>
  </section>;
}
