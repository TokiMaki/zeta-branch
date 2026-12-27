
import {expect,it} from 'vitest';
import {apply,parseBook,type Book} from '../src/product/model';
import {locate,nearby,type Scene} from '../src/product/scenes';
import {storyPath} from '../src/product/path';
const h=(n:number)=>n.toString(16).padStart(64,'0');
const marks=(node:number,from=1)=>Array.from({length:8},(_,k)=>({i:from+k,h:h(node*100+from+k)}));
const root=()=>apply(parseBook(undefined),{kind:'root',name:'플롯',title:'시작',marks:marks(1)});
const newScene=(b:Book,n:number,i:number,title='체크포인트')=>{const p=b.plots[0],node=p.nodes[n];return apply(b,{kind:'scene',plot:p.id,node:node.id,title,memo:'',proof:{index:i,idHash:h((n+1)*100+i),textHash:h(10000+i)},witness:nearby(node.marks,i)});};
function child(b:Book,s:Scene,k:number){return apply(b,{kind:'branch',plot:b.plots[0].id,parent:s.node,checkpoint:s.id,marks:marks(k),title:'갈래 '+k,choice:''});}
it('V1은 같은 키와 revision/식별자/사용자 메모를 보존하며 손상된 레코드는 초기화하지 않는다',()=>{
  let b=root();b=apply(b,{kind:'branch',plot:b.plots[0].id,parent:b.plots[0].nodes[0].id,title:'둘',choice:'선택',marks:marks(2)});
  const old={version:1,revision:b.revision,plots:b.plots.map(({scenes,...p})=>({...p,nodes:p.nodes.map(({high,...n})=>n),edges:p.edges.map(({checkpoint,origin,...e})=>e)}))},copy=JSON.stringify(old);
  expect(parseBook(old)).toEqual(b);expect(JSON.stringify(old)).toBe(copy);
  expect(()=>parseBook({...old,plots:[{...old.plots[0],unknown:'전체 원문'}]})).toThrow('보존');
});
it('중간 위치 삽입·편집·복원은 실제 인덱스 순서이고 진행 위치와 독립적이다',()=>{
  let b=newScene(newScene(root(),0,7,'끝'),0,2,'과거');const p=b.plots[0],s=p.scenes[1];
  const path=storyPath(p);expect(path.vertices.get(s.id)!.y).toBeLessThan(path.vertices.get(p.scenes[0].id)!.y);
  b=apply(b,{kind:'scene-edit',id:s.id,plot:p.id,title:'앞',memo:'기억'});
  b=apply(b,{kind:'learn',plot:p.id,node:s.node,marks:marks(1),high:14});
  b=apply(b,{kind:'learn',plot:p.id,node:s.node,marks:marks(1),high:6});
  expect(b.plots[0].nodes[0].high).toBe(14);expect(b.plots[0].scenes[1]).toMatchObject({title:'앞',memo:'기억',index:2});
  expect(parseBook(JSON.parse(JSON.stringify(b)))).toEqual(b);
});
it('동일 번호를 다른 갈래끼리 합치지 않고 앞선 장면에서도 형제와 손자를 연결한다',()=>{
  let b=newScene(root(),0,7),s=b.plots[0].scenes[0];b=child(child(b,s,2),s,3);b=newScene(b,1,2);const before=b.plots[0].scenes[1];
  b=child(b,before,4);b=newScene(b,2,2);const p=b.plots[0],graph=storyPath(p);
  expect(graph.forks.map(f=>f.a.key)).toEqual(['fork:'+s.node+':'+s.index,'fork:'+s.node+':'+s.index,'fork:'+before.node+':'+before.index]);expect(graph.forks.map(f=>f.e.checkpoint)).toEqual([s.id,s.id,before.id]);expect(graph.vertices.get(before.id)!.y).toBeLessThan(graph.vertices.get('entry:'+before.node)!.y);
  expect(graph.vertices.get(p.scenes[2].id)!.x).not.toBe(graph.vertices.get(before.id)!.x);
});
it('관계 재지정은 중복·자기 참조·순환·다른 플롯을 거부하고 체크포인트 삭제 후 갈래/기준 번호를 유지한다',()=>{
  let b=newScene(root(),0,2),s=b.plots[0].scenes[0];b=child(child(b,s,2),s,3);b=newScene(b,1,5);b=newScene(b,2,6);
  const p=b.plots[0],second=p.nodes[1],third=p.nodes[2];
  const rel=(id:string,point:string)=>apply(b,{kind:'relink',plot:p.id,child:id,checkpoint:point});
  expect(()=>rel(second.id,s.id)).toThrow();expect(()=>rel(second.id,p.scenes[1].id)).toThrow();expect(()=>rel(third.id,'없는 장면')).toThrow();
  b=rel(third.id,p.scenes[1].id);expect(()=>rel(second.id,p.scenes[2].id)).toThrow('순환');
  b=apply(b,{kind:'scene-drop',plot:p.id,id:p.scenes[1].id});expect(b.plots[0].nodes).toHaveLength(3);
  expect(b.plots[0].edges[1]).toMatchObject({parent:second.id,anchor:5,checkpoint:null,method:'manual'});
});
it('기억한 장면의 주변 증거로 이전 가상 창을 확인하고 타 대화의 동일 번호는 거부한다',()=>{
  const b=newScene(root(),0,3),p=b.plots[0],n=p.nodes[0];
  n.marks=marks(1,60);
  expect(locate(b.plots,marks(1)).id).toBe(n.id);expect(locate(b.plots,marks(2)).id).toBeNull();
});

it('수동 연결을 변경해도 최초 확인한 생성 부모·실제 분기 시점·후보 중복 차단을 보존한다',()=>{
  let b=newScene(root(),0,2);const p=b.plots[0],a=p.nodes[0],s=p.scenes[0];
  const binding={id:crypto.randomUUID(),sourceAt:Date.now(),source:a.marks,dest:marks(2),anchor:7,shape:'middle' as const,basis:'direct' as const};
  b=apply(b,{kind:'branch',plot:p.id,parent:a.id,title:'둘',choice:'',marks:marks(2),binding});b=child(b,s,3);b=newScene(b,2,3);
  const newer=b.plots[0].scenes[1];b=apply(b,{kind:'relink',plot:p.id,child:b.plots[0].nodes[1].id,checkpoint:newer.id});
  expect(b.plots[0].edges[0]).toMatchObject({parent:newer.node,anchor:3,method:'manual',origin:{parent:a.id,anchor:7,candidate:binding.id}});
});
