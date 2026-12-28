import {expect,it} from 'vitest';
import {BranchObservation,branchSample,compareBranch,parseBranchSignal,safeBranchExport,BRANCH_ROW_LIMIT,BRANCH_LOG_LIMIT,type BranchSignal,type BranchSample} from '../src/domain/branch/diagnostics';
import {emptyCounts,type Dashboard} from '../src/application/observation';
import {makeSafeExport} from '../src/application/panel';
import type {FrameCapture,Row} from '../src/domain/message/model';
const hash=(n:number)=>n.toString(16).padStart(64,'0');
const row=(i:number,id=i):Row=>({index:i,idHash:hash(id),textHash:hash(1000+i),textLength:5,slideCount:0,activeSlide:false,normalized:true,special:false});
const cap=(end=12,offset=0,at=1000,start=0):FrameCapture=>({screen:'chat',rows:Array.from({length:end-start+1},(_,j)=>row(start+j,start+j+offset)),
  visible:true,collectedAt:at,contextHash:hash(offset),rooms:[],warnings:[]});
const sample=(c=cap(),doc='A',root='root',frameId=2):BranchSample=>branchSample(c,{root,documentId:doc,frameId,session:'SESSION-PRIVATE'},c.collectedAt)!;
const sig=(at=1500,index:number|null=10,command=true,scope:BranchSignal['scope']='chat',id=index):BranchSignal=>({
  kind:'click',at,seq:1,tag:'button',role:'none',command,scope,token:'permit',row:index===null?null:{index,idHash:id===null?null:hash(id),special:false,activeSlide:false}});
