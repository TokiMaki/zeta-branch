import {syncProposal} from '../src/product/titleSync';
import {afterEach,expect,it,vi} from 'vitest';
import {apply,parseBook,KEY,type Binding,type Book} from '../src/product/model';
import {evidence,compareMarks,identify,enrich,MAX_MARKS} from '../src/product/identity';
import {commit,readBook} from '../src/product/repository';
import {arrange} from '../src/ui/product/Tree';
const hash=(n:number)=>n.toString(16).padStart(64,'0');
const marks=(seed:number,start=1,n=8)=>Array.from({length:n},(_,j)=>({i:start+j,h:hash(seed*100+start+j)}));
const root=()=>apply(parseBook(undefined),{kind:'root',marks:marks(1),name:'숲',title:'원본'});
function child(b:Book,parent:number,seed:number,anchor:number,tail=false){
  const p=b.plots[0],source=p.nodes[parent],dest=marks(seed),binding:Binding={sourceAt:Date.now(),id:crypto.randomUUID(),source:source.marks,dest,anchor,shape:tail?'observed-tail':'middle',basis:'indirect-contextmenu'};
  return apply(b,{kind:'branch',plot:p.id,parent:source.id,title:'',choice:'',marks:dest,binding});
}
function graph(){let b=root();for(const [parent,seed,anchor,tail]of [[0,2,10,0],[0,3,10,0],[2,4,16,0],[3,5,16,1],[4,6,18,1],[5,7,16,0]])b=child(b,parent,seed,anchor,!!tail);return b;}
it('A~G 생성 부모와 선택 시점을 독립적으로 복원한다',()=>{
  const b=graph(),p=b.plots[0];expect(parseBook(JSON.parse(JSON.stringify(b)))).toEqual(b);
  expect(p.nodes.map(n=>n.title)).toEqual(['원본','분기 1','분기 2','분기 3','분기 4','분기 5','분기 6']);
  expect(p.edges.map(e=>p.nodes.findIndex(n=>n.id===e.parent))).toEqual([0,0,2,3,4,5]);
  expect(p.edges.map(e=>e.anchor)).toEqual([10,10,16,16,18,16]);
});
it('조상 삭제를 막고 선택 기록·중복 이름 수정 및 말단 삭제를 분리한다',()=>{
  let b=graph();const p=b.plots[0],leaf=p.nodes.at(-1)!;
  expect(()=>apply(b,{kind:'remove',plot:p.id,node:p.nodes[2].id})).toThrow();
  b=apply(b,{kind:'rename',plot:p.id,node:leaf.id,title:' 원본 ',choice:'  다른 선택  '});
  expect(b.plots[0].edges.at(-1)?.choice).toBe('다른 선택');expect(b.plots[0].nodes.at(-1)?.title).toBe('원본');
  b=apply(b,{kind:'remove',plot:p.id,node:leaf.id});expect(b.plots[0].nodes.length).toBe(6);
  expect(apply(b,{kind:'remove',plot:p.id}).plots).toEqual([]);
});
it('손상된 순환·자기 참조·고아·간선 충돌·예상 밖 개인정보 필드를 거부한다',()=>{
  const b=graph();for(const parent of [b.plots[0].nodes[2].id,b.plots[0].nodes[1].id,'missing']){
    const c=structuredClone(b);c.plots[0].edges[0].parent=parent;if(parent===b.plots[0].nodes[2].id)c.plots[0].edges[1].parent=b.plots[0].nodes[1].id;
    expect(()=>parseBook(c)).toThrow();}
  const c=structuredClone(b);c.plots[0].edges[1].child=c.plots[0].edges[0].child;expect(()=>parseBook(c)).toThrow();
  expect(()=>parseBook({...b,url:'unsafe'})).toThrow();expect(()=>parseBook({version:32})).toThrow();
});
it('수동 지정과 후보 등록을 구분하고 다른 플롯 부모·중복·오래된 목적지에 쓰지 않는다',()=>{
  let b=child(root(),0,2,18,true);const p=b.plots[0],e=p.edges[0],parent=p.nodes[0].id;
  const base={kind:'branch' as const,plot:p.id,parent,title:'',choice:'',marks:marks(3)};
  expect(()=>apply(b,{...base,parent:'외부 노드'})).toThrow();
  expect(()=>apply(b,{...base,binding:{sourceAt:Date.now(),id:e.candidate!,source:marks(1),dest:marks(3),anchor:18,shape:'observed-tail',basis:'indirect-contextmenu'}})).toThrow();
  expect(()=>apply(b,{...base,binding:{sourceAt:Date.now(),id:crypto.randomUUID(),source:marks(1),dest:marks(4),anchor:18,shape:'middle',basis:'direct'}})).toThrow();
  b=apply(b,base);expect(b.plots[0].edges.at(-1)).toMatchObject({method:'manual',candidate:null,anchor:null,basis:'manual'});
});
it('같은 내용·제목 대신 안정 ID의 공통 위치를 사용한다',()=>{
  const a=marks(1);expect(compareMarks(a,marks(2))).toBe('different');
  expect(identify([{id:'a',marks:a}],marks(1,30))).toMatchObject({id:null,insufficient:true});expect(compareMarks(a,marks(1,4))).toBe('same');expect(compareMarks(a,marks(1,30))).toBe('uncertain');
  expect(compareMarks(a,a.map(m=>({...m,i:m.i-1})),true)).toBe('same');expect(compareMarks(a,a.map(m=>({...m,i:m.i-1})))).toBe('uncertain');
  expect(compareMarks(a,[...a.slice(0,-1),{i:8,h:hash(11234)}])).toBe('same');
  expect(compareMarks(a,[a[0],a[1],{...a[2],h:hash(321)},...a.slice(3)])).toBe('uncertain');
  expect(identify([{id:'a',marks:a},{id:'b',marks:a}],a)).toMatchObject({id:null,ambiguous:true});
  expect(identify([{id:'a',marks:a}],a.slice(0,1))).toMatchObject({id:null,insufficient:true});
});
it('정상 ID만 상한 안에서 읽고 원문·실제 ID·텍스트 지문은 보존하지 않는다',()=>{
  const rows=marks(1,0,40).map(m=>({index:m.i,idHash:m.h,textHash:hash(5555),textLength:5,slideCount:2,activeSlide:true,special:false,normalized:true}));
  rows[39].normalized=false;rows[38].special=true;
  const cap={visible:true,screen:'chat' as const,rows,rooms:[],warnings:['PRIVATE'],contextHash:'SECRET',collectedAt:1};
  const m=evidence(cap);expect(m.length).toBe(MAX_MARKS);expect(m.at(-1)?.i).toBe(37);expect(evidence({...cap,visible:false})).toEqual([]);
  expect(evidence({...cap,rows:[...rows,rows[3]]})).toEqual([]);expect(JSON.stringify(m)).not.toMatch(/PRIVATE|SECRET|textHash|contextHash/);
  expect(enrich(m,marks(1,30,24)).length).toBeLessThanOrEqual(MAX_MARKS);expect(enrich(m,marks(2))).toEqual(m);
});
it('긴 이름과 35노드·5형제·깊은 체인에서 노드 사각형이 겹치지 않는다',()=>{
  let b=root();for(let i=1;i<36;i++)b=child(b,i<6?0:i<17?i-1:i%5+1,i+1,10);
  const pts=[...arrange(b.plots[0]).points.values()];expect(pts.length).toBe(36);
  for(let i=0;i<pts.length;i++)for(const other of pts.slice(i+1))expect(Math.abs(pts[i].y-other.y)>=34||Math.abs(pts[i].x-other.x)>=128).toBe(true);
});
afterEach(()=>vi.unstubAllGlobals());
it('동시 편집 한 건만 반영하고 저장 실패·손상 복원에서 다른 기록을 건드리지 않는다',async()=>{
  const s:Record<string,unknown>={'diagnostic':'keep'};let queue:Promise<unknown>=Promise.resolve(),fail=false;
  vi.stubGlobal('navigator',{locks:{request:(_k:string,run:()=>Promise<unknown>)=>{const p=queue.then(run,run);queue=p;return p;}}});
  vi.stubGlobal('chrome',{storage:{local:{get:async()=>s,set:async(x:Record<string,unknown>)=>{if(fail)throw Error();Object.assign(s,x);}}}});
  const op=async()=>({kind:'root' as const,name:'플롯',title:'처음',marks:marks(1)});
  const two=await Promise.allSettled([commit(0,op),commit(0,op)]);expect(two.map(t=>t.status).sort()).toEqual(['fulfilled','rejected']);
  const b=await readBook();expect(b.plots.length).toBe(1);fail=true;
  await expect(commit(1,async()=>({kind:'remove',plot:b.plots[0].id}))).rejects.toThrow('저장 실패');
  expect(await readBook()).toEqual(b);s[KEY]={broken:true};await expect(commit(1,op)).rejects.toThrow('보존');expect(s).toEqual({diagnostic:'keep',[KEY]:{broken:true}});
});

