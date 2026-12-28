import {useEffect,useRef,useState} from 'react';
import {createRoot} from 'react-dom/client';
import {Tree} from '../../src/ui/product/Tree';
import {mapFixture,longName,tailFixture} from './storyMap';
import '../../src/ui/diagnostics/styles.css';
import '../../src/ui/product/styles.css';

const phase284=new URLSearchParams(location.search).has('phase284');
type SampleCase={size:number;name:string;current:string;variant?:string;fit?:boolean;clean?:boolean};
const cases:SampleCase[]=phase284?[
  {size:5,name:'같은 말단 #14 · 다섯 이야기',current:'n4',fit:true,variant:'five'},
  {size:7,name:'C에서 이어진 #20 · 하위 갈림길',current:'n6',fit:true,variant:'nested'},
  {size:14,name:'분기 6–11 · 현재 위치',current:'n11',variant:'mixed'},
  {size:14,name:'분기 6–11 · 전체 맞춤',current:'n11',variant:'mixed',fit:true},
  {size:11,name:'같은 말단 · 열 번 반복',current:'n10',fit:true,variant:'ten'},
]:[
  {size:1,name:'원본',current:'n0',clean:true},
  {size:3,name:'같은 지점 · 두 갈래',current:'n1',clean:true},
  {size:4,name:'공유 분기점 · 세 갈래 (전체 맞춤)',current:'n2',clean:true,fit:true},
  {size:3,name:'서로 다른 두 분기 시점',current:'n2',clean:true,variant:'multi'},
  {size:5,name:'4단계 중첩 · 책갈피',current:'n4',clean:false,variant:'chain'},
  {size:13,name:'복합 분기 · 형제 탐색',current:'n10',clean:false},
  {size:13,name:'복합 분기 · 전체 맞춤',current:'n5',clean:false,fit:true},
];
function Sample({sample}:{sample:typeof cases[number]}){
  const [selected,select]=useState<string|null>(sample.size===1?null:'n0');
  const ref=useRef<HTMLDivElement>(null);
  useEffect(()=>{if(!sample.fit)return;const id=window.setTimeout(()=>{
    [...(ref.current?.querySelectorAll('button')??[])].find(b=>b.textContent==='전체 맞춤')?.click();
  },150);return ()=>window.clearTimeout(id);},[sample.fit]);
  const variant=sample.variant;
  const plot=variant==='five'||variant==='nested'||variant==='mixed'||variant==='ten'?tailFixture(variant):mapFixture(sample.size);if(sample.clean)plot.scenes=[];
  if(sample.variant==='multi'){
    plot.edges[1].anchor=22;plot.scenes=mapFixture(3).scenes.filter(s=>s.node==='n0');
  }
  if(sample.variant==='chain'){
    plot.edges.forEach((e,i)=>{e.parent='n'+i;e.anchor=5+i*7;});plot.nodes.at(-1)!.title=longName;
  }
  return <section className="sample"><h2>{sample.name}</h2><div ref={ref} className="story"><Tree plot={plot} current={sample.current} selected={selected} select={select}/></div></section>;
}
const widths=[320,400,500],requested=Number(new URLSearchParams(location.search).get('width'));
function Gallery(){return <main className="gallery">{widths.map(w=><iframe key={w} title={w+'px 미리보기'} style={{width:w}} src={'?width='+w+(phase284?'&phase284':'' )}/>)}</main>;}
function Pane(){return <div className="pane"><h1>{requested}px</h1>{cases.map(sample=><Sample key={sample.name} sample={sample}/>)}</div>;}
const overview=new URLSearchParams(location.search).has('overview');
createRoot(document.querySelector('#root')!).render(overview?<div className="overview"><Sample sample={cases[phase284?3:6]}/></div>:widths.includes(requested)?<Pane/>:<Gallery/>);