function start(t=new BranchObservation(),s=sample(),signal=sig()){t.record(signal,'chat',s,signal.at);return t;}
it('A 0~12에서 #10 직접 명령 후 B 0~10는 공통 내용과 변경 ID를 별도로 후보 표시한다',()=>{
  const t=start();expect(t.view(1500)).toMatchObject({phase:'command-observed',attempt:{anchorIndex:10,sourceStatus:'fresh',link:'captured-id'}});
  t.accept('chat',sample(cap(10,100,2000),'B'),2000);
  expect(t.view(2000)).toMatchObject({phase:'comparable',attempt:{comparison:{anchorIncluded:true,anchorTextMatch:true,textMatches:11,idMatches:0,idMismatches:11,unobservedBefore:2,unobservedAfter:0,candidate:true,documentChanged:true}}});
});
it('A의 같은 #10에서 다시 C를 관찰해도 B를 부모로 지정하거나 계보를 저장하지 않는다',()=>{
  const t=start();t.accept('chat',sample(cap(10,100,2000),'B'),2000);
  t.record(sig(3000),'chat',sample(cap(12,0,2900),'A'),3000);
  t.accept('chat',sample(cap(10,200,4000),'C'),4000);
  const v=t.view(4000);expect(v.attempt).toMatchObject({alias:2,anchorIndex:10,comparison:{candidate:true,textMatches:11}});
  expect(JSON.stringify(v)).not.toMatch(/parent|child|SESSION-PRIVATE/);
});
it('메뉴 열기만 관찰하고 닫아도 일반 행 입력은 분기 시도가 아니다',()=>{
  const t=start(new BranchObservation(),sample(),sig(1500,10,false));
  t.record(sig(2000,null,false),'chat',sample(),2000);
  t.accept('chat',sample(cap(12,0,2500)),2500);
  expect(t.view(2500)).toMatchObject({phase:'row-observed',attempt:null});
});
it('명령 후 화면이 그대로이면 대기하다 만료하며 취소·구매 여부를 확정하지 않는다',()=>{
  const t=start();t.accept('chat',sample(cap(12,0,2000)),2000);
  expect(t.view(2000)).toMatchObject({phase:'waiting-after',attempt:{comparison:{candidate:false}}});
  expect(t.view(32000)).toMatchObject({phase:'expired',attempt:null});
});
it('명령 없는 F5, 기존 방 전환, 단순 화면 변화는 새 시도를 생성하지 않는다',()=>{
  const t=new BranchObservation();t.accept('chat',sample(),1000);
  t.accept('chat',sample(cap(12,0,2000),'A-new','root-new'),2000);
  t.accept('saved-rooms',null,2300);t.accept('chat',sample(cap(10,100,2500),'B'),2500);
  expect(t.view(2500)).toMatchObject({phase:'idle',attempt:null});
});
it('명령 뒤 이어하기 목록이나 미리보기를 거친 경우 같은 접두 구간이어도 후보로 정하지 않는다',()=>{
  const t=start();t.accept('saved-rooms',null,1800);t.accept('preview',null,2000);
  t.accept('chat',sample(cap(10,100,2600),'B'),2600);
  expect(t.view(2600)).toMatchObject({phase:'insufficient',attempt:{blockedByNavigation:true,comparison:{candidate:false}}});
});
it('명령 뒤 상위 문서 교체는 F5와 구분할 수 없어 후보가 아니다',()=>{
  const t=start();t.accept('chat',sample(cap(10,100,2000),'B','root-new'),2000);
  expect(t.view(2000)).toMatchObject({phase:'insufficient',attempt:{comparison:{candidate:false,rootChanged:true}}});
});
it('반복되는 기준 내용은 위치 추정과 후보 판정을 구분한다',()=>{
  const c=cap();c.rows[6].textHash=c.rows[10].textHash;
  const b=cap(10,100,2000);b.rows[6].textHash=b.rows[10].textHash;
  const t=start(new BranchObservation(),sample(c));t.accept('chat',sample(b,'B'),2000);
  expect(t.view(2000)).toMatchObject({phase:'insufficient',attempt:{comparison:{repeatedAnchor:true,candidate:false}}});
});
it('마지막 미확인 ID가 정상화돼도 여러 정상 ID 재발급의 근거가 아니다',()=>{
  const c=cap();c.rows[12]={...c.rows[12],idHash:null,normalized:false};const b=cap(12,0,2000);
  const cmp=compareBranch(sample(c),sample(b),10);
  expect(cmp).toMatchObject({sourceUnknownIds:1,afterUnknownIds:0,pairedUnknownIds:1,idMismatches:0,candidate:false});
});
it('스크롤로 관찰 구간이 이동하면 미대응 행을 세되 삭제나 분기로 단정하지 않는다',()=>{
  const cmp=compareBranch(sample(cap(14,0,1000,0)),sample(cap(16,0,2000,2)),10);
  expect(cmp).toMatchObject({rangeBefore:[0,14],rangeAfter:[2,16],unobservedBefore:2,unobservedAfter:2,candidate:false});
});
it('외부 포털/상위 문서에서 명령을 관찰해도 최근 클릭 행을 앵커로 연결하지 않는다',()=>{
  const t=start(new BranchObservation(),sample(),sig(1500,10,false));
  t.record(sig(2000,null,true,'top'),'chat',sample(),2000);t.accept('chat',sample(cap(10,100,2500),'B'),2500);
  expect(t.view(2500)).toMatchObject({phase:'insufficient',attempt:{anchorIndex:null,commandScope:'top',link:'none',comparison:{candidate:false}}});
});
it('출발 수집 ID의 일치 근거가 없거나 오래된 자료라면 기준점 미확인',()=>{
  const t=start(new BranchObservation(),sample(),sig(1500,10,true,'chat',99));
  expect(t.view(1500).attempt).toMatchObject({anchorIndex:null,link:'direct-row'});
  t.record(sig(20000),'chat',sample(),20000);t.accept('chat',sample(cap(10,100,21000),'B'),21000);
  expect(t.view(21000)).toMatchObject({phase:'insufficient',attempt:{sourceStatus:'stale',anchorIndex:null}});
});
it('같은 입력의 빠른 중복을 접고 새 명령만 새 임시 시도로 본다',()=>{
  const t=start();t.record(sig(1600),'chat',sample(),1600);
  expect(t.view(1600).attempt?.alias).toBe(1);expect(t.view(1600).events).toHaveLength(1);
  t.record(sig(2100),'chat',sample(),2100);expect(t.view(2100).attempt?.alias).toBe(2);
  t.clear();expect(t.view(2100)).toMatchObject({phase:'idle',events:[],attempt:null});
});
it('부분 표본 및 로그 저장 크기 상한을 적용한다',()=>{
  const s=sample(cap(200));expect(s.capture.rows).toHaveLength(BRANCH_ROW_LIMIT);expect(s.limited).toBe(true);
  const t=new BranchObservation();
  for(let i=0;i<BRANCH_LOG_LIMIT+5;i++)t.record(sig(1500+i*600,10,false),'chat',sample(),1500+i*600);
  expect(t.view(1500+(BRANCH_LOG_LIMIT+4)*600).events).toHaveLength(BRANCH_LOG_LIMIT);
});
it('안전 JSON v3은 분기 지문, 원시 식별자, 임의 자유문 및 토큰을 복사하지 않는다',()=>{
  const t=start(),b=t.view(1500);
  expect(b.events[0].capturedIdHash).toBe(hash(10));
  const malicious={...b,token:'PRIVATE-TOKEN',events:b.events.map(e=>({...e,rawText:'PRIVATE-RAW',documentId:'PRIVATE-DOC'}))};
  const view:Dashboard={branch:malicious,tabId:98765,screen:'chat',frames:[{frameId:44444,documentId:'PRIVATE-DOC',screen:'chat',visible:true}],selectedFrameId:44444,capture:null,observing:true,stats:emptyCounts(),events:[],warnings:[]};
  const exported=makeSafeExport(view,[]);
  expect(exported.version).toBe(3);expect(exported.branch.events[0]).toMatchObject({rowIndex:10,link:'captured-id',idObserved:true});
  expect(JSON.stringify(exported)).not.toMatch(/PRIVATE|98765|44444|SESSION-PRIVATE/);
  expect(JSON.stringify(safeBranchExport(malicious))).not.toContain(hash(10));
});
it('제한된 메시지 스키마는 원문/임의 태그, 음수/위조 ID, 상위 문서의 행을 거부한다',()=>{
  expect(parseBranchSignal(sig())).not.toBeNull();
  for(const bad of [{...sig(),raw:'PRIVATE'},{...sig(),tag:'arbitrary'},{...sig(),row:{...sig().row!,idHash:'raw'}},
    {...sig(),row:{...sig().row!,index:-1}},{...sig(),scope:'top'},{...sig(),tag:'div',role:'none'}])expect(parseBranchSignal(bad)).toBeNull();
});


