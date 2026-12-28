import {useEffect,useMemo,useRef,useState,type CSSProperties,type KeyboardEvent} from 'react';
import type {Plot} from '../../product/model';
import {branchCurve,currentRoute,storyPath,STORY_CARD_WIDTH,STORY_CARD_HEIGHT} from '../../product/path';
export {storyPath as arrange} from '../../product/path';

type Camera={x:number;y:number;k:number};
export type TreeCameraMemory=Map<string,{cam:Camera;touched:boolean}>;
const clamp=(n:number,min:number,max:number)=>Math.min(max,Math.max(min,n));
const tone=(n:number)=>({'--lane':['#a58fc7','#869cdb','#be89b5','#85adaa'][n]} as CSSProperties);
function activate(e:KeyboardEvent,action:()=>void){if(e.key==='Enter'||e.key===' '){e.preventDefault();action();}}

export function Tree({plot,current,selected,select,cameraMemory,cameraKey}:{plot:Plot;current:string|null;selected:string|null;select:(s:string)=>void;cameraMemory?:TreeCameraMemory;cameraKey?:string}){
  const svg=useRef<SVGSVGElement>(null),[{width,height},setSize]=useState({width:320,height:300});
  const layout=useMemo(()=>storyPath(plot),[plot]),route=useMemo(()=>currentRoute(plot,layout,current),[plot,layout,current]);
  const cached=cameraKey?cameraMemory?.get(cameraKey):undefined;
  const [cam,setCam]=useState<Camera>(()=>cached?.cam??{x:0,y:0,k:1}),drag=useRef<{id:number;x:number;y:number;cam:Camera}|null>(null);
  const touched=useRef(cached?.touched??false);
  useEffect(()=>{if(cameraKey)cameraMemory?.set(cameraKey,{cam,touched:touched.current});},[cameraKey,cameraMemory,cam]);
  useEffect(()=>{const el=svg.current;if(!el)return;
    const size=()=>{const r=el.getBoundingClientRect();if(r.width&&r.height)setSize({width:r.width,height:r.height});};
    size();if(typeof ResizeObserver==='undefined')return;const obs=new ResizeObserver(size);obs.observe(el);return ()=>obs.disconnect();},[]);
  const fitted=Math.min(1,width/layout.width,height/layout.height);
  const centered=(k:number)=>({k,x:(width-layout.width*k)/2,y:(height-layout.height*k)/2});
  const frame=(id:string|null,k:number)=>{
    const p=id?layout.points.get(id):[...layout.vertices.values()].find(v=>v.kind==='start');
    return {k,x:p&&layout.width*k>width?width/2-p.x*k:(width-layout.width*k)/2,
      y:p&&layout.height*k>height?height*(id ? .60 : .20)-p.y*k:(height-layout.height*k)/2};
  };
  const focus=(id:string|null)=>{if(id)setCam(c=>frame(id,c.k));};
  const fit=()=>{touched.current=true;setCam(centered(fitted));};
  const previous=useRef({plot:plot.id,current});
  useEffect(()=>{
    const prev=previous.current;previous.current={plot:plot.id,current};
    if(prev.plot!==plot.id)touched.current=false;
    if(!touched.current)setCam(fitted>=.70?centered(fitted):frame(current,1));
    else if(current!==prev.current&&plot.edges.some(e=>e.child===current&&e.method==='auto'))focus(current);
  },[plot.id,current,width,height,layout.width,layout.height]);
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
  const connectors=useMemo(()=>[
    ...layout.lines.map(({a,b,historic})=>{const rng=route.ranges.get(a.lane);
      return {key:a.key+'>'+b.key,a,b,kind:'segment',historic,live:!!rng&&a.y>=rng[0]&&b.y<=rng[1]};}),
    ...layout.forks.map(({e,a,b})=>({key:e.id,a,b,kind:'route',historic:false,live:route.edges.has(e.id)}))
  ].sort((a,b)=>Number(a.live)-Number(b.live)),[layout,route]);
  return <section className="tree" aria-label="이야기 분기 트리">
    <svg ref={svg} style={{'--tree-height':Math.max(160,layout.height)+'px'} as CSSProperties} viewBox={`0 0 ${width} ${height}`} aria-label="노드를 선택하거나 빈 공간을 끌어 탐색하세요"
      onPointerDown={e=>{if(e.button!==0||(e.target as Element).closest('[role=button]'))return;touched.current=true;drag.current={id:e.pointerId,x:e.clientX,y:e.clientY,cam};e.currentTarget.setPointerCapture?.(e.pointerId);}}
      onPointerMove={e=>{const d=drag.current;if(d?.id===e.pointerId)setCam({...d.cam,x:d.cam.x+e.clientX-d.x,y:d.cam.y+e.clientY-d.y});}}
      onPointerUp={()=>{drag.current=null;}} onPointerCancel={()=>{drag.current=null;}}>
      <g transform={`translate(${cam.x} ${cam.y}) scale(${cam.k})`}>
        {connectors.map(c=><path key={c.key} style={tone(c.b.tone)} className={c.kind+(c.historic?' historic':'')+(c.live?' live':'')} d={branchCurve(c.a,c.b)}/>)}
        {[...layout.vertices.values()].filter(v=>v.kind==='start'||v.kind==='scene'||v.kind==='fork').map(v=>{
          const scene=v.kind==='scene',fork=v.kind==='fork',pick=()=>select(v.key),label=v.label+(scene?' · #'+v.index:'');
          const range=route.ranges.get(v.lane),live=!!range&&v.y>=range[0]&&v.y<=range[1];
          return <g key={v.key} className={'story-point '+v.kind+(selected===v.key?' picked':'')+(live?' on-route':'')} style={tone(v.tone)} transform={`translate(${v.x} ${v.y})`}
            role="button" tabIndex={0} aria-label={label} aria-pressed={selected===v.key} onClick={pick} onKeyDown={e=>activate(e,pick)}>
            <title>{label}</title><circle className="hit" r="14"/>
            {scene?<path className="bookmark" d="M0,-7 7,0 0,7 -7,0Z"/>:fork?<><circle className="junction" r="6"/><circle className="junction-core" r="2.2"/></>:<>
              <text className="origin-label" y="-14" textAnchor="middle">시작</text><circle className="origin" r="7"/><circle className="origin-core" r="2.5"/></>}
          </g>;})}
        {plot.nodes.map(n=>{const v=layout.points.get(n.id)!,live=n.id===current,pick=()=>select(n.id),w=STORY_CARD_WIDTH,h=STORY_CARD_HEIGHT;
          return <g key={n.id} role="button" tabIndex={0} aria-label={n.title+(live?' · 현재':'')} aria-pressed={n.id===selected}
            className={'node'+(live?' live':'')+(n.id===selected?' picked':'')} style={tone(v.tone)} transform={`translate(${v.x} ${v.y})`} onClick={pick} onKeyDown={e=>activate(e,pick)}>
            <title>{n.title} · 진행 #{n.high}</title>
            <rect className="card" x={-w/2} y={-h/2} width={w} height={h} rx="10"/>
            <circle className="port" cy={-h/2} r="3"/>
            <foreignObject x={-w/2+8} y={-h/2+5} width={w-16} height={h-10}><div className="story-label"><span>{n.title}</span></div></foreignObject>
            {live&&<text className="current-label" textAnchor="middle" y={h/2+15}>● 현재</text>}
          </g>;})}
      </g>
    </svg><div className="map-tools"><button aria-label="축소" onClick={()=>zoom(1/1.25)}>−</button><button aria-label="확대" onClick={()=>zoom(1.25)}>＋</button>
    <button disabled={!current} onClick={()=>{touched.current=true;focus(current);}}>현재 위치</button><button onClick={fit}>전체 맞춤</button></div>
  </section>;
}
