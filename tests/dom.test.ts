// @vitest-environment jsdom
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { webcrypto } from 'node:crypto';
import { captureFrame, scrollVerified, isRelevantMutation, activatedSlide } from '../src/zeta/capture';
import {evidence} from '../src/product/identity';
import { fingerprint } from '../src/domain/message/model';
import {branchSample,compareBranch} from '../src/domain/branch/diagnostics';
import {sameLiveAnswer} from '../src/domain/branch/answer';

const topSite = new URL('https://zeta-ai.io/');
const childSite = new URL('https://frame.pingpong.ai/synthetic#synthetic-fragment');
const id = 'example-1700000000000-Ab12';
const chatKey = 'message-' + id;
const origin = (html: string) => {
  const frame = document.createElement('iframe');
  // about:blank 테스트 문서만 생성한다. 실제 호스트로 요청을 보내지 않는다.
  document.body.append(frame);
  const doc = frame.contentDocument!;
  doc.body.innerHTML = html;
  return doc;
};
beforeAll(() => vi.stubGlobal('crypto', webcrypto));
afterAll(() => vi.unstubAllGlobals());
afterEach(() => { document.body.replaceChildren(); vi.restoreAllMocks(); });

describe('프레임 판정', () => {
  it('호스트만 맞는 최상위 문서와 타 사이트에서 수집하지 않는다', async () => {
    document.body.innerHTML = '<div data-index="0" data-key="anything">private</div>';
    expect((await captureFrame(document, childSite)).screen).toBe('not-connected');
    expect((await captureFrame(origin(''), new URL('https://example.org/'))).screen).toBe('not-connected');
    expect((await captureFrame(document, topSite)).screen).toBe('main');
  });
  it('준비 중인 빈 문서와 준비된 미확인 문서를 나눈다', async () => {
    const doc = origin('');
    vi.spyOn(doc, 'readyState', 'get').mockReturnValue('loading');
    expect((await captureFrame(doc, childSite)).screen).toBe('loading');
    vi.spyOn(doc, 'readyState', 'get').mockReturnValue('complete');
    expect((await captureFrame(doc, childSite)).screen).toBe('unknown');
    // 관찰된 특수 행만 있는 채팅은 일반 메시지 0개이지만, 미확인 빈 iframe과는 다르다.
    doc.body.innerHTML='<div data-index="0" data-key="abcde-fghij">synthetic</div>';
    const ready=await captureFrame(doc,childSite);expect(ready.screen).toBe('chat');expect(ready.rows[0].special).toBe(true);expect(evidence(ready)).toHaveLength(0);
  });
  it('숨은 프레임과 동시에 보이는 이질적인 목록을 선택하지 않는다', async () => {
    const doc = origin('<div data-key="bad" data-index="0"></div><div data-message-id="also" data-index="1"></div>');
    expect((await captureFrame(doc, childSite)).screen).toBe('unknown');
    doc.defaultView!.frameElement!.setAttribute('hidden', '');
    const state = await captureFrame(doc, childSite);
    expect(state.visible).toBe(false);
    expect(state.rows).toEqual([]);
  });
  it('같은 인덱스가 중복되면 서로 다른 메시지로 합치지 않는다', async () => {
    const doc = origin('<div data-message-id="a" data-index="3"></div><div data-message-id="b" data-index="3"></div>');
    expect((await captureFrame(doc, childSite)).screen).toBe('unknown');
  });
});

