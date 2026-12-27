import type {ContinueShape} from '../zeta/continueGate';
import type {Dashboard} from '../application/observation';
import type {Book} from './model';
import {compareMarks,evidence,type Mark} from './identity';
import {locate} from './scenes';
export const LIMIT=24,SCAN_TIME=120000,ARRIVAL_TIME=60000,SAMPLE_GAP=750,WAIT_PREVIEW=7500;
export type Stage='title-working'|'title-submitted'|'title-review'|'title-confirmed'|'opening'|'manual-menu'|'manual-return'|'save-check'|'transition'|'finding'|'preview'|'found'|'waiting'|'moved'|'arrived'|'offscreen'|'changed'|'stopped';
export type Status={verifyOnly?:boolean;nextPollMs?:number;elapsedMs?:number;searchMode?:'priority'|'sequential';sequentialPosition?:number;oldTitle?:string;newTitle?:string;stage:Stage;returnTrace?:import('../zeta/previewReturn').ReturnTrace;diagnostic?:import('../zeta/nativeNavigation').SafeSurface;reason?:string;count:number;shape?:ContinueShape};
type Baseline={docs:string[];visible:string|null;marks:Mark[]};
type Sample={doc:string;marks:Mark[];at:number};
export type Run={syncNote?:string;sync?:{old:string;next:string;phase:'edit'|'submitted'|'verify-list'|'finish';refresh?:Sample;readinessChecks?:number};originNode?:string;originName?:string;firstSubmitted?:boolean;autoAttempt?:boolean;firstVerifyOnly?:boolean;firstFilled?:boolean;paused?:boolean;generation?:number;uncertain?:string;witness?:{screen:Dashboard['screen'];doc?:string;marks:Mark[]};saveTitle?:string;titleStep?:string;titleSubmittedAt?:number;verifyTitleOnly?:boolean;titleReturning?:boolean;titleBackArmed?:boolean;ordinalBase?:number;titleSession?:{old:string;next:string;active:boolean};manualAt?:number;nextRoot?:string;rebound?:boolean;priorRoot?:string;matchedMs?:number;sourcePosition?:number;titleHints?:string[];reviewTitle?:string;began?:number;searchMode?:'priority'|'sequential';token:string;root:string;checkpoint:string|null;target:string;window:number;since:number;until:number;
  count:number;phase:'pick'|'preview'|'arrive';base:Baseline|null;sample:Sample|null;pickedAt:number;found:Sample|null;preflight?:boolean;armed?:boolean;originDoc?:string;pendingReturn?:boolean;backClickedAt?:number;backStarted?:boolean;returnTrace?:import('../zeta/previewReturn').ReturnTrace;manualOpen?:boolean;menuClickedAt?:number;manualBack?:boolean;finalStarted?:boolean;pausedForDialog?:boolean;unknownDialog?:boolean;lastScroll?:number;shape?:ContinueShape};
export const rootOf=(v:Dashboard)=>v.frames.find(f=>f.frameId===0&&f.visible)?.documentId;
export const docOf=(v:Dashboard)=>v.frames.find(f=>f.frameId!==0&&f.frameId===v.selectedFrameId&&f.visible)?.documentId;
const listOpen=(v:Dashboard)=>v.frames.some(f=>f.frameId===0&&f.visible&&f.screen==='saved-rooms');
export function baseline(v:Dashboard):Baseline{return {docs:v.frames.filter(f=>f.frameId!==0).map(f=>f.documentId),
  visible:v.screen==='preview'?docOf(v)??null:null,marks:evidence(v.screen==='preview'?v.capture:null)};}
function sameSample(a:Mark[],b:Mark[]){return a.length===b.length&&a.every((m,i)=>m.i===b[i].i&&m.h===b[i].h);}
type IO={valid:()=>Promise<boolean>;pick:(ordinal:number)=>Promise<string|null>;release:()=>Promise<void|boolean>;
  jump:(doc:string)=>Promise<'moved'|'arrived'|'offscreen'|'changed'|'unverified'>;live:()=>boolean;now:()=>number};
