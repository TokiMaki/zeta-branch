import {expect,it,vi} from 'vitest';
import {diagnoseUnknownId,safeDiagnostic} from '../src/domain/message/idDiagnostics';
import {CaptureReader} from '../src/zeta/captureReader';
import {Observation,emptyCounts,type Dashboard} from '../src/application/observation';
import {makeSafeExport} from '../src/application/panel';
import {snapshots} from '../src/storage/snapshots';
import type {FrameCapture} from '../src/domain/message/model';

it.each([
  [null,'missing-attribute'],['','empty-value'],['short','segment-count'],['x-example-1700000000000-Ab12','chat-prefix'],
  ['message-3xample-1700000000000-Ab12','name-segment'],['message-example-170000000000-Ab12','number-segment'],
  ['message-example-1700000000000-+b12','suffix-segment'],['message-example-1700000000000-AB12\n','whitespace-control'],
] as const)('실패 사례 %#는 허용된 단계 코드만 반환한다',(raw,reason)=>{
  expect(diagnoseUnknownId(raw,'chat')).toMatchObject({attributePresent:raw!==null,empty:raw==='',reason});
});
it('ASCII 분류와 위치만 반환하고 긴 입력과 수많은 구분자는 상한을 적용한다',()=>{
  const d=diagnoseUnknownId('sentinel-Te1t-123-!','preview');
  expect(d).toMatchObject({hyphenCount:3,hyphenPositions:[8,13,17],segmentLengths:[8,4,3,1],
    segmentClasses:['letters','alphanumeric','digits','other']});
  expect(JSON.stringify(d)).not.toMatch(/sentinel|Te1t/);
  const giant=diagnoseUnknownId('a-'.repeat(100000),'chat');
  expect(giant).toMatchObject({rawLength:200000,hyphenCount:128,truncated:true,reason:'input-too-long'});
  expect(giant.segmentLengths).toHaveLength(8);expect(giant.hyphenPositions).toHaveLength(7);
  expect(JSON.stringify(giant).length).toBeLessThan(500);
  expect(safeDiagnostic({...d,reason:'invalid' as never})).toBeUndefined();
  expect(safeDiagnostic({...d,segmentClasses:['private' as never]} )?.segmentClasses).toEqual(['other']);
});
const cap=(i:number):FrameCapture=>({screen:'chat',rows:[{index:i,idHash:'0'.repeat(64),textHash:'a'.repeat(64),
  textLength:1,slideCount:0,activeSlide:false,normalized:true,special:false}],rooms:[],collectedAt:i,visible:true,contextHash:null,warnings:[]});
it('실제 읽기 캐시: 자동은 재사용, 수동은 DOM 순회를 다시 실행하며 기존 관찰은 유지한다',async()=>{
  const observation=new Observation();let n=0;
  const read=vi.fn(async()=>({...cap(1),collectedAt:++n}));
  const reader=new CaptureReader(read,()=>true,c=>observation.accept(c));
  expect((await reader.read()).collectedAt).toBe(1);expect((await reader.read()).collectedAt).toBe(1);
  const count=observation.events.length;expect((await reader.read(true)).collectedAt).toBe(2);
  expect((await reader.read()).collectedAt).toBe(2);expect(read).toHaveBeenCalledTimes(2);
  expect(observation.stats(1).unique).toBe(1);expect(observation.events).toHaveLength(count);
});
it('진행 중 자동 요청이 끝난 뒤 새로 순회하고 오래된 캡처는 누적하지 않는다',async()=>{
  let done!:(s:string)=>void;let i=0;
  const accept=vi.fn(),read=vi.fn(()=>++i===1?new Promise<string>(r=>{done=r;}):Promise.resolve('new'));
  const reader=new CaptureReader(read,()=>true,accept);
  const auto=reader.read(),manual=reader.read(true);expect(read).toHaveBeenCalledTimes(1);
  done('old');expect(await Promise.all([auto,manual])).toEqual(['new','new']);
  expect(read).toHaveBeenCalledTimes(2);expect(accept.mock.calls).toEqual([['new']]);
});
it('이전 세션 수집은 세션 전환 뒤 완료되어도 반환·반영하지 않는다',async()=>{
  let done!:(s:string)=>void;let i=0;const accept=vi.fn();
  const reader=new CaptureReader(()=>++i===1?new Promise<string>(r=>{done=r;}):Promise.resolve('current'),()=>true,accept);
  const old=reader.read(true);reader.reset();expect(await reader.read()).toBe('current');done('stale');
  await expect(old).rejects.toThrow();expect(accept.mock.calls).toEqual([['current']]);
});
it('진단은 현재 안전 JSON에만 보이고 저장 및 기존 스냅샷 복원 형식은 바뀌지 않는다',async()=>{
  const data:Record<string,unknown>={};const storage=snapshots({get:async()=>data,
    set:async(v)=>{Object.assign(data,v);},remove:async()=>{}});
  const old={id:'old-v1',name:'old',createdAt:1,capture:cap(1)};
  data['zeta.spike.v1.snapshot.old-v1']=JSON.parse(JSON.stringify(old));const current=cap(2);
  const diag={...diagnoseUnknownId('private-private-key-value','chat'),extra:'unexportable'};
  current.rows[0]={...current.rows[0],idHash:null,normalized:false,activeSlide:true,idDiagnostic:diag};
  const saved=await storage.save('new',current);
  const list=await storage.list();expect(list.map(s=>s.id)).toEqual(expect.arrayContaining([old.id,saved.id]));
  expect(JSON.stringify(data)).not.toContain('idDiagnostic');
  const view:Dashboard={tabId:1,screen:'chat',frames:[],selectedFrameId:1,capture:current,observing:true,stats:emptyCounts(),events:[],warnings:[]};
  const out=makeSafeExport(view,list);
  expect(out.diagnostics).toMatchObject([{index:2,activeSlide:true,rawLength:25}]);
  expect(JSON.stringify(out)).not.toMatch(/private|unexportable/);
  expect(out.capture?.rows[0]).not.toHaveProperty('idDiagnostic');expect(JSON.stringify(out.snapshots)).not.toContain('hyphen');
});


it('요청 재수집 중 입력 표본은 유지하되 실제 DOM 무효화 뒤에는 즉시 폐기한다',async()=>{
  let release!:(s:string)=>void;let count=0;
  const r=new CaptureReader(()=>++count===1?Promise.resolve('verified'):new Promise<string>(resolve=>{release=resolve;}),()=>true,()=>{});
  expect(await r.read()).toBe('verified');
  const request=r.read(true);expect(r.current()).toBe('verified');
  release('independent');expect(await request).toBe('independent');expect(r.current()).toBe('independent');
  const changed=r.read(true);r.invalidate();expect(r.current()).toBeNull();
  r.reset();release('old');expect(r.current()).toBeNull();await expect(changed).rejects.toThrow();
});
