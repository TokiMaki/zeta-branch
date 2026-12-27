// 저장 목록에서 실제 관찰한 본문/메뉴 쌍만 허용한다. 화면 순서는 방문 순서일 뿐 방 식별자가 아니다.
export const MAX_PICKS=24, MIN_GAP=1500, SCAN_MS=120000, MAX_SCROLLS=24;
function visible(el:Element):boolean{
  for(let n:Element|null=el;n;n=n.parentElement){
    const s=n.ownerDocument.defaultView?.getComputedStyle(n);
    if(n.matches('[inert],[hidden],[aria-hidden="true"]')||s?.display==='none'||s?.visibility==='hidden'||s?.visibility==='collapse'||s?.opacity==='0')return false;
  }return true;
}
function blocked(d:Document,list:Element){
  const host=list.closest('dialog,[role="dialog"],[aria-modal="true"]');
  return [...d.querySelectorAll('dialog[open],[role="dialog"],[role="alertdialog"],[role="alert"],[aria-modal="true"],[role="menu"],[aria-haspopup][aria-expanded="true"]')].some(e=>visible(e)&&e!==host)||
    !!list.closest('[aria-busy="true"]')||!!list.querySelector('button[aria-expanded="true"]');
}
function snapshot(d:Document){
  if(d.hidden||d.readyState==='loading')return null;
  const lists=[...d.querySelectorAll('[data-testid="saved-room-list-scroll"]')].filter(visible);
  if(lists.length!==1||blocked(d,lists[0]))return null;
  const list=lists[0],rows:{button:HTMLButtonElement;menu:Element}[]=[];
  if(list.children.length>128)return null;
  for(const row of list.children){
    if(!visible(row))continue;
    const buttons=[...row.querySelectorAll('button')].filter(visible);if(!buttons.length)continue;
    const body=buttons.filter(e=>e.parentElement===row&&!e.hasAttribute('aria-expanded')),menus=buttons.filter(e=>e.parentElement===row&&e.getAttribute('aria-expanded')==='false');
    if(buttons.length!==2||body.length!==1||menus.length!==1)return null;
    const b=body[0],sp=[...b.children],detail=sp[1],sep=detail?.firstElementChild;
    if(sp.length!==2||sp.some(e=>e.localName!=='span'||!visible(e))||!sp[0].textContent?.trim()||!sep||sep.localName!=='span'||
      !sep.nextSibling||![...detail.childNodes].slice([...detail.childNodes].indexOf(sep)+1).some(n=>n.textContent?.trim())||
      b.matches(':disabled,[aria-disabled="true"],[aria-haspopup],[aria-label],[formaction],[role]:not([role="button"])')||b.form||
      b.querySelector('button,a,input,select,textarea,[role="button"],[contenteditable]'))return null;
    rows.push({button:b,menu:menus[0]});
  }
  return rows.length?{list,rows}:null;
}
type Batch=NonNullable<ReturnType<typeof snapshot>>;
export type Rebind='same-list'|'rebuilt-list'|'return-expired'|'unsafe-list'|'ambiguous-rows'|'changed-rows'|'reordered-rows';
// 같은 요청에서 표시 항목을 재방문하지 않기 위한 임시 표식일 뿐 대화 식별에는 절대 쓰지 않는다.
async function stamps(batch:Batch,salt:string):Promise<string[]|null>{
  try{return await Promise.all(batch.rows.map(({button})=>{
    const [title,detail]=[...button.children],marker=detail.firstElementChild!;
    const parts=[title.textContent,Array.from(detail.childNodes).slice(0,Array.from(detail.childNodes).indexOf(marker)).map(n=>n.textContent).join(''),marker.textContent,
      Array.from(detail.childNodes).slice(Array.from(detail.childNodes).indexOf(marker)+1).map(n=>n.textContent).join('')].map(x=>x?.trim()??'');
    if(!parts[0]||!parts[3]||parts.some(x=>x.length>4096))throw Error();
    return crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify([salt,...parts]))).then(buf=>Array.from(new Uint8Array(buf),x=>x.toString(16).padStart(2,'0')).join(''));
  }));}catch{return null;}
}
export function titlePlan(names:string[],hint?:string|string[]){
  const keys=[...new Set((Array.isArray(hint)?hint:[hint]).filter((s):s is string=>!!s&&s.length<=120))];
  const groups=keys.map(()=>[] as number[]),rest:number[]=[];
  names.forEach((name,i)=>{const rank=keys.indexOf(name.trim());(rank<0?rest:groups[rank]).push(i);});
  const hits=groups.flat();return {order:[...hits,...rest],matches:hits.length};
}
export class SavedPicker{
  private plan={order:[] as number[],matches:0};private lastTitle:string|null=null;private reviewing=false;
  summary(token:string,includeTitle=false){return this.owned(token)?{picked:this.picked,matches:this.plan.matches,source:this.plan.order[this.picked-1]??null,...(includeTitle?{title:this.lastTitle}:{})}:null;}
  private dirty=false;private inPreview=false;private signatures:Promise<string[]|null>|null=null;
  private observe(batch:Batch){
    this.mutations?.disconnect();this.dirty=false;
    this.mutations=new MutationObserver(()=>{this.dirty=true;});
    this.mutations.observe(batch.list,{childList:true,characterData:true,subtree:true});
  }
  private drain(){if(this.mutations?.takeRecords().length)this.dirty=true;}
  async returned(token:string):Promise<Rebind>{
    const old=this.batch;if(!old||!this.inPreview||!this.expanded||!this.owned(token))return 'return-expired';
    const cur=snapshot(this.d);if(!cur)return 'unsafe-list';
    if(this.valid(token)){this.inPreview=false;return 'same-list';}
    const current=stamps(cur,token),[before,after]=await Promise.all([this.signatures,current]);
    if(this.batch!==old||!this.owned(token))return 'return-expired';
    if(!before||!after||new Set(before).size!==before.length||new Set(after).size!==after.length)return 'ambiguous-rows';
    if(before.length!==after.length||after.some(key=>!before.includes(key)))return 'changed-rows';
    if(after.some((key,i)=>key!==before[i]))return 'reordered-rows';
    // await 사이의 텍스트/요소 교체도 감시한다. 재연결 전에 즉시 최신 서명을 다시 캡처한다.
    const observer=new MutationObserver(()=>{changed=true;});let changed=false;
    observer.observe(cur.list,{childList:true,characterData:true,attributes:true,subtree:true});
    try{
      const final=await stamps(cur,token),latest=snapshot(this.d);
      if(!this.owned(token)||this.batch!==old||changed||observer.takeRecords().length||!latest||latest.list!==cur.list||
        latest.rows.length!==cur.rows.length||latest.rows.some((x,i)=>x.button!==cur.rows[i].button||x.menu!==cur.rows[i].menu)||
        !final||final.some((key,i)=>key!==after[i]))return 'changed-rows';
      this.batch=latest;this.signatures=current;this.observe(latest);this.inPreview=false;return 'rebuilt-list';
    }finally{observer.disconnect();}
  }
  private batch:ReturnType<typeof snapshot>=null;
  private mutations:MutationObserver|null=null;
  private expanded=false;private scrolls=0;private shifted=0;private seen=new WeakSet<Element>();
  private token='';private started=0;private picked=0;private last=-Infinity;private expiry:ReturnType<typeof setTimeout>|undefined;
  constructor(private d:Document,private now=Date.now){}
  reviewedMenu(token:string,old:string):Element|null{
    if(!this.reviewing||!this.inPreview||!this.valid(token)||this.lastTitle!==old)return null;
    const row=this.batch!.rows[this.plan.order[this.picked-1]];
    return row&&row.button.firstElementChild?.textContent?.trim()===old?row.menu:null;
  }
  // 현재 미리보기를 연 동일 본문 객체가 원래 목록의 동일 위치에 여전히 연결돼 있을 때만 새 문구를 읽는다.
  reflected(token:string,expected:string){
    if(!this.owned(token)||!this.inPreview||!this.batch||!this.picked)return false;
    const index=this.plan.order[this.picked-1],row=this.batch.rows[index],current=snapshot(this.d);
    return !!current&&current.list===this.batch.list&&current.rows.length===this.batch.rows.length&&current.rows.every((v,i)=>v.button===this.batch!.rows[i].button&&v.menu===this.batch!.rows[i].menu)&&
      row.button.firstElementChild?.textContent?.trim()===expected;
  }
  wasList(token:string,e:Element){return this.owned(token)&&this.inPreview&&this.batch?.list===e;}
  cancel(){this.mutations?.disconnect();this.mutations=null;clearTimeout(this.expiry);this.lastTitle=null;this.plan={order:[],matches:0};this.batch=null;this.token='';this.signatures=null;this.inPreview=false;this.dirty=false;}
  begin(token:string,expanded=false,hint?:string|string[],reviewing=false,recheck=false){const budget=recheck&&this.token===token?{scrolls:this.scrolls,started:this.started}:null;this.cancel();this.reviewing=reviewing;this.expanded=expanded;const batch=snapshot(this.d);if(!batch)return false;
    this.plan=titlePlan(batch.rows.map(r=>r.button.firstElementChild!.textContent??''),expanded?hint:undefined);
    this.batch=batch;this.token=token;this.scrolls=budget?.scrolls??0;this.shifted=0;this.seen=new WeakSet();
    // 표시 문구를 복사해 유지하지 않는다. 본문 재사용·변경은 보수적으로 탐색을 끝낸다.
    this.observe(batch);this.signatures=expanded?stamps(batch,token):null;this.started=budget?.started??this.now();this.picked=0;this.last=-Infinity;if(!this.expanded)this.expiry=setTimeout(()=>this.cancel(),60000);return true;}
  async afterTitle(token:string,hints:string[],live:()=>boolean){
    if(!this.inPreview||!this.expanded||!this.picked||!this.owned(token)||!live())return false;
    // 이름이 바뀐 목적지 자체만 다시 열 수 있다. 이전에 ID로 탈락시킨
    // 행은 동일 객체가 사라져도 고유한 목록 서명으로 제외한다.
    const rejected=this.plan.order.slice(0,this.picked-1),previous=this.batch;
    const before=await this.signatures;
    if(!before||this.batch!==previous||!this.owned(token)||!live()||!this.begin(token,true,hints,true,true))return false;
    if(!rejected.length)return true;
    const current=this.batch,after=await this.signatures;
    if(!after||this.batch!==current||!live()||!this.valid(token))return false;
    const skip=new Set<number>();
    for(const i of rejected){
      const key=before[i],index=after.indexOf(key);
      if(!key||before.indexOf(key)!==before.lastIndexOf(key)||index<0||index!==after.lastIndexOf(key))return false;
      skip.add(index);
    }
    const hits=this.plan.order.slice(0,this.plan.matches);this.plan={order:this.plan.order.filter(i=>!skip.has(i)),matches:hits.filter(i=>!skip.has(i)).length};return true;
  }
  owned(token:string){this.drain();return (!this.dirty||this.inPreview)&&!!this.batch&&this.token===token&&(this.expanded||this.now()-this.started<60000);}
  valid(token:string){
    const old=this.batch;this.drain();if(this.dirty)return false;
    if(!old||token!==this.token||(!this.expanded&&this.now()-this.started>=60000))return false;
    const cur=snapshot(this.d);return !!cur&&cur.list===old.list&&cur.rows.length===old.rows.length&&
      old.rows.every((r,i)=>r.button===cur.rows[i].button&&r.menu===cur.rows[i].menu);
  }
  next(token:string,ordinal:number):'picked'|'end'|'unsafe'|'scrolling'{
    if(!this.valid(token)||ordinal!==this.picked||this.picked>=(this.expanded?MAX_PICKS:6)||this.now()-this.last<MIN_GAP)return 'unsafe';
    const row=this.batch!.rows[this.plan.order[ordinal]];if(!row)return 'end';
    const b=row.button;if(this.seen.has(b))return 'unsafe';
    const box=b.getBoundingClientRect(),w=this.d.defaultView;
    if(!w||!b.isConnected||!visible(b)||!this.d.elementFromPoint)return 'unsafe';
    const list=this.batch!.list,frame=list.getBoundingClientRect();
    const bounded=list.clientHeight>0&&list.scrollHeight>list.clientHeight;
    const l=Math.max(0,box.left,bounded?frame.left:0),r=Math.min(w.innerWidth,box.right,bounded?frame.right:w.innerWidth);
    const t=Math.max(0,box.top,bounded?frame.top:0),d=Math.min(w.innerHeight,box.bottom,bounded?frame.bottom:w.innerHeight);
    if(bounded&&d-t<2&&r-l>=2){
      // 관찰된 바로 그 목록 안에서만 한 화면 이하씩 이동. 페이지나 부모는 스크롤하지 않는다.
      if(!this.expanded||this.scrolls>=MAX_SCROLLS||this.shifted>=4||frame.height<4||w.getComputedStyle(list).overflowY.match(/^(auto|scroll|overlay)$/)===null)return 'unsafe';
      const delta=box.top>=frame.bottom?1:box.bottom<=frame.top?-1:0,before=list.scrollTop;
      const next=Math.max(0,Math.min(list.scrollHeight-list.clientHeight,before+delta*Math.max(1,Math.floor(list.clientHeight*.8))));
      if(!delta||next===before)return 'unsafe';
      list.scrollTop=next;if(list.scrollTop===before)return 'unsafe';
      this.shifted++;this.scrolls++;this.last=this.now();return 'scrolling';
    }
    if(r-l<2||d-t<2)return 'unsafe';
    const actual=this.d.elementFromPoint((l+r)/2,(t+d)/2);
    if(!actual||!b.contains(actual))return 'unsafe';
    const title=b.firstElementChild?.textContent?.trim();this.lastTitle=this.expanded&&title&&title.length<=120?title:null;
    this.inPreview=this.expanded;this.seen.add(b);this.shifted=0;this.picked++;this.last=this.now();b.click();return 'picked';
  }
}
