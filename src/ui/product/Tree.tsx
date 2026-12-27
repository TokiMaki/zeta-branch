import {useEffect,useMemo,useRef,useState,type CSSProperties,type KeyboardEvent} from 'react';
import type {Plot} from '../../product/model';
import {branchCurve,currentRoute,storyPath} from '../../product/path';
export {storyPath as arrange} from '../../product/path';

type Camera={x:number;y:number;k:number};
const clamp=(n:number,min:number,max:number)=>Math.min(max,Math.max(min,n));
const tone=(n:number)=>({'--lane':['#ac96d1','#899bd0','#bc91bc','#86aaaa'][n]} as CSSProperties);
function activate(e:KeyboardEvent,action:()=>void){if(e.key==='Enter'||e.key===' '){e.preventDefault();action();}}

export function Tree({plot,current,selected,select}:{plot:Plot;current:string|null;selected:string|null;select:(s:string)=>void}){
  const svg=useRef<SVGSVGElement>(null),[{width,height},setSize]=useState({width:320,height:300});
  const layout=useMemo(()=>storyPath(plot,width),[plot,width]),route=useMemo(()=>currentRoute(plot,layout,current),[plot,layout,current]);
  const [cam,setCam]=useState<Camera>({x:0,y:0,k:1}),drag=useRef<{id:number;x:number;y:number;cam:Camera}|null>(null);
  const touched=useRef(false);
  useEffect(()=>{const el=svg.current;if(!el)return;
    const size=()=>{const r=el.getBoundingClientRect();if(r.width&&r.height)setSize({width:r.width,height:r.height});};
    size();if(typeof ResizeObserver==='undefined')return;const obs=new ResizeObserver(size);obs.observe(el);return ()=>obs.disconnect();},[]);
  const frame=(id:string|null,k:number)=>{
    const p=id?layout.points.get(id):undefined;
    return {k,x:p?clamp(12-(p.x-8)*k,Math.min(0,width-layout.width*k),0):0,
      y:p?clamp(height*.43-p.y*k,Math.min(0,height-layout.height*k),0):0};
  };
  const focus=(id:string|null)=>{if(id)setCam(c=>frame(id,c.k));};
  const fit=()=>{touched.current=true;const k=Math.min(1,width/layout.width,height/layout.height);
    setCam({x:(width-layout.width*k)/2,y:(height-layout.height*k)/2,k});};
  const previous=useRef({plot:plot.id,current});
  useEffect(()=>{
    const prev=previous.current;previous.current={plot:plot.id,current};
    if(prev.plot!==plot.id)touched.current=false;
    if(!touched.current)setCam(frame(current,1));
    else if(current!==prev.current&&plot.edges.some(e=>e.child===current&&e.method==='auto'))focus(current);
  },[plot.id,current,width,height]);
  const zoom=(ratio:number,point={x:width/2,y:height/2})=>{touched.current=true;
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
  },[width,height]);
  const counts=useMemo(()=>{const m=new Map<string,number>();for(const f of layout.forks)m.set(f.a.key,(m.get(f.a.key)??0)+1);return m;},[layout]);
  return <section className="tree" aria-label="이야기 분기 트리">
    <svg ref={svg} style={{'--tree-height':Math.max(72,layout.height)+'px'} as CSSProperties} viewBox={`0 0 ${width} ${height}`} aria-label="노드를 선택하거나 빈 공간을 끌어 탐색하세요"
      onPointerDown={e=>{if(e.button!==0||(e.target as Element).closest('[role=button]'))return;touched.current=true;drag.current={id:e.pointerId,x:e.clientX,y:e.clientY,cam};e.currentTarget.setPointerCapture?.(e.pointerId);}}
      onPointerMove={e=>{const d=drag.current;if(d?.id===e.pointerId)setCam({...d.cam,x:d.cam.x+e.clientX-d.x,y:d.cam.y+e.clientY-d.y});}}
      onPointerUp={()=>{drag.current=null;}} onPointerCancel={()=>{drag.current=null;}}>
      <g transform={`translate(${cam.x} ${cam.y}) scale(${cam.k})`}>
        {layout.lines.map(({a,b,historic})=>{const rng=route.ranges.get(a.lane),live=rng&&a.y>=rng[0]&&b.y<=rng[1];
          return <path key={a.key+'>'+b.key} style={tone(a.tone)} className={'segment'+(historic?' historic':'')+(live?' live':'')} d={`M${a.x},${a.y}V${b.y}`}/>;})}
        {[...layout.forks].sort((a,b)=>Number(route.edges.has(a.e.id))-Number(route.edges.has(b.e.id))).map(({e,a,b})=>
          <path key={e.id} style={tone(b.tone)} className={'route'+(route.edges.has(e.id)?' live':'')} d={branchCurve(a,b)}/>)}
        {[...layout.vertices.values()].filter(v=>v.kind==='start'||v.kind==='scene'||v.kind==='fork').map(v=>{
          const scene=v.kind==='scene',fork=v.kind==='fork',pick=()=>select(v.key),label=v.label+(scene?' · #'+v.index:'');
          const text=scene?v.label:fork?(v.index===null?'시점 미확인':'갈림길')+(counts.get(v.key)!>1?' · '+counts.get(v.key)+'갈래':''):'';
          return <g key={v.key} className={'story-point '+v.kind+(selected===v.key?' picked':'')} style={tone(v.tone)} transform={`translate(${v.x} ${v.y})`}
            role="button" tabIndex={0} aria-label={label} aria-pressed={selected===v.key} onClick={pick} onKeyDown={e=>activate(e,pick)}>
            <title>{label}</title><rect className="hit" x="-10" y="-12" width={v.kind==='start'?21:layout.width-v.x-2} height="24" rx="6"/>
            {scene?<path className="bookmark" d="M-4.5,-6 H4.5 V6 L0,3 L-4.5,6 Z"/>:fork?<path className="junction" d="M0,-4.6 4.6,0 0,4.6 -4.6,0 Z"/>:<><circle className="origin" r="6"/><circle className="origin-core" r="2"/></>}
            {text&&<foreignObject x="15" y="-11" width={layout.width-v.x-29} height="22"><div className="tree-caption">{text}</div></foreignObject>}
          </g>;})}
        {plot.nodes.map(n=>{const v=layout.points.get(n.id)!,live=n.id===current,pick=()=>select(n.id),w=layout.width-v.x-28;
          return <g key={n.id} role="button" tabIndex={0} aria-label={n.title+(live?' · 현재':'')} aria-pressed={n.id===selected}
            className={'node'+(live?' live':'')+(n.id===selected?' picked':'')} style={tone(v.tone)} transform={`translate(${v.x} ${v.y})`} onClick={pick} onKeyDown={e=>activate(e,pick)}>
            <title>{n.title} · 진행 #{n.high}</title>
            {!layout.vertices.has('start:'+n.id)&&<circle className="station" r={live?4.8:3.6}/>}
            <path className="stub" d="M7,0H14"/>
            <rect className="card" x="14" y="-18" width={w} height="36" rx="8"/>
            <foreignObject x="25" y="-17" width={w-22} height="34"><div className="story-label"><span>{n.title}</span>{live&&<b>현재</b>}</div></foreignObject>
          </g>;})}
      </g>
    </svg><div className="map-tools"><button aria-label="축소" onClick={()=>zoom(1/1.25)}>−</button><button aria-label="확대" onClick={()=>zoom(1.25)}>＋</button>
    <button disabled={!current} onClick={()=>{touched.current=true;focus(current);}}>현재 위치</button><button onClick={fit}>전체 맞춤</button></div>
  </section>;
}