it('2.4 예약 범위와 원자성: 다른 슬롯은 건드리지 않고 실패·기존 목적지·중복 후보에서 소비하지 않는다',async()=>{
  let b=apply(root(),{kind:'sync-options',enabled:false});const plot=b.plots[0].id,parent=b.plots[0].nodes[0].id,one=crypto.randomUUID(),two=crypto.randomUUID();
  const reserve=(slot:string,name:string,link:boolean)=>{b=apply(b,{kind:'reserve',plot,node:parent,plan:{slot,name,link}});};
  reserve(one,'첫 이름',true);reserve(two,'다른 탭',false);
  const x:Binding={id:crypto.randomUUID(),sourceAt:Date.now(),source:marks(1),dest:marks(2),anchor:5,shape:'middle',basis:'direct'};
  const op={kind:'branch' as const,autoSlot:one,plot,parent,title:'',choice:'',marks:marks(2),binding:x};
  expect(()=>apply(b,{...op,marks:marks(1)})).toThrow();expect(b.plots[0].nodes[0].plans).toHaveLength(2);
  const long=apply(b,{kind:'reserve',plot,node:parent,plan:{slot:one,name:'🌙'.repeat(16),link:true}});const longChild=apply(long,op).plots[0].nodes.at(-1)!;expect(longChild.title).toBe('🌙'.repeat(16));expect(longChild.titles).toBeUndefined();
  const original=structuredClone(b),local={get:async()=>({[KEY]:b}),set:async()=>{throw Error('quota');}};
  vi.stubGlobal('chrome',{storage:{local}});vi.stubGlobal('navigator',{locks:{request:async(_k:string,f:()=>Promise<unknown>)=>f()}});
  await expect(commit(b.revision,async()=>op)).rejects.toThrow('로컬 저장 실패');expect(b).toEqual(original);
  b=apply(b,op);const child=b.plots[0].nodes[1];expect(child).toMatchObject({title:'첫 이름',titles:{pending:'첫 이름'}});expect(b.plots[0].nodes[0].plans).toEqual([{slot:two,name:'다른 탭',link:false}]);
  expect(()=>apply(b,op)).toThrow();expect(()=>apply(b,{kind:'title-verified',plot,node:child.id,approved:'다른 제목'})).toThrow();expect(b.plots[0].nodes).toHaveLength(2);
  const withScene=apply(b,{kind:'scene',plot,node:child.id,title:'나중의 기록',memo:'',witness:marks(2,1,3),proof:{index:1,idHash:marks(2)[0].h,textHash:hash(1234)}});
  const undo={kind:'undo-auto' as const,plot,node:child.id,candidate:x.id};expect(()=>apply(withScene,undo)).toThrow('후속 기록');expect(withScene.plots[0].scenes).toHaveLength(1);
  b=apply(b,undo);expect(()=>apply(b,op)).toThrow('취소');expect(b.plots[0].nodes).toHaveLength(1);expect(parseBook(JSON.parse(JSON.stringify(b)))).toEqual(b);
});

