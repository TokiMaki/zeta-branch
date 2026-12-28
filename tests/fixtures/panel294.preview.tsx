// 오프라인 합성 데이터. 실제 계정 및 확장 저장소에 접근하지 않는다.
import {createRoot} from 'react-dom/client';
import {Product} from '../../src/ui/product/Product';
import {KEY,parseBook,type Book} from '../../src/product/model';
import {emptyCounts,type Dashboard} from '../../src/application/observation';
import '../../src/ui/diagnostics/styles.css';
const query=new URLSearchParams(location.search),scene=query.get('screen')??'mixed';
const uid=(n:number)=>'00000000-0000-4000-8000-'+n.toString(16).padStart(12,'0'),key=(n:number)=>n.toString(16).padStart(64,'0');
const marks=(n:number)=>[1,2,3,4].map(i=>({i,h:key(n*100+i)}));
const mixed=[[0,10],[0,20],[0,30],[1,18],[1,24],[3,28],[5,15]];
const pairs=scene==='origin'?[]:scene==='two'?mixed.slice(0,2):scene==='siblings'?mixed.slice(0,3):scene==='same'?[[0,20],[0,20],[0,20]]:
 scene==='seven'?mixed.slice(0,6):scene==='tail'?[[0,31],[1,31],[2,31]]:scene==='past'?[[0,31],[1,20]]:scene==='complex'?[...mixed,[2,9],[2,11],[2,12],[6,25],[8,5],[10,17]]:mixed;
const names=['별빛 정거장','마지막 기차','보내지 않은 편지','닫힌 서고','다른 플랫폼','아침에 남은 약속','등대의 불빛','약속의 정원','겨울 편지','낯선 승객','별의 지도','파란 창','봄의 노래','되찾은 시간'];
const nodes=Array.from({length:pairs.length+1},(_,i)=>({id:uid(10+i),title:scene==='long'&&i===1?'잠들지 않는 정거장에서 우리가 마지막으로 주고받았던 아주 긴 한국어 제목':names[i],roomKey:key(500+i),created:1000+i,updated:1000+i,seen:1000+i,marks:marks(i+1),high:scene==='tail'?31:40}));
const edges=pairs.map(([parent,anchor],i)=>{const origin={automatic:true as const,parent:nodes[parent].id,anchor,basis:'indirect-contextmenu' as const,shape:scene==='tail'?'observed-tail' as const:'middle' as const,candidate:uid(100+i)};return {id:uid(60+i),child:nodes[i+1].id,...origin,origin,method:'auto' as const,choice:'',checkpoint:null,created:1001+i};}).map(({automatic:_,...edge})=>edge);
const current=nodes[Math.min(4,nodes.length-1)],book:Book=parseBook({version:2,revision:1,plots:[{id:uid(1),name:'별을 건너는 밤',created:1000,updated:1100,nodes,edges,scenes:scene==='bookmark'?[{id:uid(150),node:nodes[1].id,title:'마지막 열차의 약속',memo:'편지를 건네던 순간',created:1300,index:3,idHash:nodes[1].marks[2].h,textHash:key(800),witness:nodes[1].marks}]:[]}]});
const view:Dashboard={roomKey:current.roomKey,tabId:1,screen:'chat',frames:[{frameId:0,documentId:'top',visible:true,screen:'main'},{frameId:2,documentId:'chat',screen:'chat',visible:true}],selectedFrameId:2,capture:{screen:'chat',visible:true,collectedAt:1000,contextHash:key(400),rows:current.marks.map(m=>({index:m.i,idHash:m.h,textHash:key(700+m.i),textLength:5,normalized:true,special:false,activeSlide:false,slideCount:0})),rooms:[],warnings:[]},autoSlot:uid(301),observing:true,observationIntent:true,stats:emptyCounts(),events:[],warnings:[]};
Object.defineProperty(globalThis,'chrome',{configurable:true,value:{storage:{local:{get:async()=>({[KEY]:book})},onChanged:{addListener(){},removeListener(){}}},windows:{getCurrent:async()=>({id:1})},runtime:{sendMessage:async(msg:{kind:string})=>({ok:true,value:msg.kind==='query'?view:null})}}});
const host=document.getElementById('root')!;createRoot(host).render(<Product view={view} busy={false} warning="" toggle={()=>{}} refresh={()=>{}} diagnostics={()=>{}}/>);