// Phase 1.2.1: 간접 후보는 명령 자체의 연결 및 분기 전후 비교에서 분리한다.
const right=(at=1500,index=10,seq=1):BranchSignal=>({...sig(at,index,false),kind:'contextmenu',seq});
const outside=(at=1700,seq=2):BranchSignal=>({...sig(at,null),seq});
it('우클릭은 원래 행·지문 존재만 진단하며 메뉴 닫기는 시도나 이후 연결을 남기지 않는다',()=>{
  const t=start(new BranchObservation(),sample(),right());
  expect(t.view(1500)).toMatchObject({recentRightClick:{at:1500,rowIndex:10},attempt:null,events:[{kind:'contextmenu',idObserved:true,textObserved:true}]});
  const close={...outside(),command:false};t.record(close,'chat',sample(),1700,true);
  expect(t.view(1700)).toMatchObject({attempt:null,recentRightClick:null});
  t.record(outside(1900,3),'chat',sample(),1900,true);expect(t.view(1900).attempt?.indirectRowIndex).toBeNull();
});
it('연속 우클릭은 같은 행도 갱신하고 다음 실제 명령과 재검증한 마지막 행만 시간과 무관하게 유효하다',()=>{
  const t=start(new BranchObservation(),sample(),right());
  for(const s of [right(1510,10,2),right(1520,11,3)])t.record(s,'chat',sample(),s.at);
  expect(t.view(1520).events).toHaveLength(3);expect(t.view(6519).recentRightClick).toEqual({rowIndex:11,at:1520});
  expect(t.view(6520).recentRightClick?.rowIndex).toBe(11);t.record(outside(6521,4),'chat',sample(),6521,true);
  expect(t.view(6521).attempt?.indirectRowIndex).toBe(11);
});
it('특수·미확인·외부·불일치 우클릭은 이전 후보를 지우고 새 후보를 만들지 않는다',()=>{
  const s=right(1600,11,2);
  for(const bad of [{...s,row:null},{...s,row:{...s.row!,idHash:null,special:true}},{...s,row:{...s.row!,idHash:null}},{...s,row:{...s.row!,idHash:hash(77)}}]){
    const t=start(new BranchObservation(),sample(),right());t.record(bad,'chat',sample(),1600);
    expect(t.view(1600)).toMatchObject({attempt:null,recentRightClick:null});t.record(outside(1800,3),'chat',sample(),1800,true);
    expect(t.view(1800).attempt?.indirectRowIndex).toBeNull();
  }
});
it('검증된 외부 명령은 직접 기준점을 유지하지 않고 교체 뒤에만 간접 후보가 된다',()=>{
  const t=start(new BranchObservation(),sample(),right());
  const s=outside();expect(t.indirectBasis(s,'chat',sample(),1700)).toMatchObject({index:10});
  t.record(s,'chat',sample(),1700,true);
  expect(t.view(1700)).toMatchObject({recentRightClick:null,attempt:{link:'none',anchorIndex:null,indirectRowIndex:10}});
  t.accept('chat',sample(cap(10,100,2200),'B'),2200);
  expect(t.view(2200)).toMatchObject({phase:'comparable',attempt:{anchorIndex:null,link:'none',effectiveAnchorIndex:10,comparison:{anchorIncluded:true,candidate:true,decision:'indirect-candidate'}}});
  const same=start(new BranchObservation(),sample(),right());same.record(s,'chat',sample(),1700,true);
  same.accept('chat',sample(cap(10,100,2200)),2200);expect(same.view(2200).attempt?.comparison).toMatchObject({candidate:false,decision:'no-replacement'});
});
it('직접 명령 행과 검증된 직전 우클릭 행이 다르면 입력은 유지하지만 비교 기준점은 보류한다',()=>{
  const t=start(new BranchObservation(),sample(),right());
  t.record({...sig(1650,8),seq:2},'chat',sample(),1650,true);
  expect(t.view(1650)).toMatchObject({events:[{kind:'contextmenu'},{kind:'click'}],attempt:{anchorIndex:8,link:'captured-id',indirectRowIndex:null,effectiveAnchorIndex:null,anchorEvidence:'conflict'}});
  t.accept('chat',sample(cap(8,100,2200),'B'),2200);expect(t.view(2200).attempt?.comparison).toMatchObject({candidate:false,decision:'anchor-conflict'});
});
it('상위 문서, 빠진 입력, 변경된 리스 및 현재 행 재검증 실패에서는 간접 근거가 없다',()=>{
  for(const s of [{...outside(),scope:'top' as const},outside(1700,3),{...outside(),token:'new-lease'}]){
    const t=start(new BranchObservation(),sample(),right());t.record(s,'chat',sample(),1700,true);
    expect(t.view(1700).attempt?.indirectRowIndex).toBeNull();
  }
  const t=start(new BranchObservation(),sample(),right());t.record(outside(),'chat',sample(),1700,false);
  expect(t.view(1700).attempt?.indirectRowIndex).toBeNull();
});
it('다른 프레임·문서·세션·화면·문맥·행 변화 뒤 원상복귀해도 후보를 되살리지 않는다',()=>{
  const original=sample(), c=cap();c.rows[10].textHash=hash(333);
  for(const next of [null,sample(cap(),'B'),sample(cap(),'A','new-root'),sample(cap(),'A','root',3),
    {...original,scope:{...original.scope,session:'next'}},sample({...cap(),contextHash:null}),sample(cap(11,50)),sample(c)]){
    const t=start(new BranchObservation(),original,right());t.accept(next?'chat':'preview',next,1575);t.accept('chat',original,1600);
    t.record(outside(),'chat',original,1700,true);expect(t.view(1700).attempt?.indirectRowIndex).toBeNull();
  }
});
it('초기화 및 서로 다른 탭의 독립 추적기는 후보를 공유하지 않는다',()=>{
  const a=start(new BranchObservation(),sample(),right()),b=new BranchObservation();
  expect(b.indirectBasis(outside(),'chat',sample(),1700)).toBeNull();a.clear();expect(a.view(1700).recentRightClick).toBeNull();
});
it('우클릭 메시지와 JSON에는 좌표·원본·임의 키를 허용하지 않는다',()=>{
  const r=right();expect(parseBranchSignal(r)).toEqual(r);
  for(const bad of [{...r,command:true},{...r,kind:'pointerdown'},{...r,clientX:12345},{...r,row:{...r.row,html:'PRIVATE'}}])expect(parseBranchSignal(bad)).toBeNull();
  const t=start(new BranchObservation(),sample(),r), before=t.view(1500);
  const p={...before.recentRightClick!,rawId:'PRIVATE-ID',contents:'PRIVATE-BODY',token:'PRIVATE-TOKEN',clientY:54321};
  const safe=safeBranchExport({...before,recentRightClick:p});
  expect(safe.recentRightClick).toEqual({rowIndex:10,at:1500});expect(safe.events[0].kind).toBe('contextmenu');
  expect(JSON.stringify(safe)).not.toMatch(/PRIVATE|clientY|54321|[a-f0-9]{64}/);
  t.record(outside(),'chat',sample(),1700,true);
  expect(safeBranchExport(t.view(1700)).attempt).toMatchObject({indirectRowIndex:10,anchorIndex:null,link:'none'});
});