it('확인한 저장 제목만 같은 대기를 정리하며, 원본 메모와 기존 간선 메모는 그대로 복원한다',()=>{
  let b=graph();const p=b.plots[0],n=p.nodes[0],kid=p.nodes[1];
  const save=(verified:boolean,name:string)=>{b=apply(b,{kind:'first-save-state',plot:p.id,node:n.id,name,verified});};
  b=apply(b,{kind:'rename',plot:p.id,node:n.id,title:'원본',memo:'원본 메모',titles:{pending:'원본'}});
  b=apply(b,{kind:'rename',plot:p.id,node:kid.id,title:kid.title,memo:'이전 선택'});
  save(false,'원본');expect(b.plots[0].nodes[0].titles).toEqual({pending:'원본'});
  save(true,'제타에서 직접 지은 이름');expect(b.plots[0].nodes[0].titles).toEqual({pending:'원본',hint:'제타에서 직접 지은 이름'});
  save(true,'원본');const reopened=parseBook(JSON.parse(JSON.stringify(b))).plots[0];
  expect(reopened.nodes[0]).toMatchObject({memo:'원본 메모',titles:{hint:'원본'},firstSave:{status:'verified',name:'원본'}});
  expect(reopened.edges[0].choice).toBe('이전 선택');expect(reopened.nodes[1].memo).toBeUndefined();
});