export async function advance(r:Run,v:Dashboard,book:Book,io:IO):Promise<Status>{
  const state=(stage:Stage,reason?:string):Status=>({stage,count:r.count,reason,...(stage==='found'&&r.shape?{shape:r.shape}:{})});
  const stop=(why:string)=>state('stopped',why),now=io.now(),marks=evidence(v.capture),doc=docOf(v);
  if(now>=r.until||!io.live())return stop('요청 시간이 지났거나 취소됐어요.');
  if(rootOf(v)!==r.root)return stop('탭 또는 상위 문서가 바뀌었어요.');
  const owner=book.plots.find(p=>p.nodes.some(n=>n.id===r.target)&&(r.checkpoint===null||p.scenes.some(s=>s.id===r.checkpoint&&s.node===r.target)));
  if(!owner||!owner.nodes.some(n=>n.id===r.target))return stop('기록이 바뀌었어요.');
  if(r.phase==='arrive'){
    if(v.screen==='preview'&&doc&&r.found&&doc===r.found.doc&&locate(book.plots,marks,true).id===r.target)return r.pausedForDialog?stop('확인창이 닫혔지만 전환되지 않았어요. 이어하기를 다시 누르지 않아요.'):state(r.finalStarted?'transition':'found');
    if(v.screen==='loading'||v.screen==='unknown'||v.screen==='main')return state('waiting');
    if(v.screen==='chat'&&r.manualAt!==undefined&&(!doc||marks.length<3))return state('waiting');
    if(v.screen!=='chat'||listOpen(v)||!doc||locate(book.plots,marks).id!==r.target)return stop('도착 대화가 일치하지 않거나 근거가 부족해요.');
    const result=await io.jump(doc);return result==='unverified'?stop('이동 직전 문서나 행을 확인할 수 없어요.'):state(result);
  }
  if((!listOpen(v)&&r.phase!=='preview')||!await io.valid()||!io.live())return stop('목록 구조가 바뀌었거나 직접 조작이 감지됐어요.');
  if(r.phase==='pick'){
    // 시작할 때 이미 대상 미리보기가 열려 있다면 다시 클릭하지 않고 현재 증거를 두 번 검증한다.
    if(!r.count&&v.screen==='preview'&&doc&&locate(book.plots,marks,true).id===r.target){
      if(!r.sample||r.sample.doc!==doc||!sameSample(r.sample.marks,marks)){r.sample={doc,marks,at:now};return state('preview');}
      if(now-r.sample.at<SAMPLE_GAP)return state('preview');
      r.found=r.sample;r.phase='arrive';r.until=now+ARRIVAL_TIME;
      if(await io.release()===false||!io.live())return stop('미리보기나 화면 구조가 바뀌었어요.');
      return state('found');
    }
    if(r.count>=(r.preflight?LIMIT:6))return stop('탐색 횟수 제한에 도달했어요.');
    if(v.screen!=='saved-rooms'&&v.screen!=='preview')return stop('목록 또는 미리보기 화면을 확인할 수 없어요.');
    if(now-(r.lastScroll??-Infinity)<2000||r.count&&now-r.pickedAt<2000)return state('finding');
    r.base=baseline(v);const out=await io.pick(r.count);
    if(out==='scrolling'&&io.live()){r.lastScroll=io.now();return state('finding','현재 저장 목록 안에서 다음 항목을 확인하고 있어요.');}
    if(out!=='picked'||!io.live())return stop(out==='end'?'보이는 저장 항목을 모두 확인했어요.':'안전하게 누를 수 있는 본문 버튼을 확인하지 못했어요.');
    r.count++;r.phase='preview';r.sample=null;r.pickedAt=io.now();return state('preview');
  }
  if(!r.preflight&&now-r.pickedAt>=WAIT_PREVIEW)return stop('새 미리보기의 갱신을 확인하지 못했어요.');
  if(v.screen==='saved-rooms'||v.screen==='loading'||v.screen==='unknown'){r.sample=null;return state('preview');}
  if(v.screen!=='preview'||!doc||!r.base)return stop('예상하지 않은 화면이에요.');
  // 같은 문서 재사용 시 보이던 정상 ID 집합과 확실히 다른 경우만 새 선택의 증거다.
  // 숨겨져 있던 기존 문서, 부분 겹침, 같은 ID의 지연 응답은 자동으로 승격하지 않는다.
  if(r.base.docs.includes(doc)&&!(r.base.visible===doc&&compareMarks(r.base.marks,marks)==='different')){
    r.sample=null;return state('preview');}
  if(marks.length<3){r.sample=null;return state('preview');}
  if(!r.sample||r.sample.doc!==doc||!sameSample(r.sample.marks,marks)){r.sample={doc,marks,at:now};return state('preview');}
  if(now-r.sample.at<SAMPLE_GAP)return state('preview');
  const identity=locate(book.plots,marks,true);
  if(identity.ambiguous||identity.insufficient)return stop('후보의 안정 ID 근거가 부족하거나 겹쳐요.');
  if(identity.id===r.target){r.found=r.sample;r.phase='arrive';r.until=now+ARRIVAL_TIME;if(await io.release()===false||!io.live())return stop('미리보기나 화면 구조가 바뀌었어요.');return state('found');}
  r.phase='pick';r.pendingReturn=true;return state('finding');
}
