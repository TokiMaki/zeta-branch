// @vitest-environment jsdom
import {act} from 'react';
import {createRoot} from 'react-dom/client';
import {expect,it,vi} from 'vitest';
import {Product} from '../src/ui/product/Product';
import {apply,KEY,parseBook} from '../src/product/model';
import {evidence} from '../src/product/identity';
import {setup} from './backgroundFixture';

it('실제 Product → 선택·책갈피 → saved-start: 자식이 있는 부모 노드를 선택해도 선택한 방 UUID가 목적지다',async()=>{
  const x=await setup(),v=(await x.panel()).value!,marks=evidence(v.capture),hash=(n:number)=>n.toString(16).padStart(64,'0');
  let book=apply(parseBook(undefined),{kind:'root',name:'시각 검증',title:'원본 A',marks,roomKey:hash(91001)},10000);
  for(let i=1;i<=4;i++){
    const p=book.plots[0],parent=p.nodes.at(-1)!,dest=marks.map(m=>({...m,h:hash(1000*i+m.i)}));
    book=apply(book,{kind:'branch',plot:p.id,parent:parent.id,title:'',choice:'',autoSlot:crypto.randomUUID(),marks:dest,
      binding:{id:crypto.randomUUID(),confirmed:true,sourceAt:10000+i,anchor:14,shape:'observed-tail',basis:'indirect-contextmenu',source:parent.marks,dest,sourceRoomKey:parent.roomKey,destRoomKey:hash(91001+i)}},10000+i);
  }
  const p=book.plots[0],target=p.nodes[2];
  book=apply(book,{kind:'scene',plot:p.id,node:target.id,title:'C의 책갈피',memo:'보존',proof:{index:18,idHash:hash(2018),textHash:hash(8018)},witness:target.marks.slice(0,3)},10010);
  const before=structuredClone(book),checkpoint=book.plots[0].scenes[0].id;
  Object.assign(chrome.storage.local,{get:async()=>({[KEY]:book})});
  Object.assign(chrome.storage,{onChanged:{addListener:vi.fn(),removeListener:vi.fn()}});
  Object.assign(chrome.windows,{getCurrent:async()=>({id:1,focused:true})});
  const requests:{kind:string;node?:string;checkpoint?:string}[]=[];
  Object.assign(chrome.runtime,{sendMessage:async(m:typeof requests[number])=>{
    requests.push(m);if(m.kind.startsWith('saved-'))return {ok:true,value:{stage:'manual-menu',count:0}};
    return x.send(m,{id:'ext',url:'chrome-extension://ext/sidepanel.html'});
  }});
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);
  const host=document.createElement('div'),root=createRoot(host),view={...v,roomBlocked:undefined,roomKey:p.nodes[0].roomKey};
  const choose=async(label:string)=>{const el=host.querySelector('[aria-label="'+label+'"]');expect(el,label).toBeTruthy();
    await act(async()=>el!.dispatchEvent(new MouseEvent('click',{bubbles:true})));};
  const click=async(label:string)=>{const b=[...host.querySelectorAll('button')].find(el=>el.textContent===label);expect(b?.disabled,label).toBe(false);await act(async()=>b!.click());};
  const starts=()=>requests.filter(r=>r.kind==='saved-start');
  try{
    await act(async()=>root.render(<Product view={view} warning="" busy={false} refresh={()=>{}} toggle={()=>{}} diagnostics={()=>{}}/>));
    expect(host.querySelectorAll('.story-point, .tree [role=button]:not(.node)')).toHaveLength(0);expect(host.querySelectorAll('.node')).toHaveLength(5);
    await choose(target.title);expect(host.querySelector('.selected-story')?.textContent).toContain(p.nodes[1].title);expect(host.querySelector('.selected-story')?.textContent).toMatch(/14(번째|번)/);
    expect(starts()).toHaveLength(0);await click('이 대화로 이동');await act(async()=>vi.advanceTimersByTimeAsync(10));
    expect(starts()).toHaveLength(1);expect(starts()[0].node).toBe(target.id);expect(p.nodes.find(n=>n.id===starts()[0].node)?.roomKey).toBe(hash(91003));
    expect(starts()[0]).toMatchObject({expectedOrigin:p.nodes[0].id,expectedOriginDoc:view.frames.find(f=>f.frameId===view.selectedFrameId)!.documentId});
    await choose('C의 책갈피 · #18');expect(host.textContent).toContain('책갈피 · '+target.title);expect(starts()).toHaveLength(1);
    await click('이 책갈피로 이동');await act(async()=>vi.advanceTimersByTimeAsync(10));
    expect(starts()[1]).toMatchObject({node:target.id,checkpoint});expect(book).toEqual(before);expect(x.localSet).not.toHaveBeenCalled();
  }finally{await act(async()=>root.unmount());vi.useRealTimers();vi.unstubAllGlobals();vi.resetModules();}
});
