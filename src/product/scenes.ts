import type {FrameCapture,Row} from '../domain/message/model';
import {digest,compareMarks,identify,type Mark} from './identity';

// 위치, 식별 지문, 활성 답변 지문을 따로 비교한다. 원문과 실제 ID는 증거가 아니다.
export type Proof={index:number;idHash:string;textHash:string};
export type Scene=Proof & {witness:Mark[];id:string;node:string;title:string;memo:string;created:number};
export function isProof(v:unknown):v is Proof{
  if(!v||typeof v!=='object')return false;
  const p=v as Partial<Proof>;
  return Number.isSafeInteger(p.index)&&Number(p.index)>=0&&digest(p.idHash)&&digest(p.textHash);
}
export function rowProof(r:Row|undefined):Proof|null{
  if(!r||r.special||!r.normalized||!digest(r.idHash)||!digest(r.textHash)||!r.textLength)return null;
  return {index:r.index,idHash:r.idHash,textHash:r.textHash};
}
export function atRow(c:FrameCapture|null|undefined,index:number){
  if(!c?.visible||c.screen!=='chat')return null;
  const rows=c.rows.filter(r=>r.index===index);
  const p=rows.length===1?rowProof(rows[0]):null;
  return p && c.rows.filter(r=>r.idHash===p.idHash).length===1?p:null;
}
export function lastIndex(c:FrameCapture|null|undefined){
  const ordinary=c?.visible&&c.screen==='chat'?c.rows.filter(r=>!r.special):[];
  return ordinary.length?ordinary.reduce((max,r)=>Math.max(max,r.index),-1):null;
}
export function sameRow(a:Proof|null|undefined,b:Proof|null|undefined){return !!a&&!!b&&a.index===b.index&&a.idHash===b.idHash&&a.textHash===b.textHash;}
export function nextCheckpoint(scenes:Scene[],node:string){let n=1;while(scenes.some(s=>s.node===node&&s.title==='체크포인트 '+n))n++;return '체크포인트 '+n;}

export function nearby(m:Mark[],index:number){return [...m].sort((a,b)=>Math.abs(a.i-index)-Math.abs(b.i-index)).slice(0,6).sort((a,b)=>a.i-b.i);}
type RoomPlot={nodes:{id:string;marks:Mark[]}[];scenes:Scene[]};
export function locate(plots:RoomPlot[],m:Mark[],preview=false){
  const nodes=plots.flatMap(p=>p.nodes),plain=identify(nodes,m,preview),sets=plots.flatMap(p=>
    p.nodes.map(n=>({id:n.id,sets:[n.marks,...p.scenes.filter(s=>s.node===n.id).map(s=>s.witness)]})));
  const hits=sets.filter(r=>r.sets.some(w=>compareMarks(w,m,preview)==='same'));
  const weak=sets.some(r=>!hits.includes(r)&&r.sets.some(w=>w.some(a=>m.some(b=>a.h===b.h))));
  if(hits.length===1&&!weak)return {id:hits[0].id,ambiguous:false,insufficient:false};
  return hits.length||weak?{id:null,ambiguous:true,insufficient:false}:plain;
}
