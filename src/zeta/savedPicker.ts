// 저장 목록에서 실제 관찰한 본문/메뉴 쌍만 허용한다. 화면 순서는 방문 순서일 뿐 방 식별자가 아니다.
export const MIN_GAP=1500;
function visible(el:Element):boolean{
  for(let n:Element|null=el;n;n=n.parentElement){
    const s=n.ownerDocument.defaultView?.getComputedStyle(n);
    if(n.matches('[inert],[hidden],[aria-hidden="true"]')||s?.display==='none'||s?.visibility==='hidden'||s?.visibility==='collapse'||s?.opacity==='0')return false;
  }return true;
}
function blocked(d:Document,list:Element){
  const host=list.closest('dialog,[role="dialog"],[aria-modal="true"]');
  return [...d.querySelectorAll('dialog[open],[role="dialog"],[role="alertdialog"],[role="alert"],[aria-modal="true"],[role="menu"],[aria-haspopup][aria-expanded="true"]')].some(e=>visible(e)&&e!==host)||!!list.querySelector('button[aria-expanded="true"]');
}
// 한 번의 구조 검사 안에서만 조상의 표시 상태를 재사용한다. 다음 관찰은 처음부터 다시 확인한다.
function visibility(){
  const map=new Map<Element,boolean>();const check=(el:Element):boolean=>{
    const known=map.get(el);if(known!==undefined)return known;
    const s=el.ownerDocument.defaultView?.getComputedStyle(el);
    const ok=!el.matches('[inert],[hidden],[aria-hidden="true"]')&&s?.display!=='none'&&s?.visibility!=='hidden'&&s?.visibility!=='collapse'&&s?.opacity!=='0'&&(!el.parentElement||check(el.parentElement));
    map.set(el,ok);return ok;
  };return check;
}
function snapshot(d:Document,expanded=false){
  const visible=visibility();
  if(d.hidden||d.readyState==='loading')return null;
  const lists=[...d.querySelectorAll('[data-testid="saved-room-list-scroll"]')].filter(visible);
  if(lists.length!==1||blocked(d,lists[0]))return null;
  const list=lists[0],rows:{button:HTMLButtonElement;menu:Element}[]=[];
  const busy=!!list.closest('[aria-busy="true"]');
  if(busy)return expanded?{list,rows,busy}:null;
  // 화면 밖이어도 DOM에 실린 행은 포함한다. 버튼 없는 장식/끝 요소는 방이 아니다.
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
  return rows.length||expanded?{list,rows,busy}:null;
}
type Batch=NonNullable<ReturnType<typeof snapshot>>;
export type Rebind='same-list'|'rebuilt-list'|'return-expired'|'unsafe-list'|'ambiguous-rows'|'changed-rows'|'reordered-rows'|'loading';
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

type PickResult='picked'|'end'|'unsafe'|'scrolling'|'loading'|'settling'|'waiting-gap'|'stalled';
export interface PickerDiagnostics{
  loaded:number;visible:number;visited:number;cursor:number;titleMatches:number;scrolls:number;
  candidateScroll:string;scrollTop:number;scrollHeight:number;clientHeight:number;remaining:number;
  busy:boolean;previousRows:number;currentRows:number;appended:boolean;rebuilt:boolean;retained:boolean|null;reason:string;
}
function sameRows(a:Batch,b:Batch){return a.rows.length===b.rows.length&&
  a.rows.every((r,i)=>r.button===b.rows[i].button&&r.menu===b.rows[i].menu);}