it('문맥 지문 없는 채팅에서도 우클릭 후보 위치는 보이지만 간접 연결은 허용하지 않는다',()=>{
  const s=sample({...cap(),contextHash:null}), t=start(new BranchObservation(),s,right());
  expect(t.view(1500).recentRightClick?.rowIndex).toBe(10);t.record(outside(),'chat',s,1700,true);
  expect(t.view(1700).attempt).toMatchObject({indirectRowIndex:null,anchorIndex:null});
});

function indirectScenario(edit:(source:FrameCapture,after:FrameCapture)=>void=()=>{},afterStart=2){
  const src=cap(18,0,1000,4),dst=cap(16,100,8000,afterStart);
  edit(src,dst);const source=sample(src,'from'),after=sample(dst,'to');
  const tracker=start(new BranchObservation(),source,right(1500,16));tracker.record(outside(3923),'chat',source,3923,true);
  tracker.accept('chat',after,8000);return tracker;
}
it('이후 관찰이 더 늦게 시작해도 실제 교집합을 사용하고 채팅 인덱스를 이동하지 않는다',()=>{
  expect(indirectScenario(undefined,8).view(8000).attempt?.comparison).toMatchObject({commonRange:[8,16],commonPairs:9,commonTextMatches:9,decision:'indirect-candidate'});
  const t=indirectScenario((_s,a)=>{for(const r of a.rows)r.textHash=hash(999+r.index);});
  expect(t.view(8000).attempt?.comparison?.candidate).toBe(false);
});
const cases:[string,(s:FrameCapture,a:FrameCapture)=>void,string][]=[
  ['공통 구간 중간 불일치',(_s,a)=>{a.rows.find(r=>r.index===9)!.textHash=hash(999);},'prefix-text'],
  ['기준 행 미관찰',(_s,a)=>{a.rows.pop();},'anchor-missing'],
  ['양쪽 모두의 내부 구멍',(s,a)=>{for(const c of [s,a])c.rows=c.rows.filter(r=>r.index!==8);},'gap'],
  ['한쪽만의 내부 구멍',(_s,a)=>{a.rows=a.rows.filter(r=>r.index!==8);},'gap'],
  ['특수 행',(_s,a)=>{a.rows.find(r=>r.index===7)!.special=true;},'gap'],
  ['둘 다 null인 내용',(s,a)=>{for(const c of [s,a])c.rows.find(r=>r.index===9)!.textHash=null;},'prefix-text'],
  ['반복된 기준 내용',(s,a)=>{for(const c of [s,a])c.rows.find(r=>r.index===6)!.textHash=hash(1016);},'ambiguous-anchor'],
  ['한 개뿐인 공통 내용',(s,a)=>{s.rows=s.rows.filter(r=>r.index>=16);a.rows=a.rows.filter(r=>r.index===16);},'few-texts'],
  ['알 수 없는 ID',(_s,a)=>{a.rows.find(r=>r.index===10)!.normalized=false;},'id-evidence'],
  ['동일 ID 유지',(_s,a)=>{for(const r of a.rows)r.idHash=hash(r.index);},'id-evidence'],
  ['하나의 재사용된 ID',(_s,a)=>{for(const r of a.rows)r.idHash=hash(9999);},'id-evidence'],
  ['출발에 기준 후속 행이 없고 교집합도 두 행뿐',(s)=>{s.rows=s.rows.filter(r=>r.index>=15&&r.index<=16);},'few-texts'],
  ['이미 새 메시지 관찰',(_s,a)=>{a.rows.push({...row(17,999),textHash:hash(987)});},'shape']
];
it.each(cases)('간접 보류: %s',(_label,edit,decision)=>{
  expect(indirectScenario(edit).view(8000).attempt?.comparison).toMatchObject({candidate:false,decision});
});
it('중간에 추가 메시지가 있던 같은 전환을 다음 스크롤로 후보로 소급하지 않는다',()=>{
  const t=indirectScenario((_s,a)=>{a.rows.push(row(17,333));});
  t.accept('chat',sample(cap(16,100,9000,2),'to'),9000);
  expect(t.view(9000).attempt?.comparison).toMatchObject({decision:'shape',candidate:false});
});
it('기준점 이후 최초 내용 불일치는 기존 직접 기준점에서만 허용한다',()=>{
  const c=cap(18,100,2500,4);c.rows.at(-1)!.textHash=hash(888);
  const t=start(new BranchObservation(),sample(cap(18,0,1000,4)),sig(1500,16));t.accept('chat',sample(c,'B'),2500);
  expect(t.view(2500).attempt?.comparison).toMatchObject({candidate:true,decision:'direct-candidate',branchShape:'diverged',firstMismatchAfter:18});
});
it('검증한 명령은 30초 뒤에도 최초 교체 표본을 재검증한다',()=>{
  const t=start(new BranchObservation(),sample(),right());
  t.record(outside(),'chat',sample(),1700,true);
  expect(t.view(31699).attempt?.effectiveAnchorIndex).toBe(10);
  t.accept('chat',sample(cap(10,100,31700),'B'),31700);expect(t.view(31700)).toMatchObject({phase:'comparable',attempt:{rightClickVerified:true,comparison:{candidate:true}}});
});
it('검증된 간접 명령도 목록·미리보기 경유, F5, 절단 자료에서는 보류한다',()=>{
  for(const kind of ['preview','saved-rooms','reload','limited'] as const){
    const s=sample(),t=start(new BranchObservation(),s,right());t.record(outside(),'chat',s,1700,true);
    if(kind==='preview'||kind==='saved-rooms')t.accept(kind,null,1850);
    const after=sample(cap(10,100,2100),'to',kind==='reload'?'other-root':'root');
    if(kind==='limited')after.limited=true;
    t.accept('chat',after,2100);expect(t.view(2100).attempt?.comparison).toMatchObject({candidate:false,decision:kind==='reload'?'root-changed':kind==='limited'?'limited':'navigation'});
  }
});
it('신규 v3 집계 필드에 자유문·지문·임의 값을 주입해도 분기 JSON 허용 목록 밖이면 누락한다',()=>{
  const view=indirectScenario().view(8000);
  const forged={...view,attempt:{...view.attempt!,anchorEvidence:'private-token',comparison:{...view.attempt!.comparison!,decision:'private-text',commonRange:['private-url',1],raw:'private-id'}}};
  const safe=safeBranchExport(forged as unknown as typeof view);
  expect(safe.attempt).toMatchObject({anchorEvidence:'none',comparison:{decision:null,commonRange:null}});
  expect(JSON.stringify(safe)).not.toMatch(/private-|[0-9a-f]{64}/);
});