describe('화면에 있는 메시지 행', () => {
  it('분기 복제는 좌표와 후보 수가 달라도 선택 본문으로 판단하고 재수집은 같은 상태를 요구한다',async()=>{
    const sample=async(dest:boolean,count:number,change='')=>{
      const shift=dest?2:0;
      const html=Array.from({length:15},(_,j)=>{
        const index=17+j,body='본문 '+(index-shift);
        const text=change==='본문'&&index===31?'다른 답변':body;
        const slides=Array.from({length:count},(_,n)=>{
          const active=n===count-1||change==='복수'&&index===31;
          return '<div class="swiper-slide'+(active?' swiper-slide-active':'')+'">'+(active?text:'다른 후보')+'</div>';
        }).join('');
        const key='message-example-'+(1700000000000+index+(dest?100:0))+'-Ab12';
        return '<div data-key="'+key+'" data-index="'+index+'">'+(count?'<div class="swiper-wrapper">'+slides+'</div>':text)+'</div>';
      }).join('');
      const capture=await captureFrame(origin(html),childSite);
      return branchSample(capture,{root:'top',documentId:dest?'C':'B',frameId:1,session:'session'},Date.now())!;
    };
    const sources=await Promise.all([0,1,3].map(n=>sample(false,n)));
    const targets=await Promise.all([0,1,3].map(n=>sample(true,n)));
    const compare=(a:typeof sources[number],b:typeof targets[number])=>compareBranch(a,b,29,'direct',false,true,true,false,true);
    for(const a of sources)for(const b of targets){
      expect(compare(a,b)).toMatchObject({candidate:true,mappedAnchor:31,commonPairs:13});
      const l=a.capture.rows[12],r=b.capture.rows[14];
      expect(sameLiveAnswer(l,r)).toBe(l.slideCount===r.slideCount);
    }
    for(const change of ['본문','복수'])expect(compare(sources[2],await sample(true,3,change)).candidate).toBe(false);
  });
  it('활성 슬라이드의 지문만 반환하고 비표시 행과 원문은 제외한다', async () => {
    const doc = origin('<div data-key="' + chatKey + '" data-index="9"><div class="swiper-wrapper">' +
      '<div class="swiper-slide">discarded story</div>' +
      '<div class="swiper-slide swiper-slide-active">synthetic chosen</div></div></div>' +
      '<div data-key="hidden" data-index="2" hidden>private</div>');
    const state = await captureFrame(doc, childSite);
    expect(state.screen).toBe('chat');
    expect(state.rows).toHaveLength(1);
    expect(state.rows[0]).toMatchObject({ index: 9, textHash: await fingerprint('synthetic chosen'),
      textLength: 16, slideCount: 2, activeSlide: true, normalized: true });
    const serialized = JSON.stringify(state);
    for (const raw of [chatKey, id, 'discarded story', 'synthetic chosen', childSite.hash, childSite.host]) {
      expect(serialized).not.toContain(raw);
    }
  });
  it('같은 식별값은 인덱스와 무관하게 대응하고 선택 슬라이드가 없으면 지문을 유보한다', async () => {
    const live = origin('<div data-key="' + chatKey + '" data-index="57">' +
      '<div class="swiper-wrapper"><div>not selected</div></div></div>');
    const preview = origin('<div data-message-id="' + id + '" data-index="2">other</div>');
    const a = await captureFrame(live, childSite), b = await captureFrame(preview, childSite);
    expect(a.screen).toBe('chat');
    expect(b.screen).toBe('preview');
    expect(a.rows[0]?.normalized).toBe(true);
    expect(b.rows[0]?.normalized).toBe(true);
    expect(a.rows[0]?.idHash).toBe(await fingerprint(id));
    expect(b.rows[0]?.idHash).toBe(a.rows[0]?.idHash);
    expect(a.rows[0]?.textHash).toBeNull();
    expect(a.warnings.length).toBeGreaterThan(0);
  });
});

describe('이어하기 목록', () => {
  const list = (html: string, busy = false) => {
    document.body.innerHTML = '<div data-testid="saved-room-list-scroll" aria-busy="' + busy + '">' + html + '</div>';
  };
  const option = (time: string) => '<div><button><span>합성 제목</span><span>' + time +
    '<span>·</span> 같은 미리보기</span></button><button aria-expanded="false">메뉴</button></div>';
  it('상대 시간과 더보기 버튼을 제외하고 중복 표시한다', async () => {
    list(option('지금') + option('하루 전'));
    const state = await captureFrame(document, topSite);
    expect(state.screen).toBe('saved-rooms');
    expect(state.rooms).toHaveLength(2);
    const previewHash = await fingerprint('같은 미리보기');
    for (const room of state.rooms) expect(room).toMatchObject({
      title: '합성 제목', previewHash, titleDuplicate: true, previewDuplicate: true, selectable: true
    });
  });
  it('구분자가 없으면 상대 시간을 지문으로 오인하지 않고 로딩 목록은 읽지 않는다', async () => {
    list('<div><button><span>독립 제목</span><span>어제</span></button></div>');
    const state = await captureFrame(document, topSite);
    expect(state.rooms[0]).toMatchObject({ selectable: false, previewHash: null, previewDuplicate: false });
    list(option('지금'), true);
    expect(await captureFrame(document, topSite)).toMatchObject({ screen: 'loading', rooms: [] });
  });
});

it('관찰된 행에 활성 표시를 추가한 변화만 슬라이드 전환으로 센다', () => {
  document.body.innerHTML = '<div data-index="2" data-key="sample"><div class="swiper-slide"></div></div><aside></aside>';
  const observer = new MutationObserver(() => {});
  observer.observe(document.body, { attributes: true, attributeOldValue: true, subtree: true });
  const slide = document.querySelector('.swiper-slide')!, aside = document.querySelector('aside')!;
  slide.classList.add('swiper-slide-active');
  aside.classList.add('swiper-slide-active');
  const [rowEvent, unrelatedEvent] = observer.takeRecords();
  observer.disconnect();
  expect(isRelevantMutation(rowEvent!)).toBe(true);
  expect(activatedSlide(rowEvent!)).toBe(true);
  expect(isRelevantMutation(unrelatedEvent!)).toBe(false);
  expect(activatedSlide(unrelatedEvent!)).toBe(false);
});