function dimensions(list:Element){
  const scrollTop=Math.max(0,list.scrollTop),scrollHeight=list.scrollHeight,clientHeight=list.clientHeight;
  return {scrollTop,scrollHeight,clientHeight,remaining:Math.max(0,scrollHeight-clientHeight-scrollTop)};
}
function viewport(d:Document,list:Element){
  const w=d.defaultView!,f=list.getBoundingClientRect(),bounded=list.clientHeight>0&&list.scrollHeight>list.clientHeight;
  // 경계선까지 포함한 DOMRect가 아니라 실제 내부 scrollport와 창의 교집합이다.
  const top=f.top+list.clientTop,left=f.left+list.clientLeft;
  return {bounded,top:Math.max(0,bounded?top:0),bottom:Math.min(w.innerHeight,bounded?Math.min(f.bottom,top+list.clientHeight):w.innerHeight),
    left:Math.max(0,bounded?left:0),right:Math.min(w.innerWidth,bounded?f.right:w.innerWidth)};
}
function shown(box:DOMRect,v:ReturnType<typeof viewport>){
  const left=Math.max(v.left,box.left),right=Math.min(v.right,box.right),top=Math.max(v.top,box.top),bottom=Math.min(v.bottom,box.bottom);
  return {left,right,top,bottom,width:right-left,height:bottom-top};
}
export class SavedPicker{
  private plan={order:[] as number[],matches:0};private hints:string[]=[];private excluded=new Set<number>();
  private visited:number[]=[];private lastTitle:string|null=null;private priority=false;private reviewing=false;
  private dirty=false;private edited=false;private inPreview=false;private signatures:Promise<string[]|null>|null=null;
  private batch:Batch|null=null;private mutations:MutationObserver|null=null;
  private expanded=false;private scrolls=0;private seen=new WeakSet<Element>();
  private token='';private started=0;private picked=0;private last=-Infinity;private expiry:ReturnType<typeof setTimeout>|undefined;
  private bottomProof='';private positioning:{index:number;rebuilt:boolean;tried:Map<string,number>}|null=null;private previewTop=0;
  private previousRows=0;private appended=false;private rebuilt=false;private retained:boolean|null=null;
  private scrollState='none';private reason='idle';
  private room:Element|null=null;private region:Element|null=null;private roomMark:string|null=null;
  private rowParts=new Set<Node>();
  constructor(private d:Document,private now=Date.now){}
  private bound(token:string){return !!this.batch&&token===this.token&&(this.expanded||this.now()-this.started<60000);}
  private context(list:Element,allowRemount=false){
    const room=list.closest('[data-chat-room]'),region=list.closest('main');
    if(list.ownerDocument!==this.d||(room?.getAttribute('data-chat-room')??null)!==this.roomMark)return false;
    if(room===this.room&&region===this.region)return true;
    if(!allowRemount||!this.batch||list.localName!==this.batch.list.localName)return false;
    // 기존 조상이 살아 있는데 다른 문맥을 선택하지 않는다. 분리된 조상의 재마운트는
    // 같은 문서/동일 방 표식·구조에 더해 아래의 전체 고유 순서 서명 증명이 필요하다.
    const replacement=(old:Element|null,next:Element|null)=>old===next||!!old&&!old.isConnected&&!!next&&old.localName===next.localName;
    return replacement(this.room,room)&&replacement(this.region,region);
  }
  private ordinary(rec:MutationRecord){
    const target=rec.target.nodeType===1?rec.target as Element:rec.target.parentElement;
    // 상태/장식 요소만 바뀌면 동일 행 객체를 다시 사용할 수 있다. 본문 안의 변경은 서명 검증한다.
    for(let n=target;n&&n!==this.batch?.list;n=n.parentElement)if(this.rowParts.has(n))return true;
    // 분리된 기존 행이나 버튼을 바꿔 다시 넣은 경우 객체 재사용만으로 동일 후보라고 하지 않는다.
    if(rec.type==='childList')for(const node of [...rec.removedNodes,...rec.addedNodes]){
      if(this.rowParts.has(node))return true;
      if(node.nodeType===1&&[...this.rowParts].some(part=>node.contains(part)))return true;
    }
    return false;
  }
  private mark(records:MutationRecord[]){
    if(records.length){this.dirty=true;if(!this.edited)this.edited=records.some(r=>this.ordinary(r));}
  }
  private observe(batch:Batch){
    this.mutations?.disconnect();this.dirty=false;this.edited=false;
    this.rowParts=new Set(batch.rows.flatMap(r=>[r.button.parentElement!,r.button,r.menu]));
    this.mutations=new MutationObserver(records=>this.mark(records));
    this.mutations.observe(batch.list,{childList:true,characterData:true,subtree:true});
  }
  private drain(){if(this.mutations)this.mark(this.mutations.takeRecords());}
  private replan(batch:Batch){
    const order=titlePlan(batch.rows.map(r=>r.button.firstElementChild?.textContent??''),this.expanded?this.hints:undefined);
    const seen=new Set([...this.excluded,...this.visited]),hits=order.order.slice(0,order.matches);
    const remaining=order.order.filter(i=>!seen.has(i)),position=remaining.indexOf(this.positioning?.index??-1);
    // 스크롤을 시작한 후보는 검증된 기존 접두부에 있다. 새 제목 후보는 그 뒤부터 반영한다.
    if(position>0)remaining.unshift(remaining.splice(position,1)[0]);
    this.plan={order:[...this.visited,...remaining],matches:hits.filter(i=>!this.excluded.has(i)).length};
  }
  summary(token:string,includeTitle=false){return this.owned(token)?{picked:this.picked,matches:this.plan.matches,source:this.visited.at(-1)??null,
    sourcePriority:this.priority,...(includeTitle?{title:this.lastTitle}:{})}:null;}
  diagnostics(token:string):PickerDiagnostics|null{
    if(!this.bound(token)||!this.d.defaultView)return null;
    const old=this.batch!,actual=snapshot(this.d,true),cur=actual&&this.context(actual.list,true)?actual:null,batch=cur??old,
      busy=cur?.busy??false,n=busy?old.rows.length:batch.rows.length,view=viewport(this.d,batch.list);
    const shownCount=cur&&!busy?cur.rows.reduce((count,r)=>{const g=shown(r.button.getBoundingClientRect(),view);return count+Number(g.width>0&&g.height>0);},0):0;
    const index=this.inPreview?this.visited.at(-1):this.plan.order[this.picked];
    return {loaded:n,visible:shownCount,visited:this.picked,cursor:index===undefined?0:index+1,titleMatches:this.plan.matches,scrolls:this.scrolls,
      candidateScroll:this.scrollState,...dimensions(batch.list),busy,previousRows:this.previousRows,currentRows:n,appended:this.appended,
      rebuilt:this.rebuilt,retained:this.retained,reason:this.reason};
  }
  // 요청 한정 객체가 유지된 경우와 순서가 보존된 복합 서명 재구성만 허용한다.
  private async reconcile(token:string,live:()=>boolean):Promise<Rebind>{
    this.drain();const old=this.batch;if(!old||!this.bound(token)||!live())return 'return-expired';
    const cur=snapshot(this.d,this.expanded);if(!cur||!this.context(cur.list,true))return 'unsafe-list';
    if(cur.busy){this.bottomProof='';this.reason='list-loading';return 'loading';}
    if(this.context(cur.list)&&cur.list===old.list&&sameRows(old,cur)&&!this.dirty&&!old.busy)return 'same-list';
    if(!this.expanded)return 'unsafe-list';
    if(cur.rows.length<old.rows.length)return 'changed-rows';
    const samePrefix=this.context(cur.list)&&cur.list===old.list&&old.rows.every((r,i)=>r.button===cur.rows[i].button&&r.menu===cur.rows[i].menu);
    let latest:Batch=cur,hashes:Promise<string[]|null>|null=null;
    // 최초 대기 중에는 새 목록 객체로 임의 교체하지 않는다. 조회 당시와 같은 목록이 준비되어야 한다.
    if(!old.rows.length&&old.list!==cur.list)return 'unsafe-list';
    if(!samePrefix||this.edited){
      const watcher=new MutationObserver(()=>{changed=true;});let changed=false;
      watcher.observe(cur.list,{childList:true,characterData:true,attributes:true,subtree:true});
      try{
        hashes=stamps(cur,token);
        const [before,after]=await Promise.all([this.signatures,hashes]);
        if(!live()||!this.bound(token)||this.batch!==old)return 'return-expired';
        if(!before||!after||new Set(before).size!==before.length||new Set(after).size!==after.length)return 'ambiguous-rows';
        const keys=new Set(after);if(before.some(key=>!keys.has(key)))return 'changed-rows';
        if(before.some((key,i)=>after[i]!==key))return 'reordered-rows';
        // await 중 취소/가림/또 다른 렌더를 통과시키지 않는다. busy 전환은 다음 관찰로 미룬다.
        const check=snapshot(this.d,true);
        if(check?.busy&&this.context(check.list,true))return 'loading';
        if(!check||check.list!==cur.list||!this.context(check.list,true)||!sameRows(check,cur)||changed||watcher.takeRecords().length)return 'changed-rows';
        latest=check;
      }finally{watcher.disconnect();}
    }
    if(!live()||!this.bound(token)||this.batch!==old)return 'return-expired';
    const appended=latest.rows.length>old.rows.length,rebuilt=!samePrefix;
    if(appended||rebuilt)this.previousRows=old.rows.length;
    this.appended||=appended;this.rebuilt||=rebuilt;
    this.room=latest.list.closest('[data-chat-room]');this.region=latest.list.closest('main');
    this.batch=latest;this.signatures=hashes??(samePrefix&&latest.rows.length===old.rows.length&&!old.busy?this.signatures:stamps(latest,token));
    this.observe(latest);this.replan(latest);
    if(appended||rebuilt)this.bottomProof='';
    if(rebuilt&&this.positioning)this.positioning.rebuilt=true;
    this.reason=appended?'rows-appended':rebuilt?'list-rebuilt':'list-ready';return rebuilt?'rebuilt-list':'same-list';
  }
  async returned(token:string,live:()=>boolean=()=>true):Promise<Rebind>{
    if(!this.inPreview||!this.expanded||!this.bound(token)||!live())return 'return-expired';
    const result=await this.reconcile(token,live);
    if((result==='same-list'||result==='rebuilt-list')&&this.bound(token)&&live()){
      this.inPreview=false;this.retained=Math.abs(this.batch!.list.scrollTop-this.previewTop)<=1;this.scrollState='none';
    }else if(result!=='loading')this.reason=result;
    return result;
  }
  async ready(token:string,live:()=>boolean=()=>true){
    if(!live()||!this.bound(token))return false;
    if(!this.expanded||this.inPreview)return this.valid(token);
    const result=await this.reconcile(token,live);this.reason=result==='loading'?'list-loading':result==='same-list'?this.reason:result;
    return live()&&this.bound(token)&&(result==='same-list'||result==='rebuilt-list'||result==='loading');
  }
  reviewedMenu(token:string,old:string):Element|null{
    if(!this.reviewing||!this.inPreview||!this.valid(token)||this.lastTitle!==old)return null;
    const row=this.batch!.rows[this.visited.at(-1)!];
    return row&&row.button.firstElementChild?.textContent?.trim()===old?row.menu:null;
  }
  reflected(token:string,expected:string){
    if(!this.owned(token)||!this.inPreview||!this.batch||!this.picked)return false;
    const row=this.batch.rows[this.visited.at(-1)!],cur=snapshot(this.d);
    return !!cur&&cur.list===this.batch.list&&sameRows(cur,this.batch)&&row.button.firstElementChild?.textContent?.trim()===expected;
  }
  wasList(token:string,e:Element){return this.owned(token)&&this.inPreview&&this.batch?.list===e;}
  cancel(){
    this.mutations?.disconnect();this.mutations=null;clearTimeout(this.expiry);this.lastTitle=null;this.hints=[];this.visited=[];this.excluded.clear();
    this.plan={order:[],matches:0};this.batch=null;this.token='';this.signatures=null;this.inPreview=false;this.dirty=false;this.edited=false;
    this.positioning=null;this.bottomProof='';this.retained=null;this.appended=false;this.rebuilt=false;this.scrollState='none';this.reason='idle';
    this.room=null;this.region=null;this.roomMark=null;this.rowParts.clear();
  }
  begin(token:string,expanded=false,hint?:string|string[],reviewing=false,recheck=false){
    const budget=recheck&&this.token===token?{scrolls:this.scrolls,started:this.started,last:this.last}:null;
    this.cancel();this.reviewing=reviewing;this.expanded=expanded;const batch=snapshot(this.d,expanded);if(!batch)return false;
    this.room=batch.list.closest('[data-chat-room]');this.region=batch.list.closest('main');this.roomMark=this.room?.getAttribute('data-chat-room')??null;
    this.hints=(Array.isArray(hint)?hint:hint?[hint]:[]).filter(s=>s.length<=120);
    this.replan(batch);this.batch=batch;this.token=token;this.scrolls=budget?.scrolls??0;this.seen=new WeakSet();this.priority=false;
    this.previousRows=batch.rows.length;this.reason=batch.busy?'list-loading':'list-ready';
    this.observe(batch);this.signatures=expanded?stamps(batch,token):null;this.started=budget?.started??this.now();this.picked=0;this.last=budget?.last??-Infinity;
    if(!this.expanded)this.expiry=setTimeout(()=>this.cancel(),60000);return true;
  }
  async afterTitle(token:string,hints:string[],live:()=>boolean){
    if(!this.inPreview||!this.expanded||!this.picked||!this.owned(token)||!live())return false;
    const rejected=[...new Set([...this.excluded,...this.visited.slice(0,-1)])],previous=this.batch;
    const before=await this.signatures;
    if(!before||this.batch!==previous||!this.owned(token)||!live()||!this.begin(token,true,hints,true,true))return false;
    if(!rejected.length)return !this.batch?.busy;
    const current=this.batch,after=await this.signatures;
    if(!after||!current||this.batch!==current||!live()||!this.valid(token))return false;
    for(const i of rejected){
      const key=before[i],index=after.indexOf(key);
      if(!key||before.indexOf(key)!==before.lastIndexOf(key)||index<0||index!==after.lastIndexOf(key))return false;
      this.excluded.add(index);
    }
    this.replan(current);return true;
  }
  owned(token:string){this.drain();return (!this.dirty||this.inPreview)&&this.bound(token);}
  valid(token:string){
    this.drain();const old=this.batch;if(!old||this.dirty||!this.bound(token))return false;
    const cur=snapshot(this.d,this.expanded);return !!cur&&!cur.busy&&cur.list===old.list&&this.context(cur.list)&&sameRows(old,cur);
  }