it('기존 v3 보기에서 직접 증거는 보존하되 옛 간접 번호를 검증된 후보로 승격하지 않는다',()=>{
  const old=start().view(1500);delete old.attempt!.effectiveAnchorIndex;delete old.attempt!.anchorEvidence;
  expect(safeBranchExport(old).attempt).toMatchObject({anchorIndex:10,effectiveAnchorIndex:10,anchorEvidence:'direct'});
  old.attempt={...old.attempt!,anchorIndex:null,link:'none',indirectRowIndex:10};
  expect(safeBranchExport(old).attempt).toMatchObject({anchorIndex:null,indirectRowIndex:10,effectiveAnchorIndex:null,anchorEvidence:'none'});
});

it('직접 기준점은 양쪽에서 확인한 선행 특수 행만 제외하고 내부·한쪽 특수 행은 건너뛰지 않는다',()=>{
  const a=cap(),b=cap(10,100,2200);
  a.rows[0].special=true;b.rows[0].special=true;
  const compare=()=>compareBranch(sample(a),sample(b,'B'),10);
  expect(compare()).toMatchObject({commonRange:[1,10],commonPairs:10,decision:'direct-candidate'});
  a.rows[5].special=true;b.rows[5].special=true;
  expect(compare()).toMatchObject({decision:'gap',candidate:false});
  a.rows[5].special=false;b.rows[5].special=false;b.rows[0].special=false;
  expect(compare()).toMatchObject({decision:'gap',candidate:false});
});

