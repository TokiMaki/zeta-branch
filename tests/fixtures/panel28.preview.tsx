// 실제 Product와 CSS를 쓰는 오프라인 QA. 확장 저장소와 제타에는 연결하지 않는다.
import {createRoot} from 'react-dom/client';
import {Product} from '../../src/ui/product/Product';
import {apply,parseBook,KEY} from '../../src/product/model';
import {emptyCounts,type Dashboard} from '../../src/application/observation';
import '../../src/ui/diagnostics/styles.css';
const q=new URLSearchParams(location.search),scenario=q.get('screen')??'first',width=Number(q.get('width')??320);
const key=(n:number)=>n.toString(16).padStart(64,'0'),marks=(n:number)=>[1,2,3,4].map(i=>({i,h:key(n*100+i)}));
let book=parseBook(undefined);
if(!['first','empty','home','outside'].includes(scenario)){
  book=apply(book,{kind:'root',title:'마지막 기차',name:'별빛 정거장',marks:marks(1),roomKey:key(101)},1000);
  if(!['origin','new','waiting','outside'].includes(scenario)){
    const names=['보내지 않은 편지','아침에 남은 약속','다른 플랫폼','마지막으로 만난 정거장에서 우리가 나누었던 아주 긴 이야기'];
    if(scenario==='complex')names.push('겨울 정원','등대의 불빛','마지막 객차','비밀 서고','닫힌 문','돌아오는 길','남은 약속','별이 지는 밤');
    names.forEach((title,i)=>{const p=book.plots[0];book=apply(book,{kind:'branch',plot:p.id,parent:p.nodes[i>=4?Math.floor(i/2):i===3?2:i===2?1:0].id,title,choice:'그날의 선택을 기억하기',marks:marks(i+2)},2000+i);});
  }
}
if(scenario==='new')book=apply(book,{kind:'root',title:'이전 원본',name:'기존 미연결 기록',marks:marks(8)},1001);
const p=book.plots[0],n=p?.nodes[0];
const view:Dashboard={roomKey:key(scenario==='new'?102:101),tabId:1,screen:'chat',frames:[{frameId:0,documentId:'top',visible:true,screen:'main'},{frameId:2,documentId:'chat',screen:'chat',visible:true}],selectedFrameId:2,
  capture:{screen:'chat',visible:true,collectedAt:1000,contextHash:key(50),rows:(scenario==='new'?marks(9).slice(0,2):marks(1)).map(m=>({index:m.i,idHash:m.h,textHash:key(40+m.i),textLength:5,normalized:true,special:false,activeSlide:false,slideCount:0})),rooms:[],warnings:[]},autoSlot:'00000000-0000-4000-8000-000000000001',observing:!!n,observationIntent:!!n,stats:emptyCounts(),events:[],warnings:[]};
if(scenario==='waiting'||scenario==='outside'){delete view.roomKey;view.capture=null;view.frames=[];view.selectedFrameId=null;view.observing=false;view.screen=scenario==='waiting'?'unknown':'not-connected';if(scenario==='waiting')view.roomBlocked=true;}
if(scenario==='home'){delete view.roomKey;view.screen='main';view.frames=view.frames.slice(0,1);view.selectedFrameId=null;view.capture=null;}
if(scenario==='recovery')view.branchPending='recovery';
Object.defineProperty(globalThis,'chrome',{configurable:true,value:{storage:{local:{get:async()=>({[KEY]:book})},onChanged:{addListener(){},removeListener(){}}},windows:{getCurrent:async()=>({id:1})},runtime:{sendMessage:async(msg:{kind:string})=>({ok:true,value:msg.kind==='query'?view:{stage:scenario==='arrived'?'arrived':scenario==='error'?'stopped':'finding',count:2,reason:scenario==='error'?'다른 대화가 열려 탐색을 중단했어요.':undefined}})}}});
const host=document.getElementById('root')!;host.style.width=width+'px';host.style.maxWidth='100%';
createRoot(host).render(<Product view={view} busy={false} warning="" toggle={()=>{}} refresh={()=>{}} diagnostics={()=>{}}/>);
const go=(s:string)=>[...host.querySelectorAll('button')].find(x=>x.textContent===s)?.click();
setTimeout(()=>{
  if(scenario==='map'||scenario==='complex')go('전체 맞춤');
  if(['detail','moving','arrived','error','edit'].includes(scenario))host.querySelector<SVGGElement>('.node[aria-label="보내지 않은 편지"]')?.dispatchEvent(new MouseEvent('click',{bubbles:true}));
  if(scenario==='settings')host.querySelector<HTMLDetailsElement>('.product-settings')!.open=true;
  if(scenario==='first')go('현재 대화 등록');
  if(['moving','arrived','error'].includes(scenario))setTimeout(()=>go('이 대화로 이동'),80);
  if(scenario==='edit')setTimeout(()=>go('이름 및 메모 편집'),80);
},160);
setTimeout(()=>{const visible=[...host.querySelectorAll<HTMLElement>('button,input,select')].map(b=>b.getBoundingClientRect()).filter(r=>r.width>0&&r.height>0);
  const right=host.getBoundingClientRect().right;
  document.body.dataset.qa=JSON.stringify({scenario,width:host.clientWidth,overflow:host.scrollWidth>host.clientWidth,clipped:visible.filter(r=>r.left<-.5||r.right>right+.5).length,
    graph:!!host.querySelector('.tree'),form:!!host.querySelector('[aria-label="등록 및 편집"]'),moving:!!host.querySelector('[aria-label="책갈피 저장 대화 찾기"]'),newRoom:!![...host.querySelectorAll('button')].find(b=>b.textContent==='현재 대화 등록'),waiting:host.textContent?.includes('대화를 확인하고 있어요.'),outside:host.textContent?.includes('제타에서 대화방에 들어가 주세요.'),picker:!!host.querySelector('[aria-label="이야기 모음 선택"]'),advanced:!!host.querySelector('.observe-tools[open]'),selected:host.querySelector('.node[aria-pressed=true]')?.getAttribute('aria-label')});},600);
