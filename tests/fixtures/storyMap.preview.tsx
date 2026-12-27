import {useState} from 'react';
import {createRoot} from 'react-dom/client';
import {Tree} from '../../src/ui/product/Tree';
import {mapFixture} from './storyMap';
import '../../src/ui/diagnostics/styles.css';
import '../../src/ui/product/styles.css';

function Sample({size,column}:{size:number;column:number}){
  const [selected,select]=useState<string|null>(size===1?null:'n2');
  const current=size===1?'n0':size===3?'n1':['n0','n5','n8'][column];
  return <section className="sample"><h2>{size}개 이야기</h2><div className="story"><Tree plot={mapFixture(size)} current={current} selected={selected} select={select}/></div></section>;
}
const widths=[320,400,500],requested=Number(new URLSearchParams(location.search).get('width'));
function Gallery(){return <main className="gallery">{widths.map(w=><iframe key={w} title={w+'px 미리보기'} style={{width:w}} src={'?width='+w}/>)}</main>;}
function Pane(){return <div className="pane"><h1>{requested}px</h1>{[1,3,13].map(size=><Sample key={size} size={size} column={widths.indexOf(requested)}/>)}</div>;}
createRoot(document.querySelector('#root')!).render(widths.includes(requested)?<Pane/>:<Gallery/>);
