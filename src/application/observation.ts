import type { FrameCapture, Row, Screen } from '../domain/message/model';
import type {BranchView} from '../domain/branch/diagnostics';

export type Counts = {current:number; unique:number; min:number|null; max:number|null; gaps:[number,number][]};
export const eventNames = ['메시지 행 등장','화면에서 행 사라짐','메시지 내용 변경','활성 슬라이드 변경','화면 종류 변경','이어하기 목록 열림','이어하기 목록 닫힘','미리보기 진입','미리보기 종료','프레임 생성','프레임 제거','관찰 범위 분리','관찰 상한 도달'] as const;
export type RuntimeEvent = {at:number; type:typeof eventNames[number]; count:number;seq?:number};
export const emptyCounts = ():Counts => ({current:0,unique:0,min:null,max:null,gaps:[]});
export function appendEvent(events:RuntimeEvent[],type:RuntimeEvent['type'],count=1,at=Date.now()) {
  if (count > 0) events.push({at,type,count,seq:(events.at(-1)?.seq??0)+1});
  if (events.length > 160) events.splice(0,events.length-160);
}
export function transition(events:RuntimeEvent[],before:Screen|undefined,after:Screen) {
  if (before === undefined || before === after) return;
  appendEvent(events,'화면 종류 변경');
  if(before==='saved-rooms') appendEvent(events,'이어하기 목록 닫힘');
  if(after==='saved-rooms') appendEvent(events,'이어하기 목록 열림');
  if(before==='preview') appendEvent(events,'미리보기 종료');
  if(after==='preview') appendEvent(events,'미리보기 진입');
}
function key(row:Row) { return row.index+':'+(row.idHash ?? '?'); }
function ids(rows:Row[]) {return new Map(rows.filter(r=>!r.special).map(r=>[key(r),r]));}
export class Observation {
  events:RuntimeEvent[]=[];
  private last:FrameCapture|null=null;
  private known=new Map<string,number>();
  private limited=false;
  clear() {this.events=[]; this.last=null; this.known.clear(); this.limited=false;}
  accept(c:FrameCapture) {
    const old=this.last;
    const live=ids(c.rows);
    const previous=ids(old?.rows??[]);
    // 같은 문서·주소라도 공통 ID가 없는 화면은 새 세션일 수 있어 보수적으로 분리한다.
    const continuity=Array.from(live.keys()).some(k=>previous.has(k) && live.get(k)?.idHash);
    const separated=!!old && (old.screen!==c.screen || old.contextHash!==c.contextHash ||
      (live.size>0 && (previous.size===0 || !continuity)) || (live.size===0 && previous.size>0));
    if(separated) {
      this.known.clear(); this.limited=false; appendEvent(this.events,'관찰 범위 분리');
    }
    // 같은 위치/본문 외에도 겹치는 다른 안정 ID가 있어야 같은 범위로 본다.
    // 마지막 행의 키만 재발급된 경우에 한해 직전 키를 이동한다. 중간 행,
    // 새 인덱스, 본문 변경, 구간 전환을 같은 메시지로 합치지 않는다.
    if(old && !separated && continuity && c.screen==='chat') {
      const last=(rows:Map<string,Row>)=>{
        let tail:Row|undefined;
        for(const r of rows.values()) if(!tail || r.index>tail.index)tail=r;
        return tail;
      };
      const p=last(previous), n=last(live);
      if(p && n && p.index===n.index && p.normalized && n.normalized &&
         p.idHash && n.idHash && p.idHash!==n.idHash && p.textLength>0 &&
         p.textLength===n.textLength && !!p.textHash && p.textHash===n.textHash) {
        const from=key(p),to=key(n);
        if(this.known.has(from) && !this.known.has(to)){
          previous.delete(from);previous.set(to,p);
          this.known.delete(from);this.known.set(to,n.index);
        }
      }
    }
    transition(this.events,old?.screen,c.screen);
    let added=0, gone=0, edited=0;
    for (const [k,r] of live) {
      const prior=separated?undefined:previous.get(k);
      if(!prior) added++; else if(r.textHash!==prior.textHash || r.textLength!==prior.textLength) edited++;
      if (this.known.has(k) || this.known.size<8000) this.known.set(k,r.index);
      else if (!this.limited) {this.limited=true;appendEvent(this.events,'관찰 상한 도달');}
    }
    for(const k of previous.keys()) if(!live.has(k)) gone++;
    appendEvent(this.events,'메시지 행 등장',added);
    appendEvent(this.events,'화면에서 행 사라짐',gone);
    appendEvent(this.events,'메시지 내용 변경',edited);
    this.last=c;
  }
  stats(current:number):Counts {
    const indexes=[...new Set(this.known.values())].sort((a,b)=>a-b);
    const gaps:[number,number][]=[];
    for(let i=1;i<indexes.length;i++) if(indexes[i]>indexes[i-1]+1) gaps.push([indexes[i-1]+1,indexes[i]-1]);
    return {current,unique:this.known.size,min:indexes[0]??null,max:indexes.at(-1)??null,gaps};
  }
}
export type FrameInfo={frameId:number;documentId:string;screen:Screen;visible:boolean;covered?:true};
export const observationStates=['stopped','active','paused','reconnecting','unavailable'] as const;
export type ObservationStatus=typeof observationStates[number];
export const observationReasons=['window-not-focused','window-unverified','tab-not-active','stale-response','frame-unavailable'] as const;
export type ObservationReason=typeof observationReasons[number];
export const RECOVERY_CHECKS=3;
export function needsRecheck(v:Dashboard|null){
  return !!v && ((v.observationIntent===true && (v.observationStatus==='paused'||v.observationStatus==='unavailable')) ||
    (v.observationIntent===undefined && v.observationStatus==='paused' && (v.observationReason==='stale-response' || v.observationReason==='tab-not-active')));
}
// 떠난 출발 문서의 마지막 표시를 연결할 때만 사용한다. 현재 프레임·입력·저장 증거가 아니다.
export type Dashboard={branchInputReady?:true;branchRoomKey?:string;branchPending?:'pending'|'recovery';branchSource?:string;roomKey?:string;roomBlocked?:true;displayOrigin?:{root:string;doc:string};menuPending?:boolean;loadingGap?:boolean;branchTrace?:import('../domain/branch/autoTrace').BranchTrace;autoSlot?:string;sceneRejectedIndex?:number;sceneSelection?:{proof:import('../product/scenes').Proof;at:number};productBinding?:import('../product/model').Binding;waitingForWindow?:boolean;observationReason?:ObservationReason;recoveryChecks?:number;observationIntent?:boolean;observationStatus?:ObservationStatus;recentCandidate?:import('../domain/branch/review').Review|null;newSession?:boolean;branch?:BranchView;manualCollectedAt?:number|null;tabId:number|null;screen:Screen;frames:FrameInfo[];selectedFrameId:number|null;capture:FrameCapture|null;observing:boolean;stats:Counts;events:RuntimeEvent[];warnings:string[]};
export function selectFrame(frames:FrameInfo[]):FrameInfo|null {
  const main=frames.find(f=>f.frameId===0 && f.visible);
  if(!main) return null;
  const children=frames.filter(f=>f.frameId!==0 && f.visible);
  // 목록이 열려 있으면 뒤쪽 채팅은 선택하지 않는다. 전면 미리보기 한 개만 예외다.
  if(main.screen==='saved-rooms') {
    const preview=children.filter(f=>f.screen==='preview');
    return preview.length===1 && children.length===1 ? preview[0] : preview.length ? null : main;
  }
  return children.length===1?children[0]:children.length===0?main:null;
}
