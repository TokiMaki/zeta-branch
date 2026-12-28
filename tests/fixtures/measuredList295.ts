// 제타 응답과 행의 배치만 합성한다. 후보 선택·복귀·검증은 제품 코드를 그대로 사용한다.
export const measuredModes=['race','ui','priority','sequential','boundary','retain','reset','remount','conflict','busy-stuck','append','missing','title','cancel','pause','stuck','busy'];
const sel='[data-testid="saved-room-list-scroll"]';
const rect=(left:number,top:number,width:number,height:number)=>({left,top,width,height,right:left+width,bottom:top+height,x:left,y:top,toJSON:()=>({})}) as DOMRect;
export function measuredList(mode:string){
  const race=mode==='race',step=race?69.9:2027/30;
  let wrapper:HTMLElement|null=null, host:HTMLElement|null=null, top=0, ticks=0, loaded=race?20:30, pending=false, preferred="목적지";
  const height=()=>race?(loaded===20?1411:2028):Math.round(loaded*step+1);
  const visits:number[]=[],scrolls:number[]=[],returns:number[]=[],clickTop:number[]=[];
  const target=race?18:mode==='missing'?0:mode==='append'?31:mode==='sequential'?30:mode==='boundary'?13:['retain','reset','remount','conflict'].includes(mode)?29:27;
  const title=(n:number)=>(mode==='title'||race)&&n===target?'기존 제목':(['retain','reset','remount','conflict'].includes(mode)&&n===27||!['sequential','missing','append','title'].includes(mode)&&n===target)?preferred:'시험 방 '+n;
  function row(n:number,onPick:(n:number)=>void){
    const el=document.createElement('div');el.dataset.ordinal=String(n);el.innerHTML='<button><span></span><span>목록<span> · </span>정보</span></button><button aria-expanded="false">⋮</button>';
    const b=el.querySelector('button')!;b.children[0].textContent=title(n);b.children[1].append(String(n));
    b.onclick=()=>{if(host?.getAttribute('aria-busy')==='true')throw Error('로딩 중 방문');visits.push(n);clickTop.push(top);onPick(n);};return el;
  }
  const max=()=>height()-867;
  function open(onPick:(n:number)=>void,name='목적지'){preferred=name;
    const previous=wrapper;if(previous)returns.push(top);
    if(previous&&mode==='retain'){document.body.replaceChildren(previous);return;}
    if(previous&&mode==='reset')top=0;
    const markup='<div class="fixture" aria-busy="false" data-testid="saved-room-list-scroll" bis_skin_checked="1" style="overflow-y:auto"></div>';
    if(previous&&!['remount','conflict'].includes(mode)){document.body.replaceChildren(previous);previous.querySelector('section')!.innerHTML=markup;}
    else document.body.innerHTML='<main><div data-chat-room><div><section role="dialog" aria-modal="true" aria-label="저장한 대화">'+markup+'</section></div></div></main>';
    wrapper=document.body.firstElementChild as HTMLElement;host=wrapper.querySelector(sel)!;
    if(previous&&mode==='conflict'){previous.hidden=true;document.body.append(previous);}
    const current=host;
    Object.defineProperties(current,{clientHeight:{get:()=>867},scrollHeight:{get:height},scrollTop:{get:()=>top,set:(n:number)=>{if(mode!=='stuck')top=Math.max(0,Math.min(max(),n));scrolls.push(top);}}});
    for(let n=1;n<=loaded;n++)current.append(row(n,onPick));
    const tail=document.createElement('div');tail.style.height='1px';current.append(tail);
    if((mode==='busy'||mode==='busy-stuck')&&visits.length===0){current.setAttribute('aria-busy','true');pending=true;}
  }
  function update(onPick:(n:number)=>void){
    if(!host?.isConnected)return;
    if(race&&loaded===20&&scrolls.length){while(loaded<29)host.lastElementChild!.before(row(++loaded,onPick));}
    if(pending&&mode!=='busy-stuck'&&++ticks>=3){pending=false;host.setAttribute('aria-busy','false');if(mode==='append'){loaded++;host.lastElementChild!.before(row(loaded,onPick));}}
    if(!pending&&mode==='append'&&loaded===30&&visits.length>=30&&top>=max()-1){host.setAttribute('aria-busy','true');pending=true;ticks=0;}
  }
  function bounds(el:HTMLElement):DOMRect|null{
    if(!host||!host.contains(el))return null;if(el===host)return rect(40,20,360,867);
    const r=el.closest<HTMLElement>('[data-ordinal]');if(!r)return rect(40,20+loaded*step-top,360,1);
    const y=20+(Number(r.dataset.ordinal)-1)*step-top;return el.closest('[aria-expanded]')?rect(365,y,35,step):rect(40,y,325,step);
  }
  function hit(x:number,y:number):Element|null{
    if(!host?.isConnected||x<40||x>=400||y<20||y>=887)return null;
    const n=Math.floor((y-20+top)/step)+1;
    if(mode==='boundary'&&n===13&&top===0)return host;
    return host.querySelector('[data-ordinal="'+n+'"] button'+(x>=365?'[aria-expanded]':':not([aria-expanded])'))??host;
  }
  return {open,update,bounds,hit,visits,scrolls,returns,clickTop,target,live:()=>!!host?.isConnected};
}