  private result<T extends PickResult>(code:T,reason:string):T{this.reason=reason;return code;}
  private move(index:number,list:Element,desired:number,geometry:string):PickResult{
    const win=this.d.defaultView,dim=dimensions(list);
    if(!win||!this.expanded||!list.isConnected||!this.context(list)||!['auto','scroll','overlay'].includes(win.getComputedStyle(list).overflowY))
      return this.result('unsafe','unverified-scrollport');
    const top=Math.max(0,Math.min(dim.scrollHeight-dim.clientHeight,desired)),
      state=[index,Math.round(dim.scrollTop),Math.round(top),dim.scrollHeight,dim.clientHeight,geometry].join(':');
    if(this.positioning?.index!==index)this.positioning={index,rebuilt:false,tried:new Map()};
    const motion=this.positioning,attempts=motion.tried.get(state)??0;
    // 위치가 초기화된 정상 재마운트는 같은 스크롤을 한 번 복구하되, 반복되는 무진행 재마운트는 멈춘다.
    if(Math.abs(top-dim.scrollTop)<.5||attempts>0&&(!motion.rebuilt||attempts>=2)){this.scrollState='stalled';return this.result('stalled','scroll-no-progress');}
    motion.tried.set(state,attempts+1);motion.rebuilt=false;this.scrollState=index<0?'bottom':'candidate';this.last=this.now();this.scrolls++;
    // 페이지·프레임·패널이 아닌, 방금 확인한 바로 그 목록의 세로 위치만 바꾼다.
    list.scrollTop=top;return this.result('scrolling',index<0?'moving-to-loaded-bottom':'positioning-candidate');
  }
  next(token:string,ordinal:number):PickResult{
    if(!this.valid(token)||ordinal!==this.picked||(!this.expanded&&this.picked>=6))return this.result('unsafe','request-or-list-changed');
    // 시각은 마지막 실제 동작에서만 갱신한다. DOM 추가·재마운트나 대기 폴링은 간격을 다시 시작하지 않는다.
    if(this.now()-this.last<MIN_GAP)return this.result(this.expanded?'waiting-gap':'unsafe',this.positioning?'waiting-for-layout':'click-gap');
    const {list,rows}=this.batch!,index=this.plan.order[ordinal],row=rows[index],w=this.d.defaultView;
    if(!w)return this.result('unsafe','window-unavailable');
    if(!row){
      if(!this.expanded)return this.result('end','loaded-end');
      const m=dimensions(list);
      if(m.remaining>1)return this.move(-1,list,m.scrollHeight-m.clientHeight,'bottom');
      const fingerprint=[rows.length,m.scrollHeight,m.clientHeight,Math.round(m.scrollTop)].join(':');
      if(this.bottomProof!==fingerprint){this.bottomProof=fingerprint;this.scrollState='bottom';return this.result('settling','rechecking-loaded-bottom');}
      this.scrollState='complete';return this.result('end','stable-loaded-bottom');
    }
    this.bottomProof='';
    const b=row.button;if(this.seen.has(b)||!b.isConnected||b.parentElement?.parentElement!==list||!visible(b)||!this.d.elementFromPoint)
      return this.result('unsafe','candidate-unavailable');
    const v=viewport(this.d,list),box=b.getBoundingClientRect(),g=shown(box,v);
    if(g.width<2||box.bottom<=box.top||v.bottom-v.top<2)return this.result('unsafe','invalid-body-geometry');
    const required=Math.min(box.bottom-box.top,v.bottom-v.top);
    if(this.expanded&&v.bounded&&g.height<required-.5){
      // 잘린 아래쪽 몇 픽셀을 누르지 않는다. 현재 본문을 실제 scrollport의 중앙에 맞춘 뒤 별도 관찰에서 다시 검사한다.
      const center=(box.top+box.bottom-v.top-v.bottom)/2,desired=list.scrollTop+center;
      const max=Math.max(0,list.scrollHeight-list.clientHeight);
      if(Math.abs(Math.max(0,Math.min(max,desired))-list.scrollTop)>=.5||g.height<Math.min(required,12))
        return this.move(index,list,desired,[Math.round(box.top),Math.round(box.bottom),Math.round(v.top),Math.round(v.bottom)].join(':'));
    }
    if(g.height<2)return this.result('unsafe','body-not-visible');
    const actual=this.d.elementFromPoint((g.left+g.right)/2,(g.top+g.bottom)/2);
    if(!actual||!b.contains(actual)||row.menu.contains(actual))return this.result('unsafe','body-hit-blocked');
    const title=b.firstElementChild?.textContent?.trim();this.lastTitle=this.expanded&&title&&title.length<=120?title:null;
    this.priority=!!(this.lastTitle&&this.hints.includes(this.lastTitle));this.previewTop=list.scrollTop;
    this.inPreview=this.expanded;this.seen.add(b);this.visited.push(index);this.picked++;this.last=this.now();
    this.scrollState=this.positioning?.index===index?'positioned':'visible';this.positioning=null;
    this.reason='preview-selected';b.click();return 'picked';
  }
  async nextReady(token:string,ordinal:number,live:()=>boolean=()=>true):Promise<PickResult>{
    if(!this.bound(token)||!live()||ordinal!==this.picked||this.expanded&&this.inPreview)return this.result('unsafe','request-changed');
    if(this.expanded&&!this.inPreview){
      const status=await this.reconcile(token,live);
      if(!this.bound(token)||!live())return this.result('unsafe','request-changed');
      if(status==='loading')return this.result('loading','list-loading');
      if(status!=='same-list'&&status!=='rebuilt-list')return this.result('unsafe',status);
    }
    return this.next(token,ordinal);
  }
}
