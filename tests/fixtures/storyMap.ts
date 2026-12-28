import type {Plot} from '../../src/product/model';

// Fictional stories only; the preview/test never reads extension or account data.
export const longName='잠들지 않는 정거장에서 우리가 마지막으로 주고받은 아주 긴 한국어 이야기 제목';
export function mapFixture(count=13):Plot{
  const connections=[[0,5],[0,5],[0,5],[1,8],[4,12],[5,14],[2,2],[0,22],[8,25],[8,25],[8,26],[3,11]];
  const titles=['원본 이야기','갈라진 편지','모래의 문','빈 객실','두 번째 약속',longName,'끝의 정원','아침 열차','파란 방','귀환','메아리','다른 대답','남은 이야기'];
  return {id:'map',name:'정거장',created:1,updated:1,
    nodes:titles.slice(0,count).map((title,i)=>({id:'n'+i,title,created:i,updated:i,seen:i,high:40,marks:[]})),
    edges:connections.slice(0,count-1).map(([parent,anchor],i)=>({id:'e'+i,parent:'n'+parent,child:'n'+(i+1),anchor,checkpoint:null,shape:'middle',basis:'manual',method:'manual',candidate:null,choice:'',origin:null,created:i})),
    scenes:count===1?[]:[[0,3],[1,2],[2,2],[1,8],[5,15],[3,17]].filter(([i])=>i<count).map(([n,index],i)=>({id:'s'+i,node:'n'+n,index,title:i===2?longName:'책갈피 '+(i+1),memo:'',created:i,idHash:'',textHash:'',witness:[]}))};
}

/** 실제 대화 대신 같은 장면을 재선택한 저장 모양만 만든다. */
export function tailFixture(kind:'five'|'nested'|'mixed'|'ten'='five'):Plot{
  const links:number[][]=kind==='mixed'?[[0,5],[0,8],[1,12],[2,18],[0,14],[5,14],[6,14],[7,14],[8,14],[9,14],[10,14],[7,20],[12,20]]:
    kind==='ten'?Array.from({length:10},(_,i)=>[i,14]):[[0,14],[1,14],[2,14],[3,14],...(kind==='nested'?[[2,20],[5,20]]:[])];
  const p=mapFixture(1);
  p.nodes=Array.from({length:links.length+1},(_,i)=>({...p.nodes[0],id:'n'+i,title:i?'분기 '+i:'원본 A',roomKey:(i+1).toString(16).padStart(64,'0'),created:i,updated:i}));
  p.edges=links.map(([parent,anchor],i)=>{const origin={automatic:true as const,parent:'n'+parent,anchor,basis:'indirect-contextmenu' as const,shape:'observed-tail' as const,candidate:'c'+i};
    return {parent:origin.parent,anchor,basis:origin.basis,shape:origin.shape,candidate:origin.candidate,origin,id:'e'+i,child:'n'+(i+1),checkpoint:null,method:'auto' as const,choice:'',created:i};});
  if(kind==='mixed'){p.nodes[3].title=longName;p.scenes=[{id:'s0',node:'n3',index:18,title:'두 번째 정거장',memo:'보존',created:20,idHash:'a'.repeat(64),textHash:'b'.repeat(64),witness:[]}];}
  return p;
}