it('제목 동기화는 기본으로 켜지고 날짜·개인 제목을 구별하지 않고 같은 이름이면 건너뛴다',()=>{
  const old=graph(),make=(on:boolean)=>parseBook(JSON.parse(JSON.stringify(apply(old,{kind:'sync-options',enabled:on}))));
  expect(old.syncAllTitles).toBe(true);
  const a=make(true),d=make(false),n=a.plots[0].nodes[1];
  for(const title of ['2026. 12. 28.','2026. 2. 29.','일기 2026. 12. 28.','2026-12-28','내 제목','가'.repeat(50)]){
    expect(syncProposal(a,n,title)).toBe(n.title);expect(syncProposal(d,n,title)).toBeNull();
  }
  expect(syncProposal(a,n,n.title)).toBeNull();expect(syncProposal(a,n,'')).toBeNull();
});
it('2.6.1 이전의 제한된 저장 동의는 자동 확대하지 않고 이야기를 보존하며 새 설정으로 다시 켠다',()=>{
  const old=apply(graph(),{kind:'sync-options',enabled:false}),p=old.plots[0],node=p.nodes[0],scope={plot:p.id,node:node.id};
  const b=apply(old,{kind:'first-save-state',...scope,name:'개인 제목',verified:true});
  const imported=structuredClone(b) as typeof b&{syncNames:true;syncDatePattern:true};
  imported.syncNames=true;imported.syncDatePattern=true;
  Object.assign(imported.plots[0].nodes[0],{managedTitle:'이전 이름',approvedSyncTitle:'개인 제목'});
  for(const legacy of [imported,{...imported,syncDatePattern:undefined}]){
    // 저장 레코드에 있는 필드만 실제 JSON으로 복원한다.
    const restored=parseBook(JSON.parse(JSON.stringify(legacy)));
    expect(restored).toEqual(b);expect(syncProposal(restored,restored.plots[0].nodes[0],'개인 제목')).toBeNull();
    const enabled=apply(restored,{kind:'sync-options',enabled:true});expect(syncProposal(parseBook(JSON.parse(JSON.stringify(enabled))),enabled.plots[0].nodes[0],'개인 제목')).toBe('원본');
  }
});
it('2.6.1 제목은 검증 전에는 기록하지 않고, 이미 제출한 쌍은 재시도하지 않으며 새로 지정한 개인 제목도 동기화한다',()=>{
 let b=apply(root(),{kind:'sync-options',enabled:true});const p=b.plots[0],n=p.nodes[0],op={plot:p.id,node:n.id};
 b=apply(b,{kind:'first-save-state',...op,name:'개인 제목',verified:true});const at=()=>b.plots[0].nodes[0];
 expect(syncProposal(b,at(),'개인 제목')).toBe('원본');
 b=apply(b,{kind:'sync-submitting',...op,old:'개인 제목',next:'원본'});b=parseBook(JSON.parse(JSON.stringify(b)));expect(syncProposal(b,at(),'개인 제목')).toBeNull();expect(at().titles?.hint).toBe('개인 제목');
 b=apply(b,{kind:'first-save-state',...op,name:'원본',verified:true});expect(at()).toMatchObject({titles:{hint:'원본'}});
 b=apply(b,{kind:'rename',...op,title:'가'.repeat(29)+'😀뒤'});expect(syncProposal(b,at(),'원본')).toBe('가'.repeat(29));
 b=apply(b,{kind:'first-save-state',...op,name:'이후 사용자가 바꿈',verified:true});expect(syncProposal(b,at(),'이후 사용자가 바꿈')).toBe('가'.repeat(29));
});