function tailPair(){return [cap(16,0,1000,2),cap(16,100,8000,2)] as const;}
it('말단 정책은 검증된 간접 근거에서만 열리고 직접·미확인·충돌은 승격되지 않는다',()=>{
  const [src,dst]=tailPair(),s=sample(src),a=sample(dst,'next');
  expect(compareBranch(s,a,16,'indirect-contextmenu')).toMatchObject({decision:'indirect-tail-candidate',branchShape:'observed-tail',requiresConfirmation:true,candidate:true});
  for(const e of ['direct','none','conflict'] as const)expect(compareBranch(s,a,16,e)).toMatchObject({candidate:false,branchShape:'unknown'});
  const noCommand=new BranchObservation();noCommand.accept('chat',a,8000);expect(noCommand.view(8000).attempt).toBeNull();
  const menu=start(new BranchObservation(),s,right(1500,16));menu.record({...outside(),command:false},'chat',s,1700);
  menu.accept('chat',a,8000);expect(menu.view(8000).attempt).toBeNull();
});

const tailNegatives:[string,(s:FrameCapture,a:FrameCapture)=>void][]=[
  ['모든 ID 유지',(_s,a)=>a.rows.forEach(r=>{r.idHash=hash(r.index);})],
  ['말단 한 개만 재생성',(_s,a)=>a.rows.filter(r=>r.index<16).forEach(r=>{r.idHash=hash(r.index);})],
  ['일부 ID만 유지',(_s,a)=>{a.rows[2].idHash=hash(a.rows[2].index);}],
  ['서로 다른 행의 ID 교환',(_s,a)=>{a.rows[0].idHash=hash(3);}],
  ['이후 표본 내부 ID 중복',(_s,a)=>{a.rows[1].idHash=a.rows[0].idHash;}],
  ['출발 표본 내부 ID 중복',(s)=>{s.rows[1].idHash=s.rows[0].idHash;}],
  ['중간 ID 미확인',(_s,a)=>{a.rows[2].normalized=false;}],
  ['미확인 말단 ID가 나중에 정상화',(s)=>{s.rows.at(-1)!.normalized=false;}],
  ['이후 말단 ID 미확인',(_s,a)=>{a.rows.at(-1)!.normalized=false;}],
  ['기준점 내용 불일치',(_s,a)=>{a.rows.at(-1)!.textHash=hash(9999);}],
  ['중간 내용 불일치',(_s,a)=>{a.rows[1].textHash=hash(9999);}],
  ['반복 기준점',(s,a)=>{for(const c of [s,a])c.rows[0].textHash=c.rows.at(-1)!.textHash;}],
  ['양쪽 모두 내부 미관찰',(s,a)=>{for(const c of [s,a])c.rows.splice(4,1);}],
  ['선행 특수 행 양쪽 일치',(s,a)=>{for(const c of [s,a])c.rows[0].special=true;}],
  ['마지막 행 특수',(_s,a)=>{a.rows.at(-1)!.special=true;}],
  ['말단 뒤 특수 행',(_s,a)=>{a.rows.push({...row(17),special:true});}],
  ['한쪽 시작점만 이동',(_s,a)=>{a.rows.shift();}],
  ['양쪽 모두 후속 행 있음',(s,a)=>{s.rows.push(row(17));a.rows.push(row(17,117));}],
  ['두 행밖에 관찰하지 못함',(s,a)=>{for(const c of [s,a])c.rows=c.rows.slice(-2);}],
  ['서로 다른 내용 두 종류뿐',(s,a)=>{for(const c of [s,a])c.rows.slice(0,-1).forEach(r=>{r.textHash=hash(1000);});}]
];
it.each(tailNegatives)('관찰 말단의 모호한 입력은 보류: %s',(_label,edit)=>{
  const [s,a]=tailPair();edit(s,a);
  expect(compareBranch(sample(s),sample(a,'next'),16,'indirect-contextmenu')).toMatchObject({candidate:false,branchShape:'unknown',requiresConfirmation:false});
});
it('미확인 활성 말단은 독립 ID 세 쌍과 같은 활성 내용 없이 등록하지 않는다',()=>{
  const [src,dst]=tailPair();const a=src.rows.at(-1)!,b=dst.rows.at(-1)!;a.activeSlide=b.activeSlide=true;a.normalized=b.normalized=false;
  const cmp=()=>compareBranch(sample(src),sample(dst,'next'),16,'indirect-contextmenu',false,true);
  expect(cmp()).toMatchObject({candidate:true,pairedUnknownIds:1,commonIdChanges:14});
  b.textHash=hash(8888);expect(cmp().candidate).toBe(false);b.textHash=a.textHash;
  b.activeSlide=false;expect(cmp().candidate).toBe(false);b.activeSlide=true;
  dst.rows[0].idHash=src.rows[0].idHash;expect(cmp().candidate).toBe(false);
  dst.rows.shift();src.rows=src.rows.slice(-3);dst.rows=dst.rows.slice(-3);
  expect(cmp().candidate).toBe(false);
});
it('말단 집계가 완벽해도 루트 교체·단순 DOM 변화·목록 경유·상한 초과면 후보가 아니다',()=>{
  const [src,dst]=tailPair(),s=sample(src),e='indirect-contextmenu';
  for(const c of [compareBranch(s,sample(dst),16,e),compareBranch(s,sample(dst,'new','other'),16,e),
    compareBranch(s,{...sample(dst,'new'),limited:true},16,e),compareBranch(s,sample(dst,'new'),16,e,true)]){
    expect(c).toMatchObject({candidate:false,branchShape:'unknown'});
  }
});
it('기존 v3에는 관찰 말단이나 확인 상태를 소급 부여하지 않으며 새 필드도 허용 목록만 내보낸다',()=>{
  const v=indirectScenario().view(8000),c=v.attempt!.comparison!;
  delete c.branchShape;delete c.requiresConfirmation;
  expect(safeBranchExport(v).attempt?.comparison).toMatchObject({decision:'indirect-candidate',branchShape:'unknown',requiresConfirmation:null});
  Object.assign(c,{branchShape:'PRIVATE_RAW',requiresConfirmation:'PRIVATE_FLAG'});
  expect(JSON.stringify(safeBranchExport(v))).not.toContain('PRIVATE');
});

it('이동된 과거 기준의 부분 본문: 증거를 수치대로 보존하고 실제 충돌·기준 미확인·방 미검증은 차단한다',()=>{
  const src=cap(18,0,1000,4),dst=cap(16,100,8000,8);
  dst.rows.forEach(r=>{r.index+=3;});dst.rows[1].textHash=null;dst.rows[1].textLength=0;
  const evaluate=(key=true)=>compareBranch(sample(src,'A'),sample(dst,'B'),16,'indirect-contextmenu',false,true,true,false,key);
  expect(evaluate()).toMatchObject({candidate:true,partialText:true,mappedAnchor:19,commonPairs:9,commonTextMatches:8,commonIdChanges:9,
    gapStats:{text:{comparable:8,afterUnknown:1,anchorVerified:true,partial:true}}});
  expect(evaluate(false).candidate).toBe(false);
  const saved=dst.rows[4].textHash;dst.rows[4].textHash=hash(9999);expect(evaluate().candidate).toBe(false);dst.rows[4].textHash=saved;
  dst.rows.at(-1)!.textHash=null;expect(evaluate().candidate).toBe(false);
});
