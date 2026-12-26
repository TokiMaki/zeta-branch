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
