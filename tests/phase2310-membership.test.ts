// @vitest-environment jsdom
import {afterEach,expect,it} from 'vitest';
import {titlePortal} from '../src/zeta/titleOverlay';
import {membershipSample,safeMembership,safeMembershipPair} from '../src/zeta/titleMembership';
afterEach(()=>document.body.replaceChildren());
function scope(){
  const owner=document.createElement('section'),frame=document.createElement('iframe'),button=document.createElement('button');
  owner.append(button,frame);document.body.append(owner);return {owner,frame,button,probe:titlePortal(document,frame,owner,button)};
}
it.each(['inside','same-parent','detached'] as const)('포함 관계와 개별 조상 거리는 승인과 별개: %s',kind=>{
  const {owner,frame,probe}=scope();const box=document.createElement('div');if(kind==='inside')owner.append(box);else if(kind==='same-parent')document.body.append(box);
  const d=probe.read(box,'actions-menu',()=>[frame,null,box])!;expect(d.relation).toBe(kind==='inside'?'contains':kind==='same-parent'?'adjacent':'separate');
  expect(d.ownerToCommon).toBe(kind==='inside'?0:kind==='same-parent'?1:null);expect(d.menuToCommon).toBe(kind==='detached'?null:1);
  expect(d.hits.map(h=>h.member)).toEqual(['frame','empty','menu']);expect(probe.pinned()).toBe(false);
});
it('상위 최대 6단계, 알려진 태그·역할과 기존/신규만 남긴다',()=>{
  const {probe,owner}=scope();let el:Element=owner;for(let i=0;i<8;i++){const n=document.createElement('private-element');n.setAttribute('role','secret-role');el.append(n);el=n;}
  const box=document.createElement('aside');el.append(box);const d=probe.read(box,'actions-menu',()=>[])!;expect(d.parents).toHaveLength(6);
  expect(d.parents.every(p=>p.tag==='other'&&p.role==='other'&&p.age==='new'&&p.children===1)).toBe(true);expect(JSON.stringify(d)).not.toMatch(/private|secret/);
});
it('기준이 없는 현재 조회는 이전 입력이나 원래 버튼 소속을 추정하지 않는다',()=>{
  const box=document.createElement('aside');document.body.append(box);const d=membershipSample(document,box,'actions-menu')!;
  expect(d).toMatchObject({basis:'unbound',ownerConnected:null,frameConnected:null,relation:'unknown',hits:[],gates:{host:'unknown'}});expect(d.parents[0].age).toBe('unknown');
});
it('승인된 문서의 독립 프레임만 있으면 적중점은 관찰하되 소유권은 미확인이다',()=>{
  const {frame,owner}=scope();const box=document.createElement('aside');owner.append(box);const d=membershipSample(document,box,'actions-menu',undefined,{frame,hits:()=>[frame,box]})!;
  expect(d).toMatchObject({basis:'frame-only',frameConnected:true,ownerConnected:null,frameToCommon:1,menuToFrameCommon:1,relation:'unknown'});
  expect(d.hits.map(h=>h.member)).toEqual(['frame','menu']);expect(d.parents[0].age).toBe('unknown');
});
it('직전 입력 기준 원래 요소의 이탈을 따로 표시한다',()=>{
  const {probe,owner,button,frame}=scope(),box=document.createElement('div');document.body.append(box);button.remove();frame.remove();owner.remove();
  expect(probe.read(box,'actions-menu',()=>[])).toMatchObject({buttonConnected:false,ownerConnected:false,frameConnected:false,ownerHasFrame:false,ownerHasButton:false,gates:{owner:'disconnected'}});
});
it.each([null,undefined,{},[],{version:2}])('다른 버전이나 비표본은 복사하지 않는다: %j',v=>expect(safeMembership(v)).toBeNull());
it('출력 경계에서 자유 문자열, ID·좌표·큰 수·중첩 배열 오염을 제외한다',()=>{
  const malicious={version:1,basis:'PRIVATE',screen:'PRIVATE',gates:{host:'PRIVATE',raw:'PRIVATE'},id:'PRIVATE',parents:Array(9).fill({children:100000,tag:'PRIVATE',role:'PRIVATE',age:'PRIVATE',html:'PRIVATE'}),hits:Array(7).fill({member:'PRIVATE',x:123456,y:789}),ownerToCommon:9999};
  const d=safeMembershipPair({current:malicious,lastFailure:malicious});expect(JSON.stringify(d)).not.toMatch(/PRIVATE|123456|100000|9999/);expect(d.current!.hits).toHaveLength(5);
  expect(d.current!.parents).toHaveLength(6);expect(d.current!.parents[0].children).toBe(128);expect(d.current!.ownerToCommon).toBe(32);
});

it.each(['hit-global','hit-old','layer-kind','surface-reused','competing-layer','phase-change','hit-surface'])('허용된 중첩 계층 거부 코드만 복사한다: %s',reason=>{
 const out=safeMembership({version:1,newDepth:400,gates:{nested:reason},hits:[{layer:999},{layer:-1},{layer:'sensitive'}]})!;
 expect(out.newDepth).toBe(7);expect(out.gates.nested).toBe(reason);expect(out.hits.map(x=>x.layer)).toEqual([7,null,null]);
 expect(safeMembership({version:1,gates:{nested:'sensitive'}})?.gates.nested).toBe('unknown');
});
