import {useEffect,useMemo,useRef,useState} from 'react';
import type {Plot} from '../../product/model';

type Point={x:number;y:number};
export {storyPath as arrange} from '../../product/path';
import {storyPath} from '../../product/path';
type Camera={x:number;y:number;k:number};
const clamp=(n:number,min:number,max:number)=>Math.min(max,Math.max(min,n));
export function Tree({plot,current,selected,select}:{plot:Plot;current:string|null;selected:string|null;select:(s:string)=>void}){
  const layout=useMemo(()=>storyPath(plot),[plot]), svg=useRef<SVGSVGElement>(null),[{width,height},setSize]=useState({width:320,height:390});
  const [cam,setCam]=useState<Camera>({x:0,y:0,k:1}),drag=useRef<{id:number;x:number;y:number;cam:Camera}|null>(null);
  useEffect(()=>{const el=svg.current;if(!el)return;
    const size=()=>{const box=el.getBoundingClientRect();setSize({width:Math.max(180,box.width||320),height:Math.max(160,box.height||390)});};size();
    if(typeof ResizeObserver==='undefined')return;const obs=new ResizeObserver(size);obs.observe(el);return ()=>obs.disconnect();},[]);
  const fit=()=>{const k=Math.min(1.3,(width-22)/layout.width,(height-18)/layout.height);setCam({x:(width-layout.width*k)/2,y:(height-layout.height*k)/2,k});};
  const focus=(id:string|null)=>{const pt=id?layout.points.get(id):null;if(pt)setCam(c=>({...c,x:width/2-pt.x*c.k,y:height/2-pt.y*c.k}));};
  const restore=useRef(false);
  useEffect(()=>{if(!restore.current){restore.current=true;if(current)focus(current);else fit();}},[width,current]);
  const previous=useRef(current);
  useEffect(()=>{if(current&&current!==previous.current&&plot.edges.some(e=>e.child===current&&e.method==='auto'))focus(current);previous.current=current;},[current,plot.id]);
  const zoom=(ratio:number,point:Point={x:width/2,y:height/2})=>setCam(c=>{const k=clamp(c.k*ratio,0.02,4);return {k,x:point.x-(point.x-c.x)*k/c.k,y:point.y-(point.y-c.y)*k/c.k};});
  useEffect(()=>{const el=svg.current;if(!el)return;const wheel=(e:WheelEvent)=>{e.preventDefault();const r=el.getBoundingClientRect();zoom(Math.exp(-clamp(e.deltaY,-240,240)*0.005),{x:e.clientX-r.left,y:e.clientY-r.top});};el.addEventListener('wheel',wheel,{passive:false});return ()=>el.removeEventListener('wheel',wheel);},[width,height]);
  const path=new Set<string>();let at=current;while(at&&!path.has(at)){path.add(at);at=plot.edges.find(e=>e.child===at)?.parent??null;}
  return <section className="tree" aria-label="이야기 분기 트리"><svg ref={svg} viewBox={'0 0 '+width+' '+height} aria-label="노드를 선택하거나 빈 공간을 끌어 탐색하세요" onPointerDown={e=>{if(e.button!==0||(e.target as Element).closest('[role=button]'))return;drag.current={id:e.pointerId,x:e.clientX,y:e.clientY,cam};e.currentTarget.setPointerCapture?.(e.pointerId);}} onPointerMove={e=>{const d=drag.current;if(d?.id===e.pointerId)setCam({...d.cam,x:d.cam.x+e.clientX-d.x,y:d.cam.y+e.clientY-d.y});}} onPointerUp={()=>{drag.current=null;}} onPointerCancel={()=>{drag.current=null;}}>
    <g transform={'translate('+cam.x+' '+cam.y+') scale('+cam.k+')'}>
      {layout.lines.map(({a,b,historic})=><path key={a.key+'>'+b.key} className={'segment '+(historic?'historic':'')} d={`M ${a.x} ${a.y} L ${b.x} ${b.y}`}/>)}
      {layout.forks.map(({e,a,b})=><path key={e.id} className={path.has(e.child)?'route live':'route'} d={`M ${a.x} ${a.y} C ${a.x+62} ${a.y+28} ${b.x-60} ${b.y+28} ${b.x} ${b.y}`}/>)}
      {[...layout.vertices.values()].filter(v=>v.kind!=='tip'&&v.kind!=='entry').map(v=>{
        const selectable=v.kind==='scene',activate=()=>select(v.key);
        return <g key={v.key} className={'story-point '+v.kind+(selected===v.key?' picked':'')} transform={`translate(${v.x} ${v.y})`} role="button" tabIndex={0} aria-label={v.label+(selectable?' · #'+v.index:'')} aria-pressed={selected===v.key} onClick={activate} onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();activate();}}}>
          <title>{v.label}{v.index===null?'':' · #'+v.index}</title>{selectable?<path d="M 0 -10 L 10 0 L 0 10 L -10 0 Z"/>:<circle r={v.kind==='start'?8:5}/>}
          <text y="-16" textAnchor="middle">{v.kind==='fork'?(v.index===null?'분기 시점 미확인':'분기 #'+v.index):[...v.label].slice(0,12).join('')}</text></g>;})}
      {plot.nodes.map(n=>{const pt=layout.points.get(n.id)!;return <g key={n.id} role="button" tabIndex={0} aria-label={n.title+(n.id===current?' · 현재':'' )} aria-pressed={n.id===selected} className={'node '+(n.id===current?'live ':'')+(n.id===selected?'picked':'')} transform={'translate('+pt.x+' '+pt.y+')'} onClick={()=>select(n.id)} onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();select(n.id);}}}>
        <title>{n.title}</title><rect x="-64" y="-17" width="128" height="34" rx="12"/><text textAnchor="middle" y="5">{[...n.title].length>8?[...n.title].slice(0,8).join('')+'…':n.title}</text>{<text className="here" textAnchor="middle" y="-22">{n.id===current?'◎ 현재':'○ 진행'} · #{n.high}</text>}</g>;})}
    </g></svg><div className="map-tools"><button aria-label="축소" onClick={()=>zoom(1/1.25)}>−</button><button aria-label="확대" onClick={()=>zoom(1.25)}>＋</button><button onClick={()=>focus(current)} disabled={!current}>현재 위치</button><button onClick={fit}>전체 맞춤</button></div></section>;
}
