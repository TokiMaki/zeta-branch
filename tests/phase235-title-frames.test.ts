// @vitest-environment jsdom
import {afterEach,expect,it,vi} from 'vitest';
import {webcrypto} from 'node:crypto';
import {overlayCode} from '../src/zeta/titleOverlay';
import {titleFrames,safeFrameNote} from '../src/zeta/titleFrames';
import {evidence} from '../src/product/identity';
import type {FrameCapture} from '../src/domain/message/model';
afterEach(()=>{vi.unstubAllGlobals();vi.resetModules();document.body.replaceChildren();});
it.each(['removed','pending','duplicate','expired','srcdoc','foreign'])('현재 문서·창에 결속한 제목 전용 표본: %s',mode=>{
  const f=document.createElement('iframe'),extra=document.createElement('iframe');document.body.append(f,extra);
  const sample={until:Date.now()+5000,tokens:new Set(['original']),bindings:new Map([['original',f]]),documents:new Map([['original','doc']])};
  extra.src='https://static.invalid/support';
  if(['removed','pending','duplicate'].includes(mode)){
    sample.tokens.add('other');sample.documents.set('other',mode==='duplicate'?'doc':'other');
    if(mode==='removed'){sample.bindings.set('other',extra);extra.remove();}
    if(mode==='duplicate')sample.bindings.set('other',f);
  }
  if(mode==='expired')sample.until=Date.now()-1;
  if(mode==='srcdoc')extra.srcdoc='<p></p>';
  const v=titleFrames(document,sample,'doc',()=>true);
  expect(v.bound).toBe(mode==='removed'||mode==='foreign');expect(v.numbers.frames).toBe(mode==='removed'?1:2);
});
it('진단은 숫자·불리언과 허용한 코드만 조립한다',()=>{
  const v={frames:2,candidates:1,bindings:1,unresolved:0,originalConnected:true,occluded:true,opener:'private',secret:'sensitive',url:'https://static.invalid/'};
  expect(safeFrameNote(v)).toBe(' (iframe=2, 대상 후보=1, 유효 바인딩=1, 미확인=0, 원본 연결=true, 가림=true)');
  expect(safeFrameNote({...v,frames:'2'})).toBe('');expect(safeFrameNote({...v,unresolved:NaN})).toBe('');
});
it('가린 자식 증명은 같은 요청의 미리보기 정상 ID를 매번 DOM에서 다시 읽는다',async()=>{
  const iframe=document.createElement('iframe');document.body.append(iframe);const doc=iframe.contentDocument!;
  const rows=(chat:boolean,shift=0)=>{doc.body.innerHTML=Array.from({length:5},(_,i)=>{const id='example-'+(1700000000000+i+shift)+'-Ab12';return '<div data-index="'+i+'" '+(chat?'data-key="message-'+id:'data-message-id="'+id)+'">본문</div>';}).join('');};
  rows(false);let handler:((m:Record<string,unknown>,s:{id:string},cb:(v:{ok:boolean;value:unknown})=>void)=>boolean)|undefined;
  vi.stubGlobal('window',doc.defaultView);vi.stubGlobal('document',doc);vi.stubGlobal('location',new URL('https://frame.pingpong.ai/sample'));
  vi.stubGlobal('crypto',webcrypto);vi.stubGlobal('chrome',{runtime:{id:'ext',onMessage:{addListener:(f:typeof handler)=>{handler=f;}}}});
  const send=(kind:string,fields={})=>new Promise<unknown>(done=>{if(!handler?.({protocol:'zeta-branch-runtime-1',kind,run:'local',...fields},{id:'ext'},v=>done(v.value)))done(null);});
  try{await import('../src/entrypoints/content/index');const cap=await send('capture',{force:true}) as {capture:FrameCapture};const marks=evidence(cap.capture);
    expect(marks).toHaveLength(5);expect(await send('saved-guard',{since:Date.now()-1,until:Date.now()+30000})).toBe(true);
    expect(await send('saved-title-proof',{marks})).toBe(true);
    expect(await send('saved-title-proof',{marks,detail:true})).toBe(true);expect(await send('saved-title-proof',{marks,run:'other',detail:true})).toBe('child-request');expect(await send('saved-title-proof',{marks,run:'other'})).toBe(false);
    for(const row of doc.querySelectorAll<HTMLElement>('[data-index]'))row.dataset.index=String(Number(row.dataset.index)*2);
    const sparse=evidence(((await send('capture',{force:true})) as {capture:FrameCapture}).capture);
    expect(await send('saved-title-proof',{marks:sparse,exactSubset:true})).toBe(true);
    expect(await send('saved-title-proof',{marks:sparse.slice(1),exactSubset:true})).toBe(false);
    rows(true);expect(await send('saved-title-proof',{marks})).toBe(false);expect(await send('saved-title-proof',{marks,detail:true})).toBe('child-screen');
    rows(false,8);expect(await send('saved-title-proof',{marks})).toBe(false);expect(await send('saved-title-proof',{marks,detail:true})).toBe('child-id-different');
    rows(false,3);expect(await send('saved-title-proof',{marks,detail:true})).toBe('child-id-insufficient');
    rows(false);expect(await send('saved-title-proof',{marks:marks.slice(0,1)})).toBe(false);expect(await send('saved-title-proof',{marks:marks.slice(0,1),detail:true})).toBe('child-marks');
    const notice=doc.createElement('div');notice.setAttribute('role','alertdialog');doc.body.append(notice);expect(await send('saved-title-proof',{marks,detail:true})).toBe('child-notice');
  }finally{await send('stop');}
});

it.each(['private-room-title','https://private.invalid/','<aside>','top-membership','child-id-different',null,false,{reason:'unsafe'}])('외부 응답을 실패 사유에 그대로 붙이지 않는다: %s',value=>{
  expect(overlayCode('top',value)).toBe(value==='top-membership'?value:'top-response');
  expect(overlayCode('child',value)).toBe(value==='child-id-different'?value:'child-response');
});