it('정상 형제에서 모드를 확인한 목록만 누락·빈 속성 및 미확인 마지막 행을 진단한다',async()=>{
  const doc=origin('<div data-index="2" data-key="'+chatKey+'">known</div>'+
    '<div data-index="3" data-key="">empty</div>'+
    '<div data-index="4"><div class="swiper-wrapper"><div class="swiper-slide-active">absent</div></div></div>'+
    '<div data-index="5" data-key="sensitive-secret"><div class="swiper-wrapper"><div class="swiper-slide-active">test body</div></div></div>'+
    '<div data-index="6">not a confirmed message row</div>');
  const result=await captureFrame(doc,childSite);
  expect(result.rows.map(r=>r.index)).toEqual([2,3,4,5]);
  expect(result.rows[0]).not.toHaveProperty('idDiagnostic');
  expect(result.rows[1].idDiagnostic).toMatchObject({attributePresent:true,empty:true,reason:'empty-value'});
  expect(result.rows[2].idDiagnostic).toMatchObject({attributePresent:false,empty:false,reason:'missing-attribute'});
  expect(result.rows[3]).toMatchObject({activeSlide:true,textHash:await fingerprint('test body'),normalized:false,special:false,idHash:null});
  expect(JSON.stringify(result)).not.toMatch(/sensitive|secret|test body|confirmed message/);
});
it('일반 미확인 행 32개로 진단 개수를 제한하고 마지막 행을 남긴다',async()=>{
  const doc=origin(Array.from({length:40},(_,i)=>'<div data-index="'+i+'" data-key="?">x</div>').join(''));
  const result=await captureFrame(doc,childSite);
  expect(result.rows.filter(r=>r.idDiagnostic)).toHaveLength(32);
  expect(result.rows[7].idDiagnostic).toBeUndefined();expect(result.rows[39].idDiagnostic).toBeDefined();
});

describe('사용자가 선택한 체크포인트 행으로 단발 스크롤',()=>{
  async function fixture(){
    const d=origin(Array.from({length:6},(_,i)=>'<div data-index="'+i+'" data-key="message-example-170000000000'+i+'-Ab12">장면 '+i+'</div>').join(''));
    const c=await captureFrame(d,childSite),row=c.rows[5];const m=c.rows.map(r=>({i:r.index,h:r.idHash!}));
    const el=d.querySelector('[data-index="5"]') as HTMLElement,scroll=vi.fn();el.scrollIntoView=scroll;
    return {d,el,scroll,m,p:{index:5,idHash:row.idHash!,textHash:row.textHash!}};
  }
  it('인덱스+ID+선택 답변+대화 근거가 맞을 때 그 요소만 한 번 이동',async()=>{
    const x=await fixture();expect(await scrollVerified(x.d,childSite,x.m,x.p,()=>true)).toBe('moved');expect(x.scroll).toHaveBeenCalledTimes(1);
  });
  it('가상 목록 밖, 재생성 답변, ID 재발급, 다른 방은 탐색/선택하지 않는다',async()=>{
    const x=await fixture();expect(await scrollVerified(x.d,childSite,x.m.map(r=>({...r,h:'a'.repeat(64)})),x.p,()=>true)).toBe('unverified');
    x.el.textContent='다른 답변';expect(await scrollVerified(x.d,childSite,x.m,x.p,()=>true)).toBe('changed');
    x.el.setAttribute('data-key','message-example-1700000000009-Ab12');expect(await scrollVerified(x.d,childSite,x.m,x.p,()=>true)).toBe('changed');
    x.el.remove();expect(await scrollVerified(x.d,childSite,x.m,x.p,()=>true)).toBe('offscreen');expect(x.scroll).not.toHaveBeenCalled();
  });
  it('비동기 지문 대조 중 문서 전환 또는 캡처한 행 교체를 거부한다',async()=>{
    const x=await fixture();let checks=0;
    expect(await scrollVerified(x.d,childSite,x.m,x.p,()=>++checks===1)).toBe('unverified');
    let n=0;const out=await scrollVerified(x.d,childSite,x.m,x.p,()=>{if(++n===2)x.el.replaceWith(x.el.cloneNode(true));return true;});
    expect(out).not.toBe('moved');expect(x.scroll).not.toHaveBeenCalled();
  });
});
