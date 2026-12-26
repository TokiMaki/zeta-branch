import {expect,it,vi} from 'vitest';
import {apply,parseBook} from '../src/product/model';
import {advance,type Run} from '../src/product/savedJourney';
import {emptyCounts,type Dashboard} from '../src/application/observation';
import type {FrameCapture} from '../src/domain/message/model';
const hash=(k:number)=>k.toString(16).padStart(64,'0');
const marks=(n:number)=>[1,2,3,4].map(i=>({i,h:hash(n*100+i)}));
function setup(){
  let b=apply(parseBook(undefined),{kind:'root',name:'예시',title:'같은 제목',marks:marks(1)});
  let p=b.plots[0];b=apply(b,{kind:'branch',plot:p.id,parent:p.nodes[0].id,title:'다른 갈래',choice:'',marks:marks(2)});
  p=b.plots[0];const target=p.nodes[1];b=apply(b,{kind:'scene',plot:p.id,node:target.id,title:'장면',memo:'',witness:marks(2),proof:{index:3,idHash:hash(203),textHash:hash(43)}});
  const r:Run={token:'r',checkpoint:b.plots[0].scenes[0].id,target:target.id,root:'root',window:1,since:0,until:60000,count:0,phase:'pick',base:null,sample:null,pickedAt:0,found:null};
  let now=1000,live=true;const jump=vi.fn(async()=>'moved' as const),pick=vi.fn(async()=>'picked' as const);
  const io={now:()=>now,live:()=>live,valid:async()=>live,pick,jump,release:vi.fn(async()=>{})};
  function view(screen:'preview'|'chat'|'saved-rooms',doc='old',node=1):Dashboard{
    const cap:FrameCapture={screen,collectedAt:now,visible:true,contextHash:null,rooms:[],warnings:[],rows:marks(node).map(m=>({index:m.i,idHash:m.h,textHash:hash(40+m.i),textLength:2,slideCount:0,activeSlide:false,special:false,normalized:true}))};
    return {tabId:1,screen,capture:cap,events:[],warnings:[],observing:false,stats:emptyCounts(),selectedFrameId:screen==='saved-rooms'?0:2,frames:[
      {frameId:0,documentId:'root',visible:true,screen:screen==='chat'?'main':'saved-rooms'},{frameId:2,documentId:doc,visible:screen!=='saved-rooms',screen:screen==='chat'?'chat':'preview'}]};}
  return {b,r,view,io,go:(v:Dashboard)=>advance(r,v,b,io),time:(t:number)=>{now=t;},cancel:()=>{live=false;}};
}
it('같은 문구인 다른 후보를 지나 새 대상 미리보기 두 표본을 대조하고 실제 목적지 확인 후에만 스크롤한다',async()=>{
  const x=setup(),old=JSON.stringify(x.b),step=x.go,v=x.view;
  expect((await step(v('saved-rooms'))).stage).toBe('preview');
  x.time(2200);await step(v('preview','first',1));x.time(3400);expect((await step(v('preview','first',1))).stage).toBe('finding');
  x.time(4600);expect((await step(v('preview','first',1))).stage).toBe('preview');
  x.time(5800);expect((await step(v('preview','first',1))).stage).toBe('preview');expect(x.r.sample).toBeNull();
  x.time(7000);await step(v('preview','first',2));x.time(8200);expect((await step(v('preview','first',2))).stage).toBe('found');
  expect(x.io.jump).not.toHaveBeenCalled();expect((await step(v('preview','first',2))).stage).toBe('found');
  expect((await step(v('chat','dest',2))).stage).toBe('moved');expect(x.io.jump).toHaveBeenCalledWith('dest');expect(x.io.pick).toHaveBeenCalledTimes(2);expect(JSON.stringify(x.b)).toBe(old);
});
it.each(['old-hidden','stale','partial','changed-again','timeout','manual','limit','root','weak','wrong-arrival','unmatched'])('%s 증거로는 최종 이동할 수 없다',async mode=>{
  const x=setup(),v=x.view;await x.go(mode==='old-hidden'?v('saved-rooms'):v('preview','old',1));
  let a=v('preview',mode==='stale'||mode==='old-hidden'?'old':'new',2);x.time(2200);
  if(mode==='partial')a.capture!.rows=a.capture!.rows.slice(0,2);
  if(mode==='weak')a.capture!.rows[0].idHash=hash(101);
  if(mode==='root')a.frames[0].documentId='other';
  if(mode==='manual')x.cancel();if(mode==='limit'){x.r.count=6;x.r.phase='pick';}
  if(mode==='timeout')x.time(70000);if(mode==='stale')a=v('preview','old',1);
  await x.go(a);x.time(mode==='timeout'?71000:3400);
  if(mode==='changed-again')a=v('preview','newer',2);let result=await x.go(a);
  if(mode==='wrong-arrival'||mode==='unmatched'){expect(result.stage).toBe('found');result=await x.go(mode==='wrong-arrival'?v('chat','dest',1):v('preview','other',2));}
  expect(result.stage).not.toBe('found');expect(result.stage).not.toBe('moved');expect(x.io.jump).not.toHaveBeenCalled();
});
